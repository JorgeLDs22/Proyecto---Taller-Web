-- Solo para entornos de desarrollo/demo; nunca ejecutar en producción.
-- Requiere 5 perfiles alumno EST-DEMO-01..05 y 5 perfiles docente DOC-DEMO-01..05
-- ya creados y activos en InsForge Dashboard. Este archivo no crea usuarios ni contraseñas.

DO $$
BEGIN
  IF (
    SELECT count(*)
    FROM public.profiles
    WHERE role = 'alumno'
      AND is_active
      AND institutional_code IN (
        'EST-DEMO-01', 'EST-DEMO-02', 'EST-DEMO-03', 'EST-DEMO-04', 'EST-DEMO-05'
      )
  ) <> 5 THEN
    RAISE EXCEPTION 'Crea primero los cinco perfiles alumno de demostración en InsForge.';
  END IF;

  IF (
    SELECT count(*)
    FROM public.profiles
    WHERE role = 'docente'
      AND is_active
      AND institutional_code IN (
        'DOC-DEMO-01', 'DOC-DEMO-02', 'DOC-DEMO-03', 'DOC-DEMO-04', 'DOC-DEMO-05'
      )
  ) <> 5 THEN
    RAISE EXCEPTION 'Crea primero los cinco perfiles docente de demostración en InsForge.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.school_students AS student
    JOIN public.profiles AS profile ON profile.id = student.profile_id
    WHERE profile.institutional_code IN (
      'EST-DEMO-01', 'EST-DEMO-02', 'EST-DEMO-03', 'EST-DEMO-04', 'EST-DEMO-05'
    )
      AND student.student_code <> profile.institutional_code
  ) THEN
    RAISE EXCEPTION 'Un perfil alumno demo ya está vinculado a otra ficha; revisa los vínculos antes de sembrar.';
  END IF;
END;
$$;

WITH demo_programs(name, category, description, display_order) AS (
  VALUES
    ('Ingeniería de Sistemas (DEMO)', 'Ingeniería', 'Programa sintético de demostración; no representa una oferta oficial.', 1),
    ('Ingeniería Civil (DEMO)', 'Ingeniería', 'Programa sintético de demostración; no representa una oferta oficial.', 2),
    ('Administración (DEMO)', 'Gestión', 'Programa sintético de demostración; no representa una oferta oficial.', 3),
    ('Medicina (DEMO)', 'Salud', 'Programa sintético de demostración; no representa una oferta oficial.', 4),
    ('Derecho (DEMO)', 'Humanidades', 'Programa sintético de demostración; no representa una oferta oficial.', 5)
)
INSERT INTO public.academic_programs (name, category, description, display_order, is_published)
SELECT demo.name, demo.category, demo.description, demo.display_order, false
FROM demo_programs AS demo
WHERE NOT EXISTS (
  SELECT 1
  FROM public.academic_programs AS existing
  WHERE existing.name = demo.name
);

