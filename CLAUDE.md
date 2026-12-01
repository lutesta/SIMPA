# SIMPA — consignes pour Claude

SIMPA (Simulations de Physique pour l’Apprentissage) accompagne le cours de mécanique de première année (EPFL, PH). Les simulations illustrent le **polycopié du cours**, qui fait référence pour la physique, les notations et le vocabulaire.

## Langue et ton

- Tout est en français : interface, commentaires, tests (`describe`/`it`), README, messages de commit.
- Typographie française : espace avant `:` `;` `?` `!`, apostrophe typographique `’` dans les textes affichés, guillemets « ».
- Public : étudiants de première année. Phrases courtes, une idée par élément d’interface, objectif pédagogique explicite pour chaque scénario.

## Le polycopié, source de vérité

- Emplacement : `../Polycopie/` (hors de ce dépôt). Document maître `main.tex`, chapitres dans `chapters/`, macros dans `config/preamble.tex`.
- **Lecture seule, sans exception** : ne jamais modifier, créer, déplacer ni supprimer un fichier du polycopié, ni le compiler (la compilation réécrit `main.pdf` et les fichiers auxiliaires). Un écart ou une erreur repérés se signalent à l’enseignant.
- Avant de modéliser ou de nommer un concept, lire la section correspondante du polycopié et reprendre **ses** notations, **ses** noms de termes et **ses** conventions de signe. Ne pas importer celles d’un autre manuel.
- Conventions clés du polycopié :
  - référentiels écrits `R` (fixe) et `R′` (mobile) dans l’interface, et non `𝓡`/`ℛ` comme dans le polycopié (choix de l’enseignant) ; origine mobile `O′`, point étudié `P`, vecteur rotation `ω⃗` ;
  - mouvement relatif : `v⃗_abs`, `v⃗_rel`, `a⃗_abs`, `a⃗_rel`, `a⃗_entr`, `v⃗_R(O′)`, `a⃗_R(O′)`, `O′P⃗` (flèche sur tout le vecteur) ;
  - coordonnées polaires et cylindriques `(ρ, φ)` avec `φ ∈ [0, 2π[`, sphériques `(r, θ, φ)` ;
  - vecteurs unitaires `ê_x`, `ê_ρ`, `ê_φ`… ; dérivées temporelles `ẋ`, `ẍ` ;
  - oscillateurs : `Ω₀` (pulsation propre), `ω_e` (excitation), `γ = b/(2m)` dans `ẍ + 2γẋ + Ω₀²x = 0` ;
  - énergies `E_pot`, `E_cin`, `E_mec`.
- La skill `/nouvelle-simulation` décrit la démarche complète (correspondance chapitres ↔ simulations comprise).

## Architecture

- `src/simulations/<nom>/` : une simulation par dossier, avec
  - `model.ts` : physique pure (aucun accès au DOM), fonctions et types exportés ;
  - `model.test.ts` : tests Vitest du modèle ;
  - `explorer.ts` : interface, qui exporte `<nom>Markup(): string` (un `<main id="<nom>-view" class="shell …" hidden>`) et `init<Nom>(root)` ; renvoyer un contrôleur `{ pause, resize }` si la simulation s’anime.
