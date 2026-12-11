-- Carga contenido académico de demostración claramente marcado como referencial.
-- No publica programas ni mallas: valida y reemplaza estos datos con información institucional oficial.
-- Requiere migrations/20261210120000_expand-academic-services.sql.

BEGIN;

CREATE TEMP TABLE reference_program_seed (
  name TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  image_url TEXT NOT NULL,
  display_order INTEGER NOT NULL,
  duration_semesters SMALLINT NOT NULL,
  degree_title TEXT NOT NULL,
  graduate_profile TEXT NOT NULL,
  career_fields TEXT[] NOT NULL
) ON COMMIT DROP;

INSERT INTO pg_temp.reference_program_seed VALUES
('Ingeniería de Sistemas e Informática','Facultad de Ingeniería','assets/img/carrera-sistemas.jpg',1,10,'Grado de Bachiller y Título Profesional (denominación por validar)','Perfil referencial: profesional capaz de analizar necesidades, diseñar sistemas de información y construir soluciones de software seguras, accesibles y escalables. Integra programación, datos, infraestructura y gestión de proyectos con responsabilidad ética.','{Desarrollo de software,Arquitectura y análisis de sistemas,Datos e inteligencia de negocios,Ciberseguridad y servicios TI}'),
('Ingeniería Civil','Facultad de Ingeniería','assets/img/carrera-civil.jpg',2,10,'Grado de Bachiller y Título Profesional (denominación por validar)','Perfil referencial: profesional preparado para planificar, diseñar y supervisar infraestructura civil con criterios de seguridad, sostenibilidad y normativa. Aplica ciencias de la ingeniería, modelado, gestión de obra y evaluación de riesgos.','{Diseño estructural y construcción,Transporte y obras viales,Recursos hídricos y saneamiento,Supervisión y gestión de proyectos}'),
('Ingeniería Industrial','Facultad de Ingeniería','assets/img/carrera-industrial.jpg',3,10,'Grado de Bachiller y Título Profesional (denominación por validar)','Perfil referencial: profesional que mejora sistemas productivos y de servicios mediante análisis cuantitativo, gestión de operaciones, calidad, logística y evaluación económica. Lidera proyectos de transformación con enfoque humano y sostenible.','{Operaciones y producción,Logística y cadena de suministro,Calidad y mejora continua,Consultoría y gestión de proyectos}'),
('Ingeniería Mecánica y Electrónica','Facultad de Ingeniería','assets/img/carrera-mecanica.jpg',4,10,'Grado de Bachiller y Título Profesional (denominación por validar)','Perfil referencial: profesional que integra fundamentos mecánicos, electrónicos y de control para diseñar, mantener y mejorar equipos y sistemas automatizados. Trabaja con seguridad, eficiencia energética y criterios de sostenibilidad.','{Diseño mecánico y mantenimiento,Automatización y control,Electrónica e instrumentación,Gestión de proyectos industriales}'),
('Administración de Empresas','Facultad de Ciencias Empresariales y Económicas','assets/img/carrera-administracion.jpg',5,10,'Grado de Bachiller y Título Profesional (denominación por validar)','Perfil referencial: profesional que formula estrategias y gestiona organizaciones, personas y recursos con visión analítica, ética y emprendedora. Interpreta información financiera y de mercado para tomar decisiones y mejorar resultados.','{Gestión estratégica y operaciones,Emprendimiento y nuevos negocios,Recursos humanos,Consultoría y gestión comercial}'),
('Contabilidad y Finanzas','Facultad de Ciencias Empresariales y Económicas','assets/img/carrera-contabilidad.jpg',6,10,'Grado de Bachiller y Título Profesional (denominación por validar)','Perfil referencial: profesional que prepara e interpreta información contable y financiera, evalúa riesgos y apoya decisiones organizacionales. Actúa conforme a normas aplicables, principios éticos y controles internos.','{Contabilidad financiera y auditoría,Tributación y cumplimiento,Finanzas corporativas,Control de gestión y riesgos}'),
('Marketing y Negocios Internacionales','Facultad de Ciencias Empresariales y Económicas','assets/img/carrera-marketing.jpg',7,10,'Grado de Bachiller y Título Profesional (denominación por validar)','Perfil referencial: profesional que investiga mercados, desarrolla propuestas de valor y planifica estrategias de marketing y expansión internacional. Integra análisis de datos, comunicación, comercio exterior y negociación intercultural.','{Marketing estratégico y digital,Investigación de mercados,Comercio exterior y logística internacional,Gestión de marcas y ventas}'),
('Medicina Humana','Facultad de Ciencias de la Salud','assets/img/carrera-medicina.jpg',8,14,'Grado de Bachiller y Título Profesional (denominación por validar; duración referencial de 14 semestres)','Perfil referencial: profesional en formación para brindar atención integral centrada en las personas, aplicar razonamiento clínico basado en evidencia y participar en promoción, prevención y recuperación de la salud con responsabilidad ética.','{Atención clínica y hospitalaria,Atención primaria y salud comunitaria,Investigación biomédica,Gestión y administración en salud}'),
('Enfermería','Facultad de Ciencias de la Salud','assets/img/carrera-enfermeria.jpg',9,10,'Grado de Bachiller y Título Profesional (denominación por validar)','Perfil referencial: profesional que brinda cuidado integral y continuo a personas, familias y comunidades. Planifica intervenciones de enfermería basadas en evidencia, educación para la salud, seguridad del paciente y principios éticos.','{Enfermería clínica y hospitalaria,Salud comunitaria y familiar,Gestión de servicios de salud,Docencia e investigación en enfermería}'),
('Psicología','Facultad de Ciencias de la Salud','assets/img/carrera-psicologia.jpg',10,10,'Grado de Bachiller y Título Profesional (denominación por validar)','Perfil referencial: profesional que evalúa procesos psicológicos y diseña acciones de promoción del bienestar, prevención e intervención conforme a evidencia, ética y contexto sociocultural.','{Psicología clínica y de la salud,Psicología educativa,Psicología organizacional,Investigación y programas comunitarios}'),
('Derecho y Ciencias Políticas','Facultad de Letras, Derecho y Humanidades','assets/img/carrera-derecho.jpg',11,10,'Grado de Bachiller y Título Profesional (denominación por validar)','Perfil referencial: profesional que interpreta el ordenamiento jurídico y analiza instituciones políticas para asesorar, prevenir conflictos y contribuir a la justicia. Desarrolla argumentación, investigación y conducta ética.','{Litigación y asesoría jurídica,Gestión pública y políticas,Empresas y cumplimiento normativo,Investigación y docencia jurídica}'),
('Educación y Humanidades','Facultad de Letras, Derecho y Humanidades','assets/img/carrera-educacion.jpg',12,10,'Grado de Bachiller y Título Profesional (denominación por validar)','Perfil referencial: profesional que diseña experiencias de aprendizaje inclusivas, evalúa procesos educativos y promueve el pensamiento crítico y el desarrollo integral. Integra fundamentos pedagógicos, humanísticos y recursos digitales.','{Docencia y gestión educativa,Diseño curricular y formación,Proyectos culturales y comunitarios,Investigación educativa}'),
('Comunicación y Publicidad','Facultad de Letras, Derecho y Humanidades','assets/img/carrera-comunicacion.jpg',13,10,'Grado de Bachiller y Título Profesional (denominación por validar)','Perfil referencial: profesional que investiga audiencias y crea estrategias, contenidos y campañas para medios y organizaciones. Combina narrativa, producción audiovisual, comunicación digital y evaluación responsable de resultados.','{Publicidad y creatividad,Comunicación estratégica y corporativa,Producción audiovisual y medios,Marketing de contenidos y medios digitales}');

