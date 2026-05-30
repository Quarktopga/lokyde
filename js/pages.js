import {
  ROOM_TYPES,
  WEEKDAYS,
  addDays,
  attr,
  describeHours,
  emptyState,
  esc,
  formatDate,
  formatDateTime,
  formatTime,
  getAllParams,
  getParam,
  initCore,
  loadReservationsForRooms,
  loadSession,
  loadRoom,
  loadRoomsForOrg,
  loadRoomsForOrganizations,
  loadingMarkup,
  normalizeCode,
  notFoundMarkup,
  notify,
  readonlyCopyField,
  redirectForRole,
  refreshIcons,
  requireRole,
  requireSecureTransport,
  requireSupabase,
  safeLocalUrl,
  sameDay,
  samePasswords,
  setApp,
  setBusy,
  serviceUnavailableMarkup,
  startOfDay,
  startOfWeek,
  state,
  supabaseNotice,
  todayInputValue,
  toMinutes,
  transportNotice,
  unique
} from "./core.js";
import { initConsent, trackInteraction, trackPageView } from "./analytics.js";

main();

async function main() {
  try {
    setApp(loadingMarkup());
    await initCore();
    initConsent();
    await renderPage(document.body.dataset.page || "home");
    await trackPageView({ page: document.body.dataset.page || "home" });
  } catch (error) {
    console.error(error);
    setApp(`
      <section class="form-layout">
        <div class="form-card form-grid">
          <h1>Erreur</h1>
          <p>${esc(error.message || "Une erreur est survenue.")}</p>
          <button class="button" type="button" data-retry><i data-lucide="refresh-cw"></i>Réessayer</button>
        </div>
      </section>
    `);
    document.querySelector("[data-retry]")?.addEventListener("click", () => location.reload());
  }
}

async function renderPage(page) {
  const handlers = {
    home: renderHome,
    login: renderLogin,
    "signup-member": renderSignupMember,
    "signup-supervisor": renderSignupSupervisor,
    join: renderJoin,
    "supervisor-home": renderSupervisorHome,
    "supervisor-settings": renderSupervisorSettings,
    "supervisor-rooms": renderSupervisorRooms,
    "supervisor-room-form": renderSupervisorRoomForm,
    "supervisor-members": renderSupervisorMembers,
    "supervisor-stats": renderSupervisorStats,
    "member-home": renderMemberHome,
    room: renderRoomDetail,
    "member-reservations": renderMemberReservations,
    "member-profile": renderMemberProfile,
    contact: renderContact,
    "mentions-legales": () => renderLegal("mentions"),
    confidentialite: () => renderLegal("privacy"),
    cgu: () => renderLegal("terms"),
    cookies: () => renderLegal("cookies")
  };

  const handler = handlers[page] || (() => setApp(notFoundMarkup()));
  await handler();
  refreshIcons();
}

function renderHome() {
  setApp(`
    <section class="hero">
      <div class="hero-copy">
        <span class="eyebrow"><i data-lucide="sparkles"></i> Réserver, organiser, optimiser</span>
        <h1>Lokyde</h1>
        <p>
          La plateforme premium pour gérer les salles, les membres et les réservations d'une organisation
          avec un front statique, rapide, responsive et sécurisé par Supabase.
        </p>
        <div class="hero-actions">
          <a class="button" href="./signup-member.html" data-track="cta:create-member"><i data-lucide="user-plus"></i>Créer un compte</a>
          <a class="button secondary" href="./signup-supervisor.html" data-track="cta:create-organization"><i data-lucide="building-2"></i>Créer une organisation</a>
          <a class="button ghost" href="./login.html" data-track="cta:login">Se connecter</a>
        </div>
        <p class="hint">Le bouton "Créer un compte" ouvre le parcours membre. La création d'organisation ouvre directement le compte superviseur.</p>
      </div>
      <aside class="hero-panel" aria-label="Aperçu produit Lokyde">
        <div class="hero-dashboard">
          <div class="metric-row">
            <div class="hero-card"><strong>87%</strong><span>occupation cette semaine</span></div>
            <div class="hero-card"><strong>24</strong><span>réservations aujourd'hui</span></div>
            <div class="hero-card"><strong>6</strong><span>salles prioritaires</span></div>
          </div>
          <div class="hero-card">
            <div class="timeline">
              <div class="timeline-item"><strong>09:00</strong><div class="timeline-bar"></div><span>Studio visio</span></div>
              <div class="timeline-item"><strong>11:30</strong><div class="timeline-bar"></div><span>Formation A</span></div>
              <div class="timeline-item"><strong>15:00</strong><div class="timeline-bar"></div><span>Salle conseil</span></div>
            </div>
          </div>
          <div class="hero-card">
            <strong>Recherche intelligente</strong>
            <p>Disponibilité, capacité, étage et équipements sont combinés pour classer les meilleures salles.</p>
          </div>
        </div>
      </aside>
    </section>
    <section class="section">
      <div class="section-title">
        <h2>Une page réelle pour chaque usage</h2>
        <p>Les rechargements restent stables : connexion, salles, réservations, paramètres et pages légales disposent chacune de leur fichier HTML.</p>
      </div>
      <div class="section-grid">
        <article class="card"><h3>Superviseurs</h3><p>Organisation privée par défaut, code d'adhésion, salles, membres, statistiques et paramètres sensibles.</p></article>
        <article class="card"><h3>Membres</h3><p>Catalogue filtrable, fiches de salles, disponibilité interactive et réservations annulables.</p></article>
        <article class="card"><h3>Données internes</h3><p>Consentement granulaire, collectes Supabase maison et tableau de bord séparé pour suivre l'usage.</p></article>
      </div>
    </section>
    <section class="section compact">
      <div class="card desktop-shortcut">
        <i data-lucide="smartphone"></i>
        <div>
          <h2>Mobile et PWA</h2>
          <p>Lokyde adapte la navigation aux petits écrans et peut s'installer comme application progressive.</p>
        </div>
        <a class="button secondary" href="./contact.html">Contacter Lokyde</a>
      </div>
    </section>
  `);
}

function renderLogin() {
  setApp(`
    <section class="form-layout">
      <form class="form-card form-grid" id="login-form">
        <div>
          <h1>Connexion</h1>
          <p>Choisissez votre espace attendu, puis connectez-vous. Lokyde vérifie ensuite votre rôle réel côté Supabase.</p>
        </div>
        ${transportNotice()}
        <div class="role-choice" aria-label="Type d'espace">
          <button class="role-card selected" type="button" data-login-space="member">
            <i data-lucide="user-round"></i>
            <span><strong>Membre</strong><small>Réserver une salle et suivre mes créneaux.</small></span>
          </button>
          <button class="role-card" type="button" data-login-space="supervisor">
            <i data-lucide="building-2"></i>
            <span><strong>Superviseur</strong><small>Gérer l'organisation, les salles et les membres.</small></span>
          </button>
        </div>
        ${supabaseNotice()}
        <div class="field">
          <label for="email">Courriel</label>
          <input id="email" name="email" type="email" autocomplete="email" required />
        </div>
        <div class="field">
          <label for="password">Mot de passe</label>
          <input id="password" name="password" type="password" autocomplete="current-password" required />
        </div>
        <button class="button full" type="submit"><i data-lucide="log-in"></i>Se connecter</button>
        <p class="hint">Pas encore membre ? <a href="./signup-member.html">Créer un compte</a>. Vous gérez une organisation ? <a href="./signup-supervisor.html">Créer une organisation</a>.</p>
      </form>
    </section>
  `);

  document.querySelectorAll("[data-login-space]").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-login-space]").forEach((item) => item.classList.remove("selected"));
      button.classList.add("selected");
    });
  });

  document.querySelector("#login-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!requireSupabase()) return;
    if (!requireSecureTransport()) return;
    const button = event.submitter;
    setBusy(button, true, "Connexion...");
    const form = new FormData(event.currentTarget);
    const { error } = await state.supabase.auth.signInWithPassword({
      email: form.get("email"),
      password: form.get("password")
    });
    setBusy(button, false);
    if (error) {
      notify(error.message, "error");
      return;
    }
    await trackInteraction("auth:login");
    const next = safeLocalUrl(getParam("next"));
    if (next) {
      location.href = next;
      return;
    }
    await loadSession();
    if (state.sessionError) {
      setApp(serviceUnavailableMarkup(state.sessionError));
      return;
    }
    redirectForRole();
  });
}

