import { insforgeConfig } from "./insforge-config.js";

let clientPromise;

/**
 * Crea una sola instancia compartida del cliente público de Supabase.
 * @returns {Promise<object>} Cliente configurado con URL y clave anon del proyecto.
 * @throws {Error} Cuando falta la clave pública o no se puede cargar el SDK.
 */
async function getSupabaseClient() {
  if (!insforgeConfig.anonKey.trim()) {
    throw new Error("Falta configurar la clave pública anon de Supabase.");
  }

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
 * Extrae un mensaje legible de errores del SDK y de excepciones JavaScript.
 * @param {unknown} error Error original entregado por la operación.
 * @returns {string} Mensaje para comunicar el resultado en la interfaz.
 */
function getErrorMessage(error) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return "Ocurrió un error inesperado. Inténtalo nuevamente.";
}

function isUnauthenticatedError(error) {
  if (!error || typeof error !== "object") return false;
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
 * Actualiza un mensaje accesible sin interpretar el texto como HTML.
 * @param {Element|null} element Nodo de estado que recibirá el mensaje.
 * @param {string} message Texto plano que se mostrará.
 * @param {string} state Estado visual opcional, por ejemplo error o success.
 * @returns {void} No realiza cambios si el nodo no es un elemento HTML.
 */
function setMessage(element, message, state) {
  if (!(element instanceof HTMLElement)) return;
  element.textContent = message;
  if (state) element.dataset.state = state;
  else delete element.dataset.state;
}

const menuToggle = document.querySelector(".menu-toggle");
const primaryNav = document.querySelector("#primary-nav");

// Mantiene sincronizados el atributo del documento, los controles y la preferencia persistida.
function setTheme(theme) {
  const isDark = theme === "dark";
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
  document.documentElement.classList.toggle("dark-mode", isDark);
  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    button.setAttribute("aria-pressed", String(isDark));
    button.setAttribute("aria-label", isDark ? "Activar modo claro" : "Activar modo oscuro");
    const icon = button.querySelector(".theme-icon");
    const label = button.querySelector(".theme-label");
    if (icon) icon.textContent = isDark ? "☀" : "☾";
    if (label) label.textContent = isDark ? "Modo claro" : "Modo oscuro";
  });
}

if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-revealed");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12 });
  document.querySelectorAll("main section:not(.hero), .footer-column, .career-card, .curriculum-step, .requirements-list li")
    .forEach((element) => {
      element.classList.add("reveal-ready");
      revealObserver.observe(element);
    });
}

let savedTheme = "light";
try {
  savedTheme = localStorage.getItem("unip-theme") === "dark" ? "dark" : "light";
} catch (error) {
  console.warn("No se pudo leer la preferencia del tema.", error);
}
setTheme(savedTheme);
document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    try {
      localStorage.setItem("unip-theme", nextTheme);
    } catch (error) {
      console.warn("No se pudo guardar la preferencia del tema.", error);
    }
  });
});

if (menuToggle && primaryNav) {
  menuToggle.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    menuToggle.setAttribute("aria-label", isOpen ? "Abrir menú" : "Cerrar menú");
    primaryNav.classList.toggle("is-open", !isOpen);
  });

  primaryNav.addEventListener("click", (event) => {
    if (event.target instanceof HTMLAnchorElement) {
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.setAttribute("aria-label", "Abrir menú");
      primaryNav.classList.remove("is-open");
    }
  });
}

document.querySelectorAll("[data-current-year]").forEach((element) => {
  element.textContent = String(new Date().getFullYear());
});

function safeImageUrl(value) {
  if (!value) return "";
  if (/^assets\/img\/[a-z0-9._/-]+$/i.test(value)) return value;
  try {
    const url = new URL(value, window.location.href);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

function normalizeCareerName(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/gi, " ")
    .trim()
    .toLocaleLowerCase("es");
}

const localCareerDetails = new Map(
  [...document.querySelectorAll("#career-list .career-card")].map((card) => [
    normalizeCareerName(card.dataset.careerName),
    {
      imageUrl: card.querySelector("img")?.getAttribute("src") || "",
      summary: card.querySelector(".career-summary")?.textContent || "",
      profile: card.dataset.careerProfile || ""
    }
  ])
);

const CAREER_REFERENCE_DETAILS = new Map([
  ["ingenieria de sistemas e informatica", {
    profile: "Forma profesionales capaces de analizar necesidades, diseñar sistemas de información y construir soluciones de software seguras, accesibles y escalables. Integra programación, datos, infraestructura y gestión de proyectos con responsabilidad ética.",
    duration: "10 semestres (5 años) · referencial",
    degree: "Grado de Bachiller y Título Profesional · denominación por validar",
    fields: ["Desarrollo de software", "Arquitectura y análisis de sistemas", "Datos e inteligencia de negocios", "Ciberseguridad y servicios TI"],
    curriculum: [["Ciclo 1", "Fundamentos de Programación", "Matemática Discreta"], ["Ciclo 2", "Programación Orientada a Objetos", "Estructuras de Datos"], ["Ciclo 3", "Bases de Datos", "Ingeniería de Requisitos"], ["Ciclo 4", "Arquitectura de Software", "Redes y Servicios en la Nube"]]
  }],
  ["ingenieria civil", {
    profile: "Prepara profesionales para planificar, diseñar y supervisar infraestructura civil con criterios de seguridad, sostenibilidad y normativa. Aplica ciencias de la ingeniería, modelado, gestión de obra y evaluación de riesgos.",
    duration: "10 semestres (5 años) · referencial",
    degree: "Grado de Bachiller y Título Profesional · denominación por validar",
    fields: ["Diseño estructural y construcción", "Transporte y obras viales", "Recursos hídricos y saneamiento", "Supervisión y gestión de proyectos"],
    curriculum: [["Ciclo 1", "Dibujo y Expresión Gráfica", "Geometría y Trigonometría"], ["Ciclo 2", "Estática", "Topografía"], ["Ciclo 3", "Resistencia de Materiales", "Mecánica de Suelos"], ["Ciclo 4", "Análisis Estructural", "Hidráulica Aplicada"]]
  }],
  ["ingenieria industrial", {
    profile: "Forma profesionales que mejoran sistemas productivos y de servicios mediante análisis cuantitativo, gestión de operaciones, calidad, logística y evaluación económica. Lidera proyectos de transformación con enfoque humano y sostenible.",
    duration: "10 semestres (5 años) · referencial",
    degree: "Grado de Bachiller y Título Profesional · denominación por validar",
    fields: ["Operaciones y producción", "Logística y cadena de suministro", "Calidad y mejora continua", "Consultoría y gestión de proyectos"],
    curriculum: [["Ciclo 1", "Introducción a la Ingeniería Industrial", "Estadística Aplicada"], ["Ciclo 2", "Procesos Industriales", "Investigación de Operaciones I"], ["Ciclo 3", "Gestión de Operaciones", "Logística y Cadena de Suministro"], ["Ciclo 4", "Gestión de Calidad", "Planeamiento de la Producción"]]
  }],
  ["ingenieria mecanica y electronica", {
    profile: "Integra fundamentos mecánicos, electrónicos y de control para diseñar, mantener y mejorar equipos y sistemas automatizados. Promueve seguridad, eficiencia energética y sostenibilidad en soluciones industriales.",
    duration: "10 semestres (5 años) · referencial",
    degree: "Grado de Bachiller y Título Profesional · denominación por validar",
    fields: ["Diseño mecánico y mantenimiento", "Automatización y control", "Electrónica e instrumentación", "Gestión de proyectos industriales"],
    curriculum: [["Ciclo 1", "Física para Ingeniería", "Expresión Gráfica Mecánica"], ["Ciclo 2", "Circuitos Eléctricos", "Ciencia de Materiales"], ["Ciclo 3", "Termodinámica", "Electrónica Analógica"], ["Ciclo 4", "Sistemas de Control", "Diseño de Máquinas"]]
  }],
  ["administracion de empresas", {
    profile: "Desarrolla capacidades para formular estrategias y gestionar organizaciones, personas y recursos con visión analítica, ética y emprendedora. Interpreta información financiera y de mercado para tomar decisiones y mejorar resultados.",
    duration: "10 semestres (5 años) · referencial",
    degree: "Grado de Bachiller y Título Profesional · denominación por validar",
    fields: ["Gestión estratégica y operaciones", "Emprendimiento y nuevos negocios", "Recursos humanos", "Consultoría y gestión comercial"],
    curriculum: [["Ciclo 1", "Fundamentos de Administración", "Contabilidad para la Gestión"], ["Ciclo 2", "Comportamiento Organizacional", "Estadística para Negocios"], ["Ciclo 3", "Gestión de Operaciones", "Marketing Estratégico"], ["Ciclo 4", "Finanzas Corporativas", "Gestión del Talento Humano"]]
  }],
  ["contabilidad y finanzas", {
    profile: "Prepara profesionales que elaboran e interpretan información contable y financiera, evalúan riesgos y apoyan decisiones organizacionales. Desempeñan su labor conforme a las normas aplicables, la ética y los controles internos.",
    duration: "10 semestres (5 años) · referencial",
    degree: "Grado de Bachiller y Título Profesional · denominación por validar",
    fields: ["Contabilidad financiera y auditoría", "Tributación y cumplimiento", "Finanzas corporativas", "Control de gestión y riesgos"],
    curriculum: [["Ciclo 1", "Contabilidad General", "Matemática Financiera"], ["Ciclo 2", "Contabilidad Intermedia", "Derecho Empresarial"], ["Ciclo 3", "Tributación Empresarial", "Costos y Presupuestos"], ["Ciclo 4", "Auditoría Financiera", "Finanzas Corporativas"]]
  }],
  ["marketing y negocios internacionales", {
    profile: "Forma profesionales que investigan mercados, desarrollan propuestas de valor y planifican estrategias de marketing y expansión internacional. Integra datos, comunicación, comercio exterior y negociación intercultural.",
    duration: "10 semestres (5 años) · referencial",
    degree: "Grado de Bachiller y Título Profesional · denominación por validar",
    fields: ["Marketing estratégico y digital", "Investigación de mercados", "Comercio exterior y logística internacional", "Gestión de marcas y ventas"],
    curriculum: [["Ciclo 1", "Fundamentos de Marketing", "Entorno Económico Global"], ["Ciclo 2", "Investigación de Mercados", "Comportamiento del Consumidor"], ["Ciclo 3", "Marketing Digital", "Comercio Exterior"], ["Ciclo 4", "Estrategia de Marca", "Logística Internacional"]]
  }],
  ["medicina humana", {
    profile: "Propone una formación para brindar atención integral centrada en las personas, aplicar razonamiento clínico basado en evidencia y participar en promoción, prevención y recuperación de la salud con responsabilidad ética.",
    duration: "14 semestres (7 años) · referencial",
    degree: "Grado de Bachiller y Título Profesional · denominación y requisitos por validar",
    fields: ["Atención clínica y hospitalaria", "Atención primaria y salud comunitaria", "Investigación biomédica", "Gestión y administración en salud"],
    curriculum: [["Ciclo 1", "Biología Celular y Molecular", "Anatomía Humana I"], ["Ciclo 2", "Fisiología Humana", "Histología y Embriología"], ["Ciclo 3", "Patología General", "Farmacología Básica"], ["Ciclo 4", "Medicina Interna I", "Epidemiología Clínica"]]
  }],
  ["enfermeria", {
    profile: "Forma profesionales para brindar cuidado integral y continuo a personas, familias y comunidades. Planifica intervenciones de enfermería basadas en evidencia, educación para la salud, seguridad del paciente y principios éticos.",
    duration: "10 semestres (5 años) · referencial",
    degree: "Grado de Bachiller y Título Profesional · denominación por validar",
    fields: ["Enfermería clínica y hospitalaria", "Salud comunitaria y familiar", "Gestión de servicios de salud", "Docencia e investigación en enfermería"],
    curriculum: [["Ciclo 1", "Fundamentos de Enfermería", "Anatomía y Fisiología"], ["Ciclo 2", "Proceso de Atención de Enfermería", "Microbiología y Parasitología"], ["Ciclo 3", "Enfermería del Adulto", "Farmacología para Enfermería"], ["Ciclo 4", "Enfermería Comunitaria", "Salud Materno Infantil"]]
  }],
  ["psicologia", {
    profile: "Prepara profesionales que evalúan procesos psicológicos y diseñan acciones de promoción del bienestar, prevención e intervención conforme a evidencia, ética y contexto sociocultural.",
    duration: "10 semestres (5 años) · referencial",
    degree: "Grado de Bachiller y Título Profesional · denominación por validar",
    fields: ["Psicología clínica y de la salud", "Psicología educativa", "Psicología organizacional", "Investigación y programas comunitarios"],
    curriculum: [["Ciclo 1", "Psicología General", "Bases Biológicas de la Conducta"], ["Ciclo 2", "Psicología del Desarrollo", "Estadística para Psicología"], ["Ciclo 3", "Evaluación Psicológica", "Psicología Social"], ["Ciclo 4", "Intervención Psicológica", "Psicología Educativa"]]
  }],
  ["derecho y ciencias politicas", {
    profile: "Forma profesionales que interpretan el ordenamiento jurídico y analizan instituciones políticas para asesorar, prevenir conflictos y contribuir a la justicia. Desarrolla argumentación, investigación y conducta ética.",
    duration: "10 semestres (5 años) · referencial",
    degree: "Grado de Bachiller y Título Profesional · denominación por validar",
    fields: ["Litigación y asesoría jurídica", "Gestión pública y políticas", "Empresas y cumplimiento normativo", "Investigación y docencia jurídica"],
    curriculum: [["Ciclo 1", "Introducción al Derecho", "Teoría del Estado"], ["Ciclo 2", "Derecho Constitucional", "Derecho Civil: Personas"], ["Ciclo 3", "Derecho Penal: Parte General", "Derecho Administrativo"], ["Ciclo 4", "Derecho Procesal Civil", "Derecho Internacional Público"]]
  }],
  ["educacion y humanidades", {
    profile: "Desarrolla profesionales que diseñan experiencias de aprendizaje inclusivas, evalúan procesos educativos y promueven pensamiento crítico y desarrollo integral. Integra fundamentos pedagógicos, humanísticos y recursos digitales.",
    duration: "10 semestres (5 años) · referencial",
    degree: "Grado de Bachiller y Título Profesional · denominación por validar",
    fields: ["Docencia y gestión educativa", "Diseño curricular y formación", "Proyectos culturales y comunitarios", "Investigación educativa"],
    curriculum: [["Ciclo 1", "Pedagogía General", "Desarrollo Humano y Aprendizaje"], ["Ciclo 2", "Diseño Curricular", "Comunicación Académica"], ["Ciclo 3", "Didáctica General", "Evaluación de los Aprendizajes"], ["Ciclo 4", "Educación Inclusiva", "Tecnología para el Aprendizaje"]]
  }],
  ["comunicacion y publicidad", {
    profile: "Forma profesionales que investigan audiencias y crean estrategias, contenidos y campañas para medios y organizaciones. Combina narrativa, producción audiovisual, comunicación digital y evaluación responsable de resultados.",
    duration: "10 semestres (5 años) · referencial",
    degree: "Grado de Bachiller y Título Profesional · denominación por validar",
    fields: ["Publicidad y creatividad", "Comunicación estratégica y corporativa", "Producción audiovisual y medios", "Marketing de contenidos y medios digitales"],
    curriculum: [["Ciclo 1", "Teoría de la Comunicación", "Lenguaje Audiovisual"], ["Ciclo 2", "Redacción para Medios", "Diseño y Creatividad Publicitaria"], ["Ciclo 3", "Estrategia de Comunicación", "Producción Audiovisual"], ["Ciclo 4", "Publicidad Digital", "Gestión de Marca"]]
  }]
]);

function createCareerCard(program, index) {
  const card = document.createElement("article");
  card.className = "career-card";
  card.dataset.programId = program.id || "";
  card.dataset.careerName = program.name || "";
  card.dataset.faculty = program.category || "";
  const localDetails = localCareerDetails.get(normalizeCareerName(program.name));
  const careerReference = CAREER_REFERENCE_DETAILS.get(normalizeCareerName(program.name));
  card.dataset.careerProfile = program.reference_profile || careerReference?.profile || program.description || localDetails?.profile || program.category || "";
  card.dataset.careerSummary = program.description || localDetails?.summary || program.category || "";
  card.dataset.searchContent = `${program.category || ""} ${program.name || ""} ${program.description || ""}`;

  const imageUrl = safeImageUrl(program.image_url)
    || safeImageUrl(localDetails?.imageUrl)
    || "";
  if (imageUrl) {
    const image = document.createElement("img");
    image.src = imageUrl;
    image.alt = "";
    image.loading = "lazy";
    card.append(image);
  }

  const trigger = document.createElement("button");
  trigger.className = "career-card-trigger";
  trigger.type = "button";
  trigger.dataset.careerDetail = "";
  trigger.setAttribute("aria-label", `Ver detalles de ${program.name}`);
  const overlay = document.createElement("span");
  overlay.className = "career-overlay";
  const number = document.createElement("span");
  number.className = "career-number";
  number.textContent = String(index + 1).padStart(2, "0");
  const title = document.createElement("strong");
  title.textContent = program.name;
  const description = document.createElement("span");
  description.className = "career-summary";
  description.textContent = program.description || localDetails?.summary || program.category || "Consulta a admisión para conocer más.";
  const more = document.createElement("span");
  more.className = "career-more";
  more.textContent = "Ver detalles ↗";
  overlay.append(number, title, description, more);
  trigger.append(overlay);
  card.append(trigger);
  return card;
}

// Filtra las tarjetas por carrera o facultad y conserva visibles solo los grupos coincidentes.
function configureCareerSearch() {
  const list = document.querySelector("[data-program-list]");
  const search = document.querySelector("[data-career-search]");
  const form = document.querySelector("[data-career-search-form]");
  const status = document.querySelector("[data-career-search-status]");
  if (!(list instanceof HTMLElement) || !(search instanceof HTMLInputElement)) return;

  const filterPrograms = () => {
    const query = search.value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
    let visibleCount = 0;

    list.querySelectorAll(".career-card").forEach((card) => {
      const content = (card.getAttribute("data-search-content") || card.textContent || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase("es");
      const matches = !query || content.includes(query);
      card.hidden = !matches;
      if (matches) visibleCount += 1;
    });

    list.querySelectorAll("[data-faculty-group]").forEach((group) => {
      group.hidden = !group.querySelector(".career-card:not([hidden])");
    });

    if (status instanceof HTMLElement) {
      const message = query
        ? visibleCount
          ? `${visibleCount} ${visibleCount === 1 ? "carrera encontrada" : "carreras encontradas"}.`
          : "No se encontraron carreras para esta búsqueda."
        : "";
      setMessage(status, message, "");
    }
  };

  if (search.dataset.searchInitialized !== "true") {
    search.dataset.searchInitialized = "true";
    search.addEventListener("input", filterPrograms);
    if (form instanceof HTMLFormElement) {
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        filterPrograms();
        document.querySelector("#carreras")?.scrollIntoView({ behavior: "smooth" });
      });
    }
  }
  filterPrograms();
}

