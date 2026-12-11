ALTER TABLE public.academic_programs
  ADD COLUMN IF NOT EXISTS reference_profile TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS reference_duration_semesters SMALLINT,
  ADD COLUMN IF NOT EXISTS reference_degree_title TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS reference_career_fields TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS is_reference BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.curriculum_courses
  ADD COLUMN IF NOT EXISTS is_reference BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.admission_contacts
  ADD COLUMN IF NOT EXISTS program_interest_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (status IN ('pendiente', 'contactado', 'admitido')),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS syllabus_data JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.assignments
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.resources
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS public.student_course_schedules (
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  teacher_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL CHECK (end_time > start_time),
  room TEXT NOT NULL DEFAULT '',
  modality TEXT NOT NULL DEFAULT 'presencial'
    CHECK (modality IN ('presencial', 'virtual', 'hibrida')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, course_id),
  UNIQUE (student_id, day_of_week, start_time)
);

CREATE TABLE IF NOT EXISTS public.fee_concepts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9-]{2,32}$'),
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 120),
  amount NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.student_charges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  fee_concept_id UUID REFERENCES public.fee_concepts(id) ON DELETE SET NULL,
  description TEXT NOT NULL CHECK (char_length(btrim(description)) BETWEEN 2 AND 160),
  amount NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (status IN ('pendiente', 'pagado', 'vencido')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.student_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  charge_id UUID NOT NULL REFERENCES public.student_charges(id) ON DELETE CASCADE,
  amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  reference TEXT NOT NULL DEFAULT '' CHECK (char_length(reference) <= 120),
  recorded_by UUID NOT NULL REFERENCES public.profiles(id),
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.set_student_charge_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF NEW.status <> 'pagado' THEN
    NEW.status := CASE
      WHEN NEW.due_date < CURRENT_DATE THEN 'vencido'
      ELSE 'pendiente'
    END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS student_charges_set_status ON public.student_charges;
CREATE TRIGGER student_charges_set_status
  BEFORE INSERT OR UPDATE OF due_date, amount, status ON public.student_charges
  FOR EACH ROW EXECUTE FUNCTION public.set_student_charge_status();

CREATE TABLE IF NOT EXISTS public.extracurricular_workshops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 140),
  description TEXT NOT NULL DEFAULT '',
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  schedule_text TEXT NOT NULL DEFAULT '',
  instructor TEXT NOT NULL DEFAULT '',
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workshop_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workshop_id UUID NOT NULL REFERENCES public.extracurricular_workshops(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'inscrito' CHECK (status IN ('inscrito', 'retirado')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workshop_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.summer_courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9-]{2,32}$'),
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  period TEXT NOT NULL DEFAULT '',
  credits NUMERIC(4,1) NOT NULL DEFAULT 0 CHECK (credits >= 0),
  vacancies INTEGER NOT NULL CHECK (vacancies > 0),
  schedule_text TEXT NOT NULL DEFAULT '',
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.summer_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  summer_course_id UUID NOT NULL REFERENCES public.summer_courses(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'inscrito' CHECK (status IN ('inscrito', 'retirado')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (summer_course_id, student_id)
);

CREATE INDEX IF NOT EXISTS student_charges_student_idx
  ON public.student_charges (student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS student_payments_charge_idx
  ON public.student_payments (charge_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS workshop_enrollments_student_idx
  ON public.workshop_enrollments (student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS summer_enrollments_student_idx
  ON public.summer_enrollments (student_id, created_at DESC);

INSERT INTO public.school_role_permissions (role, module, can_access, can_manage)
VALUES
  ('administrador_maestro', 'tesoreria', true, true),
  ('administrador_maestro', 'verano', true, true),
  ('administrador_maestro', 'talleres', true, true),
  ('tesorero', 'tesoreria', true, true),
  ('alumno', 'verano', true, false),
  ('alumno', 'talleres', true, false)
ON CONFLICT (role, module) DO UPDATE
SET can_access = EXCLUDED.can_access,
    can_manage = EXCLUDED.can_manage OR school_role_permissions.can_manage;

CREATE OR REPLACE FUNCTION public.assign_student_course_schedule()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  target_course public.courses%ROWTYPE;
  slot_number INTEGER;
  slot_start TIME;
  slot_end TIME;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(NEW.student_id::text));
  SELECT * INTO target_course FROM public.courses WHERE id = NEW.course_id;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  SELECT slots.slot
  INTO slot_number
  FROM generate_series(1, 24) AS slots(slot)
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.student_course_schedules AS schedule
    WHERE schedule.student_id = NEW.student_id
      AND schedule.day_of_week = ((slots.slot - 1) / 4) + 1
      AND schedule.start_time = (
        ARRAY[TIME '08:00', TIME '10:15', TIME '13:00', TIME '15:15']
      )[((slots.slot - 1) % 4) + 1]
  )
  ORDER BY slots.slot
  LIMIT 1;

  IF slot_number IS NULL THEN
    RAISE EXCEPTION 'No hay bloques de horario disponibles para el alumno.';
  END IF;
  slot_start := (ARRAY[TIME '08:00', TIME '10:15', TIME '13:00', TIME '15:15'])
    [((slot_number - 1) % 4) + 1];
  slot_end := (ARRAY[TIME '10:00', TIME '12:15', TIME '15:00', TIME '17:15'])
    [((slot_number - 1) % 4) + 1];

  INSERT INTO public.student_course_schedules (
    student_id, course_id, teacher_id, day_of_week, start_time, end_time, room, modality
  )
  VALUES (
    NEW.student_id,
    NEW.course_id,
    target_course.teacher_id,
    ((slot_number - 1) / 4) + 1,
    slot_start,
    slot_end,
    'Aula ' || lpad((((slot_number - 1) % 12) + 1)::text, 2, '0'),
    CASE mod(hashtext(NEW.course_id::text)::bigint + 2147483648, 3)
      WHEN 0 THEN 'presencial'
      WHEN 1 THEN 'hibrida'
      ELSE 'virtual'
    END
  )
  ON CONFLICT (student_id, course_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enrollments_assign_student_schedule ON public.enrollments;
CREATE TRIGGER enrollments_assign_student_schedule
  AFTER INSERT ON public.enrollments
  FOR EACH ROW EXECUTE FUNCTION public.assign_student_course_schedule();

INSERT INTO public.student_course_schedules (
  student_id, course_id, teacher_id, day_of_week, start_time, end_time, room, modality
)
SELECT
  ranked.student_id,
  ranked.course_id,
  ranked.teacher_id,
  ((ranked.slot_number - 1) / 4) + 1,
  (ARRAY[TIME '08:00', TIME '10:15', TIME '13:00', TIME '15:15'])
    [((ranked.slot_number - 1) % 4) + 1],
  (ARRAY[TIME '10:00', TIME '12:15', TIME '15:00', TIME '17:15'])
    [((ranked.slot_number - 1) % 4) + 1],
  'Aula ' || lpad((((ranked.slot_number - 1) % 12) + 1)::text, 2, '0'),
  CASE mod(hashtext(ranked.course_id::text)::bigint + 2147483648, 3)
    WHEN 0 THEN 'presencial'
    WHEN 1 THEN 'hibrida'
    ELSE 'virtual'
  END
FROM (
  SELECT
    enrollment.student_id,
    enrollment.course_id,
    course.teacher_id,
    row_number() OVER (PARTITION BY enrollment.student_id ORDER BY course.title, course.id)::INTEGER AS slot_number
  FROM public.enrollments AS enrollment
  JOIN public.courses AS course ON course.id = enrollment.course_id
) AS ranked
WHERE ranked.slot_number <= 24
ON CONFLICT (student_id, course_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.refresh_charge_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  target_charge UUID;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_charge := OLD.charge_id;
  ELSE
    target_charge := NEW.charge_id;
  END IF;
  UPDATE public.student_charges AS charge
  SET status = CASE
    WHEN COALESCE((SELECT sum(payment.amount) FROM public.student_payments AS payment WHERE payment.charge_id = target_charge), 0) >= charge.amount
      THEN 'pagado'
    WHEN charge.due_date < CURRENT_DATE THEN 'vencido'
    ELSE 'pendiente'
  END
  WHERE charge.id = target_charge;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_student_payment_amount()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  charge_amount NUMERIC(10,2);
  already_paid NUMERIC(10,2);
BEGIN
  SELECT amount INTO charge_amount
  FROM public.student_charges
  WHERE id = NEW.charge_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El cargo asociado al pago no existe.';
  END IF;
  SELECT COALESCE(sum(payment.amount), 0) INTO already_paid
  FROM public.student_payments AS payment
  WHERE payment.charge_id = NEW.charge_id
    AND payment.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid);
  IF already_paid + NEW.amount > charge_amount THEN
    RAISE EXCEPTION 'El pago supera el saldo del cargo.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS student_payments_validate_amount ON public.student_payments;
CREATE TRIGGER student_payments_validate_amount
  BEFORE INSERT OR UPDATE ON public.student_payments
  FOR EACH ROW EXECUTE FUNCTION public.validate_student_payment_amount();

DROP TRIGGER IF EXISTS student_payments_refresh_charge ON public.student_payments;
CREATE TRIGGER student_payments_refresh_charge
  AFTER INSERT OR UPDATE OR DELETE ON public.student_payments
  FOR EACH ROW EXECUTE FUNCTION public.refresh_charge_status();

CREATE OR REPLACE FUNCTION public.enforce_workshop_capacity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  target_capacity INTEGER;
  target_published BOOLEAN;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(NEW.workshop_id::text));
  SELECT capacity, is_published INTO target_capacity, target_published
  FROM public.extracurricular_workshops
  WHERE id = NEW.workshop_id;
  IF NEW.status = 'inscrito' AND (target_capacity IS NULL OR NOT target_published) THEN
    RAISE EXCEPTION 'El taller no está disponible para inscripción.';
  END IF;
  IF NEW.status = 'inscrito'
    AND (SELECT count(*) FROM public.workshop_enrollments
         WHERE workshop_id = NEW.workshop_id AND status = 'inscrito'
           AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid))
        >= target_capacity THEN
    RAISE EXCEPTION 'El taller alcanzó su capacidad máxima.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_summer_capacity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  target_capacity INTEGER;
  target_published BOOLEAN;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(NEW.summer_course_id::text));
  SELECT vacancies, is_published INTO target_capacity, target_published
  FROM public.summer_courses
  WHERE id = NEW.summer_course_id;
  IF NEW.status = 'inscrito' AND (target_capacity IS NULL OR NOT target_published) THEN
    RAISE EXCEPTION 'El curso de verano no está disponible para matrícula.';
  END IF;
  IF NEW.status = 'inscrito'
    AND (SELECT count(*) FROM public.summer_enrollments
         WHERE summer_course_id = NEW.summer_course_id AND status = 'inscrito'
           AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid))
        >= target_capacity THEN
    RAISE EXCEPTION 'El curso de verano alcanzó el límite de vacantes.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS workshop_enrollments_capacity ON public.workshop_enrollments;