function renderSignupMember() {
  setApp(`
    <section class="form-layout">
      <form class="form-card form-grid" id="member-signup-form">
        <div>
          <h1>Créer un compte membre</h1>
          <p>Créez votre profil, puis rejoignez une organisation avec son identifiant et son code si elle est privée.</p>
        </div>
        ${transportNotice()}
        ${supabaseNotice()}
        <div class="two-columns">
          <div class="field"><label for="first_name">Prénom</label><input id="first_name" name="first_name" autocomplete="given-name" required /></div>
          <div class="field"><label for="last_name">Nom</label><input id="last_name" name="last_name" autocomplete="family-name" required /></div>
        </div>
        <div class="field"><label for="email">Courriel</label><input id="email" name="email" type="email" autocomplete="email" required /></div>
        <div class="two-columns">
          <div class="field"><label for="password">Mot de passe</label><input id="password" name="password" type="password" autocomplete="new-password" minlength="8" required /></div>
          <div class="field"><label for="confirm_password">Confirmation</label><input id="confirm_password" name="confirm_password" type="password" autocomplete="new-password" minlength="8" required /></div>
        </div>
        <button class="button full" type="submit"><i data-lucide="user-plus"></i>Créer mon compte</button>
        <p class="hint">Vous administrez une équipe ? <a href="./signup-supervisor.html">Créer une organisation</a>.</p>
      </form>
    </section>
  `);

  document.querySelector("#member-signup-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!requireSupabase()) return;
    if (!requireSecureTransport()) return;
    const button = event.submitter;
    const form = new FormData(event.currentTarget);
    if (!samePasswords(form)) return;
    setBusy(button, true, "Création...");
    const { data, error } = await state.supabase.auth.signUp({
      email: form.get("email"),
      password: form.get("password"),
      options: {
        data: {
          account_type: "member",
          first_name: form.get("first_name"),
          last_name: form.get("last_name")
        }
      }
    });
    setBusy(button, false);
    if (error) {
      notify(error.message, "error");
      return;
    }
    notify("Compte créé. Vous pouvez maintenant rejoindre une organisation.");
    location.href = data.session ? "./join.html" : "./login.html";
  });
}

function renderSignupSupervisor() {
  setApp(`
    <section class="form-layout">
      <form class="form-card form-grid" id="supervisor-signup-form">
        <div>
          <h1>Créer une organisation</h1>
          <p>Votre compte superviseur crée automatiquement une organisation privée et un code d'adhésion.</p>
        </div>
        ${transportNotice()}
        ${supabaseNotice()}
        <div class="field"><label for="organization_name">Nom de l'organisation</label><input id="organization_name" name="organization_name" autocomplete="organization" required /></div>
        <div class="field"><label for="email">Courriel superviseur</label><input id="email" name="email" type="email" autocomplete="email" required /></div>
        <div class="two-columns">
          <div class="field"><label for="password">Mot de passe</label><input id="password" name="password" type="password" autocomplete="new-password" minlength="8" required /></div>
          <div class="field"><label for="confirm_password">Confirmation</label><input id="confirm_password" name="confirm_password" type="password" autocomplete="new-password" minlength="8" required /></div>
        </div>
        <button class="button full" type="submit"><i data-lucide="building-2"></i>Créer l'organisation</button>
        <p class="hint">Vous souhaitez seulement réserver ? <a href="./signup-member.html">Créer un compte membre</a>.</p>
      </form>
    </section>
  `);

  document.querySelector("#supervisor-signup-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!requireSupabase()) return;
    if (!requireSecureTransport()) return;
    const button = event.submitter;
    const form = new FormData(event.currentTarget);
    if (!samePasswords(form)) return;
    setBusy(button, true, "Création...");
    const { data, error } = await state.supabase.auth.signUp({
      email: form.get("email"),
      password: form.get("password"),
      options: {
        data: {
          account_type: "supervisor",
          organization_name: form.get("organization_name")
        }
      }
    });
    setBusy(button, false);
    if (error) {
      notify(error.message, "error");
      return;
    }
    notify("Organisation créée. Votre espace superviseur est prêt.");
    location.href = data.session ? "./supervisor-home.html" : "./login.html";
  });
}

function renderJoin() {
  if (!requireRole("member")) return;
  setApp(`
    <section class="form-layout">
      <form class="form-card form-grid" id="join-form">
        <div>
          <h1>Rejoindre une organisation</h1>
          <p>Renseignez l'identifiant communiqué par votre superviseur. Un code est demandé uniquement pour une organisation privée.</p>
        </div>
        <div class="field"><label for="organization_id">Identifiant de l'organisation</label><input id="organization_id" name="organization_id" value="${attr(getParam("org"))}" required /></div>
        <div class="field"><label for="join_code">Code d'adhésion</label><input id="join_code" name="join_code" value="${attr(getParam("code"))}" maxlength="5" /></div>
        <button class="button full" type="submit"><i data-lucide="door-open"></i>Rejoindre</button>
      </form>
    </section>
  `);
  document.querySelector("#join-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.submitter;
    const form = new FormData(event.currentTarget);
    setBusy(button, true, "Adhésion...");
    const { error } = await state.supabase.rpc("join_organization", {
      p_organization_id: form.get("organization_id"),
      p_join_code: normalizeCode(form.get("join_code"))
    });
    setBusy(button, false);
    if (error) {
      notify(error.message, "error");
      return;
    }
    notify("Organisation rejointe.");
    location.href = "./member-home.html";
  });
}

