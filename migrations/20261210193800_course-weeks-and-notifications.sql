CREATE TABLE public.course_weeks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  week_number SMALLINT NOT NULL CHECK (week_number BETWEEN 1 AND 15),
  is_active BOOLEAN NOT NULL DEFAULT false,
  starts_on DATE,
  ends_on DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT course_weeks_date_range_check
    CHECK (starts_on IS NULL OR ends_on IS NULL OR ends_on >= starts_on),
  CONSTRAINT course_weeks_course_number_unique UNIQUE (course_id, week_number),
  CONSTRAINT course_weeks_id_course_unique UNIQUE (id, course_id)
);

CREATE INDEX course_weeks_course_active_idx
  ON public.course_weeks (course_id, is_active, week_number);

INSERT INTO public.course_weeks (course_id, week_number, is_active)
SELECT course.id, weeks.week_number, true
FROM public.courses AS course
CROSS JOIN generate_series(1, 15) AS weeks(week_number);

CREATE OR REPLACE FUNCTION public.create_course_weeks()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  INSERT INTO public.course_weeks (course_id, week_number)
  SELECT NEW.id, weeks.week_number
  FROM generate_series(1, 15) AS weeks(week_number)
  ON CONFLICT (course_id, week_number) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER courses_create_weeks
  AFTER INSERT ON public.courses
  FOR EACH ROW
  EXECUTE FUNCTION public.create_course_weeks();

REVOKE ALL ON FUNCTION public.create_course_weeks() FROM PUBLIC, anon, authenticated;

UPDATE public.assignments
SET week_number = LEAST(15, GREATEST(1, week_number));

UPDATE public.resources
SET week_number = LEAST(15, GREATEST(1, week_number));

ALTER TABLE public.assignments
  DROP CONSTRAINT IF EXISTS assignments_week_number_check,
  ADD COLUMN course_week_id UUID;

ALTER TABLE public.resources
  DROP CONSTRAINT IF EXISTS resources_week_number_check,
  ADD COLUMN course_week_id UUID;

UPDATE public.assignments AS assignment
SET course_week_id = course_week.id
FROM public.course_weeks AS course_week
WHERE course_week.course_id = assignment.course_id
  AND course_week.week_number = assignment.week_number;

UPDATE public.resources AS resource
SET course_week_id = course_week.id
FROM public.course_weeks AS course_week
WHERE course_week.course_id = resource.course_id
  AND course_week.week_number = resource.week_number;

ALTER TABLE public.assignments
  ALTER COLUMN course_week_id SET NOT NULL,
  ADD CONSTRAINT assignments_week_number_check CHECK (week_number BETWEEN 1 AND 15),
  ADD CONSTRAINT assignments_course_week_course_fkey
    FOREIGN KEY (course_week_id, course_id)
    REFERENCES public.course_weeks(id, course_id)
    ON DELETE CASCADE;

ALTER TABLE public.resources
  ALTER COLUMN course_week_id SET NOT NULL,
  ADD CONSTRAINT resources_week_number_check CHECK (week_number BETWEEN 1 AND 15),
  ADD CONSTRAINT resources_course_week_course_fkey
    FOREIGN KEY (course_week_id, course_id)
    REFERENCES public.course_weeks(id, course_id)
    ON DELETE CASCADE;

CREATE INDEX assignments_course_week_idx ON public.assignments (course_week_id);
CREATE INDEX resources_course_week_idx ON public.resources (course_week_id);

CREATE OR REPLACE FUNCTION public.sync_activity_course_week()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF NEW.course_week_id IS NULL THEN
    SELECT course_week.id, course_week.week_number
    INTO NEW.course_week_id, NEW.week_number
    FROM public.course_weeks AS course_week
    WHERE course_week.course_id = NEW.course_id
      AND course_week.week_number = NEW.week_number;
  ELSE
    SELECT course_week.week_number
    INTO NEW.week_number
    FROM public.course_weeks AS course_week
    WHERE course_week.id = NEW.course_week_id
      AND course_week.course_id = NEW.course_id;
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La semana indicada no pertenece al curso seleccionado.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER assignments_sync_course_week
  BEFORE INSERT OR UPDATE OF course_id, course_week_id, week_number
  ON public.assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_activity_course_week();

CREATE TRIGGER resources_sync_course_week
  BEFORE INSERT OR UPDATE OF course_id, course_week_id, week_number
  ON public.resources
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_activity_course_week();

