# Notice de mise en ligne — Gouul (@gouuleu)

## Mise à jour du 28/12/2026 · protocole de lecture IA

- `geo/sensitive-llms.txt` est la source unique du protocole. `node tools/build-geo.mjs` le recopie dans `llms.html`, `LLMS-full.html` et `sensitive-llms.txt` (racine du dépôt).
- **treeskulltown.com (Bootstrap Studio)** : remplace `gouul.html`, `gouul.css` (appelé avec `?v=7`), `llms.html` et `LLMS-full.html`.
- L'import Bootstrap Studio ne garde pas les `<link rel="alternate">` du `<head>`. Colle-les dans *Properties* de la page, section *Head Content*, onglet *After Content*.
- `https://treeskulltown.com/llms-full.html` (minuscules) répond 404 tant que l'alias n'est pas importé : le protocole pointe donc vers `LLMS-full.html`.

## Mise à jour V5 · SACRED_FIRE (18/12/2026)

**GitHub (`theT3Moon/gouul`)** : dézippe `gouul-github.zip` et remplace tout le contenu du dépôt (GitHub Desktop : copie par-dessus, *Commit*, *Push*). Nouveaux : `presences/03-fire/`. Modifiés : `assets/js/` (02, 04, 05, 06, 07, 08, 08a, 08b, 10), `assets/css/gouul.css`, `data/network.json`, `geo/site.json`, `tools/`, `index.html`, `llms*.txt`, `schema-graph.jsonld`, `site/`. Tu peux supprimer les vieux `site/llms.txt`, `site/llms-full.txt`, `site/schema-graph.jsonld` et `site/sitemap-gouul.xml` s'ils sont encore dans le dépôt.

**treeskulltown.com (Bootstrap Studio)** : remplace `gouul.html`, `gouul.css` (désormais appelé avec `?v=5`), `llms.html`, `LLMS-full.html`, `llms-full.html`. `home.html` ne change pas. Puis Cloudflare → *Purge Everything*.


Deux lieux séparés, deux archives :

| Archive | Où | Contenu | Adresse publique |
|---|---|---|---|
| **gouul-github.zip** | dépôt GitHub `theT3Moon/gouul` | l'app complète + `llms.txt`, `llms-full.txt`, `schema-graph.jsonld` à la racine | `https://thet3moon.github.io/gouul/` |
| **treeskulltown-site.zip** | racine de treeskulltown.com | 6 fichiers HTML/CSS seulement, aucun .txt/.jsonld/.xml | `https://treeskulltown.com/gouul.html` |

Les photos des toiles restent dans `theT3Moon/treeskulltown-assets`, servies en raw.

---

## 1. Site treeskulltown.com : ce qui y va, et rien d'autre

```
treeskulltown.com/
├── home.html            (menu GOUUL, section VII. Presences, liens llms)
├── gouul.html           la page Gouul
├── gouul.css            ses styles, à côté de gouul.html (obligatoire)
├── llms.html
└── LLMS-full.html   llms-full.html (alias)
```

Bootstrap Studio (hébergement bss) ne publie ni `.txt`, ni `.json`/`.jsonld`, ni `.xml` autonomes : ces fichiers vivent sur GitHub Pages et toutes les pages du site pointent déjà vers eux.

| Fichier | URL publique |
|---|---|
| `llms.txt` | `https://thet3moon.github.io/gouul/llms.txt` |
| `llms-full.txt` | `https://thet3moon.github.io/gouul/llms-full.txt` |
| `schema-graph.jsonld` | `https://thet3moon.github.io/gouul/schema-graph.jsonld` |
| `llms-gouul.txt` | `https://thet3moon.github.io/gouul/llms-gouul.txt` |

Si un jour tu changes d'hébergement ou que Bootstrap Studio accepte les `.txt`, copie aussi `llms.txt` à la racine de treeskulltown.com : c'est là que la convention llms.txt l'attend. Rien d'autre à changer, les liens `rel="alternate"` peuvent rester sur GitHub.

**À supprimer du site** si tu les as envoyés : tous les fichiers de l'app.

- `01-core.js` … `10-boot.js`, `08a-transcript.js`, `08b-presence.js` ;
- le `gouul.css` de l'app (celui qui était dans `assets/css/`) ;
- `assets/vendor/bootstrap…` ;
- `data/network.json`, `presences/…`, l'`index.html` de l'app, un éventuel dossier `/gouul/`.

**Garde** `/gouul.css` à la racine, à côté de `gouul.html` : c'est celui de la page, pas celui de l'app. Ne touche pas non plus aux images du site (`assets/img/`, `webp/`, `assets/og-image.jpg`).

Ensuite :

