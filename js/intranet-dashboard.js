import { insforgeConfig } from "./insforge-config.js";

const ROLE_LABELS = {
  alumno: "Alumno",
  docente: "Profesor",
  familia: "Familia",
  direccion: "Dirección",
  tesorero: "Tesorero",
  auxiliar: "Auxiliar",
  secretaria: "Secretaria",
  administrador_maestro: "Administrador"
};
const MODULE_LABELS = {
  academico: "Académico",
  intranet: "Intranet",
  tesoreria: "Tesorería",
  verano: "Ciclo Verano",
  talleres: "Talleres"
};
const MODULE_DESCRIPTIONS = {
  academico: "Información académica y accesos pedagógicos disponibles para tu perfil.",
  intranet: "Cursos, tareas, materiales y comunicación institucional.",
  tesoreria: "Gestión económica institucional para los perfiles autorizados.",
  verano: "Oferta académica del ciclo de verano.",
  talleres: "Actividades extracurriculares y talleres institucionales."
};
let clientPromise;

/**
 * Inicializa una única instancia del SDK público y la sesión del usuario.
 * @returns {Promise<object>} Cliente Supabase configurado con URL y clave anon.
 */
async function getClient() {
  if (!insforgeConfig.anonKey.trim()) throw new Error("Falta configurar la clave pública anon de Supabase.");
  if (!clientPromise) {
    clientPromise = import("https://esm.sh/@supabase/supabase-js@2")
      .then(({ createClient }) => createClient(
        insforgeConfig.baseUrl,
        insforgeConfig.anonKey
      ))
      .catch((error) => {
        clientPromise = undefined;
        throw error;
      });
  }
  return clientPromise;
}

/**
 * Comunica estados de carga y fallos usando texto plano en regiones accesibles.
 * @param {Element|null} element Nodo de estado de la intranet.
 * @param {string} message Texto que se comunicará al usuario.
 * @param {string} state Estado de presentación opcional.
 * @returns {void} No cambia la página si el nodo no está disponible.
 */
function setStatus(element, message, state = "") {
  if (!(element instanceof HTMLElement)) return;
  element.textContent = message;
  if (state) element.dataset.state = state;
  else delete element.dataset.state;
}

/**
 * Traduce los errores del SDK y las excepciones nativas en mensajes legibles.
 * @param {unknown} error Excepción devuelta por Supabase o el navegador.
 * @returns {string} Mensaje de error seguro para la interfaz.
 */
function getErrorMessage(error) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return "Ocurrió un error inesperado.";
}

/**
 * Detecta una sesión inexistente o vencida al consultar el usuario actual.
 * @param {unknown} error Error devuelto por la consulta de autenticación.
 * @returns {boolean} Verdadero cuando la respuesta representa HTTP 401.
 */
function isUnauthenticatedError(error) {
  if (typeof error !== "object" || error === null) return false;
  if ("name" in error && error.name === "AuthSessionMissingError") return true;
  const response = "response" in error && typeof error.response === "object" && error.response !== null
    ? error.response
    : null;
  const status = "status" in error ? error.status
    : "statusCode" in error ? error.statusCode
      : response && "status" in response ? response.status : null;
  return Number(status) === 401;
}

/**
 * Comprueba la sesión y el perfil activo; aplica la matriz de módulos autorizada para el rol.
 * @returns {Promise<void>} Se resuelve al cargar el tablero permitido o redirigir una sesión inválida.
 */
