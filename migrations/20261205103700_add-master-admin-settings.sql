ALTER TABLE public.profiles
  DROP CONSTRAINT profiles_role_check,
  DROP CONSTRAINT profiles_institutional_code_role_check,
  ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('alumno', 'docente', 'administrador_maestro')),
  ADD CONSTRAINT profiles_institutional_code_role_check CHECK (
    (role = 'docente' AND institutional_code ~ '^DOC-[A-Z0-9-]+$')
    OR (role = 'alumno' AND institutional_code ~ '^EST-[A-Z0-9-]+$')
    OR (role = 'administrador_maestro' AND institutional_code ~ '^ADM-[A-Z0-9-]+$')
  );

CREATE FUNCTION public.is_master_admin()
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
  );
$$;

REVOKE ALL ON FUNCTION public.is_master_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_master_admin() TO authenticated;

CREATE POLICY profiles_master_admin_all ON public.profiles
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

CREATE POLICY academic_programs_master_admin_all ON public.academic_programs
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

CREATE POLICY curriculum_courses_master_admin_all ON public.curriculum_courses
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

CREATE POLICY courses_master_admin_all ON public.courses
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

CREATE POLICY enrollments_master_admin_all ON public.enrollments
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

CREATE POLICY assignments_master_admin_all ON public.assignments
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

CREATE POLICY resources_master_admin_all ON public.resources
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

CREATE POLICY admission_contacts_master_admin_select ON public.admission_contacts
  FOR SELECT TO authenticated
  USING (public.is_master_admin());

CREATE POLICY assignment_submissions_master_admin_all ON public.assignment_submissions
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles, public.academic_programs,
  public.curriculum_courses, public.courses, public.enrollments, public.assignments,
  public.resources, public.assignment_submissions TO authenticated;
GRANT SELECT ON public.admission_contacts TO authenticated;

CREATE POLICY storage_objects_master_admin_select ON storage.objects
  FOR SELECT TO authenticated
  USING (public.is_master_admin());

CREATE POLICY storage_objects_master_admin_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (public.is_master_admin());

CREATE POLICY storage_objects_master_admin_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

CREATE POLICY storage_objects_master_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (public.is_master_admin());

CREATE TABLE public.site_settings (
  key TEXT PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_]{1,63}$'),
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.site_settings (key, value)
VALUES (
  'login_gallery',
  '{"images":["assets/img/fondo-login.jpg"],"intervalSeconds":8}'::jsonb
);

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY site_settings_public_login_gallery ON public.site_settings
  FOR SELECT TO anon, authenticated
  USING (key = 'login_gallery');

CREATE POLICY site_settings_master_admin_all ON public.site_settings
  FOR ALL TO authenticated
  USING (public.is_master_admin())
  WITH CHECK (public.is_master_admin());

REVOKE ALL ON public.site_settings FROM anon, authenticated;
GRANT SELECT ON public.site_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.site_settings TO authenticated;
