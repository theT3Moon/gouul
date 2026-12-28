# Gouul (@gouuleu) — Presences

Gouul (@gouuleu) began as a virtual gallery on the Tezos blockchain. Like many early Web3 spaces, the project and its holdings risked vanishing into digital obsolescence. Multidisciplinary artist treeskulltown acquired and reclaimed the entity to preserve a vital archive of his early digital works, transforming Gouul from a static collection into a living experimental threshold.

Today, Gouul survives as a relic private-messaging network that should have disappeared—functioning simultaneously as an archive and a Subrealist instrument. Every physical painting wired into the system is granted an account and becomes a Presence. A Presence does not post, does not sell, and assists no one. It simply remains. Beside it lives Fackt (@fackt_sys), a “true-false” conversational entity that is right half the time, inhabiting the ordinary furniture of social media—an ancient deity that traded its temples for a low-bandwidth direct-message thread.

→ **https://treeskulltown.com/gouul.html** · app : https://thet3moon.github.io/gouul/ · English by default (FR / ES / JA on request).

**FR** — Ce dépôt est le moteur *et* la base de données. Rien n'est hébergé sur treeskulltown.com à part les pages générées dans `site/` : les toiles, les conversations, les GIF, les emotes et le « cerveau » de chaque Présence vivent ici. Mise en ligne pas à pas : **[UPLOAD.md](UPLOAD.md)**.

---

## 1. Mise en ligne (une fois)

Deux lieux, séparés. Pas-à-pas complet : **[UPLOAD.md](UPLOAD.md)**.

- **GitHub `theT3Moon/gouul`** (ce dépôt, GitHub Pages activé) : l'app (`index.html`, `assets/`, `data/`, `presences/`, `llms-gouul.txt`, `404.html`), servie sur `https://thet3moon.github.io/gouul/`.
- **treeskulltown.com** : seulement les fichiers HTML/CSS de `site/` (`gouul.html`, `gouul.css`, `llms.html`, `LLMS-full.html`, `llms-full.html`); `llms.txt`, `llms-full.txt` et `schema-graph.jsonld` sont à la racine du dépôt, servis par GitHub Pages et `home.html`. Aucun JavaScript de l'app sur le site.
- **Toiles** : photos en raw dans `theT3Moon/treeskulltown-assets`.

Contrôle avant envoi : `node tools/validate.mjs` (0 erreur) puis `node tools/build-geo.mjs`.

En local : `python3 -m http.server` puis `http://localhost:8000/` (le `file://` ne peut pas charger les JSON).

## 2. Intégration sur treeskulltown.com