CREATE TRIGGER workshop_enrollments_capacity
  BEFORE INSERT OR UPDATE ON public.workshop_enrollments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_workshop_capacity();
DROP TRIGGER IF EXISTS summer_enrollments_capacity ON public.summer_enrollments;
CREATE TRIGGER summer_enrollments_capacity
  BEFORE INSERT OR UPDATE ON public.summer_enrollments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_summer_capacity();

ALTER TABLE public.student_course_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_concepts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.extracurricular_workshops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workshop_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.summer_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.summer_enrollments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS student_schedule_select_self ON public.student_course_schedules;
CREATE POLICY student_schedule_select_self ON public.student_course_schedules
  FOR SELECT TO authenticated
  USING (student_id = (SELECT auth.uid()) AND public.is_active_user());
DROP POLICY IF EXISTS profiles_select_enrolled_course_teachers ON public.profiles;
CREATE POLICY profiles_select_enrolled_course_teachers ON public.profiles
  FOR SELECT TO authenticated
  USING (
    role = 'docente'
    AND public.is_active_user()
    AND EXISTS (
      SELECT 1
      FROM public.courses AS course
      JOIN public.enrollments AS enrollment ON enrollment.course_id = course.id
      WHERE course.teacher_id = profiles.id
        AND enrollment.student_id = (SELECT auth.uid())
    )
  );