WITH matches AS (
  SELECT program.id, seed.*,
    row_number() OVER (PARTITION BY seed.name ORDER BY program.created_at, program.id) AS rn
  FROM public.academic_programs AS program
  JOIN pg_temp.reference_program_seed AS seed
    ON lower(btrim(program.name)) = lower(btrim(seed.name))
)
UPDATE public.academic_programs AS program
SET category = matches.category,
    image_url = matches.image_url,
    display_order = matches.display_order,
    reference_duration_semesters = matches.duration_semesters,
    reference_degree_title = matches.degree_title,
    reference_profile = matches.graduate_profile,
    reference_career_fields = matches.career_fields,
    is_reference = true
FROM matches
WHERE program.id = matches.id
  AND matches.rn = 1;

INSERT INTO public.academic_programs (
  id, name, category, description, image_url, display_order, is_published,
  reference_duration_semesters, reference_degree_title, reference_profile,
  reference_career_fields, is_reference
)
SELECT gen_random_uuid(), seed.name, seed.category, '', seed.image_url,
  seed.display_order, false, seed.duration_semesters, seed.degree_title,
  seed.graduate_profile, seed.career_fields, true
FROM pg_temp.reference_program_seed AS seed
WHERE NOT EXISTS (
  SELECT 1 FROM public.academic_programs AS program
  WHERE lower(btrim(program.name)) = lower(btrim(seed.name))
);