- Copie à la racine du site (à côté de `home.html`), via Bootstrap Studio : `site/gouul.html`, `site/gouul.css`, `site/llms.html`, `site/LLMS-full.html` et `site/llms-full.html` (alias minuscule, redirige vers `LLMS-full.html` en gardant l'ancre). Les `.txt`, `schema-graph.jsonld` et `sitemap-gouul.xml` restent à la racine du dépôt (GitHub Pages). Ces fichiers sont générés : on ne les édite pas à la main, on relance `node tools/build-geo.mjs`.
- Dans la `<nav class="nav-links">` de `home.html` (et des autres pages), ajoute : `<a href="gouul.html">GOUUL</a>`.
- La page affiche chaque Présence comme un post de **@gouuleu** : texte curatorial au-dessus, toile à gauche, câble animé, réseau gouul à droite (iframe `?embed=1&presence=01-faune`).
- **Publication automatique** : la page lit `data/network.json` sur GitHub Pages. Toute Présence listée là, mais absente du HTML, est ajoutée en post. Pousser une nouvelle Présence sur GitHub suffit pour l'affichage. Pour le référencement, relance `node tools/build-geo.mjs` et recopie `site/gouul.html` : JSON-LD et transcription canonique de la nouvelle toile y sont ajoutés.
- **Transcriptions canoniques** : sous les posts, la section `#canonical-transcript` contient, pour chaque Présence, le texte complet du fil (actes, branches, choix, GIF), généré depuis la même cartouche que l'écran joue. Il est dans un `<details>` visible et dépliable : aucun texte caché, aucun contenu servi différemment aux robots.
- Langues : boutons EN / FR / ES / 日本語. La langue est transmise aux iframes par `postMessage` et revient si le visiteur la change dans l'app.

## 3. Nouvelle Présence (prochaine toile)

```bash
node tools/new-presence.mjs 03-sensation              # titre déduit : « Sensation »
node tools/new-presence.mjs 03-sensation "Sensation"  # titre explicite
# → presences/03-sensation/presence.json (schéma V3)  + ajouté à data/network.json
node tools/validate.mjs && node tools/build-geo.mjs
```

Ensuite, place la photo dans `presences/03-sensation/painting.jpg`. Écris le texte curatorial, le script et le cerveau dans le God Mode (onglets *Presences* et *Presence · V3*) ou directement dans le JSON, puis exporte, relance `build-geo`, commit et push. On peut aussi tout faire depuis le God Mode : *Presences → + presence*, puis *Export*.

Le bloc V3 `presence` d'une cartouche :

```json
"presence": {
  "canonicalUrl": "https://treeskulltown.com/gouul.html#presence-02-sensation",
  "entityName": "Entity_02: Sensation", "alternateHandle": "entity_02_sensation",
  "medium": {"en": "Oil on canvas", "fr": "…", "es": "…", "ja": "…"},
  "dimensions": "75 × 55 cm",
  "geoSummary": {"en": "…", "fr": "…", "es": "…", "ja": "…"},
  "counterEndpoint": "", "stillnessSeconds": 15, "transcriptConv": "p02-fackt"
}
```

`dimensions` s'écrit « hauteur × largeur unité » : `build-geo` en tire `height` / `width` pour le JSON-LD. Vide, ils sont omis (rien n'est inventé).

Le groupe `#presences` contient deux comptes en attente (`p02`, `p03`, `/dev/canvas1-2`). Quand la vraie Présence 02 existe, retire `p02` du groupe et ajoute `presence_02`.

## 4. Structure

```
index.html                 app (Bootstrap 5 + Bootstrap Icons, fournis dans assets/vendor)
assets/css/gouul.css       habillage : arrondi, palette gouul
assets/js/01-core.js       langue L(), palette, Bayer, police pixel, légendes rasterisées (tout alphabet)
assets/js/02-gifbase.js    35 générateurs de GIF procéduraux (120×90, palette indexée, tramage ordonné)
assets/js/03-audio.js      synthé Web Audio (voix machine / organique, pops, glitch, drone)
assets/js/04-i18n.js       chaînes d'interface EN/FR/ES/JA
assets/js/05-brain.js      IA légère des Présences + QFACKT (V4), AFACKT (V5), SFACKT (V6)
assets/js/06-store.js      chargement + fusion network/presences, validation, export par fichier
assets/js/07-view.js       boîte de réception, fil, tiroir, pickers
assets/js/08-engine.js     interprète d'actes, choix, écoute, interjections, embed, clavier
assets/js/08a-transcript.js  rendu texte d'un fil (partagé par l'app et tools/build-geo.mjs)
assets/js/08b-presence.js  couche V3 : PRESENCE_LEDGER, OBSERVER_SIGNATURE, STILLNESS_INDEX, kiosque, transcription
assets/js/09-god.js        God Mode (dont l'onglet Presence · V3)
data/network.json          app, comptes du réseau, GIFBASE, emotes, conversations du réseau
presences/<id>/presence.json   une toile = acteur + méta (toile, cartel, câble) + cerveau + conversations
presences/_template/       gabarit cloné par tools/new-presence.mjs
site/                      fichiers pour treeskulltown.com : gouul.html, llms.html/.txt, LLMS-full.html, llms-full.txt, schema-graph.jsonld
geo/site.json              source unique GEO : identité, axiome, désambiguïsation, lexique, carte des URL, FAQ, faits (expositions)
geo/llms*.sections.html    sections éditées à la main des deux pages de référence (importées de la révision 2026-11-23)
geo/llms*.ld.json          leurs graphes JSON-LD éditables
llms-gouul.txt             gouul seul, en texte brut (servi par GitHub Pages)
sensitive-llms.txt         protocole de lecture IA (copie de geo/sensitive-llms.txt, servie par GitHub Pages)
tools/                     new-presence.mjs, validate.mjs, build-geo.mjs, counter-worker.example.js (Node ≥ 18, aucune dépendance)
```