DROP POLICY IF EXISTS student_schedule_master_all ON public.student_course_schedules;
CREATE POLICY student_schedule_master_all ON public.student_course_schedules
  FOR ALL TO authenticated USING (public.is_master_admin()) WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS fee_concepts_finance_select ON public.fee_concepts;
CREATE POLICY fee_concepts_finance_select ON public.fee_concepts
  FOR SELECT TO authenticated
  USING (public.is_active_user() AND public.can_access_school_module('tesoreria'));
DROP POLICY IF EXISTS fee_concepts_finance_manage ON public.fee_concepts;
CREATE POLICY fee_concepts_finance_manage ON public.fee_concepts
  FOR ALL TO authenticated
  USING (public.is_active_user() AND public.can_manage_school_module('tesoreria'))
  WITH CHECK (public.is_active_user() AND public.can_manage_school_module('tesoreria'));

DROP POLICY IF EXISTS student_charges_student_or_finance_select ON public.student_charges;
CREATE POLICY student_charges_student_or_finance_select ON public.student_charges
  FOR SELECT TO authenticated
  USING (
    (student_id = (SELECT auth.uid()) AND public.is_active_user())
    OR (public.is_active_user() AND public.can_access_school_module('tesoreria'))
  );
DROP POLICY IF EXISTS student_charges_finance_manage ON public.student_charges;
CREATE POLICY student_charges_finance_manage ON public.student_charges
  FOR ALL TO authenticated
  USING (public.is_active_user() AND public.can_manage_school_module('tesoreria'))
  WITH CHECK (public.is_active_user() AND public.can_manage_school_module('tesoreria'));

