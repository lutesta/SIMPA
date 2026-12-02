# SIMPA

**Simulations de Physique pour l’Apprentissage**

Application pédagogique de mécanique destinée à un cours de première année. Elle contient cinq simulations interactives :

- des outils mathématiques en quatre onglets, qui suivent l’introduction du polycopié : trigonométrie (cercle trigonométrique, angles remarquables, identités), vecteurs (somme, produit scalaire et projection, produit vectoriel avec vue 3D), dérivées et intégrales (de la sécante à la tangente, sommes de rectangles et primitive) et développements limités (polynôme de Taylor d’ordre N autour d’un point x₀) ; on peut y saisir ses propres fonctions f(x) ;
- une cinématique rectiligne avec accélération constante ou fonction personnalisée du temps ;
- un explorateur de systèmes de coordonnées cartésiennes, polaires, cylindriques, sphériques et de Frenet ;
- un laboratoire 2D du mouvement relatif comparant les référentiels `R` et `R′`, avec décomposition de l’accélération en accélération relative, translation de l’origine, rotation non uniforme, terme de Coriolis et entraînement centripète ;
- des oscillateurs en quatre onglets : oscillateur libre (évolution temporelle et diagramme énergétique), oscillateur amorti (trois régimes et leurs deux contributions), oscillateur forcé (régime transitoire, régime permanent, amplitude et déphasage) et exemples du cours (ferme-porte, balançoire, résonance d’amplitude et résonance d’absorption, résonance sans amortissement).

## Lancer le projet

```bash
pnpm install
pnpm dev
```

Puis ouvrir l'adresse locale affichée par Vite.

## Définir une accélération variable

Dans le panneau **Régler**, choisir **Fonction de t**, saisir une expression pour `a(t)`, puis cliquer sur **Appliquer** ou presser `Entrée`.

Exemples :

```text
2*sin(t)
1 - 0.3*t
0.15*t^2
```

Le même analyseur (`src/core/expression.ts`) sert aux fonctions `f(x)` des outils mathématiques, qui acceptent en plus `atan`, `asin` et `acos`. Les coefficients des développements limités y sont calculés exactement, par arithmétique des séries tronquées, et non par différences finies.

Les constantes `pi` et `e`, les opérateurs `+`, `-`, `*`, `/`, `^` et les fonctions `sin`, `cos`, `tan`, `sqrt`, `abs`, `exp` et `ln` sont disponibles. La trajectoire est obtenue par intégration numérique de l'accélération choisie. Lorsque les primitives sont disponibles sous une forme élémentaire, le panneau **Relier aux équations** affiche directement les expressions correspondantes de `a(t)`, `v(t)` et `x(t)`, conditions initiales comprises.

## Vérifier

```bash
pnpm test
pnpm build
```

Les mêmes scripts restent utilisables avec `npm` si nécessaire.

## Architecture

```text
src/
├── core/                         horloge d'animation, ancres d’URL, analyseur d’expressions
├── simulations/
│   ├── math-tools/               trigonométrie, vecteurs, dérivées et intégrales, développements limités
│   ├── coordinates/              conversions, repère de Frenet et explorateur interactif
│   ├── kinematics-1d/            modèle physique, expressions et tests associés
│   ├── oscillators/              solution exacte de l’oscillateur libre, amorti et forcé, énergie et résonance
│   └── relative-motion/          scénarios, moteur des référentiels mobiles et double vue 2D
├── ui/                           rendus Canvas réutilisables
├── main.ts                       assemblage de l'interface
└── styles.css                    identité visuelle et mise en page responsive
```

Une future simulation peut être ajoutée dans `src/simulations/` en conservant les briques communes de `src/core/` et `src/ui/`.

## Publier sur GitHub Pages

Le workflow `.github/workflows/deploy.yml` construit et publie automatiquement l’application à chaque envoi sur la branche `main`. La configuration Vite utilise des chemins relatifs : le site fonctionne ainsi sous un sous-chemin comme `/simpa/`.

Suivre une publication dans l’onglet **Actions** du dépôt ; l’adresse du site figure dans **Settings > Pages**.
