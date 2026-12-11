ALTER TABLE public.profiles
  ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.profiles
  DROP CONSTRAINT profiles_role_check,
  DROP CONSTRAINT profiles_institutional_code_role_check,
  ADD CONSTRAINT profiles_role_check CHECK (
    role IN (
      'alumno', 'docente', 'familia', 'direccion',
      'tesorero', 'auxiliar', 'secretaria', 'administrador_maestro'
    )
  ),
  ADD CONSTRAINT profiles_institutional_code_role_check CHECK (
    (role = 'docente' AND institutional_code ~ '^DOC-[A-Z0-9-]+$')
    OR (role = 'alumno' AND institutional_code ~ '^EST-[A-Z0-9-]+$')
    OR (role = 'familia' AND institutional_code ~ '^FAM-[A-Z0-9-]+$')
    OR (role = 'direccion' AND institutional_code ~ '^DIR-[A-Z0-9-]+$')
    OR (role = 'tesorero' AND institutional_code ~ '^TES-[A-Z0-9-]+$')
    OR (role = 'auxiliar' AND institutional_code ~ '^AUX-[A-Z0-9-]+$')
    OR (role = 'secretaria' AND institutional_code ~ '^SEC-[A-Z0-9-]+$')
    OR (role = 'administrador_maestro' AND institutional_code ~ '^ADM-[A-Z0-9-]+$')
  );

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND is_active
  );
$$;

CREATE OR REPLACE FUNCTION public.is_master_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND role = 'administrador_maestro'
      AND is_active
  );
$$;

CREATE OR REPLACE FUNCTION public.is_course_teacher(target_course_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.courses AS c
    JOIN public.profiles AS p ON p.id = c.teacher_id
    WHERE c.id = target_course_id
      AND c.teacher_id = (SELECT auth.uid())
      AND p.role = 'docente'
      AND p.is_active
  );
$$;

CREATE OR REPLACE FUNCTION public.is_enrolled_student(target_course_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.enrollments AS e
    JOIN public.profiles AS p ON p.id = e.student_id
    WHERE e.course_id = target_course_id
      AND e.student_id = (SELECT auth.uid())
      AND p.role = 'alumno'
      AND p.is_active
  );
$$;

CREATE OR REPLACE FUNCTION public.can_enroll_in_course(target_course_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.courses AS c
    JOIN public.profiles AS p ON p.id = (SELECT auth.uid())
    WHERE c.id = target_course_id
      AND c.is_published
      AND p.role = 'alumno'
      AND p.is_active
  );
$$;

REVOKE ALL ON FUNCTION public.is_active_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated;
REVOKE ALL ON FUNCTION public.is_course_teacher(UUID),
  public.is_enrolled_student(UUID),
  public.can_enroll_in_course(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_course_teacher(UUID),
  public.is_enrolled_student(UUID),
  public.can_enroll_in_course(UUID) TO authenticated;

DROP POLICY IF EXISTS profiles_select_self ON public.profiles;
CREATE POLICY profiles_select_self ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS profiles_select_course_students ON public.profiles;
CREATE POLICY profiles_select_course_students ON public.profiles
  FOR SELECT TO authenticated
  USING (
    public.is_active_user()
    AND role = 'alumno'
    AND EXISTS (
      SELECT 1
      FROM public.enrollments AS e
      WHERE e.student_id = profiles.id
        AND public.is_course_teacher(e.course_id)
    )
  );

DROP POLICY IF EXISTS academic_programs_master_admin_all ON public.academic_programs;
CREATE POLICY academic_programs_master_admin_all ON public.academic_programs
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS curriculum_courses_master_admin_all ON public.curriculum_courses;
CREATE POLICY curriculum_courses_master_admin_all ON public.curriculum_courses
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS courses_select_published_or_member ON public.courses;
CREATE POLICY courses_select_published_or_member ON public.courses
  FOR SELECT TO authenticated
  USING (
    public.is_active_user()
    AND (
      is_published
      OR public.is_course_teacher(id)
      OR public.is_enrolled_student(id)
    )
  );

DROP POLICY IF EXISTS courses_master_admin_all ON public.courses;
CREATE POLICY courses_master_admin_all ON public.courses
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS enrollments_select_self_or_teacher ON public.enrollments;
CREATE POLICY enrollments_select_self_or_teacher ON public.enrollments
  FOR SELECT TO authenticated
  USING (
    public.is_active_user()
    AND (
      student_id = (SELECT auth.uid())
      OR public.is_course_teacher(course_id)
    )
  );

DROP POLICY IF EXISTS enrollments_insert_self ON public.enrollments;
CREATE POLICY enrollments_insert_self ON public.enrollments
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_user()
    AND student_id = (SELECT auth.uid())
    AND public.can_enroll_in_course(course_id)
  );