async function initializeCommunityDashboard() {
  const status = document.querySelector("[data-community-status]");
  const workspace = document.querySelector("#community-workspace");
  try {
    const client = await getClient();
    const { data: authData, error: authError } = await client.auth.getUser();
    if (authError) {
      if (isUnauthenticatedError(authError)) {
        window.location.replace("login.html?reason=auth");
        return;
      }
      throw authError;
    }
    const user = authData?.user;
    if (!user?.id) {
      window.location.replace("login.html?reason=auth");
      return;
    }

    const { data: profile, error: profileError } = await client.from("profiles")
      .select("id, role, full_name, institutional_code, is_active")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile?.is_active) {
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) console.error("No se pudo cerrar la sesión de un perfil inactivo.", signOutError);
      window.location.replace("login.html?reason=auth");
      return;
    }
    if (profile.role === "administrador_maestro") {
      window.location.replace("admin.html");
      return;
    }

    const { data: permissions, error: permissionsError } = await client.from("school_role_permissions")
      .select("module, can_access, can_manage")
      .eq("role", profile.role)
      .limit(10);
    if (permissionsError) throw permissionsError;
    const state = {
      client,
      user,
      profile,
      permissions: (permissions || []).filter((item) => Object.hasOwn(MODULE_LABELS, item.module))
    };
    const name = document.querySelector("[data-community-user]");
    const role = document.querySelector("[data-community-role]");
    const welcome = document.querySelector("[data-community-welcome]");
    if (name) name.textContent = profile.full_name || profile.institutional_code;
    if (role) role.textContent = ROLE_LABELS[profile.role] || profile.role;
    if (welcome) welcome.textContent = `Bienvenido, ${profile.full_name || ROLE_LABELS[profile.role] || "usuario"}`;
    if (workspace instanceof HTMLElement) workspace.hidden = false;
    configureSignOut(client);
    configureCommunityNavigation(state);
    renderRoleModules(state);
    const [linkedCourseCount, teacherCourseCount] = await Promise.all([
      renderLinkedStudents(state),
      renderTeacherCourses(state)
    ]);
    const hasAccessibleModules = state.permissions.some((item) =>
      item.can_access === true && Object.hasOwn(MODULE_LABELS, item.module)
    );
    const hasCourseAccess = linkedCourseCount > 0 || teacherCourseCount > 0;
    if (!hasAccessibleModules && !hasCourseAccess) {
      document.querySelector("[data-community-cards]")?.append(
        createMessageCard("No hay módulos habilitados", "Solicita al administrador que revise los permisos del perfil.")
      );
    }
    setStatus(status, "Permisos verificados.", "success");
  } catch (error) {
    setStatus(status, `No se pudo verificar tu sesión o cargar los módulos: ${getErrorMessage(error)}`, "error");
  }
}

/**
 * Cierra la sesión del proveedor y devuelve al usuario al acceso institucional.
 * @param {object} client Cliente Supabase con sesión activa.
 * @returns {void} Registra el manejador del botón de cierre.
 */
function configureSignOut(client) {
  const button = document.querySelector("[data-community-sign-out]");
  const status = document.querySelector("[data-community-status]");
  if (!(button instanceof HTMLButtonElement)) return;
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const { error } = await client.auth.signOut();
      if (error) throw error;
      window.location.replace("login.html");
    } catch (error) {
      setStatus(status, `No se pudo cerrar la sesión: ${getErrorMessage(error)}`, "error");
      button.disabled = false;
    }
  });
}

/**
 * Cambia las vistas laterales solo entre módulos que el rol tiene habilitados.
 * @param {object} state Sesión y permisos devueltos por Supabase.
 * @returns {void} Asocia controles del menú y vista responsive.
 */
function configureCommunityNavigation(state) {
  const allowed = new Set(state.permissions.filter((item) => item.can_access && Object.hasOwn(MODULE_LABELS, item.module))
    .map((item) => item.module));
  const sidebar = document.querySelector("[data-community-sidebar]");
  const toggle = document.querySelector("[data-community-toggle]");
  document.querySelectorAll("[data-module]").forEach((item) => {
    item.hidden = !allowed.has(item.dataset.module);
  });
  document.querySelectorAll("[data-community-nav]").forEach((button) => {
    button.addEventListener("click", () => {
      const viewName = button.dataset.communityNav;
      const permission = state.permissions.find((item) => item.module === viewName);
      if (viewName !== "inicio" && !permission?.can_access) return;
      document.querySelectorAll("[data-community-nav]").forEach((item) => {
        item.classList.toggle("is-active", item === button);
      });
      document.querySelectorAll("[data-community-view]").forEach((view) => {
        const selected = view.dataset.communityView === viewName;
        view.hidden = !selected;
        view.classList.toggle("is-visible", selected);
      });
      const heading = document.querySelector("[data-community-heading]");
      if (heading) heading.textContent = viewName === "inicio" ? "Mi espacio institucional" : MODULE_LABELS[viewName] || viewName;
      if (sidebar instanceof HTMLElement) sidebar.classList.remove("is-open");
      if (toggle instanceof HTMLButtonElement) toggle.setAttribute("aria-expanded", "false");
    });
  });
  if (sidebar instanceof HTMLElement && toggle instanceof HTMLButtonElement) {
    toggle.addEventListener("click", () => {
      const open = !sidebar.classList.contains("is-open");
      sidebar.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
    });
  }
}

/**
 * Muestra accesos de módulo y rutas específicas según el rol autenticado.
 * @param {object} state Perfil y permisos del usuario.
 * @returns {void} Crea tarjetas con enlaces institucionales seguros.
 */