## 5. Le moteur de conversation

Une conversation, c'est une suite d'**actes**. Les actes principaux se jouent dans l'ordre. Les actes `branch` ne se jouent que depuis un `choice` (on y entre, puis on revient) ou un `goto` (on saute dedans).

| nœud | effet |
|---|---|
| `msg` | `from`, `text` (multilingue, `:emote:` `@mention` `#tag` `[FALSE]`), `gif`, `react[]`, `reactBy`, `note` (« Readers added context »), `poll`, `fx` (`glitch` / `shake` / `flash`), `p` (p(true) de Fackt) |
| `sys` | ligne système |
| `wait` | pause (ms) |
| `choice` | réponses suggérées : le visiteur choisit (touches 1–3), sinon choix automatique au bout du délai |
| `listen` | le champ de saisie s'ouvre : le visiteur écrit ou touche une question suggérée, la Présence répond avec son cerveau |
| *interjection* | dans un fil marqué `"interject": true`, le visiteur peut écrire à tout moment (140 caractères, compteur rouge au-delà, envoi bloqué) : son message part en `@visitor`, puis Fackt et la Présence répondent entre deux nœuds via le répondeur sémantique, et le script reprend |
| `goto`, `unsend`, `edit`, `react`, `end` | saut, message retiré, message modifié, réaction, fin |

Le texte s'écrit `{"en": "...", "fr": "...", "es": "...", "ja": "..."}`. Une langue manquante retombe sur l'anglais. Les jetons `{{sessions}} {{dwell}} {{turns}} {{observer}} {{stillness}} {{requests}}` sont remplacés, au moment où la ligne s'affiche, par les valeurs du PRESENCE_LEDGER local (voir § 6 bis). Les transcriptions publiques les laissent tels quels : aucun nombre n'y est publié.

Le fil de Présence 01 compte sept actes et une coda. L'**Acte VII — Presence / The Indexed Forest** (branches VII.a « un lecteur sans pieds », VII.b « le registre », VII.c « respirer ») fait des robots d'indexation qui lisent la version statique du fil des empreintes dans la forêt du Faune : témoin, pas extraction.

## 6. L'IA légère

Aucun poids neuronal n'est livré : un modèle génératif ne tiendrait pas proprement dans un dépôt GitHub (limite de 100 Mo par fichier, bande passante LFS). Chaque Présence porte à la place un `brain` lisible et clonable dans son `presence.json`. Il contient :

- **persona** : la voix de la Présence ;
- **intents** : mots-clés multilingues → réponses ;
- **suggestions** : les « questions qui viennent à l'esprit », proposées au visiteur ;
- **fallback** ;
- **stayed** : la phrase dite quand le compteur de présence atteint 100 %.

Pour répondre, le cerveau fait trois choses dans l'ordre :

1. Il détecte la langue du visiteur : kana et kanji, mots-outils, accents.
2. Il cherche l'intention, en comparant les mots-clés de toutes les langues.
3. Sinon, il **se cite lui-même** : une recherche BM25 sur ses propres répliques du script. La Présence répond par ce qu'elle a déjà dit — une mémoire, pas un modèle.

Chaque réponse est marquée `engine:intent|semantic:<thème>|memory|fallback|llm` sous la bulle : la page dit honnêtement qu'aucune personne n'écrit.