DROP POLICY IF EXISTS enrollments_master_admin_all ON public.enrollments;
CREATE POLICY enrollments_master_admin_all ON public.enrollments
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS assignments_select_course_member ON public.assignments;
CREATE POLICY assignments_select_course_member ON public.assignments
  FOR SELECT TO authenticated
  USING (
    public.is_active_user()
    AND (
      public.is_course_teacher(course_id)
      OR public.is_enrolled_student(course_id)
    )
  );

DROP POLICY IF EXISTS assignments_insert_course_teacher ON public.assignments;
CREATE POLICY assignments_insert_course_teacher ON public.assignments
  FOR INSERT TO authenticated
  WITH CHECK (public.is_active_user() AND public.is_course_teacher(course_id));

DROP POLICY IF EXISTS assignments_update_course_teacher ON public.assignments;
CREATE POLICY assignments_update_course_teacher ON public.assignments
  FOR UPDATE TO authenticated
  USING (public.is_active_user() AND public.is_course_teacher(course_id))
  WITH CHECK (public.is_active_user() AND public.is_course_teacher(course_id));

DROP POLICY IF EXISTS assignments_delete_course_teacher ON public.assignments;
CREATE POLICY assignments_delete_course_teacher ON public.assignments
  FOR DELETE TO authenticated
  USING (public.is_active_user() AND public.is_course_teacher(course_id));

DROP POLICY IF EXISTS assignments_master_admin_all ON public.assignments;
CREATE POLICY assignments_master_admin_all ON public.assignments
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS resources_select_course_member ON public.resources;
CREATE POLICY resources_select_course_member ON public.resources
  FOR SELECT TO authenticated
  USING (
    public.is_active_user()
    AND (
      public.is_course_teacher(course_id)
      OR public.is_enrolled_student(course_id)
    )
  );

DROP POLICY IF EXISTS resources_insert_course_teacher ON public.resources;
CREATE POLICY resources_insert_course_teacher ON public.resources
  FOR INSERT TO authenticated
  WITH CHECK (public.is_active_user() AND public.is_course_teacher(course_id));

DROP POLICY IF EXISTS resources_update_course_teacher ON public.resources;
CREATE POLICY resources_update_course_teacher ON public.resources
  FOR UPDATE TO authenticated
  USING (public.is_active_user() AND public.is_course_teacher(course_id))
  WITH CHECK (public.is_active_user() AND public.is_course_teacher(course_id));

DROP POLICY IF EXISTS resources_delete_course_teacher ON public.resources;
CREATE POLICY resources_delete_course_teacher ON public.resources
  FOR DELETE TO authenticated
  USING (public.is_active_user() AND public.is_course_teacher(course_id));

DROP POLICY IF EXISTS resources_master_admin_all ON public.resources;
CREATE POLICY resources_master_admin_all ON public.resources
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS assignment_submissions_select_student_or_teacher ON public.assignment_submissions;
CREATE POLICY assignment_submissions_select_student_or_teacher ON public.assignment_submissions
  FOR SELECT TO authenticated
  USING (
    public.is_active_user()
    AND (
      student_id = (SELECT auth.uid())
      OR public.is_course_teacher(course_id)
    )
  );

