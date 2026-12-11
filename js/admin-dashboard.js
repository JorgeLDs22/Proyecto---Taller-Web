import { insforgeConfig } from "./insforge-config.js";

const SCHOOL_ROLES = {
  alumno: "Alumno",
  docente: "Profesor",
  familia: "Familia",
  direccion: "Dirección",
  tesorero: "Tesorero",
  auxiliar: "Auxiliar",
  secretaria: "Secretaria",
  administrador_maestro: "Administrador"
};
const CHART_COLORS = [
  "var(--chart-color-1)", "var(--chart-color-2)", "var(--chart-color-3)",
  "var(--chart-color-4)", "var(--chart-color-5)", "var(--chart-color-6)"
];
let adminClientPromise;

/**
 * Crea el cliente público de Supabase y conserva la instancia durante la sesión de página.
 * @returns {Promise<object>} Cliente de navegador autenticado con la sesión vigente.
 * @throws {Error} Cuando no existe la clave pública o no carga el SDK.
 */
async function getAdminClient() {
  if (!insforgeConfig.anonKey.trim()) throw new Error("Falta configurar la clave pública anon de Supabase.");
  if (!adminClientPromise) {
    adminClientPromise = import("https://esm.sh/@supabase/supabase-js@2")
      .then(({ createClient }) => createClient(
        insforgeConfig.baseUrl,
        insforgeConfig.anonKey
      ))
      .catch((error) => {
        adminClientPromise = undefined;
        throw error;
      });
  }
  return adminClientPromise;
}

/**
 * Publica mensajes de estado como texto seguro en formularios y regiones accesibles.
 * @param {Element|null} element Nodo HTML que mostrará el resultado.
 * @param {string} message Mensaje de éxito, progreso o error.
 * @param {string} state Estado visual opcional.
 * @returns {void} No realiza cambios cuando no existe un destino válido.
 */
function showMessage(element, message, state = "") {
  if (!(element instanceof HTMLElement)) return;
  element.textContent = message;
  if (state) element.dataset.state = state;
  else delete element.dataset.state;
}

/**
 * Convierte errores del SDK y excepciones nativas en texto presentable.
 * @param {unknown} error Excepción devuelta por Supabase o el navegador.
 * @returns {string} Descripción legible del error.
 */
function errorText(error) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return "Ocurrió un error inesperado.";
}

/**
 * Detecta respuestas de sesión ausente para volver al formulario de acceso.
 * @param {unknown} error Error devuelto al consultar la sesión actual.
 * @returns {boolean} Verdadero cuando el proveedor rechaza la sesión con HTTP 401.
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
 * Crea un elemento de texto sin interpretar contenido de registros como HTML.
 * @param {string} tag Etiqueta HTML que se creará.
 * @param {string} className Clase CSS opcional.
 * @param {string} text Contenido textual inicial.
 * @returns {HTMLElement} Elemento preparado para anexar al documento.
 */
function createTextElement(tag, className = "", text = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

function safeHttpsUrl(value) {
  if (typeof value !== "string" || !value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

/**
 * Verifica sesión y rol maestro antes de habilitar lecturas o cambios administrativos.
 * @returns {Promise<void>} Se resuelve al iniciar los módulos de administración autorizados.
 */
async function initializeAdminDashboard() {
  const status = document.querySelector("[data-admin-status]");
  const workspace = document.querySelector("#admin-workspace");
  try {
    const client = await getAdminClient();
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
    if (profile?.role !== "administrador_maestro" || !profile.is_active) {
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) console.error("No se pudo cerrar la sesión al denegar el panel maestro.", signOutError);
      window.location.replace("login.html?reason=role");
      return;
    }

    const state = {
      client,
      user,
      profile,
      families: [],
      students: [],
      programs: [],
      familyProfiles: [],
      studentProfiles: [],
      userProfiles: [],
      courses: [],
      enrollments: [],
      assignmentSubmissions: [],
      selectedFamilyId: "",
      selectedStudentId: ""
    };
    const nameElement = document.querySelector("[data-admin-user-name]");
    if (nameElement) nameElement.textContent = profile.full_name || user.email || "Administrador";
    if (workspace instanceof HTMLElement) workspace.hidden = false;
    configureAdminSignOut(client);
    configureAdminNavigation();
    configurePeopleTabs();
    configurePersonForms(state);

    await loadPeopleRecords(state);
    configureAdministrativeServices(state);
    await loadAcademicViews(state);
    await Promise.all([
      loadDashboardMetrics(state),
      loadAdmissionContacts(state),
      loadAdministrativeServices(state)
    ]);
    configureAdmissionRealtime(state);
    const identity = document.querySelector("[data-admin-user-title]");
    if (identity) identity.textContent = "Administrador maestro · Sesión verificada";
    showMessage(status, "Permisos verificados · Administrador maestro", "success");
  } catch (error) {
    showMessage(status, `No se pudo verificar la sesión o cargar el panel: ${errorText(error)}`, "error");
  }
}

/**
 * Finaliza de forma explícita la sesión Supabase y reporta errores de cierre al administrador.
 * @param {object} client Cliente autenticado de Supabase.
 * @returns {void} Registra el manejador del botón de salida.
 */
function configureAdminSignOut(client) {
  const button = document.querySelector("[data-admin-sign-out]");
  const status = document.querySelector("[data-admin-status]");
  if (!(button instanceof HTMLButtonElement)) return;
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const { error } = await client.auth.signOut();
      if (error) throw error;
      window.location.replace("login.html");
    } catch (error) {
      showMessage(status, `No se pudo cerrar la sesión: ${errorText(error)}`, "error");
      button.disabled = false;
    }
  });
}

function showAdminView(viewName) {
  const view = [...document.querySelectorAll("[data-admin-view]")]
    .find((item) => item.dataset.adminView === viewName);
  if (!(view instanceof HTMLElement)) return false;
  document.querySelectorAll("[data-admin-view]").forEach((item) => {
    const selected = item === view;
    item.hidden = !selected;
    item.classList.toggle("is-visible", selected);
  });
  const navKey = view.dataset.adminParent || viewName;
  document.querySelectorAll("[data-admin-nav]").forEach((item) => {
    item.classList.toggle("is-active", item.dataset.adminNav === navKey);
  });
  const navItem = [...document.querySelectorAll("[data-admin-nav]")]
    .find((item) => item.dataset.adminNav === navKey);
  const title = view.dataset.adminTitle
    || view.querySelector(".view-heading h2")?.textContent
    || navItem?.querySelector("span:last-child")?.textContent
    || "Administración";
  const heading = document.querySelector("[data-admin-greeting]");
  if (heading) heading.textContent = title;
  return true;
}

/**
 * Activa rutas locales con hash y el control de colapso en escritorio o móvil.
 * @returns {void} Instala los eventos de navegación del panel.
 */
function configureAdminNavigation() {
  const sidebar = document.querySelector("[data-admin-sidebar]");
  const toggle = document.querySelector("[data-sidebar-toggle]");
  const showCurrentRoute = () => {
    const route = window.location.hash.slice(1);
    if (!showAdminView(route || "dashboard")) {
      showAdminView("dashboard");
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#dashboard`);
    }
  };
  document.querySelectorAll("[data-admin-nav]").forEach((button) => {
    button.addEventListener("click", () => {
      const viewName = button.dataset.adminNav;
      if (!viewName) return;
      if (!showAdminView(viewName)) return;
      if (window.location.hash !== `#${viewName}`) {
        window.history.replaceState(null, "", `#${viewName}`);
      }
      if (sidebar instanceof HTMLElement) sidebar.classList.remove("is-open");
      if (toggle instanceof HTMLButtonElement) toggle.setAttribute("aria-expanded", "false");
    });
  });
  window.addEventListener("hashchange", showCurrentRoute);
  showCurrentRoute();
  if (sidebar instanceof HTMLElement && toggle instanceof HTMLButtonElement) {
    toggle.addEventListener("click", () => {
      const isMobile = window.matchMedia("(max-width: 760px)").matches;
      const open = isMobile
        ? !sidebar.classList.contains("is-open")
        : !sidebar.classList.contains("is-collapsed");
      sidebar.classList.toggle(isMobile ? "is-open" : "is-collapsed", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Expandir o cerrar menú" : "Abrir menú");
    });
  }
}

/**
 * Inicializa las pestañas de las fichas de familia y alumno con controles ARIA.
 * @returns {void} Sincroniza las pestañas y paneles dentro de cada formulario.
 */
function configurePeopleTabs() {
  document.querySelectorAll("[data-person-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      const form = tab.closest("form");
      if (!(form instanceof HTMLFormElement)) return;
      const target = tab.dataset.personTab;
      form.querySelectorAll("[data-person-tab]").forEach((item) => {
        const selected = item === tab;
        item.classList.toggle("is-selected", selected);
        item.setAttribute("aria-selected", String(selected));
      });
      form.querySelectorAll("[data-person-panel]").forEach((panel) => {
        const selected = panel.dataset.personPanel === target;
        panel.classList.toggle("is-selected", selected);
        panel.hidden = !selected;
      });
    });
  });
}

/**
 * Actualiza las listas de mantenimiento y los perfiles universitarios.
 * @param {object} state Estado autenticado y colecciones de mantenimiento.
 * @returns {Promise<void>} Se resuelve al cargar y renderizar los registros.
 */
async function loadPeopleRecords(state) {
  const [familiesResult, studentsResult, programsResult, familyProfilesResult, userProfilesResult] = await Promise.all([
    state.client.from("school_families")
      .select("id, family_code, full_name, ubigeo, address, phone, registered_on, system_profile, account_email, profile_id, is_active, avatar_key, avatar_url")
      .order("full_name", { ascending: true })
      .limit(5000),
    state.client.from("school_students")
      .select("id, student_code, first_name, last_name, document_number, family_id, profile_id, academic_program_id, enrollment_code, admission_year, exit_date, exit_reason, category, system_profile, campus, account_email, is_active, avatar_key, avatar_url")
      .order("last_name", { ascending: true })
      .limit(5000),
    state.client.from("academic_programs")
      .select("id, name, category, is_published")
      .order("name", { ascending: true })
      .limit(200),
    state.client.from("profiles")
      .select("id, role, full_name, institutional_code, is_active")
      .eq("role", "familia")
      .order("full_name", { ascending: true })
      .limit(2000),
    state.client.from("profiles")
      .select("id, role, full_name, institutional_code, is_active")
      .in("role", ["docente", "alumno", "administrador_maestro"])
      .order("full_name", { ascending: true })
      .limit(10000)
  ]);
  if (familiesResult.error) throw familiesResult.error;
  if (studentsResult.error) throw studentsResult.error;
  if (programsResult.error) throw programsResult.error;
  if (familyProfilesResult.error) throw familyProfilesResult.error;
  if (userProfilesResult.error) throw userProfilesResult.error;
  state.families = familiesResult.data || [];
  state.students = studentsResult.data || [];
  state.programs = programsResult.data || [];
  state.familyProfiles = familyProfilesResult.data || [];
  state.userProfiles = userProfilesResult.data || [];
  state.studentProfiles = state.userProfiles.filter((profile) => profile.role === "alumno");
  populateAccountSelects(state);
  populateStudentFamilySelect(state);
  populateStudentProgramSelect(state);
  renderPeopleLists(state);
  renderUserProfiles(state);
  configurePeopleFilters(state);
}