function configureModals() {
  const careerModal = document.querySelector("[data-career-modal]");
  const processModal = document.querySelector("[data-process-modal]");
  const termsModal = document.querySelector("[data-terms-modal]");
  const careerList = document.querySelector("[data-program-list]");
  const processButton = document.querySelector("[data-open-process]");

  if (careerModal instanceof HTMLDialogElement && careerList instanceof HTMLElement) {
    careerList.addEventListener("click", async (event) => {
      const trigger = event.target instanceof Element ? event.target.closest("[data-career-detail]") : null;
      if (!trigger) return;
      const card = trigger.closest(".career-card");
      if (!card) return;
      const title = card.dataset.careerName || card.querySelector("strong, h3")?.textContent || "Carrera profesional";
      const reference = CAREER_REFERENCE_DETAILS.get(normalizeCareerName(title));
      const description = reference?.profile || card.dataset.careerProfile || card.querySelector(".career-summary, .career-overlay p")?.textContent || "Consulta a admisión para conocer el perfil de esta carrera.";
      const titleElement = careerModal.querySelector("[data-career-title]");
      const facultyElement = careerModal.querySelector("[data-career-faculty]");
      const profileElement = careerModal.querySelector("[data-career-profile]");
      const durationElement = careerModal.querySelector("[data-career-duration]");
      const curriculumElement = careerModal.querySelector("[data-career-curriculum]");
      const curriculumList = careerModal.querySelector("[data-career-curriculum-list]");
      const fieldsList = careerModal.querySelector("[data-career-fields]");
      const degreeElement = careerModal.querySelector("[data-career-degree]");
      const curriculumStatus = careerModal.querySelector("[data-career-curriculum-status]");
      careerModal.dataset.programId = card.dataset.programId || "";
      careerModal.dataset.programName = title;
      if (titleElement) titleElement.textContent = title;
      if (facultyElement) facultyElement.textContent = card.dataset.faculty
        || card.closest("[data-faculty-group]")?.querySelector(".faculty-title")?.textContent
        || "Facultad por validar";
      if (profileElement) profileElement.textContent = description;
      if (durationElement) durationElement.textContent = reference?.duration || "La duración oficial debe confirmarse con la unidad académica responsable.";
      if (degreeElement) degreeElement.textContent = reference?.degree || "El grado y título deben confirmarse con la unidad académica responsable.";
      if (fieldsList) {
        fieldsList.replaceChildren();
        (reference?.fields || []).forEach((field) => fieldsList.append(createIntranetItem("li", "", field)));
      }
      if (curriculumList) {
        curriculumList.replaceChildren();
        (reference?.curriculum || []).forEach(([cycle, ...courses]) => {
          const item = createIntranetItem("li", "", "");
          item.append(createIntranetItem("strong", "", cycle), createIntranetItem("span", "", courses.join(" · ")));
          curriculumList.append(item);
        });
      }
      if (curriculumElement) curriculumElement.textContent = reference
        ? "Esquema de muestra organizado por ciclos; no reemplaza la malla oficial aprobada."
        : "La malla de este programa debe validarse con la unidad académica.";
      setMessage(curriculumStatus, reference ? "Contenido referencial · sujeto a validación institucional." : "", "");
      careerModal.showModal();
    });
  }

  if (processModal instanceof HTMLDialogElement && processButton instanceof HTMLButtonElement) {
    processButton.addEventListener("click", () => processModal.showModal());
  }
  document.querySelectorAll("[data-open-terms]").forEach((button) => {
    button.addEventListener("click", () => {
      if (termsModal instanceof HTMLDialogElement) termsModal.showModal();
    });
  });

  document.querySelectorAll(".content-modal").forEach((modal) => {
    if (!(modal instanceof HTMLDialogElement)) return;
    modal.querySelectorAll("[data-modal-close]").forEach((button) => {
      button.addEventListener("click", () => modal.close());
    });
    modal.addEventListener("click", (event) => {
      if (event.target !== modal) return;
      const bounds = modal.getBoundingClientRect();
      const outside = event.clientX < bounds.left || event.clientX > bounds.right
        || event.clientY < bounds.top || event.clientY > bounds.bottom;
      if (outside) modal.close();
    });
    modal.querySelector("[data-modal-admission]")?.addEventListener("click", () => {
      if (modal === careerModal) {
        const select = document.querySelector("#admission-program");
        const programName = modal.dataset.programName;
        if (select instanceof HTMLSelectElement && programName) {
          const option = [...select.options].find((item) => normalizeCareerName(item.dataset.programName) === normalizeCareerName(programName));
          if (option) select.value = option.value;
        }
      }
      modal.close();
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    document.querySelectorAll(".content-modal[open]").forEach((modal) => {
      if (modal instanceof HTMLDialogElement) modal.close();
    });
  });
}

document.querySelector("[data-curriculum-fallback]")?.addEventListener("click", (event) => {
  const toggle = event.target instanceof Element ? event.target.closest(".curriculum-step-toggle") : null;
  if (!(toggle instanceof HTMLButtonElement)) return;
  const expanded = toggle.getAttribute("aria-expanded") === "true";
  toggle.setAttribute("aria-expanded", String(!expanded));
  const detail = toggle.querySelector(".curriculum-step-detail");
  if (detail instanceof HTMLElement) detail.hidden = expanded;
  const mark = toggle.querySelector(".step-mark");
  if (mark) mark.textContent = expanded ? "+" : "×";
});

configureCareerSearch();
configureModals();

function renderPrograms(programs) {
  const list = document.querySelector("[data-program-list]");
  const status = document.querySelector("[data-program-status]");
  const referenceNote = document.querySelector("[data-reference-note]");
  const select = document.querySelector("#admission-program");
  if (!(list instanceof HTMLElement)) return;

  if (select instanceof HTMLSelectElement) {
    const defaultOption = new Option("Selecciona una carrera", "");
    defaultOption.disabled = true;
    defaultOption.selected = true;
    const undecidedOption = new Option("Aún no lo sé", "undecided");
    select.replaceChildren();
    select.append(defaultOption, undecidedOption);
    const addedNames = new Set();
    programs.forEach((program) => {
      const option = document.createElement("option");
      option.value = program.id;
      option.textContent = program.name;
      option.dataset.programName = program.name;
      select.append(option);
      addedNames.add(normalizeCareerName(program.name));
    });
    document.querySelectorAll("#career-list .career-card").forEach((card) => {
      const programName = card.dataset.careerName || "";
      const normalizedName = normalizeCareerName(programName);
      if (!programName || addedNames.has(normalizedName)) return;
      const option = document.createElement("option");
      option.value = `reference:${normalizedName}`;
      option.textContent = programName;
      option.dataset.programName = programName;
      select.append(option);
      addedNames.add(normalizedName);
    });
  }

  if (!programs.length) {
    setMessage(status, "Aún no hay programas publicados. Se muestran áreas informativas de referencia.", "");
    return;
  }

  const referenceCardCount = list.querySelectorAll(".career-card").length;
  if (programs.length < referenceCardCount) {
    setMessage(status, "El catálogo publicado está incompleto; se conserva la relación de carreras de referencia.", "");
    configureCurriculum(programs);
    return;
  }

  list.replaceChildren();
  // La categoría publicada en Supabase es la única fuente para nombrar estos grupos oficiales.
  const groups = new Map();
  programs.forEach((program) => {
    const category = program.category?.trim() || "Programas publicados";
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(program);
  });
  let programIndex = 0;
  groups.forEach((groupPrograms, category) => {
    const group = document.createElement("section");
    group.className = "faculty-group";
    group.dataset.facultyGroup = "";
    const heading = document.createElement("h3");
    heading.className = "faculty-title";
    heading.textContent = category;
    const grid = document.createElement("div");
    grid.className = "career-grid";
    groupPrograms.forEach((program) => {
      grid.append(createCareerCard(program, programIndex));
      programIndex += 1;
    });
    group.append(heading, grid);
    list.append(group);
  });
  configureCareerSearch();
  if (referenceNote instanceof HTMLElement) referenceNote.hidden = false;
  setMessage(status, "", "");

  configureCurriculum(programs);
}

function configureCurriculum(programs) {
  const controls = document.querySelector("[data-curriculum-controls]");
  const select = document.querySelector("[data-curriculum-program]");
  if (!(controls instanceof HTMLElement) || !(select instanceof HTMLSelectElement) || !programs.length) return;

  select.replaceChildren();
  programs.forEach((program) => {
    const option = document.createElement("option");
    option.value = program.id;
    option.textContent = program.name;
    option.dataset.programName = program.name;
    select.append(option);
  });
  controls.hidden = false;
  select.addEventListener("change", () => loadCurriculum(select.value));
  loadCurriculum(select.value);
}

async function loadCurriculum(programId) {
  const status = document.querySelector("[data-curriculum-status]");
  const list = document.querySelector("[data-curriculum-list]");
  const fallback = document.querySelector("[data-curriculum-fallback]");
  if (!(list instanceof HTMLElement)) return;
  setMessage(status, "Cargando malla curricular…", "");

  try {
    const client = await getSupabaseClient();
    const { data, error } = await client
      .from("curriculum_courses")
      .select("id, course_code, name, cycle, credits, display_order")
      .eq("academic_program_id", programId)
      .eq("is_published", true)
      .order("cycle", { ascending: true })
      .order("display_order", { ascending: true })
      .limit(80);
    if (error) throw error;

    if (!data?.length) {
      list.replaceChildren();
      if (fallback instanceof HTMLElement) fallback.hidden = false;
      setMessage(status, "La malla oficial de este programa aún no está publicada; se muestra un esquema referencial.", "");
      return;
    }

    list.replaceChildren();
    data.forEach((course) => {
      const step = document.createElement("article");
      step.className = "curriculum-step";
      const cycle = document.createElement("span");
      cycle.className = "step-number";
      cycle.textContent = `Ciclo ${course.cycle}`;
      const details = document.createElement("div");
      const name = document.createElement("h3");
      name.textContent = course.name;
      const description = document.createElement("p");
      description.textContent = `${course.course_code}${course.credits ? ` · ${course.credits} créditos` : ""}`;
      details.append(name, description);
      step.append(cycle, details);
      list.append(step);
    });
    if (fallback instanceof HTMLElement) fallback.hidden = false;
    setMessage(status, "", "");
  } catch (error) {
    if (fallback instanceof HTMLElement) fallback.hidden = false;
    setMessage(status, `No se pudo cargar la malla curricular: ${getErrorMessage(error)}`, "error");
  }
}

const admissionForm = document.querySelector("#admission-form");
if (admissionForm instanceof HTMLFormElement) {
  const admissionStatus = document.querySelector("[data-admission-status]");
  const submitButton = admissionForm.querySelector('button[type="submit"]');

  getSupabaseClient()
  .then((client) => client
    .from("academic_programs")
      .select("id, name, category, description, image_url, display_order")
      .eq("is_published", true)
      .order("display_order", { ascending: true })
      .limit(50))
    .then(({ data, error }) => {
      if (error) throw error;
      const publicPrograms = (data || []).filter((program) =>
        !/\bdemo\b|demostraci[oó]n|sint[eé]tico/i.test(`${program.name || ""} ${program.description || ""}`)
      );
      renderPrograms(publicPrograms);
    })
    .catch((error) => {
      setMessage(document.querySelector("[data-program-status]"), `No se pudieron cargar los programas: ${getErrorMessage(error)}`, "error");
    });

  admissionForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!(submitButton instanceof HTMLButtonElement)) return;

    const formData = new FormData(admissionForm);
    const values = {
      full_name: String(formData.get("full_name") || "").trim(),
      email: String(formData.get("email") || "").trim(),
      phone: String(formData.get("phone") || "").trim(),
      program_interest: String(formData.get("program_interest") || ""),
      message: String(formData.get("message") || "").trim(),
      consent: formData.get("consent") === "on"
    };
    const errors = {
      full_name: values.full_name.length < 2 ? "Ingresa tus nombres y apellidos (mínimo 2 caracteres)." : "",
      email: !values.email ? "Ingresa tu correo electrónico." : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email) ? "Ingresa un correo electrónico válido." : "",
      phone: !values.phone ? "Ingresa tu teléfono o celular." : !/^\+?[0-9\s()-]{7,30}$/.test(values.phone) || (values.phone.match(/\d/g) || []).length < 7 ? "Ingresa un teléfono válido (mínimo 7 dígitos)." : "",
      program_interest: !values.program_interest ? "Selecciona una carrera o marca «Aún no lo sé»." : "",
      message: !values.message ? "Escribe tu consulta antes de enviarla." : values.message.length < 2 ? "La consulta debe tener al menos 2 caracteres." : "",
      consent: values.consent ? "" : "Debes aceptar los Términos y Condiciones y la Política de Privacidad."
    };
    Object.entries(errors).forEach(([name, message]) => {
      const input = admissionForm.elements.namedItem(name);
      const errorElement = admissionForm.querySelector(`[data-field-error="${name}"]`);
      setMessage(errorElement, message, "");
      if (input instanceof HTMLElement) {
        if (message) input.setAttribute("aria-invalid", "true");
        else input.removeAttribute("aria-invalid");
      }
    });
    const firstInvalid = Object.keys(errors).find((name) => errors[name]);
    if (firstInvalid) {
      admissionForm.elements.namedItem(firstInvalid)?.focus();
      setMessage(admissionStatus, "Revisa los campos marcados antes de enviar el formulario.", "error");
      return;
    }

    submitButton.disabled = true;
    setMessage(admissionStatus, "Enviando tu consulta…", "");
    try {
      const client = await getSupabaseClient();
      const selectedProgram = admissionForm.querySelector("#admission-program option:checked");
      const isReferenceProgram = values.program_interest.startsWith("reference:");
      const { error } = await client.from("admission_contacts").insert([{
        full_name: values.full_name,
        email: values.email,
        phone: values.phone,
        program_interest: values.program_interest === "undecided" || isReferenceProgram ? null : values.program_interest,
        program_interest_name: values.program_interest === "undecided" ? "" : selectedProgram?.dataset.programName || "",
        message: values.message,
        consent: values.consent
      }]);
      if (error) throw error;
      const localRecord = { ...values, program_interest: values.program_interest === "undecided" ? null : values.program_interest, saved_at: new Date().toISOString() };
      let localBackupError = "";
      try {
        const history = JSON.parse(localStorage.getItem("unip-admission-history") || "[]");
        if (!Array.isArray(history)) throw new Error("El historial local de consultas no tiene un formato válido.");
        localStorage.setItem("unip-admission-history", JSON.stringify([...history, localRecord].slice(-50)));
      } catch (error) {
        localBackupError = getErrorMessage(error);
      }
      admissionForm.reset();
      admissionForm.querySelectorAll("[data-field-error]").forEach((element) => setMessage(element, "", ""));
      admissionForm.querySelectorAll("[aria-invalid]").forEach((element) => element.removeAttribute("aria-invalid"));
      setMessage(admissionStatus, localBackupError
        ? `Tu consulta quedó guardada en Supabase, pero no se pudo guardar el respaldo local: ${localBackupError}`
        : "Recibimos tu consulta en el sistema de admisión. El equipo podrá contactarte por correo.",
      localBackupError ? "error" : "success");
    } catch (error) {
      setMessage(admissionStatus, `No se pudo enviar la consulta: ${getErrorMessage(error)}`, "error");
    } finally {
      submitButton.disabled = false;
    }
  });
}