DROP POLICY IF EXISTS assignment_submissions_insert_enrolled_student ON public.assignment_submissions;
CREATE POLICY assignment_submissions_insert_enrolled_student ON public.assignment_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_user()
    AND student_id = (SELECT auth.uid())
    AND public.is_enrolled_student(course_id)
    AND EXISTS (
      SELECT 1
      FROM public.assignments AS a
      WHERE a.id = assignment_id
        AND a.course_id = assignment_submissions.course_id
    )
  );

DROP POLICY IF EXISTS assignment_submissions_update_course_teacher ON public.assignment_submissions;
CREATE POLICY assignment_submissions_update_course_teacher ON public.assignment_submissions
  FOR UPDATE TO authenticated
  USING (public.is_active_user() AND public.is_course_teacher(course_id))
  WITH CHECK (public.is_active_user() AND public.is_course_teacher(course_id));

DROP POLICY IF EXISTS assignment_submissions_master_admin_all ON public.assignment_submissions;
CREATE POLICY assignment_submissions_master_admin_all ON public.assignment_submissions
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS admission_contacts_master_admin_select ON public.admission_contacts;
CREATE POLICY admission_contacts_master_admin_select ON public.admission_contacts
  FOR SELECT TO authenticated
  USING (public.is_master_admin());

DROP POLICY IF EXISTS profiles_master_admin_all ON public.profiles;
CREATE POLICY profiles_master_admin_all ON public.profiles
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

CREATE TABLE public.school_families (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_code TEXT NOT NULL UNIQUE CHECK (family_code ~ '^[A-Z0-9-]{2,32}$'),
  full_name TEXT NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 160),
  ubigeo CHAR(6) CHECK (ubigeo IS NULL OR ubigeo ~ '^[0-9]{6}$'),
  address TEXT NOT NULL DEFAULT '' CHECK (char_length(address) <= 300),
  phone TEXT NOT NULL DEFAULT '' CHECK (char_length(phone) <= 30),
  registered_on DATE NOT NULL DEFAULT CURRENT_DATE,
  system_profile TEXT NOT NULL DEFAULT '' CHECK (char_length(system_profile) <= 120),
  account_email TEXT NOT NULL DEFAULT '' CHECK (char_length(account_email) <= 254),
  profile_id UUID UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  avatar_key TEXT,
  avatar_url TEXT CHECK (avatar_url IS NULL OR avatar_url ~* '^https://'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.family_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES public.school_families(id) ON DELETE CASCADE,
  member_type TEXT NOT NULL CHECK (member_type IN ('padre', 'madre', 'apoderado')),
  full_name TEXT NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 160),
  document_number TEXT CHECK (document_number IS NULL OR document_number ~ '^[0-9]{8,12}$'),
  phone TEXT NOT NULL DEFAULT '' CHECK (char_length(phone) <= 30),
  email TEXT CHECK (email IS NULL OR char_length(email) <= 254),
  birth_date DATE,
  relationship TEXT CHECK (relationship IS NULL OR char_length(relationship) <= 80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (family_id, member_type)
);

