// Choix du magasin de données :
//   - configuration Firebase présente dans le fichier déployé -> FirestoreStore (temps réel)
//   - sinon -> LocalStore (mode démo local, données dans le navigateur)
//
// La configuration ne peut PAS être modifiée depuis l'interface du site :
// elle est lue uniquement dans le fichier déployé (firebase-config.js ou bloc
// TOPONET_FIREBASE_CONFIG de la version autonome).

import { LocalStore } from './local-store.js';
import { FirestoreStore } from './firestore-store.js';

/** Configuration Firebase du fichier déployé. */
export function readFileConfig() {
  const cfg = window.TOPONET_FIREBASE_CONFIG;
  if (!cfg || typeof cfg !== 'object') return null;
  if (!String(cfg.apiKey || '').trim() || !String(cfg.projectId || '').trim()) return null;
  return {
    apiKey: String(cfg.apiKey).trim(),
    authDomain: String(cfg.authDomain || '').trim(),
    projectId: String(cfg.projectId).trim(),
    storageBucket: String(cfg.storageBucket || '').trim(),
    messagingSenderId: String(cfg.messagingSenderId || '').trim(),
    appId: String(cfg.appId || '').trim(),
  };
}

export function hasFirebaseConfig() {
  return Boolean(readFileConfig());
}

export function createStore() {
  const config = readFileConfig();
  return config ? new FirestoreStore(config) : new LocalStore();
}
