const SUPABASE_CDN = "https://esm.sh/@supabase/supabase-js@2.46.1";
const SUPABASE_FALLBACK_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.46.1/+esm";
const QUERY_TIMEOUT_MS = 9000;

export const CONFIG = window.LOKYDE_SUPABASE || {};
export const SUPABASE_READY =
  CONFIG.url &&
  CONFIG.anonKey &&
  !CONFIG.url.includes("YOUR-PROJECT") &&
  !CONFIG.anonKey.includes("YOUR_PUBLIC");

export const WEEKDAYS = [
  { value: 1, label: "Lundi" },
  { value: 2, label: "Mardi" },
  { value: 3, label: "Mercredi" },
  { value: 4, label: "Jeudi" },
  { value: 5, label: "Vendredi" },
  { value: 6, label: "Samedi" },
  { value: 0, label: "Dimanche" }
];

export const ROOM_TYPES = [
  "Salle de réunion",
  "Bureau partagé",
  "Salle de formation",
  "Auditorium",
  "Espace projet",
  "Studio visio"
];

export const state = {
  supabase: null,
  initError: null,
  sessionError: null,
  user: null,
  profile: null,
  memberships: [],
  activeOrg: null,
  equipment: [],
  deferredInstallPrompt: null,
  mobile: matchMedia("(max-width: 860px)").matches,
  standalone: matchMedia("(display-mode: standalone)").matches || window.navigator.standalone,
  theme: localStorage.getItem("lokyde_theme") || "system"
};