/**
 * Valida y normaliza los datos de acceso antes de enviarlos al proveedor de autenticación.
 * @param {HTMLFormElement} form Formulario de inicio de sesión.
 * @returns {{email: string, password: string}} Credenciales limpias para la solicitud.
 * @throws {Error} Si el correo o la contraseña no cumplen los límites admitidos.
 */
function validateLoginCredentials(form) {
  const formData = new FormData(form);
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  const validEmail = email.length <= 254
    && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);

  if (!validEmail) throw new Error("Ingresa un correo electrónico válido.");
  if (!password || password.length > 128 || /[\u0000-\u001f\u007f]/.test(password)) {
    throw new Error("La contraseña debe tener entre 1 y 128 caracteres válidos.");
  }
  return { email, password };
}

/**
 * Carga la configuración pública de la galería y alterna sus fondos con fundido.
 * Si no hay ajustes válidos, conserva la imagen de respaldo definida en CSS.
 * @returns {Promise<void>} Se resuelve cuando se instala la configuración de rotación.
 */
async function initializeLoginGallery() {
  const layers = [...document.querySelectorAll("[data-login-gallery-layer]")];
  if (layers.length !== 2) return;

  try {
    const client = await getSupabaseClient();
    const { data, error } = await client.from("site_settings")
      .select("value")
      .eq("key", "login_gallery")
      .maybeSingle();
    if (error) throw error;

    const value = data?.value;
    const images = Array.isArray(value?.images)
      ? value.images.map(validateLoginGalleryImage).filter(Boolean).slice(0, 12)
      : [];
    if (!images.length) return;

    const intervalSeconds = Number.isInteger(value.intervalSeconds)
      ? Math.min(120, Math.max(3, value.intervalSeconds))
      : 8;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let activeLayer = 0;
    let imageIndex = 0;

    /**
     * Precarga la siguiente imagen y cambia las capas para fundir el fondo.
     * @param {number} index Índice de imagen dentro de la configuración validada.
     * @returns {Promise<void>} Se resuelve al aplicar el nuevo fondo.
     */
    const displayImage = async (index) => {
      const url = images[index];
      const preload = new Image();
      preload.src = url;
      try {
        await preload.decode();
      } catch (error) {
        console.warn("No se pudo precargar una imagen de la galería de acceso.", error);
        return;
      }

      const nextLayer = activeLayer === 0 ? 1 : 0;
      layers[nextLayer].style.backgroundImage = `linear-gradient(160deg, rgb(9 34 52 / 54%), rgb(9 34 52 / 90%)), url("${url}")`;
      layers[nextLayer].classList.add("is-active");
      layers[activeLayer].classList.remove("is-active");
      activeLayer = nextLayer;
    };

    await displayImage(0);
    if (images.length > 1 && !reducedMotion) {
      window.setInterval(() => {
        imageIndex = (imageIndex + 1) % images.length;
        void displayImage(imageIndex);
      }, intervalSeconds * 1000);
    }
  } catch (error) {
    console.error("No se pudo cargar la galería de acceso desde Supabase.", error);
  }
}

if (document.querySelector("[data-login-gallery-layer]")) {
  void initializeLoginGallery();
}

const loginForm = document.querySelector("#login-form");
if (loginForm instanceof HTMLFormElement) {
  const status = document.querySelector("#login-status");
  const submitButton = loginForm.querySelector('button[type="submit"]');
  const submitLabel = loginForm.querySelector("[data-submit-label]");
  const roleButtons = [...document.querySelectorAll("[data-role]")];
  const passwordInput = loginForm.querySelector("#password");
  const passwordToggle = document.querySelector(".password-toggle");
  let selectedRole = "alumno";
  const reason = new URLSearchParams(window.location.search).get("reason");
  if (reason === "role") {
    setMessage(status, "Tu perfil no coincide con esta vista. Inicia sesión con el rol correcto o consulta al administrador.", "error");
  } else if (reason === "auth") {
    setMessage(status, "Inicia sesión para acceder a la intranet.", "error");
  }

  roleButtons.forEach((button) => {
    button.addEventListener("click", () => {
      selectedRole = button.dataset.role === "docente" ? "docente" : "alumno";
      roleButtons.forEach((option) => {
        const selected = option === button;
        option.classList.toggle("is-selected", selected);
        option.setAttribute("aria-pressed", String(selected));
      });
      if (submitLabel) submitLabel.textContent = `Ingresar como ${selectedRole}`;
      setMessage(status, "", "");
    });
  });

  if (passwordInput instanceof HTMLInputElement && passwordToggle instanceof HTMLButtonElement) {
    passwordToggle.addEventListener("click", () => {
      const showPassword = passwordInput.type === "password";
      passwordInput.type = showPassword ? "text" : "password";
      passwordToggle.textContent = showPassword ? "Ocultar" : "Mostrar";
      passwordToggle.setAttribute("aria-label", showPassword ? "Ocultar contraseña" : "Mostrar contraseña");
      passwordToggle.setAttribute("aria-pressed", String(showPassword));
    });
  }

  /**
   * Autentica la cuenta, comprueba el rol y redirige al espacio autorizado.
   * El rol maestro omite la pestaña elegida; los demás roles deben coincidir.
   * @param {SubmitEvent} event Evento de envío del formulario de acceso.
   * @returns {Promise<void>} Se resuelve tras mostrar un error o iniciar la navegación.
   */
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!(status instanceof HTMLElement) || !(submitButton instanceof HTMLButtonElement)) return;

    let credentials;
    let activeClient;
    let authenticatedUser = false;
    if (!loginForm.reportValidity()) return;
    submitButton.disabled = true;
    setMessage(status, "Conectando con el servicio de autenticación…", "");

    try {
      credentials = validateLoginCredentials(loginForm);
      const client = await getSupabaseClient();
      activeClient = client;
      const { data: authData, error: signInError } = await client.auth.signInWithPassword(credentials);
      if (signInError) throw signInError;
      if (!authData?.user?.id) throw new Error("La autenticación no devolvió un usuario válido.");
      authenticatedUser = true;

      const { data: profile, error: profileError } = await client
        .from("profiles")
        .select("id, role, full_name, institutional_code, is_active")
        .eq("id", authData.user.id)
        .maybeSingle();
      if (profileError) throw profileError;

      if (profile && !profile.is_active) {
        const { error: signOutError } = await client.auth.signOut();
        authenticatedUser = false;
        if (signOutError) {
          throw new Error(`Tu cuenta está inactiva. No se pudo cerrar la sesión: ${getErrorMessage(signOutError)}`);
        }
        throw new Error("Tu cuenta está inactiva. Contacta a la institución.");
      }

      const supportedRoles = [
        "alumno", "docente", "familia", "direccion",
        "tesorero", "auxiliar", "secretaria", "administrador_maestro"
      ];
      if (!profile || !supportedRoles.includes(profile.role)) {
        const { error: signOutError } = await client.auth.signOut();
        authenticatedUser = false;
        if (signOutError) {
          throw new Error(`Tu cuenta todavía no tiene un perfil institucional asignado. No se pudo cerrar la sesión: ${getErrorMessage(signOutError)}`);
        }
        throw new Error("Tu cuenta todavía no tiene un perfil institucional asignado. Contacta al administrador.");
      }

      const codePrefixes = {
        alumno: "EST-",
        docente: "DOC-",
        familia: "FAM-",
        direccion: "DIR-",
        tesorero: "TES-",
        auxiliar: "AUX-",
        secretaria: "SEC-",
        administrador_maestro: "ADM-"
      };
      const expectedCodePrefix = codePrefixes[profile.role];
      if (typeof profile.institutional_code !== "string" || !profile.institutional_code.startsWith(expectedCodePrefix)) {
        const { error: signOutError } = await client.auth.signOut();
        authenticatedUser = false;
        if (signOutError) {
          throw new Error(`El código institucional del perfil no coincide con su rol. No se pudo cerrar la sesión: ${getErrorMessage(signOutError)}`);
        }
        throw new Error("El código institucional de tu perfil no coincide con el rol asignado. Contacta al administrador.");
      }

      if (["alumno", "docente"].includes(profile.role) && profile.role !== selectedRole) {
        const { error: signOutError } = await client.auth.signOut();
        authenticatedUser = false;
        if (signOutError) {
          throw new Error(`Esta cuenta está registrada como ${profile.role}. No se pudo cerrar la sesión: ${getErrorMessage(signOutError)}`);
        }
        throw new Error(`Esta cuenta está registrada como ${profile.role}. Selecciona ese perfil e inténtalo otra vez.`);
      }

      authenticatedUser = false;
      const destination = profile.role === "administrador_maestro"
        ? "admin.html"
        : "intranet.html";
      window.location.assign(destination);
    } catch (error) {
      let message = getErrorMessage(error);
      if (authenticatedUser && activeClient) {
        const { error: signOutError } = await activeClient.auth.signOut();
        if (signOutError) message += ` No se pudo cerrar la sesión: ${getErrorMessage(signOutError)}`;
      }
      setMessage(status, message, "error");
    } finally {
      submitButton.disabled = false;
    }
  });

}

const resetModal = document.querySelector("[data-reset-modal]");
const resetForm = document.querySelector("[data-reset-form]");
const openResetButton = document.querySelector("[data-open-reset]");
const resetStatus = document.querySelector("[data-reset-status]");
if (resetModal instanceof HTMLDialogElement && resetForm instanceof HTMLFormElement && openResetButton instanceof HTMLButtonElement) {
  openResetButton.addEventListener("click", () => {
    setMessage(resetStatus, "", "");
    resetModal.showModal();
  });
  resetForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const emailInput = resetForm.elements.namedItem("email");
    const email = emailInput instanceof HTMLInputElement ? emailInput.value.trim() : "";
    if (!email || !/^[^\s@]+@unip\.edu\.pe$/i.test(email)) {
      setMessage(resetStatus, "Ingresa un correo institucional válido con dominio @unip.edu.pe.", "error");
      return;
    }

    const submitButton = resetForm.querySelector('button[type="submit"]');
    if (submitButton instanceof HTMLButtonElement) submitButton.disabled = true;
    try {
      const client = await getSupabaseClient();
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: new URL("login.html", window.location.href).href
      });
      if (error) throw error;
      setMessage(resetStatus, "Si existe una cuenta asociada, recibirás un enlace para restablecer tu contraseña.", "success");
    } catch (error) {
      setMessage(resetStatus, `No se pudo solicitar el restablecimiento: ${getErrorMessage(error)}`, "error");
    } finally {
      if (submitButton instanceof HTMLButtonElement) submitButton.disabled = false;
    }
  });
  resetModal.querySelectorAll("[data-modal-close]").forEach((button) => {
    button.addEventListener("click", () => resetModal.close());
  });
}

const intranetPage = document.querySelector("[data-intranet-role]");
if (intranetPage instanceof HTMLElement) {
  void initializeIntranetPage(intranetPage);
}

