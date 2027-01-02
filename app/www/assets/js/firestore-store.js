// Mode Firestore : authentification Firebase (e-mail / mot de passe) et
// synchronisation temps réel des profils, publications, commentaires, likes,
// abonnements et annonces.
//
// Le SDK Firebase est chargé à la demande depuis le CDN officiel Google
// (www.gstatic.com) uniquement lorsque le site est configuré pour Firestore.
// Aucune étape de build n'est nécessaire.

import {
  cleanText, oneLine, isValidEmail, parseDecimal, parseOptionalDecimal,
} from './utils.js';
import { calculerCheminement } from './topo.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const SIGNUP_ROLES = ['topographe', 'geometre', 'etudiant', 'cabinet'];
const POST_TYPES = ['experience', 'question', 'opportunite', 'annonce'];
const FUSEAUX_UTM = [30, 31];
const REFERENCES_Z = ['relatif', 'ellipsoidal'];
const TYPES_CHEMINEMENT = ['encadre', 'ferme'];
const SENS_ANGLES = ['droite', 'gauche'];

function emptyCache() {
  return {
    users: [], posts: [], comments: [], likes: [], follows: [], announcements: [],
    projets: [], points: [], travaux: [], resultats: [],
  };
}

function userError(message) {
  const err = new Error(message);
  err.toponet = true;
  return err;
}

/** Traduit les codes d'erreur Firebase en messages clairs en français. */
export function mapFirebaseError(err) {
  if (err && err.toponet) return err.message;
  const code = (err && (err.code || '')) || '';
  const msg = (err && err.message) || '';
  const table = {
    'auth/invalid-credential': 'E-mail ou mot de passe incorrect.',
    'auth/invalid-login-credentials': 'E-mail ou mot de passe incorrect.',
    'auth/wrong-password': 'E-mail ou mot de passe incorrect.',
    'auth/user-not-found': 'E-mail ou mot de passe incorrect.',
    'auth/user-disabled': 'Ce compte a été désactivé.',
    'auth/invalid-email': 'Adresse e-mail invalide.',
    'auth/invalid-api-key': 'Le service en ligne est momentanément indisponible. Réessayez plus tard ou contactez l’équipe TopoNet.',
    'auth/email-already-in-use': 'Un compte existe déjà avec cet e-mail.',
    'auth/weak-password': 'Le mot de passe doit contenir au moins 6 caractères.',
    'auth/too-many-requests': 'Trop de tentatives. Réessayez dans quelques minutes.',
    'auth/network-request-failed': 'Connexion impossible. Vérifiez votre accès à Internet.',
    'auth/operation-not-allowed': 'La connexion par e-mail est momentanément indisponible. Réessayez plus tard ou contactez l’équipe TopoNet.',
    'auth/configuration-not-found': 'La connexion par e-mail est momentanément indisponible. Réessayez plus tard ou contactez l’équipe TopoNet.',
    'permission-denied': 'Accès refusé. Vérifiez que votre compte est actif ou contactez l’équipe TopoNet.',
    'unavailable': 'Le service est momentanément injoignable. Vérifiez votre connexion Internet puis réessayez.',
    'failed-precondition': 'Le service en ligne n’est pas encore prêt. Réessayez plus tard.',
    'not-found': 'Élément introuvable (il a peut-être été supprimé).',
    'resource-exhausted': 'Le service est momentanément saturé. Réessayez plus tard.',
    'invalid-argument': 'Données invalides. Vérifiez les champs saisis.',
  };
  if (code && table[code]) return table[code];
  if (code.startsWith('auth/api-key-not-valid')) {
    return 'Le service en ligne est momentanément indisponible. Réessayez plus tard ou contactez l’équipe TopoNet.';
  }
  if (code.startsWith('auth/')) {
    return 'Connexion impossible. Vérifiez vos identifiants ou réessayez plus tard.';
  }
  return 'Une erreur est survenue. Réessayez.';
}