function renderUserProfiles(state) {
  const body = document.querySelector("[data-profile-rows]");
  if (!(body instanceof HTMLElement)) return;
  body.replaceChildren();
  if (!state.userProfiles.length) {
    body.append(createTableEmptyRow(5, "No hay perfiles de alumno, docente o administrador."));
    return;
  }
  state.userProfiles.forEach((profile) => {
    const row = document.createElement("tr");
    const roleLabel = SCHOOL_ROLES[profile.role] || profile.role;
    const cells = [
      profile.full_name || "Sin nombre",
      profile.institutional_code || "Sin código",
      roleLabel,
      profile.is_active ? "Activo" : "Inactivo"
    ];
    cells.forEach((value) => row.append(createTextElement("td", "", value)));
    const actionCell = document.createElement("td");
    const button = createTextElement("button", "profile-status-button", profile.is_active ? "Desactivar" : "Activar");
    button.type = "button";
    button.disabled = profile.id === state.user.id;
    button.setAttribute("aria-label", `${profile.is_active ? "Desactivar" : "Activar"} ${profile.full_name || roleLabel}`);
    button.addEventListener("click", () => void toggleUserProfile(state, profile, button));
    actionCell.append(button);
    row.append(actionCell);
    body.append(row);
  });
}

async function toggleUserProfile(state, profile, button) {
  if (profile.id === state.user.id) return;
  button.disabled = true;
  const status = document.querySelector("[data-admin-status]");
  try {
    const { data, error } = await state.client.from("profiles")
      .update({ is_active: !profile.is_active })
      .eq("id", profile.id)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("No se actualizó el perfil; verifica las políticas RLS aplicadas.");
    profile.is_active = !profile.is_active;
    renderUserProfiles(state);
    showMessage(status, `Perfil ${profile.is_active ? "activado" : "desactivado"} correctamente.`, "success");
  } catch (error) {
    showMessage(status, `No se pudo actualizar el perfil: ${errorText(error)}`, "error");
    button.disabled = false;
  }
}

function createTableEmptyRow(columnCount, message) {
  const row = document.createElement("tr");
  const cell = createTextElement("td", "table-empty", message);
  cell.colSpan = columnCount;
  row.append(cell);
  return row;
}

function renderTableRows(selector, rows, columnCount, emptyMessage) {
  const body = document.querySelector(selector);
  if (!(body instanceof HTMLElement)) return;
  body.removeAttribute("aria-busy");
  body.replaceChildren();
  if (!rows.length) {
    body.append(createTableEmptyRow(columnCount, emptyMessage));
    return;
  }
  rows.forEach((values) => {
    const row = document.createElement("tr");
    values.forEach((value) => row.append(createTextElement("td", "", value || "—")));
    body.append(row);
  });
}

function renderTableState(selector, columnCount, message, isLoading = false) {
  const body = document.querySelector(selector);
  if (!(body instanceof HTMLElement)) return;
  if (isLoading) body.setAttribute("aria-busy", "true");
  else body.removeAttribute("aria-busy");
  body.replaceChildren(createTableEmptyRow(columnCount, message));
}

async function loadAcademicViews(state) {
  const tableStates = [
    ["[data-program-rows]", 3],
    ["[data-course-rows]", 6],
    ["[data-enrollment-rows]", 4],
    ["[data-submission-rows]", 5],
    ["[data-teacher-preview-rows]", 6],
    ["[data-student-preview-rows]", 4]
  ];
  tableStates.forEach(([selector, columns]) => renderTableState(selector, columns, "Cargando información académica…", true));
  let academicResults;
  try {
    academicResults = await Promise.all([
      state.client.from("courses")
        .select("id, code, title, term, academic_program_id, teacher_id, is_published")
        .order("title", { ascending: true })
        .limit(5000),
      state.client.from("enrollments")
        .select("student_id, course_id, enrolled_at")
        .order("enrolled_at", { ascending: false })
        .limit(10000),
      state.client.from("assignment_submissions")
        .select("id, student_id, course_id, assignment_id, grade, submitted_at")
        .order("submitted_at", { ascending: false })
        .limit(10000),
      state.client.from("assignments")
        .select("id, title")
        .limit(5000)
    ]);
  } catch (error) {
    tableStates.forEach(([selector, columns]) => renderTableState(
      selector,
      columns,
      "No se pudo cargar esta tabla. Revisa el estado superior."
    ));
    throw error;
  }
  const [coursesResult, enrollmentsResult, submissionsResult, assignmentsResult] = academicResults;
  const queryError = [coursesResult, enrollmentsResult, submissionsResult, assignmentsResult]
    .find((result) => result.error)?.error;
  if (queryError) {
    tableStates.forEach(([selector, columns]) => renderTableState(
      selector,
      columns,
      "No se pudo cargar esta tabla. Revisa el estado superior."
    ));
    throw queryError;
  }
  state.courses = coursesResult.data || [];
  state.enrollments = enrollmentsResult.data || [];
  state.assignmentSubmissions = submissionsResult.data || [];

  const programById = new Map(state.programs.map((program) => [program.id, program]));
  const profileById = new Map(state.userProfiles.map((profile) => [profile.id, profile]));
  const courseById = new Map(state.courses.map((course) => [course.id, course]));
  const studentByProfileId = new Map(state.students.filter((student) => student.profile_id)
    .map((student) => [student.profile_id, student]));
  const assignmentById = new Map((assignmentsResult.data || []).map((assignment) => [assignment.id, assignment]));

  renderTableRows("[data-program-rows]", state.programs.map((program) => [
    program.name,
    program.category || "—",
    program.is_published ? "Publicado" : "Borrador"
  ]), 3, "No hay programas académicos registrados.");

  const courseRows = state.courses.map((course) => [
    course.code,
    course.title,
    programById.get(course.academic_program_id)?.name || "Sin programa",
    profileById.get(course.teacher_id)?.full_name || "Sin docente",
    course.term || "—",
    course.is_published ? "Publicado" : "Borrador"
  ]);
  renderTableRows("[data-course-rows]", courseRows, 6, "No hay cursos registrados.");
  renderTableRows("[data-teacher-preview-rows]", courseRows, 6, "No hay cursos asignados a docentes.");

  const enrollmentRows = state.enrollments.map((enrollment) => {
    const student = studentByProfileId.get(enrollment.student_id);
    const profile = profileById.get(enrollment.student_id);
    const course = courseById.get(enrollment.course_id);
    return [
      student ? `${student.first_name} ${student.last_name}` : profile?.full_name || "Alumno",
      course ? `${course.code} · ${course.title}` : "Curso",
      programById.get(course?.academic_program_id)?.name || "Sin programa",
      enrollment.enrolled_at ? new Date(enrollment.enrolled_at).toLocaleDateString("es-PE") : "—"
    ];
  });
  renderTableRows("[data-enrollment-rows]", enrollmentRows, 4, "No hay matrículas registradas.");
  renderTableRows("[data-student-preview-rows]", enrollmentRows, 4, "No hay cursos matriculados.");

  const submissionRows = state.assignmentSubmissions.map((submission) => {
    const student = studentByProfileId.get(submission.student_id);
    const profile = profileById.get(submission.student_id);
    const course = courseById.get(submission.course_id);
    const assignment = assignmentById.get(submission.assignment_id);
    return [
      student ? `${student.first_name} ${student.last_name}` : profile?.full_name || "Alumno",
      course?.title || "Curso",
      assignment?.title || "Evaluación",
      submission.grade == null ? "Pendiente" : `${submission.grade}/20`,
      new Date(submission.submitted_at).toLocaleDateString("es-PE")
    ];
  });
  renderTableRows("[data-submission-rows]", submissionRows, 5, "No hay entregas registradas.");
}

async function loadAdmissionContacts(state) {
  const body = document.querySelector("[data-admission-rows]");
  if (!(body instanceof HTMLElement)) return;
  const status = document.querySelector("[data-admin-status]");
  body.setAttribute("aria-busy", "true");
  body.replaceChildren(createTableEmptyRow(7, "Cargando postulaciones…"));
  let data;
  try {
    const result = await state.client.from("admission_contacts")
      .select("id, full_name, email, phone, program_interest, program_interest_name, message, status, created_at")
      .order("created_at", { ascending: false })
      .limit(500);
    if (result.error) throw result.error;
    data = result.data;
  } catch (error) {
    body.replaceChildren(createTableEmptyRow(7, "No se pudieron cargar las postulaciones. Revisa el estado superior."));
    throw error;
  } finally {
    body.removeAttribute("aria-busy");
  }
  const programById = new Map(state.programs.map((program) => [program.id, program.name]));
  body.replaceChildren();
  if (!data?.length) {
    body.append(createTableEmptyRow(7, "Aún no hay consultas de admisión."));
    return;
  }
  data.forEach((contact) => {
    const row = document.createElement("tr");
    const values = [
      contact.full_name,
      contact.program_interest_name || programById.get(contact.program_interest) || "Aún no lo sabe",
      [contact.email, contact.phone].filter(Boolean).join(" · "),
      contact.message,
      new Date(contact.created_at).toLocaleString("es-PE")
    ];
    values.forEach((value) => row.append(createTextElement("td", "", value || "—")));
    const statusCell = document.createElement("td");
    const statusSelect = document.createElement("select");
    statusSelect.className = "admission-status-select";
    statusSelect.setAttribute("aria-label", `Estado de la consulta de ${contact.full_name}`);
    [
      ["pendiente", "Pendiente"],
      ["contactado", "Contactado"],
      ["admitido", "Admitido"]
    ].forEach(([value, label]) => statusSelect.append(new Option(label, value)));
    let currentStatus = ["pendiente", "contactado", "admitido"].includes(contact.status)
      ? contact.status
      : "pendiente";
    statusSelect.value = currentStatus;
    statusCell.append(statusSelect);
    row.append(statusCell);
    const actionCell = document.createElement("td");
    const saveButton = createTextElement("button", "profile-status-button", "Guardar");
    saveButton.type = "button";
    saveButton.disabled = true;
    statusSelect.addEventListener("change", () => {
      saveButton.disabled = statusSelect.value === currentStatus;
      saveButton.textContent = "Guardar";
    });
    saveButton.addEventListener("click", async () => {
      saveButton.disabled = true;
      try {
        const { data: updated, error: updateError } = await state.client.from("admission_contacts")
          .update({ status: statusSelect.value, updated_at: new Date().toISOString() })
          .eq("id", contact.id)
          .select("id")
          .maybeSingle();
        if (updateError) throw updateError;
        if (!updated) throw new Error("No se actualizó el estado; revisa las políticas RLS aplicadas.");
        currentStatus = statusSelect.value;
        saveButton.textContent = "Guardado";
        showMessage(status, "Estado de admisión actualizado.", "success");
      } catch (error) {
        saveButton.disabled = false;
        showMessage(status, `No se pudo actualizar la postulación: ${errorText(error)}`, "error");
      }
    });
    actionCell.append(saveButton);
    row.append(actionCell);
    body.append(row);
  });
}

