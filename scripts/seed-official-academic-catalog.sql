-- Carga las 13 carreras y un curso base por carrera confirmados por la institución.
-- Inserta nombres, cursos e imágenes aprobados; despublica los datos demo existentes.
-- Reejecutable: actualiza por nombre/código y evita insertar duplicados.
-- Requiere las migraciones base, de currículo y de relaciones académicas aplicadas.

BEGIN;

CREATE TEMP TABLE official_catalog_seed (
  program_name TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  image_url TEXT NOT NULL,
  display_order INTEGER NOT NULL,
  course_code TEXT NOT NULL UNIQUE,
  course_title TEXT NOT NULL
) ON COMMIT DROP;

INSERT INTO pg_temp.official_catalog_seed (
  program_name, category, image_url, display_order, course_code, course_title
)
VALUES
  ('Ingeniería de Sistemas e Informática', 'Facultad de Ingeniería', 'assets/img/carrera-sistemas.jpg', 1, 'SIS-101', 'Fundamentos de Programación'),
  ('Ingeniería Civil', 'Facultad de Ingeniería', 'assets/img/carrera-civil.jpg', 2, 'CIV-101', 'Estática y Resistencia de Materiales'),
  ('Ingeniería Industrial', 'Facultad de Ingeniería', 'assets/img/carrera-industrial.jpg', 3, 'IND-101', 'Gestión de Operaciones'),
  ('Ingeniería Mecánica y Electrónica', 'Facultad de Ingeniería', 'assets/img/carrera-mecanica.jpg', 4, 'MEC-101', 'Termodinámica Aplicada'),
  ('Administración de Empresas', 'Facultad de Ciencias Empresariales y Económicas', 'assets/img/carrera-administracion.jpg', 5, 'ADM-101', 'Fundamentos de Administración'),
  ('Contabilidad y Finanzas', 'Facultad de Ciencias Empresariales y Económicas', 'assets/img/carrera-contabilidad.jpg', 6, 'CON-101', 'Contabilidad General'),
  ('Marketing y Negocios Internacionales', 'Facultad de Ciencias Empresariales y Económicas', 'assets/img/carrera-marketing.jpg', 7, 'MKT-101', 'Estrategia de Marketing'),
  ('Medicina Humana', 'Facultad de Ciencias de la Salud', 'assets/img/carrera-medicina.jpg', 8, 'MED-101', 'Anatomía Humana'),
  ('Enfermería', 'Facultad de Ciencias de la Salud', 'assets/img/carrera-enfermeria.jpg', 9, 'ENF-101', 'Fundamentos de Enfermería'),
  ('Psicología', 'Facultad de Ciencias de la Salud', 'assets/img/carrera-psicologia.jpg', 10, 'PSI-101', 'Psicología General'),
  ('Derecho y Ciencias Políticas', 'Facultad de Letras, Derecho y Humanidades', 'assets/img/carrera-derecho.jpg', 11, 'DER-101', 'Introducción al Derecho'),
  ('Educación y Humanidades', 'Facultad de Letras, Derecho y Humanidades', 'assets/img/carrera-educacion.jpg', 12, 'EDU-101', 'Pedagogía General'),
  ('Comunicación y Publicidad', 'Facultad de Letras, Derecho y Humanidades', 'assets/img/carrera-comunicacion.jpg', 13, 'COM-101', 'Teoría de la Comunicación');

UPDATE public.academic_programs
SET is_published = false
WHERE name ILIKE '%(DEMO)%'
   OR description ILIKE '%demostración%'
   OR description ILIKE '%demostracion%';

UPDATE public.curriculum_courses AS curriculum
SET is_published = false
FROM public.academic_programs AS program
WHERE curriculum.academic_program_id = program.id
  AND (
    program.name ILIKE '%(DEMO)%'
    OR program.description ILIKE '%demostración%'
    OR program.description ILIKE '%demostracion%'
  );

UPDATE public.courses AS course
SET is_published = false
WHERE course.academic_program_id IN (
  SELECT program.id
  FROM public.academic_programs AS program
  WHERE program.name ILIKE '%(DEMO)%'
     OR program.description ILIKE '%demostración%'
     OR program.description ILIKE '%demostracion%'
)
   OR course.description ILIKE '%demostración%'
   OR course.description ILIKE '%demostracion%'
   OR course.term ILIKE '%DEMO%';

WITH ranked_matches AS (
  SELECT
    program.id,
    seed.program_name,
    seed.category,
    seed.image_url,
    seed.display_order,
    row_number() OVER (
      PARTITION BY seed.program_name
      ORDER BY program.created_at, program.id
    ) AS match_number
  FROM public.academic_programs AS program
  JOIN pg_temp.official_catalog_seed AS seed
    ON lower(btrim(program.name)) = lower(btrim(seed.program_name))
)
UPDATE public.academic_programs AS program
SET name = ranked.program_name,
    category = ranked.category,
    description = '',
    image_url = ranked.image_url,
    display_order = ranked.display_order,
    is_published = ranked.match_number = 1
FROM ranked_matches AS ranked
WHERE program.id = ranked.id;

INSERT INTO public.academic_programs (
  id, name, category, description, image_url, display_order, is_published
)
SELECT
  gen_random_uuid(),
  seed.program_name,
  seed.category,
  '',
  seed.image_url,
  seed.display_order,
  true
FROM pg_temp.official_catalog_seed AS seed
WHERE NOT EXISTS (
  SELECT 1
  FROM public.academic_programs AS existing
  WHERE lower(btrim(existing.name)) = lower(btrim(seed.program_name))
);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_temp.official_catalog_seed AS seed
    JOIN public.academic_programs AS program
      ON lower(btrim(program.name)) = lower(btrim(seed.program_name))
     AND program.is_published
    JOIN public.courses AS course
      ON course.code = seed.course_code
    WHERE (
      course.academic_program_id IS NOT NULL
      AND course.academic_program_id <> program.id
    )
    OR (
      course.curriculum_course_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1
        FROM public.curriculum_courses AS curriculum
        WHERE curriculum.id = course.curriculum_course_id
          AND curriculum.academic_program_id = program.id
      )
    )
  ) THEN
    RAISE EXCEPTION 'Un código de curso ya está asociado a otro programa o a una malla incompatible; revisa esos cursos antes de continuar.';
  END IF;
END;
$$;

INSERT INTO public.courses (
  id, code, title, description, term, academic_program_id, teacher_id, is_published
)
SELECT
  gen_random_uuid(),
  seed.course_code,
  seed.course_title,
  '',
  NULL,
  program.id,
  NULL,
  true
FROM pg_temp.official_catalog_seed AS seed
JOIN public.academic_programs AS program
  ON lower(btrim(program.name)) = lower(btrim(seed.program_name))
 AND program.is_published
ON CONFLICT (code) DO UPDATE
SET title = EXCLUDED.title,
    academic_program_id = EXCLUDED.academic_program_id,
    is_published = true;

SELECT
  program.id,
  program.name,
  program.image_url,
  program.is_published,
  course.code AS course_code,
  course.title AS course_title,
  course.is_published AS course_is_published
FROM pg_temp.official_catalog_seed AS seed
JOIN public.academic_programs AS program
  ON lower(btrim(program.name)) = lower(btrim(seed.program_name))
 AND program.is_published
JOIN public.courses AS course
  ON course.code = seed.course_code
ORDER BY seed.display_order;

COMMIT;