function renderRoleModules(state) {
  const cards = document.querySelector("[data-community-cards]");
  const academic = document.querySelector("[data-academic-destinations]");
  const intranet = document.querySelector("[data-intranet-destinations]");
  const role = state.profile.role;
  state.permissions.filter((item) => item.can_access === true).forEach((permission) => {
    const card = createModuleCard(permission.module, permission.can_manage);
    cards?.append(card);
    if (permission.module === "academico") academic?.append(createRoleDestination(role, permission.module));
    if (permission.module === "intranet") intranet?.append(createRoleDestination(role, permission.module));
  });
}

/**
 * Construye un enlace de módulo sin interpolar datos dinámicos como HTML.
 * @param {string} module Identificador validado del módulo institucional.
 * @param {boolean} canManage Si el rol dispone de permisos de administración en ese módulo.
 * @returns {HTMLElement} Tarjeta accesible que cambia a la vista correspondiente.
 */
function createModuleCard(module, canManage) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "module-card module-card-button";
  card.dataset.communityNav = module;
  card.append(
    createElement("strong", "", MODULE_LABELS[module] || module),
    createElement("span", "", MODULE_DESCRIPTIONS[module] || "Módulo institucional disponible."),
    createElement("b", "", canManage ? "Acceso de gestión" : "Acceso de consulta")
  );
  card.addEventListener("click", () => {
    document.querySelector(`[data-community-nav="${module}"]`)?.click();
  });
  return card;
}

/**
 * Genera los destinos académicos de acuerdo con la función de la cuenta.
 * @param {string} role Rol validado de perfiles.
 * @param {string} module Módulo para el que se crea el destino.
 * @returns {HTMLElement} Tarjeta con enlace a la experiencia correspondiente.
 */
function createRoleDestination(role, module) {
  const teacherRoles = ["docente", "direccion", "auxiliar", "secretaria"];
  const page = role === "alumno" ? "intranet-alumno.html"
    : teacherRoles.includes(role) ? "intranet-docente.html"
      : "";
  if (page) {
    const link = document.createElement("a");
    link.className = "module-card";
    link.href = page;
    link.append(
      createElement("strong", "", role === "alumno" ? "Espacio del alumno" : "Espacio docente"),
      createElement("span", "", "Cursos, actividades y recursos de aprendizaje."),
      createElement("b", "", "Abrir módulo →")
    );
    return link;
  }
  return createMessageCard(MODULE_LABELS[module], MODULE_DESCRIPTIONS[module]);
}

/**
 * Genera una tarjeta informativa estática como texto seguro.
 * @param {string} title Encabezado de la tarjeta.
 * @param {string} description Detalle de la vista.
 * @returns {HTMLElement} Tarjeta no interactiva.
 */
function createMessageCard(title, description) {
  const card = document.createElement("article");
  card.className = "module-card";
  card.append(createElement("strong", "", title), createElement("span", "", description));
  return card;
}

/**
 * Renderiza los hijos vinculados a una cuenta familiar, o la ficha propia del alumno.
 * @param {object} state Perfil y sesión verificados.
 * @returns {Promise<number>} Cantidad de cursos matriculados que se mostraron.
 */