function configureAdmissionRealtime(state) {
  if (state.admissionChannel) return;
  const statusElement = document.querySelector("[data-admin-status]");
  const channel = state.client.channel("admin-admission-contacts")
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "admission_contacts"
    }, () => {
      void loadAdmissionContacts(state)
        .catch((error) => showMessage(statusElement, `No se pudieron actualizar las postulaciones: ${errorText(error)}`, "error"));
    })
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        showMessage(statusElement, "No se pudo activar la actualización en tiempo real de postulaciones.", "error");
      }
    });
  state.admissionChannel = channel;
  window.addEventListener("pagehide", () => {
    void state.client.removeChannel(channel);
  }, { once: true });
}

function configureAdministrativeServices(state) {
  const status = document.querySelector("[data-admin-status]");
  const forms = [
    ["[data-fee-concept-form]", "fee_concepts", (values) => ({
      code: String(values.get("code") || "").trim(),
      title: String(values.get("title") || "").trim(),
      amount: Number(values.get("amount")),
      description: String(values.get("description") || "").trim()
    })],
    ["[data-student-charge-form]", "student_charges", (values) => ({
      student_id: String(values.get("student_id") || ""),
      fee_concept_id: String(values.get("fee_concept_id") || "") || null,
      description: String(values.get("description") || "").trim(),
      amount: Number(values.get("amount")),
      due_date: String(values.get("due_date") || "") || null,
      status: "pendiente"
    })],
    ["[data-workshop-form]", "extracurricular_workshops", (values) => ({
      title: String(values.get("title") || "").trim(),
      description: String(values.get("description") || "").trim(),
      capacity: Number(values.get("capacity")),
      schedule_text: String(values.get("schedule_text") || "").trim(),
      instructor: String(values.get("instructor") || "").trim(),
      is_published: values.get("is_published") === "on"
    })],
    ["[data-summer-course-form]", "summer_courses", (values) => ({
      code: String(values.get("code") || "").trim(),
      title: String(values.get("title") || "").trim(),
      period: String(values.get("period") || "").trim(),
      credits: Number(values.get("credits")),
      vacancies: Number(values.get("vacancies")),
      schedule_text: String(values.get("schedule_text") || "").trim(),
      is_published: values.get("is_published") === "on"
    })]
  ];
  forms.forEach(([selector, table, createPayload]) => {
    const form = document.querySelector(selector);
    if (!(form instanceof HTMLFormElement)) return;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const button = form.querySelector('button[type="submit"]');
      const values = new FormData(form);
      if (button instanceof HTMLButtonElement) button.disabled = true;
      try {
        const { error } = await state.client.from(table).insert([createPayload(values)]);
        if (error) throw error;
        form.reset();
        await loadAdministrativeServices(state);
        showMessage(status, "Registro guardado correctamente.", "success");
      } catch (error) {
        showMessage(status, `No se pudo guardar el registro: ${errorText(error)}`, "error");
      } finally {
        if (button instanceof HTMLButtonElement) button.disabled = false;
      }
    });
  });

  const paymentForm = document.querySelector("[data-payment-form]");
  if (paymentForm instanceof HTMLFormElement) {
    paymentForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!paymentForm.reportValidity()) return;
      const values = new FormData(paymentForm);
      const button = paymentForm.querySelector('button[type="submit"]');
      if (button instanceof HTMLButtonElement) button.disabled = true;
      try {
        const { error } = await state.client.from("student_payments").insert([{
          charge_id: String(values.get("charge_id") || ""),
          amount: Number(values.get("amount")),
          reference: String(values.get("reference") || "").trim(),
          recorded_by: state.user.id
        }]);
        if (error) throw error;
        paymentForm.reset();
        await loadAdministrativeServices(state);
        showMessage(status, "Pago registrado como movimiento administrativo.", "success");
      } catch (error) {
        showMessage(status, `No se pudo registrar el pago: ${errorText(error)}`, "error");
      } finally {
        if (button instanceof HTMLButtonElement) button.disabled = false;
      }
    });
  }
}

