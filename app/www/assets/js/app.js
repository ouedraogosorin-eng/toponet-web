// TopoNet Web — application monopage (vanilla JS, sans build).
// Interface : fil du réseau, membres, profil, espace administrateur, paramètres.
// Données : Firestore (si configuré) ou mode démo local (localStorage).

import {
  esc, initials, fullName, isValidEmail, timeAgo, formatDate, truncate,
  parseDecimal, formatDecimal,
} from './utils.js';
import { createStore } from './store.js';
import {
  calculerNivellement, wgs84ToUtm, utmToWgs84, changerFuseau, UTM_ZONES,
} from './topo.js';

// ---------------------------------------------------------------- constantes

const ROLE_LABELS = {
  topographe: 'Topographe',
  geometre: 'Géomètre',
  etudiant: 'Étudiant en topographie',
  cabinet: 'Cabinet',
  administrateur: 'Administrateur',
};
const ROLE_OPTIONS = ['topographe', 'geometre', 'etudiant', 'cabinet'];
const TYPE_LABELS = {
  experience: 'Expérience de terrain',
  question: 'Question',
  opportunite: 'Opportunité',
  annonce: 'Annonce',
};
const TYPE_OPTIONS = ['experience', 'question', 'opportunite', 'annonce'];
const MAX_TEXT = 500;

const FUSEAUX_UTM = [30, 31];
const FUSEAU_LABELS = {
  30: 'UTM 30N — Ouest / Centre',
  31: 'UTM 31N — Est',
};
const FUSEAU_COURT = { 30: 'UTM 30N WGS84', 31: 'UTM 31N WGS84' };
const REF_Z_LABELS = {
  relatif: 'Z relatif (repère chantier)',
  ellipsoidal: 'Z ellipsoïdal WGS84',
};
const REF_Z_COURT = { relatif: 'Z relatif', ellipsoidal: 'Z ellipsoïdal' };
const TYPE_CHEMINEMENT_LABELS = {
  encadre: 'Encadré (A → B connus)',
  ferme: 'Fermé (boucle)',
};
const TYPE_CHEMINEMENT_COURT = { encadre: 'Encadré', ferme: 'Fermé' };
const SENS_ANGLES_LABELS = { droite: 'Angles à droite', gauche: 'Angles à gauche' };
const OBS_MAX = 100;

const ICON = {
  feed: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h10M7 17h6"/></svg>',
  users: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1"/><circle cx="9.5" cy="7" r="3.2"/><path d="M17 11a3 3 0 1 0-2.5-4.6"/><path d="M21 19v-1a4 4 0 0 0-3-3.8"/></svg>',
  shield: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>',
  user: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>',
  heart: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-7-9.3A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 7 2.7C19 15.6 12 20 12 20z"/></svg>',
  comment: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 15a3 3 0 0 1-3 3H9l-5 3V6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3z"/></svg>',
  trash: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  settings: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>',
  logout: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l5-5-5-5"/><path d="M15 12H4"/></svg>',
  search: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  send: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg>',
  pin: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6 7-12a7 7 0 1 0-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>',
  close: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  lock: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  globe: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18-3-3.5-3-14.5 0-18z"/></svg>',
  megaphone: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11v2a1 1 0 0 0 1 1h2l4 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M14 8a5 5 0 0 1 0 8M17 5a9 9 0 0 1 0 14"/></svg>',
  spark: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z"/></svg>',
  folder: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  plus: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  back: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
  check: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>',
  alert: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/></svg>',
  calc: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h2M16 11h.01M8 15h2M12 15h2M16 15h.01"/></svg>',
  route: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h6a4 4 0 0 0 0-8h-4a4 4 0 0 1 0-8h6"/></svg>',
};

// ---------------------------------------------------------------- état

function emptyData() {
  return {
    users: [], posts: [], comments: [], likes: [], follows: [], announcements: [],
    projets: [], points: [], travaux: [], resultats: [],
  };
}

function emptyCheminementDraft() {
  return {
    nom: '',
    type: 'encadre',
    gisementInitialG: '0',
    sensAngles: 'droite',
    pointDepartId: '',
    pointArriveeId: '',
    observations: [{ station: 'P1', angleG: '0', distanceM: '' }],
  };
}

function emptyPointDraft() {
  return { code: '', x: '', y: '', z: '', precisionCm: '', methode: '' };
}

function emptyNivellementDraft() {
  return {
    type: 'boucle',
    zDepart: '',
    zArrivee: '',
    toleranceCm: '2',
    observations: [{ station: 'P1', distanceM: '', deltaZM: '' }],
  };
}

function emptyUtmDraft() {
  return {
    mode: 'geo2utm',
    latitude: '',
    longitude: '',
    x: '',
    y: '',
    zone: '30',
    zoneFrom: '30',
    zoneTo: '31',
  };
}

let store = null;
let modalKey = null;

const state = {
  ready: false,
  initError: '',
  user: null,
  data: emptyData(),
  authMode: 'login',
  authEmail: '',
  authError: '',
  authBusy: false,
  view: 'feed',
  feedFilter: 'tous',
  composer: { contenu: '', type: 'experience' },
  commentDrafts: {},
  openComments: new Set(),
  dismissedAnnouncements: new Set(),
  profileDraft: null,
  memberSearch: '',
  adminTab: 'membres',
  adminSearch: '',
  annonceDraft: { titre: '', contenu: '' },
  modal: null,
  // Projets & topographie
  projectFormOpen: false,
  activeProjectId: null,
  projectTab: 'infos',
  projectPanel: null,
  pointDraft: emptyPointDraft(),
  cheminementDraft: emptyCheminementDraft(),
  openTravailId: null,
  lastResultat: null,
  // Outils topographiques autonomes
  toolsTab: 'nivellement',
  nivellementDraft: emptyNivellementDraft(),
  nivellementResult: null,
  utmDraft: emptyUtmDraft(),
  utmResult: null,
};

// ---------------------------------------------------------------- utilitaires

function icon(name) { return ICON[name] || ''; }

function modeLabel(mode) {
  return mode === 'firebase' ? 'Synchronisation active' : 'Mode démonstration';
}

function isAdmin(u = state.user) { return Boolean(u && u.role === 'administrateur'); }
function isSuspended(u = state.user) { return Boolean(u && u.statut === 'suspendu'); }

function userById(id) {
  return state.data.users.find((u) => u.id === id) || null;
}

function roleLabel(role) { return ROLE_LABELS[role] || role || 'Membre'; }

function roleBadge(role) {
  const cls = role === 'administrateur' ? 'badge badge-role badge-admin' : 'badge badge-role';
  return `<span class="${cls}">${esc(roleLabel(role))}</span>`;
}

function avatarColor(id) {
  const s = String(id || '');
  let n = 0;
  for (let i = 0; i < s.length; i += 1) n = (n * 31 + s.charCodeAt(i)) % 9973;
  return n % 6;
}

function avatar(user, size = 'md') {
  const name = fullName(user);
  const cls = `avatar avatar-${size} avatar-c${avatarColor(user && user.id)}`;
  return `<span class="${cls}" aria-hidden="true">${esc(initials(user && user.prenom, user && user.nom) || name.slice(0, 2))}</span>`;
}

function norm(text) {
  return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function draftFromUser(u) {
  return {
    prenom: u.prenom || '',
    nom: u.nom || '',
    role: u.role || 'topographe',
    ville: u.ville || '',
    bio: u.bio || '',
    formation: u.formation || '',
    specialites: u.specialites || '',
    materiel: u.materiel || '',
    logiciels: u.logiciels || '',
    realisations: u.realisations || '',
  };
}

function toast(message, type = 'info') {
  const host = document.getElementById('toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.textContent = String(message);
  host.appendChild(el);
  setTimeout(() => el.classList.add('leaving'), 3600);
  setTimeout(() => el.remove(), 4100);
}

function captureFocus() {
  const el = document.activeElement;
  if (!el || !el.id || !el.closest || !el.closest('#app')) return null;
  const info = { id: el.id, start: null, end: null, scroll: null };
  try {
    if (typeof el.selectionStart === 'number') {
      info.start = el.selectionStart;
      info.end = el.selectionEnd;
      info.scroll = el.scrollTop;
    }
  } catch { /* certains types d'input */ }
  return info;
}

function restoreFocus(info) {
  if (!info) return;
  const el = document.getElementById(info.id);
  if (!el) return;
  try {
    el.focus({ preventScroll: true });
    if (info.start !== null && typeof el.setSelectionRange === 'function') {
      el.setSelectionRange(info.start, info.end);
    }
    if (info.scroll !== null && typeof el.scrollTop === 'number') el.scrollTop = info.scroll;
  } catch { /* ignore */ }
}

// ---------------------------------------------------------------- cycle de vie

async function boot() {
  store = createStore();
  store.onAuth(handleAuth);
  store.onData(handleData);
  store.onError((message) => toast(message, 'error'));
  try {
    await store.init();
  } catch (err) {
    console.error('TopoNet init', err);
    state.initError = (err && err.message) || 'Impossible de démarrer TopoNet.';
  }
  // L'écran de connexion n'est affiché qu'une fois le magasin de données prêt
  // (bases de démonstration créées ou SDK Firebase chargé).
  state.ready = true;
  render();
}

function handleAuth(user) {
  const prevId = state.user ? state.user.id : null;
  const nextId = user ? user.id : null;
  state.user = user;
  state.authBusy = false;
  if (prevId !== nextId) {
    state.authError = '';
    if (user) state.authEmail = '';
    state.view = 'feed';
    state.feedFilter = 'tous';
    state.composer = { contenu: '', type: 'experience' };
    state.commentDrafts = {};
    state.openComments = new Set();
    state.memberSearch = '';
    state.adminSearch = '';
    state.adminTab = 'membres';
    state.annonceDraft = { titre: '', contenu: '' };
    state.profileDraft = user ? draftFromUser(user) : null;
    state.modal = null;
    state.projectFormOpen = false;
    state.activeProjectId = null;
    state.projectTab = 'infos';
    state.projectPanel = null;
    state.pointDraft = emptyPointDraft();
    state.cheminementDraft = emptyCheminementDraft();
    state.openTravailId = null;
    state.lastResultat = null;
    state.toolsTab = 'nivellement';
    state.nivellementDraft = emptyNivellementDraft();
    state.nivellementResult = null;
    state.utmDraft = emptyUtmDraft();
    state.utmResult = null;
  } else if (user && !state.profileDraft) {
    state.profileDraft = draftFromUser(user);
  }
  if (!user) state.profileDraft = null;
  render();
}

function handleData(data) {
  state.data = data;
  if (state.user) {
    const fresh = data.users.find((u) => u.id === state.user.id);
    if (fresh) state.user = fresh;
  }
  render();
}

// ---------------------------------------------------------------- rendu principal

function render() {
  if (!state.ready) return;
  const root = document.getElementById('app');
  if (!root) return;
  const focus = captureFocus();

  if (state.initError) {
    root.innerHTML = renderInitError();
  } else if (!state.user) {
    root.innerHTML = renderAuth();
  } else if (isSuspended(state.user)) {
    root.innerHTML = renderSuspended();
  } else {
    root.innerHTML = renderShell();
  }

  renderModal(state.modal && state.modal.type === 'member');
  restoreFocus(focus);
}

function renderModal(force = false) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  const m = state.modal;
  if (!m) {
    root.innerHTML = '';
    modalKey = null;
    return;
  }
  const key = m.type === 'member' ? `member:${m.id}` : m.type === 'settings' ? 'settings' : `confirm:${m.title}`;
  if (!force && key === modalKey) return;
  modalKey = key;
  if (m.type === 'settings') root.innerHTML = settingsModalHtml();
  else if (m.type === 'member') root.innerHTML = memberModalHtml(m.id);
  else if (m.type === 'confirm') root.innerHTML = confirmModalHtml(m);
}

function closeModal() {
  const m = state.modal;
  state.modal = null;
  renderModal(true);
  if (m && m.type === 'confirm' && m.resolve) m.resolve(false);
}

function confirmAction({ title, message, confirmText = 'Confirmer', danger = true }) {
  return new Promise((resolve) => {
    state.modal = { type: 'confirm', title, message, confirmText, danger, resolve };
    renderModal(true);
  });
}

// ---------------------------------------------------------------- écrans hors session

function renderInitError() {
  return `
  <div class="center-page">
    <div class="card suspend-card">
      <span class="big-ic danger">${icon('lock')}</span>
      <h1>Connexion impossible</h1>
      <p>${esc(state.initError)}</p>
      <p class="muted">Vérifiez votre connexion Internet puis réessayez.</p>
      <div class="row gap-8 center wrap">
        <button class="btn btn-primary" type="button" data-action="reload-page">Réessayer</button>
      </div>
    </div>
  </div>`;
}

function renderSuspended() {
  const u = state.user;
  return `
  <div class="center-page">
    <div class="card suspend-card">
      <span class="big-ic danger">${icon('lock')}</span>
      <h1>Compte suspendu</h1>
      <p>Bonjour ${esc(fullName(u))}, votre compte a été suspendu par un administrateur. Vous ne pouvez plus publier, commenter ni suivre de membres.</p>
      <p class="muted">Contactez l’équipe TopoNet pour demander la réactivation de votre compte.</p>
      <div class="row gap-8 center wrap">
        <button class="btn btn-primary" type="button" data-action="logout">Se déconnecter</button>
        <button class="btn btn-ghost" type="button" data-action="open-settings">${icon('settings')} À propos</button>
      </div>
    </div>
  </div>`;
}

function renderAuth() {
  const isLogin = state.authMode === 'login';
  const mode = store ? store.mode : 'demo';
  const busy = state.authBusy;
  const roles = mode === 'demo' ? [...ROLE_OPTIONS, 'administrateur'] : ROLE_OPTIONS;
  return `
  <div class="auth-page">
    <section class="auth-brand">
      <div class="auth-brand-top">
        <img class="auth-logo" src="assets/logo.png" alt="Logo TopoNet" width="96" height="96" />
        <h1>TopoNet</h1>
        <p class="auth-tagline">Les géomètres connectés</p>
      </div>
      <ul class="auth-points">
        <li>${icon('globe')}<div><strong>Le réseau professionnel des topographes</strong><span>Partagez vos expériences de terrain, posez vos questions et diffusez vos opportunités.</span></div></li>
        <li>${icon('users')}<div><strong>Une communauté vivante</strong><span>Suivez vos confrères, échangez en commentaires et valorisez vos retours d’expérience.</span></div></li>
        <li>${icon('shield')}<div><strong>Un espace administrateur</strong><span>Gestion des membres, modération des publications et annonces officielles.</span></div></li>
      </ul>
      <p class="auth-foot">TopoNet Web — vos échanges synchronisés en temps réel.</p>
    </section>

    <section class="auth-panel">
      <div class="auth-card">
        <div class="auth-card-head">
          <span class="mode-pill ${mode === 'firebase' ? 'is-firebase' : 'is-demo'}"><span class="dot"></span>${modeLabel(mode)}</span>
          <button class="icon-btn" type="button" data-action="open-settings" title="À propos et sécurité" aria-label="À propos et sécurité">${icon('settings')}</button>
        </div>
        <h2>${isLogin ? 'Connexion' : 'Créer un compte'}</h2>
        <p class="muted">${isLogin ? 'Heureux de vous revoir. Connectez-vous pour retrouver le réseau.' : 'Rejoignez la communauté des géomètres et topographes.'}</p>

        ${state.authError ? `<div class="alert alert-error" role="alert">${esc(state.authError)}</div>` : ''}

        <form id="auth-form" class="form" novalidate>
          ${isLogin ? '' : `
          <div class="grid-2">
            <label class="field"><span>Prénom</span><input id="auth-prenom" name="prenom" type="text" autocomplete="given-name" maxlength="60" required placeholder="Awa" /></label>
            <label class="field"><span>Nom</span><input id="auth-nom" name="nom" type="text" autocomplete="family-name" maxlength="60" required placeholder="Traoré" /></label>
          </div>
          <label class="field"><span>Rôle</span>
            <select id="auth-role" name="role">
              ${roles.map((r) => `<option value="${r}">${esc(roleLabel(r))}${r === 'administrateur' ? ' (démo)' : ''}</option>`).join('')}
            </select>
          </label>`}
          <label class="field"><span>E-mail</span><input id="auth-email" name="email" type="email" autocomplete="email" maxlength="120" required placeholder="vous@exemple.com" value="${esc(state.authEmail)}" /></label>
          <label class="field"><span>Mot de passe</span><input id="auth-password" name="password" type="password" autocomplete="${isLogin ? 'current-password' : 'new-password'}" minlength="6" required placeholder="6 caractères minimum" /></label>
          <button class="btn btn-primary btn-block btn-lg" id="auth-submit" type="submit" ${busy ? 'disabled' : ''}>${busy ? 'Veuillez patienter…' : (isLogin ? 'Se connecter' : 'Créer mon compte')}</button>
        </form>

        <p class="auth-switch">${isLogin ? 'Pas encore de compte ?' : 'Vous avez déjà un compte ?'}
          <button class="linklike strong" type="button" data-action="switch-auth" data-mode="${isLogin ? 'register' : 'login'}">${isLogin ? 'Créer un compte' : 'Se connecter'}</button>
        </p>

        ${mode === 'demo' ? `
        <div class="demo-box">
          <strong>Comptes de démonstration</strong>
          <p>Le mode démo enregistre les données dans ce navigateur uniquement. Testez l’espace administrateur avec :</p>
          <div class="demo-account"><code>admin@toponet.app</code><span>mot de passe : <code>toponet2026</code></span></div>
          <div class="row gap-8 wrap">
            <button class="btn btn-soft btn-sm" type="button" data-action="fill-demo">Remplir le compte admin</button>
          </div>
        </div>` : `
        <div class="demo-box is-firebase">
          <strong>Synchronisation active</strong>
          <p>Vos comptes, publications, commentaires, likes et abonnements sont synchronisés en temps réel entre tous vos appareils. Le rôle administrateur est attribué uniquement par l’équipe TopoNet.</p>
        </div>`}
      </div>
    </section>
  </div>`;
}

// ---------------------------------------------------------------- coque connectée

function renderShell() {
  const me = state.user;
  const admin = isAdmin(me);
  const mode = store.mode;
  const items = [
    ['feed', 'Fil du réseau', 'feed'],
    ['projects', 'Projets', 'folder'],
    ['tools', 'Outils', 'calc'],
    ['members', 'Membres', 'users'],
    ...(admin ? [['admin', 'Administration', 'shield']] : []),
    ['profile', 'Mon profil', 'user'],
  ];
  const navBtn = (view, label, ic, cls = '') => `
    <button type="button" class="nav-item ${cls} ${state.view === view ? 'active' : ''}" data-action="nav" data-view="${view}">
      ${icon(ic)}<span>${label}</span>
    </button>`;
  return `
  <div class="layout">
    <aside class="sidebar">
      <div class="side-brand">
        <img src="assets/logo.png" alt="TopoNet" width="44" height="44" />
        <div><strong>TopoNet</strong><span>Les géomètres connectés</span></div>
      </div>
      <nav class="side-nav" aria-label="Navigation principale">
        ${items.map(([v, l, ic]) => navBtn(v, l, ic)).join('')}
      </nav>
      <div class="side-foot">
        <div class="mode-pill ${mode === 'firebase' ? 'is-firebase' : 'is-demo'}"><span class="dot"></span>${modeLabel(mode)}</div>
        <button type="button" class="side-user" data-action="nav" data-view="profile">
          ${avatar(me, 'md')}
          <span class="side-user-txt"><strong>${esc(fullName(me))}</strong><small>${esc(roleLabel(me.role))}</small></span>
        </button>
        <div class="row gap-8">
          <button class="btn btn-ghost btn-sm grow" type="button" data-action="open-settings">${icon('settings')} À propos</button>
          <button class="btn btn-ghost btn-sm grow" type="button" data-action="logout">${icon('logout')} Quitter</button>
        </div>
      </div>
    </aside>

    <div class="main-wrap">
      <header class="topbar">
        <div class="topbar-brand"><img src="assets/logo.png" alt="TopoNet" width="32" height="32" /><strong>TopoNet</strong></div>
        <div class="topbar-right">
          <button class="icon-btn" type="button" data-action="open-settings" aria-label="À propos et sécurité" title="À propos et sécurité">${icon('settings')}</button>
          <button class="icon-btn" type="button" data-action="logout" aria-label="Se déconnecter">${icon('logout')}</button>
        </div>
      </header>
      <main id="view" class="view">${renderView()}</main>
    </div>

    <nav class="bottom-nav" aria-label="Navigation">
      ${items.map(([v, l, ic]) => navBtn(v, l, ic, 'bottom-item')).join('')}
    </nav>
  </div>`;
}

function renderView() {
  switch (state.view) {
    case 'projects': return renderProjects();
    case 'tools': return renderTools();
    case 'members': return renderMembers();
    case 'profile': return renderProfile();
    case 'admin': return isAdmin() ? renderAdmin() : renderFeed();
    case 'feed':
    default: return renderFeed();
  }
}

// ---------------------------------------------------------------- fil du réseau

function renderAnnouncementBanners() {
  const items = state.data.announcements
    .filter((a) => !state.dismissedAnnouncements.has(a.id))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, 3);
  if (!items.length) return '';
  return `<div class="announce-list">${items.map((a) => {
    const author = userById(a.auteurId);
    return `
    <div class="announce-banner">
      <span class="announce-ic">${icon('megaphone')}</span>
      <div class="announce-main">
        <strong>${esc(a.titre)}</strong>
        <p>${esc(a.contenu)}</p>
        <span class="muted small">${esc(author ? fullName(author) : 'Administration')} · ${timeAgo(a.createdAt)}</span>
      </div>
      <button class="icon-btn" type="button" data-action="dismiss-announcement" data-id="${esc(a.id)}" aria-label="Masquer l’annonce" title="Masquer">${icon('close')}</button>
    </div>`;
  }).join('')}</div>`;
}

