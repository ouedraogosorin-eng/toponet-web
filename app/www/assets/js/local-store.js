// Mode démo local : toutes les données restent dans le navigateur (localStorage).
// Il sert à tester le site et l'espace administrateur sans configuration Firebase.
// En production, le site bascule automatiquement sur Firestore dès qu'une
// configuration Firebase est renseignée (voir store.js).

import {
  uid, cleanText, oneLine, isValidEmail, hashPassword, randomHex,
  parseDecimal, parseOptionalDecimal,
} from './utils.js';
import { calculerCheminement } from './topo.js';

const STORAGE_KEY = 'toponet.demo.v3';
const DEMO_PASSWORD = 'toponet2026';
const ROLES = ['topographe', 'geometre', 'etudiant', 'cabinet', 'administrateur'];
const TYPES = ['experience', 'question', 'opportunite', 'annonce'];
const FUSEAUX_UTM = [30, 31];
const REFERENCES_Z = ['relatif', 'ellipsoidal'];
const TYPES_CHEMINEMENT = ['encadre', 'ferme'];
const SENS_ANGLES = ['droite', 'gauche'];
const DATA_KEYS = [
  'users', 'posts', 'comments', 'likes', 'follows', 'announcements',
  'projets', 'points', 'travaux', 'resultats',
];

function emptyData() {
  const out = { session: null };
  for (const k of DATA_KEYS) out[k] = [];
  return out;
}

function normalize(db) {
  const out = db && typeof db === 'object' ? db : {};
  for (const k of DATA_KEYS) {
    if (!Array.isArray(out[k])) out[k] = [];
  }
  if (typeof out.session !== 'string') out.session = null;
  return out;
}

export class LocalStore {
  constructor() {
    this.mode = 'demo';
    this._db = emptyData();
    this._authCb = null;
    this._dataCb = null;
    this._errorCb = null;
  }

  // ---------------------------------------------------------------- cycle de vie

  async init() {
    let db = this._read();
    if (!db) {
      db = await this._buildSeed();
      this._write(db);
    }
    this._db = db;
    window.addEventListener('storage', (e) => {
      if (e.key !== STORAGE_KEY) return;
      const fresh = this._read();
      if (!fresh) return;
      this._db = fresh;
      this._notifyAuth();
      this._notifyData();
    });
    this._notifyAuth();
    this._notifyData();
  }

  onAuth(cb) { this._authCb = cb; cb(this._currentUser()); }
  onData(cb) { this._dataCb = cb; cb(this._snapshot()); }
  onError(cb) { this._errorCb = cb; }