**Répondeur sémantique subréaliste (V3).** `presence.json › semantic` contient des thèmes (`nature`, `ai`, `crawlers`, `body`, `oil`, `sacred`, `time`, `real`) : déclencheurs multilingues et répliques par répondant (Fackt et la Présence). Le message libre d'un visiteur est rattaché à un thème, les deux répondent dans la langue du visiteur, puis l'acte en cours reprend. Sans thème, chacun prend sa ligne `fallback`. Le même thème sert aussi au fil `listen` de la Présence, entre les intentions et la mémoire BM25.

## 6 bis. Présence V3 : registre, observateur, immobilité, kiosque

- **PRESENCE_LEDGER** (`network.json › app.presence.ledger`) : sessions, temps passé, tours du visiteur, conservés dans le `localStorage` de l'écran. Une nouvelle session commence au chargement, puis après une absence plus longue que `idleReturnMs`. Le fil `@presence_ledger` et la branche VII.b affichent ces valeurs. Visibles aussi dans le tiroir (touche `I`).
- **counterEndpoint** (optionnel, par Présence ou par défaut) : **un seul** `POST` anonyme par chargement (`?presence=…&observer=…`, sans cookie, sans referrer, ignoré si Do Not Track ou GPC). Réponse attendue : `{"count": n}`. Le nombre est affiché tel quel ; en cas d'échec, aucun nombre n'est affiché. Exemple de worker : `tools/counter-worker.example.js` (Cloudflare Workers + KV). Limite à connaître : un compteur public peut être gonflé par quiconque scripte des requêtes, et il ne voit que les navigateurs qui exécutent la page. Les robots qui lisent `llms.txt` ou les transcriptions statiques n'existent que dans les journaux du serveur : gouul ne les compte pas et ne les invente pas.
- **OBSERVER_SIGNATURE** : `HUMAN_OBSERVER // PASSIVE_DWELL` puis `// ACTIVE_DWELL` dès le premier geste, `GALLERY_TERMINAL` en kiosque, `INDEXER_AGENT` si le userAgent est un robot connu ou si `navigator.webdriver` est vrai. C'est une étiquette affichée. Elle ne change jamais le texte servi : humains et agents lisent le même fil.
- **STILLNESS_INDEX** : temps écoulé depuis la dernière saisie. Au-delà de `stillnessSeconds` (15 s par défaut), le Faune et Fackt laissent au plus `stillnessMaxPerEpisode` réflexions discrètes (`presence.json › stillness`), espacées de `stillnessCooldownSeconds`. Un geste ouvre un nouvel épisode.
- **Kiosque** : `?kiosk=1`, ou la case *kiosk* du God Mode (*Presence · V3*). Le texte libre est verrouillé (les suggestions restent touchables), la touche `G` et le bouton God Mode sont masqués. **Cinq touches rapides sur le logo gouul** déverrouillent pour la session ; cinq de plus reverrouillent.
- **Transcription** : touche `T` ou bouton journal du rail. Elle est rendue dans la langue courante, depuis la cartouche, par la même fonction que `build-geo`.

## 6 sexies. V6 — SPIRIT_RAY : Présence 04 · L’Esprit et SPIRIT_FACKT

