#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Génère la version autonome de TopoNet Web : un seul fichier index.html.

Le fichier produit contient tout le site (HTML, CSS, JavaScript, logo, favicon
et configuration Firebase) : il suffit de le déposer sur GitHub / Vercel pour
que le site fonctionne, sans dossier assets/.

Usage (depuis n'importe quel dossier) :
    python build_standalone.py

Sortie : ../TopoNet-Standalone/index.html
"""

from __future__ import annotations

import base64
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT_DIR = ROOT.parent / "TopoNet-Standalone"
OUT_FILE = OUT_DIR / "index.html"

MODULES = ["utils", "topo", "local-store", "firestore-store", "store", "app"]

IMPORT_RE = re.compile(
    r"^\s*import\s*\{([^}]*)\}\s*from\s*['\"]\./([\w.-]+)\.js['\"];?\s*$",
    re.MULTILINE,
)
EXPORT_DECL_RE = re.compile(
    r"^export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)",
    re.MULTILINE,
)
EXPORT_NAME_RE = re.compile(
    r"^export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)",
    re.MULTILINE,
)


def fail(message: str) -> None:
    raise SystemExit(f"ERREUR build_standalone : {message}")


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8-sig")


def data_uri(path: Path) -> str:
    b64 = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def must_replace(text: str, old: str, new: str, label: str) -> str:
    if old not in text:
        fail(f"motif introuvable ({label}) : {old[:70]!r}")
    return text.replace(old, new, 1)


def transform_module(name: str, source: str) -> str:
    exports = EXPORT_NAME_RE.findall(source)

    def replace_import(match: re.Match[str]) -> str:
        names = []
        for part in match.group(1).split(","):
            part = part.strip()
            if not part:
                continue
            if " as " in part:
                original, alias = [x.strip() for x in part.split(" as ", 1)]
                names.append(f"{original}: {alias}")
            else:
                names.append(part)
        target = match.group(2)
        if target not in MODULES:
            fail(f"{name} importe un module inconnu : {target}")
        return 'const { ' + ", ".join(names) + ' } = __toponetModules["' + target + '"];'

    code = IMPORT_RE.sub(replace_import, source)
    if "import " in code.split("\n", 1)[0] or re.search(r"^import\s", code, re.MULTILINE):
        fail(f"import non transformé dans {name}")
    code = EXPORT_DECL_RE.sub("", code)
    if re.search(r"^export\s", code, re.MULTILINE):
        fail(f"export non transformé dans {name}")

    if name == "app":
        # Les gabarits HTML de app.js référencent le logo : on remplace par la constante intégrée.
        occurrences = code.count('src="assets/logo.png"')
        if occurrences != 3:
            fail(f"app.js : 3 références au logo attendues, {occurrences} trouvée(s)")
        code = code.replace('src="assets/logo.png"', 'src="${__TOPONET_LOGO}"')
    if "assets/" in code:
        leftover = [line for line in code.splitlines() if "assets/" in line]
        # Seuls des textes d'aide peuvent encore mentionner assets/js/firebase-config.js.
        for line in leftover:
            if "firebase-config.js" not in line:
                fail(f"référence assets/ restante dans {name} : {line.strip()[:90]}")

    exported = ", ".join(f"{n}: {n}" for n in exports)
    return (
        f'__toponetModules["{name}"] = (function () {{\n'
        f'"use strict";\n'
        f"{code}\n"
        f"return {{ {exported} }};\n"
        f"}})();\n"
    )


def main() -> None:
    html = read_text(ROOT / "index.html")
    css = read_text(ROOT / "assets" / "css" / "styles.css")
    config = read_text(ROOT / "assets" / "js" / "firebase-config.js").strip()
    logo_uri = data_uri(ROOT / "assets" / "logo.png")

    parts = []
    for name in MODULES:
        source = read_text(ROOT / "assets" / "js" / f"{name}.js")
        parts.append(transform_module(name, source))
    modules_js = "\n".join(parts)

    main_js = (
        "/* TopoNet Web — version autonome : tout le JavaScript est intégré dans ce fichier. */\n"
        "(function () {\n"
        '"use strict";\n'
        f'const __TOPONET_LOGO = "{logo_uri}";\n'
        "const __toponetModules = {};\n"
        "const splashLogo = document.getElementById(\"splash-logo\");\n"
        "if (splashLogo) splashLogo.src = __TOPONET_LOGO;\n\n"
        f"{modules_js}\n"
        "})();"
    )

    for label, block in (("CSS", css), ("JS", main_js), ("config", config)):
        lowered = block.lower()
        if "</script" in lowered or "</style" in lowered:
            fail(f"séquence de fermeture interdite dans le bloc {label}")
        if "<!--" in block:
            fail(f"séquence <!-- interdite dans le bloc {label}")

    # La configuration Firebase est placée en tête de <head> pour être facile à
    # retrouver (Ctrl+F « TOPONET_FIREBASE_CONFIG ») et à modifier sur GitHub.
    html = must_replace(
        html,
        '  <link rel="icon" type="image/png" href="assets/favicon.png" />',
        "  <script>\n" + config + "\n  </script>\n"
        f'  <link rel="icon" type="image/png" href="{logo_uri}" />',
        "configuration Firebase + favicon",
    )
    html = must_replace(
        html,
        '  <link rel="apple-touch-icon" href="assets/logo.png" />\n',
        "",
        "apple-touch-icon",
    )
    html = must_replace(
        html,
        '  <link rel="manifest" href="manifest.webmanifest" />\n',
        "",
        "manifest",
    )
    html = must_replace(
        html,
        '<link rel="stylesheet" href="assets/css/styles.css" />',
        "<style>\n" + css + "\n  </style>",
        "feuille de style",
    )
    html = must_replace(
        html,
        '<img src="assets/logo.png" alt="TopoNet" width="72" height="72" />',
        '<img id="splash-logo" alt="TopoNet" width="72" height="72" />',
        "logo de démarrage",
    )
    html = must_replace(
        html,
        "  <!-- Configuration Firebase publique (facultative : le site fonctionne aussi en mode démo local). -->\n"
        '  <script src="assets/js/firebase-config.js"></script>\n',
        "",
        "script de configuration en bas de page",
    )
    html = must_replace(
        html,
        '<script type="module" src="assets/js/app.js"></script>',
        "<script>\n" + main_js + "\n  </script>",
        "script principal",
    )

    if "assets/" in html.replace("assets/js/firebase-config.js", ""):
        # Il ne doit rester aucune ressource externe locale à charger.
        for line in html.splitlines():
            if "assets/" in line and "firebase-config.js" not in line and len(line) < 400:
                fail(f"référence assets/ restante : {line.strip()[:100]}")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(html, encoding="utf-8", newline="\n")
    size_kb = OUT_FILE.stat().st_size / 1024
    print(f"OK  {OUT_FILE}  ({size_kb:.0f} Ko)")


if __name__ == "__main__":
    main()