const masterAdminPage = document.querySelector("[data-master-admin]");
if (masterAdminPage instanceof HTMLElement) {
  void initializeMasterAdminPage(masterAdminPage);
}

function validateAdminWeek(formData) {
  const week = Number(formData.get("week_number"));
  if (!Number.isInteger(week) || week < 1 || week > 15) {
    throw new Error("Selecciona una semana entre 1 y 15.");
  }
  return week;
}

function validateCourseWeek(formData, courseWeeks, courseId) {
  const courseWeekId = String(formData.get("course_week_id") || "");
  const courseWeek = courseWeeks.find((week) => week.id === courseWeekId && week.course_id === courseId);
  if (!courseWeek) throw new Error("Selecciona una semana válida de este curso.");
  return courseWeek;
}

/**
 * Verifica la sesión, exige el rol maestro en el perfil y prepara el panel autorizado.
 * @param {HTMLElement} page Raíz del panel administrativo.
 * @returns {Promise<void>} Se resuelve al cargar los datos iniciales del panel.
 */
async function initializeMasterAdminPage(page) {
  const status = document.querySelector("[data-admin-status]");
  const main = page.querySelector("#admin-main");
  const signOutButton = page.querySelector("[data-sign-out]");
  let client;

  try {
    client = await getSupabaseClient();
    const { data: authData, error: authError } = await client.auth.getUser();
    if (authError) {
      if (isUnauthenticatedError(authError)) {
        goToLogin("auth");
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
      .select("id, role, full_name")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (profile?.role !== "administrador_maestro") {
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) console.error("No se pudo cerrar la sesión antes de rechazar el panel maestro.", signOutError);
      window.location.replace("login.html?reason=role");
      return;
    }

    const nameElement = page.querySelector("[data-user-name]");
    if (nameElement) nameElement.textContent = profile.full_name || "Administrador";
    if (main instanceof HTMLElement) main.hidden = false;
    if (signOutButton instanceof HTMLButtonElement) {
      signOutButton.addEventListener("click", async () => {
        signOutButton.disabled = true;
        try {
          const { error } = await client.auth.signOut();
          if (error) throw error;
          window.location.replace("login.html");
        } catch (error) {
          setMessage(status, `No se pudo cerrar la sesión: ${getErrorMessage(error)}`, "error");
          signOutButton.disabled = false;
        }
      });
    }

    const state = { courses: [], selectedCourseId: "" };
    await refreshMasterAdminData(client, state);
    configureMasterAdminForms(client, user, state);
  } catch (error) {
    setMessage(status, `No se pudo verificar la sesión o cargar el panel maestro: ${getErrorMessage(error)}`, "error");
  }
}

/**
 * Actualiza cursos y docentes desde Supabase, manteniendo el curso seleccionado si existe.
 * @param {object} client Cliente autenticado de Supabase.
 * @param {{courses: Array, selectedCourseId: string}} state Estado local del panel.
 * @returns {Promise<void>} Se resuelve después de actualizar las listas del panel.
 */
async function refreshMasterAdminData(client, state) {
  const status = document.querySelector("[data-admin-status]");
  const courseList = document.querySelector("[data-admin-course-list]");
  const teacherSelect = document.querySelector("#admin-course-teacher");
  const courseSelect = document.querySelector("[data-admin-content-course]");
  const [coursesResult, teachersResult] = await Promise.all([
    client.from("courses")
      .select("id, code, title, description, term, teacher_id")
      .order("title", { ascending: true })
      .limit(200),
    client.from("profiles")
      .select("id, full_name, institutional_code")
      .eq("role", "docente")
      .order("full_name", { ascending: true })
      .limit(500)
  ]);
  if (coursesResult.error) throw coursesResult.error;
  if (teachersResult.error) throw teachersResult.error;

  state.courses = coursesResult.data || [];
  if (!state.courses.some((course) => course.id === state.selectedCourseId)) {
    state.selectedCourseId = state.courses[0]?.id || "";
  }
  if (courseList instanceof HTMLElement) {
    courseList.replaceChildren();
    if (!state.courses.length) {
      courseList.append(createIntranetItem("p", "course-empty", "Aún no hay cursos registrados."));
    }
    state.courses.forEach((course) => {
      const item = document.createElement("article");
      item.className = "admin-list-item";
      const details = createIntranetItem("span", "", "");
      details.append(
        createIntranetItem("strong", "", `${course.code} · ${course.title}`),
        createIntranetItem("small", "", course.term || "Sin periodo asignado")
      );
      const removeButton = createIntranetItem("button", "", "Eliminar");
      removeButton.type = "button";
      removeButton.addEventListener("click", async () => {
        if (!window.confirm(`Eliminar ${course.title} y sus matrículas, tareas y recursos asociados?`)) return;
        removeButton.disabled = true;
        try {
          const { error } = await client.from("courses").delete().eq("id", course.id);
          if (error) throw error;
          await refreshMasterAdminData(client, state);
        } catch (error) {
          setMessage(status, `No se pudo eliminar el curso: ${getErrorMessage(error)}`, "error");
          removeButton.disabled = false;
        }
      });
      item.append(details, removeButton);
      courseList.append(item);
    });
  }

  if (teacherSelect instanceof HTMLSelectElement) {
    const currentTeacher = teacherSelect.value;
    teacherSelect.replaceChildren(new Option("Sin asignar", ""));
    (teachersResult.data || []).forEach((teacher) => {
      teacherSelect.append(new Option(`${teacher.full_name} · ${teacher.institutional_code}`, teacher.id));
    });
    teacherSelect.value = currentTeacher;
  }
  if (courseSelect instanceof HTMLSelectElement) {
    courseSelect.replaceChildren(new Option("Selecciona un curso", ""));
    state.courses.forEach((course) => courseSelect.append(new Option(`${course.code} · ${course.title}`, course.id)));
    courseSelect.value = state.selectedCourseId;
  }
  setMessage(status, "", "");
}

/**
 * Carga tareas y recursos del curso activo, incluyendo recursos con enlaces Zoom.
 * @param {object} client Cliente autenticado de Supabase.
 * @param {string} courseId Identificador del curso seleccionado.
 * @returns {Promise<void>} Se resuelve al representar el contenido consultado.
 */
async function refreshMasterAdminContent(client, courseId) {
  const list = document.querySelector("[data-admin-content-list]");
  const status = document.querySelector("[data-admin-status]");
  if (!(list instanceof HTMLElement)) return;
  list.replaceChildren();
  if (!courseId) {
    list.append(createIntranetItem("p", "course-empty", "Selecciona un curso para ver su contenido."));
    return;
  }

  const [assignmentsResult, resourcesResult] = await Promise.all([
    client.from("assignments")
      .select("id, title, course_week_id, week_number, due_at")
      .eq("course_id", courseId)
      .order("week_number", { ascending: true })
      .limit(200),
    client.from("resources")
      .select("id, title, description, url, file_key, course_week_id, week_number")
      .eq("course_id", courseId)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  if (assignmentsResult.error) throw assignmentsResult.error;
  if (resourcesResult.error) throw resourcesResult.error;

  const entries = [
    ...(assignmentsResult.data || []).map((item) => ({ ...item, kind: "assignment", detail: `Tarea · Semana ${item.week_number}` })),
    ...(resourcesResult.data || []).map((item) => ({
      ...item,
      kind: "resource",
      detail: `${item.file_key ? "Material" : "Enlace de clase"} · Semana ${item.week_number}`
    }))
  ];
  if (!entries.length) {
    list.append(createIntranetItem("p", "course-empty", "Este curso aún no tiene tareas ni recursos."));
  }

  entries.forEach((entry) => {
    const item = document.createElement("article");
    item.className = "admin-list-item";
    const details = createIntranetItem("span", "", "");
    details.append(
      createIntranetItem("strong", "", entry.title),
      createIntranetItem("small", "", entry.detail)
    );
    if (entry.url && !entry.file_key) {
      const link = createIntranetItem("a", "", "Abrir enlace");
      link.href = entry.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      details.append(link);
    }
    if (entry.file_key) {
      const downloadButton = createIntranetItem("button", "", "Descargar material");
      downloadButton.type = "button";
      downloadButton.addEventListener("click", () => {
        void downloadMasterAdminFile(client, entry.file_key, entry.title, status, downloadButton);
      });
      details.append(downloadButton);
    }
    const removeButton = createIntranetItem("button", "", "Eliminar");
    removeButton.type = "button";
    removeButton.addEventListener("click", async () => {
      if (!window.confirm(`Eliminar "${entry.title}"? Esta acción no se puede deshacer.`)) return;
      removeButton.disabled = true;
      try {
        const table = entry.kind === "assignment" ? "assignments" : "resources";
        const { error } = await client.from(table).delete().eq("id", entry.id);
        if (error) throw error;
        let storageMessage = "";
        if (entry.kind === "resource" && entry.file_key) {
          const { error: storageError } = await client.storage.from("course-files").remove([entry.file_key]);
          if (storageError) storageMessage = ` El registro se eliminó, pero el archivo quedó en almacenamiento: ${getErrorMessage(storageError)}`;
        }
        await refreshMasterAdminContent(client, courseId);
        if (storageMessage) setMessage(status, storageMessage.trim(), "error");
      } catch (error) {
        setMessage(status, `No se pudo eliminar el contenido: ${getErrorMessage(error)}`, "error");
        removeButton.disabled = false;
      }
    });
    item.append(details, removeButton);
    list.append(item);
  });
}

/**
 * Descarga un material privado mediante la sesión administrativa y libera su URL temporal.
 * @param {object} client Cliente autenticado de Supabase.
 * @param {string} key Clave del objeto privado en el bucket de cursos.
 * @param {string} fileName Nombre usado al guardar la descarga en el navegador.
 * @param {Element|null} status Nodo de estado accesible para errores de descarga.
 * @param {HTMLButtonElement} button Control que se deshabilita durante la descarga.
 * @returns {Promise<void>} Se resuelve al iniciar la descarga o comunicar el error.
 */
async function downloadMasterAdminFile(client, key, fileName, status, button) {
  button.disabled = true;
  try {
    const { data, error } = await client.storage.from("course-files").download(key);
    if (error) throw error;
    const objectUrl = URL.createObjectURL(data);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = fileName || "material-unip";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  } catch (error) {
    setMessage(status, `No se pudo descargar el material: ${getErrorMessage(error)}`, "error");
  } finally {
    button.disabled = false;
  }
}

/**
 * Conecta los formularios del panel a las operaciones administrativas con validación de datos.
 * @param {object} client Cliente autenticado y autorizado por RLS en Supabase.
 * @param {{id: string}} user Usuario autenticado, utilizado para rutas privadas de archivos.
 * @param {{courses: Array, selectedCourseId: string}} state Datos actuales del panel.
 * @returns {void} Registra los manejadores de formularios y cambios de curso.
 */
function configureMasterAdminForms(client, user, state) {
  const courseForm = document.querySelector("[data-admin-course-form]");
  const contentCourse = document.querySelector("[data-admin-content-course]");
  const assignmentForm = document.querySelector("[data-admin-assignment-form]");
  const resourceForm = document.querySelector("[data-admin-resource-form]");
  const zoomForm = document.querySelector("[data-admin-zoom-form]");
  const status = document.querySelector("[data-admin-status]");

  if (contentCourse instanceof HTMLSelectElement) {
    contentCourse.addEventListener("change", async () => {
      state.selectedCourseId = contentCourse.value;
      try {
        await refreshMasterAdminContent(client, state.selectedCourseId);
      } catch (error) {
        setMessage(status, `No se pudo cargar el contenido del curso: ${getErrorMessage(error)}`, "error");
      }
    });
    void refreshMasterAdminContent(client, state.selectedCourseId)
      .catch((error) => setMessage(status, `No se pudo cargar el contenido del curso: ${getErrorMessage(error)}`, "error"));
  }

  if (courseForm instanceof HTMLFormElement) {
    courseForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const message = courseForm.querySelector("[data-admin-course-status]");
      if (!courseForm.reportValidity()) return;
      const values = new FormData(courseForm);
      const code = String(values.get("code") || "").trim();
      const title = String(values.get("title") || "").trim();
      const submit = courseForm.querySelector('button[type="submit"]');
      if (!/^[A-Za-z0-9._-]{2,32}$/.test(code) || title.length < 2 || title.length > 160) {
        setMessage(message, "Revisa el código y el nombre del curso.", "error");
        return;
      }
      if (submit instanceof HTMLButtonElement) submit.disabled = true;
      try {
        const { error } = await client.from("courses").insert([{
          code,
          title,
          term: String(values.get("term") || "").trim() || null,
          description: String(values.get("description") || "").trim(),
          teacher_id: String(values.get("teacher_id") || "") || null
        }]);
        if (error) throw error;
        courseForm.reset();
        await refreshMasterAdminData(client, state);
        setMessage(message, "Curso creado correctamente.", "success");
      } catch (error) {
        setMessage(message, `No se pudo crear el curso: ${getErrorMessage(error)}`, "error");
      } finally {
        if (submit instanceof HTMLButtonElement) submit.disabled = false;
      }
    });
  }

  if (assignmentForm instanceof HTMLFormElement) {
    assignmentForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const message = assignmentForm.querySelector("[data-admin-assignment-status]");
      const values = new FormData(assignmentForm);
      const title = String(values.get("title") || "").trim();
      if (!assignmentForm.reportValidity()) return;
      if (!state.selectedCourseId || title.length < 2 || title.length > 180) {
        setMessage(message, "Selecciona un curso e ingresa un título válido.", "error");
        return;
      }
      let weekNumber;
      try {
        weekNumber = validateAdminWeek(values);
      } catch (error) {
        setMessage(message, getErrorMessage(error), "error");
        return;
      }
      const dueValue = String(values.get("due_at") || "");
      const dueAt = dueValue ? new Date(dueValue) : null;
      if (dueAt && Number.isNaN(dueAt.getTime())) {
        setMessage(message, "La fecha límite no es válida.", "error");
        return;
      }
      const submit = assignmentForm.querySelector('button[type="submit"]');
      if (submit instanceof HTMLButtonElement) submit.disabled = true;
      try {
        const { error } = await client.from("assignments").insert([{
          course_id: state.selectedCourseId,
          title,
          description: String(values.get("description") || "").trim(),
          due_at: dueAt ? dueAt.toISOString() : null,
          week_number: weekNumber
        }]);
        if (error) throw error;
        assignmentForm.reset();
        assignmentForm.elements.namedItem("week_number").value = "1";
        await refreshMasterAdminContent(client, state.selectedCourseId);
        setMessage(message, "Tarea publicada correctamente.", "success");
      } catch (error) {
        setMessage(message, `No se pudo publicar la tarea: ${getErrorMessage(error)}`, "error");
      } finally {
        if (submit instanceof HTMLButtonElement) submit.disabled = false;
      }
    });
  }

  if (resourceForm instanceof HTMLFormElement) {
    resourceForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const message = resourceForm.querySelector("[data-admin-resource-status]");
      const values = new FormData(resourceForm);
      const title = String(values.get("title") || "").trim();
      const file = values.get("file");
      if (!resourceForm.reportValidity()) return;
      if (!state.selectedCourseId || title.length < 2 || title.length > 180) {
        setMessage(message, "Selecciona un curso e ingresa un título válido.", "error");
        return;
      }
      if (!(file instanceof File) || !file.size || file.size > 20 * 1024 * 1024 || file.name.length > 255) {
        setMessage(message, "Selecciona un archivo válido de hasta 20 MB.", "error");
        return;
      }
      let weekNumber;
      try {
        weekNumber = validateAdminWeek(values);
      } catch (error) {
        setMessage(message, getErrorMessage(error), "error");
        return;
      }
      const submit = resourceForm.querySelector('button[type="submit"]');
      if (submit instanceof HTMLButtonElement) submit.disabled = true;
      let uploadedKey = "";
      try {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
        uploadedKey = `${state.selectedCourseId}/${user.id}/materials/${Date.now()}-${safeName}`;
        const { data: upload, error: uploadError } = await client.storage.from("course-files").upload(uploadedKey, file);
        if (uploadError) throw uploadError;
        if (!upload?.path) throw new Error("Supabase no devolvió la ruta del archivo cargado.");
        uploadedKey = upload.path;
        const { data: publicFile } = client.storage.from("course-files").getPublicUrl(uploadedKey);
        const { error } = await client.from("resources").insert([{
          course_id: state.selectedCourseId,
          title,
          description: String(values.get("description") || "").trim(),
          url: publicFile.publicUrl,
          file_key: uploadedKey,
          week_number: weekNumber
        }]);
        if (error) {
          const { error: cleanupError } = await client.storage.from("course-files").remove([uploadedKey]);
          if (cleanupError) throw new Error(`${getErrorMessage(error)}. No se pudo retirar el archivo cargado: ${getErrorMessage(cleanupError)}`);
          throw error;
        }
        resourceForm.reset();
        resourceForm.elements.namedItem("week_number").value = "1";
        await refreshMasterAdminContent(client, state.selectedCourseId);
        setMessage(message, "Material cargado y publicado correctamente.", "success");
      } catch (error) {
        setMessage(message, `No se pudo publicar el material: ${getErrorMessage(error)}`, "error");
      } finally {
        if (submit instanceof HTMLButtonElement) submit.disabled = false;
      }
    });
  }

  if (zoomForm instanceof HTMLFormElement) {
    zoomForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const message = zoomForm.querySelector("[data-admin-zoom-status]");
      const values = new FormData(zoomForm);
      const title = String(values.get("title") || "").trim();
      let url;
      try {
        url = new URL(String(values.get("url") || "").trim());
      } catch {
        setMessage(message, "Ingresa un enlace Zoom válido.", "error");
        return;
      }
      if (!zoomForm.reportValidity()) return;
      if (!state.selectedCourseId || title.length < 2 || title.length > 180
        || url.protocol !== "https:" || !/(^|\.)zoom\.us$/i.test(url.hostname)) {
        setMessage(message, "Selecciona un curso y usa un enlace HTTPS alojado en zoom.us.", "error");
        return;
      }
      let weekNumber;
      try {
        weekNumber = validateAdminWeek(values);
      } catch (error) {
        setMessage(message, getErrorMessage(error), "error");
        return;
      }
      const submit = zoomForm.querySelector('button[type="submit"]');
      if (submit instanceof HTMLButtonElement) submit.disabled = true;
      try {
        const { error } = await client.from("resources").insert([{
          course_id: state.selectedCourseId,
          title,
          description: "Enlace de clase virtual vía Zoom.",
          url: url.href,
          file_key: null,
          week_number: weekNumber
        }]);
        if (error) throw error;
        zoomForm.reset();
        zoomForm.elements.namedItem("week_number").value = "1";
        await refreshMasterAdminContent(client, state.selectedCourseId);
        setMessage(message, "Enlace de clase guardado correctamente.", "success");
      } catch (error) {
        setMessage(message, `No se pudo guardar el enlace: ${getErrorMessage(error)}`, "error");
      } finally {
        if (submit instanceof HTMLButtonElement) submit.disabled = false;
      }
    });
  }

}

