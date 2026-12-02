import { hashForView, type SimulationView } from "../core/simulation-route";
import { OSCILLATOR_PRESETS } from "../simulations/oscillators/model";
import { RELATIVE_MOTION_SCENARIOS } from "../simulations/relative-motion/model";

/** Lien direct vers un onglet ou un scénario (même ancre que les QR codes du polycopié). */
export interface HomeShortcut {
  subview: string;
  label: string;
}

/** Carte d’une simulation sur la page d’accueil. */
export interface HomeCard {
  view: Exclude<SimulationView, "home">;
  number: string;
  title: string;
  /** Titre du chapitre du polycopié illustré. */
  chapter: string;
  /** Objectif pédagogique, en HTML court. */
  goal: string;
  /** Notions abordées, en HTML court (indices en <sub>). */
  topics: string[];
  shortcuts: HomeShortcut[];
  illustration: string;
}

/** Symbole mathématique en italique, police des formules. */
const m = (symbol: string): string => `<em class="home-math">${symbol}</em>`;
const ofT = (symbol: string): string => `${m(symbol)}(${m("t")})`;

const mathToolsIllustration = `
  <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
    <circle class="home-figure__disk" cx="58" cy="62" r="40" />
    <path class="home-figure__axis" d="M12 62 H106 M58 114 V10 M122 100 H208 M128 114 V10" />
    <path class="home-figure__axis-tip" d="M106 62 l-7 -3.5 v7 z M58 10 l-3.5 7 h7 z M208 100 l-7 -3.5 v7 z M128 10 l-3.5 7 h7 z" />
    <path class="home-figure__arc" d="M72 62 A14 14 0 0 0 68.7 53" fill="none" />
    <path class="home-figure__tangent" d="M88.6 36.3 V62" />
    <path class="home-figure__vector home-figure__vector--teal" d="M58 62 H88.6" />
    <path class="home-figure__vector home-figure__vector--canard" d="M58 62 L88.6 36.3" />
    <circle class="home-figure__dot" cx="88.6" cy="36.3" r="4.5" />
    <path class="home-figure__curve home-figure__curve--red home-figure__curve--thin" d="M130 96 C150 18 174 18 204 86" />
    <path class="home-figure__tangent" d="M140 78 Q160 2 182 70" fill="none" />
    <circle class="home-figure__dot" cx="161" cy="40" r="4" />
    <text x="76" y="57">θ</text>
    <text x="196" y="72">f</text>
    <text x="180" y="62">P</text>
  </svg>`;

const kinematicsIllustration = `
  <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
    <path class="home-figure__axis" d="M24 104 H206 M24 104 V12" />
    <path class="home-figure__axis-tip" d="M206 104 l-7 -3.5 v7 z M24 12 l-3.5 7 h7 z" />
    <path class="home-figure__curve home-figure__curve--red" d="M24 92 Q110 92 196 18" />
    <path class="home-figure__tangent" d="M80 90 L180 38" />
    <circle class="home-figure__dot" cx="128" cy="65" r="5" />
    <text x="12" y="20">x</text>
    <text x="196" y="118">t</text>
  </svg>`;

const coordinatesIllustration = `
  <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
    <path class="home-figure__axis" d="M40 100 H200 M40 100 V10" />
    <path class="home-figure__axis-tip" d="M200 100 l-7 -3.5 v7 z M40 10 l-3.5 7 h7 z" />
    <path class="home-figure__curve home-figure__curve--red" d="M40 100 L130 42" />
    <path class="home-figure__arc" d="M78 100 A38 38 0 0 0 72 80" />
    <path class="home-figure__vector home-figure__vector--teal" d="M130 42 L153.2 27.3" />
    <path class="home-figure__head home-figure__head--teal" d="M160 23 L155.1 30.3 L151.4 24.3 z" />
    <path class="home-figure__vector home-figure__vector--canard" d="M130 42 L144.7 65.2" />
    <path class="home-figure__head home-figure__head--canard" d="M149 72 L141.8 67.1 L147.7 63.4 z" />
    <circle class="home-figure__dot" cx="130" cy="42" r="5" />
    <text x="80" y="64">ρ</text>
    <text x="84" y="94">φ</text>
    <text x="134" y="34">P</text>
    <text x="164" y="24">ê<tspan class="home-figure__sub" dy="4">ρ</tspan></text>
    <text x="154" y="82">ê<tspan class="home-figure__sub" dy="4">φ</tspan></text>
  </svg>`;

