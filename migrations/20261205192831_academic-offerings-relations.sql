-- Relaciona la ficha institucional del alumno y cada oferta impartida con el catálogo curricular.
ALTER TABLE public.school_students
  ADD COLUMN academic_program_id UUID REFERENCES public.academic_programs(id) ON DELETE SET NULL;

ALTER TABLE public.curriculum_courses
  ADD CONSTRAINT curriculum_courses_id_program_key UNIQUE (id, academic_program_id);

CREATE INDEX school_students_program_idx
  ON public.school_students (academic_program_id);

ALTER TABLE public.courses
  ADD COLUMN curriculum_course_id UUID,
  ADD COLUMN schedule_text TEXT NOT NULL DEFAULT '' CHECK (char_length(schedule_text) <= 200),
  ADD COLUMN syllabus_url TEXT CHECK (syllabus_url IS NULL OR syllabus_url ~* '^https://'),
  ADD CONSTRAINT courses_curriculum_program_fkey
    FOREIGN KEY (curriculum_course_id, academic_program_id)
    REFERENCES public.curriculum_courses(id, academic_program_id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT;

CREATE INDEX courses_curriculum_course_idx
  ON public.courses (curriculum_course_id);

-- Completa el programa de la oferta desde la asignatura y rechaza asociaciones incompatibles.
CREATE OR REPLACE FUNCTION public.sync_course_curriculum_program()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  curriculum_program_id UUID;
BEGIN
  IF NEW.curriculum_course_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT cc.academic_program_id
  INTO curriculum_program_id
  FROM public.curriculum_courses AS cc
  WHERE cc.id = NEW.curriculum_course_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La asignatura curricular indicada no existe.';
  END IF;

  IF NEW.academic_program_id IS NULL THEN
    NEW.academic_program_id := curriculum_program_id;
  ELSIF NEW.academic_program_id <> curriculum_program_id THEN
    RAISE EXCEPTION 'La asignatura curricular y el curso deben pertenecer al mismo programa.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER courses_sync_curriculum_program
  BEFORE INSERT OR UPDATE OF curriculum_course_id, academic_program_id
  ON public.courses
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_course_curriculum_program();

-- Impide crear matrículas que no correspondan a la carrera vigente del alumno.
CREATE OR REPLACE FUNCTION public.validate_enrollment_program()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  student_program_id UUID;
  course_program_id UUID;
BEGIN
  SELECT student.academic_program_id
  INTO student_program_id
  FROM public.school_students AS student
  WHERE student.profile_id = NEW.student_id;

  SELECT course.academic_program_id
  INTO course_program_id
  FROM public.courses AS course
  WHERE course.id = NEW.course_id;

  IF student_program_id IS NOT NULL
    AND student_program_id IS DISTINCT FROM course_program_id THEN
    RAISE EXCEPTION 'La matrícula debe corresponder al programa académico del alumno.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER enrollments_validate_program
  BEFORE INSERT OR UPDATE OF student_id, course_id
  ON public.enrollments
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_enrollment_program();

-- Autoriza lecturas académicas solo a las personas con relación institucional verificable.
CREATE OR REPLACE FUNCTION public.can_view_academic_program(target_program_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT public.is_master_admin()
    OR EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      JOIN public.school_students AS student ON student.profile_id = profile.id
      WHERE profile.id = (SELECT auth.uid())
        AND profile.role = 'alumno'
        AND profile.is_active
        AND student.is_active
        AND student.academic_program_id = target_program_id
        AND public.can_access_school_module('academico')
    )
    OR EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      JOIN public.school_families AS family ON family.profile_id = profile.id
      JOIN public.school_students AS student ON student.family_id = family.id
      WHERE profile.id = (SELECT auth.uid())
        AND profile.role = 'familia'
        AND profile.is_active
        AND family.is_active
        AND student.is_active
        AND student.academic_program_id = target_program_id
        AND public.can_access_school_module('academico')
    )
    OR EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      JOIN public.courses AS course ON course.teacher_id = profile.id
      WHERE profile.id = (SELECT auth.uid())
        AND profile.role = 'docente'
        AND profile.is_active
        AND course.academic_program_id = target_program_id
        AND (
          public.can_access_school_module('academico')
          OR public.can_access_school_module('intranet')
        )
    )
    OR EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      JOIN public.enrollments AS enrollment ON enrollment.student_id = profile.id
      JOIN public.courses AS course ON course.id = enrollment.course_id
      WHERE profile.id = (SELECT auth.uid())
        AND profile.role = 'alumno'
        AND profile.is_active
        AND course.academic_program_id = target_program_id
        AND public.can_access_school_module('academico')
    );
$$;

REVOKE ALL ON FUNCTION public.can_view_academic_program(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_academic_program(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_family_of_student(target_student_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    JOIN public.school_families AS family ON family.profile_id = profile.id
    JOIN public.school_students AS student ON student.family_id = family.id
    WHERE profile.id = (SELECT auth.uid())
      AND profile.role = 'familia'
      AND profile.is_active
      AND family.is_active
      AND student.is_active
      AND student.profile_id = target_student_id
      AND public.can_access_school_module('academico')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_family_of_course(target_course_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    JOIN public.school_families AS family ON family.profile_id = profile.id
    JOIN public.school_students AS student ON student.family_id = family.id
    JOIN public.enrollments AS enrollment ON enrollment.student_id = student.profile_id
    WHERE profile.id = (SELECT auth.uid())
      AND profile.role = 'familia'
      AND profile.is_active
      AND family.is_active
      AND student.is_active
      AND enrollment.course_id = target_course_id
      AND public.can_access_school_module('academico')
  );
$$;

REVOKE ALL ON FUNCTION public.is_family_of_student(UUID),
  public.is_family_of_course(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_family_of_student(UUID),
  public.is_family_of_course(UUID) TO authenticated;

CREATE POLICY courses_select_family_student_courses
  ON public.courses
  FOR SELECT TO authenticated
  USING (public.is_active_user() AND public.is_family_of_course(id));

CREATE POLICY enrollments_select_family_student_courses
  ON public.enrollments
  FOR SELECT TO authenticated
  USING (public.is_active_user() AND public.is_family_of_student(student_id));

CREATE POLICY academic_programs_select_related_profiles
  ON public.academic_programs
  FOR SELECT TO authenticated
  USING (public.can_view_academic_program(id));

CREATE POLICY curriculum_courses_select_related_profiles
  ON public.curriculum_courses
  FOR SELECT TO authenticated
  USING (public.can_view_academic_program(academic_program_id));