/**
 * Permite solo rutas locales de imágenes del portal o URL HTTPS para la galería.
 * @param {string} value Ruta o URL escrita por el administrador.
 * @returns {string} URL normalizada o cadena vacía cuando no es segura.
 */
function validateLoginGalleryImage(value) {
  const localImagePath = /^assets\/img\/(?:[a-z0-9_-]+\/)*[a-z0-9][a-z0-9._-]*$/i;
  if (localImagePath.test(value) && !value.split("/").some((part) => part === "." || part === "..")) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

/**
 * Rehidrata la sesión y exige perfil/código acordes a la vista antes de cargar datos.
 * El administrador maestro se dirige al panel global en vez de ser rechazado.
 * @param {HTMLElement} page Elemento raíz con el rol esperado por la intranet.
 * @returns {Promise<void>} Se resuelve al cargar la vista o redirigir una sesión inválida.
 */
async function initializeIntranetPage(page) {
  const expectedRole = page.dataset.intranetRole;
  const expectedPrefix = expectedRole === "docente" ? "DOC-" : "EST-";
  const main = document.querySelector("#intranet-main");
  const status = document.querySelector("[data-intranet-status]");
  const signOutButton = document.querySelector("[data-sign-out]");
  let client;
  let user;
  let profile;

  const goToLogin = (reason) => window.location.replace(`login.html${reason ? `?reason=${reason}` : ""}`);
  try {
    client = await getSupabaseClient();
    const { data: authData, error: authError } = await client.auth.getUser();
    if (authError) throw authError;
    user = authData?.user;
    if (!user?.id) {
      goToLogin("auth");
      return;
    }

    const { data, error } = await client.from("profiles")
      .select("id, role, full_name, institutional_code, is_active")
      .eq("id", user.id)
      .maybeSingle();
    if (error) throw error;
    profile = data;
    if (!profile?.is_active) {
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) console.error("No se pudo cerrar la sesión de un perfil inactivo.", signOutError);
      goToLogin("auth");
      return;
    }
    if (profile?.role === "administrador_maestro") {
      window.location.replace("admin.html");
      return;
    }
    if (!profile || profile.role !== expectedRole
      || typeof profile.institutional_code !== "string"
      || !profile.institutional_code.startsWith(expectedPrefix)) {
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) console.error("No se pudo cerrar la sesión antes de redirigir una vista no autorizada.", signOutError);
      goToLogin("role");
      return;
    }

    const nameElement = document.querySelector("[data-user-name]");
    const codeElement = document.querySelector("[data-user-code]");
    if (nameElement) nameElement.textContent = profile.full_name;
    if (codeElement) codeElement.textContent = profile.institutional_code;
    if (main instanceof HTMLElement) main.hidden = false;
    if (signOutButton instanceof HTMLButtonElement) {
      signOutButton.addEventListener("click", async () => {
        signOutButton.disabled = true;
        try {
          const { error } = await client.auth.signOut();
          if (error) throw error;
          goToLogin("");
        } catch (error) {
          setMessage(status, `No se pudo cerrar la sesión: ${getErrorMessage(error)}`, "error");
          signOutButton.disabled = false;
        }
      });
    }
    await loadIntranetData(client, user, profile);
  } catch (error) {
    setMessage(status, `No se pudo verificar tu sesión o cargar la intranet: ${getErrorMessage(error)}`, "error");
    if (!user?.id && isUnauthenticatedError(error)) goToLogin("auth");
  }
}

