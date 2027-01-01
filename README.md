# TopoNet Web — le réseau des géomètres connectés

Version **site web** de TopoNet, prête à déployer sur **Vercel** et à connecter à **Google Firestore**.
Aucune étape de build : ce dossier est un site statique (HTML + CSS + JavaScript) qui peut aussi servir de base `www/` pour **Capacitor**.

---

## 1. Ce que contient ce dossier

```
TopoNet-Web/
├── index.html                  Page unique du site (SPA)
├── vercel.json                 Configuration Vercel (en-têtes, URL propres)
├── manifest.webmanifest        Manifest PWA (icône, nom, couleurs)
├── firestore.rules             Règles de sécurité Firestore à publier
├── build_standalone.py         Génère la version autonome (un seul index.html)
├── assets/
│   ├── logo.png                Logo TopoNet (512 × 512)
│   ├── favicon.png
│   ├── css/styles.css          Interface (responsive mobile / bureau)
│   └── js/
│       ├── firebase-config.js  ← À REMPLIR avec la config de votre projet Firebase
│       ├── app.js              Interface et logique de l'application
│       ├── store.js            Choix Firestore / mode démo
│       ├── firestore-store.js  Authentification + synchronisation temps réel
│       ├── local-store.js      Mode démo (données dans le navigateur)
│       ├── topo.js             Moteur de calcul topographique (cheminements Bowditch, nivellement, conversion UTM)
│       └── utils.js            Fonctions utilitaires
└── README.md
```

### Fonctionnalités

- **Comptes** : inscription et connexion par e-mail / mot de passe.
- **Fil du réseau** : publier (Expérience de terrain, Question, Opportunité, Annonce — 500 caractères max), filtrer (Tous, Abonnements, types), supprimer ses publications.
- **Interactions** : j’aime, commentaires, suivre / ne plus suivre un membre.
- **Membres** : annuaire avec recherche et fiche profil détaillée (formation, spécialités, matériel, logiciels, réalisations).
- **Profil** : édition du profil professionnel, statistiques (publications, abonnés, abonnements, j’aime reçus).
- **Administration** (rôle `administrateur` uniquement) : tableau de bord, membres (suspendre / réactiver — un membre suspendu voit un écran de blocage et ne peut plus publier, commenter, aimer ni suivre), suppression des publications et commentaires, annonces officielles affichées en haut du fil.
- **Projets topographiques** (menu **Projets**) :
  - créer un projet (nom, description, fuseau UTM 30N ou 31N, référence Z relative avec Z0 ou ellipsoïdale, tolérances absolue en cm et relative 1/N, origine du repère facultative) ;
  - gérer les **points connus** (code, X, Y, Z, précision, méthode) : tout point est créé « Non vérifié » puis peut être **vérifié par un autre membre** que son auteur ;
  - créer des **cheminements** encadrés (entre deux points connus) ou fermés (boucle), avec gisement initial en grades, sens des angles à droite / à gauche et observations (station, angle horizontal en grades, distance en mètres) ;
  - obtenir le **calcul complet** : gisements successifs, dX/dY, fermeture fX/fY, fermeture linéaire, longueur totale, tolérances (min de la tolérance absolue et de longueur / N), rapport de fermeture, conformité et tableau des **stations compensées par la méthode de Bowditch** (proportionnelle aux distances) ;
  - **recalculer** un cheminement (nouveau résultat horodaté, historique conservé) après modification des points.
  - Le moteur (`assets/js/topo.js`) est le portage JavaScript fidèle de `packages/topo_core` (mêmes conventions : X = Est, Y = Nord, gisement depuis le Nord, angles en grades, 400 g = tour complet).
- **Outils topographiques autonomes** (menu **Outils**, calculs instantanés dans le navigateur, sans enregistrement) :
  - **Nivellement** : boucle fermée ou cheminement encadré entre deux altitudes connues ; saisie des stations (distance, dénivelé ΔZ), tolérance en cm ; calcul de la longueur totale, de la fermeture altimétrique, de la conformité et du tableau des **altitudes compensées** (correction répartie proportionnellement aux distances).
  - **Conversion UTM** : coordonnées géographiques WGS84 → UTM, UTM → WGS84 et changement de fuseau entre **UTM 30N** (méridien central −3°, EPSG:32630) et **UTM 31N** (+3°, EPSG:32631), avec projection Transverse Mercator WGS84 (série de Krüger d’ordre 6) ; latitude admise de −80° à 84°.
  - Ces deux outils reprennent les formules et tolérances de `packages/topo_core` (`nivellement.dart`, `utm.dart`). Ils sont 100 % locaux : aucune donnée n’est envoyée ni stockée.