  _read() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const db = JSON.parse(raw);
      if (!db || typeof db !== 'object') return null;
      return normalize(db);
    } catch {
      return null;
    }
  }

  _write(db) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Stockage plein ou indisponible : on continue en mémoire.
    }
  }

  _commit(notifyAuthToo = false) {
    this._write(this._db);
    this._notifyData();
    if (notifyAuthToo) this._notifyAuth();
  }

  _notifyAuth() { if (this._authCb) this._authCb(this._currentUser()); }
  _notifyData() { if (this._dataCb) this._dataCb(this._snapshot()); }

  // ---------------------------------------------------------------- helpers

  _public(u) {
    if (!u) return null;
    const { passwordHash, salt, ...rest } = u;
    return { ...rest };
  }

  _currentUser() {
    const u = this._db.users.find((x) => x.id === this._db.session);
    return u ? this._public(u) : null;
  }

  _snapshot() {
    const db = this._db;
    return {
      users: db.users.map((u) => this._public(u)),
      posts: db.posts.map((p) => ({ ...p })),
      comments: db.comments.map((c) => ({ ...c })),
      likes: db.likes.map((l) => ({ ...l })),
      follows: db.follows.map((f) => ({ ...f })),
      announcements: db.announcements.map((a) => ({ ...a })),
      projets: db.projets.map((p) => ({ ...p })),
      points: db.points.map((p) => ({ ...p })),
      travaux: db.travaux.map((t) => ({ ...t, observations: (t.observations || []).map((o) => ({ ...o })) })),
      resultats: db.resultats.map((r) => ({ ...r, stations: (r.stations || []).map((s) => ({ ...s })) })),
    };
  }

  _requireUser() {
    const u = this._db.users.find((x) => x.id === this._db.session);
    if (!u) throw new Error('Vous devez être connecté pour continuer.');
    return u;
  }

  _requireActive() {
    const u = this._requireUser();
    if (u.statut === 'suspendu') {
      throw new Error('Votre compte est suspendu. Contactez un administrateur.');
    }
    return u;
  }

  _requireAdmin() {
    const u = this._requireActive();
    if (u.role !== 'administrateur') {
      throw new Error('Action réservée aux administrateurs.');
    }
    return u;
  }

  // ---------------------------------------------------------------- authentification

  async register({ prenom, nom, email, password, role }) {
    const db = this._db;
    const mail = String(email ?? '').trim().toLowerCase();
    const p = oneLine(prenom, 60);
    const n = oneLine(nom, 60);
    if (!p || !n) throw new Error('Indiquez votre prénom et votre nom.');
    if (!isValidEmail(mail)) throw new Error('Adresse e-mail invalide.');
    if (String(password ?? '').length < 6) throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
    if (db.users.some((u) => String(u.email).toLowerCase() === mail)) {
      throw new Error('Un compte existe déjà avec cet e-mail.');
    }
    if (!ROLES.includes(role)) throw new Error('Rôle invalide.');
    const salt = randomHex(16);
    const passwordHash = await hashPassword(password, salt);
    const user = {
      id: uid('u'), email: mail, prenom: p, nom: n, role, statut: 'actif',
      ville: '', bio: '', formation: '', specialites: '', materiel: '',
      logiciels: '', realisations: '', createdAt: Date.now(), passwordHash, salt,
    };
    db.users.push(user);
    db.session = user.id;
    this._commit(true);
    return this._public(user);
  }

  async login(email, password) {
    const mail = String(email ?? '').trim().toLowerCase();
    if (!isValidEmail(mail)) throw new Error('Adresse e-mail invalide.');
    const user = this._db.users.find((u) => String(u.email).toLowerCase() === mail);
    if (!user) throw new Error('E-mail ou mot de passe incorrect.');
    const hash = await hashPassword(String(password ?? ''), user.salt || '');
    if (hash !== user.passwordHash) throw new Error('E-mail ou mot de passe incorrect.');
    if (user.statut === 'suspendu') throw new Error('Ce compte a été suspendu par un administrateur.');
    this._db.session = user.id;
    this._commit(true);
    return this._public(user);
  }

  async logout() {
    this._db.session = null;
    this._commit(true);
  }

  async updateProfile(patch) {
    const user = this._requireActive();
    const next = {};
    const prenom = oneLine(patch.prenom, 60);
    const nom = oneLine(patch.nom, 60);
    if (!prenom || !nom) throw new Error('Le prénom et le nom sont obligatoires.');
    next.prenom = prenom;
    next.nom = nom;
    next.ville = oneLine(patch.ville, 80);
    next.bio = cleanText(patch.bio, 300);
    next.formation = oneLine(patch.formation, 160);
    next.specialites = oneLine(patch.specialites, 160);
    next.materiel = oneLine(patch.materiel, 160);
    next.logiciels = oneLine(patch.logiciels, 160);
    next.realisations = oneLine(patch.realisations, 300);
    if (user.role !== 'administrateur' && ROLES.includes(patch.role)) {
      next.role = patch.role;
    } else {
      next.role = user.role;
    }
    Object.assign(user, next);
    this._commit(true);
    return this._public(user);
  }

  // ---------------------------------------------------------------- réseau social

  async addPost({ contenu, type }) {
    const user = this._requireActive();
    const texte = cleanText(contenu, 500);
    if (!texte) throw new Error('Écrivez votre publication avant de publier.');
    if (!TYPES.includes(type)) throw new Error('Type de publication invalide.');
    const post = { id: uid('p'), auteurId: user.id, contenu: texte, type, createdAt: Date.now() };
    this._db.posts.push(post);
    this._commit();
    return post;
  }

  async deletePost(postId) {
    const user = this._requireActive();
    const db = this._db;
    const post = db.posts.find((p) => p.id === postId);
    if (!post) return;
    if (post.auteurId !== user.id && user.role !== 'administrateur') {
      throw new Error('Vous ne pouvez supprimer que vos propres publications.');
    }
    db.posts = db.posts.filter((p) => p.id !== postId);
    db.comments = db.comments.filter((c) => c.postId !== postId);
    db.likes = db.likes.filter((l) => l.postId !== postId);
    this._commit();
  }

  async addComment(postId, contenu) {
    const user = this._requireActive();
    const db = this._db;
    if (!db.posts.some((p) => p.id === postId)) throw new Error('Cette publication n’existe plus.');
    const texte = cleanText(contenu, 500);
    if (!texte) throw new Error('Écrivez un commentaire avant de l’envoyer.');
    const comment = { id: uid('c'), postId, auteurId: user.id, contenu: texte, createdAt: Date.now() };
    db.comments.push(comment);
    this._commit();
    return comment;
  }

  async deleteComment(commentId) {
    const user = this._requireActive();
    const db = this._db;
    const comment = db.comments.find((c) => c.id === commentId);
    if (!comment) return;
    if (comment.auteurId !== user.id && user.role !== 'administrateur') {
      throw new Error('Vous ne pouvez supprimer que vos propres commentaires.');
    }
    db.comments = db.comments.filter((c) => c.id !== commentId);
    this._commit();
  }

  async toggleLike(postId) {
    const user = this._requireActive();
    const db = this._db;
    if (!db.posts.some((p) => p.id === postId)) throw new Error('Cette publication n’existe plus.');
    const existing = db.likes.find((l) => l.postId === postId && l.uid === user.id);
    if (existing) {
      db.likes = db.likes.filter((l) => l !== existing);
    } else {
      db.likes.push({ id: `${postId}__${user.id}`, postId, uid: user.id, createdAt: Date.now() });
    }
    this._commit();
  }

  async toggleFollow(targetId) {
    const user = this._requireActive();
    const db = this._db;
    if (targetId === user.id) return;
    if (!db.users.some((u) => u.id === targetId)) throw new Error('Membre introuvable.');
    const existing = db.follows.find((f) => f.abonneId === user.id && f.suiviId === targetId);
    if (existing) {
      db.follows = db.follows.filter((f) => f !== existing);
    } else {
      db.follows.push({ id: `${user.id}__${targetId}`, abonneId: user.id, suiviId: targetId, createdAt: Date.now() });
    }
    this._commit();
  }

  // ---------------------------------------------------------------- projets & topographie

  async addProject(input) {
    const user = this._requireActive();
    const db = this._db;
    const nom = oneLine(input && input.nom, 120);
    if (!nom) throw new Error('Le nom du projet est obligatoire.');
    const fuseauUtm = Number(input.fuseauUtm);
    if (!FUSEAUX_UTM.includes(fuseauUtm)) {
      throw new Error('Fuseau UTM non pris en charge (30N ou 31N).');
    }
    const referenceZ = String(input.referenceZ || '');
    if (!REFERENCES_Z.includes(referenceZ)) {
      throw new Error('Référence altimétrique invalide (relatif ou ellipsoïdal).');
    }
    const toleranceCm = parseDecimal(input.toleranceCm);
    if (!Number.isFinite(toleranceCm) || toleranceCm <= 0) {
      throw new Error('La tolérance en centimètres doit être positive.');
    }
    const denominateur = parseDecimal(input.toleranceRelativeDenominateur);
    if (!Number.isInteger(denominateur) || denominateur <= 0) {
      throw new Error('Le dénominateur de tolérance relative doit être un entier positif.');
    }
    let zReference = null;
    if (referenceZ === 'relatif') {
      zReference = parseDecimal(input.zReference);
      if (!Number.isFinite(zReference)) {
        throw new Error('Une référence Z relative exige une altitude de référence Z0.');
      }
    }
    const origineX = parseOptionalDecimal(input.origineX);
    const origineY = parseOptionalDecimal(input.origineY);
    if (Number.isNaN(origineX)) throw new Error('Origine X invalide.');
    if (Number.isNaN(origineY)) throw new Error('Origine Y invalide.');

    const now = Date.now();
    const projet = {
      id: uid('pr'), proprietaireId: user.id, nom,
      description: cleanText(input.description, 500),
      fuseauUtm, referenceZ, zReference,
      toleranceCm, toleranceRelativeDenominateur: denominateur,
      origineX, origineY, createdAt: now, updatedAt: now,
    };
    db.projets.push(projet);
    this._commit();
    return { ...projet };
  }

  async deleteProject(projetId) {
    const user = this._requireActive();
    const db = this._db;
    const projet = db.projets.find((p) => p.id === projetId);
    if (!projet) return;
    if (projet.proprietaireId !== user.id && user.role !== 'administrateur') {
      throw new Error('Seul le propriétaire du projet ou un administrateur peut le supprimer.');
    }
    const travailIds = new Set(db.travaux.filter((t) => t.projetId === projetId).map((t) => t.id));
    db.projets = db.projets.filter((p) => p.id !== projetId);
    db.points = db.points.filter((p) => p.projetId !== projetId);
    db.travaux = db.travaux.filter((t) => t.projetId !== projetId);
    db.resultats = db.resultats.filter((r) => r.projetId !== projetId && !travailIds.has(r.travailId));
    this._commit();
  }

  async addPoint(input) {
    const user = this._requireActive();
    const db = this._db;
    const projet = db.projets.find((p) => p.id === (input && input.projetId));
    if (!projet) throw new Error('Projet introuvable.');
    const code = oneLine(input.code, 40);
    if (!code) throw new Error('Le code du point est obligatoire.');
    const x = parseDecimal(input.x);
    const y = parseDecimal(input.y);
    const z = parseDecimal(input.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      throw new Error('Coordonnées X, Y et Z invalides.');
    }
    const precisionCm = parseOptionalDecimal(input.precisionCm);
    if (Number.isNaN(precisionCm)) throw new Error('La précision doit être un nombre positif (en cm).');
    if (precisionCm !== null && precisionCm <= 0) throw new Error('La précision doit être positive.');
    const now = Date.now();
    const point = {
      id: uid('pt'), projetId: projet.id, code, x, y, z,
      systemeCoordonnees: `UTM ${projet.fuseauUtm}N WGS84`,
      referenceZ: projet.referenceZ,
      precisionCm, methode: oneLine(input.methode, 120),
      auteurId: user.id, statut: 'Non vérifié',
      verifieParId: null, verifieLe: null, version: 1,
      createdAt: now, updatedAt: now,
    };
    db.points.push(point);
    this._commit();
    return { ...point };
  }

  async verifyPoint(pointId) {
    const user = this._requireActive();
    const db = this._db;
    const point = db.points.find((p) => p.id === pointId);
    if (!point) throw new Error('Point introuvable.');
    if (point.auteurId === user.id) {
      throw new Error('Un point ne peut pas être vérifié par son auteur.');
    }
    if (point.statut === 'Vérifié' && point.verifieParId === user.id) return { ...point };
    point.statut = 'Vérifié';
    point.verifieParId = user.id;
    point.verifieLe = Date.now();
    point.updatedAt = Date.now();
    this._commit();
    return { ...point };
  }

  async deletePoint(pointId) {
    const user = this._requireActive();
    const db = this._db;
    const point = db.points.find((p) => p.id === pointId);
    if (!point) return;
    const projet = db.projets.find((p) => p.id === point.projetId);
    const estProprietaire = projet && projet.proprietaireId === user.id;
    if (point.auteurId !== user.id && user.role !== 'administrateur' && !estProprietaire) {
      throw new Error('Seul l’auteur du point, le propriétaire du projet ou un administrateur peut le supprimer.');
    }
    db.points = db.points.filter((p) => p.id !== pointId);
    this._commit();
  }

  _calculerResultat(travail, user) {
    const db = this._db;
    const depart = travail.pointDepartId ? db.points.find((p) => p.id === travail.pointDepartId) : null;
    const arrivee = travail.pointArriveeId ? db.points.find((p) => p.id === travail.pointArriveeId) : null;
    if (travail.pointDepartId && !depart) throw new Error('Point de départ introuvable.');
    if (travail.pointArriveeId && !arrivee) throw new Error('Point d’arrivée introuvable.');
    const r = calculerCheminement({
      type: travail.type,
      gisementInitialG: travail.gisementInitialG,
      sensAngles: travail.sensAngles,
      observations: travail.observations,
      pointDepart: depart ? { code: depart.code, x: depart.x, y: depart.y, z: depart.z } : null,
      pointArrivee: arrivee ? { code: arrivee.code, x: arrivee.x, y: arrivee.y, z: arrivee.z } : null,
      toleranceCm: travail.toleranceCm,
      toleranceRelativeDenominateur: travail.toleranceRelativeDenominateur,
    });
    return {
      id: uid('r'), travailId: travail.id, projetId: travail.projetId,
      fx: r.fx, fy: r.fy, fermetureM: r.fermetureM, sommeDistances: r.sommeDistances,
      toleranceM: r.toleranceM, conforme: r.conforme, rapportFermeture: r.rapportFermeture,
      stations: r.stations, xDepart: r.xDepart, yDepart: r.yDepart,
      xArriveeCompense: r.xArriveeCompense, yArriveeCompense: r.yArriveeCompense,
      calculeParId: user.id, calculeLe: Date.now(),
    };
  }

  async addTravail(input) {
    const user = this._requireActive();
    const db = this._db;
    const projet = db.projets.find((p) => p.id === (input && input.projetId));
    if (!projet) throw new Error('Projet introuvable.');
    const nom = oneLine(input.nom, 120);
    if (!nom) throw new Error('Le nom du travail est obligatoire.');
    const type = String(input.type || '');
    if (!TYPES_CHEMINEMENT.includes(type)) throw new Error('Type de cheminement invalide.');
    const sensAngles = String(input.sensAngles || 'droite');
    if (!SENS_ANGLES.includes(sensAngles)) throw new Error('Sens des angles invalide.');
    const gisementInitialG = parseDecimal(input.gisementInitialG);
    if (!Number.isFinite(gisementInitialG) || gisementInitialG < 0 || gisementInitialG > 400) {
      throw new Error('Le gisement initial doit être compris entre 0 et 400 grades.');
    }

    const brut = Array.isArray(input.observations) ? input.observations : [];
    if (!brut.length) throw new Error('Le cheminement ne contient aucune observation.');
    if (brut.length > 100) throw new Error('Un cheminement est limité à 100 observations.');
    const observations = brut.map((o, i) => {
      const station = oneLine(o && o.station, 40);
      if (!station) throw new Error(`La station ${i + 1} est obligatoire.`);
      const angleG = parseDecimal(o.angleG);
      if (!Number.isFinite(angleG)) throw new Error(`L’angle de la station ${station} est invalide.`);
      const distanceM = parseDecimal(o.distanceM);
      if (!Number.isFinite(distanceM) || distanceM <= 0) {
        throw new Error(`La distance de la station ${station} doit être positive.`);
      }
      return { station, angleG, distanceM };
    });

    const trouverPoint = (id, role) => {
      if (!id) return null;
      const p = db.points.find((x) => x.id === id);
      if (!p) throw new Error(`Point de ${role} introuvable.`);
      if (p.projetId && p.projetId !== projet.id) {
        throw new Error(`Le point ${p.code} n’appartient pas à ce projet.`);
      }
      return p;
    };
    const depart = trouverPoint(input.pointDepartId, 'départ');
    const arrivee = trouverPoint(input.pointArriveeId, 'arrivée');
    if (type === 'encadre') {
      if (!depart || !arrivee) {
        throw new Error('Un cheminement encadré exige un point de départ et un point d’arrivée.');
      }
      if (depart.id === arrivee.id) {
        throw new Error('Le point de départ et le point d’arrivée doivent être différents.');
      }
    } else if (arrivee) {
      throw new Error('Un cheminement fermé n’a pas de point d’arrivée distinct.');
    }

    const travail = {
      id: uid('tr'), projetId: projet.id, nom, type,
      gisementInitialG, sensAngles,
      pointDepartId: depart ? depart.id : null,
      pointArriveeId: type === 'encadre' && arrivee ? arrivee.id : null,
      toleranceCm: projet.toleranceCm,
      toleranceRelativeDenominateur: projet.toleranceRelativeDenominateur,
      observations,
      auteurId: user.id, createdAt: Date.now(),
    };
    const resultat = this._calculerResultat(travail, user);
    db.travaux.push(travail);
    db.resultats.push(resultat);
    projet.updatedAt = Date.now();
    this._commit();
    return { travail: { ...travail }, resultat };
  }

  async recalculerTravail(travailId) {
    const user = this._requireActive();
    const db = this._db;
    const travail = db.travaux.find((t) => t.id === travailId);
    if (!travail) throw new Error('Travail introuvable.');
    const resultat = this._calculerResultat(travail, user);
    db.resultats.push(resultat);
    this._commit();
    return resultat;
  }

  async deleteTravail(travailId) {
    const user = this._requireActive();
    const db = this._db;
    const travail = db.travaux.find((t) => t.id === travailId);
    if (!travail) return;
    const projet = db.projets.find((p) => p.id === travail.projetId);
    const estProprietaire = projet && projet.proprietaireId === user.id;
    if (travail.auteurId !== user.id && user.role !== 'administrateur' && !estProprietaire) {
      throw new Error('Seul l’auteur du cheminement, le propriétaire du projet ou un administrateur peut le supprimer.');
    }
    db.travaux = db.travaux.filter((t) => t.id !== travailId);
    db.resultats = db.resultats.filter((r) => r.travailId !== travailId);
    this._commit();
  }

  // ---------------------------------------------------------------- administration

  async setUserStatut(userId, statut) {
    const admin = this._requireAdmin();
    if (admin.id === userId) throw new Error('Vous ne pouvez pas suspendre votre propre compte.');
    if (!['actif', 'suspendu'].includes(statut)) throw new Error('Statut invalide.');
    const target = this._db.users.find((u) => u.id === userId);
    if (!target) throw new Error('Membre introuvable.');
    target.statut = statut;
    this._commit();
  }

  async addAnnouncement({ titre, contenu }) {
    const admin = this._requireAdmin();
    const t = oneLine(titre, 120);
    const c = cleanText(contenu, 500);
    if (!t) throw new Error('Donnez un titre à l’annonce.');
    if (!c) throw new Error('Écrivez le contenu de l’annonce.');
    const annonce = { id: uid('a'), titre: t, contenu: c, auteurId: admin.id, createdAt: Date.now() };
    this._db.announcements.push(annonce);
    this._commit();
    return annonce;
  }

  async deleteAnnouncement(annonceId) {
    this._requireAdmin();
    this._db.announcements = this._db.announcements.filter((a) => a.id !== annonceId);
    this._commit();
  }

  async resetDemo() {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    const db = await this._buildSeed();
    this._db = db;
    this._write(db);
    this._notifyAuth();
    this._notifyData();
  }

  // ---------------------------------------------------------------- données de démonstration

  async _buildSeed() {
    const now = Date.now();
    const H = 3600000;
    const D = 86400000;
    const people = [
      {
        id: 'u_admin', email: 'admin@toponet.app', prenom: 'Awa', nom: 'Traoré',
        role: 'administrateur', statut: 'actif', ville: 'Abidjan',
        bio: 'Administratrice de la communauté TopoNet. Géomètre-expert, je veille à la qualité des échanges et au respect de chacun.',
        formation: 'Géomètre-expert — INP-HB / ESGT',
        specialites: 'Bornage, lotissement, expertise foncière',
        materiel: 'Trimble R12i, station totale Trimble S7',
        logiciels: 'AutoCAD, Covadis, QGIS',
        realisations: 'Lotissement de 120 lots à Bingerville ; bornage de 45 parcelles à Grand-Bassam',
        createdAt: now - 120 * D,
      },
      {
        id: 'u_koffi', email: 'koffi@toponet.app', prenom: 'Koffi', nom: 'Mensah',
        role: 'geometre', statut: 'actif', ville: 'Abidjan',
        bio: "Géomètre-topographe indépendant, 8 ans d'expérience en VRD et aménagement foncier.",
        formation: 'Licence professionnelle de topographie',
        specialites: 'VRD, implantation, contrôle altimétrique',
        materiel: 'Leica TS16, GNSS Emlid RS2',
        logiciels: 'Civil 3D, Covadis',
        realisations: 'Voiries du lotissement Les Palmiers',
        createdAt: now - 80 * D,
      },
      {
        id: 'u_aicha', email: 'aicha@toponet.app', prenom: 'Aïcha', nom: 'Diallo',
        role: 'topographe', statut: 'actif', ville: 'Yamoussoukro',
        bio: "Topographe sur chantiers routiers. J'aime partager mes retours de terrain et apprendre des anciens.",
        formation: 'BTS Géomatique',
        specialites: 'Nivellement, profils en long, DAO',
        materiel: 'Station totale Topcon, niveau optique',
        logiciels: 'QGIS, AutoCAD',
        realisations: 'Suivi topographique de 12 km de route',
        createdAt: now - 40 * D,
      },
      {
        id: 'u_yann', email: 'yann@toponet.app', prenom: 'Yann', nom: 'Kouassi',
        role: 'etudiant', statut: 'actif', ville: 'Bouaké',
        bio: 'Étudiant en géomatique, à la recherche de conseils pour mon premier stage.',
        formation: 'Licence Géomatique (en cours)',
        specialites: 'Cartographie, SIG',
        materiel: '', logiciels: 'QGIS, Excel', realisations: '',
        createdAt: now - 10 * D,
      },
    ];
    const users = await Promise.all(people.map(async (p) => {
      const salt = randomHex(16);
      const passwordHash = await hashPassword(DEMO_PASSWORD, salt);
      return { ...p, salt, passwordHash };
    }));

    const posts = [
      { id: 'p_bienvenue', auteurId: 'u_admin', type: 'annonce', createdAt: now - 2 * D, contenu: "Bienvenue sur TopoNet, le réseau des géomètres et topographes ! Présentez-vous, partagez vos expériences de terrain et posez vos questions. Soyez respectueux et précis : c'est ce qui fait la force de la communauté." },
      { id: 'p_controle', auteurId: 'u_koffi', type: 'experience', createdAt: now - 26 * H, contenu: "Retour d'expérience : sur un lotissement de 80 lots en zone latéritique, nous avons doublé le nombre de points de contrôle altimétrique. Résultat : un écart maximal de 8 mm au lieu de 2 cm sur le rattachement des regards. Un bon maillage vaut mieux qu'un long calcul." },
      { id: 'p_cubatures', auteurId: 'u_aicha', type: 'question', createdAt: now - 9 * H, contenu: "Question aux utilisateurs de Covadis : quelle méthode privilégiez-vous pour le calcul de cubatures sur un terrain en pente ? J'hésite entre la méthode des prismes et le modèle numérique de terrain." },
      { id: 'p_stage', auteurId: 'u_yann', type: 'question', createdAt: now - 5 * H, contenu: 'Bonjour à tous, je prépare mon premier stage. Quels logiciels me conseillez-vous de maîtriser en priorité : AutoCAD, Covadis ou QGIS ? Merci pour vos conseils !' },
      { id: 'p_mission', auteurId: 'u_koffi', type: 'opportunite', createdAt: now - 2 * H, contenu: "Notre cabinet recherche un topographe disponible pour un chantier de voirie de 3 semaines dans la région d'Abidjan. Matériel fourni, début la semaine prochaine. Contactez-moi en commentaire." },
      { id: 'p_rattachement', auteurId: 'u_admin', type: 'experience', createdAt: now - 1 * H, contenu: "Rappel : pensez à vérifier systématiquement le rattachement au réseau de référence avant chaque chantier (borne IGN ou point connu). C'est la première source d'erreur sur les levés." },
    ];

    const comments = [
      { id: 'c_1', postId: 'p_bienvenue', auteurId: 'u_aicha', createdAt: now - 40 * H, contenu: "Merci pour l'accueil ! Ravie de rejoindre le réseau." },
      { id: 'c_2', postId: 'p_bienvenue', auteurId: 'u_yann', createdAt: now - 38 * H, contenu: "Bonjour à tous, content d'être là !" },
      { id: 'c_3', postId: 'p_controle', auteurId: 'u_aicha', createdAt: now - 20 * H, contenu: 'Très bon rappel, le maillage de contrôle change tout.' },
      { id: 'c_4', postId: 'p_cubatures', auteurId: 'u_koffi', createdAt: now - 7 * H, contenu: 'Pour un terrain en pente, je pars sur un MNT avec des lignes de rupture. La méthode des prismes reste utile pour un contrôle rapide.' },
      { id: 'c_5', postId: 'p_stage', auteurId: 'u_aicha', createdAt: now - 4 * H, contenu: "AutoCAD et Excel d'abord, puis QGIS. Covadis viendra pendant le stage." },
      { id: 'c_6', postId: 'p_rattachement', auteurId: 'u_yann', createdAt: now - 30 * 60000, contenu: 'Noté, merci pour le conseil.' },
    ];

    const likePairs = [
      ['p_bienvenue', 'u_koffi'], ['p_bienvenue', 'u_aicha'],
      ['p_controle', 'u_admin'], ['p_controle', 'u_aicha'], ['p_controle', 'u_yann'],
      ['p_cubatures', 'u_koffi'], ['p_cubatures', 'u_admin'],
      ['p_stage', 'u_aicha'], ['p_stage', 'u_koffi'],
      ['p_mission', 'u_admin'],
      ['p_rattachement', 'u_koffi'], ['p_rattachement', 'u_aicha'], ['p_rattachement', 'u_yann'],
    ];
    const likes = likePairs.map(([postId, uidLike], i) => ({
      id: `${postId}__${uidLike}`, postId, uid: uidLike, createdAt: now - (30 - i) * H,
    }));

    const followPairs = [
      ['u_aicha', 'u_koffi'], ['u_aicha', 'u_admin'],
      ['u_yann', 'u_koffi'], ['u_yann', 'u_aicha'], ['u_yann', 'u_admin'],
      ['u_koffi', 'u_admin'], ['u_admin', 'u_koffi'],
    ];
    const follows = followPairs.map(([abonneId, suiviId]) => ({
      id: `${abonneId}__${suiviId}`, abonneId, suiviId, createdAt: now - 5 * D,
    }));

    const announcements = [
      {
        id: 'a_bienvenue', auteurId: 'u_admin', createdAt: now - 2 * D,
        titre: 'Bienvenue sur TopoNet',
        contenu: 'Le réseau des géomètres et topographes est ouvert. Publiez vos expériences, posez vos questions et suivez vos confrères.',
      },
    ];

    const projets = [
      {
        id: 'pr_demo', proprietaireId: 'u_admin',
        nom: 'Lotissement Les Palmiers — voirie',
        description: 'Projet de démonstration : rattachement d’un cheminement entre deux bornes connues (UTM 30N, Z relatif).',
        fuseauUtm: 30, referenceZ: 'relatif', zReference: 300,
        toleranceCm: 2, toleranceRelativeDenominateur: 10000,
        origineX: null, origineY: null,
        createdAt: now - 6 * D, updatedAt: now - 5 * H,
      },
    ];
    const points = [
      {
        id: 'pt_borne_a', projetId: 'pr_demo', code: 'BORNE-A',
        x: 450000, y: 1350000, z: 300,
        systemeCoordonnees: 'UTM 30N WGS84', referenceZ: 'relatif',
        precisionCm: 1, methode: 'GNSS statique', auteurId: 'u_admin',
        statut: 'Vérifié', verifieParId: 'u_koffi', verifieLe: now - 4 * D, version: 1,
        createdAt: now - 6 * D, updatedAt: now - 4 * D,
      },
      {
        id: 'pt_borne_b', projetId: 'pr_demo', code: 'BORNE-B',
        x: 450100, y: 1350000, z: 300.2,
        systemeCoordonnees: 'UTM 30N WGS84', referenceZ: 'relatif',
        precisionCm: 1, methode: 'GNSS statique', auteurId: 'u_koffi',
        statut: 'Vérifié', verifieParId: 'u_admin', verifieLe: now - 4 * D, version: 1,
        createdAt: now - 6 * D, updatedAt: now - 4 * D,
      },
      {
        id: 'pt_repere_1', projetId: 'pr_demo', code: 'REPERE-1',
        x: 450000, y: 1349950, z: 299.85,
        systemeCoordonnees: 'UTM 30N WGS84', referenceZ: 'relatif',
        precisionCm: 2, methode: 'Station totale', auteurId: 'u_aicha',
        statut: 'Non vérifié', verifieParId: null, verifieLe: null, version: 1,
        createdAt: now - 2 * D, updatedAt: now - 2 * D,
      },
    ];
    const observationsDemo = [{ station: 'P1', angleG: 100, distanceM: 100.005 }];
    const rDemo = calculerCheminement({
      type: 'encadre',
      gisementInitialG: 0,
      sensAngles: 'droite',
      observations: observationsDemo,
      pointDepart: { code: 'BORNE-A', x: 450000, y: 1350000, z: 300 },
      pointArrivee: { code: 'BORNE-B', x: 450100, y: 1350000, z: 300.2 },
      toleranceCm: 2,
      toleranceRelativeDenominateur: 10000,
    });
    const travaux = [
      {
        id: 'tr_demo', projetId: 'pr_demo',
        nom: 'Cheminement BORNE-A → BORNE-B',
        type: 'encadre', gisementInitialG: 0, sensAngles: 'droite',
        pointDepartId: 'pt_borne_a', pointArriveeId: 'pt_borne_b',
        toleranceCm: 2, toleranceRelativeDenominateur: 10000,
        observations: observationsDemo, auteurId: 'u_koffi', createdAt: now - 5 * H,
      },
    ];
    const resultats = [
      {
        id: 'r_demo', travailId: 'tr_demo', projetId: 'pr_demo',
        fx: rDemo.fx, fy: rDemo.fy, fermetureM: rDemo.fermetureM,
        sommeDistances: rDemo.sommeDistances, toleranceM: rDemo.toleranceM,
        conforme: rDemo.conforme, rapportFermeture: rDemo.rapportFermeture,
        stations: rDemo.stations, xDepart: rDemo.xDepart, yDepart: rDemo.yDepart,
        xArriveeCompense: rDemo.xArriveeCompense, yArriveeCompense: rDemo.yArriveeCompense,
        calculeParId: 'u_koffi', calculeLe: now - 5 * H + 60000,
      },
    ];

    return normalize({
      users, posts, comments, likes, follows, announcements,
      projets, points, travaux, resultats, session: null,
    });
  }
}