async function renderLinkedStudents(state) {
  const section = document.querySelector("[data-linked-students-section]");
  const list = document.querySelector("[data-linked-students]");
  const academicSection = document.querySelector("[data-linked-academic-section]");
  const academicList = document.querySelector("[data-linked-academic]");
  if (!(section instanceof HTMLElement) || !(list instanceof HTMLElement)
    || !(academicSection instanceof HTMLElement) || !(academicList instanceof HTMLElement)) return 0;
  let students = [];
  if (state.profile.role === "familia") {
    const { data: family, error: familyError } = await state.client.from("school_families")
      .select("id")
      .eq("profile_id", state.user.id)
      .eq("is_active", true)
      .maybeSingle();
    if (familyError) throw familyError;
    if (family?.id) {
      const { data, error } = await state.client.from("school_students")
        .select("id, student_code, first_name, last_name, profile_id, academic_program_id, is_active")
        .eq("family_id", family.id)
        .order("last_name", { ascending: true })
        .limit(100);
      if (error) throw error;
      students = data || [];
    }
  } else if (state.profile.role === "alumno") {
    const { data, error } = await state.client.from("school_students")
      .select("id, student_code, first_name, last_name, profile_id, academic_program_id, is_active")
      .eq("profile_id", state.user.id)
      .limit(1);
    if (error) throw error;
    students = data || [];
  }
  if (!students.length && state.profile.role !== "alumno") return 0;
  const heading = document.querySelector("[data-linked-students-heading]");
  if (heading) heading.textContent = state.profile.role === "familia" ? "Alumnos asociados a tu familia" : "Mi ficha académica";
  section.hidden = false;
  list.replaceChildren();
  const programIds = [...new Set(students.map((student) => student.academic_program_id).filter(Boolean))];
  const studentProfileIds = [...new Set([
    ...(state.profile.role === "alumno" ? [state.user.id] : []),
    ...students.map((student) => student.profile_id).filter(Boolean)
  ])];
  const [programsResult, enrollmentsResult] = await Promise.all([
    programIds.length
      ? state.client.from("academic_programs").select("id, name").in("id", programIds).limit(100)
      : Promise.resolve({ data: [], error: null }),
    studentProfileIds.length
      ? state.client.from("enrollments").select("student_id, course_id").in("student_id", studentProfileIds).limit(500)
      : Promise.resolve({ data: [], error: null })
  ]);
  if (programsResult.error) throw programsResult.error;
  if (enrollmentsResult.error) throw enrollmentsResult.error;
  const programs = programsResult.data || [];
  const enrollments = enrollmentsResult.data || [];
  const courseIds = [...new Set(enrollments.map((enrollment) => enrollment.course_id))];
  const [coursesResult, curriculumResult] = await Promise.all([
    courseIds.length
      ? state.client.from("courses")
        .select("id, code, title, academic_program_id, curriculum_course_id, schedule_text, syllabus_url")
        .in("id", courseIds)
        .limit(500)
      : Promise.resolve({ data: [], error: null }),
    Promise.resolve({ data: [], error: null })
  ]);
  if (coursesResult.error) throw coursesResult.error;
  const courses = coursesResult.data || [];
  const relatedProgramIds = [...new Set(courses.map((course) => course.academic_program_id).filter(Boolean))];
  const missingProgramIds = relatedProgramIds.filter((id) => !programIds.includes(id));
  const additionalProgramsResult = missingProgramIds.length
    ? await state.client.from("academic_programs").select("id, name").in("id", missingProgramIds).limit(100)
    : { data: [], error: null };
  if (additionalProgramsResult.error) throw additionalProgramsResult.error;
  programs.push(...(additionalProgramsResult.data || []));
  const curriculumIds = [...new Set(courses.map((course) => course.curriculum_course_id).filter(Boolean))];
  const curriculumResponse = curriculumIds.length
    ? await state.client.from("curriculum_courses").select("id, cycle, credits").in("id", curriculumIds).limit(500)
    : curriculumResult;
  if (curriculumResponse.error) throw curriculumResponse.error;
  const programById = new Map(programs.map((program) => [program.id, program]));
  const courseById = new Map(courses.map((course) => [course.id, course]));
  const curriculumById = new Map((curriculumResponse.data || []).map((item) => [item.id, item]));
  const displayStudents = students.length ? students : [{
    student_code: state.profile.institutional_code || "",
    first_name: state.profile.full_name || "Alumno",
    last_name: "",
    profile_id: state.user.id,
    academic_program_id: relatedProgramIds[0] || null
  }];
  let visibleCourseCount = 0;
  displayStudents.forEach((student) => {
    const effectiveProfileId = student.profile_id || (state.profile.role === "alumno" ? state.user.id : null);
    const program = programById.get(student.academic_program_id);
    const studentName = [student.first_name, student.last_name].filter(Boolean).join(" ");
    const record = createElement("article", "person-record");
    record.append(
      createElement("strong", "", `${student.student_code ? `${student.student_code} · ` : ""}${studentName}`),
      createElement("small", "", program?.name || "Programa no asignado")
    );
    list.append(record);

    const academicCard = createElement("article", "academic-student-card");
    academicCard.append(
      createElement("h4", "", studentName),
      createElement("p", "academic-program-label", program?.name || "Programa no asignado")
    );
    const studentEnrollments = enrollments.filter((item) => item.student_id === effectiveProfileId);
    const studentCourses = studentEnrollments.map((item) => courseById.get(item.course_id)).filter(Boolean);
    visibleCourseCount += studentCourses.length;
    if (!studentCourses.length) {
      academicCard.append(createElement("p", "field-help", "No hay cursos matriculados para mostrar."));
    } else {
      const courseList = createElement("ul", "academic-course-list");
      studentCourses.forEach((course) => {
        const curriculum = curriculumById.get(course.curriculum_course_id);
        const item = createElement("li", "academic-course-item");
        item.append(
          createElement("strong", "", `${course.code} · ${course.title}`),
          createElement("small", "", [
            curriculum?.cycle ? `Ciclo ${curriculum.cycle}` : "",
            curriculum?.credits != null ? `${Number(curriculum.credits)} créditos` : "",
            course.schedule_text
          ].filter(Boolean).join(" · ") || "Horario o créditos pendientes")
        );
        if (state.profile.role === "alumno") {
          const openCourse = createElement("a", "", "Abrir curso →");
          openCourse.href = `intranet-alumno.html?course_id=${encodeURIComponent(course.id)}`;
          openCourse.setAttribute("aria-label", `Abrir el curso ${course.code} · ${course.title}`);
          item.append(openCourse);
        }
        if (course.syllabus_url && /^https:\/\/[^\s]+$/i.test(course.syllabus_url)) {
          const link = createElement("a", "", "Ver sílabo");
          link.href = course.syllabus_url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          item.append(link);
        }
        courseList.append(item);
      });
      academicCard.append(courseList);
    }
    academicList.append(academicCard);
  });
  academicSection.hidden = false;
  return visibleCourseCount;
}

