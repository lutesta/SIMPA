---
name: nouvelle-simulation
description: Concevoir, ajouter ou réviser une simulation SIMPA en partant du polycopié de mécanique (../Polycopie). À utiliser pour toute nouvelle simulation, tout nouveau scénario, ou pour aligner une simulation existante sur les notations et le contenu du cours.
argument-hint: "[sujet ou chapitre du polycopié]"
---

# Nouvelle simulation SIMPA à partir du polycopié

Le polycopié (`../Polycopie/`, relatif à la racine de SIMPA) fait référence. Une simulation SIMPA illustre une section précise du cours, avec les mêmes notations, les mêmes noms et les mêmes conventions de signe. Sujet demandé : `$ARGUMENTS`.

## Étape 1 — Lire la source dans le polycopié

1. Repérer le chapitre grâce à la table ci-dessous, puis lister ses sections :
   `grep -n "\\section\|\\subsection" ../Polycopie/chapters/<fichier>.tex`
2. Lire **en entier** la ou les sections visées (pas seulement les formules) et relever :
   - les équations encadrées (`\boxed`, `resultbox`) → ce que le modèle doit calculer ;
   - les hypothèses (`hypothesesbox`) → domaine de validité, à afficher ou à faire respecter par les curseurs ;
   - les exemples (`exemplebox`) → scénarios prédéfinis et valeurs de test ;
   - les mises en garde (`attentionbox`) et l’intuition (`intuitionbox`) → messages pédagogiques de l’interface ;
   - le quiz de fin de chapitre (« Quiz pour le cours oral ») → questions que la simulation doit permettre de trancher.
3. Lire les macros utiles dans `../Polycopie/config/preamble.tex` (`\vect`, `\unitvect`, `\deriv`…) pour transcrire fidèlement les notations en Unicode (`ê_φ`, `ω⃗`, `ẋ`). Exception voulue par l’enseignant : les référentiels s’écrivent `R` et `R′` dans l’interface, pas `𝓡` ni `ℛ`. Voir aussi la section « Rendu des notations dans l’interface » de `CLAUDE.md` (police `--font-math`, indices en `<sub>`, `overarrow`, `overdot`).
4. Ne rien inventer qui contredise le polycopié. Si une notion manque ou si le polycopié semble erroné, le signaler à l’utilisateur au lieu de trancher.

### Correspondance chapitres ↔ simulations

| Fichier (`chapters/`) | Contenu | Simulation SIMPA |
|---|---|---|
| `01_cinematique.tex` | MRU, MRUA, graphes x/v/a | 01 Cinématique 1D (`kinematics-1d`) |
| `01_cinematique.tex` | Cartésiennes, polaires, cylindriques, Frenet, sphériques, mouvement circulaire | 02 Coordonnées (`coordinates`) |
| `01b_mvt_relatif.tex` | Théorème du transport, composition des vitesses et des accélérations, référentiels non galiléens, Foucault | 03 Mouvement relatif (`relative-motion`) |
| `02_dynamique.tex` | Lois de Newton, balistique (± frottement linéaire), forces usuelles, contraintes | — à créer |
| `03_energie.tex` | Travail, énergies, diagramme d’énergie, équilibre et stabilité | — à créer |
| `04_chocs.tex` | Chocs élastiques/inélastiques, centre de masse, masse réduite, masse variable | — à créer |
| `06_oscillateurs.tex` | Oscillateur libre, pendule, amorti (3 régimes), forcé, résonance, facteur Q, couplés | — à créer |
| `07_moment_cinetique_gravitation.tex` | Moment cinétique, forces centrales, Kepler, potentiel effectif, orbites | — à créer |
| `08_solide_indéformable.tex` | Solide (chapitre non inclus dans `main.tex`) | demander avant d’utiliser |

Les chapitres commentés dans `main.tex` ne sont pas distribués aux étudiants : ne s’en servir qu’avec l’accord de l’utilisateur.

## Étape 2 — Proposer une conception (avant tout code)

Présenter à l’utilisateur, et attendre sa validation :