CREATE TABLE public.school_students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_code TEXT NOT NULL UNIQUE CHECK (student_code ~ '^[A-Z0-9-]{2,32}$'),
  first_name TEXT NOT NULL CHECK (char_length(btrim(first_name)) BETWEEN 2 AND 100),
  last_name TEXT NOT NULL CHECK (char_length(btrim(last_name)) BETWEEN 2 AND 120),
  document_number TEXT CHECK (document_number IS NULL OR document_number ~ '^[0-9]{8,12}$'),
  family_id UUID REFERENCES public.school_families(id) ON DELETE SET NULL,
  profile_id UUID UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  enrollment_code TEXT NOT NULL DEFAULT '' CHECK (char_length(enrollment_code) <= 32),
  level TEXT NOT NULL DEFAULT '' CHECK (char_length(level) <= 80),
  grade TEXT NOT NULL DEFAULT '' CHECK (char_length(grade) <= 32),
  section TEXT NOT NULL DEFAULT '' CHECK (char_length(section) <= 32),
  admission_year SMALLINT CHECK (admission_year IS NULL OR admission_year BETWEEN 1900 AND 2200),
  exit_date DATE,
  exit_reason TEXT NOT NULL DEFAULT '' CHECK (char_length(exit_reason) <= 500),
  category TEXT NOT NULL DEFAULT '' CHECK (char_length(category) <= 80),
  system_profile TEXT NOT NULL DEFAULT '' CHECK (char_length(system_profile) <= 120),
  campus TEXT NOT NULL DEFAULT '' CHECK (char_length(campus) <= 120),
  account_email TEXT NOT NULL DEFAULT '' CHECK (char_length(account_email) <= 254),
  is_active BOOLEAN NOT NULL DEFAULT true,
  avatar_key TEXT,
  avatar_url TEXT CHECK (avatar_url IS NULL OR avatar_url ~* '^https://'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX school_families_name_idx ON public.school_families (full_name);
CREATE INDEX school_families_registered_idx ON public.school_families (registered_on DESC);
CREATE INDEX family_members_family_idx ON public.family_members (family_id);
CREATE INDEX school_students_name_idx ON public.school_students (last_name, first_name);
CREATE INDEX school_students_family_idx ON public.school_students (family_id);
CREATE INDEX school_students_academic_idx ON public.school_students (level, grade, section);

CREATE TABLE public.school_role_permissions (
  role TEXT NOT NULL CHECK (
    role IN (
      'alumno', 'docente', 'familia', 'direccion',
      'tesorero', 'auxiliar', 'secretaria', 'administrador_maestro'
    )
  ),
  module TEXT NOT NULL CHECK (
    module IN ('academico', 'intranet', 'seguridad', 'tesoreria', 'verano', 'talleres')
  ),
  can_access BOOLEAN NOT NULL DEFAULT false,
  can_manage BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (role, module),
  CHECK (NOT can_manage OR can_access)
);

INSERT INTO public.school_role_permissions (role, module, can_access, can_manage)
SELECT role_name, module_name, module_name = ANY(accessible_modules), false
FROM (VALUES
  ('administrador_maestro', ARRAY['academico','intranet','seguridad','tesoreria','verano','talleres']::TEXT[]),
  ('direccion', ARRAY['academico','intranet']::TEXT[]),
  ('docente', ARRAY['academico','intranet','verano','talleres']::TEXT[]),
  ('alumno', ARRAY['academico','intranet','verano','talleres']::TEXT[]),
  ('familia', ARRAY['academico','intranet']::TEXT[]),
  ('tesorero', ARRAY['tesoreria']::TEXT[]),
  ('auxiliar', ARRAY['academico','intranet']::TEXT[]),
  ('secretaria', ARRAY['academico','intranet']::TEXT[])
) AS role_access(role_name, accessible_modules)
CROSS JOIN unnest(ARRAY['academico','intranet','seguridad','tesoreria','verano','talleres']::TEXT[]) AS module_name;

UPDATE public.school_role_permissions
SET can_manage = true
WHERE role = 'administrador_maestro' AND can_access;

UPDATE public.school_role_permissions
SET can_manage = true
WHERE role = 'docente' AND module = 'intranet';

CREATE FUNCTION public.can_access_school_module(target_module TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    JOIN public.school_role_permissions AS permission ON permission.role = p.role
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active
      AND permission.module = target_module
      AND permission.can_access
  );
$$;

CREATE FUNCTION public.can_manage_school_module(target_module TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    JOIN public.school_role_permissions AS permission ON permission.role = p.role
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active
      AND permission.module = target_module
      AND permission.can_manage
  );
$$;

REVOKE ALL ON FUNCTION public.can_access_school_module(TEXT),
  public.can_manage_school_module(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_school_module(TEXT),
  public.can_manage_school_module(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_course_teacher(target_course_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.courses AS c
    JOIN public.profiles AS p ON p.id = c.teacher_id
    WHERE c.id = target_course_id
      AND c.teacher_id = (SELECT auth.uid())
      AND p.role = 'docente'
      AND p.is_active
      AND public.can_access_school_module('intranet')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_enrolled_student(target_course_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.enrollments AS e
    JOIN public.profiles AS p ON p.id = e.student_id
    WHERE e.course_id = target_course_id
      AND e.student_id = (SELECT auth.uid())
      AND p.role = 'alumno'
      AND p.is_active
      AND public.can_access_school_module('intranet')
  );
$$;

CREATE OR REPLACE FUNCTION public.can_enroll_in_course(target_course_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.courses AS c
    JOIN public.profiles AS p ON p.id = (SELECT auth.uid())
    WHERE c.id = target_course_id
      AND c.is_published
      AND p.role = 'alumno'
      AND p.is_active
      AND public.can_access_school_module('academico')
  );
$$;

DROP POLICY IF EXISTS profiles_select_course_students ON public.profiles;
CREATE POLICY profiles_select_course_students ON public.profiles
  FOR SELECT TO authenticated
  USING (
    public.can_access_school_module('intranet')
    AND role = 'alumno'
    AND EXISTS (
      SELECT 1
      FROM public.enrollments AS e
      WHERE e.student_id = profiles.id
        AND public.is_course_teacher(e.course_id)
    )
  );

DROP POLICY IF EXISTS courses_select_published_or_member ON public.courses;
CREATE POLICY courses_select_published_or_member ON public.courses
  FOR SELECT TO authenticated
  USING (
    public.can_access_school_module('academico')
    AND (
      is_published
      OR public.is_course_teacher(id)
      OR public.is_enrolled_student(id)
    )
  );

DROP POLICY IF EXISTS enrollments_select_self_or_teacher ON public.enrollments;
CREATE POLICY enrollments_select_self_or_teacher ON public.enrollments
  FOR SELECT TO authenticated
  USING (
    public.can_access_school_module('academico')
    AND (
      student_id = (SELECT auth.uid())
      OR public.is_course_teacher(course_id)
    )
  );

DROP POLICY IF EXISTS enrollments_insert_self ON public.enrollments;
CREATE POLICY enrollments_insert_self ON public.enrollments
  FOR INSERT TO authenticated
  WITH CHECK (
    public.can_access_school_module('academico')
    AND student_id = (SELECT auth.uid())
    AND public.can_enroll_in_course(course_id)
  );

DROP POLICY IF EXISTS assignments_select_course_member ON public.assignments;
CREATE POLICY assignments_select_course_member ON public.assignments
  FOR SELECT TO authenticated
  USING (
    public.can_access_school_module('intranet')
    AND (
      public.is_course_teacher(course_id)
      OR public.is_enrolled_student(course_id)
    )
  );

DROP POLICY IF EXISTS assignments_insert_course_teacher ON public.assignments;
CREATE POLICY assignments_insert_course_teacher ON public.assignments
  FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_school_module('intranet') AND public.is_course_teacher(course_id));

DROP POLICY IF EXISTS assignments_update_course_teacher ON public.assignments;
CREATE POLICY assignments_update_course_teacher ON public.assignments
  FOR UPDATE TO authenticated
  USING (public.can_manage_school_module('intranet') AND public.is_course_teacher(course_id))
  WITH CHECK (public.can_manage_school_module('intranet') AND public.is_course_teacher(course_id));

DROP POLICY IF EXISTS assignments_delete_course_teacher ON public.assignments;
CREATE POLICY assignments_delete_course_teacher ON public.assignments
  FOR DELETE TO authenticated
  USING (public.can_manage_school_module('intranet') AND public.is_course_teacher(course_id));

DROP POLICY IF EXISTS resources_select_course_member ON public.resources;
CREATE POLICY resources_select_course_member ON public.resources
  FOR SELECT TO authenticated
  USING (
    public.can_access_school_module('intranet')
    AND (
      public.is_course_teacher(course_id)
      OR public.is_enrolled_student(course_id)
    )
  );

DROP POLICY IF EXISTS resources_insert_course_teacher ON public.resources;
CREATE POLICY resources_insert_course_teacher ON public.resources
  FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_school_module('intranet') AND public.is_course_teacher(course_id));

DROP POLICY IF EXISTS resources_update_course_teacher ON public.resources;
CREATE POLICY resources_update_course_teacher ON public.resources
  FOR UPDATE TO authenticated
  USING (public.can_manage_school_module('intranet') AND public.is_course_teacher(course_id))
  WITH CHECK (public.can_manage_school_module('intranet') AND public.is_course_teacher(course_id));

DROP POLICY IF EXISTS resources_delete_course_teacher ON public.resources;
CREATE POLICY resources_delete_course_teacher ON public.resources
  FOR DELETE TO authenticated
  USING (public.can_manage_school_module('intranet') AND public.is_course_teacher(course_id));

DROP POLICY IF EXISTS assignment_submissions_select_student_or_teacher ON public.assignment_submissions;
CREATE POLICY assignment_submissions_select_student_or_teacher ON public.assignment_submissions
  FOR SELECT TO authenticated
  USING (
    public.can_access_school_module('intranet')
    AND (
      student_id = (SELECT auth.uid())
      OR public.is_course_teacher(course_id)
    )
  );

DROP POLICY IF EXISTS assignment_submissions_insert_enrolled_student ON public.assignment_submissions;
CREATE POLICY assignment_submissions_insert_enrolled_student ON public.assignment_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    public.can_access_school_module('intranet')
    AND student_id = (SELECT auth.uid())
    AND public.is_enrolled_student(course_id)
    AND EXISTS (
      SELECT 1
      FROM public.assignments AS a
      WHERE a.id = assignment_id
        AND a.course_id = assignment_submissions.course_id
    )
  );

DROP POLICY IF EXISTS assignment_submissions_update_course_teacher ON public.assignment_submissions;
CREATE POLICY assignment_submissions_update_course_teacher ON public.assignment_submissions
  FOR UPDATE TO authenticated
  USING (public.can_manage_school_module('intranet') AND public.is_course_teacher(course_id))
  WITH CHECK (public.can_manage_school_module('intranet') AND public.is_course_teacher(course_id));

CREATE TABLE public.school_settings (
  key TEXT PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_]{1,63}$'),
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.school_settings (key, value)
VALUES (
  'school_branding',
  '{
    "schoolName": "Institución Educativa",
    "administratorTitle": "Administrador",
    "logoUrl": "assets/img/logo.png",
    "logoKey": null,
    "colors": {"primary":"#102f4a","accent":"#d7ad60","surface":"#f3f5f7"},
    "levels": ["Inicial","Primaria","Secundaria"],
    "social": {"facebook":"","instagram":"","youtube":""},
    "dailySchedule": "Horario por configurar"
  }'::jsonb
);