DROP POLICY IF EXISTS student_payments_student_or_finance_select ON public.student_payments;
CREATE POLICY student_payments_student_or_finance_select ON public.student_payments
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.student_charges AS charge
      WHERE charge.id = charge_id AND charge.student_id = (SELECT auth.uid()))
    OR (public.is_active_user() AND public.can_access_school_module('tesoreria'))
  );
DROP POLICY IF EXISTS student_payments_finance_manage ON public.student_payments;
CREATE POLICY student_payments_finance_manage ON public.student_payments
  FOR ALL TO authenticated
  USING (public.is_active_user() AND public.can_manage_school_module('tesoreria'))
  WITH CHECK (
    public.is_active_user()
    AND public.can_manage_school_module('tesoreria')
    AND recorded_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS workshops_published_select ON public.extracurricular_workshops;
CREATE POLICY workshops_published_select ON public.extracurricular_workshops
  FOR SELECT TO authenticated
  USING (is_published AND public.is_active_user());
DROP POLICY IF EXISTS workshops_manager_all ON public.extracurricular_workshops;
CREATE POLICY workshops_manager_all ON public.extracurricular_workshops
  FOR ALL TO authenticated
  USING (public.is_active_user() AND public.can_manage_school_module('talleres'))
  WITH CHECK (public.is_active_user() AND public.can_manage_school_module('talleres'));
DROP POLICY IF EXISTS workshop_enrollments_student_or_manager_select ON public.workshop_enrollments;
CREATE POLICY workshop_enrollments_student_or_manager_select ON public.workshop_enrollments
  FOR SELECT TO authenticated
  USING (
    (student_id = (SELECT auth.uid()) AND public.is_active_user())
    OR (public.is_active_user() AND public.can_manage_school_module('talleres'))
  );
DROP POLICY IF EXISTS workshop_enrollments_student_insert ON public.workshop_enrollments;
CREATE POLICY workshop_enrollments_student_insert ON public.workshop_enrollments
  FOR INSERT TO authenticated
  WITH CHECK (student_id = (SELECT auth.uid()) AND public.is_active_user() AND status = 'inscrito');
DROP POLICY IF EXISTS workshop_enrollments_student_update ON public.workshop_enrollments;
CREATE POLICY workshop_enrollments_student_update ON public.workshop_enrollments
  FOR UPDATE TO authenticated
  USING (student_id = (SELECT auth.uid()) AND public.is_active_user())
  WITH CHECK (student_id = (SELECT auth.uid()) AND public.is_active_user());
DROP POLICY IF EXISTS workshop_enrollments_manager_all ON public.workshop_enrollments;
CREATE POLICY workshop_enrollments_manager_all ON public.workshop_enrollments
  FOR ALL TO authenticated
  USING (public.is_active_user() AND public.can_manage_school_module('talleres'))
  WITH CHECK (public.is_active_user() AND public.can_manage_school_module('talleres'));

DROP POLICY IF EXISTS summer_courses_published_select ON public.summer_courses;
CREATE POLICY summer_courses_published_select ON public.summer_courses
  FOR SELECT TO authenticated
  USING (is_published AND public.is_active_user());
DROP POLICY IF EXISTS summer_courses_manager_all ON public.summer_courses;
CREATE POLICY summer_courses_manager_all ON public.summer_courses
  FOR ALL TO authenticated
  USING (public.is_active_user() AND public.can_manage_school_module('verano'))
  WITH CHECK (public.is_active_user() AND public.can_manage_school_module('verano'));
DROP POLICY IF EXISTS summer_enrollments_student_or_manager_select ON public.summer_enrollments;
CREATE POLICY summer_enrollments_student_or_manager_select ON public.summer_enrollments
  FOR SELECT TO authenticated
  USING (
    (student_id = (SELECT auth.uid()) AND public.is_active_user())
    OR (public.is_active_user() AND public.can_manage_school_module('verano'))
  );
DROP POLICY IF EXISTS summer_enrollments_student_insert ON public.summer_enrollments;
CREATE POLICY summer_enrollments_student_insert ON public.summer_enrollments
  FOR INSERT TO authenticated
  WITH CHECK (student_id = (SELECT auth.uid()) AND public.is_active_user() AND status = 'inscrito');
DROP POLICY IF EXISTS summer_enrollments_student_update ON public.summer_enrollments;
CREATE POLICY summer_enrollments_student_update ON public.summer_enrollments
  FOR UPDATE TO authenticated
  USING (student_id = (SELECT auth.uid()) AND public.is_active_user())
  WITH CHECK (student_id = (SELECT auth.uid()) AND public.is_active_user());
DROP POLICY IF EXISTS summer_enrollments_manager_all ON public.summer_enrollments;
CREATE POLICY summer_enrollments_manager_all ON public.summer_enrollments
  FOR ALL TO authenticated
  USING (public.is_active_user() AND public.can_manage_school_module('verano'))
  WITH CHECK (public.is_active_user() AND public.can_manage_school_module('verano'));

DROP POLICY IF EXISTS admission_contacts_master_admin_update ON public.admission_contacts;
CREATE POLICY admission_contacts_master_admin_update ON public.admission_contacts
  FOR UPDATE TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'admission_contacts'
    ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.admission_contacts;
  END IF;
END;
$$;

REVOKE ALL ON public.student_course_schedules, public.fee_concepts, public.student_charges,
  public.student_payments, public.extracurricular_workshops, public.workshop_enrollments,
  public.summer_courses, public.summer_enrollments FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_course_schedules TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fee_concepts, public.student_charges,
  public.student_payments, public.extracurricular_workshops, public.workshop_enrollments,
  public.summer_courses, public.summer_enrollments TO authenticated;
GRANT UPDATE ON public.admission_contacts TO authenticated;
GRANT SELECT ON public.admission_contacts TO authenticated;
GRANT EXECUTE ON FUNCTION public.assign_student_course_schedule(),
  public.refresh_charge_status(), public.validate_student_payment_amount(),
  public.enforce_workshop_capacity(),
  public.enforce_summer_capacity() TO authenticated;
