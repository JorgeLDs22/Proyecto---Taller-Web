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

REVOKE ALL ON FUNCTION public.is_master_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_master_admin() TO authenticated;

ALTER TABLE public.school_role_permissions
  DROP CONSTRAINT IF EXISTS school_role_permissions_module_check;
DELETE FROM public.school_role_permissions
WHERE module = 'seguridad';
ALTER TABLE public.school_role_permissions
  ADD CONSTRAINT school_role_permissions_module_check
  CHECK (module IN ('academico', 'intranet', 'tesoreria', 'verano', 'talleres'));

INSERT INTO public.school_role_permissions (role, module, can_access, can_manage)
VALUES
  ('administrador_maestro', 'academico', true, true),
  ('administrador_maestro', 'intranet', true, true),
  ('docente', 'academico', true, false),
  ('docente', 'intranet', true, false),
  ('alumno', 'academico', true, false),
  ('alumno', 'intranet', true, false)
ON CONFLICT (role, module) DO UPDATE
SET can_access = EXCLUDED.can_access,
    can_manage = school_role_permissions.can_manage OR EXCLUDED.can_manage;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.profiles, public.school_students, public.academic_programs,
     public.courses, public.enrollments
  TO authenticated;

DROP POLICY IF EXISTS profiles_master_admin_all ON public.profiles;
CREATE POLICY profiles_master_admin_all ON public.profiles
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS school_students_master_admin_all ON public.school_students;
CREATE POLICY school_students_master_admin_all ON public.school_students
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS school_students_self_read ON public.school_students;
CREATE POLICY school_students_self_read ON public.school_students
  FOR SELECT TO authenticated
  USING (
    profile_id = (SELECT auth.uid())
    AND public.is_active_user()
    AND public.can_access_school_module('academico')
  );

DROP POLICY IF EXISTS academic_programs_master_admin_all ON public.academic_programs;
CREATE POLICY academic_programs_master_admin_all ON public.academic_programs
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS courses_master_admin_all ON public.courses;
CREATE POLICY courses_master_admin_all ON public.courses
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

DROP POLICY IF EXISTS enrollments_master_admin_all ON public.enrollments;
CREATE POLICY enrollments_master_admin_all ON public.enrollments
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

DROP POLICY IF EXISTS enrollments_select_self_or_teacher ON public.enrollments;
CREATE POLICY enrollments_select_self_or_teacher ON public.enrollments
  FOR SELECT TO authenticated
  USING (
    public.is_active_user()
    AND (
      (
        student_id = (SELECT auth.uid())
        AND public.can_access_school_module('academico')
      )
      OR (
        public.is_course_teacher(course_id)
        AND public.can_access_school_module('intranet')
      )
    )
  );