- **Deux modes de fonctionnement** :
  - **Mode démo local** (par défaut, sans configuration) : les données restent dans le navigateur (`localStorage`). Pratique pour tester immédiatement, notamment l’espace administrateur.
  - **Mode Firestore** : dès qu’une configuration Firebase est renseignée, les données sont synchronisées en temps réel entre tous les appareils.

### Comptes de démonstration (mode démo local uniquement)

| Compte | Mot de passe | Rôle |
| --- | --- | --- |
| `admin@toponet.app` | `toponet2026` | Administratrice (accès à l’espace Administration) |
| `koffi@toponet.app` | `toponet2026` | Géomètre |
| `aicha@toponet.app` | `toponet2026` | Topographe |
| `yann@toponet.app` | `toponet2026` | Étudiant |

> En mode Firestore, ces comptes de démo n’existent pas : les comptes sont créés via Firebase Authentication.

---

## 2. Tester le site sur votre ordinateur (facultatif)

Le site doit être servi par un serveur HTTP (les modules JavaScript ne fonctionnent pas en `file://`).
Dans PowerShell, depuis le dossier `TopoNet-Web` :

```powershell
python -m http.server 8123
```

Puis ouvrez <http://localhost:8123> dans votre navigateur.

---

## 2 bis. Version autonome en un seul fichier (la plus simple pour GitHub)

Le dossier voisin **`TopoNet-Standalone/`** contient un **unique fichier `index.html`** (≈ 500 Ko) qui réunit tout le site : HTML, CSS, JavaScript, logo, favicon et configuration Firebase. Aucun dossier `assets/` n'est nécessaire : c'est la méthode la plus sûre pour GitHub / Vercel, et elle évite l'écran bloqué sur « Chargement de TopoNet… » lorsque des fichiers manquent.

- **Déploiement** : sur GitHub, déposez ce fichier `index.html` à la racine du dépôt **en remplacement** de l'ancien (Add file → Upload files → glissez `index.html` → Commit changes). Vercel redéploie automatiquement.
- **Configuration Firebase** : dans ce fichier, le bloc à remplir se trouve **en tête du fichier** (lignes ~9 à 34, recherchez `TOPONET_FIREBASE_CONFIG` avec Ctrl+F) :

  ```js
  window.TOPONET_FIREBASE_CONFIG = {
    apiKey: "AIza…",
    authDomain: "votre-projet.firebaseapp.com",
    projectId: "votre-projet",
    storageBucket: "votre-projet.appspot.com",
    messagingSenderId: "1234567890",
    appId: "1:1234567890:web:abcdef123456"
  };
  ```

  Vous pouvez le modifier directement sur GitHub : ouvrez `index.html` → icône crayon ✏️ → collez vos valeurs → **Commit changes**.
- **Régénérer la version autonome** après une modification des fichiers de `TopoNet-Web/` :

  ```powershell
  python build_standalone.py
  ```

  (Python 3 suffit, aucune dépendance.) Le script relit `assets/js/firebase-config.js`, le CSS, le JavaScript et le logo, puis réécrit `../TopoNet-Standalone/index.html`.

> Un fichier autonome s'ouvre aussi directement par double-clic dans le navigateur (mode démo local, sans serveur).

---

## 3. Mettre le projet sur GitHub

> **Dépôt déjà créé ?** Le plus simple est de remplacer `index.html` par celui de `TopoNet-Standalone/` (voir 2 bis).  
> **Version classique (multi-fichiers)** : envoyez tout le contenu de `TopoNet-Web/`, **dossier `assets/` compris**. Sur la page d'upload GitHub, glissez le dossier `assets` lui-même : si seuls les fichiers à la racine sont envoyés, le CSS, le JavaScript et le logo renvoient une erreur 404 et la page reste bloquée sur « Chargement de TopoNet… ».

### Méthode A — en ligne de commande (dans le dossier `TopoNet-Web`)

1. Créez un dépôt vide sur GitHub : <https://github.com/new> (nom suggéré : `toponet-web`, sans README ni .gitignore).
2. Dans PowerShell, depuis `TopoNet-Web` :

```powershell
git init
git branch -M main
git add .
git commit -m "TopoNet Web : site prêt pour Vercel et Firestore"
git remote add origin https://github.com/VOTRE-UTILISATEUR/toponet-web.git
git push -u origin main
```

Remplacez `VOTRE-UTILISATEUR` par votre identifiant GitHub. Lors du `push`, Git demande un mot de passe : utilisez un **Personal Access Token** (GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens, droit *Contents: Read and write* sur ce dépôt).

### Méthode B — via le navigateur

1. Créez le dépôt `toponet-web` sur GitHub.
2. Sur la page du dépôt vide, cliquez sur **uploading an existing file**.
3. Glissez-déposez **tout le contenu** du dossier `TopoNet-Web` (pas le dossier lui-même), puis **Commit changes**.