ALTER TABLE public.school_families ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY school_families_master_admin_all ON public.school_families
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

CREATE POLICY school_families_self_read ON public.school_families
  FOR SELECT TO authenticated
  USING (
    public.can_access_school_module('intranet')
    AND profile_id = (SELECT auth.uid())
  );

CREATE POLICY family_members_master_admin_all ON public.family_members
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

CREATE POLICY family_members_family_read ON public.family_members
  FOR SELECT TO authenticated
  USING (
    public.can_access_school_module('intranet')
    AND EXISTS (
      SELECT 1
      FROM public.school_families AS f
      WHERE f.id = family_id
        AND f.profile_id = (SELECT auth.uid())
        AND f.is_active
    )
  );

CREATE POLICY school_students_master_admin_all ON public.school_students
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

CREATE POLICY school_students_self_read ON public.school_students
  FOR SELECT TO authenticated
  USING (
    public.can_access_school_module('academico')
    AND profile_id = (SELECT auth.uid())
  );

CREATE POLICY school_students_family_read ON public.school_students
  FOR SELECT TO authenticated
  USING (
    (public.can_access_school_module('academico') OR public.can_access_school_module('intranet'))
    AND EXISTS (
      SELECT 1
      FROM public.school_families AS f
      WHERE f.id = family_id
        AND f.profile_id = (SELECT auth.uid())
        AND f.is_active
    )
  );