function createIntranetItem(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

async function loadStudentNotifications(client, user) {
  const section = document.querySelector("[data-student-notifications]");
  const list = document.querySelector("[data-student-notification-list]");
  const status = document.querySelector("[data-student-notification-status]");
  if (!(section instanceof HTMLElement) || !(list instanceof HTMLElement)) return;

  const { data, error } = await client.from("course_notifications")
    .select("id, course_title, assignment_title, assignment_description, due_at, created_at, read_at")
    .eq("student_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;

  section.hidden = false;
  list.replaceChildren();
  if (!data?.length) {
    list.append(createIntranetItem("p", "course-empty", "Aún no tienes avisos de actividades."));
    return;
  }

  data.forEach((notification) => {
    const item = createIntranetItem("article", notification.read_at ? "notification-item" : "notification-item is-unread", "");
    item.append(
      createIntranetItem("h3", "", notification.assignment_title),
      createIntranetItem("p", "", notification.course_title),
      createIntranetItem("p", "", notification.assignment_description),
      createIntranetItem("small", "", `Fecha límite: ${new Date(notification.due_at).toLocaleString("es-PE")}`)
    );
    if (!notification.read_at) {
      const markRead = createIntranetItem("button", "", "Marcar como leído");
      markRead.type = "button";
      markRead.addEventListener("click", async () => {
        markRead.disabled = true;
        try {
          const { error: updateError } = await client.from("course_notifications")
            .update({ read_at: new Date().toISOString() })
            .eq("id", notification.id)
            .eq("student_id", user.id);
          if (updateError) throw updateError;
          item.classList.remove("is-unread");
          markRead.remove();
        } catch (updateError) {
          setMessage(status, `No se pudo actualizar el aviso: ${getErrorMessage(updateError)}`, "error");
          markRead.disabled = false;
        }
      });
      item.append(markRead);
    }
    list.append(item);
  });
  setMessage(status, "", "");
}

function appendCourseMaterial(parent, material) {
  const item = createIntranetItem("span", "week-item", "");
  if (material.file_key) {
    const button = createIntranetItem("button", "", material.title);
    button.type = "button";
    button.dataset.downloadKey = material.file_key;
    button.dataset.fileName = material.title;
    item.append(button);
  } else {
    const link = createIntranetItem("a", "", material.title);
    try {
      const url = new URL(material.url);
      if (!["http:", "https:"].includes(url.protocol)) throw new Error("Protocolo no válido");
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      item.append(link);
    } catch {
      item.textContent = `${material.title} (enlace no disponible)`;
      item.dataset.invalidUrl = "true";
    }
  }
  if (material.description) item.append(createIntranetItem("small", "", material.description));
  parent.append(item);
}

function createActionButton(label, action, course) {
  const button = createIntranetItem("button", "", label);
  button.type = "button";
  button.dataset.courseAction = action;
  button.dataset.courseId = course.id;
  return button;
}

async function fetchCourseWeeks(client, courseIds) {
  const courseWeeks = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.from("course_weeks")
      .select("id, course_id, week_number, is_active, starts_on, ends_on")
      .in("course_id", courseIds)
      .order("course_id", { ascending: true })
      .order("week_number", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    courseWeeks.push(...(data || []));
    if (!data || data.length < pageSize) return courseWeeks;
  }
}

/**
 * Consulta y presenta cursos y actividades limitados por el rol del perfil autenticado.
 * @param {object} client Cliente Supabase con la sesión vigente.
 * @param {{id: string}} user Usuario autenticado cuyo identificador limita consultas.
 * @param {{role: string}} profile Perfil institucional ya validado por initializeIntranetPage.
 * @returns {Promise<void>} Se resuelve al renderizar los cursos y las acciones disponibles.
 */
async function loadIntranetData(client, user, profile) {
  const status = document.querySelector("[data-intranet-status]");
  const courseList = document.querySelector("[data-course-list]");
  if (!(courseList instanceof HTMLElement)) return;
  let courses = [];
  let studentProgramId = null;

  if (profile.role === "docente") {
    const { data, error } = await client.from("courses")
      .select("id, code, title, description, term, academic_program_id, curriculum_course_id, schedule_text, syllabus_url, syllabus_data, teacher_id")
      .eq("teacher_id", user.id)
      .order("title", { ascending: true })
      .limit(50);
    if (error) throw error;
    courses = data || [];
  } else {
    const { data: enrollments, error } = await client.from("enrollments")
      .select("course_id")
      .eq("student_id", user.id)
      .limit(100);
    if (error) throw error;
    const courseIds = [...new Set((enrollments || []).map((row) => row.course_id))];
    if (courseIds.length) {
      const { data, error: coursesError } = await client.from("courses")
        .select("id, code, title, description, term, academic_program_id, curriculum_course_id, schedule_text, syllabus_url, syllabus_data, teacher_id")
        .in("id", courseIds)
        .order("title", { ascending: true })
        .limit(100);
      if (coursesError) throw coursesError;
      courses = data || [];
    }
    const { data: studentRecord, error: studentError } = await client.from("school_students")
      .select("academic_program_id")
      .eq("profile_id", user.id)
      .maybeSingle();
    if (studentError) throw studentError;
    studentProgramId = studentRecord?.academic_program_id || null;
  }

  const programIds = [...new Set([
    ...courses.map((course) => course.academic_program_id),
    studentProgramId
  ].filter(Boolean))];
  const curriculumIds = [...new Set(courses.map((course) => course.curriculum_course_id).filter(Boolean))];
  const [programsResult, curriculumResult] = await Promise.all([
    programIds.length
      ? client.from("academic_programs").select("id, name").in("id", programIds).limit(100)
      : Promise.resolve({ data: [], error: null }),
    curriculumIds.length
      ? client.from("curriculum_courses").select("id, cycle, credits").in("id", curriculumIds).limit(100)
      : Promise.resolve({ data: [], error: null })
  ]);
  if (programsResult.error) throw programsResult.error;
  if (curriculumResult.error) throw curriculumResult.error;
  const programById = new Map((programsResult.data || []).map((program) => [program.id, program]));
  const curriculumById = new Map((curriculumResult.data || []).map((item) => [item.id, item]));
  if (profile.role === "alumno") {
    const teacherIds = [...new Set(courses.map((course) => course.teacher_id).filter(Boolean))];
    if (teacherIds.length) {
      const { data, error } = await client.from("profiles").select("id, full_name").in("id", teacherIds).limit(100);
      if (error) throw error;
      const names = new Map((data || []).map((teacher) => [teacher.id, teacher.full_name]));
      courses.forEach((course) => { course.teacher_name = names.get(course.teacher_id) || "Docente por asignar"; });
    } else {
      courses.forEach((course) => { course.teacher_name = "Docente por asignar"; });
    }
  }
  const academicSummary = document.querySelector("[data-academic-summary]");
  const academicName = document.querySelector("[data-academic-program-name]");
  const academicContext = document.querySelector("[data-academic-context]");
  if (academicSummary instanceof HTMLElement) {
    const names = [...new Set(courses.map((course) => programById.get(course.academic_program_id)?.name).filter(Boolean))];
    if (profile.role === "alumno") {
      const studentProgramName = programById.get(studentProgramId)?.name;
      if (academicName) academicName.textContent = studentProgramName || "Programa académico por asignar";
      if (academicContext) academicContext.textContent = `${courses.length} curso${courses.length === 1 ? "" : "s"} matriculado${courses.length === 1 ? "" : "s"}`;
    } else {
      if (academicName) academicName.textContent = names.join(" · ") || "Sin programas asignados";
      if (academicContext) academicContext.textContent = `${courses.length} curso${courses.length === 1 ? "" : "s"} asignado${courses.length === 1 ? "" : "s"}`;
    }
    academicSummary.hidden = false;
  }

  if (profile.role === "alumno") {
    await loadStudentExtras(client, user);
    await loadStudentNotifications(client, user);
  }
  if (!courses.length) {
    courseList.replaceChildren(createIntranetItem("p", "course-empty",
      profile.role === "docente" ? "Todavía no tienes cursos asignados." : "Aún no tienes cursos matriculados."));
    setMessage(status, "", "");
    return;
  }

  const courseIds = courses.map((course) => course.id);
  const [assignmentsResult, resourcesResult, courseWeeks, courseSchedulesResult] = await Promise.all([
    client.from("assignments")
      .select("id, course_id, course_week_id, title, description, due_at, week_number, is_published, attachment_key, attachment_name")
      .in("course_id", courseIds)
      .order("due_at", { ascending: true })
      .limit(200),
    client.from("resources")
      .select("id, course_id, course_week_id, title, description, url, file_key, week_number, is_published")
      .in("course_id", courseIds)
      .order("created_at", { ascending: false })
      .limit(200),
    fetchCourseWeeks(client, courseIds),
    client.from("student_course_schedules")
      .select("course_id, teacher_id, day_of_week, start_time, end_time, room, modality")
      .in("course_id", courseIds)
      .order("day_of_week", { ascending: true })
      .order("start_time", { ascending: true })
  ]);
  if (assignmentsResult.error) throw assignmentsResult.error;
  if (resourcesResult.error) throw resourcesResult.error;
  if (courseSchedulesResult.error) throw courseSchedulesResult.error;
  const allAssignments = assignmentsResult.data || [];
  const allResources = resourcesResult.data || [];
  const courseSchedules = courseSchedulesResult.data || [];
  const assignments = profile.role === "alumno" ? allAssignments.filter((item) => item.is_published) : allAssignments;
  const resources = profile.role === "alumno" ? allResources.filter((item) => item.is_published) : allResources;
  const enrollmentsResult = profile.role === "docente"
    ? await client.from("enrollments").select("course_id, student_id").in("course_id", courseIds).limit(300)
    : { data: [], error: null };
  if (enrollmentsResult.error) throw enrollmentsResult.error;
  const enrollments = enrollmentsResult.data || [];
  const studentIds = [...new Set(enrollments.map((row) => row.student_id))];
  let students = [];
  if (studentIds.length) {
    const { data, error } = await client.from("profiles")
      .select("id, full_name, institutional_code")
      .in("id", studentIds)
      .limit(300);
    if (error) throw error;
    students = data || [];
  }
  const studentById = new Map(students.map((student) => [student.id, student]));
  const submissionsResult = profile.role === "alumno"
    ? await client.from("assignment_submissions")
      .select("id, assignment_id, grade, feedback")
      .eq("student_id", user.id)
      .order("submitted_at", { ascending: false })
      .limit(100)
    : { data: [], error: null };
  if (submissionsResult.error) throw submissionsResult.error;
  const submissionByAssignment = new Map();
  (submissionsResult.data || []).forEach((submission) => {
    if (!submissionByAssignment.has(submission.assignment_id)) {
      submissionByAssignment.set(submission.assignment_id, submission);
    }
  });
  const dayNames = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

  courseList.replaceChildren();
  courses.forEach((course) => {
    const courseAssignments = assignments.filter((item) => item.course_id === course.id);
    const courseResources = resources.filter((item) => item.course_id === course.id);
    const scheduleBySlot = new Map();
    courseSchedules.filter((row) => row.course_id === course.id).forEach((row) => {
      const key = [row.day_of_week, row.start_time, row.end_time, row.room, row.modality].join("|");
      scheduleBySlot.set(key, row);
    });
    const courseScheduleRows = [...scheduleBySlot.values()];
    const courseScheduleText = courseScheduleRows.length
      ? courseScheduleRows.map((row) => [
        dayNames[row.day_of_week - 1] || "Día",
        `${String(row.start_time).slice(0, 5)}–${String(row.end_time).slice(0, 5)}`,
        row.room,
        row.modality
      ].filter(Boolean).join(" · ")).join("; ")
      : course.schedule_text || "Horario pendiente de asignación";
    const panel = createIntranetItem("article", "course-panel", "");
    panel.id = `course-${course.id}`;
    panel.tabIndex = -1;
    const header = createIntranetItem("header", "course-panel-header", "");
    const summary = createIntranetItem("div", "", "");
    summary.append(
      createIntranetItem("p", "course-code", course.code || "Curso"),
      createIntranetItem("h2", "", course.title),
      createIntranetItem("p", "", [course.term, course.description].filter(Boolean).join(" · ") || "Contenido académico del curso.")
    );
    const curriculum = curriculumById.get(course.curriculum_course_id);
    const academicDetails = [
      programById.get(course.academic_program_id)?.name,
      curriculum?.cycle ? `Ciclo ${curriculum.cycle}` : "",
      curriculum?.credits != null ? `${Number(curriculum.credits)} créditos` : ""
    ].filter(Boolean);
    if (academicDetails.length) summary.append(createIntranetItem("p", "course-metadata", academicDetails.join(" · ")));
    summary.append(createIntranetItem("p", "course-metadata", `Horario: ${courseScheduleText}`));
    if (typeof course.syllabus_url === "string" && course.syllabus_url) {
      try {
        const syllabusUrl = new URL(course.syllabus_url);
        if (syllabusUrl.protocol !== "https:") throw new Error("Protocolo no válido");
        const syllabus = createIntranetItem("a", "course-syllabus", "Consultar sílabo");
        syllabus.href = syllabusUrl.href;
        syllabus.target = "_blank";
        syllabus.rel = "noopener noreferrer";
        summary.append(syllabus);
      } catch {
        summary.append(createIntranetItem("p", "course-metadata", "Enlace de sílabo no disponible."));
      }
    }
    if (document.querySelector("[data-syllabus-modal]")) {
      const syllabusButton = createIntranetItem("button", "course-syllabus", "Ver / imprimir sílabo");
      syllabusButton.type = "button";
      syllabusButton.addEventListener("click", () => openCourseSyllabus({
        ...course,
        academic_program_name: programById.get(course.academic_program_id)?.name || "Por confirmar",
        teacher_name: profile.role === "docente" ? profile.full_name : course.teacher_name,
        schedule_text: courseScheduleText,
        course_schedules: courseScheduleRows,
        course_weeks: courseWeeks.filter((week) => week.course_id === course.id)
      }));
      summary.append(syllabusButton);
    }
    header.append(summary);

    if (profile.role === "docente") {
      const actions = createIntranetItem("div", "course-actions", "");
      actions.append(
        createActionButton("+ Subir Material", "material", course),
        createActionButton("+ Crear Encuesta/Evaluación", "assignment", course),
        createActionButton("Calificar", "grade", course)
      );
      header.append(actions);
    }
    panel.append(header);

    const visibleWeeks = courseWeeks.filter((week) => week.course_id === course.id);
    const weeklyContent = createIntranetItem("div", "weekly-content", "");
    visibleWeeks.forEach((week) => {
      const weekCard = createIntranetItem("section", "week-card", "");
      const weekHeading = createIntranetItem("h3", "", `Semana ${week.week_number}`);
      if (profile.role === "docente") {
        const toggleWeek = createIntranetItem("button", "", week.is_active ? "Desactivar semana" : "Activar semana");
        toggleWeek.type = "button";
        toggleWeek.addEventListener("click", async () => {
          toggleWeek.disabled = true;
          try {
            const { error } = await client.from("course_weeks")
              .update({ is_active: !week.is_active })
              .eq("id", week.id)
              .eq("course_id", course.id);
            if (error) throw error;
            window.location.reload();
          } catch (error) {
            setMessage(status, `No se pudo actualizar la semana: ${getErrorMessage(error)}`, "error");
            toggleWeek.disabled = false;
          }
        });
        weekHeading.append(" ", toggleWeek);

        const datesForm = createIntranetItem("form", "week-dates-form", "");
        const startLabel = createIntranetItem("label", "", "Inicio");
        const startInput = document.createElement("input");
        startInput.type = "date";
        startInput.name = "starts_on";
        startInput.value = week.starts_on || "";
        startLabel.append(startInput);
        const endLabel = createIntranetItem("label", "", "Fin");
        const endInput = document.createElement("input");
        endInput.type = "date";
        endInput.name = "ends_on";
        endInput.value = week.ends_on || "";
        endLabel.append(endInput);
        const saveDates = createIntranetItem("button", "", "Guardar fechas");
        saveDates.type = "submit";
        datesForm.append(startLabel, endLabel, saveDates);
        datesForm.addEventListener("submit", async (event) => {
          event.preventDefault();
          saveDates.disabled = true;
          try {
            const { error } = await client.from("course_weeks")
              .update({
                starts_on: startInput.value || null,
                ends_on: endInput.value || null
              })
              .eq("id", week.id)
              .eq("course_id", course.id);
            if (error) throw error;
            window.location.reload();
          } catch (error) {
            setMessage(status, `No se pudieron guardar las fechas: ${getErrorMessage(error)}`, "error");
            saveDates.disabled = false;
          }
        });
        weekCard.append(weekHeading, datesForm);
      } else {
        weekCard.append(weekHeading);
        if (week.starts_on || week.ends_on) {
          weekCard.append(createIntranetItem("p", "course-metadata",
            `Fechas: ${week.starts_on || "por definir"} – ${week.ends_on || "por definir"}`));
        }
      }
      const weekAssignments = courseAssignments.filter((item) => item.course_week_id === week.id);
      const weekResources = courseResources.filter((item) => item.course_week_id === week.id);
      if (weekResources.length) {
        weekCard.append(createIntranetItem("h4", "", "Materiales"));
        weekResources.forEach((resource) => appendCourseMaterial(weekCard, resource));
      }
      if (weekAssignments.length) {
        weekCard.append(createIntranetItem("h4", "", "Evaluaciones y tareas"));
        weekAssignments.forEach((assignment) => {
          const details = createIntranetItem("span", "week-item", assignment.title);
          if (assignment.description) details.append(createIntranetItem("small", "module-description", assignment.description));
          if (assignment.due_at) details.append(createIntranetItem("small", "", `Vence ${new Date(assignment.due_at).toLocaleDateString("es-PE")}`));
          if (assignment.attachment_key) {
            const attachment = createIntranetItem("button", "", `Descargar ${assignment.attachment_name || "archivo adjunto"}`);
            attachment.type = "button";
            attachment.dataset.downloadKey = assignment.attachment_key;
            attachment.dataset.fileName = assignment.attachment_name || assignment.title;
            details.append(attachment);
          }
          if (profile.role === "docente") {
            const editButton = createActionButton("Editar módulo", "edit-assignment", course);
            editButton.dataset.assignmentId = assignment.id;
            editButton.dataset.courseAction = "edit-assignment";
            details.append(editButton);
          }
          const submission = submissionByAssignment.get(assignment.id);
          if (submission) {
            const gradeText = submission.grade === null ? "Entrega registrada; pendiente de calificación." : `Calificación: ${submission.grade}/20`;
            details.append(createIntranetItem("small", "", submission.feedback ? `${gradeText} ${submission.feedback}` : gradeText));
          }
          weekCard.append(details);
        });
      } else if (!weekResources.length) {
        weekCard.append(createIntranetItem("p", "week-item", "Aún no hay contenido publicado."));
      }
      weeklyContent.append(weekCard);
    });
    panel.append(weeklyContent);

    if (profile.role === "docente") {
      const roster = createIntranetItem("section", "student-roster", "");
      roster.append(createIntranetItem("h3", "", "Alumnos matriculados"));
      const list = createIntranetItem("ul", "", "");
      const courseEnrollments = enrollments.filter((row) => row.course_id === course.id);
      if (!courseEnrollments.length) list.append(createIntranetItem("li", "", "Aún no hay alumnos matriculados."));
      courseEnrollments.forEach((row) => {
        const student = studentById.get(row.student_id);
        if (student) list.append(createIntranetItem("li", "", `${student.full_name} · ${student.institutional_code || ""}`));
      });
      roster.append(list);
      panel.append(roster);
    }
    courseList.append(panel);
  });

  const requestedCourseId = new URLSearchParams(window.location.search).get("course_id");
  if (courses.some((course) => course.id === requestedCourseId)) {
    const selectedPanel = document.getElementById(`course-${requestedCourseId}`);
    if (selectedPanel instanceof HTMLElement && courseList.contains(selectedPanel)) {
      window.requestAnimationFrame(() => {
        selectedPanel.scrollIntoView({ behavior: "smooth", block: "start" });
        selectedPanel.focus({ preventScroll: true });
      });
    }
  }

  if (profile.role === "alumno") {
    populateSubmissionAssignments(assignments);
    configureStudentSubmission(client, user, assignments);
  } else {
    configureTeacherActions(client, user, courses, assignments, students, courseWeeks);
  }
  configurePrivateDownloads(client);
  setMessage(status, "", "");
}

function openCourseSyllabus(course) {
  const modal = document.querySelector("[data-syllabus-modal]");
  const title = modal?.querySelector("[data-syllabus-title]");
  const content = modal?.querySelector("[data-syllabus-content]");
  if (!(modal instanceof HTMLDialogElement) || !(content instanceof HTMLElement)) return;
  const syllabus = course.syllabus_data && typeof course.syllabus_data === "object" && !Array.isArray(course.syllabus_data)
    ? course.syllabus_data
    : {};
  const fallback = "Contenido por completar con la unidad académica.";
  const formatSyllabusItem = (value) => {
    if (typeof value === "string" || typeof value === "number") return String(value);
    if (!value || typeof value !== "object" || Array.isArray(value)) return "";
    const label = typeof value.name === "string" ? value.name
      : typeof value.title === "string" ? value.title
        : "Evaluación";
    const weight = Number(value.weight);
    return `${label}${Number.isFinite(weight) ? ` · ${weight}%` : ""}`;
  };
  const formatSyllabusSequence = (value) => Array.isArray(value)
    ? value.map(formatSyllabusItem).filter(Boolean).join(" · ") || fallback
    : typeof value === "string" || typeof value === "number" ? String(value) : fallback;
  if (title) title.textContent = `${course.code} · ${course.title}`;
  content.replaceChildren();
  const documentHeader = createIntranetItem("header", "syllabus-document-header", "");
  const logo = document.createElement("img");
  logo.src = "assets/img/logo.png";
  logo.alt = "Logotipo de UNIP";
  logo.width = 56;
  logo.height = 56;
  const institution = createIntranetItem("div", "syllabus-institution", "");
  institution.append(
    createIntranetItem("strong", "", "UNIP"),
    createIntranetItem("span", "", "Universidad Nacional de Innovación Peruana")
  );
  documentHeader.append(logo, institution, createIntranetItem("span", "", "Sílabo universitario"));
  content.append(documentHeader);
  const addSection = (heading, value) => {
    const section = createIntranetItem("section", "syllabus-section", "");
    section.append(createIntranetItem("h3", "", heading));
    if (Array.isArray(value)) {
      const list = createIntranetItem("ul", "", "");
      value.forEach((item) => {
        const text = formatSyllabusItem(item);
        if (text) list.append(createIntranetItem("li", "", text));
      });
      if (!list.childElementCount) list.append(createIntranetItem("li", "", fallback));
      section.append(list);
    } else {
      const text = typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
      section.append(createIntranetItem("p", "", text || fallback));
    }
    content.append(section);
  };
  addSection("Datos del curso", [
    `Código y curso: ${course.code} · ${course.title}`,
    `Programa: ${course.academic_program_name || "Por confirmar"}`,
    `Docente: ${course.teacher_name || "Por asignar"}`,
    `Periodo: ${course.term || "Por confirmar"}`,
    `Horario: ${course.schedule_text || "Consultar horario semanal"}`
  ]);
  addSection("Sumilla", syllabus.sumilla);
  addSection("Competencias generales", syllabus.general_competencies);
  addSection("Competencias específicas", syllabus.specific_competencies);
  addSection("Logro de aprendizaje", syllabus.learning_outcome);
  const unitsSection = createIntranetItem("section", "syllabus-section", "");
  unitsSection.append(createIntranetItem("h3", "", "Unidades didácticas"));
  const units = createIntranetItem("div", "syllabus-units", "");
  const syllabusUnits = Array.isArray(syllabus.units)
    ? syllabus.units.filter((unit) => unit && typeof unit === "object" && !Array.isArray(unit))
    : [];
  syllabusUnits.forEach((unit) => {
    const item = createIntranetItem("article", "syllabus-unit", "");
    item.append(createIntranetItem("h4", "", `Unidad ${unit.number || ""} · ${unit.title || "Unidad"}`));
    item.append(createIntranetItem("p", "", `Semanas: ${formatSyllabusSequence(unit.weeks)}`));
    item.append(createIntranetItem("p", "", `Temas: ${formatSyllabusSequence(unit.topics)}`));
    item.append(createIntranetItem("p", "", `Indicadores: ${formatSyllabusSequence(unit.indicators)}`));
    units.append(item);
  });
  if (!syllabusUnits.length) units.append(createIntranetItem("p", "field-help", fallback));
  unitsSection.append(units);
  content.append(unitsSection);

  const topicsByWeek = new Map();
  syllabusUnits.forEach((unit) => {
    const weekSequence = formatSyllabusSequence(unit.weeks);
    const topic = formatSyllabusSequence(unit.topics);
    const weekRanges = [...weekSequence.matchAll(/(\d+)(?:\s*[-–]\s*(\d+))?/g)];
    weekRanges.forEach(([, first, last]) => {
      const start = Number(first);
      const end = last ? Number(last) : start;
      if (start < 1 || end > 15 || end < start) return;
      for (let week = start; week <= end; week += 1) {
        const topics = topicsByWeek.get(week) || [];
        if (topic !== fallback) topics.push(topic);
        topicsByWeek.set(week, topics);
      }
    });
  });
  const courseWeekByNumber = new Map((course.course_weeks || []).map((week) => [week.week_number, week]));
  const weeklySection = createIntranetItem("section", "syllabus-section", "");
  weeklySection.append(createIntranetItem("h3", "", "Plan de 15 semanas"));
  const weeklyTable = document.createElement("table");
  weeklyTable.className = "schedule-table syllabus-week-table";
  const weeklyHead = document.createElement("thead");
  const weeklyHeadRow = document.createElement("tr");
  ["Semana", "Fechas", "Temas y contenidos"].forEach((label) => weeklyHeadRow.append(createIntranetItem("th", "", label)));
  weeklyHead.append(weeklyHeadRow);
  const weeklyBody = document.createElement("tbody");
  for (let weekNumber = 1; weekNumber <= 15; weekNumber += 1) {
    const week = courseWeekByNumber.get(weekNumber);
    const dateLabel = week?.starts_on || week?.ends_on
      ? `${week.starts_on || "Por definir"} – ${week.ends_on || "Por definir"}`
      : "Por programar";
    const row = document.createElement("tr");
    [
      `Semana ${weekNumber}`,
      dateLabel,
      (topicsByWeek.get(weekNumber) || []).join(" · ") || "Contenido por programar con la unidad académica."
    ].forEach((value) => row.append(createIntranetItem("td", "", value)));
    weeklyBody.append(row);
  }
  weeklyTable.append(weeklyHead, weeklyBody);
  weeklySection.append(weeklyTable);
  content.append(weeklySection);
  addSection("Metodología", syllabus.methodology);
  addSection("Criterios de evaluación", syllabus.evaluation_criteria);
  addSection("Sistema de evaluación", syllabus.assessment);
  const assessmentTotal = (Array.isArray(syllabus.assessment) ? syllabus.assessment : [])
    .reduce((total, item) => {
      const weight = item && typeof item === "object" ? Number(item.weight) : 0;
      return total + (Number.isFinite(weight) ? weight : 0);
    }, 0);
  const totalMessage = assessmentTotal === 100
    ? "La distribución suma 100%."
    : `La distribución actual suma ${assessmentTotal}%; confirmar o completar con la unidad académica.`;
  content.append(createIntranetItem("p", "syllabus-total", totalMessage));
  addSection("Bibliografía básica", syllabus.bibliography_basic);
  addSection("Bibliografía complementaria", syllabus.bibliography_complementary);
  if (syllabus.is_reference) content.append(createIntranetItem("p", "syllabus-reference-note", "Contenido de demostración referencial; debe validarse antes de su uso académico oficial."));
  if (!modal.open) modal.showModal();
  const printButton = modal.querySelector("[data-print-syllabus]");
  if (printButton instanceof HTMLButtonElement && printButton.dataset.printInitialized !== "true") {
    printButton.dataset.printInitialized = "true";
    printButton.addEventListener("click", () => window.print());
  }
  modal.querySelectorAll("[data-modal-close]").forEach((button) => {
    if (button.dataset.closeInitialized === "true") return;
    button.dataset.closeInitialized = "true";
    button.addEventListener("click", () => modal.close());
  });
}

async function loadStudentExtras(client, user) {
  const scheduleSection = document.querySelector("[data-student-schedule-section]");
  const scheduleBody = document.querySelector("[data-student-schedule]");
  const services = document.querySelector("[data-student-services-section]");
  const chargesContainer = document.querySelector("[data-student-charges]");
  const workshopsContainer = document.querySelector("[data-student-workshops]");
  const summerContainer = document.querySelector("[data-student-summer-courses]");
  if (!(scheduleBody instanceof HTMLElement) || !(services instanceof HTMLElement)) return;
  const [scheduleResult, chargesResult, workshopsResult, workshopEnrollmentsResult, summerResult, summerEnrollmentsResult] = await Promise.all([
    client.from("student_course_schedules")
      .select("course_id, teacher_id, day_of_week, start_time, end_time, room, modality")
      .eq("student_id", user.id)
      .order("day_of_week", { ascending: true })
      .order("start_time", { ascending: true }),
    client.from("student_charges").select("id, description, amount, due_date, status").eq("student_id", user.id).order("created_at", { ascending: false }).limit(100),
    client.from("extracurricular_workshops").select("id, title, description, capacity, schedule_text, instructor").eq("is_published", true).order("title", { ascending: true }).limit(100),
    client.from("workshop_enrollments").select("id, workshop_id, status").eq("student_id", user.id).limit(100),
    client.from("summer_courses").select("id, code, title, period, credits, vacancies, schedule_text").eq("is_published", true).order("title", { ascending: true }).limit(100),
    client.from("summer_enrollments").select("id, summer_course_id, status").eq("student_id", user.id).limit(100)
  ]);
  [scheduleResult, chargesResult, workshopsResult, workshopEnrollmentsResult, summerResult, summerEnrollmentsResult]
    .forEach((result) => { if (result.error) throw result.error; });
  if (scheduleSection instanceof HTMLElement) scheduleSection.hidden = false;
  scheduleBody.replaceChildren();
  const schedules = scheduleResult.data || [];
  const courseIds = [...new Set(schedules.map((row) => row.course_id))];
  const teacherIds = [...new Set(schedules.map((row) => row.teacher_id).filter(Boolean))];
  const [coursesResult, teachersResult] = await Promise.all([
    courseIds.length
      ? client.from("courses")
        .select("id, code, title, term, schedule_text, academic_program_id, syllabus_data")
        .in("id", courseIds)
        .limit(100)
      : Promise.resolve({ data: [], error: null }),
    teacherIds.length
      ? client.from("profiles").select("id, full_name").in("id", teacherIds).limit(100)
      : Promise.resolve({ data: [], error: null })
  ]);
  if (coursesResult.error) throw coursesResult.error;
  if (teachersResult.error) throw teachersResult.error;
  const courseRows = coursesResult.data || [];
  const programIds = [...new Set(courseRows.map((course) => course.academic_program_id).filter(Boolean))];
  const programsResult = programIds.length
    ? await client.from("academic_programs").select("id, name").in("id", programIds).limit(100)
    : { data: [], error: null };
  if (programsResult.error) throw programsResult.error;
  const programNames = new Map((programsResult.data || []).map((program) => [program.id, program.name]));
  const courses = new Map(courseRows.map((course) => [
    course.id,
    { ...course, academic_program_name: programNames.get(course.academic_program_id) || "Por confirmar" }
  ]));
  const teachers = new Map((teachersResult.data || []).map((teacher) => [teacher.id, teacher.full_name]));
  const dayNames = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
  if (!schedules.length) {
    const row = document.createElement("tr");
    const cell = createIntranetItem("td", "", "Aún no hay bloques horarios asignados.");
    cell.colSpan = 6;
    row.append(cell);
    scheduleBody.append(row);
  }
  schedules.forEach((row) => {
    const tr = document.createElement("tr");
    const course = courses.get(row.course_id);
    const teacherName = teachers.get(row.teacher_id) || "Docente por asignar";
    [
      dayNames[row.day_of_week - 1] || "Día",
      `${String(row.start_time).slice(0, 5)}–${String(row.end_time).slice(0, 5)}`,
      `${course?.code || ""} · ${course?.title || "Curso"}`,
      [row.room, row.modality].filter(Boolean).join(" · "),
      teacherName
    ].forEach((value) => tr.append(createIntranetItem("td", "", value)));
    const syllabusCell = document.createElement("td");
    if (course) {
      const syllabusButton = createIntranetItem("button", "course-syllabus", "Ver / imprimir");
      syllabusButton.type = "button";
      syllabusButton.addEventListener("click", () => openCourseSyllabus({
        ...course,
        teacher_name: teacherName,
        schedule_text: course.schedule_text || `${String(row.start_time).slice(0, 5)}–${String(row.end_time).slice(0, 5)} · ${row.room || ""}`
      }));
      syllabusCell.append(syllabusButton);
    } else {
      syllabusCell.textContent = "No disponible";
    }
    tr.append(syllabusCell);
    scheduleBody.append(tr);
  });

  services.hidden = false;
  const serviceStatus = document.querySelector("[data-student-services-status]");
  const charges = chargesResult.data || [];
  chargesContainer?.replaceChildren();
  if (chargesContainer) {
    if (!charges.length) chargesContainer.append(createIntranetItem("p", "field-help", "No tienes conceptos de pago registrados."));
    charges.forEach((charge) => {
      const item = createIntranetItem("article", "student-service-item", "");
      const dueState = charge.status === "pendiente" && charge.due_date && charge.due_date < new Date().toISOString().slice(0, 10)
        ? "vencido"
        : charge.status;
      item.append(
        createIntranetItem("strong", "", charge.description),
        createIntranetItem("span", "", `S/ ${Number(charge.amount).toFixed(2)} · ${dueState}`),
        createIntranetItem("small", "", charge.due_date ? `Vence ${charge.due_date}` : "Sin fecha de vencimiento")
      );
      chargesContainer.append(item);
    });
  }

  const workshops = workshopsResult.data || [];
  const workshopEnrollments = new Map((workshopEnrollmentsResult.data || []).map((item) => [item.workshop_id, item]));
  workshopsContainer?.replaceChildren();
  workshops.forEach((workshop) => {
    const item = createIntranetItem("article", "student-service-item", "");
    item.append(createIntranetItem("strong", "", workshop.title),
      createIntranetItem("span", "", [workshop.schedule_text, workshop.instructor].filter(Boolean).join(" · ") || workshop.description));
    const enrollment = workshopEnrollments.get(workshop.id);
    const button = createIntranetItem("button", "", enrollment?.status === "inscrito" ? "Inscrito" : "Inscribirme");
    button.type = "button";
    button.disabled = enrollment?.status === "inscrito";
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const result = enrollment
          ? await client.from("workshop_enrollments").update({ status: "inscrito" }).eq("id", enrollment.id)
          : await client.from("workshop_enrollments").insert([{ workshop_id: workshop.id, student_id: user.id }]);
        const { error } = result;
        if (error) throw error;
        button.textContent = "Inscrito";
        setMessage(serviceStatus, `Inscripción registrada en ${workshop.title}.`, "success");
      } catch (error) {
        setMessage(serviceStatus, `No se pudo completar la inscripción: ${getErrorMessage(error)}`, "error");
        button.disabled = false;
      }
    });
    item.append(button);
    workshopsContainer?.append(item);
  });
  if (workshopsContainer && !workshops.length) workshopsContainer.append(createIntranetItem("p", "field-help", "No hay talleres publicados."));

  const summerCourses = summerResult.data || [];
  const summerEnrollments = new Map((summerEnrollmentsResult.data || []).map((item) => [item.summer_course_id, item]));
  summerContainer?.replaceChildren();
  summerCourses.forEach((course) => {
    const item = createIntranetItem("article", "student-service-item", "");
    item.append(createIntranetItem("strong", "", `${course.code} · ${course.title}`),
      createIntranetItem("span", "", [course.period, `${Number(course.credits)} créditos`, course.schedule_text].filter(Boolean).join(" · ")));
    const enrollment = summerEnrollments.get(course.id);
    const button = createIntranetItem("button", "", enrollment?.status === "inscrito" ? "Matriculado" : "Solicitar matrícula");
    button.type = "button";
    button.disabled = enrollment?.status === "inscrito";
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const result = enrollment
          ? await client.from("summer_enrollments").update({ status: "inscrito" }).eq("id", enrollment.id)
          : await client.from("summer_enrollments").insert([{ summer_course_id: course.id, student_id: user.id }]);
        const { error } = result;
        if (error) throw error;
        button.textContent = "Matriculado";
        setMessage(serviceStatus, `Solicitud de matrícula registrada para ${course.title}.`, "success");
      } catch (error) {
        setMessage(serviceStatus, `No se pudo solicitar la matrícula: ${getErrorMessage(error)}`, "error");
        button.disabled = false;
      }
    });
    item.append(button);
    summerContainer?.append(item);
  });
  if (summerContainer && !summerCourses.length) summerContainer.append(createIntranetItem("p", "field-help", "No hay cursos de verano publicados."));
}