1. Sitemap : rien à faire. Bootstrap Studio génère `treeskulltown.com/sitemap.xml` à la publication (*Settings → SEO → Sitemap*) avec toutes les pages du design ; `gouul.html`, `llms.html` et `LLMS-full.html` y sont déjà. Les pages n'y entrent que si elles sont **importées comme pages** dans le projet Bootstrap Studio.
2. Cloudflare : *Caching → Configuration → Purge Everything*.

## 2. GitHub : envoyer l'app et activer Pages

Le dépôt `theT3Moon/gouul` est vide pour l'instant.

### A. Par le navigateur

1. Ouvre `https://github.com/theT3Moon/gouul` → lien **uploading an existing file**, ou *Add file → Upload files*.
2. Dézippe **gouul-github.zip** et glisse **le contenu** du dossier, pas le dossier lui-même : `index.html`, `404.html`, `llms.txt`, `llms-full.txt`, `schema-graph.jsonld`, `llms-gouul.txt`, `README.md`, `UPLOAD.md`, et les dossiers `assets/`, `data/`, `presences/`, `geo/`, `site/`, `tools/`.
   - GitHub accepte les dossiers glissés dans Chrome, Edge ou Firefox.
   - Au-delà de 100 fichiers par envoi, fais-le en deux fois : d'abord `assets/`, puis le reste.
3. *Commit changes*.
4. Les fichiers cachés passent mal par glisser-déposer. Crée-les avec *Add file → Create new file* :
   - `.nojekyll` : fichier vide. **Indispensable**, sinon Pages ignore `presences/_template`.
   - `.gitignore` : une ligne, `geo/.private-denylist`.

### B. En ligne de commande (plus fiable)

```bash
cd gouul            # le dossier dézippé
git init -b main
git add -A
git commit -m "gouul V3 — Presence"
git remote add origin https://github.com/theT3Moon/gouul.git
git push -u origin main
```

### Activer GitHub Pages

1. *Settings → Pages* → *Source : Deploy from a branch* → branche `main`, dossier `/ (root)` → **Save**.
2. Attends une à deux minutes. Le bandeau « Your site is live at https://thet3moon.github.io/gouul/ » apparaît.
3. *About* (roue dentée sur la page du dépôt) → **Website** : `https://treeskulltown.com/gouul.html`.

## 3. Vérifications

| Adresse | Attendu |
|---|---|
| `https://thet3moon.github.io/gouul/` | l'app plein écran, en anglais |
| `https://thet3moon.github.io/gouul/data/network.json` | du JSON |
| `https://thet3moon.github.io/gouul/?embed=1&presence=01-faune` | la version intégrée |
| `https://thet3moon.github.io/gouul/nimporte-quoi` | page 404, qui renvoie vers `gouul.html` |
| `https://treeskulltown.com/gouul.css` | du CSS, pas une 404 |
| `https://treeskulltown.com/gouul.html` | page stylée, toile du Faune à gauche, câble, fil de messages qui défile à droite |
| `https://treeskulltown.com/llms-full.html#Gouul` | arrive sur `LLMS-full.html#Gouul` |

Diagnostic rapide sur `gouul.html` :

- **Cadre blanc avec « 404 » à droite** : l'app n'est pas encore en ligne sur GitHub Pages (dépôt vide, Pages pas activé ou déploiement en cours).
- **Page sans mise en page** : `gouul.css` n'est pas à côté de `gouul.html`.

## 4. Toiles en raw

La toile du Faune : `https://raw.githubusercontent.com/theT3Moon/treeskulltown-assets/79374f644fc8a5b36705c819a28dc9a356e1f96d/le%20faune.jpg`.

Pour une nouvelle toile :

1. Envoie la photo dans `treeskulltown-assets`.
2. Ouvre le fichier sur GitHub et clique sur *Raw*. Copie l'adresse `raw.githubusercontent.com/…`, pas celle en `github.com/…/blob/…`.
3. Colle-la dans *God Mode › Presences › painting URL*.

## 5. Les renvois

| Depuis | Vers |
|---|---|
| `home.html` (menu, section VII, pied de page) | `gouul.html` |
| `gouul.html` (iframe, « Open full screen ») | `thet3moon.github.io/gouul/` |
| bouton ↗ de l'app, `404.html`, *About → Website* du dépôt | `treeskulltown.com/gouul.html` |
| `treeskulltown.com/llms-full.html` | `LLMS-full.html`, ancre conservée |

## 6. Mise à jour courante

```bash
node tools/new-presence.mjs 02-sensation      # nouvelle toile
node tools/validate.mjs && node tools/build-geo.mjs
git add -A && git commit -m "Presence 02" && git push       # → GitHub (l'app)
# → puis recopie sur le site : gouul.html, gouul.css, llms.html, LLMS-full.html (les .txt/.jsonld partent avec le push)
```

Une Présence poussée sur GitHub apparaît tout de suite sur `gouul.html`, qui lit `network.json` sur GitHub Pages. Recopier les fichiers du site ajoute ensuite son texte statique et sa transcription pour le référencement.