CREATE POLICY school_role_permissions_self_read ON public.school_role_permissions
  FOR SELECT TO authenticated
  USING (
    public.is_active_user()
    AND role = (
      SELECT p.role
      FROM public.profiles AS p
      WHERE p.id = (SELECT auth.uid())
    )
  );

CREATE POLICY school_role_permissions_master_admin_all ON public.school_role_permissions
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

CREATE POLICY school_settings_branding_read ON public.school_settings
  FOR SELECT TO anon, authenticated
  USING (key = 'school_branding');

CREATE POLICY school_settings_master_admin_all ON public.school_settings
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.school_families,
  public.family_members, public.school_students, public.school_role_permissions,
  public.school_settings TO authenticated;
GRANT SELECT ON public.school_settings TO anon;

DROP POLICY IF EXISTS storage_objects_unip_select ON storage.objects;
DROP POLICY IF EXISTS storage_objects_unip_insert ON storage.objects;
DROP POLICY IF EXISTS storage_objects_unip_update ON storage.objects;
DROP POLICY IF EXISTS storage_objects_unip_delete ON storage.objects;

CREATE POLICY storage_objects_unip_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    public.is_active_user()
    AND (
      (
        bucket <> 'course-files'
        AND bucket <> 'school-assets'
        AND (
          uploaded_by = (SELECT auth.jwt() ->> 'sub')
          OR (SELECT storage.public_buckets()) @> ARRAY[bucket]
        )
      )
      OR (
        bucket = 'course-files'
        AND CASE
          WHEN (storage.foldername(key))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            THEN CASE
              WHEN (storage.foldername(key))[3] = 'materials'
                THEN (
                  (
                    public.can_access_school_module('intranet')
                    AND public.is_course_teacher(((storage.foldername(key))[1])::uuid)
                  )
                  OR public.is_enrolled_student(((storage.foldername(key))[1])::uuid)
                )
              WHEN (storage.foldername(key))[3] = 'submissions'
                THEN public.is_course_teacher(((storage.foldername(key))[1])::uuid)
                  OR (
                    (storage.foldername(key))[2] = (SELECT auth.uid())::text
                    AND public.is_enrolled_student(((storage.foldername(key))[1])::uuid)
                  )
              ELSE false
            END
          ELSE false
        END
      )
    )
  );