CREATE TEMP TABLE reference_curriculum_seed (
  program_name TEXT NOT NULL,
  cycle SMALLINT NOT NULL,
  course_code TEXT NOT NULL,
  course_name TEXT NOT NULL,
  credits NUMERIC(4,1) NOT NULL,
  display_order INTEGER NOT NULL,
  PRIMARY KEY (program_name, course_code)
) ON COMMIT DROP;

INSERT INTO pg_temp.reference_curriculum_seed VALUES
('Ingeniería de Sistemas e Informática',1,'SIS-R101','Fundamentos de Programación',4,1),('Ingeniería de Sistemas e Informática',1,'SIS-R102','Matemática Discreta',3,2),
('Ingeniería de Sistemas e Informática',2,'SIS-R201','Programación Orientada a Objetos',4,1),('Ingeniería de Sistemas e Informática',2,'SIS-R202','Estructuras de Datos',4,2),
('Ingeniería de Sistemas e Informática',3,'SIS-R301','Bases de Datos',4,1),('Ingeniería de Sistemas e Informática',3,'SIS-R302','Ingeniería de Requisitos',3,2),
('Ingeniería de Sistemas e Informática',4,'SIS-R401','Arquitectura de Software',4,1),('Ingeniería de Sistemas e Informática',4,'SIS-R402','Redes y Servicios en la Nube',3,2),
('Ingeniería Civil',1,'CIV-R101','Dibujo y Expresión Gráfica',3,1),('Ingeniería Civil',1,'CIV-R102','Geometría y Trigonometría',4,2),
('Ingeniería Civil',2,'CIV-R201','Estática',4,1),('Ingeniería Civil',2,'CIV-R202','Topografía',3,2),
('Ingeniería Civil',3,'CIV-R301','Resistencia de Materiales',4,1),('Ingeniería Civil',3,'CIV-R302','Mecánica de Suelos',4,2),
('Ingeniería Civil',4,'CIV-R401','Análisis Estructural',4,1),('Ingeniería Civil',4,'CIV-R402','Hidráulica Aplicada',3,2),
('Ingeniería Industrial',1,'IND-R101','Introducción a la Ingeniería Industrial',3,1),('Ingeniería Industrial',1,'IND-R102','Estadística Aplicada',4,2),
('Ingeniería Industrial',2,'IND-R201','Procesos Industriales',4,1),('Ingeniería Industrial',2,'IND-R202','Investigación de Operaciones I',4,2),
('Ingeniería Industrial',3,'IND-R301','Gestión de Operaciones',4,1),('Ingeniería Industrial',3,'IND-R302','Logística y Cadena de Suministro',3,2),
('Ingeniería Industrial',4,'IND-R401','Gestión de Calidad',3,1),('Ingeniería Industrial',4,'IND-R402','Planeamiento de la Producción',4,2),
('Ingeniería Mecánica y Electrónica',1,'MEC-R101','Física para Ingeniería',4,1),('Ingeniería Mecánica y Electrónica',1,'MEC-R102','Expresión Gráfica Mecánica',3,2),
('Ingeniería Mecánica y Electrónica',2,'MEC-R201','Circuitos Eléctricos',4,1),('Ingeniería Mecánica y Electrónica',2,'MEC-R202','Ciencia de Materiales',3,2),
('Ingeniería Mecánica y Electrónica',3,'MEC-R301','Termodinámica',4,1),('Ingeniería Mecánica y Electrónica',3,'MEC-R302','Electrónica Analógica',4,2),
('Ingeniería Mecánica y Electrónica',4,'MEC-R401','Sistemas de Control',4,1),('Ingeniería Mecánica y Electrónica',4,'MEC-R402','Diseño de Máquinas',4,2),
('Administración de Empresas',1,'ADM-R101','Fundamentos de Administración',3,1),('Administración de Empresas',1,'ADM-R102','Contabilidad para la Gestión',3,2),
('Administración de Empresas',2,'ADM-R201','Comportamiento Organizacional',3,1),('Administración de Empresas',2,'ADM-R202','Estadística para Negocios',4,2),
('Administración de Empresas',3,'ADM-R301','Gestión de Operaciones',4,1),('Administración de Empresas',3,'ADM-R302','Marketing Estratégico',3,2),
('Administración de Empresas',4,'ADM-R401','Finanzas Corporativas',4,1),('Administración de Empresas',4,'ADM-R402','Gestión del Talento Humano',3,2),
('Contabilidad y Finanzas',1,'CON-R101','Contabilidad General',4,1),('Contabilidad y Finanzas',1,'CON-R102','Matemática Financiera',3,2),
('Contabilidad y Finanzas',2,'CON-R201','Contabilidad Intermedia',4,1),('Contabilidad y Finanzas',2,'CON-R202','Derecho Empresarial',3,2),
('Contabilidad y Finanzas',3,'CON-R301','Tributación Empresarial',4,1),('Contabilidad y Finanzas',3,'CON-R302','Costos y Presupuestos',4,2),
('Contabilidad y Finanzas',4,'CON-R401','Auditoría Financiera',4,1),('Contabilidad y Finanzas',4,'CON-R402','Finanzas Corporativas',4,2),
('Marketing y Negocios Internacionales',1,'MKT-R101','Fundamentos de Marketing',3,1),('Marketing y Negocios Internacionales',1,'MKT-R102','Entorno Económico Global',3,2),
('Marketing y Negocios Internacionales',2,'MKT-R201','Investigación de Mercados',4,1),('Marketing y Negocios Internacionales',2,'MKT-R202','Comportamiento del Consumidor',3,2),
('Marketing y Negocios Internacionales',3,'MKT-R301','Marketing Digital',4,1),('Marketing y Negocios Internacionales',3,'MKT-R302','Comercio Exterior',3,2),
('Marketing y Negocios Internacionales',4,'MKT-R401','Estrategia de Marca',3,1),('Marketing y Negocios Internacionales',4,'MKT-R402','Logística Internacional',4,2),
('Medicina Humana',1,'MED-R101','Biología Celular y Molecular',4,1),('Medicina Humana',1,'MED-R102','Anatomía Humana I',5,2),
('Medicina Humana',2,'MED-R201','Fisiología Humana',5,1),('Medicina Humana',2,'MED-R202','Histología y Embriología',4,2),
('Medicina Humana',3,'MED-R301','Patología General',4,1),('Medicina Humana',3,'MED-R302','Farmacología Básica',4,2),
('Medicina Humana',4,'MED-R401','Medicina Interna I',5,1),('Medicina Humana',4,'MED-R402','Epidemiología Clínica',3,2),
('Enfermería',1,'ENF-R101','Fundamentos de Enfermería',4,1),('Enfermería',1,'ENF-R102','Anatomía y Fisiología',4,2),
('Enfermería',2,'ENF-R201','Proceso de Atención de Enfermería',4,1),('Enfermería',2,'ENF-R202','Microbiología y Parasitología',3,2),
('Enfermería',3,'ENF-R301','Enfermería del Adulto',5,1),('Enfermería',3,'ENF-R302','Farmacología para Enfermería',3,2),
('Enfermería',4,'ENF-R401','Enfermería Comunitaria',4,1),('Enfermería',4,'ENF-R402','Salud Materno Infantil',4,2),
('Psicología',1,'PSI-R101','Psicología General',3,1),('Psicología',1,'PSI-R102','Bases Biológicas de la Conducta',4,2),
('Psicología',2,'PSI-R201','Psicología del Desarrollo',4,1),('Psicología',2,'PSI-R202','Estadística para Psicología',3,2),
('Psicología',3,'PSI-R301','Evaluación Psicológica',4,1),('Psicología',3,'PSI-R302','Psicología Social',3,2),
('Psicología',4,'PSI-R401','Intervención Psicológica',4,1),('Psicología',4,'PSI-R402','Psicología Educativa',3,2),
('Derecho y Ciencias Políticas',1,'DER-R101','Introducción al Derecho',3,1),('Derecho y Ciencias Políticas',1,'DER-R102','Teoría del Estado',3,2),
('Derecho y Ciencias Políticas',2,'DER-R201','Derecho Constitucional',4,1),('Derecho y Ciencias Políticas',2,'DER-R202','Derecho Civil: Personas',4,2),
('Derecho y Ciencias Políticas',3,'DER-R301','Derecho Penal: Parte General',4,1),('Derecho y Ciencias Políticas',3,'DER-R302','Derecho Administrativo',3,2),
('Derecho y Ciencias Políticas',4,'DER-R401','Derecho Procesal Civil',4,1),('Derecho y Ciencias Políticas',4,'DER-R402','Derecho Internacional Público',3,2),
('Educación y Humanidades',1,'EDU-R101','Pedagogía General',3,1),('Educación y Humanidades',1,'EDU-R102','Desarrollo Humano y Aprendizaje',4,2),
('Educación y Humanidades',2,'EDU-R201','Diseño Curricular',4,1),('Educación y Humanidades',2,'EDU-R202','Comunicación Académica',3,2),
('Educación y Humanidades',3,'EDU-R301','Didáctica General',4,1),('Educación y Humanidades',3,'EDU-R302','Evaluación de los Aprendizajes',3,2),
('Educación y Humanidades',4,'EDU-R401','Educación Inclusiva',3,1),('Educación y Humanidades',4,'EDU-R402','Tecnología para el Aprendizaje',3,2),
('Comunicación y Publicidad',1,'COM-R101','Teoría de la Comunicación',3,1),('Comunicación y Publicidad',1,'COM-R102','Lenguaje Audiovisual',3,2),
('Comunicación y Publicidad',2,'COM-R201','Redacción para Medios',3,1),('Comunicación y Publicidad',2,'COM-R202','Diseño y Creatividad Publicitaria',4,2),
('Comunicación y Publicidad',3,'COM-R301','Estrategia de Comunicación',4,1),('Comunicación y Publicidad',3,'COM-R302','Producción Audiovisual',4,2),
('Comunicación y Publicidad',4,'COM-R401','Publicidad Digital',4,1),('Comunicación y Publicidad',4,'COM-R402','Gestión de Marca',3,2);