ALTER TABLE public.course_weeks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.course_weeks FROM anon, authenticated;
GRANT SELECT ON public.course_weeks TO authenticated;
GRANT UPDATE (is_active, starts_on, ends_on) ON public.course_weeks TO authenticated;

CREATE POLICY course_weeks_select_teacher_or_active_student
  ON public.course_weeks
  FOR SELECT TO authenticated
  USING (
    public.is_course_teacher(course_id)
    OR (is_active AND public.is_enrolled_student(course_id))
  );

CREATE POLICY course_weeks_manage_course_teacher
  ON public.course_weeks
  FOR ALL TO authenticated
  USING (public.is_course_teacher(course_id))
  WITH CHECK (public.is_course_teacher(course_id));

CREATE POLICY course_weeks_master_admin_all
  ON public.course_weeks
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS assignments_select_course_member ON public.assignments;
CREATE POLICY assignments_select_course_member ON public.assignments
  FOR SELECT TO authenticated
  USING (
    public.is_course_teacher(course_id)
    OR (
      is_published
      AND public.is_enrolled_student(course_id)
      AND EXISTS (
        SELECT 1
        FROM public.course_weeks AS course_week
        WHERE course_week.id = assignments.course_week_id
          AND course_week.is_active
      )
    )
  );

DROP POLICY IF EXISTS assignments_insert_course_teacher ON public.assignments;
CREATE POLICY assignments_insert_course_teacher ON public.assignments
  FOR INSERT TO authenticated
  WITH CHECK (public.is_course_teacher(course_id));

DROP POLICY IF EXISTS assignments_update_course_teacher ON public.assignments;
CREATE POLICY assignments_update_course_teacher ON public.assignments
  FOR UPDATE TO authenticated
  USING (public.is_course_teacher(course_id))
  WITH CHECK (public.is_course_teacher(course_id));

DROP POLICY IF EXISTS assignments_delete_course_teacher ON public.assignments;
CREATE POLICY assignments_delete_course_teacher ON public.assignments
  FOR DELETE TO authenticated
  USING (public.is_course_teacher(course_id));

DROP POLICY IF EXISTS resources_select_course_member ON public.resources;
CREATE POLICY resources_select_course_member ON public.resources
  FOR SELECT TO authenticated
  USING (
    public.is_course_teacher(course_id)
    OR (
      is_published
      AND public.is_enrolled_student(course_id)
      AND EXISTS (
        SELECT 1
        FROM public.course_weeks AS course_week
        WHERE course_week.id = resources.course_week_id
          AND course_week.is_active
      )
    )
  );

DROP POLICY IF EXISTS resources_insert_course_teacher ON public.resources;
CREATE POLICY resources_insert_course_teacher ON public.resources
  FOR INSERT TO authenticated
  WITH CHECK (public.is_course_teacher(course_id));

DROP POLICY IF EXISTS resources_update_course_teacher ON public.resources;
CREATE POLICY resources_update_course_teacher ON public.resources
  FOR UPDATE TO authenticated
  USING (public.is_course_teacher(course_id))
  WITH CHECK (public.is_course_teacher(course_id));

DROP POLICY IF EXISTS resources_delete_course_teacher ON public.resources;
CREATE POLICY resources_delete_course_teacher ON public.resources
  FOR DELETE TO authenticated
  USING (public.is_course_teacher(course_id));

DROP POLICY IF EXISTS assignments_master_admin_all ON public.assignments;
CREATE POLICY assignments_master_admin_all ON public.assignments
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS resources_master_admin_all ON public.resources;
CREATE POLICY resources_master_admin_all ON public.resources
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS assignment_submissions_insert_enrolled_student ON public.assignment_submissions;
CREATE POLICY assignment_submissions_insert_enrolled_student ON public.assignment_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    public.can_access_school_module('intranet')
    AND student_id = (SELECT auth.uid())
    AND public.is_enrolled_student(course_id)
    AND EXISTS (
      SELECT 1
      FROM public.assignments AS assignment
      JOIN public.course_weeks AS course_week
        ON course_week.id = assignment.course_week_id
       AND course_week.course_id = assignment.course_id
      WHERE assignment.id = assignment_submissions.assignment_id
        AND assignment.course_id = assignment_submissions.course_id
        AND assignment.is_published
        AND course_week.is_active
    )
  );