---

## 4. Déployer sur Vercel

1. Allez sur <https://vercel.com> et connectez-vous (avec votre compte GitHub de préférence).
2. **Add New… → Project**.
3. Dans **Import Git Repository**, choisissez le dépôt `toponet-web` → **Import**.
4. Réglages du projet :
   - **Framework Preset** : `Other`
   - **Root Directory** : `./`
   - **Build Command** : laissez vide (ou activez « Override » et laissez vide)
   - **Output Directory** : laissez par défaut (`.`)
5. Cliquez sur **Deploy**.
6. Après quelques secondes, Vercel affiche une adresse du type `https://toponet-web.vercel.app`.

À ce stade, le site fonctionne déjà en **mode démo local**. Chaque visiteur a ses propres données dans son navigateur.

> Chaque `git push` sur `main` redéploie automatiquement le site.

---

## 5. Connecter Google Firestore

### 5.1 Console Firebase — vérifications

Dans <https://console.firebase.google.com>, ouvrez votre projet (celui que vous avez créé) :

1. **Authentification → Commencer → Méthodes de connexion** : activez **E-mail / Mot de passe**.
2. **Firestore Database** : la base doit exister (mode production ou test).
3. **Paramètres du projet (roue dentée) → Général** : dans « Vos applications », ajoutez une **application Web** (`</>`), nommez-la `TopoNet Web`.
4. Copiez l’objet `firebaseConfig` affiché.

### 5.2 Renseigner la configuration

**Pour tous les visiteurs (recommandé)** : collez vos valeurs dans le bloc `window.TOPONET_FIREBASE_CONFIG` — soit dans `assets/js/firebase-config.js` (version classique), soit **en tête de `index.html`** (version autonome, lignes ~9 à 34) :

```js
window.TOPONET_FIREBASE_CONFIG = {
  apiKey: "AIza…",
  authDomain: "votre-projet.firebaseapp.com",
  projectId: "votre-projet",
  storageBucket: "votre-projet.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef123456"
};
```

Puis committez (sur GitHub : bouton ✏️ sur le fichier → **Commit changes** ; en ligne de commande : `git add . && git commit -m "Config Firebase" && git push`). Vercel redéploie automatiquement.

> Version autonome : si vous modifiez `assets/js/firebase-config.js`, pensez à relancer `python build_standalone.py` et à renvoyer `TopoNet-Standalone/index.html` ; ou modifiez directement le bloc `TOPONET_FIREBASE_CONFIG` en tête de `index.html`.

> La configuration Firebase est lue uniquement dans le fichier déployé : elle n’est jamais affichée ni modifiable depuis l’interface du site. Pour changer de projet Firebase, modifiez le fichier puis redéployez.

> Si vous voyez « Firestore connecté » mais que la connexion échoue, le message d’erreur indique la cause (méthode e-mail non activée, règles refusées, etc.).

### 5.3 Publier les règles de sécurité

Dans la console Firebase : **Firestore Database → Règles**, remplacez tout le contenu par celui du fichier `firestore.rules`, puis **Publier**.

Ces règles garantissent notamment que :
- seul un administrateur peut suspendre un membre, supprimer les publications / commentaires des autres et publier des annonces ;
- un utilisateur ne peut pas se donner lui-même le rôle `administrateur` ;
- un membre suspendu ne peut plus publier, commenter, aimer ni suivre ;
- chaque utilisateur ne peut modifier que son propre profil (sans changer son rôle ni son statut) ;
- pour les projets topographiques : seul le propriétaire du projet (ou un administrateur) peut le supprimer ; un point ne peut être vérifié que par un autre membre que son auteur ; les cheminements ne sont pas modifiables (on en crée un nouveau ou on recalcule) ; seuls l’auteur, le propriétaire du projet ou un administrateur peuvent supprimer un point, un cheminement ou un résultat.

> **Important** : après cette mise à jour, pensez à republier `firestore.rules` dans la console Firebase (section 5.3) **avant** d’utiliser les projets en mode Firestore ; sinon les nouvelles collections sont refusées (`permission-denied`).

### 5.4 Se nommer administrateur

1. Sur le site, créez votre compte avec votre e-mail (ex. `ouedraogosorin@gmail.com`).
2. Dans la console Firebase : **Firestore Database → Données → collection `users`** → ouvrez le document dont l’identifiant est votre UID → modifiez le champ `role` en `administrateur` → **Mettre à jour**.
3. Rechargez le site (reconnectez-vous si nécessaire) : l’entrée **Administration** apparaît dans le menu et le bouton **Administration** dans votre profil.

> C’est la seule opération à faire manuellement : ensuite, l’administrateur peut tout gérer depuis le site (suspendre / réactiver les membres, modérer, publier des annonces).

---