function populateSubmissionAssignments(assignments) {
  const select = document.querySelector("#submission-assignment");
  if (!(select instanceof HTMLSelectElement)) return;
  select.replaceChildren(new Option("Selecciona una evaluación", ""));
  assignments.forEach((assignment) => {
    const option = new Option(assignment.title, assignment.id);
    option.dataset.courseId = assignment.course_id;
    select.append(option);
  });
  select.disabled = !assignments.length;
}

function configurePrivateDownloads(client) {
  document.querySelectorAll("[data-download-key]").forEach((button) => {
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const { data, error } = await client.storage.from("course-files").download(button.dataset.downloadKey);
        if (error) throw error;
        const objectUrl = URL.createObjectURL(data);
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = button.dataset.fileName || "material-unip";
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      } catch (error) {
        const status = document.querySelector("[data-intranet-status]");
        setMessage(status, `No se pudo descargar el archivo: ${getErrorMessage(error)}`, "error");
      } finally {
        button.disabled = false;
      }
    });
  });
}

function configureStudentSubmission(client, user, assignments) {
  const form = document.querySelector("[data-student-submission]");
  if (!(form instanceof HTMLFormElement)) return;
  const status = document.querySelector("[data-submission-status]");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const assignmentSelect = form.elements.namedItem("assignment_id");
    const fileInput = form.elements.namedItem("file");
    const assignment = assignmentSelect instanceof HTMLSelectElement
      ? assignments.find((item) => item.id === assignmentSelect.value)
      : null;
    const file = fileInput instanceof HTMLInputElement ? fileInput.files?.[0] : null;
    if (!assignment || !file) {
      setMessage(status, "Selecciona una evaluación y un archivo para continuar.", "error");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setMessage(status, "El archivo supera el límite de 20 MB.", "error");
      return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    if (submitButton instanceof HTMLButtonElement) submitButton.disabled = true;
    let uploadedKey = "";
    try {
      setMessage(status, "Subiendo tu entrega...", "");
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      uploadedKey = `${assignment.course_id}/${user.id}/submissions/${assignment.id}/${Date.now()}-${safeName}`;
      const { data: upload, error: uploadError } = await client.storage.from("course-files").upload(uploadedKey, file);
      if (uploadError) throw uploadError;
      uploadedKey = upload?.path || uploadedKey;
      if (!upload?.path) throw new Error("Supabase no devolvió la ruta del archivo cargado.");
      const { data: publicFile } = client.storage.from("course-files").getPublicUrl(uploadedKey);
      const { error } = await client.from("assignment_submissions").insert([{
        assignment_id: assignment.id,
        course_id: assignment.course_id,
        student_id: user.id,
        file_name: file.name,
        file_key: uploadedKey,
        file_url: publicFile.publicUrl
      }]);
      if (error) throw error;
      uploadedKey = "";
      form.reset();
      setMessage(status, "Tu archivo se subió y quedó registrado para calificación.", "success");
    } catch (error) {
      let message = `No se pudo subir la entrega: ${getErrorMessage(error)}`;
      if (uploadedKey) {
        const { error: cleanupError } = await client.storage.from("course-files").remove([uploadedKey]);
        if (cleanupError) message += `. No se pudo retirar el archivo cargado: ${getErrorMessage(cleanupError)}`;
      }
      setMessage(status, message, "error");
    } finally {
      if (submitButton instanceof HTMLButtonElement) submitButton.disabled = false;
    }
  });
}