/**
 * Muestra a cada docente solo sus ofertas asignadas, con programa, carga y horario propios.
 * @param {object} state Perfil, sesión y cliente verificados.
 * @returns {Promise<number>} Cantidad de cursos asignados que se mostraron.
 */
async function renderTeacherCourses(state) {
  if (state.profile.role !== "docente") return 0;
  const section = document.querySelector("[data-teacher-courses-section]");
  const list = document.querySelector("[data-teacher-courses]");
  if (!(section instanceof HTMLElement) || !(list instanceof HTMLElement)) return 0;
  const { data: courses, error: coursesError } = await state.client.from("courses")
    .select("id, code, title, term, academic_program_id, curriculum_course_id, schedule_text, syllabus_url")
    .eq("teacher_id", state.user.id)
    .order("title", { ascending: true })
    .limit(100);
  if (coursesError) throw coursesError;
  const rows = courses || [];
  section.hidden = false;
  list.replaceChildren();
  if (!rows.length) {
    list.append(createElement("p", "field-help", "Todavía no tienes cursos asignados."));
    return 0;
  }
  const programIds = [...new Set(rows.map((course) => course.academic_program_id).filter(Boolean))];
  const curriculumIds = [...new Set(rows.map((course) => course.curriculum_course_id).filter(Boolean))];
  const [programsResult, curriculumResult] = await Promise.all([
    programIds.length
      ? state.client.from("academic_programs").select("id, name").in("id", programIds).limit(100)
      : Promise.resolve({ data: [], error: null }),
    curriculumIds.length
      ? state.client.from("curriculum_courses").select("id, cycle, credits").in("id", curriculumIds).limit(100)
      : Promise.resolve({ data: [], error: null })
  ]);
  if (programsResult.error) throw programsResult.error;
  if (curriculumResult.error) throw curriculumResult.error;
  const programById = new Map((programsResult.data || []).map((program) => [program.id, program]));
  const curriculumById = new Map((curriculumResult.data || []).map((item) => [item.id, item]));
  rows.forEach((course) => {
    const curriculum = curriculumById.get(course.curriculum_course_id);
    const item = createElement("article", "academic-course-item");
    item.append(
      createElement("strong", "", `${course.code} · ${course.title}`),
      createElement("small", "", [
        programById.get(course.academic_program_id)?.name,
        curriculum?.cycle ? `Ciclo ${curriculum.cycle}` : "",
        curriculum?.credits != null ? `${Number(curriculum.credits)} créditos` : "",
        course.term,
        course.schedule_text
      ].filter(Boolean).join(" · ") || "Datos académicos por completar")
    );
    const openCourse = createElement("a", "", "Abrir curso →");
    openCourse.href = `intranet-docente.html?course_id=${encodeURIComponent(course.id)}`;
    openCourse.setAttribute("aria-label", `Abrir el curso ${course.code} · ${course.title}`);
    item.append(openCourse);
    if (course.syllabus_url && /^https:\/\/[^\s]+$/i.test(course.syllabus_url)) {
      const link = createElement("a", "", "Ver sílabo");
      link.href = course.syllabus_url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      item.append(link);
    }
    list.append(item);
  });
  return rows.length;
}

/**
 * Crea nodos con contenido textual para tarjetas y datos de alumnos.
 * @param {string} tag Etiqueta HTML que se utilizará.
 * @param {string} className Clase CSS opcional.
 * @param {string} text Contenido no interpretado como HTML.
 * @returns {HTMLElement} Elemento preparado para anexarse al árbol accesible.
 */
function createElement(tag, className = "", text = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

/**
 * Ejecuta la comprobación de sesión únicamente dentro de la página de intranet compartida.
 * @returns {void} Arranca las comprobaciones y la carga del panel.
 */
if (document.querySelector("#community-workspace")) {
  void initializeCommunityDashboard();
}