function validerProjet(input) {
  const nom = oneLine(input && input.nom, 120);
  if (!nom) throw userError('Le nom du projet est obligatoire.');
  const fuseauUtm = Number(input.fuseauUtm);
  if (!FUSEAUX_UTM.includes(fuseauUtm)) throw userError('Fuseau UTM non pris en charge (30N ou 31N).');
  const referenceZ = String(input.referenceZ || '');
  if (!REFERENCES_Z.includes(referenceZ)) throw userError('Référence altimétrique invalide (relatif ou ellipsoïdal).');
  const toleranceCm = parseDecimal(input.toleranceCm);
  if (!Number.isFinite(toleranceCm) || toleranceCm <= 0) {
    throw userError('La tolérance en centimètres doit être positive.');
  }
  const denominateur = parseDecimal(input.toleranceRelativeDenominateur);
  if (!Number.isInteger(denominateur) || denominateur <= 0) {
    throw userError('Le dénominateur de tolérance relative doit être un entier positif.');
  }
  let zReference = null;
  if (referenceZ === 'relatif') {
    zReference = parseDecimal(input.zReference);
    if (!Number.isFinite(zReference)) {
      throw userError('Une référence Z relative exige une altitude de référence Z0.');
    }
  }
  const origineX = parseOptionalDecimal(input.origineX);
  const origineY = parseOptionalDecimal(input.origineY);
  if (Number.isNaN(origineX)) throw userError('Origine X invalide.');
  if (Number.isNaN(origineY)) throw userError('Origine Y invalide.');
  return {
    nom, description: cleanText(input.description, 500),
    fuseauUtm, referenceZ, zReference, toleranceCm,
    toleranceRelativeDenominateur: denominateur, origineX, origineY,
  };
}

function validerPoint(input, projet) {
  const code = oneLine(input && input.code, 40);
  if (!code) throw userError('Le code du point est obligatoire.');
  const x = parseDecimal(input.x);
  const y = parseDecimal(input.y);
  const z = parseDecimal(input.z);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
    throw userError('Coordonnées X, Y et Z invalides.');
  }
  const precisionCm = parseOptionalDecimal(input.precisionCm);
  if (Number.isNaN(precisionCm)) throw userError('La précision doit être un nombre positif (en cm).');
  if (precisionCm !== null && precisionCm <= 0) throw userError('La précision doit être positive.');
  return {
    code, x, y, z, precisionCm,
    methode: oneLine(input.methode, 120),
    systemeCoordonnees: `UTM ${projet.fuseauUtm}N WGS84`,
    referenceZ: projet.referenceZ,
  };
}

function validerTravail(input) {
  const nom = oneLine(input && input.nom, 120);
  if (!nom) throw userError('Le nom du travail est obligatoire.');
  const type = String(input.type || '');
  if (!TYPES_CHEMINEMENT.includes(type)) throw userError('Type de cheminement invalide.');
  const sensAngles = String(input.sensAngles || 'droite');
  if (!SENS_ANGLES.includes(sensAngles)) throw userError('Sens des angles invalide.');
  const gisementInitialG = parseDecimal(input.gisementInitialG);
  if (!Number.isFinite(gisementInitialG) || gisementInitialG < 0 || gisementInitialG > 400) {
    throw userError('Le gisement initial doit être compris entre 0 et 400 grades.');
  }
  const brut = Array.isArray(input.observations) ? input.observations : [];
  if (!brut.length) throw userError('Le cheminement ne contient aucune observation.');
  if (brut.length > 100) throw userError('Un cheminement est limité à 100 observations.');
  const observations = brut.map((o, i) => {
    const station = oneLine(o && o.station, 40);
    if (!station) throw userError(`La station ${i + 1} est obligatoire.`);
    const angleG = parseDecimal(o.angleG);
    if (!Number.isFinite(angleG)) throw userError(`L’angle de la station ${station} est invalide.`);
    const distanceM = parseDecimal(o.distanceM);
    if (!Number.isFinite(distanceM) || distanceM <= 0) {
      throw userError(`La distance de la station ${station} doit être positive.`);
    }
    return { station, angleG, distanceM };
  });
  return {
    nom, type, sensAngles, gisementInitialG, observations,
    pointDepartId: input.pointDepartId || null,
    pointArriveeId: type === 'encadre' ? (input.pointArriveeId || null) : null,
  };
}