function renderFeed() {
  const me = state.user;
  const followedIds = new Set(state.data.follows.filter((f) => f.abonneId === me.id).map((f) => f.suiviId));
  const filters = [['tous', 'Tous'], ['suivis', 'Abonnements'], ['experience', 'Expériences'], ['question', 'Questions'], ['opportunite', 'Opportunités'], ['annonce', 'Annonces']];

  let posts = [...state.data.posts].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  if (state.feedFilter === 'suivis') {
    posts = posts.filter((p) => followedIds.has(p.auteurId) || p.auteurId === me.id);
  } else if (state.feedFilter !== 'tous') {
    posts = posts.filter((p) => p.type === state.feedFilter);
  }

  const len = state.composer.contenu.length;
  return `
  <div class="view-inner">
    <div class="view-head">
      <div>
        <h1>Fil du réseau</h1>
        <p class="muted">Bonjour ${esc(me.prenom || fullName(me))}, voici l’actualité de la communauté.</p>
      </div>
    </div>

    ${renderAnnouncementBanners()}

    <section class="card composer">
      <form id="composer-form">
        <div class="composer-head">
          ${avatar(me, 'md')}
          <strong>Publier dans le réseau</strong>
        </div>
        <textarea id="composer-contenu" rows="3" maxlength="${MAX_TEXT}" placeholder="Que se passe-t-il sur votre chantier ? Une expérience, une question, une opportunité…">${esc(state.composer.contenu)}</textarea>
        <div class="composer-foot">
          <label class="inline-select">
            <span class="sr-only">Type de publication</span>
            <select id="composer-type">
              ${TYPE_OPTIONS.map((t) => `<option value="${t}" ${state.composer.type === t ? 'selected' : ''}>${esc(TYPE_LABELS[t])}</option>`).join('')}
            </select>
          </label>
          <span class="muted small" id="composer-count">${len}/${MAX_TEXT}</span>
          <button class="btn btn-primary" id="composer-submit" type="submit" ${state.composer.contenu.trim() ? '' : 'disabled'}>${icon('send')} Publier</button>
        </div>
      </form>
    </section>

    <div class="chips" role="tablist" aria-label="Filtrer le fil">
      ${filters.map(([key, label]) => `<button type="button" class="chip ${state.feedFilter === key ? 'active' : ''}" data-action="feed-filter" data-filter="${key}">${label}</button>`).join('')}
    </div>

    <section class="feed" aria-label="Publications">
      ${posts.length ? posts.map((p) => renderPostCard(p)).join('') : renderEmpty('Aucune publication', state.feedFilter === 'tous' ? 'Soyez le premier à publier une expérience ou une question.' : 'Aucune publication ne correspond à ce filtre pour le moment.')}
    </section>
  </div>`;
}

function renderPostCard(p) {
  const me = state.user;
  const author = userById(p.auteurId);
  const authorName = author ? fullName(author) : 'Membre';
  const likes = state.data.likes.filter((l) => l.postId === p.id);
  const liked = likes.some((l) => l.uid === me.id);
  const comments = state.data.comments.filter((c) => c.postId === p.id).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const open = state.openComments.has(p.id);
  const following = state.data.follows.some((f) => f.abonneId === me.id && f.suiviId === p.auteurId);
  const canDelete = p.auteurId === me.id || isAdmin(me);
  const draft = state.commentDrafts[p.id] || '';
  const type = TYPE_OPTIONS.includes(p.type) ? p.type : 'experience';

  return `
  <article class="card post" data-post="${esc(p.id)}">
    <header class="post-head">
      ${avatar(author || { id: p.auteurId, prenom: '?', nom: '' }, 'md')}
      <div class="post-meta">
        <div class="post-author">
          <button type="button" class="linklike strong" data-action="open-member" data-id="${esc(p.auteurId)}">${esc(authorName)}</button>
          ${author ? roleBadge(author.role) : ''}
          ${author && author.statut === 'suspendu' ? '<span class="badge badge-danger">Suspendu</span>' : ''}
        </div>
        <div class="post-sub">${timeAgo(p.createdAt)}${author && author.ville ? ` · ${esc(author.ville)}` : ''}</div>
      </div>
      <span class="type-chip type-${type}">${esc(TYPE_LABELS[type])}</span>
    </header>

    <p class="post-body">${esc(p.contenu)}</p>

    <footer class="post-actions">
      <button type="button" class="act ${liked ? 'active' : ''}" data-action="toggle-like" data-id="${esc(p.id)}" aria-pressed="${liked ? 'true' : 'false'}" title="J’aime">${icon('heart')}<span>${likes.length}</span></button>
      <button type="button" class="act ${open ? 'active' : ''}" data-action="toggle-comments" data-id="${esc(p.id)}" aria-expanded="${open ? 'true' : 'false'}" title="Commentaires">${icon('comment')}<span>${comments.length}</span></button>
      <span class="grow"></span>
      ${p.auteurId !== me.id ? `<button type="button" class="act act-follow ${following ? 'is-following' : ''}" data-action="follow" data-id="${esc(p.auteurId)}">${following ? 'Suivi' : '+ Suivre'}</button>` : ''}
      ${canDelete ? `<button type="button" class="act act-danger" data-action="delete-post" data-id="${esc(p.id)}" title="Supprimer">${icon('trash')}<span>Supprimer</span></button>` : ''}
    </footer>

    ${open ? `
    <div class="comments">
      ${comments.length ? `<ul class="comment-list">${comments.map((c) => {
        const a = userById(c.auteurId);
        const canDel = c.auteurId === me.id || isAdmin(me);
        return `
        <li class="comment">
          ${avatar(a || { id: c.auteurId, prenom: '?', nom: '' }, 'xs')}
          <div class="comment-main">
            <div class="comment-head">
              <button type="button" class="linklike strong" data-action="open-member" data-id="${esc(c.auteurId)}">${esc(a ? fullName(a) : 'Membre')}</button>
              <span class="muted small">${timeAgo(c.createdAt)}</span>
              ${canDel ? `<button type="button" class="linklike danger small" data-action="delete-comment" data-id="${esc(c.id)}">Supprimer</button>` : ''}
            </div>
            <p>${esc(c.contenu)}</p>
          </div>
        </li>`;
      }).join('')}</ul>` : '<p class="muted small comments-empty">Aucun commentaire pour le moment.</p>'}
      <form class="comment-form" id="comment-form-${esc(p.id)}" data-post="${esc(p.id)}">
        <input type="text" id="comment-input-${esc(p.id)}" data-comment-input="${esc(p.id)}" maxlength="${MAX_TEXT}" placeholder="Ajouter un commentaire…" autocomplete="off" value="${esc(draft)}" />
        <button class="btn btn-primary btn-sm" type="submit" ${draft.trim() ? '' : 'disabled'}>Envoyer</button>
      </form>
    </div>` : ''}
  </article>`;
}

function renderEmpty(title, text) {
  return `<div class="empty card"><span class="big-ic">${icon('spark')}</span><h3>${esc(title)}</h3><p class="muted">${esc(text)}</p></div>`;
}

// ---------------------------------------------------------------- membres

function renderMembers() {
  const me = state.user;
  const followedIds = new Set(state.data.follows.filter((f) => f.abonneId === me.id).map((f) => f.suiviId));
  const q = norm(state.memberSearch.trim());
  const users = [...state.data.users]
    .filter((u) => !q || norm(`${fullName(u)} ${u.ville || ''} ${roleLabel(u.role)}`).includes(q))
    .sort((a, b) => fullName(a).localeCompare(fullName(b), 'fr'));
  const total = state.data.users.length;
  const actifs = state.data.users.filter((u) => u.statut !== 'suspendu').length;

  return `
  <div class="view-inner">
    <div class="view-head">
      <div>
        <h1>Membres</h1>
        <p class="muted">${total} membre${total > 1 ? 's' : ''} · ${actifs} actif${actifs > 1 ? 's' : ''} — trouvez et suivez les professionnels du réseau.</p>
      </div>
    </div>

    <div class="search-box">
      ${icon('search')}
      <input type="search" id="member-search" placeholder="Rechercher un nom, une ville, un rôle…" autocomplete="off" value="${esc(state.memberSearch)}" aria-label="Rechercher un membre" />
    </div>

    ${users.length ? `<div class="members-grid">${users.map((u) => renderMemberCard(u, followedIds.has(u.id))).join('')}</div>`
      : renderEmpty('Aucun membre trouvé', 'Essayez un autre nom, une autre ville ou un autre rôle.')}
  </div>`;
}