WITH demo_curriculum(program_name, course_code, name, cycle, credits, display_order) AS (
  VALUES
    ('Ingeniería de Sistemas (DEMO)', 'SIS101', 'Algoritmos y Programación', 1, 4.0, 1),
    ('Ingeniería de Sistemas (DEMO)', 'SIS102', 'Estructuras de Datos', 2, 4.0, 2),
    ('Ingeniería de Sistemas (DEMO)', 'SIS201', 'Bases de Datos', 3, 4.0, 3),
    ('Ingeniería de Sistemas (DEMO)', 'SIS202', 'Redes y Comunicaciones', 4, 3.0, 4),
    ('Ingeniería Civil (DEMO)', 'CIV101', 'Dibujo Técnico', 1, 3.0, 1),
    ('Ingeniería Civil (DEMO)', 'MAT110', 'Cálculo Diferencial', 1, 4.0, 2),
    ('Ingeniería Civil (DEMO)', 'CIV102', 'Geología General', 2, 3.0, 3),
    ('Ingeniería Civil (DEMO)', 'CIV201', 'Mecánica de Materiales', 3, 4.0, 4),
    ('Administración (DEMO)', 'ADM101', 'Fundamentos de Administración', 1, 3.0, 1),
    ('Administración (DEMO)', 'ECO101', 'Economía General', 1, 4.0, 2),
    ('Administración (DEMO)', 'CON101', 'Contabilidad para la Gestión', 2, 4.0, 3),
    ('Administración (DEMO)', 'ADM201', 'Gestión de Procesos', 3, 3.0, 4),
    ('Medicina (DEMO)', 'MED101', 'Anatomía Humana I', 1, 6.0, 1),
    ('Medicina (DEMO)', 'BIO101', 'Biología Celular', 1, 4.0, 2),
    ('Medicina (DEMO)', 'MED102', 'Histología Básica', 2, 5.0, 3),
    ('Medicina (DEMO)', 'SAL201', 'Fisiología Humana', 3, 5.0, 4),
    ('Derecho (DEMO)', 'DER101', 'Introducción al Derecho', 1, 4.0, 1),
    ('Derecho (DEMO)', 'DER102', 'Teoría del Estado', 1, 3.0, 2),
    ('Derecho (DEMO)', 'DER201', 'Derecho Constitucional', 2, 4.0, 3),
    ('Derecho (DEMO)', 'DER301', 'Derecho Civil I', 3, 4.0, 4)
)
INSERT INTO public.curriculum_courses (
  academic_program_id, course_code, name, cycle, credits, display_order, is_published
)
SELECT program.id, demo.course_code, demo.name, demo.cycle, demo.credits, demo.display_order, false
FROM demo_curriculum AS demo
JOIN public.academic_programs AS program ON program.name = demo.program_name
ON CONFLICT (academic_program_id, course_code) DO UPDATE
SET name = EXCLUDED.name,
    cycle = EXCLUDED.cycle,
    credits = EXCLUDED.credits,
    display_order = EXCLUDED.display_order,
    is_published = false;

