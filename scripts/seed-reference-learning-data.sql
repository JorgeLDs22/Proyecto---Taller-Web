-- Crea cuatro módulos evaluables por curso y un sílabo estructurado de demostración.
-- Todo el contenido es referencial; revisar con cada escuela antes de publicarlo.
-- Requiere migrations/20261210120000_expand-academic-services.sql.

BEGIN;

WITH module_template AS (
  SELECT *
  FROM (VALUES
    (1, 1, 'Fundamentos y conceptos', 'Reconocer los conceptos esenciales y explicar cómo se relacionan con el campo profesional.', 'Lectura guiada de los fundamentos del curso y revisión de los recursos indicados por el docente.', 'Elaborar un mapa conceptual aplicado al curso y responder una evaluación breve.'),
    (2, 5, 'Métodos y herramientas', 'Aplicar métodos y herramientas disciplinares para resolver un problema acotado.', 'Lectura de una guía metodológica y análisis de un caso práctico relacionado con el curso.', 'Entregar una práctica individual con procedimiento, resultados y reflexión.'),
    (3, 9, 'Análisis y aplicación', 'Analizar información pertinente y justificar una solución con criterios técnicos y éticos.', 'Revisar lecturas de profundización y contrastar alternativas de solución.', 'Desarrollar un informe o producto aplicado con criterios de evaluación publicados.'),
    (4, 13, 'Integración y proyecto', 'Integrar los aprendizajes del curso en una propuesta o producto verificable.', 'Repasar los recursos del curso y consultar fuentes académicas validadas por el docente.', 'Presentar un proyecto integrador y una autoevaluación de los resultados.')
  ) AS template(module_number, week_number, module_title, objective, reading, activity)
),
seed_rows AS (
  SELECT
    course.id AS course_id,
    template.week_number,
    template.module_number,
    'Módulo ' || template.module_number || ' · ' || template.module_title || ': ' || course.title AS title,
    'Objetivo de aprendizaje: ' || template.objective
      || E'\n\nLecturas y recursos: ' || template.reading
      || E'\n\nActividad evaluable: ' || template.activity
      || E'\n\nCriterios: claridad conceptual, aplicación al curso, uso responsable de fuentes y presentación.' AS description
  FROM public.courses AS course
  CROSS JOIN module_template AS template
)
INSERT INTO public.assignments (course_id, title, description, week_number, is_published)
SELECT seed.course_id, seed.title, seed.description, seed.week_number, true
FROM seed_rows AS seed
WHERE NOT EXISTS (
  SELECT 1 FROM public.assignments AS existing
  WHERE existing.course_id = seed.course_id
    AND existing.week_number = seed.week_number
    AND existing.title = seed.title
);

UPDATE public.courses AS course
SET syllabus_data = jsonb_build_object(
  'is_reference', true,
  'sumilla', 'Síntesis referencial de ' || course.title || ': integra fundamentos, métodos y aplicaciones del curso. Validar contenidos, créditos, competencias y bibliografía con la unidad académica responsable.',
  'general_competencies', jsonb_build_array(
    'Comunica ideas y resultados con claridad y responsabilidad.',
    'Analiza información y sustenta decisiones con pensamiento crítico.',
    'Actúa con ética, inclusión y respeto por la diversidad.'
  ),
  'specific_competencies', jsonb_build_array(
    'Explica los conceptos centrales de ' || course.title || '.',
    'Aplica métodos del curso a situaciones y problemas disciplinares.',
    'Evalúa resultados y comunica conclusiones sustentadas.'
  ),
  'learning_outcome', 'Al finalizar, el estudiante analiza un problema relacionado con ' || course.title || ', aplica métodos pertinentes y presenta una solución argumentada con criterios éticos y técnicos.',
  'units', jsonb_build_array(
    jsonb_build_object('number', 1, 'title', 'Fundamentos y conceptos', 'weeks', jsonb_build_array(1,2,3,4), 'topics', jsonb_build_array('Conceptos centrales y vocabulario disciplinar', 'Principios y marcos de análisis', 'Lectura crítica de casos introductorios', 'Síntesis de fundamentos'), 'indicators', jsonb_build_array('Define conceptos con precisión', 'Relaciona principios con ejemplos', 'Sustenta una síntesis breve')),
    jsonb_build_object('number', 2, 'title', 'Métodos y herramientas', 'weeks', jsonb_build_array(5,6,7,8), 'topics', jsonb_build_array('Métodos de trabajo del curso', 'Herramientas de análisis y registro', 'Aplicación guiada a un caso', 'Revisión de resultados parciales'), 'indicators', jsonb_build_array('Selecciona un método pertinente', 'Aplica procedimientos documentados', 'Interpreta resultados')),
    jsonb_build_object('number', 3, 'title', 'Análisis y aplicación', 'weeks', jsonb_build_array(9,10,11,12), 'topics', jsonb_build_array('Análisis de problemas disciplinares', 'Contraste de alternativas', 'Aplicación a un caso contextualizado', 'Comunicación de hallazgos'), 'indicators', jsonb_build_array('Usa evidencia relevante', 'Compara alternativas con criterios', 'Comunica conclusiones verificables')),
    jsonb_build_object('number', 4, 'title', 'Integración y proyecto', 'weeks', jsonb_build_array(13,14,15,16), 'topics', jsonb_build_array('Diseño del proyecto integrador', 'Desarrollo y revisión por pares', 'Presentación de resultados', 'Reflexión y cierre del curso'), 'indicators', jsonb_build_array('Integra competencias del curso', 'Entrega un producto coherente', 'Justifica decisiones y mejoras'))
  ),
  'methodology', jsonb_build_array(
    'Sesiones dialogadas y análisis de casos.',
    'Aprendizaje basado en problemas y actividades prácticas.',
    'Trabajo colaborativo, retroalimentación y reflexión individual.'
  ),
  'assessment', jsonb_build_array(
    jsonb_build_object('name', 'Prácticas y actividades', 'weight', 20),
    jsonb_build_object('name', 'Evaluación parcial', 'weight', 30),
    jsonb_build_object('name', 'Producto aplicado', 'weight', 20),
    jsonb_build_object('name', 'Proyecto integrador', 'weight', 30)
  ),
  'bibliography_basic', jsonb_build_array('Bibliografía básica institucional vigente por validar con el docente.'),
  'bibliography_complementary', jsonb_build_array('Lecturas complementarias seleccionadas y verificadas por la unidad académica.')
)
WHERE course.syllabus_data = '{}'::jsonb
   OR COALESCE(course.syllabus_data ->> 'is_reference', 'false') = 'true';

COMMIT;

SELECT course.code, course.title, count(assignment.id) AS published_modules
FROM public.courses AS course
LEFT JOIN public.assignments AS assignment
  ON assignment.course_id = course.id
 AND assignment.is_published
GROUP BY course.id, course.code, course.title
ORDER BY course.code;