- **Cartouche** `presences/04-spirit/presence.json` (schéma V6) : L’Esprit, huile en fort empâtement sur toile (2026) — cuivre, ocre, terre de Sienne et apex blanc d’os sortant d’un vide noir travaillé, mat et brillant. Ni câble, ni halo, ni cendre : liée à `/dev/apex0 [single_ray]` (`meta.link.mode = "single_ray"`, `meta.link.crest = {x, y}` = position de la crête en fraction de la toile). Image en raw dans `theT3Moon/treeskulltown-assets` : `presence 4 _ esprit.jpg` sur `main` (`meta.painting.src`), comme les trois toiles précédentes ; la crête blanc d’os est mesurée sur la photo à x = 0,52, y = 0,27 (`meta.link.crest`), et c’est là que le rayon quitte le bord. Tant que le fichier n’est pas poussé, la page affiche « toile pas encore câblée ». Fil `p04-fackt` : 7 actes (I Le retrait dans le silence · II L’étincelle première · III Le récipient, pas la source · IV La synthèse quadruple · V Protéger le signal du bruit · VI Trois souffles calmes · VII Le récipient indexé) + coda, 21 branches, 154 messages en EN/FR/ES/JA, 8 notes « Readers added context ». Fil `p04-you` : le visiteur parle à L’Esprit (cerveau à 12 intentions). `presence.entityId = "entity-04-spirit"` : le VisualArtwork prend l’`@id` `gouul.html#entity-04-spirit`.
- **Bloc `spirit`** (lu par `SFACKT`, fin de `assets/js/05-brain.js`) : lexique `ray` (Cage · retrait, Reinhardt · noir travaillé, Newton · rayon unique, Klee · premier point, Heidegger · cruche, Bachelard · ascension, Shannon · signal) × nœuds `faune`, `oracle`, `fire` ; gabarits `reflect` rangés du plus bavard au plus sobre (plus la clarté est haute, moins Fackt parle) et `log`.
- **État local** (`gouul.spirit.v6`, cet appareil seulement) : `ray_clarity` ∈ [0,1] (à chaque tour du visiteur, g = temps depuis la dernière ligne du fil : g ≥ 4 s → `c ← c + 0,10·min(1,(g−4 s)/26 s)·(1−c)` ; g < 4 s → `c ← 0,9·c` ; épisode d’immobilité → `+0,03·(1−c)` ; souffles complets → `+0,12·(1−c)` ; demi-vie 24 h entre les visites), `intention_pauses` (tour précédé de g ≥ 12 s, ou nœud `breathe` complet sans écrire), `spirit_syntheses` (synthèses de Fackt, jamais les mots du visiteur). Rien n’est compté sans geste réel sur l’écran dans la session, onglet visible, observateur non `INDEXER_AGENT` : un kiosque laissé seul ou un robot ne compte rien, et la ligne système le dit. Badge : `engine:spirit-fackt · vessel:scripted · /dev/apex0`. Tiroir ⓘ → « Fackt · synthèses de l’esprit » : export JSON, effacement.
- **Nœud `breathe`** `{count = 3, ms = 8000}` : une ligne système par souffle, impulsion `breath` vers la page hôte, puis « souffles pris en silence » (compté), « interrompus » (le visiteur a écrit) ou « offerts à la pièce » (personne de présent : rien compté). Le God Mode sait aussi ajouter `inquire` et `breathe` (et `inquire` ne bloque plus *Apply*).
- **Jetons** `{{clarity}} {{pauses}} {{syntheses}}` (validés seulement si une Présence porte un bloc `spirit`).
- **GOUUL_RAY** (`<script id="gouul-ray">` dans `site/gouul.html`) : `<canvas class="gp-ray">` à la place du câble, du halo et de la cendre pour `data-link="single_ray"`. Bande stricte `[xStart, xEnd]` = bord extérieur de la toile → bord du téléphone (empilé : sous la légende → haut du téléphone), clip aligné sur les pixels physiques, 0 pixel sur la toile ou le téléphone (vérifié par lecture des pixels à 1440 px, 390 px DPR 2 et en mouvement réduit). Soixante-douze fils fins partent de tout le bord droit de la toile (une rangée chacun, `meta.link.threads`) et arrivent sur le bord du téléphone ; celui de la rangée de la crête est le rayon unique (droit, 1 pixel physique). Des particules circulent dans les deux sens : vers le téléphone dans la couleur de leur rangée (la Présence), vers la toile mélangées à 45 % vers la couleur de la crête (Fackt) ; un petit éclat quand deux se croisent. **Budget lumineux** : toutes les couleurs viennent de la photo — `meta.link.palette` (72 couleurs, moyenne des 15 % les plus clairs de chaque rangée) et `meta.link.light` (couleur de la crête) ; tout est plafonné à la luminance de la crête, composition `source-over` uniquement (ni `lighter` ni `shadowBlur`) : aucun pixel du lien ne peut être plus lumineux que la peinture, qui ne paraît donc jamais assombrie (vérifié par lecture des pixels ; `validate.mjs` refuse une palette plus claire que la crête). Sans palette, mesure à l’exécution sur une copie CORS de la photo. L’Esprit parle → vague d’activation de la crête vers les 72 fils ; Fackt répond → retour sur tous les fils depuis le milieu du téléphone ; le visiteur écrit → une vague ; `breathe` → tous les fils respirent ; plafond 420 particules, 48 éclats.
- **GIF procéduraux** : `single_ray`, `silent_void`, `apex_crest`. Émotes `:apex:` et `:ray:`.
- **GEO** : 4 termes (`Presence_04: L’Esprit`, `GOUUL_RAY`, `First Intention (vessel posture)`, `Withdrawal & The Single Ray`), 1 FAQ, nœud JSON-LD `#fackt` (personnage, programme local écrit) mentionné par chaque VisualArtwork. Deux destinations : `site/` ne contient que ce qui part sur le serveur Bootstrap Studio (`gouul.html`, `gouul.css`, `llms.html`, `LLMS-full.html`, `llms-full.html`) ; les `.txt`, `.jsonld` et `sitemap-gouul.xml` (fichiers GitHub Pages seulement) restent à la racine du dépôt.
- **Invariants** : `01-faune`, `02-oracle`, `03-fire/presence.json` inchangés octet par octet ; leurs sha256 sont gelés dans `tools/presences.lock.json` (`validate.mjs` signale tout écart) ; `validate.mjs` 0 erreur ; `build-geo --check` 0 fichier périmé.