function configureTeacherActions(client, user, courses, assignments, students, courseWeeks) {
  const actionModal = document.querySelector("[data-action-modal]");
  const gradeModal = document.querySelector("[data-grade-modal]");
  const form = document.querySelector("[data-action-form]");
  const title = document.querySelector("[data-action-title]");
  if (!(actionModal instanceof HTMLDialogElement) || !(gradeModal instanceof HTMLDialogElement) || !(form instanceof HTMLFormElement)) return;

  document.querySelectorAll("[data-course-action]").forEach((button) => {
    button.addEventListener("click", async () => {
      const course = courses.find((item) => item.id === button.dataset.courseId);
      if (!course) return;
      if (button.dataset.courseAction === "grade") {
        await showCourseSubmissions(client, course, assignments, students);
        gradeModal.showModal();
        return;
      }
      const isEditingAssignment = button.dataset.courseAction === "edit-assignment";
      const editingAssignment = isEditingAssignment
        ? assignments.find((item) => item.id === button.dataset.assignmentId && item.course_id === course.id)
        : null;
      if (isEditingAssignment && !editingAssignment) return;
      const isMaterial = button.dataset.courseAction === "material";
      if (title) title.textContent = isMaterial ? `Subir material · ${course.title}`
        : isEditingAssignment ? `Editar módulo · ${course.title}` : `Crear evaluación · ${course.title}`;
      form.replaceChildren();
      form.dataset.action = isMaterial ? "material" : isEditingAssignment ? "edit-assignment" : "assignment";
      form.dataset.courseId = course.id;
      form.dataset.assignmentId = editingAssignment?.id || "";
      const addField = (labelText, name, type, placeholder) => {
        const id = `action-${name}`;
        const label = createIntranetItem("label", "", labelText);
        label.htmlFor = id;
        const input = document.createElement(type === "textarea" ? "textarea" : "input");
        input.id = id;
        input.name = name;
        if (type !== "textarea") input.type = type;
        if (placeholder) input.placeholder = placeholder;
        input.required = ["title", "file"].includes(name);
        form.append(label, input);
        return input;
      };
      const titleInput = addField(isMaterial ? "Nombre del material" : "Título del módulo / evaluación", "title", "text");
      const descriptionInput = addField(isMaterial ? "Descripción del material" : "Instrucciones y entregables", "description", "textarea");
      if (!isMaterial) descriptionInput.required = true;
      if (isMaterial) addField("Archivo de material (máximo 20 MB)", "file", "file");
      else {
        const dueInput = addField("Fecha límite", "due_at", "datetime-local");
        dueInput.required = true;
        const attachmentInput = addField("Archivo adjunto opcional (máximo 20 MB)", "attachment", "file");
        attachmentInput.accept = ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,image/*";
      }
      const weekLabel = createIntranetItem("label", "", "Semana del curso");
      const weekSelect = document.createElement("select");
      weekSelect.name = "course_week_id";
      weekSelect.required = true;
      weekSelect.append(new Option("Selecciona una semana", ""));
      courseWeeks.filter((week) => week.course_id === course.id).forEach((week) => {
        weekSelect.append(new Option(
          `Semana ${week.week_number}${week.is_active ? " · activa" : " · inactiva"}`,
          week.id
        ));
      });
      weekLabel.append(weekSelect);
      form.append(weekLabel);
      if (editingAssignment) {
        titleInput.value = editingAssignment.title;
        descriptionInput.value = editingAssignment.description || "";
        weekSelect.value = editingAssignment.course_week_id;
        if (editingAssignment.attachment_name) {
          form.append(createIntranetItem("p", "field-help", `Adjunto actual: ${editingAssignment.attachment_name}. Selecciona otro archivo para reemplazarlo.`));
        }
        const dueInput = form.querySelector('[name="due_at"]');
        if (dueInput instanceof HTMLInputElement && editingAssignment.due_at) {
          dueInput.value = new Date(editingAssignment.due_at).toISOString().slice(0, 16);
        }
      }
      const submit = createIntranetItem("button", "button button-submit",
        isMaterial ? "Publicar material →" : isEditingAssignment ? "Guardar cambios →" : "Crear módulo evaluable →");
      submit.type = "submit";
      form.append(submit, createIntranetItem("p", "form-status", ""));
      actionModal.showModal();
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const action = form.dataset.action;
    const courseId = form.dataset.courseId;
    const status = form.querySelector(".form-status");
    const submit = form.querySelector('button[type="submit"]');
    const titleValue = String(formData.get("title") || "").trim();
    const description = String(formData.get("description") || "").trim();
    if (!titleValue || (action !== "material" && !description)) {
      setMessage(status, "Completa el título, las instrucciones y los entregables.", "error");
      return;
    }
    if (submit instanceof HTMLButtonElement) submit.disabled = true;
    let uploadedKey = "";
    let previousAttachmentKey = "";
    try {
      const courseWeek = validateCourseWeek(formData, courseWeeks, courseId);
      if (action === "material") {
        const file = formData.get("file");
        if (!(file instanceof File) || !file.size) throw new Error("Selecciona el archivo del material.");
        if (file.size > 20 * 1024 * 1024) throw new Error("El archivo supera el límite de 20 MB.");
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const storagePath = `${courseId}/${user.id}/materials/${Date.now()}-${safeName}`;
        const { data: upload, error: uploadError } = await client.storage.from("course-files").upload(storagePath, file);
        if (uploadError) throw uploadError;
        uploadedKey = upload?.path || storagePath;
        if (!upload?.path) throw new Error("Supabase no devolvió la ruta del archivo cargado.");
        const { data: publicFile } = client.storage.from("course-files").getPublicUrl(uploadedKey);
        const { error } = await client.from("resources").insert([{
          course_id: courseId,
          title: titleValue,
          description,
          url: publicFile.publicUrl,
          file_key: uploadedKey,
          course_week_id: courseWeek.id,
          week_number: courseWeek.week_number
        }]);
        if (error) throw error;
        uploadedKey = "";
      } else {
        const dueValue = String(formData.get("due_at") || "");
        if (!dueValue) throw new Error("Indica la fecha límite de la actividad.");
        const dueAt = new Date(dueValue).toISOString();
        const editingAssignment = action === "edit-assignment"
          ? assignments.find((assignment) => assignment.id === form.dataset.assignmentId)
          : null;
        if (action === "edit-assignment" && !editingAssignment) throw new Error("No se encontró la actividad que quieres editar.");
        previousAttachmentKey = editingAssignment?.attachment_key || "";
        const attachmentFile = formData.get("attachment");
        if (attachmentFile instanceof File && attachmentFile.size) {
          if (attachmentFile.size > 20 * 1024 * 1024) throw new Error("El archivo adjunto supera el límite de 20 MB.");
          if (attachmentFile.name.trim().length > 255) throw new Error("El nombre del archivo adjunto no puede superar 255 caracteres.");
          const safeName = attachmentFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const storagePath = `${courseId}/${user.id}/materials/${Date.now()}-${safeName}`;
          const { data: upload, error: uploadError } = await client.storage.from("course-files").upload(storagePath, attachmentFile);
          if (uploadError) throw uploadError;
          uploadedKey = upload?.path || storagePath;
          if (!upload?.path) throw new Error("Supabase no devolvió la ruta del archivo cargado.");
        }
        const payload = {
          course_id: courseId,
          course_week_id: courseWeek.id,
          title: titleValue,
          description,
          due_at: dueAt,
          week_number: courseWeek.week_number,
          is_published: true,
          ...(uploadedKey ? {
            attachment_key: uploadedKey,
            attachment_name: attachmentFile.name
          } : action === "edit-assignment" ? {} : {
            attachment_key: null,
            attachment_name: null
          })
        };
        const result = action === "edit-assignment"
          ? await client.from("assignments").update(payload).eq("id", form.dataset.assignmentId).eq("course_id", courseId)
          : await client.from("assignments").insert([payload]);
        const { error } = result;
        if (error) throw error;
        const newAttachmentKey = uploadedKey;
        uploadedKey = "";
        if (previousAttachmentKey && newAttachmentKey && previousAttachmentKey !== newAttachmentKey) {
          const { error: cleanupError } = await client.storage.from("course-files").remove([previousAttachmentKey]);
          if (cleanupError) {
            setMessage(status, `La actividad se guardó, pero no se pudo retirar el adjunto anterior: ${getErrorMessage(cleanupError)}`, "error");
            window.setTimeout(() => window.location.reload(), 1600);
            return;
          }
        }
      }
      setMessage(status, "Cambios guardados correctamente.", "success");
      window.setTimeout(() => window.location.reload(), 700);
    } catch (error) {
      let message = `No se pudo guardar: ${getErrorMessage(error)}`;
      if (uploadedKey) {
        const { error: cleanupError } = await client.storage.from("course-files").remove([uploadedKey]);
        if (cleanupError) message += `. No se pudo retirar el archivo cargado: ${getErrorMessage(cleanupError)}`;
      }
      setMessage(status, message, "error");
    } finally {
      if (submit instanceof HTMLButtonElement) submit.disabled = false;
    }
  });

}

async function showCourseSubmissions(client, course, assignments, students) {
  const list = document.querySelector("[data-submission-list]");
  const status = document.querySelector("[data-grade-status]");
  if (!(list instanceof HTMLElement)) return;
  list.replaceChildren();
  setMessage(status, "Cargando entregas...", "");
  try {
    const { data, error } = await client.from("assignment_submissions")
      .select("id, assignment_id, student_id, file_name, file_key, grade, feedback, submitted_at")
      .eq("course_id", course.id)
      .order("submitted_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    const studentById = new Map(students.map((student) => [student.id, student]));
    const assignmentById = new Map(assignments.map((assignment) => [assignment.id, assignment]));
    if (!data?.length) {
      list.append(createIntranetItem("p", "course-empty", "Aún no se han enviado entregas para este curso."));
      setMessage(status, "", "");
      return;
    }
    data.forEach((submission) => {
      const review = createIntranetItem("article", "submission-review", "");
      const student = studentById.get(submission.student_id);
      const assignment = assignmentById.get(submission.assignment_id);
      review.append(
        createIntranetItem("strong", "", student?.full_name || "Alumno"),
        createIntranetItem("p", "", `${assignment?.title || "Evaluación"} · ${submission.file_name}`)
      );
      const fileButton = createIntranetItem("button", "", "Descargar entrega");
      fileButton.type = "button";
      fileButton.dataset.downloadKey = submission.file_key;
      fileButton.dataset.fileName = submission.file_name;
      review.append(fileButton);
      const gradeInput = document.createElement("input");
      gradeInput.type = "number";
      gradeInput.min = "0";
      gradeInput.max = "20";
      gradeInput.step = "0.5";
      gradeInput.value = submission.grade === null ? "" : String(submission.grade);
      gradeInput.setAttribute("aria-label", `Nota de ${student?.full_name || "alumno"} sobre 20`);
      const feedbackInput = document.createElement("input");
      feedbackInput.type = "text";
      feedbackInput.maxLength = 500;
      feedbackInput.value = submission.feedback || "";
      feedbackInput.placeholder = "Comentario opcional";
      feedbackInput.setAttribute("aria-label", "Comentario de retroalimentación");
      const saveButton = createIntranetItem("button", "", "Guardar nota");
      saveButton.type = "button";
      saveButton.addEventListener("click", async () => {
        const grade = Number(gradeInput.value);
        if (!gradeInput.value || grade < 0 || grade > 20) {
          setMessage(status, "Ingresa una calificación entre 0 y 20.", "error");
          return;
        }
        saveButton.disabled = true;
        try {
          const { error: updateError } = await client.from("assignment_submissions")
            .update({ grade, feedback: feedbackInput.value.trim() })
            .eq("id", submission.id);
          if (updateError) throw updateError;
          setMessage(status, "Calificación guardada.", "success");
        } catch (error) {
          setMessage(status, `No se pudo guardar la calificación: ${getErrorMessage(error)}`, "error");
        } finally {
          saveButton.disabled = false;
        }
      });
      review.append(gradeInput, feedbackInput, saveButton);
      list.append(review);
    });
    configurePrivateDownloads(client);
    setMessage(status, "", "");
  } catch (error) {
    setMessage(status, `No se pudieron cargar las entregas: ${getErrorMessage(error)}`, "error");
  }
}