async function loadAdministrativeServices(state) {
  const tableStates = [
    ["[data-fee-concept-rows]", 4],
    ["[data-charge-rows]", 5],
    ["[data-payment-rows]", 4],
    ["[data-workshop-rows]", 5],
    ["[data-summer-rows]", 6],
    ["[data-workshop-enrollment-rows]", 5],
    ["[data-summer-enrollment-rows]", 5]
  ];
  tableStates.forEach(([selector, columns]) => renderTableState(selector, columns, "Cargando registros…", true));
  let serviceResults;
  try {
    serviceResults = await Promise.all([
      state.client.from("fee_concepts").select("id, code, title, amount, is_active").order("title").limit(500),
      state.client.from("student_charges").select("id, student_id, fee_concept_id, description, amount, due_date, status").order("created_at", { ascending: false }).limit(2000),
      state.client.from("student_payments").select("id, charge_id, amount, reference, paid_at").order("paid_at", { ascending: false }).limit(2000),
      state.client.from("extracurricular_workshops").select("id, title, schedule_text, instructor, capacity, is_published").order("title").limit(500),
      state.client.from("workshop_enrollments").select("id, workshop_id, student_id, status, created_at").order("created_at", { ascending: false }).limit(5000),
      state.client.from("summer_courses").select("id, code, title, period, vacancies, is_published").order("title").limit(500),
      state.client.from("summer_enrollments").select("id, summer_course_id, student_id, status, created_at").order("created_at", { ascending: false }).limit(5000)
    ]);
  } catch (error) {
    tableStates.forEach(([selector, columns]) => renderTableState(
      selector,
      columns,
      "No se pudieron cargar estos registros. Revisa el estado superior."
    ));
    throw error;
  }
  const [
    conceptsResult,
    chargesResult,
    paymentsResult,
    workshopsResult,
    workshopEnrollmentsResult,
    summerResult,
    summerEnrollmentsResult
  ] = serviceResults;
  const queryError = [
    conceptsResult,
    chargesResult,
    paymentsResult,
    workshopsResult,
    workshopEnrollmentsResult,
    summerResult,
    summerEnrollmentsResult
  ].find((result) => result.error)?.error;
  if (queryError) {
    tableStates.forEach(([selector, columns]) => renderTableState(
      selector,
      columns,
      "No se pudieron cargar estos registros. Revisa el estado superior."
    ));
    throw queryError;
  }
  const concepts = conceptsResult.data || [];
  const charges = chargesResult.data || [];
  const workshops = workshopsResult.data || [];
  const summerCourses = summerResult.data || [];
  const profiles = new Map(state.userProfiles.map((profile) => [profile.id, profile]));
  const conceptsById = new Map(concepts.map((item) => [item.id, item]));
  const chargesById = new Map(charges.map((item) => [item.id, item]));
  const workshopsById = new Map(workshops.map((item) => [item.id, item]));
  const summerById = new Map(summerCourses.map((item) => [item.id, item]));
  const workshopCounts = new Map();
  (workshopEnrollmentsResult.data || []).filter((item) => item.status === "inscrito")
    .forEach((item) => workshopCounts.set(item.workshop_id, (workshopCounts.get(item.workshop_id) || 0) + 1));
  const summerCounts = new Map();
  (summerEnrollmentsResult.data || []).filter((item) => item.status === "inscrito")
    .forEach((item) => summerCounts.set(item.summer_course_id, (summerCounts.get(item.summer_course_id) || 0) + 1));
  const statusElement = document.querySelector("[data-admin-status]");
  const updateStatus = async (table, id, updates, button) => {
    button.disabled = true;
    try {
      const { error } = await state.client.from(table).update(updates).eq("id", id);
      if (error) throw error;
      await loadAdministrativeServices(state);
      showMessage(statusElement, "Estado actualizado.", "success");
    } catch (error) {
      showMessage(statusElement, `No se pudo actualizar el estado: ${errorText(error)}`, "error");
      button.disabled = false;
    }
  };

  const fillSelect = (selector, placeholder, options) => {
    const select = document.querySelector(selector);
    if (!(select instanceof HTMLSelectElement)) return;
    const current = select.value;
    select.replaceChildren(new Option(placeholder, ""));
    options.forEach((option) => select.append(new Option(option.label, option.value)));
    if (options.some((option) => option.value === current)) select.value = current;
  };
  fillSelect('[data-student-charge-form] select[name="student_id"]', "Selecciona un alumno",
    state.userProfiles.filter((profile) => profile.role === "alumno")
      .map((profile) => ({ value: profile.id, label: `${profile.full_name} · ${profile.institutional_code}` })));
  fillSelect('[data-student-charge-form] select[name="fee_concept_id"]', "Cargo manual",
    concepts.filter((item) => item.is_active).map((item) => ({ value: item.id, label: `${item.code} · ${item.title} · S/ ${Number(item.amount).toFixed(2)}` })));
  fillSelect('[data-payment-form] select[name="charge_id"]', "Selecciona un cargo pendiente",
    charges.filter((charge) => charge.status !== "pagado")
      .map((charge) => ({ value: charge.id, label: `${profiles.get(charge.student_id)?.full_name || "Alumno"} · ${charge.description} · S/ ${Number(charge.amount).toFixed(2)}` })));

  const conceptsBody = document.querySelector("[data-fee-concept-rows]");
  if (conceptsBody instanceof HTMLElement) {
    conceptsBody.replaceChildren();
    concepts.forEach((concept) => {
      const row = document.createElement("tr");
      [concept.code, concept.title, `S/ ${Number(concept.amount).toFixed(2)}`]
        .forEach((value) => row.append(createTextElement("td", "", value)));
      const cell = document.createElement("td");
      const button = createTextElement("button", "profile-status-button", concept.is_active ? "Activo" : "Inactivo");
      button.type = "button";
      button.addEventListener("click", () => void updateStatus("fee_concepts", concept.id, { is_active: !concept.is_active }, button));
      cell.append(button);
      row.append(cell);
      conceptsBody.append(row);
    });
    if (!concepts.length) conceptsBody.append(createTableEmptyRow(4, "No hay conceptos."));
  }

  const chargeBody = document.querySelector("[data-charge-rows]");
  if (chargeBody instanceof HTMLElement) {
    chargeBody.replaceChildren();
    charges.forEach((charge) => {
      const profile = profiles.get(charge.student_id);
      const concept = conceptsById.get(charge.fee_concept_id);
      const row = document.createElement("tr");
      [profile?.full_name || "Alumno", concept?.title || charge.description, `S/ ${Number(charge.amount).toFixed(2)}`,
        charge.status, charge.due_date || "—"].forEach((value) => row.append(createTextElement("td", "", value)));
      chargeBody.append(row);
    });
    if (!charges.length) chargeBody.append(createTableEmptyRow(5, "No hay cargos registrados."));
  }
  const paymentBody = document.querySelector("[data-payment-rows]");
  const paymentTotal = document.querySelector("[data-payment-total]");
  if (paymentTotal) paymentTotal.textContent = `S/ ${(paymentsResult.data || []).reduce((total, item) => total + Number(item.amount), 0).toFixed(2)}`;
  if (paymentBody instanceof HTMLElement) {
    paymentBody.replaceChildren();
    (paymentsResult.data || []).forEach((payment) => {
      const charge = chargesById.get(payment.charge_id);
      const row = document.createElement("tr");
      [profiles.get(charge?.student_id)?.full_name || "Alumno", `S/ ${Number(payment.amount).toFixed(2)}`,
        payment.reference || "—", new Date(payment.paid_at).toLocaleDateString("es-PE")]
        .forEach((value) => row.append(createTextElement("td", "", value)));
      paymentBody.append(row);
    });
    if (!paymentsResult.data?.length) paymentBody.append(createTableEmptyRow(4, "No hay pagos registrados."));
  }
  const renderOfferings = (selector, records, type) => {
    const body = document.querySelector(selector);
    if (!(body instanceof HTMLElement)) return;
    body.replaceChildren();
    records.forEach((record) => {
      const row = document.createElement("tr");
      const isWorkshop = type === "workshop";
      const values = isWorkshop
        ? [record.title, [record.schedule_text, record.instructor].filter(Boolean).join(" · "), String(record.capacity), String(workshopCounts.get(record.id) || 0)]
        : [record.code, record.title, record.period || "—", String(record.vacancies), String(summerCounts.get(record.id) || 0)];
      values.forEach((value) => row.append(createTextElement("td", "", value || "—")));
      const statusCell = document.createElement("td");
      const toggle = createTextElement("button", "profile-status-button", record.is_published ? "Publicado" : "Borrador");
      toggle.type = "button";
      toggle.addEventListener("click", () => void updateStatus(
        isWorkshop ? "extracurricular_workshops" : "summer_courses",
        record.id,
        { is_published: !record.is_published },
        toggle
      ));
      statusCell.append(toggle);
      row.append(statusCell);
      body.append(row);
    });
    const count = type === "workshop" ? 5 : 6;
    if (!records.length) body.append(createTableEmptyRow(count, "No hay registros."));
  };
  renderOfferings("[data-workshop-rows]", workshops, "workshop");
  renderOfferings("[data-summer-rows]", summerCourses, "summer");
  const renderEnrollments = (selector, records, type) => {
    const body = document.querySelector(selector);
    if (!(body instanceof HTMLElement)) return;
    body.replaceChildren();
    records.forEach((record) => {
      const isWorkshop = type === "workshop";
      const row = document.createElement("tr");
      [
        profiles.get(record.student_id)?.full_name || "Alumno",
        isWorkshop ? workshopsById.get(record.workshop_id)?.title || "Taller" : summerById.get(record.summer_course_id)?.title || "Curso",
        record.status,
        new Date(record.created_at).toLocaleDateString("es-PE")
      ].forEach((value) => row.append(createTextElement("td", "", value)));
      const actionCell = document.createElement("td");
      const action = createTextElement("button", "profile-status-button", record.status === "inscrito" ? "Retirar" : "Reactivar");
      action.type = "button";
      action.addEventListener("click", () => void updateStatus(
        isWorkshop ? "workshop_enrollments" : "summer_enrollments",
        record.id,
        { status: record.status === "inscrito" ? "retirado" : "inscrito" },
        action
      ));
      actionCell.append(action);
      row.append(actionCell);
      body.append(row);
    });
    if (!records.length) body.append(createTableEmptyRow(5, "No hay inscripciones."));
  };
  renderEnrollments("[data-workshop-enrollment-rows]", workshopEnrollmentsResult.data || [], "workshop");
  renderEnrollments("[data-summer-enrollment-rows]", summerEnrollmentsResult.data || [], "summer");

  const conceptSelect = document.querySelector('[data-student-charge-form] select[name="fee_concept_id"]');
  const amountInput = document.querySelector('[data-student-charge-form] input[name="amount"]');
  const descriptionInput = document.querySelector('[data-student-charge-form] input[name="description"]');
  if (conceptSelect instanceof HTMLSelectElement && amountInput instanceof HTMLInputElement && descriptionInput instanceof HTMLInputElement
    && conceptSelect.dataset.changeInitialized !== "true") {
    conceptSelect.dataset.changeInitialized = "true";
    conceptSelect.addEventListener("change", () => {
      const concept = concepts.find((item) => item.id === conceptSelect.value);
      if (!concept) return;
      amountInput.value = String(concept.amount);
      descriptionInput.value = concept.title;
    });
  }
}

/**
 * Llena las opciones de usuarios existentes y vínculos familiares.
 * @param {object} state Colecciones consultadas desde Supabase.
 * @returns {void} Reemplaza las opciones de cuenta y familia vinculada.
 */
function populateAccountSelects(state) {
  const familySelect = document.querySelector("[data-family-profiles]");
  const studentSelect = document.querySelector("[data-student-profiles]");
  const fill = (select, profiles, placeholder) => {
    if (!(select instanceof HTMLSelectElement)) return;
    const currentValue = select.value;
    select.replaceChildren(new Option(placeholder, ""));
    profiles.forEach((profile) => {
      const suffix = profile.is_active ? "" : " · INACTIVA";
      select.append(new Option(`${profile.full_name} · ${profile.institutional_code}${suffix}`, profile.id));
    });
    select.value = currentValue;
  };
  fill(familySelect, state.familyProfiles, "Sin cuenta vinculada");
  fill(studentSelect, state.studentProfiles, "Sin cuenta vinculada");
}

/**
 * Pobla el selector de familias existentes para enlazar una ficha de alumno.
 * @param {object} state Registros de familias cargados.
 * @returns {void} Mantiene la selección actual siempre que siga disponible.
 */
function populateStudentFamilySelect(state) {
  const select = document.querySelector("[data-student-family]");
  if (!(select instanceof HTMLSelectElement)) return;
  const selectedValue = select.value;
  select.replaceChildren(new Option("Sin familia vinculada", ""));
  state.families.forEach((family) => {
    select.append(new Option(`${family.family_code} · ${family.full_name}`, family.id));
  });
  select.value = selectedValue;
}

/**
 * Llena la lista de programas existentes, incluidos los no publicados para uso interno.
 * @param {object} state Colecciones académicas autorizadas del panel maestro.
 * @returns {void} Conserva la selección actual si el programa sigue disponible.
 */
function populateStudentProgramSelect(state) {
  const select = document.querySelector("[data-student-program]");
  if (!(select instanceof HTMLSelectElement)) return;
  const selectedValue = select.value;
  select.replaceChildren(new Option("Sin programa asignado", ""));
  state.programs.forEach((program) => {
    const suffix = program.is_published ? "" : " · Borrador";
    select.append(new Option(`${program.name}${suffix}`, program.id));
  });
  select.value = selectedValue;
}

/**
 * Dibuja las listas de mantenimiento y asocia cada fila con la edición correspondiente.
 * @param {object} state Colecciones locales de familias, alumnos y filtros.
 * @returns {void} Actualiza ambas mitades de mantenimiento sin insertar HTML arbitrario.
 */
function renderPeopleLists(state) {
  const familyList = document.querySelector("[data-family-list]");
  const studentList = document.querySelector("[data-student-list]");
  if (familyList instanceof HTMLElement) {
    familyList.replaceChildren();
    const familySearch = document.querySelector("[data-family-search]");
    const familyYear = document.querySelector("[data-family-year]");
    const familyStatus = document.querySelector("[data-family-status]");
    const term = familySearch instanceof HTMLInputElement ? familySearch.value.trim().toLocaleLowerCase("es") : "";
    const year = familyYear instanceof HTMLSelectElement ? familyYear.value : "";
    const status = familyStatus instanceof HTMLSelectElement ? familyStatus.value : "";
    const filtered = state.families.filter((family) => {
      const textMatches = `${family.family_code} ${family.full_name}`.toLocaleLowerCase("es").includes(term);
      const yearMatches = !year || String(family.registered_on || "").slice(0, 4) === year;
      const statusMatches = status === "" || String(family.is_active) === status;
      return textMatches && yearMatches && statusMatches;
    });
    if (!filtered.length) familyList.append(createTextElement("p", "empty-list", "No se encontraron familias."));
    filtered.forEach((family) => {
      const button = createTextElement("button", "person-record", "");
      button.type = "button";
      button.dataset.familyRecordId = family.id;
      button.classList.toggle("is-selected", family.id === state.selectedFamilyId);
      button.append(
        createTextElement("strong", "", `${family.family_code} · ${family.full_name}`),
        createTextElement("small", "", `${family.ubigeo || "Sin ubigeo"} · ${family.is_active ? "Activa" : "Inactiva"}`)
      );
      button.addEventListener("click", () => void selectFamily(state, family.id));
      familyList.append(button);
    });
  }
  if (studentList instanceof HTMLElement) {
    studentList.replaceChildren();
    const search = document.querySelector("[data-student-search]");
    const year = document.querySelector("[data-student-year]");
    const status = document.querySelector("[data-student-status]");
    const term = search instanceof HTMLInputElement ? search.value.trim().toLocaleLowerCase("es") : "";
    const yearValue = year instanceof HTMLSelectElement ? year.value : "";
    const statusValue = status instanceof HTMLSelectElement ? status.value : "";
    const familyById = new Map(state.families.map((family) => [family.id, family]));
    const filtered = state.students.filter((student) => {
      const name = `${student.student_code} ${student.first_name} ${student.last_name}`.toLocaleLowerCase("es");
      const textMatches = name.includes(term);
      const yearMatches = !yearValue || String(student.admission_year || "") === yearValue;
      const statusMatches = statusValue === "" || String(student.is_active) === statusValue;
      return textMatches && yearMatches && statusMatches;
    });
    if (!filtered.length) studentList.append(createTextElement("p", "empty-list", "No se encontraron alumnos."));
    filtered.forEach((student) => {
      const family = familyById.get(student.family_id);
      const button = createTextElement("button", "person-record", "");
      button.type = "button";
      button.dataset.studentRecordId = student.id;
      button.classList.toggle("is-selected", student.id === state.selectedStudentId);
      button.append(
        createTextElement("strong", "", `${student.student_code} · ${student.first_name} ${student.last_name}`),
        createTextElement("small", "", [
          state.programs.find((program) => program.id === student.academic_program_id)?.name,
          family?.full_name,
          student.is_active ? "Activo" : "Inactivo"
        ].filter(Boolean).join(" · "))
      );
      button.addEventListener("click", () => selectStudent(state, student.id));
      studentList.append(button);
    });
  }
}