export class FirestoreStore {
  constructor(config) {
    this.mode = 'firebase';
    this.config = config;
    this._user = null;
    this._authCb = null;
    this._dataCb = null;
    this._errorCb = null;
    this._unsubs = [];
    this._emitTimer = null;
    this._registration = null;
    this._cache = emptyCache();
  }

  async init() {
    let appMod;
    let authMod;
    let fsMod;
    try {
      [appMod, authMod, fsMod] = await Promise.all([
        import(`${SDK}firebase-app.js`),
        import(`${SDK}firebase-auth.js`),
        import(`${SDK}firebase-firestore.js`),
      ]);
    } catch (err) {
      throw userError('Impossible de charger le service en ligne. Vérifiez votre connexion Internet puis réessayez.');
    }
    this._authMod = authMod;
    this._fs = fsMod;
    const app = appMod.initializeApp(this.config);
    this._app = app;
    this._auth = authMod.getAuth(app);
    this._db = fsMod.getFirestore(app);
    // On attend le premier état d'authentification (session restaurée ou non)
    // pour éviter d'afficher brièvement l'écran de connexion à un membre déjà connecté.
    const firstAuth = new Promise((resolve) => { this._resolveFirstAuth = resolve; });
    authMod.onAuthStateChanged(this._auth, (fbUser) => {
      this._handleAuth(fbUser)
        .catch((err) => this._fail(err))
        .finally(() => {
          if (this._resolveFirstAuth) {
            this._resolveFirstAuth();
            this._resolveFirstAuth = null;
          }
        });
    });
    await Promise.race([firstAuth, new Promise((resolve) => { setTimeout(resolve, 6000); })]);
  }

  onAuth(cb) {
    this._authCb = cb;
    if (this._auth) cb(this._user);
  }

  onData(cb) {
    this._dataCb = cb;
    if (this._auth) cb(this._snapshot());
  }

  onError(cb) { this._errorCb = cb; }

  // ---------------------------------------------------------------- interne

  _fail(err) {
    const message = mapFirebaseError(err);
    if (this._errorCb) this._errorCb(message);
  }

  _notifyError(message) {
    if (this._errorCb) this._errorCb(message);
  }

  _snapshot() {
    const c = this._cache;
    return {
      users: c.users.map((x) => ({ ...x })),
      posts: c.posts.map((x) => ({ ...x })),
      comments: c.comments.map((x) => ({ ...x })),
      likes: c.likes.map((x) => ({ ...x })),
      follows: c.follows.map((x) => ({ ...x })),
      announcements: c.announcements.map((x) => ({ ...x })),
      projets: c.projets.map((x) => ({ ...x })),
      points: c.points.map((x) => ({ ...x })),
      travaux: c.travaux.map((x) => ({
        ...x,
        observations: Array.isArray(x.observations) ? x.observations.map((o) => ({ ...o })) : [],
      })),
      resultats: c.resultats.map((x) => ({
        ...x,
        stations: Array.isArray(x.stations) ? x.stations.map((s) => ({ ...s })) : [],
      })),
    };
  }

  _scheduleEmit() {
    if (this._emitTimer) return;
    this._emitTimer = setTimeout(() => {
      this._emitTimer = null;
      if (this._dataCb) this._dataCb(this._snapshot());
    }, 25);
  }

  _setUser(user) {
    this._user = user;
    if (this._authCb) this._authCb(user);
  }

  _unsubscribeAll() {
    for (const unsub of this._unsubs) {
      try { unsub(); } catch { /* ignore */ }
    }
    this._unsubs = [];
  }