function renderMemberCard(u, following) {
  const me = state.user;
  const postsCount = state.data.posts.filter((p) => p.auteurId === u.id).length;
  const followers = state.data.follows.filter((f) => f.suiviId === u.id).length;
  return `
  <article class="card member-card">
    <div class="member-top">
      ${avatar(u, 'lg')}
      <div class="member-id">
        <h3>${esc(fullName(u))}</h3>
        <div class="row gap-6 wrap">${roleBadge(u.role)}${u.statut === 'suspendu' ? '<span class="badge badge-danger">Suspendu</span>' : ''}</div>
        ${u.ville ? `<div class="muted small member-city">${icon('pin')} ${esc(u.ville)}</div>` : ''}
      </div>
    </div>
    <p class="member-bio">${esc(truncate(u.bio || 'Pas encore de présentation.', 130))}</p>
    <div class="member-foot">
      <span class="muted small">${postsCount} publication${postsCount > 1 ? 's' : ''} · ${followers} abonné${followers > 1 ? 's' : ''}</span>
      <div class="row gap-6">
        ${u.id !== me.id ? `<button type="button" class="btn btn-sm ${following ? 'btn-outline' : 'btn-soft'}" data-action="follow" data-id="${esc(u.id)}">${following ? 'Suivi' : '+ Suivre'}</button>` : ''}
        <button type="button" class="btn btn-sm btn-ghost" data-action="open-member" data-id="${esc(u.id)}">Profil</button>
      </div>
    </div>
  </article>`;
}

// ---------------------------------------------------------------- profil

function renderProfile() {
  const me = state.user;
  const d = state.profileDraft || draftFromUser(me);
  const myPosts = state.data.posts.filter((p) => p.auteurId === me.id).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const followers = state.data.follows.filter((f) => f.suiviId === me.id).length;
  const following = state.data.follows.filter((f) => f.abonneId === me.id).length;
  const likesReceived = myPosts.reduce((n, p) => n + state.data.likes.filter((l) => l.postId === p.id).length, 0);
  const roleLocked = me.role === 'administrateur';
  const field = (key, label, placeholder, max = 80, type = 'text') => `
    <label class="field"><span>${label}</span>
      <input type="${type}" data-profile-field="${key}" maxlength="${max}" placeholder="${esc(placeholder)}" value="${esc(d[key] || '')}" autocomplete="off" />
    </label>`;

  return `
  <div class="view-inner">
    <section class="card profile-hero">
      <div class="profile-cover"></div>
      <div class="profile-hero-body">
        ${avatar(me, 'xl')}
        <div class="profile-id">
          <h1>${esc(fullName(me))}</h1>
          <div class="row gap-8 wrap">${roleBadge(me.role)}${me.ville ? `<span class="muted small">${icon('pin')} ${esc(me.ville)}</span>` : ''}</div>
          <p class="muted small">${esc(me.email || '')} · Membre depuis ${formatDate(me.createdAt)}</p>
        </div>
        <div class="profile-actions">
          ${isAdmin(me) ? `<button type="button" class="btn btn-primary" data-action="nav" data-view="admin">${icon('shield')} Administration</button>` : ''}
          <button type="button" class="btn btn-ghost" data-action="open-settings">${icon('settings')} À propos</button>
        </div>
      </div>
      <div class="profile-stats">
        <div class="stat"><strong>${myPosts.length}</strong><span>Publications</span></div>
        <div class="stat"><strong>${followers}</strong><span>Abonnés</span></div>
        <div class="stat"><strong>${following}</strong><span>Abonnements</span></div>
        <div class="stat"><strong>${likesReceived}</strong><span>J’aime reçus</span></div>
      </div>
    </section>

    <div class="profile-grid">
      <section class="card pad">
        <div class="card-title">
          <h2>Mon profil professionnel</h2>
          <p class="muted small">Ces informations sont visibles par les autres membres du réseau.</p>
        </div>
        <form id="profile-form" class="form">
          <div class="grid-2">
            ${field('prenom', 'Prénom *', 'Awa', 60)}
            ${field('nom', 'Nom *', 'Traoré', 60)}
          </div>
          <div class="grid-2">
            <label class="field"><span>Rôle</span>
              <select data-profile-field="role" ${roleLocked ? 'disabled' : ''}>
                ${(roleLocked ? ['administrateur'] : ROLE_OPTIONS).map((r) => `<option value="${r}" ${d.role === r ? 'selected' : ''}>${esc(roleLabel(r))}</option>`).join('')}
              </select>
              ${roleLocked ? '<small class="hint">Le rôle administrateur ne peut pas être retiré depuis le site.</small>' : ''}
            </label>
            ${field('ville', 'Ville / Pays', 'Abidjan, Côte d’Ivoire')}
          </div>
          <label class="field"><span>Présentation</span>
            <textarea data-profile-field="bio" rows="3" maxlength="300" placeholder="Votre parcours, votre spécialité, ce que vous cherchez…">${esc(d.bio || '')}</textarea>
          </label>
          ${field('formation', 'Formation', 'Géomètre-expert, INP-HB…', 160)}
          ${field('specialites', 'Spécialités', 'Bornage, VRD, SIG… (séparées par des virgules)', 160)}
          ${field('materiel', 'Matériel', 'Trimble R12i, station totale…', 160)}
          ${field('logiciels', 'Logiciels', 'AutoCAD, Covadis, QGIS…', 160)}
          ${field('realisations', 'Réalisations marquantes', 'Lotissement de 120 lots à Bingerville…', 300)}
          <div class="row gap-8 wrap">
            <button type="submit" class="btn btn-primary">Enregistrer mon profil</button>
            <button type="button" class="btn btn-ghost" data-action="reset-profile-draft">Annuler les modifications</button>
          </div>
        </form>
      </section>

      <section class="card pad profile-posts">
        <div class="card-title"><h2>Mes publications (${myPosts.length})</h2></div>
        ${myPosts.length ? myPosts.map((p) => renderPostCard(p)).join('') : renderEmpty('Aucune publication', 'Partagez votre première expérience depuis le fil du réseau.')}
      </section>
    </div>
  </div>`;
}

// ---------------------------------------------------------------- administration

function renderAdmin() {
  const { users, posts, comments, likes, follows, announcements } = state.data;
  const actifs = users.filter((u) => u.statut !== 'suspendu').length;
  const tabs = [
    ['membres', `Membres (${users.length})`],
    ['publications', `Publications (${posts.length})`],
    ['commentaires', `Commentaires (${comments.length})`],
    ['annonces', `Annonces (${announcements.length})`],
  ];
  return `
  <div class="view-inner">
    <section class="admin-hero">
      <span class="admin-hero-ic">${icon('shield')}</span>
      <div>
        <h1>Administration</h1>
        <p>Espace réservé aux administrateurs. Chaque action de modération est contrôlée côté serveur (vérification du rôle et des droits).</p>
      </div>
    </section>

    <section class="stats-grid">
      <div class="card stat-card"><span>Comptes</span><strong>${users.length}</strong><small>${actifs} actif${actifs > 1 ? 's' : ''}</small></div>
      <div class="card stat-card"><span>Publications</span><strong>${posts.length}</strong><small>fil du réseau</small></div>
      <div class="card stat-card"><span>Commentaires</span><strong>${comments.length}</strong><small>échanges</small></div>
      <div class="card stat-card"><span>J’aime</span><strong>${likes.length}</strong><small>réactions</small></div>
      <div class="card stat-card"><span>Abonnements</span><strong>${follows.length}</strong><small>suivis</small></div>
      <div class="card stat-card"><span>Annonces</span><strong>${announcements.length}</strong><small>officielles</small></div>
    </section>

    <div class="tabs" role="tablist">
      ${tabs.map(([key, label]) => `<button type="button" class="tab ${state.adminTab === key ? 'active' : ''}" data-action="admin-tab" data-tab="${key}" role="tab" aria-selected="${state.adminTab === key ? 'true' : 'false'}">${label}</button>`).join('')}
    </div>

    <section class="card pad admin-panel">
      ${state.adminTab === 'membres' ? renderAdminMembers(users) : ''}
      ${state.adminTab === 'publications' ? renderAdminPosts(posts) : ''}
      ${state.adminTab === 'commentaires' ? renderAdminComments(comments) : ''}
      ${state.adminTab === 'annonces' ? renderAdminAnnonces(announcements) : ''}
    </section>
  </div>`;
}