export async function initCore() {
  applyTheme();
  renderHeader();
  renderFooter();
  setupPwa();
  setupInstallPrompt();

  try {
    if (!isSecureTransport()) {
      state.initError = new Error("Lokyde doit être servi en HTTPS pour se connecter au back end.");
    } else if (SUPABASE_READY && !state.supabase) {
      let module;
      try {
        module = await withTimeout(import(SUPABASE_CDN), QUERY_TIMEOUT_MS, "Chargement du client Supabase trop long.");
      } catch {
        module = await withTimeout(import(SUPABASE_FALLBACK_CDN), QUERY_TIMEOUT_MS, "Chargement du client Supabase indisponible.");
      }
      state.supabase = module.createClient(CONFIG.url, CONFIG.anonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      state.supabase.auth.onAuthStateChange(async () => {
        await loadSession();
        renderHeader();
      });
    }
    await loadSession();
  } catch (error) {
    state.initError = error;
    notify("Connexion au service Lokyde impossible pour le moment.", "error");
  }

  renderHeader();
  bindCommonActions();
  refreshIcons();
}

export async function loadSession() {
  if (!state.supabase) return;
  try {
    state.sessionError = null;
    const {
      data: { session }
    } = await withTimeout(state.supabase.auth.getSession(), QUERY_TIMEOUT_MS, "Session Supabase indisponible.");
    state.user = session?.user || null;

    if (!state.user) {
      state.profile = null;
      state.memberships = [];
      state.activeOrg = null;
      state.equipment = [];
      return;
    }

    const profileResult = await withTimeout(
      state.supabase.from("profiles").select("*").eq("id", state.user.id).maybeSingle(),
      QUERY_TIMEOUT_MS,
      "Profil Supabase indisponible."
    );
    if (profileResult.error) throw profileResult.error;
    state.profile = profileResult.data || profileFromAuthUser(state.user);

    const membershipsResult = await withTimeout(
      state.supabase
        .from("organization_members")
        .select("id, role, status, joined_at, organization:organizations(*)")
        .eq("user_id", state.user.id)
        .eq("status", "active")
        .order("joined_at", { ascending: true }),
      QUERY_TIMEOUT_MS,
      "Adhésions Supabase indisponibles."
    );
    if (membershipsResult.error) throw membershipsResult.error;

    state.memberships = membershipsResult.data || [];
    const supervisorMembership = state.memberships.find((item) => item.role === "supervisor");
    state.activeOrg = supervisorMembership?.organization || state.memberships[0]?.organization || null;

    const equipmentResult = await withTimeout(
      state.supabase.from("equipment").select("id, name, icon").order("name", { ascending: true }),
      QUERY_TIMEOUT_MS,
      "Équipements Supabase indisponibles."
    );
    if (equipmentResult.error) throw equipmentResult.error;
    state.equipment = equipmentResult.data || [];
  } catch (error) {
    state.sessionError = error;
    state.profile = null;
    state.memberships = [];
    state.activeOrg = null;
    state.equipment = [];
    notify(error.message || "Session impossible à charger.", "error");
  }
}

function profileFromAuthUser(user) {
  const data = user.user_metadata || {};
  return {
    id: user.id,
    account_type: data.account_type || "member",
    email: user.email,
    first_name: data.first_name || "",
    last_name: data.last_name || "",
    preferences: {}
  };
}

export function renderHeader() {
  const header = document.querySelector("#site-header");
  if (!header) return;
  header.innerHTML = `
    <div class="header-inner">
      <a class="brand" href="./index.html" aria-label="Accueil Lokyde">
        <img src="./lokyde.png" alt="" />
        <span>Lokyde</span>
      </a>
      <button class="icon-button nav-toggle" type="button" aria-label="Ouvrir la navigation" title="Navigation" data-menu-toggle>
        <i data-lucide="menu"></i>
      </button>
      <nav class="nav-links" aria-label="Navigation principale">
        ${navLinks()}
      </nav>
      <button class="icon-button theme-toggle" type="button" data-theme-toggle aria-label="Changer le thème" title="Thème">
        <i data-lucide="${resolvedTheme() === "dark" ? "sun" : "moon"}"></i>
      </button>
    </div>
  `;
  refreshIcons();
}

function navLinks() {
  const page = pageName();
  const link = (href, label, icon, extra = "") => {
    const name = href.replace("./", "").replace(".html", "") || "index";
    const active = page === name || (page === "home" && name === "index");
    return `
      <a class="nav-link ${active ? "active" : ""} ${extra}" href="${href}" data-track="nav:${label}">
        <i data-lucide="${icon}"></i><span>${label}</span>
      </a>
    `;
  };

  if (!state.user) {
    return [
      link("./login.html", "Se connecter", "log-in"),
      link("./signup-supervisor.html", "Créer une organisation", "building-2"),
      link("./signup-member.html", "Créer un compte", "user-plus", "primary")
    ].join("");
  }

  if (currentRole() === "supervisor") {
    return [
      link("./supervisor-home.html", "Organisation", "layout-dashboard"),
      link("./supervisor-rooms.html", "Salles", "door-open"),
      link("./supervisor-members.html", "Membres", "users"),
      link("./supervisor-stats.html", "Statistiques", "chart-no-axes-combined"),
      link("./supervisor-settings.html", "Paramètres", "settings"),
      `<button class="nav-link nav-button" type="button" data-logout><i data-lucide="log-out"></i><span>Déconnexion</span></button>`
    ].join("");
  }

  return [
    link("./member-home.html", "Salles", "door-open"),
    link("./member-reservations.html", "Mes réservations", "calendar-check"),
    link("./member-profile.html", "Profil", "user-round"),
    `<button class="nav-link nav-button" type="button" data-logout><i data-lucide="log-out"></i><span>Déconnexion</span></button>`
  ].join("");
}

export function renderFooter() {
  const footer = document.querySelector("#site-footer");
  if (!footer) return;
  footer.innerHTML = `
    <div class="footer-inner">
      <a class="brand" href="./index.html">
        <img src="./lokyde.png" alt="" />
        <span>Lokyde</span>
      </a>
      <div class="footer-links" aria-label="Liens secondaires">
        <a href="./contact.html">Contact</a>
        <a href="./mentions-legales.html">Mentions légales</a>
        <a href="./confidentialite.html">Confidentialité</a>
        <a href="./cgu.html">CGU</a>
        <a href="./cookies.html">Cookies</a>
        <button type="button" data-open-consent>Préférences cookies</button>
      </div>
    </div>
  `;
}

function bindCommonActions() {
  document.addEventListener("click", async (event) => {
    const menuButton = event.target.closest("[data-menu-toggle]");
    if (menuButton) {
      document.querySelector("#site-header")?.classList.toggle("open");
      return;
    }

    if (event.target.closest(".nav-link[href]")) {
      document.querySelector("#site-header")?.classList.remove("open");
    }

    const logoutButton = event.target.closest("[data-logout]");
    if (logoutButton) {
      event.preventDefault();
      await logout();
      return;
    }

    const copyButton = event.target.closest("[data-copy-target]");
    if (copyButton) {
      const input = document.querySelector(`#${CSS.escape(copyButton.dataset.copyTarget)}`);
      copyText(input?.value || "");
    }

    const consentButton = event.target.closest("[data-open-consent]");
    if (consentButton) {
      window.dispatchEvent(new CustomEvent("lokyde:open-consent"));
    }

    const retryButton = event.target.closest("[data-retry]");
    if (retryButton) {
      window.location.reload();
    }

    const themeButton = event.target.closest("[data-theme-toggle]");
    if (themeButton) {
      cycleTheme();
      renderHeader();
      notify(`Thème ${state.theme === "system" ? "système" : state.theme === "dark" ? "sombre" : "clair"}.`);
    }
  });
}

export async function logout() {
  if (!state.supabase) return;
  const { error } = await state.supabase.auth.signOut();
  if (error) {
    notify(error.message, "error");
    return;
  }
  state.user = null;
  state.profile = null;
  state.memberships = [];
  state.activeOrg = null;
  notify("Déconnexion effectuée.");
  window.location.href = "./index.html";
}

export function currentRole() {
  return state.profile?.account_type || "member";
}

export function isSupervisor() {
  return currentRole() === "supervisor" && state.memberships.some((item) => item.role === "supervisor");
}

export function redirectForRole() {
  if (currentRole() === "supervisor") {
    window.location.href = "./supervisor-home.html";
    return;
  }
  window.location.href = state.memberships.length ? "./member-home.html" : "./join.html";
}

export function requireSupabase() {
  if (!requireSecureTransport()) return false;
  if (state.supabase) return true;
  notify("Configurez Supabase dans supabase-config.js avant d'utiliser cette action.", "error");
  return false;
}

export function isSecureTransport() {
  return location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
}

export function requireSecureTransport() {
  if (isSecureTransport()) return true;
  notify("Connexion bloquée : Lokyde doit être servi en HTTPS pour transmettre des données.", "error");
  return false;
}

export function transportNotice() {
  if (isSecureTransport()) return "";
  return `
    <div class="notice">
      <strong>Transmission non sécurisée</strong>
      <span>Cette page doit être servie en HTTPS avant toute connexion, inscription, contact ou collecte non essentielle.</span>
    </div>
  `;
}

export function safeLocalUrl(value, fallback = null) {
  if (!value) return fallback;
  try {
    const url = new URL(value, location.origin);
    if (url.origin !== location.origin) return fallback;
    if (!["http:", "https:"].includes(url.protocol)) return fallback;
    return `${url.pathname.split("/").pop() || "index.html"}${url.search}`;
  } catch {
    return fallback;
  }
}

export function requireAuth() {
  if (state.sessionError) {
    setApp(serviceUnavailableMarkup(state.sessionError));
    return false;
  }
  if (state.user) return true;
  window.location.href = `./login.html?next=${encodeURIComponent(currentRelativeUrl())}`;
  return false;
}

export function requireRole(role) {
  if (!requireAuth()) return false;
  if (role === "supervisor" && currentRole() === "supervisor") return true;
  if (role === "member" && currentRole() === "member") return true;
  setApp(forbiddenMarkup());
  return false;
}

export function currentRelativeUrl() {
  return `${location.pathname.split("/").pop() || "index.html"}${location.search}`;
}

export function pageName() {
  const explicit = document.body?.dataset.page;
  if (explicit) return explicit;
  const file = location.pathname.split("/").pop() || "index.html";
  return file.replace(".html", "") || "home";
}

export function getParam(name, fallback = "") {
  return new URLSearchParams(location.search).get(name) || fallback;
}

export function getAllParams(name) {
  return new URLSearchParams(location.search).getAll(name);
}

export function setApp(html) {
  const app = document.querySelector("#app");
  if (!app) return;
  app.innerHTML = html;
  refreshIcons();
}

export function serviceUnavailableMarkup(error = null) {
  return `
    <section class="form-layout">
      <div class="form-card form-grid">
        <div>
          <h1>Service indisponible</h1>
          <p>Lokyde n'a pas pu charger les données nécessaires. Vérifiez la connexion, la configuration Supabase et les règles RLS.</p>
        </div>
        ${error?.message ? `<div class="notice"><strong>Détail technique</strong><span>${esc(error.message)}</span></div>` : ""}
        <div class="cluster">
          <button class="button" type="button" data-retry><i data-lucide="refresh-cw"></i>Réessayer</button>
          <a class="button secondary" href="./index.html">Retour accueil</a>
        </div>
      </div>
    </section>
  `;
}

export function loadingMarkup(text = "Chargement de Lokyde...") {
  return `
    <section class="loading-screen" aria-live="polite">
      <img src="./lokyde.png" alt="" />
      <p>${esc(text)}</p>
    </section>
  `;
}

export function forbiddenMarkup() {
  return `
    <section class="form-layout">
      <div class="form-card">
        <h1>Accès non autorisé</h1>
        <p>Cet espace ne correspond pas au rôle associé à votre compte.</p>
      </div>
    </section>
  `;
}

export function notFoundMarkup(title = "Page introuvable", text = "La ressource demandée n'existe pas ou n'est plus disponible.") {
  return `
    <section class="form-layout">
      <div class="form-card form-grid">
        <h1>${esc(title)}</h1>
        <p>${esc(text)}</p>
        <a class="button" href="./index.html">Retour à l'accueil</a>
      </div>
    </section>
  `;
}

export function supabaseNotice() {
  if (state.initError) {
    return `
      <div class="notice">
        <strong>Service Supabase indisponible</strong>
        <span>${esc(state.initError.message || "Le client Supabase n'a pas pu être chargé.")}</span>
      </div>
    `;
  }
  return SUPABASE_READY
    ? ""
    : `
      <div class="notice">
        <strong>Configuration Supabase requise</strong>
        <span>Renseignez l'URL et la clé anon publique dans <code>supabase-config.js</code>, puis importez <code>schema.sql</code>.</span>
      </div>
    `;
}

export async function loadRoomsForOrg(organizationId) {
  const { data: rooms, error } = await state.supabase
    .from("rooms")
    .select("*")
    .eq("organization_id", organizationId)
    .order("name", { ascending: true });
  if (error) throw error;
  return hydrateRooms(rooms || []);
}

export async function loadRoomsForOrganizations(organizationIds) {
  if (!organizationIds.length) return [];
  const { data: rooms, error } = await state.supabase
    .from("rooms")
    .select("*")
    .in("organization_id", organizationIds)
    .order("name", { ascending: true });
  if (error) throw error;
  return hydrateRooms(rooms || []);
}

export async function loadRoom(roomId) {
  const { data: room, error } = await state.supabase.from("rooms").select("*").eq("id", roomId).maybeSingle();
  if (error) throw error;
  if (!room) return null;
  const [hydrated] = await hydrateRooms([room]);
  return hydrated;
}

export async function hydrateRooms(rooms) {
  const roomIds = rooms.map((room) => room.id);
  if (!roomIds.length) return rooms;

  const [{ data: hours, error: hoursError }, { data: equipmentRows, error: equipmentError }] = await Promise.all([
    state.supabase.from("room_opening_hours").select("*").in("room_id", roomIds),
    state.supabase.from("room_equipment").select("room_id, equipment:equipment(id, name, icon)").in("room_id", roomIds)
  ]);

  if (hoursError) throw hoursError;
  if (equipmentError) throw equipmentError;

  return rooms.map((room) => ({
    ...room,
    hours: (hours || []).filter((item) => item.room_id === room.id),
    equipment: (equipmentRows || [])
      .filter((item) => item.room_id === room.id)
      .map((item) => item.equipment)
      .filter(Boolean)
  }));
}

export async function loadReservationsForRooms(roomIds, dateValue) {
  if (!roomIds.length || !dateValue) return [];
  const start = new Date(`${dateValue}T00:00:00`);
  const end = addDays(start, 1);
  const { data, error } = await state.supabase
    .from("reservations")
    .select("*")
    .in("room_id", roomIds)
    .gte("start_at", start.toISOString())
    .lt("start_at", end.toISOString())
    .neq("status", "cancelled");
  if (error) throw error;
  return data || [];
}

export function readForm(form) {
  return new FormData(form);
}

export function samePasswords(form) {
  if (form.get("password") !== form.get("confirm_password")) {
    notify("Les mots de passe ne correspondent pas.", "error");
    return false;
  }
  return true;
}

export function setBusy(button, busy, label = "Traitement...") {
  if (!button) return;
  if (busy) {
    button.dataset.originalLabel = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<i data-lucide="loader-circle"></i>${esc(label)}`;
  } else {
    button.disabled = false;
    button.innerHTML = button.dataset.originalLabel || button.innerHTML;
  }
  refreshIcons();
}

export function readonlyCopyField(label, value, id) {
  return `
    <div class="field">
      <label for="${attr(id)}">${esc(label)}</label>
      <div class="field-inline">
        <input id="${attr(id)}" readonly value="${attr(value)}" />
        <button class="icon-button" type="button" data-copy-target="${attr(id)}" title="Copier" aria-label="Copier ${attr(label)}">
          <i data-lucide="copy"></i>
        </button>
      </div>
    </div>
  `;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    notify("Copié.");
  } catch {
    notify("Copie impossible depuis ce navigateur.", "error");
  }
}

export function notify(message, type = "success") {
  const root = document.querySelector("#toast-root");
  if (!root) return;
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  root.append(toast);
  setTimeout(() => toast.remove(), 4600);
}

export function refreshIcons() {
  if (window.lucide?.createIcons) window.lucide.createIcons();
}

export function withTimeout(promise, timeoutMs = QUERY_TIMEOUT_MS, message = "Opération trop longue.") {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function applyTheme() {
  document.documentElement.dataset.theme = resolvedTheme();
}

function resolvedTheme() {
  if (state.theme === "dark" || state.theme === "light") return state.theme;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function cycleTheme() {
  state.theme = state.theme === "system" ? "dark" : state.theme === "dark" ? "light" : "system";
  localStorage.setItem("lokyde_theme", state.theme);
  applyTheme();
}

export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function attr(value) {
  return esc(value);
}

export function emptyState(title, text) {
  return `
    <div class="empty-state">
      <h3>${esc(title)}</h3>
      <p>${esc(text)}</p>
    </div>
  `;
}

export function unique(values) {
  return [...new Set(values)].sort((a, b) => String(a).localeCompare(String(b)));
}

export function normalizeCode(value) {
  return value ? String(value).trim().toUpperCase() : null;
}

export function todayInputValue() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

export function addDays(date, amount) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + amount);
  return copy;
}

export function startOfDay(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function startOfWeek(date) {
  const day = date.getDay() || 7;
  const copy = startOfDay(date);
  copy.setDate(copy.getDate() - day + 1);
  return copy;
}

export function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function toMinutes(value) {
  const [hours, minutes] = String(value).slice(0, 5).split(":").map(Number);
  return hours * 60 + minutes;
}

export function formatDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("fr-FR", { dateStyle: "medium" });
}

export function formatDateTime(value) {
  if (!value) return "";
  return new Date(value).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}

export function formatTime(value) {
  if (!value) return "";
  return new Date(value).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

export function describeHours(hours) {
  if (!hours?.length) return "Fermée";
  return hours
    .slice()
    .sort((a, b) => Number(a.weekday) - Number(b.weekday))
    .map((item) => {
      const day = WEEKDAYS.find((weekday) => weekday.value === Number(item.weekday));
      return `${day?.label.slice(0, 3) || ""} ${item.opens_at.slice(0, 5)}-${item.closes_at.slice(0, 5)}`;
    })
    .join(" · ");
}

export function setupPwa() {
  if (!("serviceWorker" in navigator)) return;
  const canRegister =
    location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
  if (!canRegister) return;
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

function setupInstallPrompt() {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    state.deferredInstallPrompt = event;
    if (state.mobile && !state.standalone) showInstallBanner();
  });
}

function showInstallBanner() {
  if (localStorage.getItem("lokyde_install_dismissed")) return;
  const wrapper = document.createElement("div");
  wrapper.className = "install-banner";
  wrapper.innerHTML = `
    <h2>Installer Lokyde</h2>
    <p>Ajoutez Lokyde à l'écran d'accueil pour une expérience mobile plus rapide.</p>
    <div class="cluster">
      <button class="button" type="button" data-install-now><i data-lucide="download"></i>Installer</button>
      <button class="button secondary" type="button" data-install-later>Plus tard</button>
    </div>
  `;
  document.body.append(wrapper);
  refreshIcons();
  wrapper.querySelector("[data-install-now]")?.addEventListener("click", async () => {
    await promptInstall();
    wrapper.remove();
  });
  wrapper.querySelector("[data-install-later]")?.addEventListener("click", () => {
    localStorage.setItem("lokyde_install_dismissed", "1");
    wrapper.remove();
  });
}

export async function promptInstall() {
  if (!state.deferredInstallPrompt) {
    notify("Utilisez le menu du navigateur pour installer Lokyde ou l'ajouter aux favoris.");
    return;
  }
  state.deferredInstallPrompt.prompt();
  await state.deferredInstallPrompt.userChoice;
  state.deferredInstallPrompt = null;
}

export function deviceInfo() {
  const ua = navigator.userAgent || "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Autre";
  const os = /Windows/i.test(ua)
    ? "Windows"
    : /Mac OS/i.test(ua)
      ? "macOS"
      : /Android/i.test(ua)
        ? "Android"
        : /iPhone|iPad/i.test(ua)
          ? "iOS"
          : /Linux/i.test(ua)
            ? "Linux"
            : "Autre";
  return {
    browser,
    os,
    user_agent: ua.slice(0, 500),
    device_type: matchMedia("(pointer: coarse)").matches || /Mobi|Android/i.test(ua) ? "mobile" : "desktop",
    viewport: { width: window.innerWidth, height: window.innerHeight },
    screen: { width: screen.width, height: screen.height, pixel_ratio: window.devicePixelRatio || 1 },
    touch: navigator.maxTouchPoints || 0,
    language: navigator.language || "",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
    connection: navigator.connection
      ? {
          effective_type: navigator.connection.effectiveType,
          downlink: navigator.connection.downlink,
          save_data: navigator.connection.saveData
        }
      : null
  };
}