- la section du polycopié illustrée et l’objectif pédagogique en une phrase ;
- 3 à 6 scénarios prédéfinis, chacun relié à un exemple, une remarque ou une question de quiz du polycopié ;
- les paramètres (symbole du polycopié, unité SI, bornes, pas) ;
- les grandeurs et vues affichées (trajectoire, graphes temporels, vecteurs, énergies…) ;
- le modèle numérique : solution analytique si le polycopié en donne une, sinon intégrateur choisi (pas de temps, conservation attendue) ;
- les libellés exacts de l’interface, repris mot pour mot du polycopié.

Pour contrôler la physique, s’appuyer sur les skills `meta-discipline-physics:classical-mechanics`, `meta-discipline-physics:limiting-cases-and-asymptotics` (et `waves-and-oscillations` pour le chapitre 6).

## Étape 3 — Modèle et tests (`src/simulations/<nom>/`)

1. `model.ts` : physique pure, sans DOM, en unités SI. Si plusieurs scénarios, suivre le schéma `RELATIVE_MOTION_SCENARIOS` (id, titre, description, `learningGoal`, paramètres, valeurs par défaut, `evaluate(t, p)`).
2. `model.test.ts` (Vitest, en français) avec au minimum :
   - une formule encadrée du polycopié, citée en commentaire (`// Polycopié, chap. 6, « Régime sous-critique »`) ;
   - un cas limite (amortissement nul, rotation nulle, petite amplitude…) ;
   - une grandeur conservée (énergie, quantité de mouvement, moment cinétique) quand elle existe ;
   - les valeurs numériques d’un `exemplebox` du polycopié lorsqu’il y en a.
3. `pnpm test` doit passer avant d’écrire l’interface.

## Étape 4 — Interface et intégration

1. `explorer.ts` : exporter `<nom>Markup()` (un `<main id="<nom>-view" class="shell shell--<nom>" hidden>`) et `init<Nom>(root)` qui renvoie `{ pause, resize }` si la vue s’anime. Reprendre la structure des vues existantes : en-tête (`course-mark`, `eyebrow`, `h1`, intro), panneau « Régler », canevas, panneau qui relie aux équations.
2. Réutiliser `src/ui/line-chart.ts`, `src/ui/motion-track.ts` et `src/core/animation-clock.ts`.
3. Dans `src/main.ts` : bouton numéroté suivant dans `simulation-switcher`, ajout au markup, au type et à la logique de `showSimulation` (masquer, mettre en pause, `resize`).
   Ajouter l’ancre de la simulation à `SIMULATION_VIEWS` dans `src/core/simulation-route.ts` (obligatoire) et vérifier que `https://…/SIMPA/#<ancre>` ouvre bien la vue. Si la simulation a des onglets ou des scénarios, donner à chacun une sous-ancre `#<ancre>-<id>` dans `SIMULATION_SUBVIEWS` et la tester aussi. Indiquer l’ancre à l’utilisateur pour qu’il place le QR code dans le polycopié avec `\qrsimpa[<ancre>]{<titre>}`. Ne jamais renommer une ancre ou une sous-ancre existante.
4. `src/styles.css` : classes préfixées par le nom de la simulation, mise en page valable à 375 px de large.
5. Afficher dans la vue la référence au cours (ex. « Polycopié · chapitre 6, Oscillateur amorti »).
6. Mettre à jour la liste des simulations et l’arborescence du `README.md`.

## Étape 5 — Vérification

1. `pnpm test`, `pnpm exec tsc --noEmit`, `pnpm build`, puis tester l’ancre `#<ancre>` dans le navigateur.
2. Lancer `simpa-dev` (`.claude/launch.json`) dans le navigateur intégré : parcourir chaque scénario, vérifier vecteurs, sens de rotation, unités, curseurs aux bornes, puis la largeur mobile.
3. Relire chaque libellé et chaque formule affichée face au polycopié.
4. Résumer à l’utilisateur ce qui est vérifié, ce qui ne l’est pas, et les écarts éventuels avec le polycopié. Ne pas commiter sans demande.