const relativeMotionIllustration = `
  <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
    <circle class="home-figure__disk" cx="110" cy="62" r="50" />
    <path class="home-figure__axis" d="M110 62 L150 34 M110 62 L138 102" />
    <path class="home-figure__arc home-figure__arc--teal" d="M60 52 A51 51 0 0 1 92 14" />
    <path class="home-figure__axis-tip home-figure__axis-tip--teal" d="M92 14 l-4 7 l8 -1 z" />
    <path class="home-figure__vector home-figure__vector--red" d="M136 44 L160 64.8" />
    <path class="home-figure__head home-figure__head--red" d="M166 70 L157.7 67.4 L162.2 62.1 z" />
    <circle class="home-figure__dot" cx="136" cy="44" r="5" />
    <circle class="home-figure__origin" cx="110" cy="62" r="3" />
    <text x="152" y="32">x′</text>
    <text x="142" y="114">y′</text>
    <text x="96" y="78">O′</text>
    <text x="54" y="26">ω⃗</text>
    <text x="172" y="82">a⃗</text>
  </svg>`;

const oscillatorsIllustration = `
  <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
    <path class="home-figure__axis" d="M24 62 H206 M24 112 V10" />
    <path class="home-figure__axis-tip" d="M206 62 l-7 -3.5 v7 z M24 10 l-3.5 7 h7 z" />
    <path class="home-figure__tangent" d="M24.0 20.0 L30.1 23.5 L36.1 26.7 L42.2 29.6 L48.3 32.3 L54.3 34.8 L60.4 37.0 L66.5 39.1 L72.5 41.0 L78.6 42.7 L84.7 44.3 L90.7 45.8 L96.8 47.2 L102.9 48.4 L108.9 49.5 L115.0 50.6 L121.1 51.5 L127.1 52.4 L133.2 53.2 L139.3 53.9 L145.3 54.6 L151.4 55.2 L157.5 55.8 L163.5 56.3 L169.6 56.8 L175.7 57.2 L181.7 57.6 L187.8 58.0 L193.9 58.3 L199.9 58.6 L206.0 58.9" fill="none" />
    <path class="home-figure__tangent" d="M24.0 104.0 L30.1 100.5 L36.1 97.3 L42.2 94.4 L48.3 91.7 L54.3 89.2 L60.4 87.0 L66.5 84.9 L72.5 83.0 L78.6 81.3 L84.7 79.7 L90.7 78.2 L96.8 76.8 L102.9 75.6 L108.9 74.5 L115.0 73.4 L121.1 72.5 L127.1 71.6 L133.2 70.8 L139.3 70.1 L145.3 69.4 L151.4 68.8 L157.5 68.2 L163.5 67.7 L169.6 67.2 L175.7 66.8 L181.7 66.4 L187.8 66.0 L193.9 65.7 L199.9 65.4 L206.0 65.1" fill="none" />
    <path class="home-figure__curve home-figure__curve--red home-figure__curve--thin" d="M24.0 20.0 L25.0 21.0 L26.0 22.9 L27.0 25.6 L28.0 29.0 L29.1 33.0 L30.1 37.5 L31.1 42.3 L32.1 47.5 L33.1 52.8 L34.1 58.2 L35.1 63.5 L36.1 68.6 L37.1 73.4 L38.2 77.9 L39.2 81.9 L40.2 85.3 L41.2 88.2 L42.2 90.4 L43.2 91.9 L44.2 92.8 L45.2 92.9 L46.2 92.5 L47.3 91.3 L48.3 89.6 L49.3 87.3 L50.3 84.6 L51.3 81.5 L52.3 78.0 L53.3 74.3 L54.3 70.4 L55.3 66.5 L56.4 62.6 L57.4 58.7 L58.4 55.1 L59.4 51.7 L60.4 48.6 L61.4 45.9 L62.4 43.6 L63.4 41.8 L64.4 40.5 L65.5 39.6 L66.5 39.3 L67.5 39.4 L68.5 40.1 L69.5 41.1 L70.5 42.6 L71.5 44.5 L72.5 46.7 L73.5 49.1 L74.6 51.8 L75.6 54.6 L76.6 57.5 L77.6 60.4 L78.6 63.2 L79.6 65.9 L80.6 68.5 L81.6 70.9 L82.6 73.0 L83.7 74.8 L84.7 76.3 L85.7 77.4 L86.7 78.2 L87.7 78.6 L88.7 78.6 L89.7 78.3 L90.7 77.7 L91.7 76.7 L92.8 75.5 L93.8 73.9 L94.8 72.2 L95.8 70.3 L96.8 68.3 L97.8 66.2 L98.8 64.1 L99.8 62.0 L100.8 60.0 L101.9 58.0 L102.9 56.2 L103.9 54.6 L104.9 53.2 L105.9 52.0 L106.9 51.0 L107.9 50.3 L108.9 49.9 L109.9 49.8 L111.0 49.9 L112.0 50.3 L113.0 50.9 L114.0 51.7 L115.0 52.7 L116.0 53.9 L117.0 55.3 L118.0 56.7 L119.0 58.2 L120.1 59.8 L121.1 61.3 L122.1 62.9 L123.1 64.3 L124.1 65.7 L125.1 67.0 L126.1 68.1 L127.1 69.0 L128.1 69.8 L129.2 70.4 L130.2 70.8 L131.2 71.0 L132.2 71.0 L133.2 70.8 L134.2 70.4 L135.2 69.8 L136.2 69.1 L137.2 68.3 L138.3 67.4 L139.3 66.3 L140.3 65.2 L141.3 64.1 L142.3 63.0 L143.3 61.8 L144.3 60.7 L145.3 59.7 L146.3 58.7 L147.4 57.9 L148.4 57.1 L149.4 56.5 L150.4 56.0 L151.4 55.7 L152.4 55.5 L153.4 55.4 L154.4 55.5 L155.4 55.7 L156.5 56.1 L157.5 56.5 L158.5 57.1 L159.5 57.8 L160.5 58.5 L161.5 59.3 L162.5 60.1 L163.5 60.9 L164.5 61.8 L165.6 62.6 L166.6 63.4 L167.6 64.1 L168.6 64.8 L169.6 65.3 L170.6 65.8 L171.6 66.2 L172.6 66.5 L173.6 66.7 L174.7 66.8 L175.7 66.8 L176.7 66.7 L177.7 66.5 L178.7 66.2 L179.7 65.8 L180.7 65.3 L181.7 64.8 L182.7 64.3 L183.8 63.7 L184.8 63.1 L185.8 62.4 L186.8 61.8 L187.8 61.2 L188.8 60.7 L189.8 60.2 L190.8 59.7 L191.8 59.3 L192.9 59.0 L193.9 58.7 L194.9 58.6 L195.9 58.5 L196.9 58.5 L197.9 58.5 L198.9 58.6 L199.9 58.8 L200.9 59.1 L202.0 59.4 L203.0 59.8 L204.0 60.2 L205.0 60.6 L206.0 61.0" />
    <text x="12" y="18">x</text>
    <text x="198" y="78">t</text>
  </svg>`;