async function renderSupervisorHome() {
  if (!requireRole("supervisor")) return;
  const org = state.activeOrg;
  if (!org) {
    setApp(notFoundMarkup("Aucune organisation", "Votre compte superviseur n'est rattaché à aucune organisation."));
    return;
  }

  setApp(`
    <section class="wide-layout">
      <div class="page-title">
        <span class="eyebrow"><i data-lucide="building-2"></i> Espace superviseur</span>
        <h1>${esc(org.name)}</h1>
        <p>Gardez l'identité et l'accès de votre organisation sous contrôle.</p>
      </div>
      <div class="split-view">
        <form class="form-card form-grid" id="organization-quick-form">
          <h2>Organisation</h2>
          <div class="field"><label for="org_name">Nom visible</label><input id="org_name" name="name" value="${attr(org.name)}" required /></div>
          <div class="field">
            <label for="org_visibility">Statut</label>
            <select id="org_visibility" name="visibility">
              <option value="private" ${org.visibility === "private" ? "selected" : ""}>Privée</option>
              <option value="public" ${org.visibility === "public" ? "selected" : ""}>Publique</option>
            </select>
          </div>
          <button class="button" type="submit"><i data-lucide="save"></i>Enregistrer</button>
        </form>
        <aside class="card side-panel form-grid">
          <h2>Accès</h2>
          ${readonlyCopyField("Identifiant", org.id, "copy-org-id")}
          ${
            org.visibility === "private"
              ? readonlyCopyField("Code d'adhésion", org.join_code || "", "copy-join-code")
              : `<div class="notice"><strong>Organisation publique</strong><span>Aucun code n'est nécessaire.</span></div>`
          }
          <a class="button secondary" href="./supervisor-settings.html"><i data-lucide="settings"></i>Paramètres complets</a>
        </aside>
      </div>
    </section>
  `);
  bindOrganizationForm("#organization-quick-form");
}

async function renderSupervisorSettings() {
  if (!requireRole("supervisor")) return;
  const org = state.activeOrg;
  if (!org) {
    setApp(notFoundMarkup("Aucune organisation", "Votre compte superviseur n'est rattaché à aucune organisation."));
    return;
  }
  setApp(`
    <section class="wide-layout">
      <div class="page-title"><h1>Paramètres</h1><p>Modifiez les informations principales et gérez les actions sensibles.</p></div>
      <div class="split-view">
        <form class="form-card form-grid" id="organization-settings-form">
          <h2>Informations</h2>
          <div class="field"><label for="settings_org_name">Nom</label><input id="settings_org_name" name="name" value="${attr(org.name)}" required /></div>
          <div class="field">
            <label for="settings_visibility">Statut</label>
            <select id="settings_visibility" name="visibility">
              <option value="private" ${org.visibility === "private" ? "selected" : ""}>Privée</option>
              <option value="public" ${org.visibility === "public" ? "selected" : ""}>Publique</option>
            </select>
          </div>
          ${readonlyCopyField("Identifiant", org.id, "copy-org-id-settings")}
          ${readonlyCopyField("Code d'adhésion", org.join_code || "Aucun code en mode public", "copy-join-code-settings")}
          <button class="button" type="submit"><i data-lucide="save"></i>Enregistrer</button>
        </form>
        <aside class="form-card form-grid danger-zone">
          <h2>Zone de danger</h2>
          <p>La suppression retire l'organisation, ses salles, ses adhésions et ses réservations.</p>
          <div class="field"><label for="confirm_delete">Tapez le nom de l'organisation</label><input id="confirm_delete" placeholder="${attr(org.name)}" /></div>
          <button class="button danger" type="button" id="delete-organization"><i data-lucide="trash-2"></i>Supprimer</button>
          <button class="button secondary" type="button" data-logout><i data-lucide="log-out"></i>Se déconnecter</button>
        </aside>
      </div>
    </section>
  `);
  bindOrganizationForm("#organization-settings-form");
  document.querySelector("#delete-organization")?.addEventListener("click", deleteOrganization);
}

function bindOrganizationForm(selector) {
  document.querySelector(selector)?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const button = event.submitter;
    setBusy(button, true, "Enregistrement...");
    const { error } = await state.supabase
      .from("organizations")
      .update({ name: form.get("name"), visibility: form.get("visibility") })
      .eq("id", state.activeOrg.id);
    setBusy(button, false);
    if (error) {
      notify(error.message, "error");
      return;
    }
    notify("Organisation mise à jour.");
    location.reload();
  });
}

async function deleteOrganization() {
  const org = state.activeOrg;
  const input = document.querySelector("#confirm_delete");
  if (input?.value !== org.name) {
    notify("Le nom saisi ne correspond pas.", "error");
    return;
  }
  if (!window.confirm("Supprimer définitivement cette organisation ?")) return;
  const { error } = await state.supabase.from("organizations").delete().eq("id", org.id);
  if (error) {
    notify(error.message, "error");
    return;
  }
  notify("Organisation supprimée.");
  location.href = "./index.html";
}

async function renderSupervisorRooms() {
  if (!requireRole("supervisor")) return;
  if (!state.activeOrg) {
    setApp(notFoundMarkup("Organisation en préparation", "Votre compte superviseur est connecté, mais l'organisation n'est pas encore disponible. Réessayez dans quelques secondes."));
    return;
  }
  const rooms = await loadRoomsForOrg(state.activeOrg.id);
  setApp(`
    <section class="wide-layout">
      <div class="page-title"><h1>Salles</h1><p>Créez et maintenez le catalogue disponible pour les membres.</p></div>
      <div class="toolbar">
        <div class="field search-box"><label for="room-search">Rechercher par nom</label><input id="room-search" placeholder="Salle conseil, studio..." /></div>
        <a class="button" href="./supervisor-room-form.html"><i data-lucide="plus"></i>Nouvelle salle</a>
      </div>
      <div class="data-list" id="rooms-list">
        ${rooms.length ? rooms.map(renderSupervisorRoomRow).join("") : emptyState("Aucune salle", "Ajoutez votre première salle pour commencer les réservations.")}
      </div>
    </section>
  `);
  document.querySelector("#room-search")?.addEventListener("input", (event) => {
    const query = event.target.value.trim().toLowerCase();
    document.querySelectorAll("[data-room-name]").forEach((row) => row.classList.toggle("hidden", !row.dataset.roomName.includes(query)));
  });
  document.querySelectorAll("[data-delete-room]").forEach((button) => {
    button.addEventListener("click", () => deleteRoom(button.dataset.deleteRoom));
  });
}

function renderSupervisorRoomRow(room) {
  return `
    <article class="room-row" data-room-name="${attr(room.name.toLowerCase())}">
      <div>
        <h3>${esc(room.name)}</h3>
        <p class="meta">${esc(room.building || "Bâtiment")} · étage ${esc(room.floor ?? "-")} · ${esc(room.capacity)} pers. · ${esc(room.room_type || "Type libre")}</p>
        <div class="tags">${room.equipment.map((item) => `<span class="tag">${esc(item.name)}</span>`).join("")}</div>
      </div>
      <div><span class="badge warn">${esc(describeHours(room.hours))}</span></div>
      <div class="cluster">
        <a class="icon-button" href="./supervisor-room-form.html?id=${attr(room.id)}" title="Modifier"><i data-lucide="pencil"></i></a>
        <button class="icon-button" type="button" data-delete-room="${attr(room.id)}" title="Supprimer"><i data-lucide="trash-2"></i></button>
      </div>
    </article>
  `;
}

async function renderSupervisorRoomForm() {
  if (!requireRole("supervisor")) return;
  if (!state.activeOrg) {
    setApp(notFoundMarkup("Organisation en préparation", "Votre compte superviseur est connecté, mais l'organisation n'est pas encore disponible."));
    return;
  }
  const roomId = getParam("id");
  const room = roomId ? await loadRoom(roomId) : null;
  const selectedEquipment = new Set((room?.equipment || []).map((item) => item.id));

  setApp(`
    <section class="wide-layout">
      <div class="page-title">
        <h1>${room ? "Modifier la salle" : "Nouvelle salle"}</h1>
        <p>Le bouton Enregistrer est relié directement au formulaire et affiche les erreurs Supabase si la base refuse l'opération.</p>
      </div>
      <form class="form-card form-grid" id="room-form">
        <div class="two-columns">
          <div class="field"><label for="name">Nom</label><input id="name" name="name" value="${attr(room?.name || "")}" required /></div>
          <div class="field">
            <label for="room_type">Type</label>
            <select id="room_type" name="room_type">${ROOM_TYPES.map((type) => `<option value="${attr(type)}" ${room?.room_type === type ? "selected" : ""}>${esc(type)}</option>`).join("")}</select>
          </div>
        </div>
        <div class="three-columns">
          <div class="field"><label for="building">Bâtiment</label><input id="building" name="building" value="${attr(room?.building || "")}" required /></div>
          <div class="field"><label for="floor">Étage</label><input id="floor" name="floor" type="number" value="${attr(room?.floor ?? 0)}" required /></div>
          <div class="field"><label for="capacity">Capacité</label><input id="capacity" name="capacity" type="number" min="1" value="${attr(room?.capacity ?? 8)}" required /></div>
        </div>
        <div class="field"><label for="description">Description</label><textarea id="description" name="description">${esc(room?.description || "")}</textarea></div>
        <div class="field"><label for="photo_url">Photo optionnelle</label><input id="photo_url" name="photo_url" type="url" value="${attr(room?.photo_url || "")}" placeholder="https://..." /></div>
        <div class="field">
          <span class="check-label">Équipements</span>
          <div class="checkbox-grid">
            ${state.equipment.map((item) => `
              <label class="check-pill">
                <input type="checkbox" name="equipment" value="${attr(item.id)}" ${selectedEquipment.has(item.id) ? "checked" : ""} />
                <span>${esc(item.name)}</span>
              </label>
            `).join("")}
          </div>
        </div>
        <div class="field">
          <span class="check-label">Horaires par jour</span>
          <div class="days-grid">${WEEKDAYS.map((day) => renderDayInputs(day, room?.hours || [])).join("")}</div>
        </div>
        <div class="cluster">
          <button class="button" type="submit"><i data-lucide="save"></i>Enregistrer</button>
          <a class="button secondary" href="./supervisor-rooms.html">Annuler</a>
        </div>
      </form>
    </section>
  `);
  document.querySelector("#room-form")?.addEventListener("submit", (event) => saveRoom(event, room?.id));
}

function renderDayInputs(day, hours) {
  const row = hours.find((item) => Number(item.weekday) === day.value);
  return `
    <div class="day-row">
      <strong>${day.label}</strong>
      <input type="time" name="open_${day.value}" value="${attr((row?.opens_at || "").slice(0, 5))}" aria-label="Ouverture ${day.label}" />
      <input type="time" name="close_${day.value}" value="${attr((row?.closes_at || "").slice(0, 5))}" aria-label="Fermeture ${day.label}" />
    </div>
  `;
}

async function saveRoom(event, roomId) {
  event.preventDefault();
  if (!requireSupabase()) return;
  const form = new FormData(event.currentTarget);
  const button = event.submitter;
  setBusy(button, true, "Enregistrement...");

  const payload = {
    organization_id: state.activeOrg.id,
    name: String(form.get("name") || "").trim(),
    building: String(form.get("building") || "").trim(),
    floor: Number(form.get("floor")),
    capacity: Number(form.get("capacity")),
    room_type: form.get("room_type"),
    description: form.get("description") || null,
    photo_url: form.get("photo_url") || null
  };

  const saved = roomId
    ? await state.supabase.from("rooms").update(payload).eq("id", roomId).select().single()
    : await state.supabase.from("rooms").insert(payload).select().single();

  if (saved.error) {
    setBusy(button, false);
    notify(saved.error.message, "error");
    return;
  }

  const room = saved.data;
  const equipment = form.getAll("equipment");
  let invalidDay = "";
  const hours = WEEKDAYS.flatMap((day) => {
    const opens = form.get(`open_${day.value}`);
    const closes = form.get(`close_${day.value}`);
    if (!opens && !closes) return [];
    if (!opens || !closes) {
      invalidDay = day.label;
      return [];
    }
    return [{ room_id: room.id, weekday: day.value, opens_at: opens, closes_at: closes }];
  });

  if (invalidDay) {
    setBusy(button, false);
    notify(`Horaire incomplet pour ${invalidDay}.`, "error");
    return;
  }

  const cleanEquipment = await state.supabase.from("room_equipment").delete().eq("room_id", room.id);
  const cleanHours = await state.supabase.from("room_opening_hours").delete().eq("room_id", room.id);
  if (cleanEquipment.error || cleanHours.error) {
    setBusy(button, false);
    notify(cleanEquipment.error?.message || cleanHours.error?.message, "error");
    return;
  }

  if (equipment.length) {
    const { error } = await state.supabase
      .from("room_equipment")
      .insert(equipment.map((equipmentId) => ({ room_id: room.id, equipment_id: equipmentId })));
    if (error) {
      setBusy(button, false);
      notify(error.message, "error");
      return;
    }
  }

  if (hours.length) {
    const { error } = await state.supabase.from("room_opening_hours").insert(hours);
    if (error) {
      setBusy(button, false);
      notify(error.message, "error");
      return;
    }
  }

  await trackInteraction("room:save", { room_id: room.id, editing: Boolean(roomId) });
  notify("Salle enregistrée.");
  location.href = "./supervisor-rooms.html";
}

async function deleteRoom(roomId) {
  if (!window.confirm("Supprimer cette salle et ses réservations associées ?")) return;
  const { error } = await state.supabase.from("rooms").delete().eq("id", roomId);
  if (error) {
    notify(error.message, "error");
    return;
  }
  notify("Salle supprimée.");
  location.reload();
}

async function renderSupervisorMembers() {
  if (!requireRole("supervisor")) return;
  if (!state.activeOrg) {
    setApp(notFoundMarkup("Organisation en préparation", "Votre compte superviseur est connecté, mais l'organisation n'est pas encore disponible."));
    return;
  }
  const org = state.activeOrg;
  const { data: members, error } = await state.supabase
    .from("organization_members")
    .select("id, user_id, joined_at, profile:profiles(id, first_name, last_name, email)")
    .eq("organization_id", org.id)
    .eq("role", "member")
    .eq("status", "active")
    .order("joined_at", { ascending: false });
  if (error) throw error;
  const inviteLink = invitationLink(org);
  setApp(`
    <section class="wide-layout">
      <div class="page-title"><h1>Membres</h1><p>Suivez les membres actifs et partagez les informations d'invitation.</p></div>
      <div class="split-view">
        <div>
          <div class="toolbar"><div class="field search-box"><label for="member-search">Rechercher</label><input id="member-search" placeholder="Nom, prénom..." /></div></div>
          <div class="data-list">${members?.length ? members.map(renderMemberRow).join("") : emptyState("Aucun membre", "Les membres apparaîtront ici après adhésion.")}</div>
        </div>
        <aside class="card side-panel form-grid">
          <h2>Invitation</h2>
          <p>${org.visibility === "private" ? "Partagez l'identifiant et le code d'adhésion." : "Partagez le lien direct, aucun code n'est requis."}</p>
          ${readonlyCopyField("Identifiant", org.id, "copy-invite-org")}
          ${org.visibility === "private" ? readonlyCopyField("Code", org.join_code || "", "copy-invite-code") : ""}
          ${readonlyCopyField("Lien", inviteLink, "copy-invite-link")}
        </aside>
      </div>
    </section>
  `);
  document.querySelector("#member-search")?.addEventListener("input", (event) => {
    const query = event.target.value.trim().toLowerCase();
    document.querySelectorAll("[data-member-name]").forEach((row) => row.classList.toggle("hidden", !row.dataset.memberName.includes(query)));
  });
  document.querySelectorAll("[data-remove-member]").forEach((button) => button.addEventListener("click", () => removeMember(button.dataset.removeMember)));
}

function renderMemberRow(member) {
  const profile = member.profile || {};
  const name = `${profile.first_name || ""} ${profile.last_name || ""}`.trim() || profile.email || "Membre";
  return `
    <article class="member-row" data-member-name="${attr(name.toLowerCase())}">
      <div><h3>${esc(name)}</h3><p class="meta">Adhésion le ${formatDate(member.joined_at)}</p></div>
      <button class="button secondary" type="button" data-remove-member="${attr(member.id)}"><i data-lucide="user-minus"></i>Retirer</button>
    </article>
  `;
}

async function removeMember(membershipId) {
  if (!window.confirm("Retirer ce membre de l'organisation ?")) return;
  const { error } = await state.supabase.from("organization_members").delete().eq("id", membershipId);
  if (error) {
    notify(error.message, "error");
    return;
  }
  notify("Membre retiré.");
  location.reload();
}

async function renderSupervisorStats() {
  if (!requireRole("supervisor")) return;
  if (!state.activeOrg) {
    setApp(notFoundMarkup("Organisation en préparation", "Votre compte superviseur est connecté, mais l'organisation n'est pas encore disponible."));
    return;
  }
  const rooms = await loadRoomsForOrg(state.activeOrg.id);
  const now = new Date();
  const historyStart = startOfDay(addDays(now, -13));
  const weekStart = startOfWeek(now);
  const weekEnd = addDays(weekStart, 7);
  const { data: reservations, error } = await state.supabase
    .from("reservations")
    .select("*, room:rooms(name)")
    .eq("organization_id", state.activeOrg.id)
    .gte("start_at", historyStart.toISOString())
    .lt("start_at", weekEnd.toISOString())
    .neq("status", "cancelled");
  if (error) throw error;

  const todayCount = reservations.filter((item) => sameDay(new Date(item.start_at), now)).length;
  const weekCount = reservations.filter((item) => new Date(item.start_at) >= weekStart && new Date(item.start_at) < weekEnd).length;
  const occupancy = computeOccupancy(rooms, reservations, weekStart, weekEnd);
  const topRooms = computeTopRooms(reservations);
  const history = computeHistory(reservations, historyStart);

  setApp(`
    <section class="wide-layout">
      <div class="page-title"><h1>Statistiques</h1><p>Un tableau de bord synthétique pour comprendre l'utilisation des espaces.</p></div>
      <div class="stat-grid">
        <article class="stat-card"><strong>${Math.round(occupancy * 100)}%</strong><span>Taux d'occupation semaine</span></article>
        <article class="stat-card"><strong>${todayCount}</strong><span>Réservations aujourd'hui</span></article>
        <article class="stat-card"><strong>${weekCount}</strong><span>Réservations cette semaine</span></article>
        <article class="stat-card"><strong>${rooms.length}</strong><span>Salles actives</span></article>
      </div>
      <div class="split-view">
        <article class="card chart-card"><h2>Historique des réservations</h2><canvas id="history-chart" width="900" height="320"></canvas></article>
        <aside class="card side-panel"><h2>Salles les plus réservées</h2><div class="data-list">${topRooms.length ? topRooms.map((room) => `<p><strong>${esc(room.name)}</strong><br><span class="meta">${room.count} réservation(s)</span></p>`).join("") : `<p class="meta">Pas encore assez de données.</p>`}</div></aside>
      </div>
    </section>
  `);
  drawHistoryChart(document.querySelector("#history-chart"), history);
}

async function renderMemberHome() {
  if (!requireRole("member")) return;
  const orgIds = state.memberships.map((item) => item.organization?.id).filter(Boolean);
  if (!orgIds.length) {
    setApp(`
      <section class="wide-layout">
        <div class="page-title"><h1>Rejoindre une organisation</h1><p>Votre compte est prêt. Ajoutez une organisation pour accéder aux salles.</p></div>
        <a class="button" href="./join.html"><i data-lucide="door-open"></i>Rejoindre une organisation</a>
      </section>
    `);
    return;
  }
  const [rooms, upcomingReservations] = await Promise.all([
    loadRoomsForOrganizations(orgIds),
    loadUpcomingReservations(3)
  ]);
  const filters = readMemberFilters();
  const reservations = filters.date ? await loadReservationsForRooms(rooms.map((room) => room.id), filters.date) : [];
  const results = filterAndRankRooms(rooms, filters, reservations);
  const buildings = unique(rooms.map((room) => room.building).filter(Boolean));
  const types = unique(rooms.map((room) => room.room_type).filter(Boolean));

  setApp(`
    <section class="wide-layout">
      <div class="page-title"><h1>Salles disponibles</h1><p>Filtrez par date, bâtiment, capacité, type, équipements et pertinence.</p></div>
      ${renderUpcomingPreview(upcomingReservations)}
      <form class="form-card form-grid" method="get" action="./member-home.html">
        <div class="three-columns">
          <div class="field"><label for="date">Date</label><input id="date" name="date" type="date" value="${attr(filters.date)}" /></div>
          <div class="field"><label for="time">Heure</label><input id="time" name="time" type="time" value="${attr(filters.time)}" /></div>
          <div class="field"><label for="capacity">Capacité minimum</label><input id="capacity" name="capacity" type="number" min="1" value="${attr(filters.capacity)}" /></div>
        </div>
        <div class="three-columns">
          <div class="field"><label for="building">Bâtiment</label><select id="building" name="building"><option value="">Tous</option>${buildings.map((building) => `<option value="${attr(building)}" ${filters.building === building ? "selected" : ""}>${esc(building)}</option>`).join("")}</select></div>
          <div class="field"><label for="floor">Étage souhaité</label><input id="floor" name="floor" type="number" value="${attr(filters.floor)}" /></div>
          <div class="field"><label for="type">Type</label><select id="type" name="type"><option value="">Tous</option>${types.map((type) => `<option value="${attr(type)}" ${filters.type === type ? "selected" : ""}>${esc(type)}</option>`).join("")}</select></div>
        </div>
        <div class="field">
          <span class="check-label">Équipements</span>
          <div class="checkbox-grid">${state.equipment.map((item) => `<label class="check-pill"><input type="checkbox" name="equipment" value="${attr(item.id)}" ${filters.equipment.includes(item.id) ? "checked" : ""} /><span>${esc(item.name)}</span></label>`).join("")}</div>
        </div>
        <div class="cluster">
          <button class="button" type="submit"><i data-lucide="search"></i>Rechercher</button>
          <a class="button secondary" href="./member-home.html"><i data-lucide="rotate-ccw"></i>Réinitialiser</a>
        </div>
      </form>
      <div class="toolbar"><h2>${results.length} résultat(s)</h2><span class="badge">Tri par pertinence</span></div>
      <div class="room-grid">${results.length ? results.map(renderMemberRoomCard).join("") : emptyState("Aucune salle correspondante", "Essayez un créneau ou des critères moins restrictifs.")}</div>
    </section>
  `);
}

async function loadUpcomingReservations(limit = 3) {
  const { data, error } = await state.supabase
    .from("reservations")
    .select("id, start_at, end_at, status, room:rooms(name, building, floor), organization:organizations(name)")
    .eq("member_id", state.user.id)
    .eq("status", "confirmed")
    .gte("end_at", new Date().toISOString())
    .order("start_at", { ascending: true })
    .limit(limit);
  if (error) return [];
  return data || [];
}

function renderUpcomingPreview(reservations) {
  return `
    <section class="card reservation-preview">
      <div class="toolbar">
        <div>
          <h2>Prochaines réservations</h2>
          <p class="meta">Vos créneaux confirmés les plus proches.</p>
        </div>
        <a class="button secondary" href="./member-reservations.html">Tout voir</a>
      </div>
      <div class="preview-grid">
        ${
          reservations.length
            ? reservations
                .map(
                  (reservation) => `
                    <article class="mini-reservation">
                      <strong>${esc(reservation.room?.name || "Salle")}</strong>
                      <span>${formatDateTime(reservation.start_at)} - ${formatTime(reservation.end_at)}</span>
                      <small>${esc(reservation.organization?.name || "")} · ${esc(reservation.room?.building || "Bâtiment")} étage ${esc(reservation.room?.floor ?? "-")}</small>
                    </article>
                  `
                )
                .join("")
            : `<p class="meta">Aucune réservation à venir pour le moment.</p>`
        }
      </div>
    </section>
  `;
}

function readMemberFilters() {
  return {
    date: getParam("date"),
    time: getParam("time"),
    building: getParam("building"),
    floor: getParam("floor"),
    capacity: getParam("capacity"),
    type: getParam("type"),
    equipment: getAllParams("equipment")
  };
}

function renderMemberRoomCard(result) {
  const room = result.room;
  const availability = result.available === false ? `<span class="tag">Indisponible</span>` : `<span class="tag neutral">Disponible ou à vérifier</span>`;
  return `
    <article class="room-card">
      <figure>${room.photo_url ? `<img src="${attr(room.photo_url)}" alt="${attr(room.name)}" loading="lazy" />` : ""}</figure>
      <div class="room-card-body">
        <div><h3>${esc(room.name)}</h3><p class="meta">${esc(room.building || "Bâtiment")} · étage ${esc(room.floor ?? "-")} · ${esc(room.capacity)} pers.</p></div>
        <div class="tags"><span class="tag">${esc(room.room_type || "Salle")}</span>${availability}<span class="tag neutral">${result.score} pts</span></div>
        <p class="meta">${esc((room.description || "").slice(0, 112))}${room.description?.length > 112 ? "..." : ""}</p>
        <a class="button secondary" href="./room.html?id=${attr(room.id)}"><i data-lucide="calendar-plus"></i>Voir et réserver</a>
      </div>
    </article>
  `;
}

async function renderRoomDetail() {
  if (!requireRole("member")) return;
  const roomId = getParam("id");
  if (!roomId) {
    setApp(notFoundMarkup("Salle introuvable", "Aucun identifiant de salle n'a été fourni."));
    return;
  }
  const room = await loadRoom(roomId);
  if (!room) {
    setApp(notFoundMarkup("Salle introuvable", "Cette salle n'est pas accessible ou n'existe plus."));
    return;
  }
  const selectedDate = getParam("date", todayInputValue());
  const reservations = await loadReservationsForRooms([room.id], selectedDate);
  const slots = generateSlots(room, selectedDate, reservations);
  setApp(`
    <section class="wide-layout">
      <div class="split-view">
        <div class="form-card form-grid">
          <div class="room-detail-media">${room.photo_url ? `<img src="${attr(room.photo_url)}" alt="${attr(room.name)}" />` : ""}</div>
          <div class="page-title"><h1>${esc(room.name)}</h1><p>${esc(room.description || "Salle disponible dans votre catalogue Lokyde.")}</p></div>
          <div class="tags"><span class="tag">${esc(room.capacity)} personnes</span><span class="tag">${esc(room.room_type || "Salle")}</span><span class="tag">${esc(room.building || "Bâtiment")} · étage ${esc(room.floor ?? "-")}</span>${room.equipment.map((item) => `<span class="tag neutral">${esc(item.name)}</span>`).join("")}</div>
        </div>
        <aside class="card side-panel form-grid">
          <h2>Réserver</h2>
          <div class="field"><label for="booking-date">Date</label><input id="booking-date" type="date" value="${attr(selectedDate)}" min="${todayInputValue()}" /></div>
          <div><p class="meta">Choix du créneau</p><div class="availability-grid" id="slot-grid">${slots.length ? slots.map(renderSlotButton).join("") : `<div class="empty-state"><p>Aucun créneau ouvert ce jour-là.</p></div>`}</div></div>
          <div class="notice hidden" id="booking-summary"></div>
          <button class="button full" type="button" id="confirm-booking" disabled><i data-lucide="check"></i>Confirmer</button>
        </aside>
      </div>
    </section>
  `);
  let selectedSlot = null;
  document.querySelector("#booking-date")?.addEventListener("change", (event) => {
    location.href = `./room.html?id=${encodeURIComponent(room.id)}&date=${encodeURIComponent(event.target.value)}`;
  });
  document.querySelectorAll("[data-slot]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedSlot = { start: button.dataset.start, end: button.dataset.end, label: button.dataset.slot };
      document.querySelectorAll(".slot-button").forEach((slot) => slot.classList.remove("selected"));
      button.classList.add("selected");
      const summary = document.querySelector("#booking-summary");
      summary.classList.remove("hidden");
      summary.innerHTML = `<strong>Récapitulatif</strong><span>${esc(room.name)} · ${formatDateTime(selectedSlot.start)} à ${formatTime(selectedSlot.end)}</span>`;
      document.querySelector("#confirm-booking").disabled = false;
    });
  });
  document.querySelector("#confirm-booking")?.addEventListener("click", async (event) => {
    if (!selectedSlot) return;
    setBusy(event.currentTarget, true, "Réservation...");
    const { error } = await state.supabase.from("reservations").insert({
      organization_id: room.organization_id,
      room_id: room.id,
      member_id: state.user.id,
      start_at: selectedSlot.start,
      end_at: selectedSlot.end,
      status: "confirmed"
    });
    setBusy(event.currentTarget, false);
    if (error) {
      notify(error.message, "error");
      return;
    }
    notify("Réservation confirmée.");
    location.href = "./member-reservations.html";
  });
}

function renderSlotButton(slot) {
  return `<button class="slot-button" type="button" data-slot="${attr(slot.label)}" data-start="${attr(slot.start.toISOString())}" data-end="${attr(slot.end.toISOString())}" ${slot.available ? "" : "disabled"}>${esc(slot.label)}</button>`;
}

async function renderMemberReservations() {
  if (!requireRole("member")) return;
  const { data: reservations, error } = await state.supabase
    .from("reservations")
    .select("*, room:rooms(name, building, floor, photo_url), organization:organizations(name)")
    .eq("member_id", state.user.id)
    .order("start_at", { ascending: true });
  if (error) throw error;
  const now = new Date();
  const upcoming = reservations.filter((item) => item.status !== "cancelled" && new Date(item.end_at) >= now);
  const past = reservations.filter((item) => item.status === "cancelled" || new Date(item.end_at) < now);
  setApp(`
    <section class="wide-layout">
      <div class="page-title"><h1>Mes réservations</h1><p>Retrouvez vos créneaux à venir, l'historique et les annulations possibles.</p></div>
      <div class="split-view">
        <div class="form-card"><h2>À venir</h2><div class="data-list">${upcoming.length ? upcoming.map((reservation) => renderReservationCard(reservation, true)).join("") : emptyState("Aucune réservation à venir", "Réservez une salle depuis le catalogue.")}</div></div>
        <aside class="card side-panel"><h2>Historique</h2><div class="data-list">${past.length ? past.slice(-8).reverse().map((reservation) => renderReservationCard(reservation, false)).join("") : `<p class="meta">Aucun historique pour le moment.</p>`}</div></aside>
      </div>
    </section>
  `);
  document.querySelectorAll("[data-cancel-reservation]").forEach((button) => button.addEventListener("click", () => cancelReservation(button.dataset.cancelReservation)));
}

function renderReservationCard(reservation, canCancel) {
  return `
    <article class="reservation-card">
      <div><h3>${esc(reservation.room?.name || "Salle")}</h3><p class="meta">${formatDateTime(reservation.start_at)} - ${formatTime(reservation.end_at)} · ${esc(reservation.organization?.name || "")}</p></div>
      <div class="cluster"><span class="tag ${reservation.status === "cancelled" ? "" : "neutral"}">${reservation.status === "cancelled" ? "Annulée" : "Confirmée"}</span>${canCancel ? `<button class="button secondary" type="button" data-cancel-reservation="${attr(reservation.id)}"><i data-lucide="x"></i>Annuler</button>` : ""}</div>
    </article>
  `;
}

async function cancelReservation(reservationId) {
  if (!window.confirm("Annuler cette réservation ?")) return;
  const { error } = await state.supabase.from("reservations").update({ status: "cancelled" }).eq("id", reservationId);
  if (error) {
    notify(error.message, "error");
    return;
  }
  notify("Réservation annulée.");
  location.reload();
}

function renderMemberProfile() {
  if (!requireRole("member")) return;
  const profile = state.profile || {};
  const preferences = profile.preferences || {};
  setApp(`
    <section class="form-layout">
      <form class="form-card form-grid" id="profile-form">
        <div><h1>Profil</h1><p>Modifiez vos informations personnelles et vos préférences.</p></div>
        <div class="two-columns">
          <div class="field"><label for="first_name">Prénom</label><input id="first_name" name="first_name" value="${attr(profile.first_name || "")}" required /></div>
          <div class="field"><label for="last_name">Nom</label><input id="last_name" name="last_name" value="${attr(profile.last_name || "")}" required /></div>
        </div>
        <label class="check-pill"><input type="checkbox" name="email_notifications" ${preferences.email_notifications ? "checked" : ""} /><span>Recevoir les notifications de réservation par courriel</span></label>
        <div class="field"><label for="preferred_capacity">Capacité préférée</label><input id="preferred_capacity" name="preferred_capacity" type="number" min="1" value="${attr(preferences.preferred_capacity || "")}" /></div>
        <div class="cluster">
          <button class="button" type="submit"><i data-lucide="save"></i>Enregistrer</button>
          <button class="button secondary" type="button" data-logout><i data-lucide="log-out"></i>Se déconnecter</button>
        </div>
      </form>
    </section>
  `);
  document.querySelector("#profile-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const button = event.submitter;
    setBusy(button, true, "Enregistrement...");
    const { error } = await state.supabase
      .from("profiles")
      .update({
        first_name: form.get("first_name"),
        last_name: form.get("last_name"),
        preferences: {
          email_notifications: Boolean(form.get("email_notifications")),
          preferred_capacity: form.get("preferred_capacity") ? Number(form.get("preferred_capacity")) : null
        }
      })
      .eq("id", state.user.id);
    setBusy(button, false);
    if (error) {
      notify(error.message, "error");
      return;
    }
    notify("Profil mis à jour.");
  });
}

function renderContact() {
  setApp(`
    <section class="form-layout">
      <form class="form-card form-grid" id="contact-form">
        <div>
          <h1>Contact</h1>
          <p>Écrivez à Lokyde. Les messages apparaissent dans le tableau de bord interne sécurisé.</p>
        </div>
        <div class="two-columns">
          <div class="field"><label for="name">Nom</label><input id="name" name="name" value="${attr(`${state.profile?.first_name || ""} ${state.profile?.last_name || ""}`.trim())}" /></div>
          <div class="field"><label for="email">Courriel</label><input id="email" name="email" type="email" value="${attr(state.profile?.email || state.user?.email || "")}" required /></div>
        </div>
        <div class="field"><label for="subject">Objet</label><input id="subject" name="subject" required /></div>
        <div class="checkbox-grid exclusive-grid">
          <label class="check-pill"><input type="checkbox" name="contact_type" value="problem" data-exclusive-contact /><span>Signaler un problème</span></label>
          <label class="check-pill"><input type="checkbox" name="contact_type" value="data_access" data-exclusive-contact /><span>Accéder à mes données</span></label>
        </div>
        <div class="field"><label for="message">Message</label><textarea id="message" name="message" required></textarea></div>
        <button class="button full" type="submit"><i data-lucide="send"></i>Envoyer</button>
      </form>
    </section>
  `);
  document.querySelectorAll("[data-exclusive-contact]").forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      if (!checkbox.checked) return;
      document.querySelectorAll("[data-exclusive-contact]").forEach((other) => {
        if (other !== checkbox) other.checked = false;
      });
    });
  });
  document.querySelector("#contact-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!requireSupabase()) return;
    if (!requireSecureTransport()) return;
    const form = new FormData(event.currentTarget);
    const button = event.submitter;
    const selected = [...document.querySelectorAll("[data-exclusive-contact]")].find((item) => item.checked);
    setBusy(button, true, "Envoi...");
    const { error } = await state.supabase.rpc("submit_contact_message", {
      p_name: form.get("name") || null,
      p_email: form.get("email"),
      p_subject: form.get("subject"),
      p_message: form.get("message"),
      p_contact_type: selected?.value || "general"
    });
    setBusy(button, false);
    if (error) {
      notify(error.message, "error");
      return;
    }
    event.currentTarget.reset();
    notify("Message envoyé.");
  });
}

function renderLegal(type) {
  const pages = {
    mentions: {
      title: "Mentions légales",
      body: `
        <p>Ce modèle doit être complété avec les informations réelles de l'éditeur avant publication.</p>
        <h2>Éditeur</h2><p>Raison sociale, adresse, SIRET, contact, responsable de publication et informations d'hébergement doivent être ajoutés.</p>
        <h2>Hébergement</h2><p>Indiquez l'hébergeur du site statique et Supabase pour le back end distant.</p>
        <h2>Propriété intellectuelle</h2><p>Le logo, l'interface, les textes et les éléments graphiques de Lokyde sont protégés.</p>`
    },
    privacy: {
      title: "Politique de confidentialité",
      body: `
        <p>Lokyde traite les données nécessaires à l'authentification, aux organisations, aux salles, aux adhésions, aux réservations, aux messages de contact et aux mesures d'usage consenties.</p>
        <h2>Données d'usage</h2><p>Si vous acceptez les collectes non essentielles, Lokyde peut enregistrer les pages visitées, le parcours, les interactions principales, le type d'appareil, le navigateur, la langue, le fuseau horaire et une localisation approximative si votre navigateur l'autorise. Ces informations ne seront jamais vendues, cédées ni communiquées en dehors de l'analyse de l'audience de Lokyde.</p>
        <h2>Droits</h2><p>Vous pouvez utiliser la page contact pour demander l'accès à vos données, leur rectification ou leur suppression.</p>`
    },
    terms: {
      title: "Conditions générales d'utilisation",
      body: `
        <p>Les CGU définissent les conditions d'accès à Lokyde par les superviseurs et les membres.</p>
        <h2>Comptes</h2><p>Chaque utilisateur est responsable de la confidentialité de son mot de passe et des actions réalisées depuis son compte.</p>
        <h2>Réservations</h2><p>Les réservations doivent respecter les règles internes de l'organisation.</p>`
    },
    cookies: {
      title: "Politique de cookies et collectes",
      body: `
        <p>Lokyde utilise des éléments essentiels pour la session, la sécurité, la PWA et vos préférences.</p>
        <h2>Collectes non essentielles</h2><p>Les catégories audience, parcours, appareil et localisation approximative sont désactivées par défaut et ne se déclenchent qu'après consentement. Les informations acceptées ne sont jamais vendues, cédées ni communiquées hors analyse d'audience Lokyde.</p>
        <h2>Modification du choix</h2><p>Vous pouvez modifier votre consentement à tout moment depuis le lien "Préférences cookies" en pied de page.</p>`
    }
  };
  const page = pages[type];
  setApp(`<section class="legal-page"><article><h1>${page.title}</h1>${page.body}<p class="hint">Dernière mise à jour : 30 mai 2026.</p></article></section>`);
}