CREATE POLICY storage_objects_unip_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_user()
    AND uploaded_by = (SELECT auth.jwt() ->> 'sub')
    AND bucket <> 'school-assets'
    AND (
      bucket <> 'course-files'
      OR CASE
        WHEN (storage.foldername(key))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          THEN CASE
            WHEN (storage.foldername(key))[3] = 'materials'
              THEN public.can_manage_school_module('intranet')
                AND public.is_course_teacher(((storage.foldername(key))[1])::uuid)
                AND (storage.foldername(key))[2] = (SELECT auth.uid())::text
            WHEN (storage.foldername(key))[3] = 'submissions'
              THEN (storage.foldername(key))[2] = (SELECT auth.uid())::text
                AND public.is_enrolled_student(((storage.foldername(key))[1])::uuid)
            ELSE false
          END
        ELSE false
      END
    )
  );

CREATE POLICY storage_objects_unip_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    public.is_active_user()
    AND bucket <> 'course-files'
    AND bucket <> 'school-assets'
    AND uploaded_by = (SELECT auth.jwt() ->> 'sub')
  )
  WITH CHECK (
    public.is_active_user()
    AND bucket <> 'course-files'
    AND bucket <> 'school-assets'
    AND uploaded_by = (SELECT auth.jwt() ->> 'sub')
  );

CREATE POLICY storage_objects_unip_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    public.is_active_user()
    AND bucket <> 'course-files'
    AND bucket <> 'school-assets'
    AND uploaded_by = (SELECT auth.jwt() ->> 'sub')
  );

CREATE POLICY storage_school_assets_public_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket = 'school-assets');

CREATE POLICY storage_school_assets_admin_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket = 'school-assets' AND public.is_master_admin());

CREATE POLICY storage_school_assets_admin_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket = 'school-assets' AND public.is_master_admin())
  WITH CHECK (bucket = 'school-assets' AND public.is_master_admin());

CREATE POLICY storage_school_assets_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket = 'school-assets' AND public.is_master_admin());

GRANT USAGE ON SCHEMA storage TO anon, authenticated;
GRANT SELECT ON storage.objects TO anon;