export const HOME_CARDS: HomeCard[] = [
  {
    view: "math-tools",
    number: "00",
    title: "Outils mathématiques",
    chapter: "Introduction",
    goal: "Revoir, en les manipulant, les outils utilisés tout le semestre. On peut y taper ses propres fonctions.",
    topics: [],
    shortcuts: [
      { subview: "trigonometry", label: "Trigonométrie" },
      { subview: "vectors", label: "Vecteurs" },
      { subview: "calculus", label: "Dérivées et intégrales" },
      { subview: "taylor", label: "Développements limités" },
    ],
    illustration: mathToolsIllustration,
  },
  {
    view: "kinematics",
    number: "01",
    title: "Cinématique 1D",
    chapter: "Cinématique du point matériel",
    goal: `Relier les graphes : la pente de ${ofT("x")} donne ${ofT("v")}, la pente de ${ofT("v")} donne ${ofT("a")}.`,
    topics: ["Mouvement rectiligne uniforme", "Accélération constante", `Accélération ${ofT("a")} libre`],
    shortcuts: [],
    illustration: kinematicsIllustration,
  },
  {
    view: "coordinates",
    number: "02",
    title: "Systèmes de coordonnées",
    chapter: "Cinématique du point matériel",
    goal: "Décrire un même point dans plusieurs systèmes et voir la base locale suivre le point.",
    topics: [],
    shortcuts: [
      { subview: "cartesian", label: "Cartésiennes" },
      { subview: "polar", label: "Polaires" },
      { subview: "cylindrical", label: "Cylindriques" },
      { subview: "spherical", label: "Sphériques" },
      { subview: "frenet", label: "Repère de Frenet" },
    ],
    illustration: coordinatesIllustration,
  },
  {
    view: "relative-motion",
    number: "03",
    title: "Mouvement relatif",
    chapter: "Mouvement relatif",
    goal: `Comparer le mouvement vu depuis ${m("R")} et depuis ${m("R′")}, puis construire chaque terme de l’accélération absolue.`,
    topics: [],
    shortcuts: RELATIVE_MOTION_SCENARIOS.map((scenario) => ({ subview: scenario.id, label: scenario.title })),
    illustration: relativeMotionIllustration,
  },
  {
    view: "oscillators",
    number: "04",
    title: "Oscillateurs",
    chapter: "Oscillateurs harmoniques",
    goal: `Reconnaître les trois régimes d’amortissement, puis observer la résonance d’un oscillateur forcé à la pulsation ${m("ω")}<sub>e</sub>.`,
    topics: [],
    shortcuts: [
      { subview: "free", label: "Oscillateur libre" },
      { subview: "damped", label: "Oscillateur amorti" },
      { subview: "forced", label: "Oscillateur forcé" },
      { subview: "examples", label: "Exemples du cours" },
      ...OSCILLATOR_PRESETS.map((preset) => ({ subview: preset.id, label: preset.title })),
    ],
    illustration: oscillatorsIllustration,
  },
];