INSERT INTO public.curriculum_courses (
  academic_program_id, course_code, name, cycle, credits, display_order, is_published, is_reference
)
SELECT program.id, seed.course_code, seed.course_name, seed.cycle, seed.credits,
  seed.display_order, false, true
FROM pg_temp.reference_curriculum_seed AS seed
JOIN public.academic_programs AS program
  ON lower(btrim(program.name)) = lower(btrim(seed.program_name))
WHERE NOT EXISTS (
  SELECT 1 FROM public.curriculum_courses AS existing
  WHERE existing.academic_program_id = program.id
    AND existing.course_code = seed.course_code
)
ON CONFLICT (academic_program_id, course_code) DO UPDATE
SET name = EXCLUDED.name,
    cycle = EXCLUDED.cycle,
    credits = EXCLUDED.credits,
    display_order = EXCLUDED.display_order,
    is_published = false,
    is_reference = true;

INSERT INTO public.courses (
  code, title, description, term, academic_program_id, curriculum_course_id, is_published
)
SELECT
  'REF-' || curriculum.course_code,
  curriculum.name,
  'Oferta curricular de demostración; no habilitada para matrícula oficial.',
  'Contenido referencial',
  curriculum.academic_program_id,
  curriculum.id,
  false
FROM public.curriculum_courses AS curriculum
WHERE curriculum.is_reference
ON CONFLICT (code) DO UPDATE
SET title = EXCLUDED.title,
    description = EXCLUDED.description,
    term = EXCLUDED.term,
    academic_program_id = EXCLUDED.academic_program_id,
    curriculum_course_id = EXCLUDED.curriculum_course_id,
    is_published = false;

COMMIT;

SELECT name, is_published, is_reference, reference_duration_semesters
FROM public.academic_programs
WHERE is_reference
ORDER BY display_order;