function invitationLink(org) {
  const base = `${location.origin}${location.pathname.replace(/[^/]+$/, "")}`;
  const code = org.visibility === "private" && org.join_code ? `&code=${encodeURIComponent(org.join_code)}` : "";
  return `${base}join.html?org=${encodeURIComponent(org.id)}${code}`;
}

function computeOccupancy(rooms, reservations, weekStart, weekEnd) {
  const availableSlots = rooms.reduce((total, room) => {
    for (let i = 0; i < 7; i += 1) {
      const day = addDays(weekStart, i);
      const opening = room.hours.find((item) => Number(item.weekday) === day.getDay());
      if (!opening) continue;
      total += Math.max(0, Math.floor((toMinutes(opening.closes_at) - toMinutes(opening.opens_at)) / 60));
    }
    return total;
  }, 0);
  const reservedSlots = reservations.reduce((total, reservation) => {
    const start = new Date(reservation.start_at);
    if (start < weekStart || start >= weekEnd) return total;
    return total + Math.max(0, (new Date(reservation.end_at).getTime() - start.getTime()) / 3600000);
  }, 0);
  return availableSlots ? Math.min(1, reservedSlots / availableSlots) : 0;
}

function computeTopRooms(reservations) {
  const map = new Map();
  reservations.forEach((reservation) => map.set(reservation.room?.name || "Salle", (map.get(reservation.room?.name || "Salle") || 0) + 1));
  return [...map.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 6);
}