  async _handleAuth(fbUser) {
    this._unsubscribeAll();
    this._cache = emptyCache();

    if (!fbUser) {
      this._setUser(null);
      this._scheduleEmit();
      return;
    }

    // Une inscription est en cours : attendre que le profil soit créé.
    if (this._registration) {
      try {
        await this._registration.done;
      } catch {
        return; // register() se charge de déconnecter et de remonter l'erreur.
      }
    }

    const ref = this._fs.doc(this._db, 'users', fbUser.uid);
    let snap;
    try {
      snap = await this._fs.getDoc(ref);
      if (!snap.exists()) {
        // Compte créé hors du site (console Firebase) : profil par défaut.
        await this._fs.setDoc(ref, {
          email: fbUser.email || '',
          prenom: '', nom: '', role: 'topographe', statut: 'actif',
          ville: '', bio: '', formation: '', specialites: '', materiel: '',
          logiciels: '', realisations: '', createdAt: Date.now(),
        });
        snap = await this._fs.getDoc(ref);
      }
    } catch (err) {
      this._fail(err);
      try { await this._authMod.signOut(this._auth); } catch { /* ignore */ }
      return;
    }

    this._setUser({ id: fbUser.uid, ...snap.data() });
    this._subscribeAll();
  }

  _subscribeAll() {
    const fs = this._fs;
    const db = this._db;
    const defs = [
      ['users', fs.query(fs.collection(db, 'users'), fs.limit(1000))],
      ['posts', fs.query(fs.collection(db, 'publications'), fs.orderBy('createdAt', 'desc'), fs.limit(300))],
      ['comments', fs.query(fs.collection(db, 'commentaires'), fs.orderBy('createdAt', 'asc'), fs.limit(1000))],
      ['likes', fs.collection(db, 'likes')],
      ['follows', fs.collection(db, 'abonnements')],
      ['announcements', fs.query(fs.collection(db, 'annonces'), fs.orderBy('createdAt', 'desc'), fs.limit(30))],
      ['projets', fs.query(fs.collection(db, 'projets'), fs.orderBy('createdAt', 'desc'), fs.limit(200))],
      ['points', fs.query(fs.collection(db, 'points'), fs.limit(1000))],
      ['travaux', fs.query(fs.collection(db, 'travaux'), fs.orderBy('createdAt', 'desc'), fs.limit(300))],
      ['resultats', fs.query(fs.collection(db, 'resultats'), fs.orderBy('calculeLe', 'desc'), fs.limit(500))],
    ];
    for (const [key, ref] of defs) {
      const unsub = fs.onSnapshot(ref, (snap) => {
        this._cache[key] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        this._scheduleEmit();
      }, (err) => {
        console.error('TopoNet snapshot', key, err);
        this._notifyError(mapFirebaseError(err));
      });
      this._unsubs.push(unsub);
    }
  }

  _requireAuth() {
    if (!this._auth || !this._auth.currentUser) {
      throw userError('Votre session a expiré. Reconnectez-vous.');
    }
    return this._auth.currentUser;
  }