WITH demo_offerings(course_code, curriculum_code, program_name, teacher_code, schedule_text, syllabus_url) AS (
  VALUES
    ('SIS101-D01', 'SIS101', 'Ingeniería de Sistemas (DEMO)', 'DOC-DEMO-01', 'Lunes y miércoles · 08:00–10:00 · Aula demo S-101', 'https://demo.invalid/syllabi/sis101.pdf'),
    ('SIS102-D01', 'SIS102', 'Ingeniería de Sistemas (DEMO)', 'DOC-DEMO-01', 'Martes y jueves · 10:00–12:00 · Laboratorio demo S-02', 'https://demo.invalid/syllabi/sis102.pdf'),
    ('SIS201-D01', 'SIS201', 'Ingeniería de Sistemas (DEMO)', 'DOC-DEMO-01', 'Viernes · 08:00–12:00 · Laboratorio demo S-03', 'https://demo.invalid/syllabi/sis201.pdf'),
    ('SIS202-D01', 'SIS202', 'Ingeniería de Sistemas (DEMO)', 'DOC-DEMO-01', 'Martes · 14:00–17:00 · Laboratorio demo S-04', 'https://demo.invalid/syllabi/sis202.pdf'),
    ('CIV101-D02', 'CIV101', 'Ingeniería Civil (DEMO)', 'DOC-DEMO-02', 'Lunes y miércoles · 10:00–12:00 · Taller demo C-01', 'https://demo.invalid/syllabi/civ101.pdf'),
    ('MAT110-D02', 'MAT110', 'Ingeniería Civil (DEMO)', 'DOC-DEMO-02', 'Martes y jueves · 08:00–10:00 · Aula demo C-02', 'https://demo.invalid/syllabi/mat110.pdf'),
    ('CIV102-D02', 'CIV102', 'Ingeniería Civil (DEMO)', 'DOC-DEMO-02', 'Miércoles · 14:00–18:00 · Laboratorio demo C-03', 'https://demo.invalid/syllabi/civ102.pdf'),
    ('CIV201-D02', 'CIV201', 'Ingeniería Civil (DEMO)', 'DOC-DEMO-02', 'Viernes · 08:00–12:00 · Laboratorio demo C-04', 'https://demo.invalid/syllabi/civ201.pdf'),
    ('ADM101-D03', 'ADM101', 'Administración (DEMO)', 'DOC-DEMO-03', 'Lunes y miércoles · 08:00–10:00 · Aula demo A-01', 'https://demo.invalid/syllabi/adm101.pdf'),
    ('ECO101-D03', 'ECO101', 'Administración (DEMO)', 'DOC-DEMO-03', 'Martes y jueves · 10:00–12:00 · Aula demo A-02', 'https://demo.invalid/syllabi/eco101.pdf'),
    ('CON101-D03', 'CON101', 'Administración (DEMO)', 'DOC-DEMO-03', 'Miércoles · 14:00–18:00 · Aula demo A-03', 'https://demo.invalid/syllabi/con101.pdf'),
    ('ADM201-D03', 'ADM201', 'Administración (DEMO)', 'DOC-DEMO-03', 'Viernes · 09:00–12:00 · Aula demo A-04', 'https://demo.invalid/syllabi/adm201.pdf'),
    ('MED101-D04', 'MED101', 'Medicina (DEMO)', 'DOC-DEMO-04', 'Lunes · 08:00–14:00 · Laboratorio demo M-01', 'https://demo.invalid/syllabi/med101.pdf'),
    ('BIO101-D04', 'BIO101', 'Medicina (DEMO)', 'DOC-DEMO-04', 'Martes y jueves · 08:00–10:00 · Laboratorio demo M-02', 'https://demo.invalid/syllabi/bio101.pdf'),
    ('MED102-D04', 'MED102', 'Medicina (DEMO)', 'DOC-DEMO-04', 'Miércoles · 08:00–13:00 · Laboratorio demo M-03', 'https://demo.invalid/syllabi/med102.pdf'),
    ('SAL201-D04', 'SAL201', 'Medicina (DEMO)', 'DOC-DEMO-04', 'Viernes · 08:00–13:00 · Aula demo M-04', 'https://demo.invalid/syllabi/sal201.pdf'),
    ('DER101-D05', 'DER101', 'Derecho (DEMO)', 'DOC-DEMO-05', 'Lunes y miércoles · 16:00–18:00 · Aula demo D-01', 'https://demo.invalid/syllabi/der101.pdf'),
    ('DER102-D05', 'DER102', 'Derecho (DEMO)', 'DOC-DEMO-05', 'Martes y jueves · 16:00–18:00 · Aula demo D-02', 'https://demo.invalid/syllabi/der102.pdf'),
    ('DER201-D05', 'DER201', 'Derecho (DEMO)', 'DOC-DEMO-05', 'Miércoles · 18:00–21:00 · Aula demo D-03', 'https://demo.invalid/syllabi/der201.pdf'),
    ('DER301-D05', 'DER301', 'Derecho (DEMO)', 'DOC-DEMO-05', 'Viernes · 16:00–20:00 · Aula demo D-04', 'https://demo.invalid/syllabi/der301.pdf')
)
INSERT INTO public.courses (
  code, title, description, term, academic_program_id, teacher_id,
  curriculum_course_id, schedule_text, syllabus_url, is_published
)
SELECT
  demo.course_code,
  curriculum.name,
  'Curso de demostración; no constituye sílabo ni programación oficial.',
  '2026-II · DEMO',
  program.id,
  teacher.id,
  curriculum.id,
  demo.schedule_text,
  demo.syllabus_url,
  false
FROM demo_offerings AS demo
JOIN public.academic_programs AS program ON program.name = demo.program_name
JOIN public.curriculum_courses AS curriculum
  ON curriculum.academic_program_id = program.id
  AND curriculum.course_code = demo.curriculum_code
JOIN public.profiles AS teacher
  ON teacher.institutional_code = demo.teacher_code
  AND teacher.role = 'docente'
ON CONFLICT (code) DO UPDATE
SET title = EXCLUDED.title,
    description = EXCLUDED.description,
    term = EXCLUDED.term,
    academic_program_id = EXCLUDED.academic_program_id,
    teacher_id = EXCLUDED.teacher_id,
    curriculum_course_id = EXCLUDED.curriculum_course_id,
    schedule_text = EXCLUDED.schedule_text,
    syllabus_url = EXCLUDED.syllabus_url,
    is_published = false;

