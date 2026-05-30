import { deviceInfo, isSecureTransport, notify, state } from "./core.js";

const CONSENT_KEY = "lokyde_consent_v2";
const SESSION_KEY = "lokyde_analytics_session";
const EVENT_QUEUE_KEY = "lokyde_analytics_queue";

const DEFAULT_CONSENT = {
  essential: true,
  audience: false,
  journey: false,
  device: false,
  location: false
};

let initialized = false;

export function initConsent() {
  if (initialized) return;
  initialized = true;
  window.addEventListener("lokyde:open-consent", () => openConsentDetails());
  if (!getConsent()) renderConsentBanner();
  bindInteractionTracking();
  flushQueue();
}

export function getConsent() {
  try {
    const value = JSON.parse(localStorage.getItem(CONSENT_KEY));
    return value?.essential ? { ...DEFAULT_CONSENT, ...value } : null;
  } catch {
    return null;
  }
}

export function hasAnyAnalyticsConsent() {
  const consent = getConsent();
  return Boolean(consent?.audience || consent?.journey || consent?.device || consent?.location);
}

export async function trackPageView(extra = {}) {
  const consent = getConsent();
  if (!isSecureTransport()) return;
  if (!consent?.audience && !consent?.device && !consent?.location) return;

  const previousPath = consent.journey ? sessionStorage.getItem("lokyde_previous_path") : null;
  const metadata = { ...extra };

  if (consent.audience) {
    metadata.referrer = document.referrer || "";
    metadata.url = location.href;
    metadata.search = location.search;
  }

  if (consent.device) metadata.device = deviceInfo();
  if (consent.location) metadata.location = await locationInfo();

  const technicalOnly = !consent.audience;
  const eventType = consent.audience ? "page_view" : consent.location ? "location_update" : "device_snapshot";
  await recordEvent(eventType, metadata, previousPath, {
    pagePath: technicalOnly ? "/collecte-technique" : null,
    pageTitle: technicalOnly ? "Collecte technique consentie" : null
  });

  if (consent.journey) {
    sessionStorage.setItem("lokyde_previous_path", location.pathname + location.search);
  }
}

export async function trackInteraction(name, metadata = {}) {
  const consent = getConsent();
  if (!isSecureTransport()) return;
  if (!consent?.journey) return;
  await recordEvent("interaction", { name, ...metadata }, location.pathname + location.search);
}

async function recordEvent(eventType, metadata = {}, previousPath = null, options = {}) {
  if (!state.supabase || !hasAnyAnalyticsConsent()) {
    queueEvent(eventType, metadata, previousPath, options);
    return;
  }

  const payload = {
    p_session_key: getSessionKey(),
    p_event_type: eventType,
    p_page_path: options.pagePath || location.pathname + location.search,
    p_page_title: options.pageTitle || document.title,
    p_previous_path: previousPath,
    p_metadata: sanitizeMetadata(metadata),
    p_consent_snapshot: consentSnapshot()
  };

  const { error } = await state.supabase.rpc("record_analytics_event", payload);
  if (error) {
    queueEvent(eventType, metadata, previousPath, options);
  }
}

function queueEvent(eventType, metadata, previousPath, options = {}) {
  if (!hasAnyAnalyticsConsent()) return;
  const queue = readQueue();
  queue.push({
    eventType,
    metadata: sanitizeMetadata(metadata),
    previousPath,
    queuedAt: new Date().toISOString(),
    path: options.pagePath || location.pathname + location.search,
    title: options.pageTitle || document.title
  });
  sessionStorage.setItem(EVENT_QUEUE_KEY, JSON.stringify(queue.slice(-30)));
}

async function flushQueue() {
  if (!state.supabase || !hasAnyAnalyticsConsent()) return;
  const queue = readQueue();
  if (!queue.length) return;
  sessionStorage.removeItem(EVENT_QUEUE_KEY);
  for (const item of queue) {
    await state.supabase.rpc("record_analytics_event", {
      p_session_key: getSessionKey(),
      p_event_type: item.eventType,
      p_page_path: item.path,
      p_page_title: item.title,
      p_previous_path: item.previousPath,
      p_metadata: sanitizeMetadata({ ...item.metadata, queued_at: item.queuedAt }),
      p_consent_snapshot: consentSnapshot()
    });
  }
}

function readQueue() {
  try {
    return JSON.parse(sessionStorage.getItem(EVENT_QUEUE_KEY)) || [];
  } catch {
    return [];
  }
}

function consentSnapshot() {
  const consent = getConsent() || DEFAULT_CONSENT;
  return {
    essential: true,
    audience: Boolean(consent.audience),
    journey: Boolean(consent.journey),
    device: Boolean(consent.device),
    location: Boolean(consent.location),
    updated_at: consent.updated_at || null,
    version: "2026-05-30"
  };
}

function getSessionKey() {
  let key = sessionStorage.getItem(SESSION_KEY);
  if (!key) {
    key = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, key);
  }
  return key;
}

function sanitizeMetadata(metadata) {
  return JSON.parse(JSON.stringify(metadata || {}, (_, value) => {
    if (typeof value === "string") return value.slice(0, 1000);
    return value;
  }));
}