  /** Vérifie le rôle administrateur auprès du serveur Firestore (jamais uniquement en local). */
  async _requireAdmin() {
    const u = this._requireAuth();
    let snap;
    try {
      snap = await this._fs.getDocFromServer(this._fs.doc(this._db, 'users', u.uid));
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
    const data = snap.data();
    if (!data || data.role !== 'administrateur' || data.statut === 'suspendu') {
      throw userError('Action refusée : votre compte n’a pas les droits administrateur.');
    }
    return { uid: u.uid, ...data };
  }

  // ---------------------------------------------------------------- authentification

  async register({ prenom, nom, email, password, role }) {
    const p = oneLine(prenom, 60);
    const n = oneLine(nom, 60);
    const mail = String(email ?? '').trim().toLowerCase();
    if (!p || !n) throw userError('Indiquez votre prénom et votre nom.');
    if (!isValidEmail(mail)) throw userError('Adresse e-mail invalide.');
    if (String(password ?? '').length < 6) throw userError('Le mot de passe doit contenir au moins 6 caractères.');
    if (!SIGNUP_ROLES.includes(role)) throw userError('Rôle invalide.');

    let resolveReg;
    let rejectReg;
    const done = new Promise((res, rej) => { resolveReg = res; rejectReg = rej; });
    done.catch(() => {}); // le rejet est traité par _handleAuth et register()
    const reg = { done };
    this._registration = reg;

    let cred = null;
    try {
      cred = await this._authMod.createUserWithEmailAndPassword(this._auth, mail, password);
      await this._authMod.updateProfile(cred.user, { displayName: `${p} ${n}` });
      await this._fs.setDoc(this._fs.doc(this._db, 'users', cred.user.uid), {
        email: mail, prenom: p, nom: n, role, statut: 'actif',
        ville: '', bio: '', formation: '', specialites: '', materiel: '',
        logiciels: '', realisations: '', createdAt: Date.now(),
      });
      resolveReg();
      return { id: cred.user.uid, email: mail, prenom: p, nom: n, role, statut: 'actif' };
    } catch (err) {
      rejectReg(err);
      if (cred && this._auth.currentUser) {
        try { await this._authMod.signOut(this._auth); } catch { /* ignore */ }
      }
      throw userError(mapFirebaseError(err));
    } finally {
      setTimeout(() => { if (this._registration === reg) this._registration = null; }, 2500);
    }
  }

  async login(email, password) {
    const mail = String(email ?? '').trim().toLowerCase();
    if (!isValidEmail(mail)) throw userError('Adresse e-mail invalide.');
    if (!password) throw userError('Saisissez votre mot de passe.');
    try {
      await this._authMod.signInWithEmailAndPassword(this._auth, mail, String(password));
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  async logout() {
    try {
      await this._authMod.signOut(this._auth);
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  async updateProfile(patch) {
    const u = this._requireAuth();
    const data = {
      prenom: oneLine(patch.prenom, 60),
      nom: oneLine(patch.nom, 60),
      ville: oneLine(patch.ville, 80),
      bio: cleanText(patch.bio, 300),
      formation: oneLine(patch.formation, 160),
      specialites: oneLine(patch.specialites, 160),
      materiel: oneLine(patch.materiel, 160),
      logiciels: oneLine(patch.logiciels, 160),
      realisations: oneLine(patch.realisations, 300),
    };
    if (!data.prenom || !data.nom) throw userError('Le prénom et le nom sont obligatoires.');
    const isAdmin = this._user && this._user.role === 'administrateur';
    if (!isAdmin && SIGNUP_ROLES.includes(patch.role)) data.role = patch.role;
    try {
      await this._fs.updateDoc(this._fs.doc(this._db, 'users', u.uid), data);
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
    if (this._user) this._setUser({ ...this._user, ...data });
    return { ...(this._user || {}), ...data };
  }

  // ---------------------------------------------------------------- réseau social

  async addPost({ contenu, type }) {
    const u = this._requireAuth();
    const texte = cleanText(contenu, 500);
    if (!texte) throw userError('Écrivez votre publication avant de publier.');
    if (!POST_TYPES.includes(type)) throw userError('Type de publication invalide.');
    try {
      await this._fs.addDoc(this._fs.collection(this._db, 'publications'), {
        auteurId: u.uid, contenu: texte, type, createdAt: Date.now(),
      });
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  async deletePost(postId) {
    this._requireAuth();
    try {
      await this._fs.deleteDoc(this._fs.doc(this._db, 'publications', postId));
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  async addComment(postId, contenu) {
    const u = this._requireAuth();
    const texte = cleanText(contenu, 500);
    if (!texte) throw userError('Écrivez un commentaire avant de l’envoyer.');
    try {
      await this._fs.addDoc(this._fs.collection(this._db, 'commentaires'), {
        postId, auteurId: u.uid, contenu: texte, createdAt: Date.now(),
      });
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  async deleteComment(commentId) {
    this._requireAuth();
    try {
      await this._fs.deleteDoc(this._fs.doc(this._db, 'commentaires', commentId));
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  async toggleLike(postId) {
    const u = this._requireAuth();
    const existing = this._cache.likes.find((l) => l.postId === postId && l.uid === u.uid);
    const ref = this._fs.doc(this._db, 'likes', `${postId}__${u.uid}`);
    try {
      if (existing) {
        await this._fs.deleteDoc(ref);
      } else {
        await this._fs.setDoc(ref, { postId, uid: u.uid, createdAt: Date.now() });
      }
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  async toggleFollow(targetId) {
    const u = this._requireAuth();
    if (targetId === u.uid) return;
    const existing = this._cache.follows.find((f) => f.abonneId === u.uid && f.suiviId === targetId);
    const ref = this._fs.doc(this._db, 'abonnements', `${u.uid}__${targetId}`);
    try {
      if (existing) {
        await this._fs.deleteDoc(ref);
      } else {
        await this._fs.setDoc(ref, { abonneId: u.uid, suiviId: targetId, createdAt: Date.now() });
      }
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  // ---------------------------------------------------------------- projets & topographie

  _requireActif() {
    this._requireAuth();
    if (this._user && this._user.statut === 'suspendu') {
      throw userError('Votre compte est suspendu. Contactez un administrateur.');
    }
  }

  async _chargerProjet(projetId) {
    const enCache = this._cache.projets.find((p) => p.id === projetId);
    if (enCache) return enCache;
    let snap;
    try {
      snap = await this._fs.getDoc(this._fs.doc(this._db, 'projets', projetId));
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
    if (!snap.exists()) throw userError('Projet introuvable.');
    return { id: snap.id, ...snap.data() };
  }

  async _chargerPoint(pointId) {
    if (!pointId) return null;
    const enCache = this._cache.points.find((p) => p.id === pointId);
    if (enCache) return enCache;
    let snap;
    try {
      snap = await this._fs.getDoc(this._fs.doc(this._db, 'points', pointId));
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
    if (!snap.exists()) throw userError('Point introuvable.');
    return { id: snap.id, ...snap.data() };
  }

  async _chargerTravail(travailId) {
    const enCache = this._cache.travaux.find((t) => t.id === travailId);
    if (enCache) return enCache;
    let snap;
    try {
      snap = await this._fs.getDoc(this._fs.doc(this._db, 'travaux', travailId));
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
    if (!snap.exists()) throw userError('Travail introuvable.');
    return { id: snap.id, ...snap.data() };
  }

  _cheminement(travail, depart, arrivee) {
    return calculerCheminement({
      type: travail.type,
      gisementInitialG: travail.gisementInitialG,
      sensAngles: travail.sensAngles,
      observations: travail.observations,
      pointDepart: depart ? { code: depart.code, x: depart.x, y: depart.y, z: depart.z } : null,
      pointArrivee: arrivee ? { code: arrivee.code, x: arrivee.x, y: arrivee.y, z: arrivee.z } : null,
      toleranceCm: travail.toleranceCm,
      toleranceRelativeDenominateur: travail.toleranceRelativeDenominateur,
    });
  }

  async addProject(input) {
    const u = this._requireAuth();
    this._requireActif();
    const data = validerProjet(input);
    const now = Date.now();
    try {
      const ref = await this._fs.addDoc(this._fs.collection(this._db, 'projets'), {
        ...data, proprietaireId: u.uid, createdAt: now, updatedAt: now,
      });
      return { id: ref.id, ...data, proprietaireId: u.uid, createdAt: now, updatedAt: now };
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  async deleteProject(projetId) {
    const u = this._requireAuth();
    this._requireActif();
    const projet = await this._chargerProjet(projetId);
    const admin = this._user && this._user.role === 'administrateur';
    if (projet.proprietaireId !== u.uid && !admin) {
      throw userError('Seul le propriétaire du projet ou un administrateur peut le supprimer.');
    }
    try {
      const fs = this._fs;
      const db = this._db;
      const batch = fs.writeBatch(db);
      for (const col of ['points', 'travaux', 'resultats']) {
        const snap = await fs.getDocs(fs.query(fs.collection(db, col), fs.where('projetId', '==', projetId)));
        snap.docs.forEach((d) => batch.delete(d.ref));
      }
      batch.delete(fs.doc(db, 'projets', projetId));
      await batch.commit();
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  async addPoint(input) {
    const u = this._requireAuth();
    this._requireActif();
    const projet = await this._chargerProjet(input && input.projetId);
    const data = validerPoint(input, projet);
    const now = Date.now();
    const point = {
      ...data, projetId: projet.id, auteurId: u.uid, statut: 'Non vérifié',
      verifieParId: null, verifieLe: null, version: 1, createdAt: now, updatedAt: now,
    };
    try {
      const ref = await this._fs.addDoc(this._fs.collection(this._db, 'points'), point);
      return { id: ref.id, ...point };
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  async verifyPoint(pointId) {
    const u = this._requireAuth();
    this._requireActif();
    const point = await this._chargerPoint(pointId);
    if (!point) throw userError('Point introuvable.');
    if (point.auteurId === u.uid) throw userError('Un point ne peut pas être vérifié par son auteur.');
    if (point.statut === 'Vérifié' && point.verifieParId === u.uid) return point;
    const now = Date.now();
    try {
      await this._fs.updateDoc(this._fs.doc(this._db, 'points', pointId), {
        statut: 'Vérifié', verifieParId: u.uid, verifieLe: now, updatedAt: now,
      });
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
    return { ...point, statut: 'Vérifié', verifieParId: u.uid, verifieLe: now, updatedAt: now };
  }

  async deletePoint(pointId) {
    const u = this._requireAuth();
    this._requireActif();
    const point = await this._chargerPoint(pointId);
    if (!point) return;
    const projet = await this._chargerProjet(point.projetId);
    const admin = this._user && this._user.role === 'administrateur';
    const proprietaire = projet && projet.proprietaireId === u.uid;
    if (point.auteurId !== u.uid && !admin && !proprietaire) {
      throw userError('Seul l’auteur du point, le propriétaire du projet ou un administrateur peut le supprimer.');
    }
    try {
      await this._fs.deleteDoc(this._fs.doc(this._db, 'points', pointId));
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  async addTravail(input) {
    const u = this._requireAuth();
    this._requireActif();
    const projet = await this._chargerProjet(input && input.projetId);
    const t = validerTravail(input);

    const depart = await this._chargerPoint(t.pointDepartId);
    const arrivee = await this._chargerPoint(t.pointArriveeId);
    const verifierPoint = (p, role) => {
      if (p && p.projetId && p.projetId !== projet.id) {
        throw userError(`Le point ${p.code} n’appartient pas à ce projet.`);
      }
    };
    verifierPoint(depart, 'départ');
    verifierPoint(arrivee, 'arrivée');
    if (t.type === 'encadre') {
      if (!depart || !arrivee) {
        throw userError('Un cheminement encadré exige un point de départ et un point d’arrivée.');
      }
      if (depart.id === arrivee.id) {
        throw userError('Le point de départ et le point d’arrivée doivent être différents.');
      }
    } else if (arrivee) {
      throw userError('Un cheminement fermé n’a pas de point d’arrivée distinct.');
    }

    const travailData = {
      projetId: projet.id, nom: t.nom, type: t.type,
      gisementInitialG: t.gisementInitialG, sensAngles: t.sensAngles,
      pointDepartId: depart ? depart.id : null,
      pointArriveeId: t.type === 'encadre' && arrivee ? arrivee.id : null,
      toleranceCm: projet.toleranceCm,
      toleranceRelativeDenominateur: projet.toleranceRelativeDenominateur,
      observations: t.observations, auteurId: u.uid, createdAt: Date.now(),
    };
    const r = this._cheminement(travailData, depart, arrivee);
    const now = Date.now();
    try {
      const fs = this._fs;
      const db = this._db;
      const batch = fs.writeBatch(db);
      const tRef = fs.doc(fs.collection(db, 'travaux'));
      const rRef = fs.doc(fs.collection(db, 'resultats'));
      const resultatData = {
        travailId: tRef.id, projetId: projet.id,
        fx: r.fx, fy: r.fy, fermetureM: r.fermetureM, sommeDistances: r.sommeDistances,
        toleranceM: r.toleranceM, conforme: r.conforme, rapportFermeture: r.rapportFermeture,
        stations: r.stations, xDepart: r.xDepart, yDepart: r.yDepart,
        xArriveeCompense: r.xArriveeCompense, yArriveeCompense: r.yArriveeCompense,
        calculeParId: u.uid, calculeLe: now,
      };
      batch.set(tRef, travailData);
      batch.set(rRef, resultatData);
      await batch.commit();
      return {
        travail: { id: tRef.id, ...travailData },
        resultat: { id: rRef.id, ...resultatData },
      };
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  async recalculerTravail(travailId) {
    const u = this._requireAuth();
    this._requireActif();
    const travail = await this._chargerTravail(travailId);
    const depart = await this._chargerPoint(travail.pointDepartId);
    const arrivee = await this._chargerPoint(travail.pointArriveeId);
    if (travail.pointDepartId && !depart) throw userError('Point de départ introuvable.');
    if (travail.pointArriveeId && !arrivee) throw userError('Point d’arrivée introuvable.');
    const r = this._cheminement(travail, depart, arrivee);
    const resultatData = {
      travailId: travail.id, projetId: travail.projetId,
      fx: r.fx, fy: r.fy, fermetureM: r.fermetureM, sommeDistances: r.sommeDistances,
      toleranceM: r.toleranceM, conforme: r.conforme, rapportFermeture: r.rapportFermeture,
      stations: r.stations, xDepart: r.xDepart, yDepart: r.yDepart,
      xArriveeCompense: r.xArriveeCompense, yArriveeCompense: r.yArriveeCompense,
      calculeParId: u.uid, calculeLe: Date.now(),
    };
    try {
      const ref = await this._fs.addDoc(this._fs.collection(this._db, 'resultats'), resultatData);
      return { id: ref.id, ...resultatData };
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  async deleteTravail(travailId) {
    const u = this._requireAuth();
    this._requireActif();
    const travail = await this._chargerTravail(travailId);
    const projet = await this._chargerProjet(travail.projetId);
    const admin = this._user && this._user.role === 'administrateur';
    const proprietaire = projet && projet.proprietaireId === u.uid;
    if (travail.auteurId !== u.uid && !admin && !proprietaire) {
      throw userError('Seul l’auteur du cheminement, le propriétaire du projet ou un administrateur peut le supprimer.');
    }
    try {
      const fs = this._fs;
      const db = this._db;
      const batch = fs.writeBatch(db);
      const snap = await fs.getDocs(fs.query(fs.collection(db, 'resultats'), fs.where('travailId', '==', travailId)));
      snap.docs.forEach((d) => batch.delete(d.ref));
      batch.delete(fs.doc(db, 'travaux', travailId));
      await batch.commit();
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  // ---------------------------------------------------------------- administration

  async setUserStatut(userId, statut) {
    const admin = await this._requireAdmin();
    if (admin.uid === userId) throw userError('Vous ne pouvez pas suspendre votre propre compte.');
    if (!['actif', 'suspendu'].includes(statut)) throw userError('Statut invalide.');
    try {
      await this._fs.updateDoc(this._fs.doc(this._db, 'users', userId), { statut });
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  async addAnnouncement({ titre, contenu }) {
    const admin = await this._requireAdmin();
    const t = oneLine(titre, 120);
    const c = cleanText(contenu, 500);
    if (!t) throw userError('Donnez un titre à l’annonce.');
    if (!c) throw userError('Écrivez le contenu de l’annonce.');
    try {
      await this._fs.addDoc(this._fs.collection(this._db, 'annonces'), {
        titre: t, contenu: c, auteurId: admin.uid, createdAt: Date.now(),
      });
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  async deleteAnnouncement(annonceId) {
    await this._requireAdmin();
    try {
      await this._fs.deleteDoc(this._fs.doc(this._db, 'annonces', annonceId));
    } catch (err) {
      throw userError(mapFirebaseError(err));
    }
  }

  resetDemo() {
    // Sans objet en mode Firestore.
  }
}