## 6. Structure des données Firestore

| Collection | Document | Champs principaux |
| --- | --- | --- |
| `users` | UID Firebase | `email`, `prenom`, `nom`, `role` (`topographe`, `geometre`, `etudiant`, `cabinet`, `administrateur`), `statut` (`actif` / `suspendu`), `ville`, `bio`, `formation`, `specialites`, `materiel`, `logiciels`, `realisations`, `createdAt` |
| `publications` | auto | `auteurId`, `contenu` (≤ 500), `type` (`experience`, `question`, `opportunite`, `annonce`), `createdAt` |
| `commentaires` | auto | `postId`, `auteurId`, `contenu`, `createdAt` |
| `likes` | `<postId>__<uid>` | `postId`, `uid`, `createdAt` |
| `abonnements` | `<abonneId>__<suiviId>` | `abonneId`, `suiviId`, `createdAt` |
| `annonces` | auto | `titre`, `contenu`, `auteurId`, `createdAt` |
| `projets` | auto | `nom`, `description` (≤ 500), `proprietaireId`, `fuseauUtm` (30 / 31), `referenceZ` (`relatif` / `ellipsoidal`), `zReference`, `toleranceCm`, `toleranceRelativeDenominateur`, `origineX`, `origineY`, `createdAt`, `updatedAt` |
| `points` | auto | `projetId`, `code`, `x`, `y`, `z`, `systemeCoordonnees`, `referenceZ`, `precisionCm`, `methode`, `auteurId`, `statut` (`Non vérifié` / `Vérifié`), `verifieParId`, `verifieLe`, `version`, `createdAt`, `updatedAt` |
| `travaux` | auto | `projetId`, `nom`, `type` (`encadre` / `ferme`), `gisementInitialG`, `sensAngles` (`droite` / `gauche`), `pointDepartId`, `pointArriveeId`, `toleranceCm`, `toleranceRelativeDenominateur`, `observations` (liste `{ station, angleG, distanceM }`), `auteurId`, `createdAt` |
| `resultats` | auto | `travailId`, `projetId`, `fx`, `fy`, `fermetureM`, `sommeDistances`, `toleranceM`, `conforme`, `rapportFermeture` (`null` si fermeture nulle), `stations` (liste des stations compensées), `xDepart`, `yDepart`, `xArriveeCompense`, `yArriveeCompense`, `calculeParId`, `calculeLe` |

Les dates (`createdAt`, `updatedAt`, `calculeLe`, `verifieLe`) sont des nombres (millisecondes depuis le 1er janvier 1970). Les angles sont en **grades**, les distances et coordonnées en **mètres** (X = Est, Y = Nord).

---

## 7. Étape suivante : l’application Capacitor

Ce site est déjà un dossier statique complet : il peut devenir la coquille web de l’application Capacitor (Android / iOS).

```powershell
# Dans un nouveau dossier de travail, avec Node.js installé
npm init -y
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "TopoNet" app.toponet.web --web-dir www
# Copiez le contenu de TopoNet-Web (index.html, assets/, manifest.webmanifest) dans www/
npx cap add android
npx cap sync
npx cap open android
```

> Pensez à ajouter dans `firebase-config.js` le domaine `localhost` et le domaine de production dans **Firebase → Authentification → Paramètres → Domaines autorisés** si nécessaire.

---

## 8. Notes et limites actuelles

- Le site reprend le **réseau social** de TopoNet (publications, commentaires, likes, abonnements, administration), l’**étape 1 topographique** (projets, points connus avec vérification croisée, cheminements encadrés / fermés avec compensation de Bowditch) et l’**étape 2** (outils autonomes : nivellement compensé, conversion UTM 30N/31N et changement de fuseau). Restent dans l’application Flutter pour l’instant : import CSV/TXT, rapports PDF, carte mondiale et sauvegarde/restauration.
- Les outils Nivellement et Conversion UTM ne créent aucune collection : leurs calculs restent dans le navigateur et ne nécessitent pas de modifier les règles Firestore.
- Le nivellement gère un seul cheminement à la fois (pas d’enregistrement dans un projet) et la conversion UTM se limite aux fuseaux 30N et 31N.
- Les cheminements créés en mode Firestore sont enregistrés et calculés dans le navigateur : le résultat est identique à celui de `topo_core` (mêmes formules et mêmes tolérances), mais la base ne recalcule rien elle-même.
- En mode Firestore, la suppression d’une publication retire la publication du fil ; ses commentaires et likes éventuels ne sont plus affichés (ils ne sont pas supprimés en cascade côté serveur).
- Les photos et pièces jointes ne sont pas gérées dans cette version.
- Les clés Firebase web (`apiKey`, etc.) sont publiques par conception ; la protection vient des règles Firestore et de Firebase Authentication.