/**
 * Configura búsqueda, filtros por año/estado, nuevas fichas e importaciones de hojas de cálculo.
 * @param {object} state Estado del panel con cliente, personas y filtros.
 * @returns {void} Vincula los controles de mantenimiento de familias y alumnos.
 */
function configurePersonForms(state) {
  const familyForm = document.querySelector("[data-family-form]");
  const studentForm = document.querySelector("[data-student-form]");
  document.querySelectorAll("[data-family-search], [data-family-year], [data-family-status], [data-student-search], [data-student-year], [data-student-status]")
    .forEach((input) => input.addEventListener("input", () => renderPeopleLists(state)));
  document.querySelectorAll("[data-family-year], [data-family-status], [data-student-year], [data-student-status]")
    .forEach((input) => input.addEventListener("change", () => renderPeopleLists(state)));

  const familyNew = document.querySelector("[data-family-new]");
  if (familyNew instanceof HTMLButtonElement && familyForm instanceof HTMLFormElement) {
    familyNew.addEventListener("click", () => clearPersonForm(familyForm, "family"));
  }
  const studentNew = document.querySelector("[data-student-new]");
  if (studentNew instanceof HTMLButtonElement && studentForm instanceof HTMLFormElement) {
    studentNew.addEventListener("click", () => clearPersonForm(studentForm, "student"));
  }
  if (familyForm instanceof HTMLFormElement) {
    familyForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void saveFamily(state, familyForm);
    });
    configureFamilyChildren(state, familyForm);
  }
  if (studentForm instanceof HTMLFormElement) {
    studentForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void saveStudent(state, studentForm);
    });
  }

  const familyImport = document.querySelector("[data-family-import]");
  const studentImport = document.querySelector("[data-student-import]");
  if (familyImport instanceof HTMLInputElement) {
    familyImport.addEventListener("change", () => void importPeopleSpreadsheet(state, familyImport, "families"));
  }
  if (studentImport instanceof HTMLInputElement) {
    studentImport.addEventListener("change", () => void importPeopleSpreadsheet(state, studentImport, "students"));
  }
}

/**
 * Limpia el formulario seleccionado y prepara una ficha nueva.
 * @param {HTMLFormElement} form Formulario de familia o alumno.
 * @param {"family"|"student"} type Tipo de ficha que se va a crear.
 * @returns {void} Reinicia campos y pestaña activa sin modificar registros.
 */
function clearPersonForm(form, type) {
  form.reset();
  const idField = form.elements.namedItem("id");
  if (idField instanceof HTMLInputElement) idField.value = "";
  const activeCheckbox = form.elements.namedItem("is_active");
  if (activeCheckbox instanceof HTMLInputElement) activeCheckbox.checked = true;
  form.querySelectorAll("[data-person-tab]").forEach((tab, index) => {
    const selected = index === 0;
    tab.classList.toggle("is-selected", selected);
    tab.setAttribute("aria-selected", String(selected));
  });
  form.querySelectorAll("[data-person-panel]").forEach((panel, index) => {
    panel.classList.toggle("is-selected", index === 0);
    panel.hidden = index !== 0;
  });
  const title = document.querySelector(`[data-${type}-form-title]`);
  if (title) title.textContent = type === "family" ? "Datos de la Familia" : "Datos del Alumno";
  if (type === "student") {
    const courses = form.querySelector("[data-student-courses]");
    courses?.replaceChildren(createTextElement("p", "field-help", "Selecciona un alumno para consultar su carga académica."));
  }
  showMessage(form.querySelector(`[data-${type}-status]`), "", "");
}

/**
 * Instala filtros de búsqueda por año y estado en ambos paneles de mantenimiento.
 * @param {object} state Estado con los registros locales.
 * @returns {void} Población inicial de opciones y sincronización de listas.
 */
function configurePeopleFilters(state) {
  const currentYear = new Date().getFullYear();
  const years = new Set([String(currentYear)]);
  state.families.forEach((family) => {
    const year = String(family.registered_on || "").slice(0, 4);
    if (year) years.add(year);
  });
  state.students.forEach((student) => {
    if (student.admission_year) years.add(String(student.admission_year));
  });
  ["[data-family-year]", "[data-student-year]"].forEach((selector) => {
    const select = document.querySelector(selector);
    if (!(select instanceof HTMLSelectElement)) return;
    const previous = select.value;
    select.replaceChildren(new Option("Todos", ""));
    [...years].sort((a, b) => Number(b) - Number(a)).forEach((year) => select.append(new Option(year, year)));
    select.value = previous;
  });
}

/**
 * Selecciona una familia y carga sus contactos e hijos para edición.
 * @param {object} state Estado del panel.
 * @param {string} familyId Identificador de familia de la base de datos.
 * @returns {Promise<void>} Se resuelve al mostrar la ficha completa.
 */
async function selectFamily(state, familyId) {
  const form = document.querySelector("[data-family-form]");
  if (!(form instanceof HTMLFormElement)) return;
  const family = state.families.find((item) => item.id === familyId);
  if (!family) return;
  state.selectedFamilyId = familyId;
  renderPeopleLists(state);
  const title = document.querySelector("[data-family-form-title]");
  if (title) title.textContent = `Datos de la Familia · ${family.family_code}`;
  fillFormFields(form, family);
  const active = form.elements.namedItem("is_active");
  if (active instanceof HTMLInputElement) active.checked = family.is_active;
  if (family.profile_id) setSelectValue(form, "profile_id", family.profile_id);
  ["father", "mother", "guardian"].forEach((type) => {
    ["full_name", "document_number", "phone", "email", "birth_date", "relationship"]
      .forEach((field) => setSelectValue(form, `${type}_${field}`, ""));
  });

  const { data, error } = await state.client.from("family_members")
    .select("member_type, full_name, document_number, phone, email, birth_date, relationship")
    .eq("family_id", family.id)
    .limit(3);
  if (error) {
    showMessage(form.querySelector("[data-family-status]"), `No se pudieron cargar los datos familiares: ${errorText(error)}`, "error");
    return;
  }
  (data || []).forEach((member) => {
    const prefix = member.member_type;
    setSelectValue(form, `${prefix}_full_name`, member.full_name);
    setSelectValue(form, `${prefix}_document_number`, member.document_number);
    setSelectValue(form, `${prefix}_phone`, member.phone);
    setSelectValue(form, `${prefix}_email`, member.email);
    setSelectValue(form, `${prefix}_birth_date`, member.birth_date);
    setSelectValue(form, `${prefix}_relationship`, member.relationship);
  });
  renderLinkedChildren(state, family.id);
  form.querySelectorAll("[data-person-tab]").forEach((tab, index) => {
    const selected = index === 0;
    tab.classList.toggle("is-selected", selected);
    tab.setAttribute("aria-selected", String(selected));
  });
  form.querySelectorAll("[data-person-panel]").forEach((panel, index) => {
    panel.classList.toggle("is-selected", index === 0);
    panel.hidden = index !== 0;
  });
}

/**
 * Rellena controles de una ficha usando sus nombres de campo.
 * @param {HTMLFormElement} form Formulario propietario de los campos.
 * @param {object} record Registro recibido desde Supabase.
 * @returns {void} Copia solo valores escalares a controles compatibles.
 */
function fillFormFields(form, record) {
  Object.entries(record).forEach(([name, value]) => setSelectValue(form, name, value));
}

/**
 * Asigna un valor a input, textarea o select existente sin sustituir el DOM del formulario.
 * @param {HTMLFormElement} form Formulario donde se busca el campo.
 * @param {string} name Nombre del control.
 * @param {unknown} value Valor obtenido desde la base de datos.
 * @returns {void} No realiza cambios cuando el campo no pertenece al formulario.
 */
function setSelectValue(form, name, value) {
  const field = form.elements.namedItem(name);
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement) {
    field.value = value == null ? "" : String(value);
  }
}

/**
 * Actualiza la lista de alumnos y permite vincular o desvincularlos de una familia.
 * @param {object} state Estado con alumnos y familia seleccionada.
 * @param {string} familyId Identificador de familia seleccionado.
 * @returns {void} Renderiza los hijos actuales y el selector de alumnos disponibles.
 */
function renderLinkedChildren(state, familyId) {
  const list = document.querySelector("[data-family-children-list]");
  const select = document.querySelector("[data-family-child-select]");
  if (!(list instanceof HTMLElement) || !(select instanceof HTMLSelectElement)) return;
  list.replaceChildren();
  const children = state.students.filter((student) => student.family_id === familyId);
  if (!children.length) list.append(createTextElement("p", "field-help", "Esta familia aún no tiene alumnos vinculados."));
  children.forEach((student) => {
    const row = createTextElement("div", "linked-child", `${student.student_code} · ${student.first_name} ${student.last_name}`);
    const unlink = createTextElement("button", "", "Desvincular");
    unlink.type = "button";
    unlink.addEventListener("click", async () => {
      try {
        const { error } = await state.client.from("school_students")
          .update({ family_id: null })
          .eq("id", student.id);
        if (error) throw error;
        await loadPeopleRecords(state);
        renderLinkedChildren(state, familyId);
      } catch (error) {
        showMessage(document.querySelector("[data-family-status]"), `No se pudo desvincular el alumno: ${errorText(error)}`, "error");
      }
    });
    row.append(unlink);
    list.append(row);
  });

  const selectedValue = select.value;
  select.replaceChildren(new Option("Selecciona un alumno", ""));
  state.students.filter((student) => !student.family_id || student.family_id === familyId).forEach((student) => {
    select.append(new Option(`${student.student_code} · ${student.first_name} ${student.last_name}`, student.id));
  });
  select.value = selectedValue;
}