function cardMarkup(card: HomeCard): string {
  const href = hashForView(card.view);
  const chips = card.shortcuts.length
    ? `<p class="home-card__list-label" id="home-${card.view}-shortcuts">Ouvrir directement</p>
       <ul class="home-card__chips" aria-labelledby="home-${card.view}-shortcuts">
         ${card.shortcuts.map((shortcut) => `<li><a href="${hashForView(card.view, shortcut.subview)}">${shortcut.label}</a></li>`).join("")}
       </ul>`
    : `<p class="home-card__list-label">Au programme</p>
       <ul class="home-card__topics">${card.topics.map((topic) => `<li>${topic}</li>`).join("")}</ul>`;
  return `
    <article class="home-card" aria-labelledby="home-${card.view}-title">
      <a class="home-card__figure" href="${href}" tabindex="-1" aria-hidden="true">${card.illustration}</a>
      <div class="home-card__body">
        <div class="home-card__heading">
          <span class="step-label">${card.number}</span>
          <h2 id="home-${card.view}-title"><a href="${href}">${card.title}</a></h2>
        </div>
        <p class="home-card__chapter">Polycopié · chapitre « ${card.chapter} »</p>
        <p class="home-card__goal">${card.goal}</p>
        ${chips}
        <a class="button button--primary home-card__open" href="${href}">Ouvrir la simulation <span aria-hidden="true">→</span></a>
      </div>
    </article>`;
}

export function homeMarkup(): string {
  return `
  <main id="home-view" class="shell shell--home" hidden>
    <header class="home-hero">
      <div class="course-mark" aria-label="Cours de mécanique">
        <span class="course-mark__signal" aria-hidden="true"></span>
        <span>MÉCANIQUE · 1RE ANNÉE</span>
      </div>
      <h1>SIMPA</h1>
      <p class="home-hero__subtitle">SIMulations de Physique pour l’Apprentissage</p>
      <p class="home-hero__intro">Des simulations interactives qui accompagnent le polycopié du cours. Faites varier les paramètres, observez, puis reliez ce que vous voyez aux équations.</p>
    </header>

    <section class="home-section" aria-labelledby="home-simulations-title">
      <h2 id="home-simulations-title" class="home-section__title">Les simulations</h2>
      <div class="home-cards">
        ${HOME_CARDS.map(cardMarkup).join("")}
      </div>
    </section>

    <section class="home-section" aria-labelledby="home-method-title">
      <h2 id="home-method-title" class="home-section__title">Comment s’en servir</h2>
      <ol class="home-steps">
        <li><strong>Partir du polycopié</strong><span>Les QR codes du polycopié ouvrent directement le bon scénario.</span></li>
        <li><strong>Prédire d’abord</strong><span>Avant de lancer l’animation, notez ce que vous attendez.</span></li>
        <li><strong>Comparer</strong><span>Confrontez votre prédiction aux graphes et aux vecteurs affichés.</span></li>
        <li><strong>Relier aux équations</strong><span>Retrouvez chaque observation dans les formules du cours.</span></li>
      </ol>
    </section>
  </main>`;
}