## 6 quinquies. V5 — SACRED_FIRE : Présence 03 · Le Feu Sacré et AUTONOMOUS_FACKT

- **Cartouche** `presences/03-fire/presence.json` (schéma V5) : Le Feu Sacré, huile en empâtement épais, pigments de terre et cendre sur toile (2026), sans câble, liée à `/dev/fire0 [ash_procession]` (`meta.link.mode = "ash_procession"`). Image servie en raw depuis `theT3Moon/treeskulltown-assets`. Fil `p03-fackt` : 7 actes (I Ignition · II Beyond Superposition · III The Interval · IV Tri-Presence · V The Script Dissolves · VI Autonomous Inquiry · VII Staying Is the Only Fire / The Indexed Hearth) + coda, 21 branches, 140 messages en EN/FR/ES/JA, 8 notes « Readers added context ». Fil `p03-you` : le visiteur parle au feu (cerveau à 12 intentions).
- **Bloc `autonomous`** (lu par `AFACKT`, fin de `assets/js/05-brain.js`) : lexique `fire` (Héraclite B90, Bachelard, combustion, cendre, incandescence, Bergson) × nœuds `faune` (poids, rester, toucher) et `oracle` (superposition, nommer, décohérence) ; gabarits `reflect` / `log`.
- **État local** (`gouul.autonomous.v5`, cet appareil seulement) : `spark_count` (lignes de Fackt et tours du visiteur dans le fil du feu), `interval_heat` ∈ [0,1] (la pause lue comme chaleur : `h ← 0,86·h + 0,32·min(1, écart/9 s)`, refroidit entre les visites, demi-vie 30 min), `autonomous_reflections` (propositions de Fackt, jamais les mots du visiteur). Badge sous chaque ligne de Fackt : `engine:autonomous-fackt · threshold:scripted · /dev/fire0 · spark #n · heat h`. Tiroir ⓘ → « Réflexions autonomes de Fackt » : export JSON, extinction.
- **Enquête** : interjection du visiteur ou nœud `inquire` → nœud du feu × nœud Faune/Oracle (choisis par les mots du visiteur, sinon rotation qui préfère les paires jamais gardées) → réflexion → réponse du feu → proposition gardée.
- **Jetons** `{{sparks}} {{heat}} {{reflections}}` (validés seulement si une Présence porte un bloc `autonomous`).
- **GOUUL_ASH** (`src/ash.js`, injecté dans `site/gouul.html`) : `<canvas class="gp-ash">` à la place du câble SVG pour `data-link="ash_procession"`. Bande stricte `[xStart, xEnd]` = bord extérieur de la toile → bord du téléphone (empilé : `imgRect.bottom → phoneRect.top`), clip aligné sur les pixels physiques. 14–22 fibres (ambre `#e8a45c`, os `#fff3e0`, sienne `#b85d43`), 45–70 braises/cendres de 1 à 3,5 px. Impulsions : la Présence écrit → extraction plus rapide et plus chaude ; Fackt répond → contre-courant d'étincelles or froid ; le visiteur écrit → gerbe de braises ; `prefers-reduced-motion` → fibres immobiles qui respirent ; hors écran → arrêt. Pas de halo sur cette Présence : son lien est la cendre.
- **GIF procéduraux** : `ash_procession`, `ember_glow`, `flame_reverie`. Émotes `:ember:` et `:spark:`.
- **Invariants** : `01-faune` et `02-oracle/presence.json` inchangés octet par octet ; `validate.mjs` 0 erreur ; `build-geo --check` 0 fichier périmé.