/**
 * Añade o actualiza el vínculo familia-alumno usando la ficha ya seleccionada.
 * @param {object} state Estado autenticado con la familia activa.
 * @param {HTMLFormElement} form Formulario de familia donde vive el selector.
 * @returns {void} Registra el evento de vinculación segura.
 */
function configureFamilyChildren(state, form) {
  const button = form.querySelector("[data-family-add-child]");
  const select = form.querySelector("[data-family-child-select]");
  if (!(button instanceof HTMLButtonElement) || !(select instanceof HTMLSelectElement)) return;
  button.addEventListener("click", async () => {
    const familyId = String(form.elements.namedItem("id")?.value || state.selectedFamilyId);
    if (!familyId || !select.value) {
      showMessage(form.querySelector("[data-family-status]"), "Guarda la familia y selecciona un alumno para vincular.", "error");
      return;
    }
    try {
      const { error } = await state.client.from("school_students")
        .update({ family_id: select.value })
        .eq("id", select.value);
      if (error) throw error;
      await loadPeopleRecords(state);
      renderLinkedChildren(state, familyId);
      showMessage(form.querySelector("[data-family-status]"), "Alumno vinculado a la familia.", "success");
    } catch (error) {
      showMessage(form.querySelector("[data-family-status]"), `No se pudo vincular el alumno: ${errorText(error)}`, "error");
    }
  });
}

/**
 * Persiste los datos generales y los tres contactos familiares, y sincroniza el estado de cuenta.
 * @param {object} state Cliente y caché del panel administrativo.
 * @param {HTMLFormElement} form Formulario completo de familias.
 * @returns {Promise<void>} Se resuelve tras guardar la ficha y recargar sus listas.
 */
async function saveFamily(state, form) {
  const status = form.querySelector("[data-family-status]");
  if (!form.reportValidity()) return;
  const values = new FormData(form);
  const familyCode = String(values.get("family_code") || "").trim().toUpperCase();
  const fullName = String(values.get("full_name") || "").trim();
  const profileId = String(values.get("profile_id") || "") || null;
  const isActive = Boolean(values.get("is_active"));
  const file = values.get("avatar");
  const original = state.families.find((family) => family.id === values.get("id"));
  const payload = {
    family_code: familyCode,
    full_name: fullName,
    ubigeo: String(values.get("ubigeo") || "").trim() || null,
    address: String(values.get("address") || "").trim(),
    phone: String(values.get("phone") || "").trim(),
    registered_on: String(values.get("registered_on") || "") || new Date().toISOString().slice(0, 10),
    system_profile: String(values.get("system_profile") || "").trim(),
    account_email: String(values.get("account_email") || "").trim().toLowerCase(),
    profile_id: profileId,
    is_active: isActive
  };
  if (profileId && !state.familyProfiles.some((profile) => profile.id === profileId)) {
    showMessage(status, "La cuenta vinculada debe tener el rol Familia.", "error");
    return;
  }
  if (file instanceof File && file.size && !isValidImage(file, 5)) {
    showMessage(status, "La imagen debe ser PNG, JPG o WebP de hasta 5 MB.", "error");
    return;
  }
  const submit = form.querySelector('button[type="submit"]');
  if (submit instanceof HTMLButtonElement) submit.disabled = true;
  let avatarUpload;
  let familySaved = false;
  try {
    if (file instanceof File && file.size) {
      avatarUpload = await uploadPrivateAvatar(state.client, file, "familias", familyCode);
      payload.avatar_key = avatarUpload.key;
      payload.avatar_url = avatarUpload.url;
    } else if (original) {
      payload.avatar_key = original.avatar_key;
      payload.avatar_url = original.avatar_url;
    }
    let familyId = original?.id;
    if (familyId) {
      const { error } = await state.client.from("school_families")
        .update(payload)
        .eq("id", familyId);
      if (error) throw error;
    } else {
      const { data, error } = await state.client.from("school_families")
        .insert([payload])
        .select("id")
        .single();
      if (error) throw error;
      familyId = data.id;
      state.selectedFamilyId = familyId;
    }
    familySaved = true;
    await saveFamilyContacts(state.client, familyId, values);
    await updateLinkedProfileStatus(state.client, profileId, "familia", isActive);
    await loadPeopleRecords(state);
    await selectFamily(state, familyId);
    showMessage(status, "Datos de la familia guardados correctamente.", "success");
  } catch (error) {
    if (avatarUpload?.key && !familySaved) {
      const { error: cleanupError } = await state.client.storage.from("course-files").remove(avatarUpload.key);
      if (cleanupError) {
        showMessage(status, `${errorText(error)}. No se pudo retirar la imagen nueva: ${errorText(cleanupError)}`, "error");
        if (submit instanceof HTMLButtonElement) submit.disabled = false;
        return;
      }
    }
    showMessage(status, familySaved
      ? `La ficha principal se guardó, pero falló una operación posterior: ${errorText(error)}`
      : `No se pudo guardar la familia: ${errorText(error)}`, "error");
  } finally {
    if (submit instanceof HTMLButtonElement) submit.disabled = false;
  }
}

/**
 * Inserta, actualiza o elimina los contactos de padre, madre y apoderado de una familia.
 * @param {object} client Cliente Supabase autenticado y autorizado por RLS.
 * @param {string} familyId Familia propietaria de las personas de contacto.
 * @param {FormData} values Campos de contacto entregados por el formulario.
 * @returns {Promise<void>} Se resuelve cuando cada relación queda persistida.
 */
async function saveFamilyContacts(client, familyId, values) {
  for (const type of ["father", "mother", "guardian"]) {
    const memberType = type === "father" ? "padre" : type === "mother" ? "madre" : "apoderado";
    const fullName = String(values.get(`${type}_full_name`) || "").trim();
    const { data: existing, error: selectError } = await client.from("family_members")
      .select("id")
      .eq("family_id", familyId)
      .eq("member_type", memberType)
      .maybeSingle();
    if (selectError) throw selectError;
    if (!fullName) {
      if (existing?.id) {
        const { error } = await client.from("family_members").delete().eq("id", existing.id);
        if (error) throw error;
      }
      continue;
    }
    const member = {
      family_id: familyId,
      member_type: memberType,
      full_name: fullName,
      document_number: String(values.get(`${type}_document_number`) || "").trim() || null,
      phone: String(values.get(`${type}_phone`) || "").trim(),
      email: String(values.get(`${type}_email`) || "").trim().toLowerCase() || null,
      birth_date: String(values.get(`${type}_birth_date`) || "") || null,
      relationship: type === "guardian" ? String(values.get("guardian_relationship") || "").trim() || null : null
    };
    const result = existing?.id
      ? await client.from("family_members").update(member).eq("id", existing.id)
      : await client.from("family_members").insert([member]);
    if (result.error) throw result.error;
  }
}

/**
 * Persiste los campos del alumno, sus datos académicos y su vínculo familiar o de usuario.
 * @param {object} state Cliente y registros del panel.
 * @param {HTMLFormElement} form Formulario completo de alumnos.
 * @returns {Promise<void>} Se resuelve al guardar y volver a cargar la ficha.
 */
async function saveStudent(state, form) {
  const status = form.querySelector("[data-student-status]");
  if (!form.reportValidity()) return;
  const values = new FormData(form);
  const studentCode = String(values.get("student_code") || "").trim().toUpperCase();
  const firstName = String(values.get("first_name") || "").trim();
  const lastName = String(values.get("last_name") || "").trim();
  const profileId = String(values.get("profile_id") || "") || null;
  const isActive = Boolean(values.get("is_active"));
  const file = values.get("avatar");
  const original = state.students.find((student) => student.id === values.get("id"));
  const yearValue = String(values.get("admission_year") || "").trim();
  const payload = {
    student_code: studentCode,
    first_name: firstName,
    last_name: lastName,
    document_number: String(values.get("document_number") || "").trim() || null,
    family_id: String(values.get("family_id") || "") || null,
    profile_id: profileId,
    academic_program_id: String(values.get("academic_program_id") || "") || null,
    enrollment_code: String(values.get("enrollment_code") || "").trim(),
    admission_year: yearValue ? Number(yearValue) : null,
    exit_date: String(values.get("exit_date") || "") || null,
    exit_reason: String(values.get("exit_reason") || "").trim(),
    category: String(values.get("category") || "").trim(),
    system_profile: String(values.get("system_profile") || "").trim(),
    campus: String(values.get("campus") || "").trim(),
    account_email: String(values.get("account_email") || "").trim().toLowerCase(),
    is_active: isActive
  };
  if (profileId && !state.studentProfiles.some((profile) => profile.id === profileId)) {
    showMessage(status, "La cuenta vinculada debe tener el rol Alumno.", "error");
    return;
  }
  if (file instanceof File && file.size && !isValidImage(file, 5)) {
    showMessage(status, "La imagen debe ser PNG, JPG o WebP de hasta 5 MB.", "error");
    return;
  }
  const submit = form.querySelector('button[type="submit"]');
  if (submit instanceof HTMLButtonElement) submit.disabled = true;
  let avatarUpload;
  let studentSaved = false;
  try {
    if (file instanceof File && file.size) {
      avatarUpload = await uploadPrivateAvatar(state.client, file, "alumnos", studentCode);
      payload.avatar_key = avatarUpload.key;
      payload.avatar_url = avatarUpload.url;
    } else if (original) {
      payload.avatar_key = original.avatar_key;
      payload.avatar_url = original.avatar_url;
    }
    let studentId = original?.id;
    if (studentId) {
      const { error } = await state.client.from("school_students")
        .update(payload)
        .eq("id", studentId);
      if (error) throw error;
    } else {
      const { data, error } = await state.client.from("school_students")
        .insert([payload])
        .select("id")
        .single();
      if (error) throw error;
      studentId = data.id;
      state.selectedStudentId = studentId;
    }
    studentSaved = true;
    await updateLinkedProfileStatus(state.client, profileId, "alumno", isActive);
    await loadPeopleRecords(state);
    selectStudent(state, studentId);
    showMessage(status, "Datos del alumno guardados correctamente.", "success");
  } catch (error) {
    if (avatarUpload?.key && !studentSaved) {
      const { error: cleanupError } = await state.client.storage.from("course-files").remove(avatarUpload.key);
      if (cleanupError) {
        showMessage(status, `${errorText(error)}. No se pudo retirar la imagen nueva: ${errorText(cleanupError)}`, "error");
        if (submit instanceof HTMLButtonElement) submit.disabled = false;
        return;
      }
    }
    showMessage(status, studentSaved
      ? `La ficha principal se guardó, pero falló una operación posterior: ${errorText(error)}`
      : `No se pudo guardar el alumno: ${errorText(error)}`, "error");
  } finally {
    if (submit instanceof HTMLButtonElement) submit.disabled = false;
  }
}