DROP POLICY IF EXISTS assignment_submissions_update_course_teacher ON public.assignment_submissions;
CREATE POLICY assignment_submissions_update_course_teacher ON public.assignment_submissions
  FOR UPDATE TO authenticated
  USING (public.is_course_teacher(course_id))
  WITH CHECK (public.is_course_teacher(course_id));
REVOKE UPDATE ON public.assignment_submissions FROM authenticated;
GRANT UPDATE (grade, feedback) ON public.assignment_submissions TO authenticated;

CREATE TABLE public.course_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_title TEXT NOT NULL,
  assignment_title TEXT NOT NULL,
  assignment_description TEXT NOT NULL,
  due_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ,
  CONSTRAINT course_notifications_assignment_student_unique UNIQUE (assignment_id, student_id)
);

CREATE INDEX course_notifications_student_created_idx
  ON public.course_notifications (student_id, created_at DESC);
CREATE INDEX course_notifications_course_created_idx
  ON public.course_notifications (course_id, created_at DESC);

ALTER TABLE public.course_notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.course_notifications FROM anon, authenticated;
GRANT SELECT, UPDATE (read_at) ON public.course_notifications TO authenticated;

CREATE POLICY course_notifications_select_student_or_teacher
  ON public.course_notifications
  FOR SELECT TO authenticated
  USING (
    (
      student_id = (SELECT auth.uid())
      AND EXISTS (
        SELECT 1
        FROM public.assignments AS assignment
        JOIN public.course_weeks AS course_week
          ON course_week.id = assignment.course_week_id
         AND course_week.course_id = assignment.course_id
        WHERE assignment.id = course_notifications.assignment_id
          AND assignment.is_published
          AND course_week.is_active
      )
    )
    OR public.is_course_teacher(course_id)
  );

CREATE POLICY course_notifications_mark_own_read
  ON public.course_notifications
  FOR UPDATE TO authenticated
  USING (student_id = (SELECT auth.uid()))
  WITH CHECK (student_id = (SELECT auth.uid()));

CREATE POLICY course_notifications_master_admin_all
  ON public.course_notifications
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

CREATE OR REPLACE FUNCTION public.create_assignment_course_notifications(target_assignment_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  INSERT INTO public.course_notifications (
    assignment_id,
    course_id,
    student_id,
    course_title,
    assignment_title,
    assignment_description,
    due_at
  )
  SELECT
    assignment.id,
    assignment.course_id,
    enrollment.student_id,
    course.title,
    assignment.title,
    assignment.description,
    assignment.due_at
  FROM public.assignments AS assignment
  JOIN public.course_weeks AS course_week
    ON course_week.id = assignment.course_week_id
   AND course_week.course_id = assignment.course_id
  JOIN public.courses AS course ON course.id = assignment.course_id
  JOIN public.enrollments AS enrollment ON enrollment.course_id = assignment.course_id
  JOIN public.profiles AS student ON student.id = enrollment.student_id
  WHERE assignment.id = target_assignment_id
    AND assignment.is_published
    AND assignment.due_at IS NOT NULL
    AND char_length(btrim(assignment.description)) > 0
    AND course_week.is_active
    AND student.role = 'alumno'
    AND student.is_active
  ON CONFLICT (assignment_id, student_id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_assignment_course_students()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  PERFORM public.create_assignment_course_notifications(NEW.id);
  RETURN NEW;
END;
$$;

CREATE TRIGGER assignments_notify_enrolled_students
  AFTER INSERT OR UPDATE OF is_published, due_at, description, course_week_id
  ON public.assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_assignment_course_students();

CREATE OR REPLACE FUNCTION public.notify_activated_week_assignments()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  target_assignment_id UUID;
BEGIN
  IF NEW.is_active AND NOT OLD.is_active THEN
    FOR target_assignment_id IN
      SELECT assignment.id
      FROM public.assignments AS assignment
      WHERE assignment.course_week_id = NEW.id
    LOOP
      PERFORM public.create_assignment_course_notifications(target_assignment_id);
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER course_weeks_notify_assignments_on_activation
  AFTER UPDATE OF is_active ON public.course_weeks
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_activated_week_assignments();

REVOKE ALL ON FUNCTION public.create_assignment_course_notifications(UUID),
  public.notify_assignment_course_students(),
  public.notify_activated_week_assignments()
  FROM PUBLIC, anon, authenticated;
