# TopoNet — application Capacitor (Android)

Application mobile générée avec **Capacitor** à partir du site statique TopoNet (`../TopoNet-Web/`).
Le site web est copié dans `www/` : l’application Android l’affiche dans une WebView, sans serveur.

- Nom affiché : **TopoNet**
- Identifiant Android : `app.toponet.mobile`
- Plateforme générée : **Android** (`android/`)
- Contenu web : `www/` (copie de `TopoNet-Web/` : `index.html`, `assets/`, `manifest.webmanifest`)
- Configuration Firebase : celle de `www/assets/js/firebase-config.js` (projet existant). En cas
  d’erreur d’authentification dans l’application, ajoutez le domaine `localhost` dans
  Firebase → Authentification → Paramètres → Domaines autorisés.

## Prérequis (sur la machine de build)

- **Node.js ≥ 24 (LTS)** et npm — requis par Capacitor 9.
- Pour compiler l’APK : **Android Studio** (fournit le SDK Android et un JDK), ou un JDK 17+
  et le SDK Android configurés (`ANDROID_HOME`).

> Cette machine ne dispose ni de Node, ni de Java, ni du SDK Android : le projet Capacitor
> ci-dessus a été généré avec un Node portable temporaire, mais la compilation de l’APK
> (« Build APK ») exige l’installation d’Android Studio.

## Mettre à jour le contenu web puis resynchroniser

Après une modification dans `../TopoNet-Web/` :

```powershell
npm run www:update   # recopie le site dans www/
npm run sync         # recopie www/ dans le projet Android (cap sync android)
```

## Ouvrir dans Android Studio et générer l’APK

```powershell
npm run open-android
```

Dans Android Studio : **Build → Build App Bundle(s) / APK(s) → Build APK(s)**.
L’APK de test se trouve alors dans `android/app/build/outputs/apk/debug/`.

En ligne de commande (avec SDK + JDK installés) :

```powershell
cd android
gradlew.bat assembleDebug
```

## Commandes utiles

| Commande | Effet |
| --- | --- |
| `npm run sync` | Synchronise `www/` vers le projet Android |
| `npm run open-android` | Ouvre le projet dans Android Studio |
| `npm run doctor` | Vérifie l’environnement Android (`cap doctor android`) |

## Mise à jour automatique via GitHub (recommandé)

Le projet Capacitor vit dans le dossier `app/` du dépôt GitHub
`ouedraogosorin-eng/toponet-web`, et l’automatisation
`.github/workflows/build-android.yml` (à la racine du dépôt) fait le reste :

1. Vous modifiez le site, régénérez le fichier autonome (`python build_standalone.py`
   dans `TopoNet-Web/`) et poussez `index.html` sur GitHub (`main`).
2. Vercel met à jour le site web (comportement inchangé).
3. GitHub Actions détecte le changement de `index.html`, copie ce site dans
   `app/www/`, synchronise Capacitor et compile un **APK Android neuf**.
4. Téléchargez l’APK depuis **GitHub → onglet Actions → exécution « Build Android APK
   (Capacitor) » → artefact `toponet-android-debug-apk`**, puis installez-le sur le téléphone.

Aucune autre action n’est requise : chaque modification du site débouche sur un nouvel APK.
Vous pouvez aussi lancer la compilation à la demande depuis l’onglet Actions
(bouton « Run workflow »).

> Le dossier `app/` présent sur GitHub est la copie du projet Capacitor local
> (`TopoNet-Capacitor/`). Si vous modifiez la configuration Capacitor en local
> (identifiant, nom, plugins…), recopiez le dossier dans `app/` du dépôt avant de pousser ;
> le contenu web, lui, vient toujours de `index.html` à la racine (rien à recopier à la main).

## Limites de cette première version

- Pas de plugin natif ajouté (caméra, fichiers, géolocalisation) : uniquement la WebView.
- Pas d’icône personnalisée ni d’écran de démarrage personnalisé (ceux par défaut de Capacitor).
- iOS non généré (nécessite un Mac).