- `src/main.ts` : menu `simulation-switcher` (boutons numérotés 01, 02…), fonction `showSimulation` qui affiche une vue, met les autres en pause et redimensionne les canevas.
- `src/core/simulation-route.ts` : ancres d’URL (`#kinematics`, `#coordinates`, `#relative-motion`) qui ouvrent directement une simulation. **Toute nouvelle simulation doit avoir son ancre**, ajoutée à `SIMULATION_VIEWS` (nom court en anglais, en minuscules avec tirets). Chaque onglet ou scénario reçoit aussi une sous-ancre `#<vue>-<id>` (listes `COORDINATE_SYSTEM_IDS`, `RELATIVE_MOTION_SCENARIO_IDS`, table `SIMULATION_SUBVIEWS`), par exemple `#coordinates-polar` ou `#relative-motion-radial-coriolis`. Ces ancres sont imprimées dans les QR codes du polycopié (`\qrsimpa[ancre]{titre}`) : ne jamais renommer ni supprimer une ancre ou une sous-ancre existante.
- `src/home/home.ts` : page d’accueil (vue `home`, affichée quand l’URL n’a pas d’ancre, ou avec `#home`). **Toute nouvelle simulation doit y avoir sa carte** dans `HOME_CARDS`, avec un raccourci par sous-ancre ; `home.test.ts` le vérifie.
- `src/core/` : horloge d’animation, outils WebMCP (`webmcp.ts`, actuellement limité à la cinématique 1D).
- `src/ui/` : rendus Canvas réutilisables (`line-chart.ts`, `motion-track.ts`). Les réutiliser avant d’en écrire de nouveaux.
- `src/styles.css` : styles partagés ; préfixer les classes propres à une simulation (`relative-…`, `coordinates-…`). Vérifier l’affichage sur mobile.
- Pas de framework ni de nouvelle dépendance sans accord explicite.

## Exigences physiques

- Chaque modèle est testé contre au moins : un cas limite connu (rotation nulle, accélération nulle…), une valeur calculée à la main ou tirée d’un exemple du polycopié, et une grandeur conservée quand il y en a une.
- Les tests doivent référencer la formule du polycopié qu’ils vérifient (numéro de section ou nom de l’équation en commentaire).
- Unités SI partout, affichées explicitement dans l’interface.

## Vérifier avant de conclure

```bash
pnpm test
pnpm exec tsc --noEmit
pnpm build
```

Puis contrôler le rendu dans le navigateur intégré (configuration `simpa-dev` de `.claude/launch.json`, port 5173) : affichage, curseurs, animation, largeur mobile.

## Version Python (`python/`)

Version Streamlit autonome qui ne couvre que les simulations 01 et 02. Ne pas la modifier sauf demande explicite. Tests : `python/.venv/bin/pytest` depuis `python/`.

## Publication

GitHub Pages via `.github/workflows/deploy.yml` à chaque envoi sur `main`. `.gitlab-ci.yml` et la section GitLab du README sont des restes de l’ancienne publication. Ne jamais commiter ni pousser sans demande.

## Rendu des notations dans l’interface

- Indices en HTML (`a⃗<sub>rel</sub>`), jamais en texte brut quand l’élément le permet.
- Police des formules et symboles : `var(--font-math)`, soit « SIMPA Formules », c’est-à-dire DejaVu Sans servie depuis `src/fonts/` (sœur d’Arev, la police du polycopié). Jamais Georgia ni une autre police à empattements. Les textes d’interface restent en Arial. Sur un canevas, utiliser `"SIMPA Formules", "DejaVu Sans"` ; `main.ts` redessine les canevas une fois la police chargée. Pour ajouter des caractères, régénérer les `.woff2` avec `fontTools.subset` depuis `/usr/share/fonts/truetype/dejavu/`.
- Dérivées temporelles d’une lettre : diacritique combinant (`φ̇`, `φ̈`), que DejaVu Sans centre correctement. Sur un vecteur fléché (ω⃗̇), aucune police n’empile les deux : utiliser `<span class="overdot">ω⃗</span>` (classe globale dans `src/styles.css`).
- `O′P⃗` : `<span class="overarrow">O′P</span>` (styles limités pour l’instant à `.shell--relative`).
- Sur les canevas, texte brut uniquement : étiquettes courtes (champ `canvasLabel`), indices écrits comme lettres normales (`êx`, `êρ`, `êτ`), jamais les caractères Unicode en indice (`ᵧ` est un gamma grec, pas un y).
- Nombres : signe moins typographique `−`, jamais de « −0 », et ne jamais supprimer un signe pour masquer un zéro négatif (arrondir d’abord, puis tester).
- Frenet : `ê_τ` (tangent) et `ê_n` (normal), comme le polycopié.

## Points ouverts connus

- Mouvement relatif : les clés internes du code (`euler`, `rotational`) et les symboles des curseurs (`V₀`, `A₀`, `vrel`) n’ont pas été renommés.