/**
 * Selecciona una ficha de alumno y rellena todos sus campos para mantenimiento.
 * @param {object} state Estado con las fichas y selector de alumno.
 * @param {string} studentId Identificador UUID del alumno.
 * @returns {void} Muestra la ficha seleccionada en el editor.
 */
function selectStudent(state, studentId) {
  const form = document.querySelector("[data-student-form]");
  if (!(form instanceof HTMLFormElement)) return;
  const student = state.students.find((item) => item.id === studentId);
  if (!student) return;
  state.selectedStudentId = studentId;
  renderPeopleLists(state);
  fillFormFields(form, student);
  const active = form.elements.namedItem("is_active");
  if (active instanceof HTMLInputElement) active.checked = student.is_active;
  const title = document.querySelector("[data-student-form-title]");
  if (title) title.textContent = `Datos del Alumno · ${student.student_code}`;
  void loadStudentAcademicCourses(state, student);
  form.querySelectorAll("[data-person-tab]").forEach((tab, index) => {
    const selected = index === 0;
    tab.classList.toggle("is-selected", selected);
    tab.setAttribute("aria-selected", String(selected));
  });
  form.querySelectorAll("[data-person-panel]").forEach((panel, index) => {
    panel.classList.toggle("is-selected", index === 0);
    panel.hidden = index !== 0;
  });
}

/**
 * Consulta las asignaturas cursadas por el perfil vinculado y muestra carrera, ciclo y créditos.
 * @param {object} state Estado de sesión y colecciones del panel maestro.
 * @param {object} student Ficha académica seleccionada.
 * @returns {Promise<void>} Renderiza los cursos o presenta el error en la ficha.
 */
async function loadStudentAcademicCourses(state, student) {
  const list = document.querySelector("[data-student-courses]");
  const status = document.querySelector("[data-student-status]");
  if (!(list instanceof HTMLElement)) return;
  list.replaceChildren();
  if (!student.profile_id) {
    list.append(createTextElement("p", "field-help", "Vincula una cuenta de alumno para consultar sus matrículas."));
    return;
  }
  list.append(createTextElement("p", "field-help", "Consultando cursos matriculados..."));
  try {
    const { data: enrollments, error: enrollmentError } = await state.client.from("enrollments")
      .select("course_id")
      .eq("student_id", student.profile_id)
      .limit(100);
    if (enrollmentError) throw enrollmentError;
    if (state.selectedStudentId !== student.id) return;
    const courseIds = [...new Set((enrollments || []).map((item) => item.course_id))];
    if (!courseIds.length) {
      list.replaceChildren(createTextElement("p", "field-help", "Este alumno aún no tiene cursos matriculados."));
      return;
    }
    const { data: courses, error: coursesError } = await state.client.from("courses")
      .select("id, code, title, academic_program_id, curriculum_course_id, schedule_text, syllabus_url")
      .in("id", courseIds)
      .order("title", { ascending: true })
      .limit(100);
    if (coursesError) throw coursesError;
    if (state.selectedStudentId !== student.id) return;
    const curriculumIds = [...new Set((courses || []).map((course) => course.curriculum_course_id).filter(Boolean))];
    const curriculumResult = curriculumIds.length
      ? await state.client.from("curriculum_courses")
        .select("id, cycle, credits")
        .in("id", curriculumIds)
        .limit(100)
      : { data: [], error: null };
    if (curriculumResult.error) throw curriculumResult.error;
    const curriculumById = new Map((curriculumResult.data || []).map((item) => [item.id, item]));
    list.replaceChildren();
    (courses || []).forEach((course) => {
      const curriculum = curriculumById.get(course.curriculum_course_id);
      const item = createTextElement("article", "academic-course-item");
      item.append(
        createTextElement("strong", "", `${course.code} · ${course.title}`),
        createTextElement("small", "", [
          state.programs.find((program) => program.id === course.academic_program_id)?.name,
          curriculum?.cycle ? `Ciclo ${curriculum.cycle}` : "",
          curriculum?.credits != null ? `${Number(curriculum.credits)} créditos` : "",
          course.schedule_text
        ].filter(Boolean).join(" · ") || "Datos académicos por completar")
      );
      if (course.syllabus_url) {
        const url = safeHttpsUrl(course.syllabus_url);
        if (url) {
          const link = createTextElement("a", "", "Ver sílabo");
          link.href = url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          item.append(link);
        }
      }
      list.append(item);
    });
    if (!(courses || []).length) list.append(createTextElement("p", "field-help", "Este alumno aún no tiene cursos matriculados."));
  } catch (error) {
    if (state.selectedStudentId === student.id) {
      list.replaceChildren(createTextElement("p", "field-help", "No se pudo cargar la carga académica."));
      showMessage(status, `No se pudieron cargar los cursos del alumno: ${errorText(error)}`, "error");
    }
  }
}

/**
 * Sincroniza la marca de vigencia de un perfil previamente creado en Supabase.
 * @param {object} client Cliente autenticado con privilegios maestros verificados.
 * @param {string|null} profileId UUID del perfil vinculado, o null si se desvincula.
 * @param {string} expectedRole Rol exigido para el vínculo institucional.
 * @param {boolean} isActive Nuevo estado de acceso.
 * @returns {Promise<void>} Se resuelve si el perfil coincide y su vigencia se actualiza.
 * @throws {Error} Si el perfil no existe, tiene otro rol o la actualización es rechazada.
 */
async function updateLinkedProfileStatus(client, profileId, expectedRole, isActive) {
  if (!profileId) return;
  const { data: profile, error: readError } = await client.from("profiles")
    .select("id, role")
    .eq("id", profileId)
    .maybeSingle();
  if (readError) throw readError;
  if (!profile || profile.role !== expectedRole) {
    throw new Error(`El usuario vinculado no corresponde al rol ${SCHOOL_ROLES[expectedRole] || expectedRole}.`);
  }
  const { error } = await client.from("profiles")
    .update({ is_active: isActive })
    .eq("id", profileId);
  if (error) throw error;
}

/**
 * Carga la foto de una ficha en el bucket privado y devuelve ambas referencias de Storage.
 * @param {object} client Cliente Supabase administrativo.
 * @param {File} file Archivo seleccionado por el personal autorizado.
 * @param {string} group Tipo de persona que determina la carpeta del objeto.
 * @param {string} code Código institucional que forma parte de la ruta.
 * @returns {Promise<{key: string, url: string}>} Clave de descarga y URL registrada.
 * @throws {Error} Si el tipo, tamaño o carga del archivo no es válido.
 */
async function uploadPrivateAvatar(client, file, group, code) {
  if (!isValidImage(file, 5)) throw new Error("La imagen debe ser PNG, JPG o WebP de hasta 5 MB.");
  const safeCode = code.replace(/[^A-Z0-9-]/gi, "_");
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100);
  const key = `school/avatars/${group}/${safeCode}/${Date.now()}-${safeName}`;
  const { data, error } = await client.storage.from("course-files").upload(key, file);
  if (error) throw error;
  if (!data?.key || !data?.url) throw new Error("El almacenamiento no devolvió la clave y URL de la imagen.");
  return { key: data.key, url: data.url };
}

/**
 * Comprueba los límites de formato y tamaño de imágenes de perfil o de marca.
 * @param {File} file Archivo seleccionado.
 * @param {number} maxMegabytes Tamaño máximo permitido en megabytes.
 * @returns {boolean} Verdadero si el MIME es imagen admitida y no supera el límite.
 */
function isValidImage(file, maxMegabytes) {
  return file instanceof File
    && ["image/png", "image/jpeg", "image/webp"].includes(file.type)
    && file.size > 0
    && file.size <= maxMegabytes * 1024 * 1024;
}

/**
 * Importa una hoja Excel o CSV localmente en el navegador y valida cada fila antes de insertarla.
 * El archivo no se envía al proveedor de la librería de lectura; solo se solicita su código.
 * @param {object} state Cliente autenticado de Supabase.
 * @param {HTMLInputElement} input Control de archivo asociado a la entidad.
 * @param {"families"|"students"} entity Tabla de destino y esquema esperado.
 * @returns {Promise<void>} Se resuelve al insertar registros válidos o informar el resultado.
 */
async function importPeopleSpreadsheet(state, input, entity) {
  const status = document.querySelector(entity === "families" ? "[data-family-import-status]" : "[data-student-import-status]");
  const file = input.files?.[0];
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) {
    showMessage(status, "El archivo supera el límite de 10 MB.", "error");
    input.value = "";
    return;
  }
  try {
    showMessage(status, "Leyendo archivo localmente y validando filas...", "");
    const XLSX = await import("https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs");
    const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: false });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!firstSheet) throw new Error("El archivo no contiene una hoja con datos.");
    const sourceRows = XLSX.utils.sheet_to_json(firstSheet, { defval: "", raw: false });
    if (!sourceRows.length) throw new Error("La hoja no contiene filas para importar.");
    if (sourceRows.length > 1000) throw new Error("La hoja supera el límite de 1,000 registros por importación.");
    const validRows = [];
    const invalidRows = [];
    sourceRows.forEach((source, index) => {
      const record = mapSpreadsheetRow(source, entity);
      const validation = validateImportedRecord(record, entity);
      if (validation) invalidRows.push(`Fila ${index + 2}: ${validation}`);
      else validRows.push(record);
    });
    if (!validRows.length) {
      showMessage(status, `No hay filas válidas. ${invalidRows.slice(0, 5).join(" ")}`, "error");
      return;
    }
    const table = entity === "families" ? "school_families" : "school_students";
    const { error } = await state.client.from(table).insert(validRows);
    if (error) throw error;
    await loadPeopleRecords(state);
    const invalidSummary = invalidRows.length ? ` Se omitieron ${invalidRows.length} filas inválidas.` : "";
    showMessage(status, `Se importaron ${validRows.length} registros.${invalidSummary}`, invalidRows.length ? "" : "success");
  } catch (error) {
    showMessage(status, `No se pudo importar el archivo: ${errorText(error)}`, "error");
  } finally {
    input.value = "";
  }
}

