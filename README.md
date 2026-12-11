# 🎓 Portal Web Institucional e Intranet — UNIP
**Universidad Nacional de Innovación Peruana**

Proyecto desarrollado para el curso de **Taller de Programación Web (Sección 34803)** de la Universidad Tecnológica del Perú (UTP). Consiste en una aplicación web moderna, responsiva y dinámica que integra un portal informativo institucional con una Intranet académica conectada a **Supabase**.

---

## 🚀 Características Principales

* **🎨 Tema Claro / Oscuro Persistente:** Selector dinámico con variables CSS, compatible con `html.dark-mode` y `html[data-theme="dark"]`; las variables de texto, bordes y controles priorizan contraste legible en fondos oscuros.
* **🎠 Carrusel de Carreras y Ventanas Modales:** Exploración interactiva de la oferta académica mediante un carrete horizontal con controles de navegación y ventanas flotantes (modales) accesibles con detalles de cada programa y malla curricular.
* **📂 Acordeones y Recorrido Académico:** Secciones desplegables interactivas para visualizar las etapas formativas (*Formación general*, *Formación especializada* y *Experiencia aplicada*) y el proceso educativo institucional.
* **📝 Proceso de Admisión y Contacto Asíncrono:** Diseño en dos columnas con requisitos indispensables y formulario validado en el cliente que registra consultas en tiempo real en la base de datos sin recargar la página.
* **🔐 Intranet (Alumnos y Docentes):** Autenticación con Supabase JS v2, verificación de roles (`profiles`) y carga de cursos, tareas y recursos académicos con RLS.
* **🛡️ Panel maestro:** El rol `administrador_maestro` accede a `admin.html`, donde consulta perfiles, carreras, cursos, matrículas y evaluaciones; RLS valida las operaciones en la base de datos.
* **📱 Diseño 100% Responsivo:** Adaptabilidad completa a dispositivos móviles, tablets y escritorio mediante CSS Grid, Flexbox y Media Queries.

---

## 🛠️ Tecnologías Utilizadas