async function locationInfo() {
  const base = {
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
    locale: navigator.language || ""
  };

  if (!navigator.geolocation) return base;

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          ...base,
          approximate_latitude: roundCoordinate(position.coords.latitude),
          approximate_longitude: roundCoordinate(position.coords.longitude),
          accuracy_meters: Math.round(position.coords.accuracy || 0)
        });
      },
      () => resolve(base),
      { maximumAge: 24 * 60 * 60 * 1000, timeout: 2500, enableHighAccuracy: false }
    );
  });
}

function roundCoordinate(value) {
  return Math.round(Number(value) * 100) / 100;
}

function renderConsentBanner() {
  const root = document.querySelector("#consent-root");
  if (!root) return;
  root.innerHTML = `
    <section class="cookie-banner" role="dialog" aria-label="Consentement aux données">
      <div>
        <h2>Confidentialité et mesure d'usage</h2>
        <p>
          Lokyde utilise des éléments essentiels au fonctionnement du service. Avec votre accord,
          nous collectons des données d'analyse d'audience internes : pages visitées, parcours,
          interactions principales, type d'appareil, navigateur, langue, fuseau horaire et localisation approximative
          si vous l'autorisez. Ces informations ne seront jamais vendues, cédées ni communiquées
          en dehors de l'analyse de l'audience de Lokyde.
        </p>
      </div>
      <div class="cluster">
        <button class="button" type="button" data-consent-accept>Tout accepter</button>
        <button class="button secondary" type="button" data-consent-reject>Refuser les cookies non essentiels</button>
        <button class="button ghost" type="button" data-consent-details>Voir les détails</button>
      </div>
    </section>
  `;
  root.querySelector("[data-consent-accept]")?.addEventListener("click", () => saveConsent({
    audience: true,
    journey: true,
    device: true,
    location: true
  }));
  root.querySelector("[data-consent-reject]")?.addEventListener("click", () => saveConsent(DEFAULT_CONSENT));
  root.querySelector("[data-consent-details]")?.addEventListener("click", openConsentDetails);
}

function openConsentDetails() {
  const root = document.querySelector("#consent-root");
  if (!root) return;
  const consent = getConsent() || DEFAULT_CONSENT;
  root.innerHTML = `
    <div class="modal-backdrop" role="presentation">
      <form class="modal form-grid" id="consent-details-form" role="dialog" aria-label="Détails du consentement">
        <div>
          <h2>Préférences de collecte</h2>
          <p class="meta">
            Les données non essentielles sont collectées uniquement pour les catégories acceptées.
            Elles ne sont jamais vendues, cédées, communiquées à des tiers pour publicité, ni utilisées
            en dehors de l'analyse de l'audience et de l'amélioration de Lokyde.
          </p>
        </div>
        <label class="check-pill disabled">
          <input type="checkbox" checked disabled />
          <span><strong>Essentiel</strong> - session, sécurité, préférences et fonctionnement de la PWA.</span>
        </label>
        ${consentRow("audience", "Mesure d'audience", "Pages visitées, date, titre de page, URL interne, page précédente et source de navigation.")}
        ${consentRow("journey", "Parcours utilisateur", "Enchaînement des pages, clics sur les actions principales et soumissions de formulaires importantes.")}
        ${consentRow("device", "Informations appareil", "Type d'appareil, navigateur, système, dimensions d'écran, densité de pixels, langue, fuseau horaire et type de connexion si disponible.")}
        ${consentRow("location", "Localisation approximative", "Fuseau horaire, langue et coordonnées arrondies à environ 1 km seulement si votre navigateur donne l'autorisation.")}
        <div class="cluster">
          <button class="button" type="submit">Enregistrer</button>
          <button class="button secondary" type="button" data-consent-close>Fermer</button>
        </div>
      </form>
    </div>
  `;

  root.querySelector("#consent-details-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    saveConsent({
      audience: Boolean(form.get("audience")),
      journey: Boolean(form.get("journey")),
      device: Boolean(form.get("device")),
      location: Boolean(form.get("location"))
    });
  });
  root.querySelector("[data-consent-close]")?.addEventListener("click", () => {
    root.innerHTML = getConsent() ? "" : root.innerHTML;
    if (!getConsent()) renderConsentBanner();
  });
}

function consentRow(name, title, text) {
  const consent = getConsent() || DEFAULT_CONSENT;
  return `
    <label class="check-pill consent-row">
      <input type="checkbox" name="${name}" ${consent[name] ? "checked" : ""} />
      <span><strong>${title}</strong> - ${text}</span>
    </label>
  `;
}

function saveConsent(value) {
  const consent = {
    ...DEFAULT_CONSENT,
    ...value,
    essential: true,
    updated_at: new Date().toISOString()
  };
  localStorage.setItem(CONSENT_KEY, JSON.stringify(consent));
  const root = document.querySelector("#consent-root");
  if (root) root.innerHTML = "";
  if (!hasAnyAnalyticsConsent()) {
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(EVENT_QUEUE_KEY);
    sessionStorage.removeItem("lokyde_previous_path");
  }
  notify("Préférences enregistrées.");
  if (isSecureTransport()) trackPageView({ consent_changed: true });
}

function bindInteractionTracking() {
  document.addEventListener("click", (event) => {
    const target = event.target.closest("[data-track]");
    if (!target) return;
    trackInteraction(target.dataset.track, {
      tag: target.tagName,
      text: (target.textContent || "").trim().slice(0, 140)
    });
  });
}