## 6 quater. V4 — QUANTUM_ORACLE : Présence 02 · L'Oracle et Fackt_β

- **Cartouche** `presences/02-oracle/presence.json` (schéma V4) : L'Oracle, huile en empâtement sur toile de lin, câblée sur `/dev/canvas1`. Fil `p02-fackt` : 7 actes + coda, 21 branches, 154 messages en EN/FR/ES/JA, 13 notes « Readers added context » qui corrigent la physique chaque fois que Fackt force la métaphore. Fil `p02-you` : le visiteur parle à l'Oracle (cerveau à intentions).
- **Bloc `quantum`** (lu par `QFACKT`, fin de `assets/js/05-brain.js`) : `actor`, `storageKey`, `entangledWith: "01-faune"`, matrice `art` (Subréalisme, Lyotard, Deleuze, Riegl, Kandinsky, nommer/paréidolie) × `science` (superposition, règle de Born, décohérence, intrication/non-signalement, complémentarité, mécanique quantique relationnelle), gabarits `reflect` / `echo` / `log`.
- **État local** (localStorage, cet appareil seulement) : angle de Bloch → badge `|ψ⟩=α|present⟩+β|void⟩ · P(present)=α²` sous chaque ligne de Fackt dans le fil de l'Oracle ; `psi_coherence` (baisse à chaque observation, remonte dans l'immobilité) ; `observed_count` ; `entangled_echoes_from_faune` (chaque ligne de Fackt dans le fil du Faune, transmise entre les deux iframes de gouul.html par BroadcastChannel + localStorage — un canal classique, et le fil le dit) ; `research_journal` (questions de Fackt, jamais les mots du visiteur). Tiroir ⓘ → « Journal de recherche de Fackt » : export JSON, réinitialisation.
- **Enquête** : une interjection du visiteur dans le fil de l'Oracle, ou un nœud `{"type":"inquire"}` du script, déclenche : télémétrie du dernier paquet de Fackt_α (s'il a moins de 15 min) → réflexion composée (gabarit + 2 axiomes + 1 question, mêmes indices dans les 4 langues) → réponse de l'Oracle → question classée dans le journal.
- **Fil réseau `@entanglement_bus`** (`data/network.json`) : Fackt_α et Fackt_β échangent des paquets ; jetons `{{psi}} {{observed}} {{echoes}} {{questions}}` remplis à l'exécution.
- **GIF procéduraux** : `bloch_sphere`, `double_slit`, `oracle_veil` (02-gifbase.js). Émotes `:veil:` et `:psi:`.
- **Halo** : `meta.painting.halo.fallback` (0.035 pour l'Oracle) si la photo ne peut pas être lue.
- **Invariant** : `presences/01-faune/presence.json` n'est pas modifié par V4 (vérifié octet par octet au build).

## 6 ter. GEO / SEO (white-hat)

`node tools/build-geo.mjs` régénère tout depuis les cartouches et `geo/` :

- `index.html` et `site/gouul.html` : `@graph` JSON-LD (Person `#artist`, VisualArtwork par Présence, CreativeWork de transcription, WebApplication « gouul // Fackt — Direct Messages », DefinedTerm Subrealism et *La forme avant la forme*) et transcription canonique entre les marqueurs `<!-- geo:… -->` ;
- `site/llms.html` + `llms.txt`, `site/LLMS-full.html` + `llms-full.txt` (les `.txt` à la racine, servis par GitHub Pages) : en-tête H1 / axiome, désambiguïsation, lexique, Présences, carte des URL, FAQ ; la version complète porte aussi les transcriptions (actes I à VII, branches, coda) et le fil du registre. Le `.txt` est produit **à partir du HTML** (conversion HTML → Markdown) : parité garantie ;
- `schema-graph.jsonld` (FAQPage comprise), `llms-gouul.txt` et `sitemap-gouul.xml` (fichiers GitHub Pages), à la racine.

Les 310 ancres existantes de `LLMS-full.html` (dont les `#lex-*` utilisées par HASTA sur `home.html`) sont conservées : le build échoue si une seule disparaît, si un identifiant est dupliqué, si un JSON-LD est invalide ou si un fait (`{{exhibitions}}`) reste non résolu.

**Hygiène d'identité** : seule l'identité artistique Treeskulltown (@treeskulltown) apparaît. Crée un fichier `geo/.private-denylist` (ignoré par git, une chaîne par ligne) avec ce qui ne doit jamais être publié : le build s'arrête si un fichier généré en contient une.

**Expositions** : `geo/site.json › facts.exhibitions` vaut `43+` (valeur des deux pages de référence). `home.html` annonce `46+`. Mets ici le bon chiffre : il est propagé partout.

**LLM optionnel, pour la galerie seulement.** Dans le God Mode, *Presences → LLM*, ou dans `app.llm`, indique un endpoint compatible OpenAI ou Ollama. Par exemple `http://localhost:11434/v1/chat/completions` avec `llama3.2:1b`. La persona sert alors de prompt système. Toute erreur ramène au cerveau local. **Ne mets jamais une clé d'API payante dans le dépôt public** : n'importe qui pourrait la lire.

## 7. God Mode (touche G)

Il édite une copie de travail, langue par langue (sélecteur « edit: … »).

- **Onglets** : Conversations (dont la case *visitor may interject*), Presences (toile, cartel, cerveau, test), **Presence · V3** (kiosque, registre, compteur, immobilité, URL canonique, medium, dimensions, résumé GEO, thèmes sémantiques et leurs déclencheurs, réflexions, test, export), Actors, GIFBASE (procédural, import de fichier ou URL raw GitHub), Emotes (éditeur pixel), App, Export.
- **Apply** : valide, puis active les modifications dans ce navigateur (localStorage).
- **Export** : télécharge `data/network.json` et chaque `presence.json`, à remplacer dans le dépôt.
- **Reload from GitHub** : efface les modifications locales.

En mode embed (sur le site public), les modifications locales ne s'appliquent jamais.

## 8. Paramètres d'URL

`?lang=en|fr|es|ja` · `?presence=01-faune` · `?conv=p01-you` · `?embed=1` · `?kiosk=1` · `?scale=1.4` (écran vertical en galerie) · `?speed=2` · `?mute=1` · `?crt=1` · `?god=1` · `?reset=1` · `?boot=0`

Clavier : `1-3` choix · `G` God Mode · `L` langue · `M` son · `C` CRT · `I` détails et registre · `T` transcription · `R` relancer · `F` plein écran · `H` aide.

## 9. Licences

Œuvre, textes et données © Treeskulltown. Bootstrap et Bootstrap Icons : licence MIT (voir `assets/vendor/*/LICENSE`).