* **Frontend:** HTML5 Semántico (con atributos ARIA), CSS3 Moderno (Variables globales, Grid, Flexbox) y JavaScript Modular (`ES6+`).
* **Backend-as-a-Service (BaaS):** [Supabase](https://supabase.com/) (PostgreSQL, Auth, Row Level Security - RLS y `@supabase/supabase-js@2`).
* **Control de Versiones:** Git y GitHub.

---

## 📁 Estructura del Proyecto

```text
UNIP/
├── assets/
│   ├── css/
│   │   ├── index_styles.css      # Estilos globales, variables de tema y diseño responsivo del portal
│   │   ├── login_styles.css      # Estilos de la interfaz de inicio de sesión
│   │   ├── intranet_styles.css   # Cursos, horarios y presentación de la intranet académica
│   │   └── administracion_styles.css # Estilos del panel maestro y sus formularios
│   └── img/                      # Recursos gráficos, logotipos y fotografías institucionales
├── js/
│   ├── insforge-config.js        # Parámetros públicos de conexión a Supabase
│   ├── main.js                   # Manipulación del DOM, modales, acordeones, validaciones y Supabase JS
│   ├── admin-dashboard.js        # Dashboard, perfiles, catálogo y vistas administrativas
│   └── intranet-dashboard.js     # Intranet con control de módulos por perfil
├── migrations/
│   ├── 20261112054041_create-portal-data-model.sql   # Esquema relacional base y políticas RLS
│   ├── 20261112054355_add-curriculum-courses.sql     # Esquema de asignaturas y mallas curriculares
│   ├── 20261121154121_add-intranet-workflows.sql     # Entregas, calificaciones y recursos
│   ├── 20261205103700_add-master-admin-settings.sql # Rol maestro y políticas RLS
│   ├── 20261205110000_school-intranet-management.sql # Roles, personas y permisos heredados
│   ├── 20261205192831_academic-offerings-relations.sql # Carrera del alumno, oferta, horarios y sílabos
│   ├── 20261209230000_university-admin-access.sql # Acceso académico y administrativo para Supabase
│   └── 20261210120000_expand-academic-services.sql # Admisión, horario, sílabos, finanzas, talleres y verano
├── scripts/
│   ├── seed-official-academic-catalog.sql # Catálogo publicable; ejecutar solo tras verificación institucional
│   ├── seed-referential-academic-content.sql # Programas y mallas de muestra, no publicados
│   ├── assign-random-academic-data.sql # Asignación de cursos/docentes y matrículas de desarrollo
│   └── seed-reference-learning-data.sql # Módulos y sílabos referenciales para cursos existentes
├── seeds/
│   └── development/
│       └── academic-demo-data.sql                    # Datos sintéticos solo para desarrollo/demo
├── .gitignore                    # Exclusión de archivos locales de entorno
├── AGENTS.md                     # Documentación técnica del backend Supabase
├── index.html                    # Portal Web Institucional principal
├── login.html                    # Módulo de Autenticación e Intranet Académica
├── admin.html                    # Panel de gestión para administradores maestros
├── intranet.html                 # Inicio institucional según el rol y la matriz RBAC
└── README.md                     # Documentación general del repositorio
```

## ⚙️ Instalación y Ejecución Local

1. Clonar el repositorio:
   - git clone [https://github.com/JorgeLDs22/Proyecto---Taller-Web.git](https://github.com/JorgeLDs22/Proyecto---Taller-Web.git)
cd Proyecto---Taller-Web
2. Ejecutar en un servidor local:
   - Abre la carpeta del proyecto en Visual Studio Code.
   - Inicia el entorno utilizando la extensión Live Server sobre index.html (es necesario ejecutarlo mediante HTTP/HTTPS debido al uso de módulos nativos type="module" en JavaScript).
3. Conexión al backend (Supabase):
   - Configura la URL del proyecto y la clave pública anon en `js/insforge-config.js`. Nunca uses una clave `service_role` en el frontend.

## 👥 Integrantes del Proyecto — Grupo 4

N°,Integrante,Código UTP,Rol Scrum
1. Felix Alexander Ayasta Ballena,U21308807,Product Owner
2. Jorge Luis Juarez Carrillo,U24258380,Scrum Master
3. Leonardo Daniel Huaman Riojas,U23205177,Developer Frontend
4. Anghelo Rainiero López Castilla,U23240905,Developer Frontend
5. Edgar Bonnet Galvez Ipanaque,U21224589,Developer UI / QA

Docente: Rodriguez Lazo, Miguel Jaeger — Lima, Perú (2026)
=======
# Proyecto---Taller-Web
Proyecto del curso de Taller Web
Integrantes del Proyecto:
1. Jorge Luis Juarez Carrillo u24258380
2. Felix Alexander Ayasta Ballena u21308807
3. Leonardo Daniel Huaman Riojas u23205177
4. Anghelo Rainiero López Castilla u23240905
5. Edgar Bonnet Galvez Ipanaque u21224589

## Intranet

- `intranet-docente.html` y `intranet-alumno.html` validan la sesión y el rol/código institucional en `profiles` antes de mostrar cursos.
- Los perfiles requieren un código único `DOC-...` o `EST-...`; la asignación del rol y la creación de usuarios son tareas administrativas, no se realizan desde el formulario público.
- Los perfiles maestros usan el rol `administrador_maestro` y un código `ADM-...`; su alta debe hacerla personal autorizado desde Supabase Auth y `profiles`, nunca desde el login. `admin.html` verifica el perfil y la base de datos valida las operaciones mediante RLS.
- La migración `20261121154121_add-intranet-workflows.sql` agrega semanas, entregas/calificaciones y políticas RLS. `20261205103700_add-master-admin-settings.sql` agrega el rol maestro y sus políticas de administración. El bucket privado `course-files` almacena materiales y entregables.
- Para un entorno nuevo, aplica las migraciones en orden desde Supabase SQL Editor y crea el bucket privado `course-files` en Storage antes de desplegar.
- `site_settings.login_gallery` conserva lectura pública para el fondo del login; el panel administrativo ya no incluye controles de personalización.
- La migración `20261205110000_school-intranet-management.sql` incorpora perfiles y tablas heredadas, además de la matriz de permisos por módulo. `20261209230000_university-admin-access.sql` elimina el módulo de Seguridad de la matriz y refuerza el acceso RLS del administrador, alumno y docente. La clave interna `docente` se presenta como “Profesor”.
- La matriz inicial sigue mínimo privilegio: Administrador Maestro accede a todos los módulos; Tesorero a Tesorería; Familia a Académico/Intranet; Dirección a Académico/Intranet; Profesor y Alumno a Académico/Intranet/Ciclo Verano/Talleres; Auxiliar y Secretaria a Académico/Intranet. Los permisos del menú también se aplican en RLS para los datos académicos.
- `20261205192831_academic-offerings-relations.sql` vincula la ficha del alumno con un programa, cada oferta con su asignatura curricular y agrega validaciones de coherencia para matrículas. Las intranets de alumno y profesor muestran programa, ciclo, créditos, horario y sílabo según sus permisos RLS. Aplícala antes de desplegar el frontend actualizado.
- Los datos de demostración están separados en `seeds/development/academic-demo-data.sql`. Úsalos solo en un proyecto Supabase de desarrollo; no presentes esos datos como oferta oficial.
- Los usuarios y credenciales se provisionan en Supabase Dashboard. El panel enlaza perfiles existentes y nunca almacena contraseñas; desactivar un perfil impide que siga consultando datos privados según RLS.
- La importación `.xlsx`, `.xls` y `.csv` admite hasta 1,000 filas por operación. La hoja se procesa en el navegador y solo se envían a Supabase registros validados.
- Las fotografías personales usan el bucket privado `course-files`; configura sus políticas de Storage antes de activar las cargas.
- Tesorería permite crear conceptos/cargos y registrar pagos manuales; no procesa dinero ni sustituye una pasarela o conciliación. Talleres y Ciclo Verano admiten catálogo, publicación, cupos e inscripciones. Valida montos, periodos y responsables con la institución antes de usar datos reales.
- Las cuentas demo deben crearse primero en Auth Dashboard con los correos `demo.docente01@unip.edu.pe`–`demo.docente03@unip.edu.pe` y `demo.alumno01@unip.edu.pe`–`demo.alumno10@unip.edu.pe`. Luego, ejecutar `scripts/provision-demo-profiles.sql` en el SQL Editor del Dashboard. El script solo inserta perfiles si encuentra las 13 cuentas y devuelve los códigos creados; usa invitaciones o enlaces de restablecimiento para que cada usuario defina su contraseña.
- Las solicitudes del formulario se guardan en `public.admission_contacts`; el Administrador Maestro las consulta en **Postulaciones** dentro de `admin.html` y recibe cambios en tiempo real mediante Supabase Realtime. Puede actualizar su estado de seguimiento. El campo `program_interest` guarda UUID solo para un programa publicado; el texto de una carrera referencial va a `program_interest_name`.
- Aplica la migración `20261210120000_expand-academic-services.sql` después de `20261209230000_university-admin-access.sql`. Luego, en un proyecto de desarrollo, ejecuta en este orden: `scripts/seed-official-academic-catalog.sql` solo si los nombres y programas fueron verificados; `scripts/seed-referential-academic-content.sql`; `scripts/assign-random-academic-data.sql`; y `scripts/seed-reference-learning-data.sql`. Los scripts referenciales mantienen programas y cursos sin publicar en el portal público, pero el seed de asignación permite matricular los cursos referenciales de forma privada para probar paneles de alumnos y docentes; valida los datos antes de publicarlos como oferta oficial.
- Aplica `20261210193800_course-weeks-and-notifications.sql` después de las migraciones anteriores. Crea 15 semanas por curso, relaciona cada tarea y recurso con su semana, y limita la lectura del alumno a semanas activas. Esta migración activa las semanas existentes, pero por sí sola deja inactivas las de cursos nuevos; `20261210203000_course-view-support.sql` cambia el valor predeterminado para activar las 15 semanas también en cursos futuros. El docente asignado puede administrar semanas, fechas, actividades y materiales de su curso. Al publicar una actividad con fecha límite e instrucciones/entregables en una semana activa, se genera un aviso privado para cada alumno activo matriculado; los avisos se consultan y marcan como leídos en la intranet del alumno.
- Aplica `20261210203000_course-view-support.sql` una vez: deja activas las 15 semanas (también en cursos futuros), agrega `attachment_key` / `attachment_name` a las tareas y permite al docente consultar los horarios generados de sus cursos. La activación puede crear avisos pendientes para actividades publicadas con fecha límite e instrucciones en semanas previamente inactivas. Los adjuntos privados usan el bucket `course-files`.
- El horario del alumno se guarda en `student_course_schedules` y asigna bloques sin cruces por perfil. El sílabo estructurado se guarda en `courses.syllabus_data` y se imprime o descarga como PDF desde el navegador. Los módulos docentes se guardan como `assignments` y `resources`; sus calificaciones y retroalimentación viven en `assignment_submissions`.
- Los conceptos/cargos/pagos se guardan en `fee_concepts`, `student_charges` y `student_payments`. Los talleres e inscripciones se guardan en `extracurricular_workshops` / `workshop_enrollments`; la oferta e inscripción de verano en `summer_courses` / `summer_enrollments`. El pago es una anotación administrativa manual, no un cobro electrónico.

