# AGENTS.md

<!-- SUPABASE:START -->
## Supabase backend

This project uses [Supabase](https://supabase.com/) with Supabase JS v2 (`@supabase/supabase-js@2`) for database access, authentication, storage and Row Level Security.

- **Project:** **UNIP** (connection URL and public anon key are configured in `js/insforge-config.js`)
- **Credentials:** the static frontend uses the public anon key from `js/insforge-config.js`; never put a `service_role` key there. Never commit credentials.

Key patterns:

- Database inserts take an array: `insert([{ ... }])`.
- Reference users with `auth.users(id)`; use `auth.uid()` in RLS policies.
- For storage uploads, persist both the returned `url` and `key`.
<!-- SUPABASE:END -->

## Estructura del portal

- `index.html`: portal institucional y secciones de presentación, carreras, malla referencial y admisión.
- `login.html`: acceso visual para alumnos y docentes.
- `admin.html` y `intranet.html`: panel maestro y entrada de módulos por perfil.
- `assets/css/`: estilos separados para el portal, login, intranet y administración.
- `assets/img/`: imágenes corporativas.
- `js/main.js`: navegación, lectura del catálogo y la malla, envío de consultas de admisión y autenticación Supabase.
- `js/admin-dashboard.js` y `js/intranet-dashboard.js`: lógica de paneles; la UI de navegación no sustituye la autorización RLS.
- `js/insforge-config.js`: URL del proyecto y clave pública (anon key). La clave es pública para el navegador; nunca colocar aquí una clave administrativa.
- `migrations/`: cambios versionados del esquema Supabase; aplicarlos antes de desplegar cambios de frontend dependientes.

El modelo Supabase usa `profiles` (rol enlazado a `auth.users`), `academic_programs` y `curriculum_courses` para el portal, y `courses`, `enrollments`, `assignments` y `resources` para la intranet. `admission_contacts` acepta consultas sin exponer los datos personales para lectura pública. La migración `20261205103700_add-master-admin-settings.sql` agrega el rol `administrador_maestro` y sus políticas RLS.

La migración `20261205103700_add-master-admin-settings.sql` debe aplicarse antes de `20261205110000_school-intranet-management.sql`. La segunda añade los roles `familia`, `direccion`, `tesorero`, `auxiliar` y `secretaria`, las tablas heredadas de familias/alumnos y la matriz `school_role_permissions`. Aplica después `20261205192831_academic-offerings-relations.sql` y `20261209230000_university-admin-access.sql`. La clave interna `docente` corresponde al rótulo de interfaz “Profesor”.

La matriz RBAC inicial aplica mínimo privilegio: `administrador_maestro` tiene todos los módulos; `tesorero`, solo Tesorería; `familia` y `direccion`, Académico e Intranet; `docente` y `alumno`, Académico, Intranet, Ciclo Verano y Talleres; `auxiliar` y `secretaria`, Académico e Intranet. Las modificaciones de permisos requieren sesión de administrador maestro y las políticas RLS aplican permisos de lectura/gestión a los recursos definidos.

Las cuentas Auth y sus roles se crean en Supabase Dashboard, no desde formularios públicos. El panel enlaza perfiles ya existentes, no maneja contraseñas y al desactivar un registro sincroniza `profiles.is_active`; las políticas RLS rechazan el acceso privado de perfiles inactivos. Las fotografías personales usan el bucket privado `course-files`.

Las importaciones de familias/alumnos aceptan `.xlsx`, `.xls` y `.csv`, con lectura local en el navegador y un máximo de 1,000 filas. Tesorería, Ciclo Verano y Talleres incluyen navegación y permisos, pero sus procesos de negocio no deben almacenar datos hasta acordar reglas institucionales y completar esos flujos. La migración `20261209230000_university-admin-access.sql` elimina Seguridad de la matriz de navegación y refuerza el acceso académico RLS para administradores, alumnos y docentes.

La selección de alumno/docente en el formulario es solo una etiqueta de interfaz. Tras autenticar, el cliente compara el rol con el perfil propio; las políticas RLS también limitan cursos, tareas y recursos por perfil y matrícula. El rol `administrador_maestro` se comprueba desde `profiles` y se envía al panel `admin.html` sin importar la pestaña elegida; la autoridad efectiva se valida en cada consulta mediante RLS y `public.is_master_admin()`. La creación y asignación de roles, incluidos códigos `ADM-...`, se hace por personal autorizado, nunca desde el formulario público.

El panel maestro consulta perfiles, carreras, cursos, matrículas y evaluaciones. El panel ya no ofrece controles de personalización; `site_settings.login_gallery` solo se lee públicamente para mostrar el fondo del login.

No publicar programas o mallas referenciales como si fueran oficiales. Ingresar datos institucionales verificados en Supabase y marcar `is_published = true` para mostrarlos. Para entornos nuevos, cargar primero las migraciones y luego asignar perfiles institucionales y contenidos oficiales.