function computeHistory(reservations, start) {
  return Array.from({ length: 14 }, (_, index) => {
    const day = addDays(start, index);
    return {
      label: day.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }),
      count: reservations.filter((reservation) => sameDay(new Date(reservation.start_at), day)).length
    };
  });
}

function drawHistoryChart(canvas, data) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  const padding = 42;
  const max = Math.max(1, ...data.map((item) => item.count));
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#ead8ca";
  ctx.beginPath();
  ctx.moveTo(padding, height - padding);
  ctx.lineTo(width - padding, height - padding);
  ctx.stroke();
  const barWidth = (width - padding * 2) / data.length - 10;
  data.forEach((item, index) => {
    const x = padding + index * ((width - padding * 2) / data.length) + 5;
    const barHeight = ((height - padding * 2) * item.count) / max;
    ctx.fillStyle = "#e0782d";
    ctx.fillRect(x, height - padding - barHeight, barWidth, barHeight || 2);
    ctx.fillStyle = "#72655e";
    ctx.font = "13px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(item.label, x + barWidth / 2, height - 14);
  });
}

function filterAndRankRooms(rooms, filters, reservations) {
  return rooms
    .map((room) => {
      const available = filters.date && filters.time ? isRoomAvailable(room, filters.date, filters.time, reservations) : null;
      return { room, available, score: computeRoomScore(room, filters, available) };
    })
    .filter(({ room }) => {
      if (filters.building && room.building !== filters.building) return false;
      if (filters.capacity && Number(room.capacity) < Number(filters.capacity)) return false;
      if (filters.type && room.room_type !== filters.type) return false;
      if (filters.equipment.length) {
        const ids = new Set(room.equipment.map((item) => item.id));
        if (!filters.equipment.every((id) => ids.has(id))) return false;
      }
      return true;
    })
    .sort((a, b) => b.score - a.score || a.room.name.localeCompare(b.room.name));
}

