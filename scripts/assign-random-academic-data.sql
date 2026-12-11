-- Asigna programas/cursos existentes a perfiles alumno y docente.
-- Acepta cursos publicados o cursos referenciales explícitamente marcados como tales.
-- Reemplaza las matrículas de alumnos y reasigna todos los cursos a docentes al azar.

BEGIN;

DO $$
DECLARE
  student_count BIGINT;
  teacher_count BIGINT;
  course_count BIGINT;
BEGIN
  SELECT count(*) INTO student_count
  FROM public.profiles
  WHERE role = 'alumno';

  SELECT count(*) INTO teacher_count
  FROM public.profiles
  WHERE role = 'docente';

  IF student_count > 0 AND NOT EXISTS (
    SELECT 1
    FROM public.courses AS course
    JOIN public.academic_programs AS program
      ON program.id = course.academic_program_id
    WHERE (program.is_published OR program.is_reference)
      AND (
        course.is_published
        OR (
          program.is_reference
          AND EXISTS (
            SELECT 1
            FROM public.curriculum_courses AS curriculum
            WHERE curriculum.id = course.curriculum_course_id
              AND curriculum.is_reference
          )
        )
      )
  ) THEN
    RAISE EXCEPTION 'No hay cursos publicados o referenciales asociados a programas válidos para asignar a los alumnos.';
  END IF;

  SELECT count(*) INTO course_count
  FROM public.courses AS course
  WHERE course.academic_program_id IS NOT NULL;

  IF teacher_count > course_count THEN
    RAISE EXCEPTION 'Hay % docentes y solo % cursos; no es posible asignar al menos un curso a cada docente.',
      teacher_count, course_count;
  END IF;
END;
$$;

WITH student_assignments AS (
  SELECT
    profile.id AS profile_id,
    profile.full_name,
    profile.is_active,
    (
      SELECT course.academic_program_id
      FROM public.courses AS course
      JOIN public.academic_programs AS program
        ON program.id = course.academic_program_id
      WHERE (program.is_published OR program.is_reference)
        AND (
          course.is_published
          OR (
            program.is_reference
            AND EXISTS (
              SELECT 1
              FROM public.curriculum_courses AS curriculum
              WHERE curriculum.id = course.curriculum_course_id
                AND curriculum.is_reference
            )
          )
        )
      GROUP BY course.academic_program_id
      ORDER BY random()
      LIMIT 1
    ) AS academic_program_id
  FROM public.profiles AS profile
  WHERE profile.role = 'alumno'
)
INSERT INTO public.school_students (
  student_code,
  first_name,
  last_name,
  profile_id,
  academic_program_id,
  is_active
)
SELECT
  'STU-' || substr(md5(profile_id::text), 1, 28),
  left(
    CASE
      WHEN char_length(split_part(full_name, ' ', 1)) >= 2
        THEN split_part(full_name, ' ', 1)
      ELSE 'Alumno'
    END,
    100
  ),
  left(
    CASE
      WHEN char_length(btrim(substr(full_name, char_length(split_part(full_name, ' ', 1)) + 1))) >= 2
        THEN btrim(substr(full_name, char_length(split_part(full_name, ' ', 1)) + 1))
      ELSE 'Sin apellido'
    END,
    120
  ),
  profile_id,
  academic_program_id,
  is_active
FROM student_assignments
ON CONFLICT (profile_id) DO UPDATE
SET academic_program_id = EXCLUDED.academic_program_id,
    is_active = EXCLUDED.is_active;

WITH teacher_pool AS (
  SELECT
    profile.id,
    row_number() OVER (ORDER BY random()) - 1 AS teacher_index
  FROM public.profiles AS profile
  WHERE profile.role = 'docente'
),
course_pool AS (
  SELECT
    course.id,
    row_number() OVER (ORDER BY random()) - 1 AS course_index
  FROM public.courses AS course
  WHERE course.academic_program_id IS NOT NULL
),
teacher_count AS (
  SELECT count(*) AS total
  FROM teacher_pool
),
assignments AS (
  SELECT course_pool.id AS course_id, teacher_pool.id AS teacher_id
  FROM course_pool
  CROSS JOIN teacher_count
  JOIN teacher_pool
    ON teacher_pool.teacher_index = course_pool.course_index % NULLIF(teacher_count.total, 0)
)
UPDATE public.courses AS course
SET teacher_id = assignments.teacher_id
FROM assignments
WHERE course.id = assignments.course_id;

DELETE FROM public.student_course_schedules AS schedule
USING public.profiles AS profile
WHERE schedule.student_id = profile.id
  AND profile.role = 'alumno';

DELETE FROM public.enrollments AS enrollment
USING public.profiles AS profile
WHERE enrollment.student_id = profile.id
  AND profile.role = 'alumno';

INSERT INTO public.enrollments (student_id, course_id)
SELECT student.profile_id, course.id
FROM public.school_students AS student
JOIN public.profiles AS profile
  ON profile.id = student.profile_id
 AND profile.role = 'alumno'
CROSS JOIN LATERAL (
  SELECT available_course.id
  FROM public.courses AS available_course
  JOIN public.academic_programs AS program
    ON program.id = available_course.academic_program_id
  WHERE available_course.academic_program_id = student.academic_program_id
    AND (program.is_published OR program.is_reference)
    AND (
      available_course.is_published
      OR (
        program.is_reference
        AND EXISTS (
          SELECT 1
          FROM public.curriculum_courses AS curriculum
          WHERE curriculum.id = available_course.curriculum_course_id
            AND curriculum.is_reference
        )
      )
    )
  ORDER BY random()
  LIMIT 3
) AS course;

COMMIT;