/**
 * Normaliza nombres de cabecera en español e inglés para producir el esquema del modelo.
 * @param {object} source Objeto de fila generado por la hoja.
 * @param {"families"|"students"} entity Tipo de persona a importar.
 * @returns {object} Registro con columnas compatibles con Supabase.
 */
function mapSpreadsheetRow(source, entity) {
  const normalized = new Map(Object.entries(source).map(([key, value]) => [
    key.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, ""),
    String(value ?? "").trim()
  ]));
  const get = (...names) => {
    for (const name of names) {
      const value = normalized.get(name);
      if (value !== undefined) return value;
    }
    return "";
  };
  if (entity === "families") {
    return {
      family_code: get("familycode", "codigofamilia", "codigo"),
      full_name: get("fullname", "nombrefamilia", "familia", "nombre"),
      ubigeo: get("ubigeo"),
      address: get("address", "direccion"),
      phone: get("phone", "telefono", "celular"),
      registered_on: get("registeredon", "fecharegistro", "fecha"),
      system_profile: get("systemprofile", "perfil")
    };
  }
  return {
    student_code: get("studentcode", "codigoalumno", "codigo"),
    first_name: get("firstname", "nombres", "nombre"),
    last_name: get("lastname", "apellidos"),
    document_number: get("documentnumber", "dni", "documento"),
    enrollment_code: get("enrollmentcode", "matricula", "codigomatricula"),
    admission_year: get("admissionyear", "anoingreso", "anioingreso"),
    exit_date: get("exitdate", "fechasalida"),
    exit_reason: get("exitreason", "motivodesalida"),
    category: get("category", "categoria"),
    system_profile: get("systemprofile", "perfil"),
    campus: get("campus", "sede")
  };
}

/**
 * Valida campos obligatorios y límites básicos de cada fila Excel antes del insert.
 * @param {object} record Fila transformada al esquema de familia o alumno.
 * @param {"families"|"students"} entity Tipo de tabla de destino.
 * @returns {string} Motivo de rechazo, o cadena vacía cuando la fila es válida.
 */
function validateImportedRecord(record, entity) {
  if (entity === "families") {
    if (!/^[A-Z0-9-]{2,32}$/.test(record.family_code.toUpperCase())) return "código de familia inválido.";
    if (record.full_name.length < 2 || record.full_name.length > 160) return "nombre de familia obligatorio (2-160 caracteres).";
    if (record.ubigeo && !/^[0-9]{6}$/.test(record.ubigeo)) return "ubigeo debe tener seis dígitos.";
    record.family_code = record.family_code.toUpperCase();
    record.ubigeo = record.ubigeo || null;
    const registeredOn = normalizeSpreadsheetDate(record.registered_on);
    if (record.registered_on && !registeredOn) return "fecha de registro inválida (usa DD/MM/AAAA o AAAA-MM-DD).";
    record.registered_on = registeredOn || new Date().toISOString().slice(0, 10);
    return "";
  }
  if (!/^[A-Z0-9-]{2,32}$/.test(record.student_code.toUpperCase())) return "código de alumno inválido.";
  if (record.first_name.length < 2 || record.first_name.length > 100) return "nombres obligatorios (2-100 caracteres).";
  if (record.last_name.length < 2 || record.last_name.length > 120) return "apellidos obligatorios (2-120 caracteres).";
  if (record.document_number && !/^\d{8,12}$/.test(record.document_number)) return "DNI/documento inválido.";
  if (record.admission_year && (!/^\d{4}$/.test(record.admission_year) || Number(record.admission_year) < 1900)) return "año de ingreso inválido.";
  const exitDate = normalizeSpreadsheetDate(record.exit_date);
  if (record.exit_date && !exitDate) return "fecha de salida inválida (usa DD/MM/AAAA o AAAA-MM-DD).";
  record.student_code = record.student_code.toUpperCase();
  record.document_number = record.document_number || null;
  record.admission_year = record.admission_year ? Number(record.admission_year) : null;
  record.exit_date = exitDate || null;
  return "";
}

/**
 * Convierte fechas de Excel y formatos habituales en Perú a una fecha ISO validada.
 * @param {unknown} value Fecha de celda, texto ISO, DD/MM/AAAA o serial de Excel.
 * @returns {string} Fecha AAAA-MM-DD válida o cadena vacía si el valor no es interpretable.
 */
function normalizeSpreadsheetDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  const text = String(value ?? "").trim();
  if (!text) return "";
  let year;
  let month;
  let day;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const local = /^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/.exec(text);
  if (iso) {
    year = Number(iso[1]);
    month = Number(iso[2]);
    day = Number(iso[3]);
  } else if (local) {
    day = Number(local[1]);
    month = Number(local[2]);
    year = Number(local[3]);
  } else if (/^\d+(?:\.\d+)?$/.test(text) && Number(text) >= 20000 && Number(text) <= 100000) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(text)) * 86400000);
    if (!Number.isNaN(date.getTime())) return date.toISOString().slice(0, 10);
    return "";
  } else {
    return "";
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return "";
  return date.toISOString().slice(0, 10);
}

/**
 * Consulta métricas universitarias y genera los gráficos del dashboard administrativo.
 * @param {object} state Cliente, programas y cursos autorizados.
 * @returns {Promise<void>} Se resuelve al representar contadores, dona y barras.
 */
async function loadDashboardMetrics(state) {
  const [studentsResult, profilesResult, coursesResult] = await Promise.all([
    state.client.from("school_students")
      .select("id, academic_program_id")
      .eq("is_active", true)
      .limit(10000),
    state.client.from("profiles")
      .select("role, is_active")
      .eq("is_active", true)
      .in("role", ["alumno", "docente", "administrador_maestro"])
      .limit(10000),
    state.client.from("courses")
      .select("id")
      .limit(10000)
  ]);
  if (studentsResult.error) throw studentsResult.error;
  if (profilesResult.error) throw profilesResult.error;
  if (coursesResult.error) throw coursesResult.error;
  const students = studentsResult.data || [];
  const profiles = profilesResult.data || [];
  const activeStudents = profiles.filter((profile) => profile.role === "alumno").length;
  const count = (selector, value) => {
    const element = document.querySelector(selector);
    if (element) element.textContent = String(value);
  };
  count("[data-metric-students]", activeStudents);
  count("[data-metric-teachers]", profiles.filter((profile) => profile.role === "docente").length);
  count("[data-metric-programs]", state.programs.length);
  count("[data-metric-courses]", (coursesResult.data || []).length);
  const date = document.querySelector("[data-dashboard-date]");
  if (date) date.textContent = new Intl.DateTimeFormat("es-PE", { dateStyle: "long" }).format(new Date());
  renderEnrollmentChart(students, state.programs);
  renderStaffChart(profiles);
}

/**
 * Grafica la matrícula activa por programa académico.
 * @param {Array<{academic_program_id: string|null}>} students Fichas activas.
 * @param {Array<{id: string, name: string}>} programs Programas del catálogo.
 * @returns {void} Actualiza el gráfico circular y su leyenda.
 */
function renderEnrollmentChart(students, programs) {
  const chart = document.querySelector("[data-enrollment-chart]");
  const legend = document.querySelector("[data-enrollment-legend]");
  if (!(chart instanceof HTMLElement) || !(legend instanceof HTMLElement)) return;
  const counts = programs.map((program) => ({
    label: program.name,
    value: students.filter((student) => student.academic_program_id === program.id).length
  }));
  const programIds = new Set(programs.map((program) => program.id));
  const noProgram = students.filter((student) => !student.academic_program_id
    || !programIds.has(student.academic_program_id)).length;
  if (noProgram) counts.push({ label: "Sin programa asignado", value: noProgram });
  const total = counts.reduce((sum, item) => sum + item.value, 0);
  let cursor = 0;
  const segments = counts.map((item, index) => {
    const start = cursor;
    cursor += total ? item.value / total * 100 : 0;
    return `${CHART_COLORS[index % CHART_COLORS.length]} ${start}% ${cursor}%`;
  });
  chart.style.background = total
    ? `conic-gradient(${segments.join(", ")})`
    : "conic-gradient(var(--chart-empty) 0 100%)";
  chart.setAttribute("aria-label", `Matrículas activas: ${total}, distribuidas por programa`);
  legend.replaceChildren();
  counts.forEach((item, index) => {
    const row = document.createElement("li");
    const swatch = createTextElement("span", "legend-swatch");
    swatch.style.setProperty("--legend-color", CHART_COLORS[index % CHART_COLORS.length]);
    const label = createTextElement("span", "", item.label);
    const number = createTextElement("strong", "", String(item.value));
    row.append(swatch, label, number);
    legend.append(row);
  });
}

/**
 * Dibuja barras proporcionales con perfiles activos por rol universitario.
 * @param {Array<{role: string}>} profiles Perfiles activos consultados en Supabase.
 * @returns {void} Renderiza una fila por categoría de personal.
 */
function renderStaffChart(profiles) {
  const chart = document.querySelector("[data-staff-chart]");
  if (!(chart instanceof HTMLElement)) return;
  const roles = ["alumno", "docente", "administrador_maestro"];
  const counts = roles.map((role) => ({
    role,
    label: SCHOOL_ROLES[role],
    value: profiles.filter((profile) => profile.role === role).length
  }));
  const maximum = Math.max(1, ...counts.map((item) => item.value));
  chart.replaceChildren();
  counts.forEach((item) => {
    const row = createTextElement("div", "staff-bar-row");
    const label = createTextElement("span", "", item.label);
    const track = createTextElement("span", "staff-bar-track");
    const fill = createTextElement("span", "staff-bar-fill");
    fill.style.width = `${item.value / maximum * 100}%`;
    track.append(fill);
    row.append(label, track, createTextElement("strong", "", String(item.value)));
    chart.append(row);
  });
}

/**
 * Guarda una referencia de padre, madre o apoderado con el estado del formulario.
 * @param {object} client Cliente Supabase con privilegios administrativos.
 * @param {string} familyId UUID de familia.
 * @param {string} memberType Tipo de relación permitido por el esquema.
 * @param {object} member Datos validados del contacto.
 * @returns {Promise<void>} Se resuelve al insertar o modificar el contacto.
 */
/**
 * Inicia el panel solo en la página administrativa; el rol se vuelve a verificar en Supabase.
 * @returns {void} Ejecuta la protección de sesión y carga de datos.
 */
if (document.querySelector("[data-admin-status]")) {
  void initializeAdminDashboard();
}