function renderAdminMembers(users) {
  const me = state.user;
  const q = norm(state.adminSearch.trim());
  const list = [...users]
    .filter((u) => !q || norm(`${fullName(u)} ${u.email || ''} ${roleLabel(u.role)} ${u.ville || ''}`).includes(q))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return `
  <div class="admin-panel-head">
    <div>
      <h2>Gestion des membres</h2>
      <p class="muted small">Suspendez ou réactivez un compte. Un membre suspendu voit un écran de blocage et ne peut plus publier, commenter, aimer ni suivre.</p>
    </div>
    <div class="search-box small-box">
      ${icon('search')}
      <input type="search" id="admin-search" placeholder="Rechercher un membre…" autocomplete="off" value="${esc(state.adminSearch)}" aria-label="Rechercher un membre" />
    </div>
  </div>
  ${list.length ? `
  <div class="table-wrap">
    <table class="table">
      <thead><tr><th>Membre</th><th>Rôle</th><th>Statut</th><th>Inscription</th><th class="right">Action</th></tr></thead>
      <tbody>
        ${list.map((u) => {
          const suspended = u.statut === 'suspendu';
          const self = u.id === me.id;
          return `
          <tr>
            <td>
              <div class="table-user">
                ${avatar(u, 'sm')}
                <div><strong>${esc(fullName(u))}</strong><small class="muted">${esc(u.email || '')}</small></div>
              </div>
            </td>
            <td>${roleBadge(u.role)}</td>
            <td><span class="badge ${suspended ? 'badge-danger' : 'badge-ok'}">${suspended ? 'Suspendu' : 'Actif'}</span></td>
            <td class="muted small">${formatDate(u.createdAt)}</td>
            <td class="right">
              ${self ? '<span class="muted small">Vous</span>' : suspended
                ? `<button type="button" class="btn btn-sm btn-soft" data-action="toggle-statut" data-id="${esc(u.id)}" data-statut="actif">Réactiver</button>`
                : `<button type="button" class="btn btn-sm btn-danger-soft" data-action="toggle-statut" data-id="${esc(u.id)}" data-statut="suspendu">Suspendre</button>`}
            </td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
  </div>` : renderEmpty('Aucun membre', 'Aucun membre ne correspond à votre recherche.')}`;
}

function renderAdminPosts(posts) {
  const list = [...posts].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  if (!list.length) return '<div class="admin-panel-head"><h2>Publications</h2></div>' + renderEmpty('Aucune publication', 'Aucune publication sur le réseau.');
  return `
  <div class="admin-panel-head">
    <div><h2>Modération des publications</h2><p class="muted small">Supprimez les publications contraires aux règles du réseau. Les publications supprimées disparaissent du fil.</p></div>
  </div>
  <ul class="mod-list">
    ${list.map((p) => {
      const a = userById(p.auteurId);
      const nbLikes = state.data.likes.filter((l) => l.postId === p.id).length;
      const nbComments = state.data.comments.filter((c) => c.postId === p.id).length;
      return `
      <li class="mod-item">
        ${avatar(a || { id: p.auteurId, prenom: '?', nom: '' }, 'sm')}
        <div class="mod-main">
          <div class="mod-head"><strong>${esc(a ? fullName(a) : 'Membre')}</strong><span class="muted small">${timeAgo(p.createdAt)}</span><span class="badge badge-soft">${esc(TYPE_LABELS[p.type] || p.type || 'Publication')}</span></div>
          <p>${esc(p.contenu)}</p>
          <span class="muted small">${nbLikes} j’aime · ${nbComments} commentaire${nbComments > 1 ? 's' : ''}</span>
        </div>
        <button type="button" class="btn btn-sm btn-danger-soft" data-action="delete-post" data-id="${esc(p.id)}">${icon('trash')} Supprimer</button>
      </li>`;
    }).join('')}
  </ul>`;
}

function renderAdminComments(comments) {
  const list = [...comments].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  if (!list.length) return '<div class="admin-panel-head"><h2>Commentaires</h2></div>' + renderEmpty('Aucun commentaire', 'Aucun commentaire sur le réseau.');
  return `
  <div class="admin-panel-head">
    <div><h2>Modération des commentaires</h2><p class="muted small">Supprimez les commentaires inappropriés.</p></div>
  </div>
  <ul class="mod-list">
    ${list.map((c) => {
      const a = userById(c.auteurId);
      const post = state.data.posts.find((p) => p.id === c.postId);
      return `
      <li class="mod-item">
        ${avatar(a || { id: c.auteurId, prenom: '?', nom: '' }, 'sm')}
        <div class="mod-main">
          <div class="mod-head"><strong>${esc(a ? fullName(a) : 'Membre')}</strong><span class="muted small">${timeAgo(c.createdAt)}</span></div>
          <p>${esc(c.contenu)}</p>
          <span class="muted small">Sur : ${esc(post ? truncate(post.contenu, 90) : 'publication supprimée')}</span>
        </div>
        <button type="button" class="btn btn-sm btn-danger-soft" data-action="delete-comment" data-id="${esc(c.id)}">${icon('trash')} Supprimer</button>
      </li>`;
    }).join('')}
  </ul>`;
}

function renderAdminAnnonces(announcements) {
  const list = [...announcements].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const d = state.annonceDraft;
  const ready = d.titre.trim() && d.contenu.trim();
  return `
  <div class="admin-panel-head">
    <div><h2>Annonces officielles</h2><p class="muted small">Les annonces s’affichent en haut du fil de tous les membres.</p></div>
  </div>
  <form id="annonce-form" class="form annonce-form">
    <div class="grid-2">
      <label class="field"><span>Titre de l’annonce</span>
        <input type="text" data-annonce-field="titre" maxlength="120" placeholder="Maintenance, nouveauté, événement…" value="${esc(d.titre)}" />
      </label>
      <label class="field"><span>Message</span>
        <input type="text" data-annonce-field="contenu" maxlength="${MAX_TEXT}" placeholder="Texte affiché aux membres" value="${esc(d.contenu)}" />
      </label>
    </div>
    <button type="submit" class="btn btn-primary" id="annonce-submit" ${ready ? '' : 'disabled'}>${icon('megaphone')} Publier l’annonce</button>
  </form>
  ${list.length ? `<ul class="mod-list">${list.map((a) => {
    const author = userById(a.auteurId);
    return `
    <li class="mod-item">
      <span class="announce-ic">${icon('megaphone')}</span>
      <div class="mod-main">
        <div class="mod-head"><strong>${esc(a.titre)}</strong><span class="muted small">${timeAgo(a.createdAt)}</span></div>
        <p>${esc(a.contenu)}</p>
        <span class="muted small">Par ${esc(author ? fullName(author) : 'Administration')}</span>
      </div>
      <button type="button" class="btn btn-sm btn-danger-soft" data-action="delete-annonce" data-id="${esc(a.id)}">${icon('trash')} Supprimer</button>
    </li>`;
  }).join('')}</ul>` : renderEmpty('Aucune annonce', 'Publiez une annonce pour informer les membres du réseau.')}`;
}

// ---------------------------------------------------------------- modales

function confirmModalHtml(m) {
  return `
  <div class="modal-backdrop" data-action="modal-backdrop">
    <div class="modal modal-sm" role="alertdialog" aria-modal="true" aria-label="${esc(m.title)}">
      <div class="modal-body">
        <h2>${esc(m.title)}</h2>
        <p class="muted">${esc(m.message)}</p>
        <div class="row gap-8 end wrap">
          <button type="button" class="btn btn-ghost" data-action="confirm-no">Annuler</button>
          <button type="button" class="btn ${m.danger ? 'btn-danger' : 'btn-primary'}" data-action="confirm-yes">${esc(m.confirmText)}</button>
        </div>
      </div>
    </div>
  </div>`;
}

function settingsModalHtml() {
  const mode = store ? store.mode : 'demo';
  return `
  <div class="modal-backdrop" data-action="modal-backdrop">
    <div class="modal" role="dialog" aria-modal="true" aria-label="À propos et sécurité">
      <header class="modal-head">
        <h2>${icon('shield')} À propos et sécurité</h2>
        <button class="icon-btn" type="button" data-action="close-modal" aria-label="Fermer">${icon('close')}</button>
      </header>
      <div class="modal-body">
        <div class="mode-info">
          <span class="mode-pill ${mode === 'firebase' ? 'is-firebase' : 'is-demo'}"><span class="dot"></span>${modeLabel(mode)}</span>
          <p class="muted small">${mode === 'firebase'
            ? 'Vos données sont synchronisées en temps réel entre tous vos appareils. Les comptes sont protégés par une connexion e-mail et mot de passe.'
            : 'Les données sont enregistrées uniquement dans ce navigateur (mode démonstration hors ligne).'}</p>
        </div>
        <div class="security-list">
          <div class="info-line"><span>Accès aux données</span><p>Chaque lecture et chaque écriture sont contrôlées côté serveur : un visiteur non connecté ne peut pas accéder aux données.</p></div>
          <div class="info-line"><span>Comptes et rôles</span><p>Le rôle administrateur ne peut pas être obtenu depuis le site : il est attribué uniquement par l’équipe TopoNet. Un membre ne peut pas modifier son propre rôle ni son statut.</p></div>
          <div class="info-line"><span>Contenus</span><p>Tout texte saisi par les membres est affiché de façon sécurisée et limité à 500 caractères.</p></div>
        </div>
        <div class="row gap-8 wrap">
          ${mode === 'demo' ? '<button class="btn btn-outline" type="button" data-action="reset-demo">Réinitialiser la démo</button>' : ''}
          <button class="btn btn-primary" type="button" data-action="close-modal">Fermer</button>
        </div>
      </div>
    </div>
  </div>`;
}

function memberModalHtml(userId) {
  const u = userById(userId) || (state.user && state.user.id === userId ? state.user : null);
  if (!u) {
    return `
    <div class="modal-backdrop" data-action="modal-backdrop">
      <div class="modal modal-sm"><div class="modal-body">
        <h2>Membre introuvable</h2>
        <p class="muted">Ce membre n’existe plus ou son profil n’est pas encore chargé.</p>
        <button type="button" class="btn btn-primary" data-action="close-modal">Fermer</button>
      </div></div>
    </div>`;
  }
  const me = state.user;
  const following = state.data.follows.some((f) => f.abonneId === me.id && f.suiviId === u.id);
  const postsCount = state.data.posts.filter((p) => p.auteurId === u.id).length;
  const followers = state.data.follows.filter((f) => f.suiviId === u.id).length;
  const line = (label, value) => (value ? `<div class="info-line"><span>${label}</span><p>${esc(value)}</p></div>` : '');
  return `
  <div class="modal-backdrop" data-action="modal-backdrop">
    <div class="modal" role="dialog" aria-modal="true" aria-label="Profil de ${esc(fullName(u))}">
      <header class="member-modal-head">
        <div class="member-modal-cover"></div>
        <button class="icon-btn modal-x" type="button" data-action="close-modal" aria-label="Fermer">${icon('close')}</button>
        <div class="member-modal-id">
          ${avatar(u, 'xl')}
          <h2>${esc(fullName(u))}</h2>
          <div class="row gap-6 wrap">${roleBadge(u.role)}${u.statut === 'suspendu' ? '<span class="badge badge-danger">Suspendu</span>' : ''}${u.ville ? `<span class="muted small">${icon('pin')} ${esc(u.ville)}</span>` : ''}</div>
          <p class="muted small">${postsCount} publication${postsCount > 1 ? 's' : ''} · ${followers} abonné${followers > 1 ? 's' : ''} · Membre depuis ${formatDate(u.createdAt)}</p>
        </div>
      </header>
      <div class="modal-body">
        ${u.bio ? `<p class="member-modal-bio">${esc(u.bio)}</p>` : '<p class="muted">Pas encore de présentation.</p>'}
        ${line('Formation', u.formation)}
        ${line('Spécialités', u.specialites)}
        ${line('Matériel', u.materiel)}
        ${line('Logiciels', u.logiciels)}
        ${line('Réalisations', u.realisations)}
        <div class="row gap-8 wrap modal-actions">
          ${u.id !== me.id ? `<button type="button" class="btn ${following ? 'btn-outline' : 'btn-primary'}" data-action="follow" data-id="${esc(u.id)}">${following ? 'Suivi(e) — ne plus suivre' : '+ Suivre ce membre'}</button>` : ''}
          <button type="button" class="btn btn-ghost" data-action="close-modal">Fermer</button>
        </div>
      </div>
    </div>
  </div>`;
}

// ---------------------------------------------------------------- actions

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'modal-backdrop') {
    if (event.target === target) closeModal();
    return;
  }
  if (target.disabled) return;
  Promise.resolve(routeClick(action, target)).catch((err) => {
    console.error(err);
    toast((err && err.message) || 'Une erreur est survenue.', 'error');
  });
});

// ---------------------------------------------------------------- projets & topographie

function projectById(id) {
  return state.data.projets.find((p) => p.id === id) || null;
}

function pointsOfProject(projetId) {
  return state.data.points
    .filter((p) => p.projetId === projetId)
    .sort((a, b) => String(a.code || '').localeCompare(String(b.code || ''), 'fr'));
}

function travauxOfProject(projetId) {
  return state.data.travaux
    .filter((t) => t.projetId === projetId)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

function latestResultat(travailId) {
  const list = state.data.resultats
    .filter((r) => r.travailId === travailId)
    .sort((a, b) => (b.calculeLe || 0) - (a.calculeLe || 0));
  if (list.length) return list[0];
  if (state.lastResultat && state.lastResultat.travailId === travailId) return state.lastResultat;
  return null;
}

function canManageProject(projet) {
  return Boolean(projet && (projet.proprietaireId === state.user.id || isAdmin()));
}

function canDeletePoint(point, projet) {
  return Boolean(point && (
    point.auteurId === state.user.id
    || isAdmin()
    || (projet && projet.proprietaireId === state.user.id)
  ));
}

function canDeleteTravail(travail, projet) {
  return Boolean(travail && (
    travail.auteurId === state.user.id
    || isAdmin()
    || (projet && projet.proprietaireId === state.user.id)
  ));
}

function fmtRapport(rapport) {
  if (rapport === null || rapport === undefined) return '∞ (fermeture nulle)';
  const n = Number(rapport);
  if (!Number.isFinite(n) || n > 1e9) return '∞ (fermeture nulle)';
  return `1 / ${formatDecimal(Math.round(n), 0)}`;
}

// ---------------------------------------------------------------- outils topographiques

function renderTools() {
  const tab = state.toolsTab === 'utm' ? 'utm' : 'nivellement';
  return `
  <div class="view-inner">
    <div class="view-head">
      <div>
        <h1>Outils topographiques</h1>
        <p class="muted">Nivellement compensé et conversion de coordonnées — calculs instantanés dans votre navigateur, sans enregistrement.</p>
      </div>
    </div>
    <div class="tabs" role="tablist">
      <button type="button" class="tab ${tab === 'nivellement' ? 'active' : ''}" data-action="tools-tab" data-tab="nivellement" role="tab" aria-selected="${tab === 'nivellement' ? 'true' : 'false'}">Nivellement</button>
      <button type="button" class="tab ${tab === 'utm' ? 'active' : ''}" data-action="tools-tab" data-tab="utm" role="tab" aria-selected="${tab === 'utm' ? 'true' : 'false'}">Conversion UTM</button>
    </div>
    ${tab === 'utm' ? renderUtmTool() : renderNivellementTool()}
  </div>`;
}

function renderNivellementTool() {
  const d = state.nivellementDraft;
  const res = state.nivellementResult;
  return `
  <form id="nivellement-form" class="card pad form topo-form" novalidate>
    <div class="card-title">
      <h2>Calcul de nivellement</h2>
      <p class="muted small">Boucle fermée ou cheminement encadré entre deux altitudes connues. La fermeture est répartie proportionnellement aux distances.</p>
    </div>
    <div class="grid-2">
      <label class="field"><span>Type de nivellement *</span>
        <select id="nivellement-type">
          <option value="boucle" ${d.type === 'boucle' ? 'selected' : ''}>Boucle fermée (retour au départ)</option>
          <option value="encadre" ${d.type === 'encadre' ? 'selected' : ''}>Encadré (départ et arrivée connus)</option>
        </select>
      </label>
      <label class="field"><span>Altitude de départ Z0 (m) *</span>
        <input id="nivellement-z0" data-niv-field="zDepart" type="text" inputmode="decimal" placeholder="Ex. 100.000" value="${esc(d.zDepart)}" />
      </label>
      ${d.type === 'encadre' ? `<label class="field"><span>Altitude d’arrivée (m) *</span>
        <input id="nivellement-z1" data-niv-field="zArrivee" type="text" inputmode="decimal" placeholder="Ex. 101.194" value="${esc(d.zArrivee)}" />
      </label>` : `<div class="field"><span>Altitude d’arrivée</span><p class="muted small">Boucle fermée : la ligne de nivellement revient à l’altitude de départ.</p></div>`}
      <label class="field"><span>Tolérance (cm) *</span>
        <input id="nivellement-tol" data-niv-field="toleranceCm" type="text" inputmode="decimal" value="${esc(d.toleranceCm)}" />
      </label>
    </div>
    <div class="topo-obs-head">
      <h3>Observations (${d.observations.length}/${OBS_MAX})</h3>
      <button type="button" class="btn btn-sm btn-soft" data-action="add-niv-obs" ${d.observations.length >= OBS_MAX ? 'disabled' : ''}>${icon('plus')} Ajouter une station</button>
    </div>
    <div class="topo-obs-list">
      ${d.observations.map((o, i) => `
      <div class="topo-obs-row">
        <span class="topo-obs-num">${i + 1}</span>
        <label class="field"><span>Station *</span><input id="niv-station-${i}" data-niv-field="station" data-niv-index="${i}" type="text" maxlength="40" placeholder="P${i + 1}" value="${esc(o.station)}" /></label>
        <label class="field"><span>Distance (m) *</span><input id="niv-distance-${i}" data-niv-field="distanceM" data-niv-index="${i}" type="text" inputmode="decimal" placeholder="100.000" value="${esc(o.distanceM)}" /></label>
        <label class="field"><span>Dénivelé ΔZ (m) *</span><input id="niv-delta-${i}" data-niv-field="deltaZM" data-niv-index="${i}" type="text" inputmode="decimal" placeholder="+1.200 ou -0.300" value="${esc(o.deltaZM)}" /></label>
        <button type="button" class="icon-btn topo-obs-del" data-action="remove-niv-obs" data-index="${i}" aria-label="Supprimer la station ${i + 1}" ${d.observations.length <= 1 ? 'disabled' : ''}>${icon('trash')}</button>
      </div>`).join('')}
    </div>
    <p class="muted small">Dénivelé positif en montée, négatif en descente. Correction de chaque station : vZ = −fermeture × distance / distance totale.</p>
    <div class="row gap-8 wrap">
      <button class="btn btn-primary" type="submit">${icon('calc')} Calculer le nivellement</button>
      <button class="btn btn-ghost" type="button" data-action="reset-nivellement">Réinitialiser</button>
    </div>
  </form>
  ${res ? renderNivellementResult(res) : ''}`;
}

function renderNivellementResult(res) {
  const conforme = Boolean(res.conforme);
  const stations = Array.isArray(res.stations) ? res.stations : [];
  const derniere = stations.length ? stations[stations.length - 1].altitudeCompensee : res.zArrivee;
  return `
  <section class="card pad topo-panel topo-result" id="nivellement-result">
    <div class="admin-panel-head">
      <div>
        <div class="row gap-8 wrap"><h2>Résultat du nivellement</h2><span class="badge ${conforme ? 'badge-ok' : 'badge-danger'}">${conforme ? 'Conforme' : 'Hors tolérance'}</span></div>
        <p class="muted small">${res.boucle ? 'Boucle fermée' : 'Cheminement encadré'} · fermeture répartie proportionnellement aux distances</p>
      </div>
      <button type="button" class="btn btn-sm btn-ghost" data-action="close-nivellement-result">${icon('close')} Fermer</button>
    </div>
    <div class="topo-kpis">
      <div class="topo-kpi"><span>Longueur totale</span><strong>${formatDecimal(res.sommeDistances, 3)} m</strong></div>
      <div class="topo-kpi"><span>Fermeture altimétrique</span><strong>${formatDecimal(res.fermetureM, 4)} m</strong></div>
      <div class="topo-kpi"><span>Tolérance admise</span><strong>${formatDecimal(res.toleranceM, 4)} m</strong></div>
      <div class="topo-kpi"><span>Conformité</span><strong class="${conforme ? 'ok' : 'ko'}">${conforme ? 'Conforme' : 'Non conforme'}</strong></div>
    </div>
    <div class="table-wrap">
      <table class="table topo-table topo-niv-table">
        <thead>
          <tr>
            <th>Station</th>
            <th class="right">Distance (m)</th>
            <th class="right">Dénivelé (m)</th>
            <th class="right">Correction (m)</th>
            <th class="right">Altitude compensée (m)</th>
          </tr>
        </thead>
        <tbody>
          ${stations.map((s) => `
          <tr>
            <td><strong>${esc(s.station)}</strong></td>
            <td class="right mono">${formatDecimal(s.distanceM, 3)}</td>
            <td class="right mono">${formatDecimal(s.deltaZM, 3)}</td>
            <td class="right mono">${formatDecimal(s.correctionZ, 5)}</td>
            <td class="right mono"><strong>${formatDecimal(s.altitudeCompensee, 3)}</strong></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
    <p class="muted small">Départ : Z = ${formatDecimal(res.zDepart, 3)} m → Arrivée compensée : Z = ${formatDecimal(derniere, 3)} m${res.boucle ? ' (retour à l’altitude de départ)' : ` (altitude connue : ${formatDecimal(res.zArrivee, 3)} m)`}.</p>
  </section>`;
}

function renderUtmTool() {
  const d = state.utmDraft;
  const res = state.utmResult;
  const zoneOptions = (selected) => Object.keys(UTM_ZONES)
    .map((k) => `<option value="${k}" ${String(selected) === k ? 'selected' : ''}>${esc(UTM_ZONES[k].label)}</option>`)
    .join('');
  return `
  <form id="utm-form" class="card pad form topo-form" novalidate>
    <div class="card-title">
      <h2>Conversion de coordonnées UTM</h2>
      <p class="muted small">Projection WGS84 pour les fuseaux UTM 30N (Ouest / Centre) et 31N (Est). Précision millimétrique.</p>
    </div>
    <div class="grid-2">
      <label class="field"><span>Type de conversion *</span>
        <select id="utm-mode">
          <option value="geo2utm" ${d.mode === 'geo2utm' ? 'selected' : ''}>Coordonnées géographiques → UTM</option>
          <option value="utm2geo" ${d.mode === 'utm2geo' ? 'selected' : ''}>UTM → coordonnées géographiques</option>
          <option value="changer" ${d.mode === 'changer' ? 'selected' : ''}>Changer de fuseau UTM</option>
        </select>
      </label>
    </div>
    ${d.mode === 'geo2utm' ? `
    <div class="grid-3">
      <label class="field"><span>Latitude (degrés) *</span>
        <input id="utm-lat" data-utm-field="latitude" type="text" inputmode="decimal" placeholder="Ex. 12.371" value="${esc(d.latitude)}" />
      </label>
      <label class="field"><span>Longitude (degrés) *</span>
        <input id="utm-lon" data-utm-field="longitude" type="text" inputmode="decimal" placeholder="Ex. -1.519" value="${esc(d.longitude)}" />
      </label>
      <label class="field"><span>Fuseau UTM *</span>
        <select id="utm-zone" data-utm-field="zone">${zoneOptions(d.zone)}</select>
      </label>
    </div>` : d.mode === 'utm2geo' ? `
    <div class="grid-3">
      <label class="field"><span>X — Est (m) *</span>
        <input id="utm-x" data-utm-field="x" type="text" inputmode="decimal" placeholder="Ex. 661012.875" value="${esc(d.x)}" />
      </label>
      <label class="field"><span>Y — Nord (m) *</span>
        <input id="utm-y" data-utm-field="y" type="text" inputmode="decimal" placeholder="Ex. 1368024.536" value="${esc(d.y)}" />
      </label>
      <label class="field"><span>Fuseau UTM *</span>
        <select id="utm-zone" data-utm-field="zone">${zoneOptions(d.zone)}</select>
      </label>
    </div>` : `
    <div class="grid-2">
      <label class="field"><span>X — Est (m) *</span>
        <input id="utm-x" data-utm-field="x" type="text" inputmode="decimal" placeholder="Ex. 661012.875" value="${esc(d.x)}" />
      </label>
      <label class="field"><span>Y — Nord (m) *</span>
        <input id="utm-y" data-utm-field="y" type="text" inputmode="decimal" placeholder="Ex. 1368024.536" value="${esc(d.y)}" />
      </label>
      <label class="field"><span>Fuseau de départ *</span>
        <select id="utm-zone-from" data-utm-field="zoneFrom">${zoneOptions(d.zoneFrom)}</select>
      </label>
      <label class="field"><span>Fuseau d’arrivée *</span>
        <select id="utm-zone-to" data-utm-field="zoneTo">${zoneOptions(d.zoneTo)}</select>
      </label>
    </div>`}
    <p class="muted small">Coordonnées X = Est, Y = Nord en mètres. Les latitudes sont positives au nord, les longitudes négatives à l’ouest du méridien de Greenwich.</p>
    <div class="row gap-8 wrap">
      <button class="btn btn-primary" type="submit">${icon('calc')} Convertir</button>
      <button class="btn btn-ghost" type="button" data-action="reset-utm">Réinitialiser</button>
    </div>
  </form>
  ${res ? renderUtmResult(res) : ''}`;
}

function renderUtmResult(res) {
  let titre = 'Coordonnées UTM';
  let kpis = '';
  let note = '';
  if (res.mode === 'geo2utm') {
    titre = 'Coordonnées UTM';
    kpis = `
      <div class="topo-kpi"><span>X — Est</span><strong>${formatDecimal(res.x, 3)} m</strong></div>
      <div class="topo-kpi"><span>Y — Nord</span><strong>${formatDecimal(res.y, 3)} m</strong></div>
      <div class="topo-kpi"><span>Fuseau</span><strong>UTM ${res.zone}N</strong></div>
      <div class="topo-kpi"><span>Code EPSG</span><strong>${res.epsg}</strong></div>`;
    note = 'Conversion des coordonnées géographiques WGS84 vers la projection UTM.';
  } else if (res.mode === 'utm2geo') {
    titre = 'Coordonnées géographiques';
    kpis = `
      <div class="topo-kpi"><span>Latitude</span><strong>${formatDecimal(res.latitudeDeg, 8)}°</strong></div>
      <div class="topo-kpi"><span>Longitude</span><strong>${formatDecimal(res.longitudeDeg, 8)}°</strong></div>
      <div class="topo-kpi"><span>Fuseau source</span><strong>UTM ${res.zone}N</strong></div>
      <div class="topo-kpi"><span>Code EPSG</span><strong>${res.epsg}</strong></div>`;
    note = 'Conversion de la projection UTM vers les coordonnées géographiques WGS84.';
  } else {
    const zFrom = UTM_ZONES[res.from];
    const zTo = UTM_ZONES[res.to];
    titre = 'Changement de fuseau';
    kpis = `
      <div class="topo-kpi"><span>X — Est</span><strong>${formatDecimal(res.x, 3)} m</strong></div>
      <div class="topo-kpi"><span>Y — Nord</span><strong>${formatDecimal(res.y, 3)} m</strong></div>
      <div class="topo-kpi"><span>Fuseau d’arrivée</span><strong>UTM ${res.zone}N</strong></div>
      <div class="topo-kpi"><span>Code EPSG</span><strong>${res.epsg}</strong></div>`;
    note = `Conversion directe du fuseau ${zFrom ? zFrom.label : res.from} vers ${zTo ? zTo.label : res.to}, en passant par les coordonnées géographiques.`;
  }
  return `
  <section class="card pad topo-panel topo-result" id="utm-result">
    <div class="admin-panel-head">
      <div>
        <h2>${esc(titre)}</h2>
        <p class="muted small">${esc(note)}</p>
      </div>
      <button type="button" class="btn btn-sm btn-ghost" data-action="close-utm-result">${icon('close')} Fermer</button>
    </div>
    <div class="topo-kpis">${kpis}</div>
  </section>`;
}

function renderProjects() {
  const projets = [...state.data.projets]
    .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  const active = state.activeProjectId ? projectById(state.activeProjectId) : null;
  if (state.activeProjectId && !active) {
    state.activeProjectId = null;
    state.openTravailId = null;
  }
  if (active) return renderProjectDetail(active);

  return `
  <div class="view-inner">
    <div class="view-head">
      <div>
        <h1>Projets topographiques</h1>
        <p class="muted">Points connus, cheminements encadrés ou fermés et compensation de Bowditch — calculés dans le navigateur avec le même moteur que l’application mobile.</p>
      </div>
      <button type="button" class="btn btn-primary" data-action="toggle-project-form">
        ${icon(state.projectFormOpen ? 'close' : 'plus')} ${state.projectFormOpen ? 'Fermer' : 'Nouveau projet'}
      </button>
    </div>

    ${state.projectFormOpen ? renderProjectForm() : ''}

    ${projets.length
      ? `<div class="topo-projects">${projets.map((p) => renderProjectCard(p)).join('')}</div>`
      : renderEmpty('Aucun projet', 'Créez votre premier projet topographique pour saisir des points connus et calculer des cheminements.')}
  </div>`;
}

function renderProjectForm() {
  return `
  <form id="project-form" class="card pad form topo-form" novalidate>
    <div class="card-title">
      <h2>Nouveau projet</h2>
      <p class="muted small">Un projet regroupe des points connus (X, Y, Z) et des cheminements rattachés à un fuseau UTM et une référence altimétrique.</p>
    </div>
    <label class="field"><span>Nom du projet *</span>
      <input id="project-nom" name="nom" type="text" maxlength="120" required placeholder="Ex. Lotissement Les Palmiers — voirie" />
    </label>
    <label class="field"><span>Description</span>
      <textarea id="project-description" name="description" maxlength="500" rows="2" placeholder="Localisation, objet des travaux, remarques…"></textarea>
    </label>
    <div class="grid-2">
      <label class="field"><span>Fuseau UTM *</span>
        <select id="project-fuseau" name="fuseauUtm">
          ${FUSEAUX_UTM.map((f) => `<option value="${f}">${esc(FUSEAU_LABELS[f])}</option>`).join('')}
        </select>
      </label>
      <label class="field"><span>Référence altimétrique *</span>
        <select id="project-reference" name="referenceZ">
          ${Object.keys(REF_Z_LABELS).map((k) => `<option value="${k}">${esc(REF_Z_LABELS[k])}</option>`).join('')}
        </select>
      </label>
      <label class="field"><span>Altitude de référence Z0 (m)</span>
        <input id="project-zref" name="zReference" type="text" inputmode="decimal" placeholder="Obligatoire si Z relatif — ex. 300" />
        <small class="muted">Nécessaire lorsque la référence est « Z relatif ».</small>
      </label>
      <div class="field"><span>Origine du repère (facultatif)</span>
        <div class="row gap-8">
          <input id="project-origine-x" name="origineX" type="text" inputmode="decimal" placeholder="X0" aria-label="Origine X" />
          <input id="project-origine-y" name="origineY" type="text" inputmode="decimal" placeholder="Y0" aria-label="Origine Y" />
        </div>
      </div>
      <label class="field"><span>Tolérance absolue (cm) *</span>
        <input id="project-tol-cm" name="toleranceCm" type="text" inputmode="decimal" value="2" required />
        <small class="muted">Plafond de fermeture tolérée sur un cheminement.</small>
      </label>
      <label class="field"><span>Tolérance relative (1 / N) *</span>
        <input id="project-tol-denom" name="toleranceRelativeDenominateur" type="text" inputmode="numeric" value="10000" required />
        <small class="muted">Ex. 10 000 → tolérance = longueur / 10 000.</small>
      </label>
    </div>
    <div class="row gap-8 wrap">
      <button class="btn btn-primary" type="submit">${icon('check')} Créer le projet</button>
      <button class="btn btn-ghost" type="button" data-action="toggle-project-form">Annuler</button>
    </div>
  </form>`;
}

function renderProjectCard(p) {
  const owner = userById(p.proprietaireId);
  const nbPoints = state.data.points.filter((x) => x.projetId === p.id).length;
  const nbTravaux = state.data.travaux.filter((x) => x.projetId === p.id).length;
  const zRef = p.referenceZ === 'relatif' && p.zReference !== null && p.zReference !== undefined
    ? ` · Z0 ${formatDecimal(p.zReference, 3)} m` : '';
  return `
  <article class="card topo-project-card">
    <div class="topo-project-head">
      <div class="topo-project-title">
        <span class="topo-project-ic">${icon('folder')}</span>
        <div>
          <h3>${esc(p.nom)}</h3>
          <p class="muted small">${esc(p.description || 'Pas de description.')}</p>
        </div>
      </div>
      <button type="button" class="btn btn-sm btn-soft" data-action="open-project" data-id="${esc(p.id)}">Ouvrir ${icon('back')}</button>
    </div>
    <div class="topo-meta">
      <span class="badge badge-soft">${esc(FUSEAU_COURT[p.fuseauUtm] || `UTM ${p.fuseauUtm}`)}</span>
      <span class="badge badge-soft">${esc(REF_Z_COURT[p.referenceZ] || p.referenceZ)}${esc(zRef)}</span>
      <span class="badge badge-soft">Tol. ${formatDecimal(p.toleranceCm, 2)} cm · 1/${formatDecimal(p.toleranceRelativeDenominateur, 0)}</span>
    </div>
    <div class="topo-project-foot">
      <span class="muted small">${nbPoints} point${nbPoints > 1 ? 's' : ''} · ${nbTravaux} cheminement${nbTravaux > 1 ? 's' : ''} · ${esc(owner ? fullName(owner) : 'Membre')} · ${formatDate(p.updatedAt || p.createdAt)}</span>
    </div>
  </article>`;
}

function renderProjectDetail(projet) {
  const points = pointsOfProject(projet.id);
  const travaux = travauxOfProject(projet.id);
  const mine = canManageProject(projet);
  const owner = userById(projet.proprietaireId);
  const tabs = [
    ['infos', 'Informations'],
    ['points', `Points (${points.length})`],
    ['cheminements', `Cheminements (${travaux.length})`],
  ];
  return `
  <div class="view-inner">
    <div class="topo-back-row">
      <button type="button" class="btn btn-ghost btn-sm" data-action="back-projects">${icon('back')} Tous les projets</button>
    </div>

    <section class="card pad topo-hero">
      <div class="topo-hero-head">
        <div>
          <h1>${esc(projet.nom)}</h1>
          <p class="muted">${esc(projet.description || 'Pas de description.')}</p>
        </div>
        ${mine ? `<button type="button" class="btn btn-sm btn-danger-soft" data-action="delete-project" data-id="${esc(projet.id)}">${icon('trash')} Supprimer</button>` : ''}
      </div>
      <div class="topo-meta">
        <span class="badge badge-soft">${esc(FUSEAU_COURT[projet.fuseauUtm] || `UTM ${projet.fuseauUtm}`)}</span>
        <span class="badge badge-soft">${esc(REF_Z_COURT[projet.referenceZ] || projet.referenceZ)}${projet.referenceZ === 'relatif' && projet.zReference !== null && projet.zReference !== undefined ? ` · Z0 ${formatDecimal(projet.zReference, 3)} m` : ''}</span>
        <span class="badge badge-soft">Tol. ${formatDecimal(projet.toleranceCm, 2)} cm</span>
        <span class="badge badge-soft">1 / ${formatDecimal(projet.toleranceRelativeDenominateur, 0)}</span>
      </div>
      <p class="muted small">Créé par ${esc(owner ? fullName(owner) : 'un membre')} · mis à jour le ${formatDate(projet.updatedAt || projet.createdAt)}</p>
    </section>

    <div class="tabs" role="tablist">
      ${tabs.map(([key, label]) => `<button type="button" class="tab ${state.projectTab === key ? 'active' : ''}" data-action="project-tab" data-tab="${key}" role="tab" aria-selected="${state.projectTab === key ? 'true' : 'false'}">${label}</button>`).join('')}
    </div>

    ${state.projectTab === 'points' ? renderProjectPoints(projet, points)
      : state.projectTab === 'cheminements' ? renderProjectTravaux(projet, points, travaux)
      : renderProjectInfos(projet, points, travaux)}
  </div>`;
}

function renderProjectInfos(projet, points, travaux) {
  const owner = userById(projet.proprietaireId);
  const conformeCount = travaux.filter((t) => {
    const r = latestResultat(t.id);
    return r && r.conforme;
  }).length;
  const z0 = projet.referenceZ === 'relatif' && projet.zReference !== null && projet.zReference !== undefined
    ? ` — Z0 = ${formatDecimal(projet.zReference, 3)} m` : '';
  return `
  <section class="stats-grid topo-stats">
    <div class="card stat-card"><span>Points</span><strong>${points.length}</strong><small>points connus</small></div>
    <div class="card stat-card"><span>Cheminements</span><strong>${travaux.length}</strong><small>travaux calculés</small></div>
    <div class="card stat-card"><span>Conformes</span><strong>${conformeCount}</strong><small>fermeture ≤ tolérance</small></div>
  </section>

  <section class="card pad topo-panel">
    <div class="card-title">
      <h2>Paramètres du projet</h2>
      <p class="muted small">Utilisés par défaut pour chaque nouveau cheminement du projet.</p>
    </div>
    <dl class="topo-dl">
      <div><dt>Propriétaire</dt><dd>${esc(owner ? fullName(owner) : 'Membre')}</dd></div>
      <div><dt>Système de coordonnées</dt><dd>${esc(FUSEAU_COURT[projet.fuseauUtm] || `UTM ${projet.fuseauUtm}`)}</dd></div>
      <div><dt>Référence altimétrique</dt><dd>${esc(REF_Z_LABELS[projet.referenceZ] || projet.referenceZ)}${esc(z0)}</dd></div>
      <div><dt>Tolérance absolue</dt><dd>${formatDecimal(projet.toleranceCm, 2)} cm</dd></div>
      <div><dt>Tolérance relative</dt><dd>1 / ${formatDecimal(projet.toleranceRelativeDenominateur, 0)} (longueur du cheminement)</dd></div>
      <div><dt>Origine du repère</dt><dd>${projet.origineX !== null && projet.origineX !== undefined ? `X0 = ${formatDecimal(projet.origineX, 3)} m · Y0 = ${formatDecimal(projet.origineY, 3)} m` : 'Non renseignée'}</dd></div>
    </dl>
  </section>

  <section class="card pad topo-panel">
    <div class="card-title"><h2>Déroulé conseillé</h2></div>
    <ol class="topo-steps">
      <li><strong>Saisir les points connus</strong> — bornes, repères ou stations avec X, Y, Z (et la précision si elle est connue).</li>
      <li><strong>Créer le cheminement</strong> — encadré entre deux points connus, ou fermé en boucle ; angles en grades, distances en mètres.</li>
      <li><strong>Lire le calcul</strong> — gisements, dX/dY, fermeture (fX, fY), tolérances, conformité et stations compensées par Bowditch.</li>
    </ol>
    <div class="row gap-8 wrap">
      <button type="button" class="btn btn-soft" data-action="project-tab" data-tab="points">${icon('pin')} Gérer les points</button>
      <button type="button" class="btn btn-primary" data-action="project-tab" data-tab="cheminements">${icon('route')} Ouvrir les cheminements</button>
    </div>
  </section>`;
}

function renderProjectPoints(projet, points) {
  const me = state.user;
  const d = state.pointDraft;
  const panel = state.projectPanel === 'point';
  return `
  <section class="card pad topo-panel">
    <div class="admin-panel-head">
      <div>
        <h2>Points connus (${points.length})</h2>
        <p class="muted small">Tout nouveau point est créé « Non vérifié » et doit être contrôlé par un autre membre que son auteur.</p>
      </div>
      <button type="button" class="btn btn-primary btn-sm" data-action="toggle-project-panel" data-panel="point">${icon(panel ? 'close' : 'plus')} ${panel ? 'Fermer' : 'Ajouter un point'}</button>
    </div>
    ${panel ? `
    <form id="point-form" class="form topo-subform" novalidate>
      <div class="grid-3">
        <label class="field"><span>Code du point *</span><input id="point-code" data-point-field="code" type="text" maxlength="40" required placeholder="Ex. BORNE-1" value="${esc(d.code)}" /></label>
        <label class="field"><span>X (Est, m) *</span><input id="point-x" data-point-field="x" type="text" inputmode="decimal" required placeholder="450000.000" value="${esc(d.x)}" /></label>
        <label class="field"><span>Y (Nord, m) *</span><input id="point-y" data-point-field="y" type="text" inputmode="decimal" required placeholder="1350000.000" value="${esc(d.y)}" /></label>
        <label class="field"><span>Z (m) *</span><input id="point-z" data-point-field="z" type="text" inputmode="decimal" required placeholder="300.000" value="${esc(d.z)}" /></label>
        <label class="field"><span>Précision (cm)</span><input id="point-precision" data-point-field="precisionCm" type="text" inputmode="decimal" placeholder="Facultatif" value="${esc(d.precisionCm)}" /></label>
        <label class="field"><span>Méthode d’obtention</span><input id="point-methode" data-point-field="methode" type="text" maxlength="120" placeholder="GNSS statique, station totale…" value="${esc(d.methode)}" /></label>
      </div>
      <p class="muted small">Coordonnées enregistrées dans le système du projet : ${esc(FUSEAU_COURT[projet.fuseauUtm] || `UTM ${projet.fuseauUtm}`)} · ${esc(REF_Z_COURT[projet.referenceZ] || projet.referenceZ)}.</p>
      <div class="row gap-8 wrap">
        <button class="btn btn-primary" type="submit">${icon('check')} Enregistrer le point</button>
        <button class="btn btn-ghost" type="button" data-action="toggle-project-panel" data-panel="point">Annuler</button>
      </div>
    </form>` : ''}
  </section>

  ${points.length ? `
  <div class="table-wrap">
    <table class="table topo-table">
      <thead><tr><th>Code</th><th class="right">X (m)</th><th class="right">Y (m)</th><th class="right">Z (m)</th><th>Précision</th><th>Méthode</th><th>Statut</th><th>Auteur</th><th class="right">Actions</th></tr></thead>
      <tbody>
        ${points.map((p) => {
          const auteur = userById(p.auteurId);
          const verif = p.verifieParId ? userById(p.verifieParId) : null;
          const verified = p.statut === 'Vérifié';
          const canVerify = p.auteurId !== me.id && !(verified && p.verifieParId === me.id);
          const canDel = canDeletePoint(p, projet);
          const precision = p.precisionCm !== null && p.precisionCm !== undefined ? `${formatDecimal(p.precisionCm, 2)} cm` : '—';
          return `
          <tr>
            <td><strong>${esc(p.code)}</strong></td>
            <td class="right mono">${formatDecimal(p.x, 3)}</td>
            <td class="right mono">${formatDecimal(p.y, 3)}</td>
            <td class="right mono">${formatDecimal(p.z, 3)}</td>
            <td class="mono">${precision}</td>
            <td class="muted small">${esc(p.methode || '—')}</td>
            <td>
              <span class="badge ${verified ? 'badge-ok' : 'badge-soft'}">${verified ? 'Vérifié' : 'Non vérifié'}</span>
              ${verified && verif ? `<small class="muted topo-verif">par ${esc(fullName(verif))}</small>` : ''}
            </td>
            <td class="muted small">${esc(auteur ? fullName(auteur) : '—')}</td>
            <td class="right">
              <div class="row gap-6 topo-actions">
                ${canVerify ? `<button type="button" class="btn btn-sm btn-soft" data-action="verify-point" data-id="${esc(p.id)}">${icon('check')} ${verified ? 'Re-vérifier' : 'Vérifier'}</button>` : ''}
                ${canDel ? `<button type="button" class="btn btn-sm btn-danger-soft" data-action="delete-point" data-id="${esc(p.id)}" aria-label="Supprimer le point ${esc(p.code)}">${icon('trash')}</button>` : ''}
              </div>
            </td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
  </div>` : renderEmpty('Aucun point connu', 'Ajoutez au moins un point (deux pour un cheminement encadré) avec ses coordonnées X, Y et Z.')}`;
}

function renderProjectTravaux(projet, points, travaux) {
  const open = state.openTravailId ? travaux.find((t) => t.id === state.openTravailId) : null;
  const panel = state.projectPanel === 'cheminement';
  return `
  ${open ? renderTravailDetail(projet, open) : ''}

  <section class="card pad topo-panel">
    <div class="admin-panel-head">
      <div>
        <h2>Cheminements (${travaux.length})</h2>
        <p class="muted small">Angles en grades (400 g = tour complet), gisements depuis le Nord, distances en mètres. Compensation proportionnelle aux distances (Bowditch).</p>
      </div>
      <button type="button" class="btn btn-primary btn-sm" data-action="toggle-project-panel" data-panel="cheminement">${icon(panel ? 'close' : 'plus')} ${panel ? 'Fermer' : 'Nouveau cheminement'}</button>
    </div>
    ${panel ? renderCheminementForm(projet, points) : ''}
  </section>

  ${travaux.length
    ? `<ul class="topo-travaux">${travaux.map((t) => renderTravailCard(projet, t)).join('')}</ul>`
    : renderEmpty('Aucun cheminement', 'Créez un cheminement encadré (départ et arrivée connus) ou fermé (boucle) pour calculer fermeture, tolérances et stations compensées.')}`;
}

function renderCheminementForm(projet, points) {
  const d = state.cheminementDraft;
  const optionsPoints = (selected) => points
    .map((p) => `<option value="${esc(p.id)}" ${p.id === selected ? 'selected' : ''}>${esc(p.code)} (${formatDecimal(p.x, 2)} ; ${formatDecimal(p.y, 2)})</option>`)
    .join('');
  return `
  <form id="cheminement-form" class="form topo-subform" novalidate>
    <div class="grid-2">
      <label class="field"><span>Nom du cheminement *</span>
        <input id="cheminement-nom" type="text" maxlength="120" required placeholder="Ex. Cheminement BORNE-A → BORNE-B" value="${esc(d.nom)}" />
      </label>
      <label class="field"><span>Type de cheminement *</span>
        <select id="cheminement-type">
          ${Object.keys(TYPE_CHEMINEMENT_LABELS).map((k) => `<option value="${k}" ${d.type === k ? 'selected' : ''}>${esc(TYPE_CHEMINEMENT_LABELS[k])}</option>`).join('')}
        </select>
      </label>
      <label class="field"><span>Gisement initial (grades) *</span>
        <input id="cheminement-gisement" type="text" inputmode="decimal" required placeholder="0 à 400" value="${esc(d.gisementInitialG)}" />
        <small class="muted">Gisement du premier tronçon depuis le Nord (sens horaire), de 0 à 400 g.</small>
      </label>
      <label class="field"><span>Sens des angles horizontaux *</span>
        <select id="cheminement-sens">
          ${Object.keys(SENS_ANGLES_LABELS).map((k) => `<option value="${k}" ${d.sensAngles === k ? 'selected' : ''}>${esc(SENS_ANGLES_LABELS[k])}</option>`).join('')}
        </select>
      </label>
      <label class="field"><span>Point de départ${d.type === 'encadre' ? ' *' : ''}</span>
        <select id="cheminement-depart">
          <option value="">— ${d.type === 'encadre' ? 'Choisir un point' : 'Aucun (origine 0 ; 0)'} —</option>
          ${optionsPoints(d.pointDepartId)}
        </select>
      </label>
      ${d.type === 'encadre' ? `<label class="field"><span>Point d’arrivée *</span>
        <select id="cheminement-arrivee">
          <option value="">— Choisir un point —</option>
          ${optionsPoints(d.pointArriveeId)}
        </select>
      </label>` : ''}
    </div>
    ${d.type === 'encadre' && points.length < 2 ? `<div class="alert alert-warn">Un cheminement encadré exige deux points connus distincts dans ce projet. Ajoutez d’abord des points dans l’onglet « Points ».</div>` : ''}
    <div class="topo-obs-head">
      <h3>Observations (${d.observations.length}/${OBS_MAX})</h3>
      <button type="button" class="btn btn-sm btn-soft" data-action="add-observation" ${d.observations.length >= OBS_MAX ? 'disabled' : ''}>${icon('plus')} Ajouter une station</button>
    </div>
    <div class="topo-obs-list">
      ${d.observations.map((o, i) => `
      <div class="topo-obs-row">
        <span class="topo-obs-num">${i + 1}</span>
        <label class="field"><span>Station *</span><input id="obs-station-${i}" data-obs-field="station" data-obs-index="${i}" type="text" maxlength="40" placeholder="P${i + 1}" value="${esc(o.station)}" /></label>
        <label class="field"><span>Angle horizontal (g) *</span><input id="obs-angle-${i}" data-obs-field="angleG" data-obs-index="${i}" type="text" inputmode="decimal" placeholder="100.0000" value="${esc(o.angleG)}" /></label>
        <label class="field"><span>Distance (m) *</span><input id="obs-distance-${i}" data-obs-field="distanceM" data-obs-index="${i}" type="text" inputmode="decimal" placeholder="100.000" value="${esc(o.distanceM)}" /></label>
        <button type="button" class="icon-btn topo-obs-del" data-action="remove-observation" data-index="${i}" aria-label="Supprimer la station ${i + 1}" ${d.observations.length <= 1 ? 'disabled' : ''}>${icon('trash')}</button>
      </div>`).join('')}
    </div>
    <p class="muted small">Chaque ligne décrit le tronçon qui suit la station : l’angle est appliqué au gisement précédent (à droite : + angle, à gauche : − angle), puis le tronçon est tracé avec la distance saisie.</p>
    <div class="row gap-8 wrap">
      <button class="btn btn-primary" type="submit">${icon('calc')} Calculer le cheminement</button>
      <button class="btn btn-ghost" type="button" data-action="toggle-project-panel" data-panel="cheminement">Annuler</button>
    </div>
  </form>`;
}

function renderTravailCard(projet, t) {
  const res = latestResultat(t.id);
  const auteur = userById(t.auteurId);
  const depart = t.pointDepartId ? state.data.points.find((p) => p.id === t.pointDepartId) : null;
  const arrivee = t.pointArriveeId ? state.data.points.find((p) => p.id === t.pointArriveeId) : null;
  const canDel = canDeleteTravail(t, projet);
  const isOpen = state.openTravailId === t.id;
  const trajet = t.type === 'encadre'
    ? (depart && arrivee ? `${esc(depart.code)} → ${esc(arrivee.code)}` : 'points manquants')
    : (depart ? `boucle depuis ${esc(depart.code)}` : 'boucle fermée');
  return `
  <li class="card topo-travail-card ${isOpen ? 'is-open' : ''}">
    <div class="topo-travail-head">
      <div>
        <div class="row gap-6 wrap">
          <strong>${esc(t.nom)}</strong>
          <span class="badge badge-soft">${esc(TYPE_CHEMINEMENT_COURT[t.type] || t.type)}</span>
          ${res ? `<span class="badge ${res.conforme ? 'badge-ok' : 'badge-danger'}">${res.conforme ? 'Conforme' : 'Hors tolérance'}</span>` : ''}
        </div>
        <p class="muted small">${esc(auteur ? fullName(auteur) : 'Membre')} · ${formatDate(t.createdAt)} · ${trajet} · ${t.observations.length} station${t.observations.length > 1 ? 's' : ''}</p>
      </div>
      <div class="row gap-6 wrap topo-travail-actions">
        <button type="button" class="btn btn-sm ${isOpen ? 'btn-outline' : 'btn-soft'}" data-action="open-travail" data-id="${esc(t.id)}">${icon('calc')} ${isOpen ? 'Masquer' : 'Voir le calcul'}</button>
        <button type="button" class="btn btn-sm btn-ghost" data-action="recalc-travail" data-id="${esc(t.id)}">Recalculer</button>
        ${canDel ? `<button type="button" class="btn btn-sm btn-danger-soft" data-action="delete-travail" data-id="${esc(t.id)}" aria-label="Supprimer le cheminement">${icon('trash')}</button>` : ''}
      </div>
    </div>
    ${res ? `<div class="topo-travail-meta">
      <span><small>Longueur</small><strong>${formatDecimal(res.sommeDistances, 3)} m</strong></span>
      <span><small>Fermeture</small><strong>${formatDecimal(res.fermetureM, 4)} m</strong></span>
      <span><small>Tolérance</small><strong>${formatDecimal(res.toleranceM, 4)} m</strong></span>
      <span><small>Rapport</small><strong>${fmtRapport(res.rapportFermeture)}</strong></span>
    </div>` : ''}
  </li>`;
}

function renderTravailDetail(projet, t) {
  const res = latestResultat(t.id);
  const depart = t.pointDepartId ? state.data.points.find((p) => p.id === t.pointDepartId) : null;
  const arrivee = t.pointArriveeId ? state.data.points.find((p) => p.id === t.pointArriveeId) : null;
  if (!res) {
    return `
    <section class="card pad topo-panel topo-result" id="travail-detail">
      <div class="admin-panel-head">
        <div>
          <h2>${esc(t.nom)}</h2>
          <p class="muted small">Aucun résultat enregistré pour ce cheminement. Utilisez « Recalculer » pour relancer le calcul à partir des points actuels.</p>
        </div>
        <div class="row gap-6 wrap">
          <button type="button" class="btn btn-sm btn-soft" data-action="recalc-travail" data-id="${esc(t.id)}">Recalculer</button>
          <button type="button" class="btn btn-sm btn-ghost" data-action="open-travail" data-id="${esc(t.id)}">${icon('close')} Fermer</button>
        </div>
      </div>
    </section>`;
  }
  const conforme = Boolean(res.conforme);
  const calcBy = userById(res.calculeParId);
  const trajet = t.type === 'encadre' && depart && arrivee ? ` · ${esc(depart.code)} → ${esc(arrivee.code)}` : '';
  return `
  <section class="card pad topo-panel topo-result" id="travail-detail">
    <div class="admin-panel-head">
      <div>
        <div class="row gap-8 wrap"><h2>${esc(t.nom)}</h2><span class="badge ${conforme ? 'badge-ok' : 'badge-danger'}">${conforme ? 'Conforme' : 'Hors tolérance'}</span></div>
        <p class="muted small">${esc(TYPE_CHEMINEMENT_LABELS[t.type] || t.type)} · ${esc(SENS_ANGLES_LABELS[t.sensAngles] || t.sensAngles)} · gisement initial ${formatDecimal(t.gisementInitialG, 4)} g${trajet}${calcBy ? ` · calculé par ${esc(fullName(calcBy))} le ${formatDate(res.calculeLe)}` : ''}</p>
      </div>
      <div class="row gap-6 wrap">
        <button type="button" class="btn btn-sm btn-soft" data-action="recalc-travail" data-id="${esc(t.id)}">Recalculer</button>
        <button type="button" class="btn btn-sm btn-ghost" data-action="open-travail" data-id="${esc(t.id)}">${icon('close')} Fermer</button>
      </div>
    </div>

    <div class="topo-kpis">
      <div class="topo-kpi"><span>Longueur totale</span><strong>${formatDecimal(res.sommeDistances, 3)} m</strong></div>
      <div class="topo-kpi"><span>Fermeture fX</span><strong>${formatDecimal(res.fx, 4)} m</strong></div>
      <div class="topo-kpi"><span>Fermeture fY</span><strong>${formatDecimal(res.fy, 4)} m</strong></div>
      <div class="topo-kpi"><span>Fermeture linéaire</span><strong>${formatDecimal(res.fermetureM, 4)} m</strong></div>
      <div class="topo-kpi"><span>Tolérance admise</span><strong>${formatDecimal(res.toleranceM, 4)} m</strong></div>
      <div class="topo-kpi"><span>Rapport de fermeture</span><strong>${fmtRapport(res.rapportFermeture)}</strong></div>
      <div class="topo-kpi"><span>Conformité</span><strong class="${conforme ? 'ok' : 'ko'}">${conforme ? 'Conforme' : 'Non conforme'}</strong></div>
    </div>
    <p class="muted small">Tolérance = min(${formatDecimal(projet.toleranceCm, 2)} cm ; longueur / ${formatDecimal(projet.toleranceRelativeDenominateur, 0)}) = ${formatDecimal(res.toleranceM, 4)} m. Compensation Bowditch : vX = −fX × d / Σd, vY = −fY × d / Σd.</p>

    <div class="table-wrap">
      <table class="table topo-table topo-stations">
        <thead>
          <tr>
            <th>Station</th>
            <th class="right">Gisement (g)</th>
            <th class="right">Angle (g)</th>
            <th class="right">Distance (m)</th>
            <th class="right">dX (m)</th>
            <th class="right">dY (m)</th>
            <th class="right">X brut (m)</th>
            <th class="right">Y brut (m)</th>
            <th class="right">Corr. X (m)</th>
            <th class="right">Corr. Y (m)</th>
            <th class="right">X compensé (m)</th>
            <th class="right">Y compensé (m)</th>
          </tr>
        </thead>
        <tbody>
          ${(res.stations || []).map((s) => `
          <tr>
            <td><strong>${esc(s.station)}</strong></td>
            <td class="right mono">${formatDecimal(s.gisementG, 4)}</td>
            <td class="right mono">${formatDecimal(s.angleG, 4)}</td>
            <td class="right mono">${formatDecimal(s.distanceM, 3)}</td>
            <td class="right mono">${formatDecimal(s.dx, 4)}</td>
            <td class="right mono">${formatDecimal(s.dy, 4)}</td>
            <td class="right mono">${formatDecimal(s.x, 4)}</td>
            <td class="right mono">${formatDecimal(s.y, 4)}</td>
            <td class="right mono">${formatDecimal(s.correctionX, 5)}</td>
            <td class="right mono">${formatDecimal(s.correctionY, 5)}</td>
            <td class="right mono"><strong>${formatDecimal(s.xCompense, 4)}</strong></td>
            <td class="right mono"><strong>${formatDecimal(s.yCompense, 4)}</strong></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
    <p class="muted small">Départ : X = ${formatDecimal(res.xDepart, 4)} m · Y = ${formatDecimal(res.yDepart, 4)} m → Arrivée compensée : X = ${formatDecimal(res.xArriveeCompense, 4)} m · Y = ${formatDecimal(res.yArriveeCompense, 4)} m.</p>
  </section>`;
}

async function routeClick(action, el) {
  const id = el.dataset.id || '';
  switch (action) {
    case 'switch-auth':
      state.authMode = el.dataset.mode === 'register' ? 'register' : 'login';
      state.authError = '';
      render();
      break;

    case 'fill-demo': {
      if (state.authMode !== 'login') { state.authMode = 'login'; render(); }
      const email = document.getElementById('auth-email');
      const pass = document.getElementById('auth-password');
      state.authEmail = 'admin@toponet.app';
      state.authError = '';
      if (email) email.value = state.authEmail;
      if (pass) pass.value = 'toponet2026';
      if (pass) pass.focus();
      break;
    }

    case 'nav':
      state.view = el.dataset.view || 'feed';
      state.modal = null;
      render();
      try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch { window.scrollTo(0, 0); }
      break;

    case 'logout':
      await store.logout();
      break;

    case 'open-settings':
      state.modal = { type: 'settings' };
      renderModal(true);
      break;

    case 'close-modal':
      closeModal();
      break;

    case 'confirm-yes': {
      const m = state.modal;
      state.modal = null;
      renderModal(true);
      if (m && m.resolve) m.resolve(true);
      break;
    }

    case 'confirm-no':
      closeModal();
      break;

    case 'open-member':
      state.modal = { type: 'member', id };
      renderModal(true);
      break;

    case 'feed-filter':
      state.feedFilter = el.dataset.filter || 'tous';
      render();
      break;

    case 'toggle-like':
      await store.toggleLike(id);
      break;

    case 'toggle-comments': {
      if (state.openComments.has(id)) state.openComments.delete(id);
      else state.openComments.add(id);
      render();
      if (state.openComments.has(id)) {
        const input = document.getElementById(`comment-input-${id}`);
        if (input) input.focus();
      }
      break;
    }

    case 'follow': {
      const wasFollowing = state.data.follows.some((f) => f.abonneId === state.user.id && f.suiviId === id);
      await store.toggleFollow(id);
      if (state.modal && state.modal.type === 'member') renderModal(true);
      if (wasFollowing) toast('Vous ne suivez plus ce membre.', 'info');
      else toast('Vous suivez maintenant ce membre.', 'success');
      break;
    }

    case 'delete-post': {
      const ok = await confirmAction({
        title: 'Supprimer cette publication ?',
        message: 'Cette publication sera définitivement retirée du réseau. Cette action est irréversible.',
        confirmText: 'Supprimer',
      });
      if (!ok) break;
      await store.deletePost(id);
      toast('Publication supprimée.', 'success');
      break;
    }

    case 'delete-comment': {
      const ok = await confirmAction({
        title: 'Supprimer ce commentaire ?',
        message: 'Ce commentaire sera définitivement retiré de la publication.',
        confirmText: 'Supprimer',
      });
      if (!ok) break;
      await store.deleteComment(id);
      toast('Commentaire supprimé.', 'success');
      break;
    }

    case 'delete-annonce': {
      const ok = await confirmAction({
        title: 'Supprimer cette annonce ?',
        message: 'L’annonce disparaîtra du bandeau d’accueil de tous les membres.',
        confirmText: 'Supprimer',
      });
      if (!ok) break;
      await store.deleteAnnouncement(id);
      toast('Annonce supprimée.', 'success');
      break;
    }

    case 'dismiss-announcement':
      state.dismissedAnnouncements.add(id);
      render();
      break;

    case 'admin-tab':
      state.adminTab = el.dataset.tab || 'membres';
      state.adminSearch = '';
      render();
      break;

    case 'toggle-statut': {
      const suspend = el.dataset.statut === 'suspendu';
      const ok = await confirmAction({
        title: suspend ? 'Suspendre ce membre ?' : 'Réactiver ce membre ?',
        message: suspend
          ? 'Le membre ne pourra plus se connecter ni publier tant que son compte sera suspendu.'
          : 'Le membre pourra de nouveau se connecter et publier.',
        confirmText: suspend ? 'Suspendre' : 'Réactiver',
        danger: suspend,
      });
      if (!ok) break;
      await store.setUserStatut(id, suspend ? 'suspendu' : 'actif');
      toast(suspend ? 'Membre suspendu.' : 'Membre réactivé.', 'success');
      break;
    }

    case 'reset-profile-draft':
      state.profileDraft = draftFromUser(state.user);
      toast('Modifications annulées.', 'info');
      render();
      break;

    case 'reload-page':
      location.reload();
      break;

    case 'reset-demo': {
      const ok = await confirmAction({
        title: 'Réinitialiser la démo ?',
        message: 'Toutes les données de démonstration de ce navigateur seront effacées et remplacées par le contenu d’origine.',
        confirmText: 'Réinitialiser',
      });
      if (!ok) break;
      await store.resetDemo();
      state.modal = null;
      toast('Démo réinitialisée.', 'success');
      render();
      break;
    }

    // ---- outils topographiques

    case 'tools-tab':
      state.toolsTab = el.dataset.tab === 'utm' ? 'utm' : 'nivellement';
      render();
      break;

    case 'add-niv-obs': {
      const obs = state.nivellementDraft.observations;
      if (obs.length < OBS_MAX) {
        const n = obs.length + 1;
        obs.push({ station: `P${n}`, distanceM: '', deltaZM: '' });
        render();
        const input = document.getElementById(`niv-distance-${n - 1}`);
        if (input) input.focus();
      }
      break;
    }

    case 'remove-niv-obs': {
      const idx = Number(el.dataset.index);
      const obs = state.nivellementDraft.observations;
      if (Number.isInteger(idx) && idx >= 0 && obs.length > 1 && idx < obs.length) {
        obs.splice(idx, 1);
        render();
      }
      break;
    }

    case 'reset-nivellement':
      state.nivellementDraft = emptyNivellementDraft();
      state.nivellementResult = null;
      render();
      break;

    case 'close-nivellement-result':
      state.nivellementResult = null;
      render();
      break;

    case 'reset-utm':
      state.utmDraft = emptyUtmDraft();
      state.utmResult = null;
      render();
      break;

    case 'close-utm-result':
      state.utmResult = null;
      render();
      break;

    // ---- projets & topographie

    case 'toggle-project-form':
      state.projectFormOpen = !state.projectFormOpen;
      render();
      break;

    case 'open-project':
      state.activeProjectId = id;
      state.projectTab = 'infos';
      state.projectPanel = null;
      state.pointDraft = emptyPointDraft();
      state.cheminementDraft = emptyCheminementDraft();
      state.openTravailId = null;
      state.lastResultat = null;
      render();
      try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch { window.scrollTo(0, 0); }
      break;

    case 'back-projects':
      state.activeProjectId = null;
      state.projectTab = 'infos';
      state.projectPanel = null;
      state.openTravailId = null;
      render();
      break;

    case 'project-tab':
      state.projectTab = el.dataset.tab || 'infos';
      if (state.projectTab !== 'cheminements') state.openTravailId = null;
      render();
      break;

    case 'toggle-project-panel': {
      const panel = el.dataset.panel;
      state.projectPanel = state.projectPanel === panel ? null : panel;
      if (panel === 'point') state.pointDraft = emptyPointDraft();
      if (panel === 'cheminement') state.cheminementDraft = emptyCheminementDraft();
      render();
      break;
    }

    case 'add-observation': {
      const obs = state.cheminementDraft.observations;
      if (obs.length < OBS_MAX) {
        const n = obs.length + 1;
        obs.push({ station: `P${n}`, angleG: '', distanceM: '' });
        render();
        const input = document.getElementById(`obs-distance-${n - 1}`);
        if (input) input.focus();
      }
      break;
    }

    case 'remove-observation': {
      const idx = Number(el.dataset.index);
      const obs = state.cheminementDraft.observations;
      if (Number.isInteger(idx) && idx >= 0 && obs.length > 1 && idx < obs.length) {
        obs.splice(idx, 1);
        render();
      }
      break;
    }

    case 'open-travail':
      if (state.openTravailId === id) {
        state.openTravailId = null;
        render();
      } else {
        state.openTravailId = id;
        state.projectTab = 'cheminements';
        render();
        const detail = document.getElementById('travail-detail');
        if (detail) detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      break;

    case 'recalc-travail': {
      const res = await store.recalculerTravail(id);
      state.lastResultat = res;
      state.openTravailId = id;
      state.projectTab = 'cheminements';
      toast('Cheminement recalculé avec les points actuels.', 'success');
      render();
      break;
    }

    case 'verify-point':
      await store.verifyPoint(id);
      toast('Point vérifié.', 'success');
      break;

    case 'delete-point': {
      const ok = await confirmAction({
        title: 'Supprimer ce point ?',
        message: 'Le point sera retiré du projet. Les résultats déjà enregistrés sont conservés, mais les cheminements qui utilisent ce point ne pourront plus être recalculés.',
        confirmText: 'Supprimer',
      });
      if (!ok) break;
      await store.deletePoint(id);
      toast('Point supprimé.', 'success');
      break;
    }

    case 'delete-travail': {
      const ok = await confirmAction({
        title: 'Supprimer ce cheminement ?',
        message: 'Le cheminement et tous ses résultats de calcul seront définitivement supprimés.',
        confirmText: 'Supprimer',
      });
      if (!ok) break;
      if (state.openTravailId === id) state.openTravailId = null;
      await store.deleteTravail(id);
      toast('Cheminement supprimé.', 'success');
      break;
    }

    case 'delete-project': {
      const ok = await confirmAction({
        title: 'Supprimer ce projet ?',
        message: 'Le projet, ses points, ses cheminements et leurs résultats seront définitivement supprimés.',
        confirmText: 'Supprimer',
      });
      if (!ok) break;
      await store.deleteProject(id);
      state.activeProjectId = null;
      state.projectTab = 'infos';
      state.projectPanel = null;
      state.openTravailId = null;
      state.lastResultat = null;
      toast('Projet supprimé.', 'success');
      render();
      break;
    }

    default:
      break;
  }
}

// ---------------------------------------------------------------- saisie

document.addEventListener('input', (event) => {
  const t = event.target;
  if (!t || !t.dataset && !t.id) return;

  if (t.id === 'auth-email') {
    state.authEmail = t.value;
    return;
  }
  if (t.id === 'composer-contenu') {
    state.composer.contenu = t.value;
    updateComposerMeta(t);
    return;
  }
  if (t.id === 'member-search') {
    state.memberSearch = t.value;
    render();
    return;
  }
  if (t.id === 'admin-search') {
    state.adminSearch = t.value;
    render();
    return;
  }
  if (t.dataset.commentInput) {
    const postId = t.dataset.commentInput;
    state.commentDrafts[postId] = t.value;
    const form = document.getElementById(`comment-form-${postId}`);
    if (form) {
      const btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = !t.value.trim();
    }
    return;
  }
  if (t.dataset.profileField) {
    if (!state.profileDraft) state.profileDraft = draftFromUser(state.user);
    state.profileDraft[t.dataset.profileField] = t.value;
    return;
  }
  if (t.dataset.annonceField) {
    state.annonceDraft[t.dataset.annonceField] = t.value;
    updateAnnonceButton();
    return;
  }
  if (t.dataset.pointField) {
    state.pointDraft[t.dataset.pointField] = t.value;
    return;
  }
  if (t.dataset.obsField) {
    const idx = Number(t.dataset.obsIndex);
    const obs = state.cheminementDraft.observations[idx];
    if (obs) obs[t.dataset.obsField] = t.value;
    return;
  }
  if (t.dataset.nivField) {
    if (t.dataset.nivIndex !== undefined) {
      const idx = Number(t.dataset.nivIndex);
      const obs = state.nivellementDraft.observations[idx];
      if (obs) obs[t.dataset.nivField] = t.value;
    } else {
      state.nivellementDraft[t.dataset.nivField] = t.value;
    }
    return;
  }
  if (t.dataset.utmField) {
    state.utmDraft[t.dataset.utmField] = t.value;
    return;
  }
  if (t.id === 'cheminement-nom') {
    state.cheminementDraft.nom = t.value;
    return;
  }
  if (t.id === 'cheminement-gisement') {
    state.cheminementDraft.gisementInitialG = t.value;
  }
});

document.addEventListener('change', (event) => {
  const t = event.target;
  if (!t) return;
  if (t.id === 'composer-type') {
    state.composer.type = t.value;
    return;
  }
  if (t.dataset && t.dataset.profileField) {
    if (!state.profileDraft) state.profileDraft = draftFromUser(state.user);
    state.profileDraft[t.dataset.profileField] = t.value;
    return;
  }
  if (t.dataset && t.dataset.utmField) {
    state.utmDraft[t.dataset.utmField] = t.value;
    return;
  }
  if (t.id === 'nivellement-type') {
    state.nivellementDraft.type = t.value === 'encadre' ? 'encadre' : 'boucle';
    render();
    return;
  }
  if (t.id === 'utm-mode') {
    const mode = t.value === 'utm2geo' || t.value === 'changer' ? t.value : 'geo2utm';
    state.utmDraft.mode = mode;
    state.utmResult = null;
    render();
    return;
  }
  if (t.id === 'cheminement-type') {
    state.cheminementDraft.type = t.value === 'ferme' ? 'ferme' : 'encadre';
    if (state.cheminementDraft.type === 'ferme') state.cheminementDraft.pointArriveeId = '';
    render();
    return;
  }
  if (t.id === 'cheminement-sens') {
    state.cheminementDraft.sensAngles = t.value === 'gauche' ? 'gauche' : 'droite';
    return;
  }
  if (t.id === 'cheminement-depart') {
    state.cheminementDraft.pointDepartId = t.value;
    return;
  }
  if (t.id === 'cheminement-arrivee') {
    state.cheminementDraft.pointArriveeId = t.value;
  }
});

function updateComposerMeta(textarea) {
  const value = textarea ? textarea.value : state.composer.contenu;
  const count = document.getElementById('composer-count');
  if (count) count.textContent = `${value.length}/${MAX_TEXT}`;
  const btn = document.getElementById('composer-submit');
  if (btn) btn.disabled = !value.trim();
}

function updateAnnonceButton() {
  const btn = document.getElementById('annonce-submit');
  if (btn) btn.disabled = !(state.annonceDraft.titre.trim() && state.annonceDraft.contenu.trim());
}

// ---------------------------------------------------------------- formulaires

document.addEventListener('submit', (event) => {
  const form = event.target;
  if (!form || !form.id) return;
  event.preventDefault();
  Promise.resolve(handleSubmit(form)).catch((err) => {
    console.error(err);
    toast((err && err.message) || 'Une erreur est survenue.', 'error');
  });
});

async function handleSubmit(form) {
  switch (form.id) {
    case 'auth-form': {
      if (state.authBusy) return;
      const email = (document.getElementById('auth-email')?.value || '').trim();
      const password = document.getElementById('auth-password')?.value || '';
      if (!isValidEmail(email)) {
        state.authError = 'Adresse e-mail invalide.';
        render();
        return;
      }
      if (!password) {
        state.authError = 'Saisissez votre mot de passe.';
        render();
        return;
      }
      state.authBusy = true;
      state.authError = '';
      const btn = document.getElementById('auth-submit');
      if (btn) { btn.disabled = true; btn.textContent = 'Veuillez patienter…'; }
      try {
        if (state.authMode === 'login') {
          await store.login(email, password);
        } else {
          const prenom = (document.getElementById('auth-prenom')?.value || '').trim();
          const nom = (document.getElementById('auth-nom')?.value || '').trim();
          const role = document.getElementById('auth-role')?.value || 'topographe';
          await store.register({ prenom, nom, email, password, role });
        }
      } catch (err) {
        state.authBusy = false;
        state.authError = (err && err.message) || 'Connexion impossible.';
        render();
      }
      return;
    }

    case 'composer-form': {
      const contenu = state.composer.contenu.trim();
      if (!contenu) return;
      const type = state.composer.type;
      const saved = { ...state.composer };
      state.composer = { contenu: '', type };
      try {
        await store.addPost({ contenu, type });
        toast('Publication ajoutée au fil.', 'success');
        render();
      } catch (err) {
        state.composer = saved;
        render();
        throw err;
      }
      return;
    }

    case 'profile-form': {
      const draft = { ...(state.profileDraft || draftFromUser(state.user)) };
      if (!String(draft.prenom || '').trim() || !String(draft.nom || '').trim()) {
        toast('Le prénom et le nom sont obligatoires.', 'error');
        return;
      }
      const btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        const updated = await store.updateProfile(draft);
        state.profileDraft = draftFromUser({ ...state.user, ...draft, ...(updated || {}) });
        toast('Profil enregistré.', 'success');
      } finally {
        render();
      }
      return;
    }

    case 'annonce-form': {
      const saved = { ...state.annonceDraft };
      if (!saved.titre.trim() || !saved.contenu.trim()) return;
      state.annonceDraft = { titre: '', contenu: '' };
      try {
        await store.addAnnouncement({ titre: saved.titre, contenu: saved.contenu });
        toast('Annonce publiée.', 'success');
        render();
      } catch (err) {
        state.annonceDraft = saved;
        render();
        throw err;
      }
      return;
    }

    case 'nivellement-form': {
      const d = state.nivellementDraft;
      try {
        const res = calculerNivellement({
          observations: d.observations.map((o) => ({
            station: o.station,
            distanceM: parseDecimal(o.distanceM),
            deltaZM: parseDecimal(o.deltaZM),
          })),
          zDepart: parseDecimal(d.zDepart),
          zArrivee: d.type === 'encadre' ? parseDecimal(d.zArrivee) : null,
          toleranceM: parseDecimal(d.toleranceCm) / 100,
          boucle: d.type !== 'encadre',
        });
        state.nivellementResult = res;
        toast(res.conforme ? 'Nivellement calculé : conforme.' : 'Nivellement calculé : hors tolérance.', res.conforme ? 'success' : 'info');
        render();
        const el = document.getElementById('nivellement-result');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (err) {
        toast((err && err.message) || 'Calcul impossible.', 'error');
      }
      return;
    }

    case 'utm-form': {
      const d = state.utmDraft;
      try {
        let res;
        if (d.mode === 'utm2geo') {
          res = utmToWgs84(parseDecimal(d.x), parseDecimal(d.y), Number(d.zone));
        } else if (d.mode === 'changer') {
          const from = Number(d.zoneFrom);
          const to = Number(d.zoneTo);
          res = { ...changerFuseau(parseDecimal(d.x), parseDecimal(d.y), from, to), from, to };
        } else {
          res = wgs84ToUtm(parseDecimal(d.latitude), parseDecimal(d.longitude), Number(d.zone));
        }
        state.utmResult = { ...res, mode: d.mode };
        render();
        const el = document.getElementById('utm-result');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (err) {
        toast((err && err.message) || 'Conversion impossible.', 'error');
      }
      return;
    }

    case 'project-form': {
      const projet = await store.addProject({
        nom: document.getElementById('project-nom')?.value || '',
        description: document.getElementById('project-description')?.value || '',
        fuseauUtm: document.getElementById('project-fuseau')?.value || '',
        referenceZ: document.getElementById('project-reference')?.value || '',
        zReference: document.getElementById('project-zref')?.value || '',
        toleranceCm: document.getElementById('project-tol-cm')?.value || '',
        toleranceRelativeDenominateur: document.getElementById('project-tol-denom')?.value || '',
        origineX: document.getElementById('project-origine-x')?.value || '',
        origineY: document.getElementById('project-origine-y')?.value || '',
      });
      state.projectFormOpen = false;
      if (projet && projet.id) {
        state.activeProjectId = projet.id;
        state.projectTab = 'infos';
        state.projectPanel = null;
      }
      toast('Projet créé.', 'success');
      render();
      return;
    }

    case 'point-form': {
      const projetId = state.activeProjectId;
      if (!projetId) return;
      const d = state.pointDraft;
      const point = await store.addPoint({
        projetId,
        code: d.code,
        x: d.x,
        y: d.y,
        z: d.z,
        precisionCm: d.precisionCm,
        methode: d.methode,
      });
      state.projectPanel = null;
      state.pointDraft = emptyPointDraft();
      toast(`Point ${point && point.code ? point.code : ''} enregistré.`.replace(/\s+/g, ' ').trim(), 'success');
      render();
      return;
    }

    case 'cheminement-form': {
      const projetId = state.activeProjectId;
      if (!projetId) return;
      const d = state.cheminementDraft;
      const res = await store.addTravail({
        projetId,
        nom: d.nom,
        type: d.type,
        gisementInitialG: d.gisementInitialG,
        sensAngles: d.sensAngles,
        pointDepartId: d.pointDepartId || null,
        pointArriveeId: d.type === 'encadre' ? (d.pointArriveeId || null) : null,
        observations: d.observations.map((o) => ({
          station: o.station,
          angleG: o.angleG,
          distanceM: o.distanceM,
        })),
      });
      const resultat = res && res.resultat ? res.resultat : null;
      state.projectPanel = null;
      state.cheminementDraft = emptyCheminementDraft();
      state.openTravailId = res && res.travail ? res.travail.id : null;
      state.lastResultat = resultat;
      if (resultat && resultat.conforme) toast('Cheminement calculé : conforme.', 'success');
      else toast('Cheminement calculé : hors tolérance.', 'info');
      render();
      const detail = document.getElementById('travail-detail');
      if (detail) detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    default:
      break;
  }

  // Formulaires de commentaire : id = comment-form-<postId>
  if (form.id.startsWith('comment-form-') && form.dataset.post) {
    const postId = form.dataset.post;
    const text = (state.commentDrafts[postId] || '').trim();
    if (!text) return;
    delete state.commentDrafts[postId];
    state.openComments.add(postId);
    try {
      await store.addComment(postId, text);
      render();
    } catch (err) {
      state.commentDrafts[postId] = text;
      render();
      throw err;
    }
  }
}

// ---------------------------------------------------------------- clavier

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && state.modal) {
    event.preventDefault();
    closeModal();
  }
});

// ---------------------------------------------------------------- démarrage

boot();