function computeRoomScore(room, filters, available) {
  let score = 40;
  if (available === true) score += 35;
  if (available === false) score -= 25;
  if (filters.capacity) score += Math.max(0, 16 - Math.min(Math.max(0, room.capacity - Number(filters.capacity)), 16));
  if (filters.floor !== "") score += Math.max(0, 18 - Math.abs(Number(room.floor) - Number(filters.floor)) * 6);
  if (filters.type && room.room_type === filters.type) score += 16;
  if (filters.building && room.building === filters.building) score += 12;
  if (filters.equipment.length) score += filters.equipment.length * 4;
  return Math.max(0, Math.round(score));
}

function isRoomAvailable(room, dateValue, timeValue, reservations) {
  const start = new Date(`${dateValue}T${timeValue}`);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const opening = room.hours.find((item) => Number(item.weekday) === start.getDay());
  if (!opening) return false;
  if (toMinutes(timeValue) < toMinutes(opening.opens_at) || toMinutes(timeValue) + 60 > toMinutes(opening.closes_at)) return false;
  return !reservations.some((reservation) => {
    if (reservation.room_id !== room.id) return false;
    return start < new Date(reservation.end_at) && end > new Date(reservation.start_at);
  });
}

function generateSlots(room, dateValue, reservations) {
  const date = new Date(`${dateValue}T00:00:00`);
  const opening = room.hours.find((item) => Number(item.weekday) === date.getDay());
  if (!opening) return [];
  const slots = [];
  let cursor = new Date(`${dateValue}T${opening.opens_at.slice(0, 5)}:00`);
  const close = new Date(`${dateValue}T${opening.closes_at.slice(0, 5)}:00`);
  const now = new Date();
  while (cursor.getTime() + 60 * 60 * 1000 <= close.getTime()) {
    const start = new Date(cursor);
    const end = new Date(cursor.getTime() + 60 * 60 * 1000);
    const overlaps = reservations.some((reservation) => start < new Date(reservation.end_at) && end > new Date(reservation.start_at));
    slots.push({ start, end, label: `${formatTime(start)}-${formatTime(end)}`, available: !overlaps && end > now });
    cursor = end;
  }
  return slots;
}