WITH demo_students(student_code, first_name, last_name, profile_code, program_name, courses) AS (
  VALUES
    ('EST-DEMO-01', 'Valeria Demo', 'Sistemas Uno', 'EST-DEMO-01', 'Ingeniería de Sistemas (DEMO)', ARRAY['SIS101-D01', 'SIS102-D01', 'SIS201-D01']::TEXT[]),
    ('EST-DEMO-02', 'Mateo Demo', 'Civil Dos', 'EST-DEMO-02', 'Ingeniería Civil (DEMO)', ARRAY['CIV101-D02', 'MAT110-D02', 'CIV102-D02', 'CIV201-D02']::TEXT[]),
    ('EST-DEMO-03', 'Camila Demo', 'Gestión Tres', 'EST-DEMO-03', 'Administración (DEMO)', ARRAY['ADM101-D03', 'ECO101-D03', 'CON101-D03', 'ADM201-D03']::TEXT[]),
    ('EST-DEMO-04', 'Diego Demo', 'Salud Cuatro', 'EST-DEMO-04', 'Medicina (DEMO)', ARRAY['MED101-D04', 'BIO101-D04', 'MED102-D04']::TEXT[]),
    ('EST-DEMO-05', 'Lucía Demo', 'Derecho Cinco', 'EST-DEMO-05', 'Derecho (DEMO)', ARRAY['DER101-D05', 'DER102-D05', 'DER201-D05', 'DER301-D05']::TEXT[])
)
INSERT INTO public.school_students (
  student_code, first_name, last_name, profile_id, academic_program_id,
  enrollment_code, level, grade, section, admission_year, is_active
)
SELECT
  demo.student_code,
  demo.first_name,
  demo.last_name,
  profile.id,
  program.id,
  'MATR-' || demo.student_code,
  'Universitario · DEMO',
  'Ciclo inicial',
  'D-' || right(demo.student_code, 2),
  2026,
  true
FROM demo_students AS demo
JOIN public.profiles AS profile
  ON profile.institutional_code = demo.profile_code
  AND profile.role = 'alumno'
JOIN public.academic_programs AS program ON program.name = demo.program_name
ON CONFLICT (student_code) DO UPDATE
SET first_name = EXCLUDED.first_name,
    last_name = EXCLUDED.last_name,
    profile_id = EXCLUDED.profile_id,
    academic_program_id = EXCLUDED.academic_program_id,
    enrollment_code = EXCLUDED.enrollment_code,
    level = EXCLUDED.level,
    grade = EXCLUDED.grade,
    section = EXCLUDED.section,
    admission_year = EXCLUDED.admission_year,
    is_active = EXCLUDED.is_active;

WITH demo_enrollments(profile_code, course_codes) AS (
  VALUES
    ('EST-DEMO-01', ARRAY['SIS101-D01', 'SIS102-D01', 'SIS201-D01']::TEXT[]),
    ('EST-DEMO-02', ARRAY['CIV101-D02', 'MAT110-D02', 'CIV102-D02', 'CIV201-D02']::TEXT[]),
    ('EST-DEMO-03', ARRAY['ADM101-D03', 'ECO101-D03', 'CON101-D03', 'ADM201-D03']::TEXT[]),
    ('EST-DEMO-04', ARRAY['MED101-D04', 'BIO101-D04', 'MED102-D04']::TEXT[]),
    ('EST-DEMO-05', ARRAY['DER101-D05', 'DER102-D05', 'DER201-D05', 'DER301-D05']::TEXT[])
)
INSERT INTO public.enrollments (student_id, course_id)
SELECT profile.id, course.id
FROM demo_enrollments AS demo
JOIN public.profiles AS profile
  ON profile.institutional_code = demo.profile_code
  AND profile.role = 'alumno'
CROSS JOIN LATERAL unnest(demo.course_codes) AS assigned(course_code)
JOIN public.courses AS course ON course.code = assigned.course_code
ON CONFLICT (student_id, course_id) DO NOTHING;
