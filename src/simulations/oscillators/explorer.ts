import {
  OSCILLATOR_PRESETS,
  REGIME_RATIOS,
  TAB_DEFAULTS,
  characteristics,
  dampingForRatio,
  homogeneousSolution,
  isUndampedResonance,
  meanPower,
  meanStoredEnergy,
  omegaMaxStoredEnergy,
  overdampedRoots,
  presetById,
  sampleMotion,
  stateAt,
  steadyAmplitude,
  steadyPhase,
  transientEndTime,
  type DampingRegime,
  type OscillatorCharacteristics,
  type OscillatorParameters,
  type OscillatorPreset,
  type OscillatorState,
} from "./model";
import { CANVAS_MATH_FONT, Plot, formatNumber, formatSignificant, resizeCanvas, type PlotMarker, type PlotRegion, type PlotSeries } from "./plot";

// Dérivées temporelles écrites avec les diacritiques combinants (U+0307, U+0308), centrés par DejaVu Sans.
const XD = "<em>ẋ</em>";
const XDD = "<em>ẍ</em>";

export const OSCILLATOR_TABS = ["free", "damped", "forced", "examples"] as const;
type TabId = (typeof OSCILLATOR_TABS)[number];
/** Ensemble de graphes affiché par un panneau. */
type PanelMode = "free" | "damped" | "forced";
type ParameterKey = keyof OscillatorParameters | "duration";
type ResonanceMode = "amplitude" | "compare";
type SceneKind = "spring" | "door" | "swing";
type Block = "x" | "regime" | "energyTime" | "energyDiagram" | "resonance" | "equations";

interface ParameterDefinition {
  label: string;
  symbol: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

const PARAMETERS: Record<ParameterKey, ParameterDefinition> = {
  m: { label: "Masse", symbol: "m", unit: "kg", min: 0.1, max: 5, step: 0.1 },
  k: { label: "Raideur", symbol: "k", unit: "N/m", min: 1, max: 100, step: 1 },
  b: { label: "Frottement visqueux", symbol: "b", unit: "kg/s", min: 0, max: 50, step: 0.05 },
  F0: { label: "Amplitude de la force", symbol: "F₀", unit: "N", min: 0, max: 10, step: 0.1 },
  omegaE: { label: "Pulsation d’excitation", symbol: "ω<sub>e</sub>", unit: "rad/s", min: 0, max: 40, step: 0.05 },
  x0: { label: "Position initiale", symbol: "x₀", unit: "m", min: -0.5, max: 0.5, step: 0.01 },
  v0: { label: "Vitesse initiale", symbol: "v₀", unit: "m/s", min: -3, max: 3, step: 0.05 },
  duration: { label: "Durée tracée", symbol: "t<sub>max</sub>", unit: "s", min: 2, max: 60, step: 1 },
};

const MODE_PARAMETERS: Record<PanelMode, ParameterKey[]> = {
  free: ["m", "k", "x0", "v0", "duration"],
  damped: ["m", "k", "b", "x0", "v0", "duration"],
  forced: ["m", "k", "b", "F0", "omegaE", "x0", "v0", "duration"],
};

const MODE_BLOCKS: Record<PanelMode, Block[]> = {
  free: ["x", "energyTime", "energyDiagram", "equations"],
  damped: ["x", "regime", "energyTime"],
  forced: ["x", "resonance", "equations"],
};

const COLORS = {
  x: "#b51f1f",
  first: "#00a79f",
  second: "#e07b00",
  xh: "#00a79f",
  xF: "#4166b0",
  envelope: "#8e5aa8",
  force: "#e07b00",
  Ecin: "#e07b00",
  Epot: "#8e5aa8",
  Emec: "#007480",
  power: "#007480",
  stored: "#e07b00",
  comparison: ["#9fc9c5", "#f0b46a", "#9fb3dd"],
};

const REGIME_LABELS: Record<DampingRegime, string> = {
  undamped: "sans amortissement (γ = 0)",
  underdamped: "régime sous-critique (Δ < 0)",
  critical: "amortissement critique (Δ = 0)",
  overdamped: "régime surcritique (Δ > 0)",
};

const COMPARISON_CURVES = [
  { ratio: REGIME_RATIOS.underdamped, label: "γ/Ω₀ = 0.2 (sous-critique)" },
  { ratio: REGIME_RATIOS.critical, label: "γ/Ω₀ = 1 (critique)" },
  { ratio: REGIME_RATIOS.overdamped, label: "γ/Ω₀ = 2 (surcritique)" },
];

const TAB_TITLES: Record<TabId, string> = {
  free: "Oscillateur libre",
  damped: "Oscillateur amorti",
  forced: "Oscillateur forcé",
  examples: "Exemples du cours",
};

const SWEEP_DURATION = 14;

/** Textes des exemples : reformulation courte des encadrés du chapitre 6. */
const EXAMPLE_TEXTS: Record<string, { situation: string; question: string; observe: string[] }> = {
  "door-closer": {
    situation: "Un ferme-porte combine un mécanisme de rappel, qui tend à fermer la porte, et un amortisseur hydraulique, qui freine son mouvement. L’angle d’ouverture obéit à <em>I</em>θ̈ + <em>b</em>θ̇ + κθ = 0 : c’est l’équation de l’oscillateur amorti. On la simule ici avec une masse, un ressort et un amortisseur ; la position <em>x</em> joue le rôle de l’angle.",
    question: "Comment régler l’amortisseur pour que la porte se ferme vite, sans claquer ni rebondir ?",
    observe: [
      "Les trois courbes pâles partent des mêmes conditions initiales, pour γ/Ω₀ = 0.2, 1 et 2.",
      "Trop peu amortie, la porte dépasse sa position fermée et rebondit (sous-critique).",
      "Au régime critique (γ = Ω₀), elle se ferme le plus vite possible sans dépasser l’équilibre.",
      "Trop amortie, elle se ferme sans osciller, mais de plus en plus lentement quand <em>b</em> augmente : essayez <em>b</em> = 40 kg/s.",
    ],
  },
  swing: {
    situation: "Une balançoire est un oscillateur peu amorti. On la pousse avec une petite force périodique <em>F</em>₀ cos(ω<sub>e</sub><em>t</em>), à sa pulsation propre, en partant du repos.",
    question: "Pourquoi de petites poussées suffisent-elles à produire un grand mouvement, alors qu’une force constante de même amplitude ne ferait presque rien ?",
    observe: [
      "L’amplitude croît pendant le régime transitoire, puis se stabilise à <em>C</em> = <em>f</em>₀/(2γΩ₀).",
      "Une force constante <em>F</em>₀ ne déplacerait la masse que de <em>F</em>₀/<em>k</em> = 0.02 m : l’amplitude atteinte est <em>Q</em> = 20 fois plus grande.",
      "Écartez ω<sub>e</sub> de Ω₀ : les poussées ne sont plus en phase avec le mouvement et l’amplitude reste faible.",
      "C’est le travail cumulé sur de nombreuses périodes qui compte.",
    ],
  },
  "amplitude-vs-absorption": {
    situation: "On fait varier la pulsation d’excitation ω<sub>e</sub> et on regarde le régime permanent. On peut poser deux questions différentes : à quelle pulsation l’amplitude <em>C</em> est-elle maximale (résonance d’amplitude) ? À quelle pulsation la force fournit-elle, en moyenne, le plus de puissance à l’oscillateur (résonance d’absorption) ? L’amortissement est volontairement marqué (γ/Ω₀ = 0.4) pour que la différence soit visible.",
    question: "Ces deux résonances ont-elles lieu à la même pulsation ? Et à ω<sub>e</sub> = Ω₀, qu’est-ce qui est vraiment maximal ?",
    observe: [
      "Le graphe compare trois grandeurs divisées par leur maximum : l’amplitude <em>C</em>, l’énergie mécanique moyenne stockée ⟨<em>E</em><sub>mec</sub>⟩ et la puissance moyenne reçue ⟨<em>P</em><sub>ext</sub>⟩.",
      "Le pic d’amplitude est en ω<sub>A</sub> = √(Ω₀² − 2γ²), un peu en dessous de Ω₀ ; la puissance moyenne reçue est maximale en ω<sub>P</sub> = Ω₀, exactement, et vaut <em>F</em>₀²/(2<em>b</em>).",
      "À ω<sub>e</sub> = Ω₀, ni l’amplitude ni l’énergie stockée ne sont maximales. En régime permanent, la puissance reçue est égale à la puissance dissipée.",
      "Lancez « Balayer ω<sub>e</sub> », puis diminuez <em>b</em> : les deux pulsations se rapprochent, c’est pourquoi on les confond souvent.",
    ],
  },
  "undamped-resonance": {
    situation: "Sans amortissement (<em>b</em> = 0), on excite l’oscillateur exactement à sa pulsation propre, ω<sub>e</sub> = Ω₀.",
    question: "Existe-t-il alors une oscillation permanente d’amplitude finie ?",
    observe: [
      "Non : <em>x</em>(<em>t</em>) = <em>f</em>₀<em>t</em> sin(Ω₀<em>t</em>)/(2Ω₀). L’enveloppe croît linéairement avec le temps.",
      "L’excitation ajoute de l’énergie à chaque cycle et rien ne la dissipe.",
      "Mettez un petit amortissement (<em>b</em> = 0.1 kg/s) : l’amplitude finit par se stabiliser.",
      "Écartez légèrement ω<sub>e</sub> de Ω₀ : on observe des battements.",
    ],
  },
};

function panelMarkup(prefix: string, regimeButtons: boolean): string {
  const rows = (Object.keys(PARAMETERS) as ParameterKey[]).map((key) => {
    const definition = PARAMETERS[key];
    return `
      <div class="parameter-row" data-osc-param="${key}">
        <div class="parameter-row__label">
          <label for="${prefix}-${key}-range"><span>${definition.label}</span><em>${definition.symbol}</em></label>
          <div class="number-field"><input id="${prefix}-${key}-number" type="number" min="${definition.min}" max="${definition.max}" step="${definition.step}" /><span>${definition.unit}</span></div>
        </div>
        <input id="${prefix}-${key}-range" class="range" type="range" min="${definition.min}" max="${definition.max}" step="${definition.step}" />
      </div>
    `;
  }).join("");

  return `
    <div class="osc-layout">
      <aside class="osc-card osc-controls" aria-label="Paramètres de l’oscillateur">
        <div class="panel-heading">
          <div><span class="step-label">01</span><h2>Régler</h2></div>
          <button data-osc-role="reset" class="text-button" type="button">Réinitialiser</button>
        </div>
        ${regimeButtons ? `
          <div class="osc-regime-buttons" data-osc-role="regime-buttons" role="group" aria-label="Choisir un régime">
            <span>Atteindre un régime</span>
            <div>
              <button type="button" data-osc-ratio="${REGIME_RATIOS.underdamped}">Sous-critique</button>
              <button type="button" data-osc-ratio="${REGIME_RATIOS.critical}">Critique</button>
              <button type="button" data-osc-ratio="${REGIME_RATIOS.overdamped}">Surcritique</button>
            </div>
            <small>Ces boutons règlent <em>b</em> pour que γ/Ω₀ vaille 0.2, 1 ou 2. On peut aussi changer de régime avec <em>m</em>, <em>k</em> ou <em>b</em>.</small>
          </div>` : ""}
        <div class="osc-parameters">${rows}</div>
        <div class="osc-transport" role="group" aria-label="Contrôles temporels">
          <button data-osc-role="play" class="button button--primary" type="button"><span aria-hidden="true">▶</span><span>Lecture</span></button>
          <button data-osc-role="time-reset" class="button button--secondary" type="button" aria-label="Revenir au début">↺</button>
          <label class="osc-speed"><span>Vitesse</span>
            <select data-osc-role="speed">
              <option value="0.25">×0.25</option><option value="0.5">×0.5</option>
              <option value="1" selected>×1</option><option value="2">×2</option><option value="4">×4</option>
            </select>
          </label>
        </div>
      </aside>

      <section class="osc-workspace">
        <section class="osc-card">
          <div class="panel-heading">
            <div><span class="step-label">02</span><h2>Observer l’oscillateur</h2></div>
            <div class="osc-time"><span>t</span><strong data-osc-role="time">0.00</strong><span>s</span></div>
          </div>
          <div class="osc-scene-layout" data-osc-role="scene-layout">
            <canvas data-osc-role="scene" class="osc-scene" aria-label="Animation de l’oscillateur"></canvas>
            <aside class="osc-phase-panel" data-osc-role="phase-panel" hidden>
              <h3>Force, vitesse et position</h3>
              <canvas data-osc-role="phase-chart-time" class="osc-chart osc-chart--phase" aria-label="Force, vitesse et position sur les deux dernières périodes"></canvas>
              <div class="osc-legend">
                <span style="--osc-color:${COLORS.force}"><i></i><em>F</em>/<em>F</em>₀</span>
                <span style="--osc-color:${COLORS.xh}"><i></i>${XD}/${XD}<sub>max</sub></span>
                <span style="--osc-color:${COLORS.x}"><i></i><em>x</em>/<em>x</em><sub>max</sub></span>
              </div>
              <dl data-osc-role="phase-values" class="osc-values"></dl>
              <p class="osc-note" data-osc-role="phase-note"></p>
            </aside>
          </div>
          <div class="osc-timeline">
            <span>0 s</span>
            <input data-osc-role="time-range" type="range" min="0" max="20" step="0.01" value="0" aria-label="Temps de la simulation" />
            <span data-osc-role="duration-label">20 s</span>
          </div>
        </section>

        <section class="osc-card" data-osc-block="x">
          <div class="panel-heading"><div><span class="step-label">03</span><h2>Évolution temporelle</h2></div></div>
          <p class="osc-caption" data-osc-role="x-intro"></p>
          <canvas data-osc-role="x-chart" class="osc-chart osc-chart--tall" aria-label="Position x en fonction du temps"></canvas>
          <div data-osc-role="x-legend" class="osc-legend"></div>
          <p class="osc-note" data-osc-role="x-note"></p>
        </section>

        <section class="osc-card" data-osc-block="regime">
          <div class="panel-heading"><div><span class="step-label">04</span><h2>Régime d’amortissement</h2></div></div>
          <div data-osc-role="regime"></div>
        </section>

        <div class="osc-grid">
          <section class="osc-card" data-osc-block="energyTime">
            <div class="panel-heading"><div><span class="step-label">E</span><h2>Énergies au cours du temps</h2></div></div>
            <canvas data-osc-role="energy-chart" class="osc-chart" aria-label="Énergies en fonction du temps"></canvas>
            <div class="osc-legend">
              <span style="--osc-color:${COLORS.Ecin}"><i></i><em>E</em><sub>cin</sub></span>
              <span style="--osc-color:${COLORS.Epot}"><i></i><em>E</em><sub>pot</sub></span>
              <span style="--osc-color:${COLORS.Emec}"><i></i><em>E</em><sub>mec</sub> = <em>E</em><sub>cin</sub> + <em>E</em><sub>pot</sub></span>
            </div>
            <p class="osc-note" data-osc-role="energy-note"></p>
          </section>

          <section class="osc-card" data-osc-block="energyDiagram">
            <div class="panel-heading"><div><span class="step-label">E</span><h2>Diagramme énergétique</h2></div></div>
            <canvas data-osc-role="energy-diagram" class="osc-diagram" aria-label="Énergie potentielle, cinétique et mécanique en fonction de la position"></canvas>
            <p class="osc-caption">À la position <em>x</em>(<em>t</em>), la hauteur de la parabole donne <em>E</em><sub>pot</sub> = ½<em>kx</em>² et l’écart restant jusqu’à <em>E</em><sub>mec</sub> donne <em>E</em><sub>cin</sub>. Aux points de retournement <em>x</em> = ±<em>C</em>, toute l’énergie est potentielle ; à l’équilibre, elle est entièrement cinétique.</p>
          </section>
        </div>

        <section class="osc-card" data-osc-block="resonance">
          <div class="panel-heading osc-resonance-heading">
            <div><span class="step-label">04</span><h2>Régime permanent et résonance</h2></div>
          </div>
          <div class="osc-resonance-grid">
            <div>
              <canvas data-osc-role="resonance-chart" class="osc-chart osc-chart--top" aria-label="Amplitude du régime permanent"></canvas>
              <canvas data-osc-role="phase-chart" class="osc-chart osc-chart--short osc-chart--bottom" aria-label="Déphasage en fonction de la pulsation d’excitation"></canvas>
              <div data-osc-role="resonance-legend" class="osc-legend"></div>
            </div>
            <div class="osc-resonance-side">
              <button data-osc-role="sweep" class="button button--secondary" type="button" aria-pressed="false">Balayer ω<sub>e</sub></button>
              <p data-osc-role="sweep-note" class="osc-note"></p>
              <dl data-osc-role="characteristics" class="osc-values"></dl>
            </div>
          </div>
        </section>

        <section class="osc-card" data-osc-block="equations">
          <div class="panel-heading"><div><span class="step-label">≡</span><h2>Relier aux équations</h2></div></div>
          <div data-osc-role="equations" class="osc-equations"></div>
        </section>
      </section>
    </div>
  `;
}

export function oscillatorsMarkup(): string {
  return `
    <main id="oscillators-view" class="shell shell--oscillators" hidden>
      <header class="topbar">
        <div class="course-mark" aria-label="Simulation d’oscillateur">
          <span class="course-mark__signal" aria-hidden="true"></span>
          <span>MÉCANIQUE · OSCILLATEURS</span>
        </div>
        <div class="heading">
          <div>
            <p class="eyebrow">Polycopié · chapitre 6, Oscillateurs</p>
            <h1>Oscillateurs</h1>
          </div>
          <p class="heading__intro">De l’oscillateur harmonique libre à l’oscillateur amorti et forcé : régimes d’amortissement, régime transitoire, régime permanent et résonance.</p>
        </div>
      </header>

      <nav class="osc-tabs" role="tablist" aria-label="Choisir un oscillateur">
        ${OSCILLATOR_TABS.map((tab, index) => `<button type="button" role="tab" data-osc-tab="${tab}" aria-selected="${tab === "free"}"><span>${String(index + 1).padStart(2, "0")}</span>${TAB_TITLES[tab]}</button>`).join("")}
      </nav>

      <section data-osc-panel="free" role="tabpanel">${panelMarkup("osc-free", false)}</section>
      <section data-osc-panel="damped" role="tabpanel" hidden>${panelMarkup("osc-damped", true)}</section>
      <section data-osc-panel="forced" role="tabpanel" hidden>${panelMarkup("osc-forced", false)}</section>
      <section data-osc-panel="examples" role="tabpanel" hidden>
        <div class="osc-examples-bar" role="group" aria-label="Choisir un exemple">
          ${OSCILLATOR_PRESETS.map((preset) => `<button type="button" data-osc-example="${preset.id}" aria-pressed="false">${preset.title}</button>`).join("")}
        </div>
        <article class="osc-card osc-example-text" data-osc-role="example-text"></article>
        ${panelMarkup("osc-examples", true)}
      </section>
    </main>
  `;
}

export interface OscillatorsController {
  pause(): void;
  resize(): void;
  /** Ouvre un onglet (`free`, `damped`…) ou un exemple (`swing`…). */
  selectSubview(id: string): void;
  /** Onglet affiché, ou exemple affiché dans l’onglet « Exemples du cours ». */
  activeSubview(): string;
}

class OscillatorPanel {
  private parameters: OscillatorParameters;
  private duration: number;
  private mode: PanelMode;
  private time = 0;
  private running = false;
  private timeScale = 1;
  private samples: OscillatorState[] = [];
  private comparison: Array<{ ts: number[]; xs: number[] }> = [];
  private showRegimes = false;
  private resonanceMode: ResonanceMode = "amplitude";
  private sweeping = false;
  private sweepElapsed = 0;
  private sweepAngle = 0;
  private sweepRange: [number, number] = [0, 1];
  private lastSweepRecompute = 0;
  private reference: { parameters: OscillatorParameters; duration: number; showRegimes: boolean; resonanceMode: ResonanceMode };
  private sceneKind: SceneKind = "spring";
  private phaseTimeChart: Plot | null = null;

  private readonly scene: OscillatorScene;
  private readonly energyDiagram: EnergyDiagram;
  private readonly xChart: Plot;
  private readonly energyChart: Plot;
  private readonly resonanceChart: Plot;
  private readonly phaseChart: Plot;

  constructor(private readonly root: HTMLElement, private readonly prefix: string, mode: PanelMode, parameters: OscillatorParameters, duration: number) {
    this.mode = mode;
    this.parameters = { ...parameters };
    this.duration = duration;
    this.reference = { parameters: { ...parameters }, duration, showRegimes: false, resonanceMode: "amplitude" };
    this.scene = new OscillatorScene(this.role<HTMLCanvasElement>("scene"));
    this.energyDiagram = new EnergyDiagram(this.role<HTMLCanvasElement>("energy-diagram"));
    this.xChart = new Plot(this.role<HTMLCanvasElement>("x-chart"));
    this.energyChart = new Plot(this.role<HTMLCanvasElement>("energy-chart"));
    this.resonanceChart = new Plot(this.role<HTMLCanvasElement>("resonance-chart"));
    this.phaseChart = new Plot(this.role<HTMLCanvasElement>("phase-chart"));
    this.bindEvents();
    this.applyMode();
    this.recompute();
    this.syncInputs();
  }

  private role<T extends Element>(name: string): T {
    // Le panneau des exemples contient le texte de l’exemple : on cherche dans la mise en page du panneau.
    const element = this.root.querySelector<T>(`[data-osc-role="${name}"]`);
    if (!element) throw new Error(`Élément introuvable : ${name}`);
    return element;
  }

  /** Charge un nouveau réglage de référence (exemple), que « Réinitialiser » restaure. */
  load(mode: PanelMode, parameters: OscillatorParameters, duration: number, options: { showRegimes?: boolean; resonanceMode?: ResonanceMode; scene?: SceneKind } = {}): void {
    this.mode = mode;
    this.sceneKind = options.scene ?? "spring";
    this.role<HTMLElement>("phase-panel").hidden = this.sceneKind !== "swing";
    this.role<HTMLElement>("scene-layout").classList.toggle("has-phase", this.sceneKind === "swing");
    this.role<HTMLElement>("scene-layout").classList.toggle("has-door", this.sceneKind === "door");
    this.reference = { parameters: { ...parameters }, duration, showRegimes: options.showRegimes ?? false, resonanceMode: options.resonanceMode ?? "amplitude" };
    this.applyMode();
    this.restore();
  }

  private restore(): void {
    this.parameters = { ...this.reference.parameters };
    this.duration = this.reference.duration;
    this.showRegimes = this.reference.showRegimes;
    this.resonanceMode = this.reference.resonanceMode;
    this.stopSweep();
    this.time = 0;
    this.running = false;
    this.recompute();
    this.syncInputs();
    this.syncPlayButton();
    this.render();
  }

  private applyMode(): void {
    const parameters = MODE_PARAMETERS[this.mode];
    this.root.querySelectorAll<HTMLElement>("[data-osc-param]").forEach((row) => {
      row.hidden = !parameters.includes(row.dataset.oscParam as ParameterKey);
    });
    const blocks = MODE_BLOCKS[this.mode];
    this.root.querySelectorAll<HTMLElement>("[data-osc-block]").forEach((block) => {
      block.hidden = !blocks.includes(block.dataset.oscBlock as Block);
    });
    const regimeButtons = this.root.querySelector<HTMLElement>('[data-osc-role="regime-buttons"]');
    if (regimeButtons) regimeButtons.hidden = this.mode !== "damped";
  }

  pause(): void {
    this.running = false;
    this.stopSweep();
    this.syncPlayButton();
  }

  get isAnimating(): boolean {
    return this.running || this.sweeping;
  }

  private bindEvents(): void {
    for (const key of Object.keys(PARAMETERS) as ParameterKey[]) {
      const range = this.root.querySelector<HTMLInputElement>(`#${this.prefix}-${key}-range`)!;
      const number = this.root.querySelector<HTMLInputElement>(`#${this.prefix}-${key}-number`)!;
      range.addEventListener("input", () => this.setParameter(key, Number(range.value)));
      number.addEventListener("change", () => this.setParameter(key, Number(number.value)));
    }
    this.role<HTMLButtonElement>("reset").addEventListener("click", () => this.restore());
    this.role<HTMLButtonElement>("play").addEventListener("click", () => this.togglePlay());
    this.role<HTMLButtonElement>("time-reset").addEventListener("click", () => {
      this.stopSweep();
      this.running = false;
      this.time = 0;
      this.syncPlayButton();
      this.render();
    });
    const timeRange = this.role<HTMLInputElement>("time-range");
    timeRange.addEventListener("input", () => {
      this.running = false;
      this.time = Number(timeRange.value);
      this.syncPlayButton();
      this.render();
    });
    this.role<HTMLSelectElement>("speed").addEventListener("change", (event) => {
      this.timeScale = Number((event.target as HTMLSelectElement).value);
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-osc-ratio]").forEach((button) => {
      button.addEventListener("click", () => this.setParameter("b", dampingForRatio(this.parameters, Number(button.dataset.oscRatio))));
    });
    this.role<HTMLButtonElement>("sweep").addEventListener("click", () => {
      if (this.sweeping) this.stopSweep();
      else this.startSweep();
      this.render();
    });
  }

  private setParameter(key: ParameterKey, raw: number): void {
    if (!Number.isFinite(raw)) return;
    const definition = PARAMETERS[key];
    const value = Math.max(definition.min, Math.min(definition.max, raw));
    if (key === "duration") this.duration = value;
    else this.parameters = { ...this.parameters, [key]: value };
    this.stopSweep();
    this.time = Math.min(this.time, this.duration);
    this.recompute();
    this.syncInputs();
    this.syncPlayButton();
    this.render();
  }

  private valueOf(key: ParameterKey): number {
    return key === "duration" ? this.duration : this.parameters[key];
  }

  private syncInputs(): void {
    for (const key of Object.keys(PARAMETERS) as ParameterKey[]) {
      const value = String(Math.round(this.valueOf(key) * 1000) / 1000);
      this.root.querySelector<HTMLInputElement>(`#${this.prefix}-${key}-range`)!.value = value;
      this.root.querySelector<HTMLInputElement>(`#${this.prefix}-${key}-number`)!.value = value;
    }
    const regime = characteristics(this.parameters).regime;
    this.root.querySelectorAll<HTMLButtonElement>("[data-osc-ratio]").forEach((button) => {
      const ratio = Number(button.dataset.oscRatio);
      const target: DampingRegime = ratio < 1 ? "underdamped" : ratio === 1 ? "critical" : "overdamped";
      button.setAttribute("aria-pressed", String(regime === target));
      button.disabled = dampingForRatio(this.parameters, ratio) > PARAMETERS.b.max;
    });
    this.role<HTMLInputElement>("time-range").max = String(this.duration);
    this.role<HTMLElement>("duration-label").textContent = `${this.duration} s`;
  }

  private recompute(): void {
    this.samples = sampleMotion(this.parameters, this.duration);
    const { Omega0 } = characteristics(this.parameters);
    this.comparison = this.showRegimes
      ? COMPARISON_CURVES.map(({ ratio }) => {
        const states = sampleMotion({ ...this.parameters, b: 2 * this.parameters.m * ratio * Omega0 }, this.duration, Math.min(this.samples.length - 1, 2000));
        return { ts: states.map((state) => state.t), xs: states.map((state) => state.x) };
      })
      : [];
  }

  private syncPlayButton(): void {
    const [icon, label] = this.role<HTMLButtonElement>("play").querySelectorAll("span");
    icon.textContent = this.running ? "Ⅱ" : "▶";
    label.textContent = this.running ? "Pause" : this.time >= this.duration ? "Rejouer" : "Lecture";
  }

  private togglePlay(): void {
    this.stopSweep();
    if (this.running) this.running = false;
    else {
      if (this.time >= this.duration) this.time = 0;
      this.running = true;
    }
    this.syncPlayButton();
    this.render();
  }

  private stopSweep(): void {
    if (!this.sweeping) return;
    this.sweeping = false;
    const button = this.role<HTMLButtonElement>("sweep");
    button.setAttribute("aria-pressed", "false");
    button.innerHTML = "Balayer ω<sub>e</sub>";
  }

  private startSweep(): void {
    const { Omega0 } = characteristics(this.parameters);
    this.sweepRange = [0.2 * Omega0, Math.min(PARAMETERS.omegaE.max, 2.2 * Omega0)];
    this.sweeping = true;
    this.sweepElapsed = 0;
    this.sweepAngle = 0;
    this.running = false;
    this.syncPlayButton();
    const button = this.role<HTMLButtonElement>("sweep");
    button.setAttribute("aria-pressed", "true");
    button.textContent = "Arrêter le balayage";
  }

  /** Avance le temps, ou le balayage de ω_e. */
  tick(dt: number, timestamp: number): void {
    if (!this.isAnimating) return;
    const step = dt * this.timeScale;
    if (this.sweeping) {
      this.sweepElapsed += step;
      this.sweepAngle += this.parameters.omegaE * step;
      const fraction = Math.min(1, this.sweepElapsed / SWEEP_DURATION);
      const omegaE = this.sweepRange[0] + fraction * (this.sweepRange[1] - this.sweepRange[0]);
      this.parameters = { ...this.parameters, omegaE: Math.round(omegaE * 100) / 100 };
      // On ne recalcule x(t) qu’à quelques images par seconde pendant le balayage.
      if (timestamp - this.lastSweepRecompute > 150) {
        this.lastSweepRecompute = timestamp;
        this.recompute();
      }
      this.syncInputs();
      if (fraction >= 1) {
        this.stopSweep();
        this.recompute();
      }
    } else {
      this.time = Math.min(this.duration, this.time + step);
      if (this.time >= this.duration) {
        this.running = false;
        this.syncPlayButton();
      }
    }
    this.render();
  }

  private sweepState(): OscillatorState {
    const p = this.parameters;
    const C = steadyAmplitude(p);
    const phi = steadyPhase(p);
    const x = C * Math.cos(this.sweepAngle + phi);
    const v = -C * p.omegaE * Math.sin(this.sweepAngle + phi);
    const F = p.F0 * Math.cos(this.sweepAngle);
    const Ecin = 0.5 * p.m * v * v;
    const Epot = 0.5 * p.k * x * x;
    return { t: 0, x, v, a: 0, xF: x, xh: 0, F, Ecin, Epot, Emec: Ecin + Epot, Pext: F * v, Pdiss: p.b * v * v };
  }

  render(): void {
    if (this.root.hidden || this.root.closest("[hidden]")) return;
    const p = this.parameters;
    const c = characteristics(p);
    const state = this.sweeping ? this.sweepState() : stateAt(p, this.time);

    let xExtent = Math.max(...this.samples.map((sample) => Math.abs(sample.x)), Math.abs(state.x), 1e-3);
    if (this.sweeping && c.gamma > 0) {
      const peak = Math.max(this.sweepRange[0], Math.min(this.sweepRange[1], c.omegaA ?? 0));
      xExtent = Math.max(steadyAmplitude(p, peak), steadyAmplitude(p, this.sweepRange[0]), 1e-3);
    }
    this.scene.render(state, xExtent, p, this.mode, this.sceneKind);
    if (this.sceneKind === "swing") this.renderPhasePanel();

    const blocks = MODE_BLOCKS[this.mode];
    if (blocks.includes("x")) this.renderPositionChart(c, state);
    if (blocks.includes("energyTime")) this.renderEnergyChart(c, state);
    if (blocks.includes("energyDiagram")) this.energyDiagram.render(state, xExtent * 1.3, p, this.samples[0].Emec);
    if (blocks.includes("regime")) this.renderRegime(c);
    if (blocks.includes("resonance")) this.renderResonance(c);
    if (blocks.includes("equations")) this.renderEquations(c);

    const timeRange = this.role<HTMLInputElement>("time-range");
    timeRange.value = String(this.time);
    timeRange.disabled = this.sweeping;
    this.role<HTMLElement>("time").textContent = this.sweeping ? "—" : this.time.toFixed(2);
  }

  /** Encadré « Force, vitesse et position » : F, ẋ et x normalisées sur les deux dernières périodes. */
  private renderPhasePanel(): void {
    const p = this.parameters;
    this.phaseTimeChart ??= new Plot(this.role<HTMLCanvasElement>("phase-chart-time"));
    const window = (2 * (2 * Math.PI)) / Math.max(p.omegaE, 1e-6);
    const end = Math.max(this.time, Math.min(window, this.duration));
    const start = Math.max(0, end - window);
    const n = 240;
    const states = Array.from({ length: n + 1 }, (_, index) => stateAt(p, start + (index / n) * (end - start)));
    const ts = states.map((state) => state.t);
    const normalise = (values: number[]) => {
      const max = Math.max(...values.map(Math.abs), 1e-12);
      return values.map((value) => value / max);
    };
    this.phaseTimeChart.render({
      xLabel: "t (s)",
      yLabel: "",
      xRange: [start, end],
      yRange: [-1.2, 1.2],
      yTicks: [{ value: 1, label: "1" }, { value: 0, label: "0" }, { value: -1, label: "−1" }],
      series: [
        { xs: ts, ys: states.map((state) => state.F / Math.max(p.F0, 1e-12)), color: COLORS.force, width: 2.4 },
        { xs: ts, ys: normalise(states.map((state) => state.v)), color: COLORS.xh, width: 2, dash: [6, 3] },
        { xs: ts, ys: normalise(states.map((state) => state.x)), color: COLORS.x, width: 2 },
      ],
      cursorX: this.time >= start ? this.time : null,
    });
    const phi = steadyPhase(p);
    const degrees = (angle: number) => `${formatNumber((angle * 180) / Math.PI, 0)}°`;
    this.role<HTMLElement>("phase-values").innerHTML = [
      ["Déphasage de <em>x</em> par rapport à <em>F</em>", `φ = ${degrees(phi)}`],
      [`Déphasage de ${XD} par rapport à <em>F</em>`, `φ + π/2 = ${degrees(phi + Math.PI / 2)}`],
    ].map(([term, value]) => `<div><dt>${term}</dt><dd>${value}</dd></div>`).join("");
    const atResonance = Math.abs(phi + Math.PI / 2) < 0.03;
    this.role<HTMLElement>("phase-note").innerHTML = atResonance
      ? `À ω<sub>e</sub> = Ω₀, la vitesse est en phase avec la force : la puissance <em>F</em>${XD} reste positive, la poussée fournit de l’énergie à chaque instant du cycle. La position est en retard d’un quart de période (φ = −π/2) : on pousse quand la balançoire passe par l’équilibre, pas aux points de retournement.`
      : `Ici ω<sub>e</sub> ≠ Ω₀ : la vitesse n’est plus en phase avec la force. Pendant une partie du cycle, <em>F</em>${XD} < 0 et la poussée retire de l’énergie au mouvement.`;
  }

  private renderPositionChart(c: OscillatorCharacteristics, state: OscillatorState): void {
    const p = this.parameters;
    const ts = this.samples.map((sample) => sample.t);
    const series: PlotSeries[] = [];
    const legend: string[] = [];
    const markers: PlotMarker[] = [];
    const regions: PlotRegion[] = [];
    let intro = "";
    let note = "";
    const solid = (color: string, label: string) => `<span style="--osc-color:${color}"><i></i>${label}</span>`;
    const dashed = (color: string, label: string) => `<span style="--osc-color:${color}" class="is-dashed"><i></i>${label}</span>`;

    if (this.mode === "free") {
      intro = "Sans frottement ni force extérieure, la masse oscille indéfiniment autour de l’équilibre, à la pulsation propre Ω₀.";
      const C = Math.hypot(p.x0, p.v0 / c.Omega0);
      series.push({ xs: [0, this.duration], ys: [C, C], color: COLORS.envelope, dash: [4, 4], width: 1.2 });
      series.push({ xs: [0, this.duration], ys: [-C, -C], color: COLORS.envelope, dash: [4, 4], width: 1.2 });
      legend.push(dashed(COLORS.envelope, "amplitude ±<em>C</em>"));
      const T0 = (2 * Math.PI) / c.Omega0;
      if (T0 <= this.duration) markers.push({ x: T0, label: "T0", color: "#6f6b68" });
      note = `<em>C</em> = √(<em>x</em>₀² + <em>v</em>₀²/Ω₀²) = ${formatSignificant(C, 3)} m ; <em>T</em>₀ = 2π/Ω₀ = ${formatSignificant(T0, 3)} s. Changer l’amplitude ne change pas la période.`;
    } else if (this.mode === "damped") {
      intro = "La solution est la somme de deux contributions, tracées en pointillés ; leur somme est la courbe rouge.";
      if (this.showRegimes) {
        this.comparison.forEach((curve, index) => {
          series.push({ xs: curve.ts, ys: curve.xs, color: COLORS.comparison[index], width: 3 });
          legend.push(solid(COLORS.comparison[index], COMPARISON_CURVES[index].label));
        });
      }
      const h = homogeneousSolution(p, p.x0, p.v0);
      const labels = contributionLabels(h.regime);
      series.push({ xs: ts, ys: ts.map(h.first), color: COLORS.first, dash: [6, 4], width: 1.6 });
      series.push({ xs: ts, ys: ts.map(h.second), color: COLORS.second, dash: [6, 4], width: 1.6 });
      legend.push(dashed(COLORS.first, labels[0]), dashed(COLORS.second, labels[1]));
      if (h.regime === "underdamped") {
        const upper = ts.map(h.envelope);
        series.push({ xs: ts, ys: upper, color: COLORS.envelope, dash: [2, 3], width: 1.2 });
        series.push({ xs: ts, ys: upper.map((value) => -value), color: COLORS.envelope, dash: [2, 3], width: 1.2 });
        legend.push(dashed(COLORS.envelope, "enveloppe ±<em>C</em>e<sup>−γ<em>t</em></sup>"));
        const T = (2 * Math.PI) / (c.omega as number);
        if (T <= this.duration) markers.push({ x: T, label: "T = 2π/ω", color: "#6f6b68" });
      }
      note = h.regime === "overdamped"
        ? "Le terme rapide disparaît d’abord ; le retour final vers l’équilibre est gouverné par le terme lent."
        : h.regime === "critical"
          ? "Régime critique : retour le plus rapide vers l’équilibre sans oscillation."
          : h.regime === "underdamped"
            ? "Oscillation de pseudo-pulsation ω = √(Ω₀² − γ²) < Ω₀, contenue dans une enveloppe qui décroît exponentiellement."
            : "Sans amortissement (<em>b</em> = 0), on retrouve l’oscillateur libre.";
    } else {
      intro = "La solution complète est la somme de la réponse libre <em>x</em><sub>h</sub>, qui dépend des conditions initiales, et de la réponse forcée <em>x</em><sub>F</sub>, entretenue par la force.";
      series.push({ xs: ts, ys: this.samples.map((sample) => sample.xh), color: COLORS.xh, dash: [6, 4], width: 1.6 });
      series.push({ xs: ts, ys: this.samples.map((sample) => sample.xF), color: COLORS.xF, dash: [6, 4], width: 1.6 });
      legend.push(dashed(COLORS.xh, "réponse libre <em>x</em><sub>h</sub>(<em>t</em>)"), dashed(COLORS.xF, "réponse forcée <em>x</em><sub>F</sub>(<em>t</em>)"));
      const end = transientEndTime(p);
      if (end !== null) {
        regions.push({ from: 0, to: end, color: "rgba(65, 61, 58, 0.07)", label: "régime transitoire", labelColor: "#6f6b68" });
        regions.push({ from: end, to: this.duration, color: "rgba(0, 116, 128, 0.07)", label: "régime permanent", labelColor: COLORS.Emec });
        note = `Fin du régime transitoire estimée à <em>t</em> ≈ ${formatSignificant(end, 3)} s : au-delà, |<em>x</em><sub>h</sub>| reste inférieur à 1 % de <em>C</em>${c.regime === "underdamped" ? ` (temps caractéristique 1/γ = ${formatSignificant(1 / c.gamma, 3)} s)` : ""}. La pulsation du régime permanent est celle de la force, ω<sub>e</sub>.`;
        if (end > this.duration) note += " Augmentez la durée tracée pour voir le régime permanent.";
      } else if (p.F0 === 0) {
        note = "Sans force (<em>F</em>₀ = 0), il ne reste que la réponse libre.";
      } else if (isUndampedResonance(p)) {
        note = "Sans amortissement et à la résonance exacte, <em>x</em><sub>F</sub> = <em>f</em>₀<em>t</em> sin(Ω₀<em>t</em>)/(2Ω₀) : pas de régime permanent borné.";
      } else {
        note = "Sans amortissement, la réponse libre ne s’éteint jamais : il n’y a pas de régime permanent.";
      }
    }
    // En régime amorti, la solution est tracée sous ses deux contributions pour qu’elles restent visibles.
    const solution: PlotSeries = { xs: ts, ys: this.samples.map((sample) => sample.x), color: COLORS.x, width: 2.4 };
    if (this.mode === "damped") series.splice(this.showRegimes ? this.comparison.length : 0, 0, solution);
    else series.push(solution);
    legend.unshift(solid(COLORS.x, this.mode === "forced" ? "<em>x</em> = <em>x</em><sub>h</sub> + <em>x</em><sub>F</sub>" : "<em>x</em>(<em>t</em>)"));

    this.xChart.render({
      xLabel: "t (s)",
      yLabel: "x (m)",
      xRange: [0, this.duration],
      series,
      markers,
      regions,
      cursorX: this.sweeping ? null : this.time,
      points: this.sweeping ? [] : [{ x: this.time, y: state.x, color: COLORS.x }],
    });
    this.role<HTMLElement>("x-intro").innerHTML = intro;
    this.role<HTMLElement>("x-legend").innerHTML = legend.join("");
    this.role<HTMLElement>("x-note").innerHTML = note;
  }

  private renderEnergyChart(c: OscillatorCharacteristics, state: OscillatorState): void {
    const ts = this.samples.map((sample) => sample.t);
    this.energyChart.render({
      xLabel: "t (s)",
      yLabel: "E (J)",
      xRange: [0, this.duration],
      series: [
        { xs: ts, ys: this.samples.map((sample) => sample.Ecin), color: COLORS.Ecin, width: 1.6 },
        { xs: ts, ys: this.samples.map((sample) => sample.Epot), color: COLORS.Epot, width: 1.6 },
        { xs: ts, ys: this.samples.map((sample) => sample.Emec), color: COLORS.Emec, width: 2.6 },
      ],
      cursorX: this.time,
      points: [{ x: this.time, y: state.Emec, color: COLORS.Emec }],
    });
    this.role<HTMLElement>("energy-note").innerHTML = c.gamma === 0
      ? "<em>E</em><sub>mec</sub> = ½<em>kC</em>² est conservée : l’énergie passe de la forme potentielle à la forme cinétique, deux fois par période."
      : `L’amortissement dissipe l’énergie : d<em>E</em><sub>mec</sub>/d<em>t</em> = −<em>b</em>${XD}² ≤ 0. La perte est nulle aux points de retournement, où ${XD} = 0.`;
  }

  private renderRegime(c: OscillatorCharacteristics): void {
    const p = this.parameters;
    const h = homogeneousSolution(p, p.x0, p.v0);
    const position = Math.min(100, (c.gamma / c.Omega0 / 3) * 100);
    let roots: string;
    if (c.regime === "undamped" || c.regime === "underdamped") {
      roots = `λ<sub>1,2</sub> = −γ ± iω = ${formatSignificant(-c.gamma, 3)} ± ${formatSignificant(c.omega as number, 3)}i s⁻¹`;
    } else if (c.regime === "critical") {
      roots = `racine double λ = −γ = ${formatSignificant(-c.gamma, 3)} s⁻¹`;
    } else {
      const r = overdampedRoots(p)!;
      roots = `λ<sub>lent</sub> = −γ + √(γ² − Ω₀²) = ${formatSignificant(r.slow, 3)} s⁻¹ ; λ<sub>rapide</sub> = −γ − √(γ² − Ω₀²) = ${formatSignificant(r.fast, 3)} s⁻¹`;
    }
    const comparison = c.regime === "critical" ? "=" : c.gamma < c.Omega0 ? "<" : ">";
    this.role<HTMLElement>("regime").innerHTML = `
      <div class="osc-gauge" aria-hidden="true">
        <div class="osc-gauge__bar"><span class="osc-gauge__critical"></span><span class="osc-gauge__marker" style="left:${position}%"></span></div>
        <div class="osc-gauge__labels"><span>sous-critique</span><span>surcritique</span></div>
        <div class="osc-gauge__ticks"><span>γ/Ω₀ = 0</span><span>1 (critique)</span><span>2</span><span>3</span></div>
      </div>
      <p class="osc-regime-verdict">γ = <em>b</em>/(2<em>m</em>) = <strong>${formatSignificant(c.gamma, 3)} s⁻¹</strong> ${comparison} Ω₀ = √(<em>k</em>/<em>m</em>) = <strong>${formatSignificant(c.Omega0, 3)} rad/s</strong> → <strong>${REGIME_LABELS[c.regime]}</strong></p>
      <div class="osc-equations">
        <div class="osc-equation osc-equation--main"><em>m</em>${XDD} + <em>b</em>${XD} + <em>kx</em> = 0 <span>⇔</span> ${XDD} + 2γ${XD} + Ω₀²<em>x</em> = 0</div>
        <div class="osc-equation">Équation caractéristique λ² + 2γλ + Ω₀² = 0, Δ = 4(γ² − Ω₀²) = ${formatSignificant(c.delta, 3)} s⁻²</div>
        <div class="osc-equation">${roots}</div>
        <div class="osc-equation">${solutionFormula(h.regime)}, avec <em>A</em> = ${formatSignificant(h.A, 3)} m et <em>B</em> = ${formatSignificant(h.B, 3)} ${h.regime === "critical" ? "m/s" : "m"}</div>
      </div>
      <p class="osc-reference">Polycopié · chapitre 6, section « Oscillateur amorti ». Les constantes <em>A</em> et <em>B</em> sont fixées par <em>x</em>₀ et <em>v</em>₀.</p>
    `;
  }

  private renderResonance(c: OscillatorCharacteristics): void {
    const p = this.parameters;
    const wMax = Math.max(2.5 * c.Omega0, 1.15 * p.omegaE, 1);
    const n = 500;
    const ws = Array.from({ length: n + 1 }, (_, index) => (index / n) * wMax);
    // Sans excitation, on trace la forme de la courbe pour F₀ = 1 N.
    const shape = p.F0 === 0 ? { ...p, F0: 1 } : p;
    const markers: PlotMarker[] = [{ x: c.Omega0, label: "Ω0", color: "#6f6b68" }];
    if (c.omegaA !== null && c.gamma > 0) markers.push({ x: c.omegaA, label: "ωA", color: COLORS.x });
    let note = p.F0 === 0 ? "F0 = 0 : courbe tracée pour F0 = 1 N" : undefined;
    const legend: string[] = [];

    if (this.resonanceMode === "amplitude") {
      const Cs = ws.map((w) => steadyAmplitude(shape, w));
      let yMax = Math.max(...Cs.filter(Number.isFinite)) * 1.1;
      if (c.gamma === 0) {
        // C → ∞ en Ω₀ : on borne l’axe pour garder la courbe lisible.
        yMax = Math.min(yMax, 12 * steadyAmplitude(shape, 0));
        note = "b = 0 : C → ∞ en ωe = Ω0";
      }
      this.resonanceChart.render({
        xLabel: "", yLabel: "C (m)", xRange: [0, wMax], yRange: [0, yMax],
        series: [{ xs: ws, ys: Cs, color: COLORS.x, width: 2.3 }],
        markers,
        points: [{ x: p.omegaE, y: Math.min(steadyAmplitude(shape), yMax), color: COLORS.x }],
        note,
      });
      legend.push(`<span style="--osc-color:${COLORS.x}"><i></i>amplitude <em>C</em>(ω<sub>e</sub>)</span>`);
    } else {
      const normalise = (values: number[]) => {
        const max = Math.max(...values.filter(Number.isFinite));
        return values.map((value) => (max > 0 ? value / max : 0));
      };
      const nC = normalise(ws.map((w) => steadyAmplitude(shape, w)));
      const nE = normalise(ws.map((w) => meanStoredEnergy(shape, w)));
      const nP = normalise(ws.map((w) => meanPower(shape, w)));
      markers[0] = { x: c.Omega0, label: "ωP = Ω0", color: COLORS.power };
      if (c.gamma > 0) markers.push({ x: omegaMaxStoredEnergy(p, wMax), label: "max ⟨Emec⟩", color: COLORS.stored });
      if (c.gamma === 0) note = "b = 0 : pas de régime permanent borné en Ω0";
      const index = Math.round((p.omegaE / wMax) * n);
      this.resonanceChart.render({
        xLabel: "", yLabel: "grandeur / maximum", xRange: [0, wMax], yRange: [0, 1.12],
        series: [
          { xs: ws, ys: nE, color: COLORS.stored, width: 1.8 },
          { xs: ws, ys: nP, color: COLORS.power, width: 1.8 },
          { xs: ws, ys: nC, color: COLORS.x, width: 2.3 },
        ],
        markers,
        points: index >= 0 && index <= n ? [{ x: p.omegaE, y: nC[index], color: COLORS.x }, { x: p.omegaE, y: nP[index], color: COLORS.power }] : [],
        note,
      });
      legend.push(
        `<span style="--osc-color:${COLORS.x}"><i></i>amplitude <em>C</em></span>`,
        `<span style="--osc-color:${COLORS.stored}"><i></i>énergie stockée ⟨<em>E</em><sub>mec</sub>⟩</span>`,
        `<span style="--osc-color:${COLORS.power}"><i></i>puissance reçue ⟨<em>P</em><sub>ext</sub>⟩ = ⟨<em>P</em><sub>diss</sub>⟩</span>`,
      );
    }
    legend.push(`<span style="--osc-color:${COLORS.Emec}"><i></i>déphasage φ(ω<sub>e</sub>)</span>`);
    this.role<HTMLElement>("resonance-legend").innerHTML = legend.join("");

    this.phaseChart.render({
      xLabel: "ωe (rad/s)", yLabel: "φ (rad)", xRange: [0, wMax],
      yRange: [-Math.PI * 1.08, Math.PI * 0.08],
      yTicks: [{ value: 0, label: "0" }, { value: -Math.PI / 2, label: "−π/2" }, { value: -Math.PI, label: "−π" }],
      series: [{ xs: ws, ys: ws.map((w) => steadyPhase(p, w)), color: COLORS.Emec, width: 2.1 }],
      markers: [{ x: c.Omega0, label: "", color: "#6f6b68" }],
      points: [{ x: p.omegaE, y: steadyPhase(p), color: COLORS.Emec }],
    });

    const sweepPossible = p.F0 > 0 && c.gamma > 0;
    this.role<HTMLButtonElement>("sweep").disabled = !sweepPossible && !this.sweeping;
    this.role<HTMLElement>("sweep-note").innerHTML = sweepPossible || this.sweeping
      ? "Le point courant suit ω<sub>e</sub>. Pendant le balayage, ω<sub>e</sub> varie lentement : on suppose le régime permanent atteint à chaque instant."
      : "Le balayage demande <em>F</em>₀ > 0 et <em>b</em> > 0 : sans amortissement, il n’y a pas de régime permanent borné à la résonance.";

    const noForce = p.F0 === 0;
    const resonance = isUndampedResonance(p);
    const phi = steadyPhase(p);
    const rows: Array<[string, string]> = [
      ["Pulsation propre Ω₀", `${formatSignificant(c.Omega0, 3)} rad/s`],
      ["Taux d’amortissement γ", `${formatSignificant(c.gamma, 3)} s⁻¹`],
      ["Facteur de qualité <em>Q</em> = Ω₀/(2γ)", formatSignificant(c.Q, 3)],
      ["Résonance d’amplitude ω<sub>A</sub>", c.omegaA === null ? "pas de pic (2γ² ≥ Ω₀²)" : `${formatSignificant(c.omegaA, 3)} rad/s`],
      ["Amplitude <em>C</em>", noForce ? "— (<em>F</em>₀ = 0)" : resonance ? "pas de régime permanent borné" : `${formatSignificant(steadyAmplitude(p), 3)} m`],
      ["Déphasage φ", noForce || resonance ? "—" : `${formatSignificant(phi, 3)} rad (${formatNumber((phi * 180) / Math.PI, 0)}°)`],
      ["Puissance moyenne reçue ⟨<em>P</em><sub>ext</sub>⟩", noForce ? "—" : c.gamma === 0 ? "— (<em>b</em> = 0)" : `${formatSignificant(meanPower(p), 3)} W`],
    ];
    this.role<HTMLElement>("characteristics").innerHTML = rows.map(([term, value]) => `<div><dt>${term}</dt><dd>${value}</dd></div>`).join("");
  }

  private renderEquations(c: OscillatorCharacteristics): void {
    const p = this.parameters;
    let html: string;
    if (this.mode === "free") {
      const C = Math.hypot(p.x0, p.v0 / c.Omega0);
      const phi = Math.atan2(-p.v0 / c.Omega0, p.x0);
      html = `
        <div class="osc-equation osc-equation--main"><em>m</em>${XDD} = −<em>kx</em> <span>⇔</span> ${XDD} + Ω₀²<em>x</em> = 0, Ω₀ = √(<em>k</em>/<em>m</em>) = ${formatSignificant(c.Omega0, 3)} rad/s</div>
        <div class="osc-equation"><em>x</em>(<em>t</em>) = <em>C</em> cos(Ω₀<em>t</em> + φ), <em>C</em> = ${formatSignificant(C, 3)} m, φ = ${formatSignificant(phi, 3)} rad</div>
        <div class="osc-equation"><em>T</em>₀ = 2π/Ω₀ = 2π√(<em>m</em>/<em>k</em>) = ${formatSignificant((2 * Math.PI) / c.Omega0, 3)} s</div>
        <div class="osc-equation"><em>E</em><sub>mec</sub> = ½<em>m</em>${XD}² + ½<em>kx</em>² = ½<em>kC</em>² = ${formatSignificant(0.5 * p.k * C * C, 3)} J = constante</div>
        <p class="osc-reference">Polycopié · chapitre 6, sections « Oscillateur harmonique libre » et « Énergie de l’oscillateur libre ».</p>
      `;
    } else {
      const forced = isUndampedResonance(p)
        ? `<em>x</em><sub>F</sub>(<em>t</em>) = <span class="osc-fraction"><span><em>f</em>₀</span><span>2Ω₀</span></span> <em>t</em> sin(Ω₀<em>t</em>) : l’enveloppe croît linéairement`
        : `<em>x</em><sub>F</sub>(<em>t</em>) = <em>C</em> cos(ω<sub>e</sub><em>t</em> + φ), <em>C</em> = <span class="osc-fraction"><span><em>f</em>₀</span><span>√((Ω₀² − ω<sub>e</sub>²)² + (2γω<sub>e</sub>)²)</span></span>, tan φ = −<span class="osc-fraction"><span>2γω<sub>e</sub></span><span>Ω₀² − ω<sub>e</sub>²</span></span>`;
      html = `
        <div class="osc-equation osc-equation--main"><em>m</em>${XDD} + <em>b</em>${XD} + <em>kx</em> = <em>F</em>₀ cos(ω<sub>e</sub><em>t</em>) <span>⇔</span> ${XDD} + 2γ${XD} + Ω₀²<em>x</em> = <em>f</em>₀ cos(ω<sub>e</sub><em>t</em>)</div>
        <div class="osc-equation"><em>x</em> = <em>x</em><sub>h</sub> + <em>x</em><sub>F</sub> ; ici <em>x</em><sub>h</sub> est en ${REGIME_LABELS[c.regime]}</div>
        <div class="osc-equation">${forced}</div>
        <div class="osc-equation">ω<sub>A</sub> = √(Ω₀² − 2γ²) pour l’amplitude maximale ; ω<sub>P</sub> = Ω₀ pour la puissance maximale ⟨<em>P</em><sub>ext</sub>⟩<sub>max</sub> = <em>F</em>₀²/(2<em>b</em>)</div>
        <div class="osc-equation"><span class="osc-fraction"><span>d<em>E</em><sub>mec</sub></span><span>d<em>t</em></span></span> = <em>F</em>(<em>t</em>)${XD} − <em>b</em>${XD}²</div>
        <p class="osc-reference">Polycopié · chapitre 6, sections « Pertes d’énergie de l’oscillateur amorti » et « Oscillateur forcé ».</p>
      `;
    }
    this.role<HTMLElement>("equations").innerHTML = html;
  }
}

function contributionLabels(regime: DampingRegime): [string, string] {
  if (regime === "critical") return ["<em>A</em>e<sup>−γ<em>t</em></sup>", "<em>Bt</em>e<sup>−γ<em>t</em></sup>"];
  if (regime === "overdamped") return ["<em>x</em><sub>lent</sub> = <em>A</em>e<sup>λ<sub>lent</sub><em>t</em></sup>", "<em>x</em><sub>rapide</sub> = <em>B</em>e<sup>λ<sub>rapide</sub><em>t</em></sup>"];
  return ["e<sup>−γ<em>t</em></sup><em>A</em> cos(ω<em>t</em>)", "e<sup>−γ<em>t</em></sup><em>B</em> sin(ω<em>t</em>)"];
}

function solutionFormula(regime: DampingRegime): string {
  if (regime === "critical") return "<em>x</em>(<em>t</em>) = (<em>A</em> + <em>Bt</em>)e<sup>−γ<em>t</em></sup>";
  if (regime === "overdamped") return "<em>x</em>(<em>t</em>) = <em>A</em>e<sup>λ<sub>lent</sub><em>t</em></sup> + <em>B</em>e<sup>λ<sub>rapide</sub><em>t</em></sup>";
  return "<em>x</em>(<em>t</em>) = e<sup>−γ<em>t</em></sup>[<em>A</em> cos(ω<em>t</em>) + <em>B</em> sin(ω<em>t</em>)]";
}

export function initOscillators(root: HTMLElement, options: { onSubviewChange?: (id: string) => void } = {}): OscillatorsController {
  const panelRoot = (tab: TabId) => root.querySelector<HTMLElement>(`[data-osc-panel="${tab}"]`)!;
  const panels: Record<TabId, OscillatorPanel> = {
    free: new OscillatorPanel(panelRoot("free"), "osc-free", "free", TAB_DEFAULTS.free.parameters, TAB_DEFAULTS.free.duration),
    damped: new OscillatorPanel(panelRoot("damped"), "osc-damped", "damped", TAB_DEFAULTS.damped.parameters, TAB_DEFAULTS.damped.duration),
    forced: new OscillatorPanel(panelRoot("forced"), "osc-forced", "forced", TAB_DEFAULTS.forced.parameters, TAB_DEFAULTS.forced.duration),
    examples: new OscillatorPanel(panelRoot("examples"), "osc-examples", "damped", OSCILLATOR_PRESETS[0].parameters, OSCILLATOR_PRESETS[0].duration),
  };
  let activeTab: TabId = "free";
  let activeExample: OscillatorPreset = OSCILLATOR_PRESETS[0];

  function showTab(tab: TabId): void {
    if (tab !== activeTab) panels[activeTab].pause();
    activeTab = tab;
    root.querySelectorAll<HTMLButtonElement>("[data-osc-tab]").forEach((button) => button.setAttribute("aria-selected", String(button.dataset.oscTab === tab)));
    for (const id of OSCILLATOR_TABS) panelRoot(id).hidden = id !== tab;
    panels[tab].render();
  }

  function showExample(preset: OscillatorPreset): void {
    activeExample = preset;
    root.querySelectorAll<HTMLButtonElement>("[data-osc-example]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.oscExample === preset.id)));
    const text = EXAMPLE_TEXTS[preset.id];
    root.querySelector<HTMLElement>('[data-osc-role="example-text"]')!.innerHTML = `
      <p class="osc-example-source">Polycopié · chapitre 6, ${preset.sources.length > 1 ? "encadrés" : "encadré"} ${preset.sources.map((source) => `« ${source} »`).join(" et ")}</p>
      <h2>${preset.title}</h2>
      <p>${text.situation}</p>
      <p class="osc-example-question"><strong>Question :</strong> ${text.question}</p>
      <h3>À observer dans la simulation ci-dessous</h3>
      <ul>${text.observe.map((item) => `<li>${item}</li>`).join("")}</ul>
    `;
    panels.examples.load(preset.view, preset.parameters, preset.duration, { showRegimes: preset.showRegimes, resonanceMode: preset.resonanceMode, scene: preset.scene });
  }

  function activeSubview(): string {
    return activeTab === "examples" ? activeExample.id : activeTab;
  }

  root.querySelectorAll<HTMLButtonElement>("[data-osc-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      showTab(button.dataset.oscTab as TabId);
      options.onSubviewChange?.(activeSubview());
    });
  });
  root.querySelectorAll<HTMLButtonElement>("[data-osc-example]").forEach((button) => {
    button.addEventListener("click", () => {
      showExample(presetById(button.dataset.oscExample as string)!);
      options.onSubviewChange?.(activeSubview());
    });
  });

  let resizeFrame = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => panels[activeTab].render());
  }).observe(root);

  let previousTimestamp: number | null = null;
  function animate(timestamp: number): void {
    const panel = panels[activeTab];
    if (panel.isAnimating) {
      if (previousTimestamp !== null) panel.tick(Math.min((timestamp - previousTimestamp) / 1000, 0.1), timestamp);
      previousTimestamp = timestamp;
    } else previousTimestamp = null;
    requestAnimationFrame(animate);
  }

  showExample(activeExample);
  showTab("free");
  requestAnimationFrame(animate);

  return {
    pause() {
      panels[activeTab].pause();
    },
    resize() {
      panels[activeTab].render();
    },
    selectSubview(id) {
      if ((OSCILLATOR_TABS as readonly string[]).includes(id)) {
        showTab(id as TabId);
        return;
      }
      const preset = presetById(id);
      if (!preset) return;
      if (preset.id !== activeExample.id) showExample(preset);
      showTab("examples");
    },
    activeSubview,
  };
}

/** Schéma masse–ressort–amortisseur, comme les figures du polycopié, ou animation propre à un exemple. */
class OscillatorScene {
  private readonly context: CanvasRenderingContext2D;

  private renderDoor(state: OscillatorState, xExtent: number, width: number, height: number): void {
    drawDoor(this.context, state, xExtent, width, height);
  }

  private renderSwing(state: OscillatorState, xExtent: number, p: OscillatorParameters, width: number, height: number): void {
    drawSwing(this.context, state, xExtent, p, width, height);
  }

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D indisponible");
    this.context = context;
  }

  render(state: OscillatorState, xExtent: number, p: OscillatorParameters, mode: PanelMode, kind: SceneKind = "spring"): void {
    const { width, height } = resizeCanvas(this.canvas, this.context, 280, 170);
    const ctx = this.context;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#fcfcfa";
    ctx.fillRect(0, 0, width, height);
    if (kind === "door") {
      this.renderDoor(state, xExtent, width, height);
      return;
    }
    if (kind === "swing") {
      this.renderSwing(state, xExtent, p, width, height);
      return;
    }

    const wallX = 28;
    const massSize = Math.min(64, height * 0.36);
    const equilibrium = wallX + (width - wallX) * 0.5;
    const travel = (width - wallX) * 0.5 - massSize * 0.5 - 18;
    const massCenter = equilibrium + Math.max(-travel, Math.min(travel, state.x * (travel / xExtent)));
    const groundY = height * 0.66;
    const massTop = groundY - massSize;
    const showDamper = mode !== "free";
    const springY = showDamper ? massTop + massSize * 0.3 : massTop + massSize * 0.5;
    const damperY = massTop + massSize * 0.74;
    const massLeft = massCenter - massSize / 2;

    // Sol et mur.
    ctx.strokeStyle = "#413d3a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(wallX, groundY);
    ctx.lineTo(width - 10, groundY);
    ctx.moveTo(wallX, groundY);
    ctx.lineTo(wallX, massTop - 16);
    ctx.stroke();
    ctx.strokeStyle = "#b7b3ae";
    ctx.lineWidth = 1;
    for (let y = massTop - 12; y < groundY; y += 10) {
      ctx.beginPath();
      ctx.moveTo(wallX, y);
      ctx.lineTo(wallX - 9, y + 8);
      ctx.stroke();
    }

    // Position d’équilibre.
    ctx.strokeStyle = "#9a9896";
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(equilibrium, massTop - 20);
    ctx.lineTo(equilibrium, groundY + 26);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#6f6b68";
    ctx.font = `11px ${CANVAS_MATH_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText("équilibre", equilibrium, massTop - 22);

    // Ressort de raideur k.
    const coils = 12;
    const lead = 10;
    const coilLength = (massLeft - wallX - 2 * lead) / coils;
    ctx.strokeStyle = "#413d3a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wallX, springY);
    ctx.lineTo(wallX + lead, springY);
    for (let index = 0; index < coils; index += 1) {
      ctx.lineTo(wallX + lead + (index + 0.5) * coilLength, springY + (index % 2 === 0 ? -8 : 8));
    }
    ctx.lineTo(massLeft - lead, springY);
    ctx.lineTo(massLeft, springY);
    ctx.stroke();
    ctx.fillStyle = "#413d3a";
    ctx.font = `italic 13px ${CANVAS_MATH_FONT}`;
    ctx.textBaseline = "bottom";
    ctx.fillText("k", (wallX + massLeft) / 2, springY - 10);

    // Amortisseur de coefficient b, grisé lorsque b = 0.
    if (showDamper) {
      const color = p.b > 0 ? "#413d3a" : "#c9c5c0";
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      const cylinderLeft = wallX + 24;
      const cylinderRight = Math.max(cylinderLeft + 30, Math.min(cylinderLeft + 70, massLeft - 30));
      const pistonX = Math.max(cylinderLeft + 6, Math.min(cylinderRight - 4, massLeft - 30));
      ctx.beginPath();
      ctx.moveTo(wallX, damperY);
      ctx.lineTo(cylinderLeft, damperY);
      ctx.moveTo(cylinderLeft, damperY - 8);
      ctx.lineTo(cylinderRight, damperY - 8);
      ctx.moveTo(cylinderLeft, damperY + 8);
      ctx.lineTo(cylinderRight, damperY + 8);
      ctx.moveTo(cylinderLeft, damperY - 8);
      ctx.lineTo(cylinderLeft, damperY + 8);
      ctx.moveTo(pistonX, damperY - 6);
      ctx.lineTo(pistonX, damperY + 6);
      ctx.moveTo(pistonX, damperY);
      ctx.lineTo(massLeft, damperY);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = `italic 12px ${CANVAS_MATH_FONT}`;
      ctx.textBaseline = "middle";
      if (pistonX - cylinderLeft > 14) ctx.fillText("b", (cylinderLeft + pistonX) / 2, damperY);
      else ctx.fillText("b", cylinderLeft - 10, damperY - 12);
    }

    // Masse.
    ctx.fillStyle = "#e6eefa";
    ctx.strokeStyle = "#4166b0";
    ctx.lineWidth = 2.5;
    ctx.fillRect(massLeft, massTop, massSize, massSize);
    ctx.strokeRect(massLeft, massTop, massSize, massSize);
    ctx.fillStyle = "#1f3f7a";
    ctx.font = `italic 15px ${CANVAS_MATH_FONT}`;
    ctx.textBaseline = "middle";
    ctx.fillText("m", massCenter, massTop + massSize / 2);

    // Déplacement x depuis l’équilibre.
    const arrowY = groundY + 16;
    drawArrow(ctx, equilibrium, arrowY, massCenter, arrowY, COLORS.x, 2.5);
    ctx.fillStyle = COLORS.x;
    ctx.font = `12px ${CANVAS_MATH_FONT}`;
    ctx.textBaseline = "top";
    ctx.fillText(`x = ${formatSignificant(state.x, 3)} m`, Math.max(60, Math.min(width - 60, massCenter)), arrowY + 8);

    // Force extérieure F(t) = F₀ cos(ω_e t), longueur proportionnelle à F.
    if (mode === "forced" && p.F0 > 0) {
      const length = (state.F / PARAMETERS.F0.max) * 70 + Math.sign(state.F) * 8;
      const forceY = massTop - 8;
      if (Math.abs(state.F) > 1e-6) drawArrow(ctx, massCenter, forceY, massCenter + length, forceY, COLORS.force, 3);
      ctx.fillStyle = COLORS.force;
      ctx.font = `12px ${CANVAS_MATH_FONT}`;
      ctx.textBaseline = "bottom";
      ctx.fillText("Fe", massCenter + length + Math.sign(length || 1) * 12, forceY + 4);
    }
  }
}

/** Angle maximal dessiné pour la porte et la balançoire : l’angle est proportionnel à x. */
const DOOR_MAX_ANGLE = (75 * Math.PI) / 180;
const SWING_MAX_ANGLE = (32 * Math.PI) / 180;

/** Porte vue de dessus : l’angle d’ouverture θ joue le rôle de x (ferme-porte, I θ̈ + b θ̇ + κ θ = 0). */
function drawDoor(ctx: CanvasRenderingContext2D, state: OscillatorState, xExtent: number, width: number, height: number): void {
  const length = Math.min(width * 0.42, height * 0.72);
  const hingeX = Math.max(40, width / 2 - length / 2);
  const hingeY = height * 0.8;
  const theta = Math.max(-1.35, Math.min(1.35, (state.x / xExtent) * DOOR_MAX_ANGLE));

  // Mur percé de l’ouverture de la porte.
  ctx.strokeStyle = "#413d3a";
  ctx.lineWidth = 6;
  ctx.lineCap = "butt";
  ctx.beginPath();
  ctx.moveTo(8, hingeY);
  ctx.lineTo(hingeX - 4, hingeY);
  ctx.moveTo(hingeX + length + 6, hingeY);
  ctx.lineTo(width - 8, hingeY);
  ctx.stroke();
  ctx.fillStyle = "#6f6b68";
  ctx.font = `11px ${CANVAS_MATH_FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("mur (vue de dessus)", 10, hingeY + 8);

  // Position fermée et arc de débattement.
  ctx.strokeStyle = "#9a9896";
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(hingeX, hingeY);
  ctx.lineTo(hingeX + length, hingeY);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hingeX, hingeY, length, -DOOR_MAX_ANGLE - 0.1, DOOR_MAX_ANGLE * 0.6);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText("fermée", hingeX + length, hingeY - 4);

  // Angle θ.
  const tipX = hingeX + length * Math.cos(theta);
  const tipY = hingeY - length * Math.sin(theta);
  if (Math.abs(theta) > 0.03) {
    ctx.strokeStyle = COLORS.x;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hingeX, hingeY, length * 0.32, theta > 0 ? -theta : 0, theta > 0 ? 0 : -theta);
    ctx.stroke();
    ctx.fillStyle = COLORS.x;
    ctx.font = `italic 13px ${CANVAS_MATH_FONT}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("θ", hingeX + length * 0.36 * Math.cos(theta / 2), hingeY - length * 0.36 * Math.sin(theta / 2));
  }

  // Battant de la porte.
  ctx.strokeStyle = "#8a6b22";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(hingeX, hingeY);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.strokeStyle = "#c8a45a";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(hingeX, hingeY);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  // Ferme-porte : bras fixé au mur et au battant.
  const armX = hingeX + length * 0.22 * Math.cos(theta);
  const armY = hingeY - length * 0.22 * Math.sin(theta);
  ctx.strokeStyle = "#4166b0";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hingeX + length * 0.3, hingeY - 6);
  ctx.lineTo((hingeX + length * 0.3 + armX) / 2, Math.min(hingeY - 6, armY) - 10);
  ctx.lineTo(armX, armY);
  ctx.stroke();
  ctx.fillStyle = "#4166b0";
  ctx.fillRect(hingeX + length * 0.3 - 12, hingeY - 12, 24, 8);
  ctx.fillStyle = "#413d3a";
  ctx.beginPath();
  ctx.arc(hingeX, hingeY, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `11px ${CANVAS_MATH_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#6f6b68";
  ctx.fillText("gonds", hingeX, hingeY + 8);
  ctx.fillStyle = "#4166b0";
  ctx.textAlign = "left";
  ctx.fillText("ferme-porte", hingeX + length * 0.3 - 12, hingeY + 8);

  ctx.fillStyle = COLORS.x;
  ctx.font = `12px ${CANVAS_MATH_FONT}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText(`θ = ${formatNumber((theta * 180) / Math.PI, 0)}° (proportionnel à x)`, width - 10, 8);
  if (theta < -0.03) {
    ctx.fillStyle = "#b51f1f";
    ctx.textAlign = "left";
    ctx.fillText("la porte dépasse la position fermée", 10, 8);
  }
}

/** Balançoire vue de face : l’angle est proportionnel à x ; la flèche orange est la poussée F(t). */
function drawSwing(ctx: CanvasRenderingContext2D, state: OscillatorState, xExtent: number, p: OscillatorParameters, width: number, height: number): void {
  const pivotX = width / 2;
  const pivotY = 22;
  const rope = height - 62;
  const theta = Math.max(-1.2, Math.min(1.2, (state.x / xExtent) * SWING_MAX_ANGLE));

  // Portique.
  ctx.strokeStyle = "#413d3a";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(pivotX - rope * 0.7, pivotY);
  ctx.lineTo(pivotX + rope * 0.7, pivotY);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pivotX - rope * 0.7, pivotY);
  ctx.lineTo(pivotX - rope * 0.95, height - 10);
  ctx.moveTo(pivotX + rope * 0.7, pivotY);
  ctx.lineTo(pivotX + rope * 0.95, height - 10);
  ctx.stroke();

  // Verticale d’équilibre et arc de trajectoire.
  ctx.strokeStyle = "#9a9896";
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(pivotX, pivotY);
  ctx.lineTo(pivotX, pivotY + rope + 16);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pivotX, pivotY, rope, Math.PI / 2 - SWING_MAX_ANGLE - 0.08, Math.PI / 2 + SWING_MAX_ANGLE + 0.08);
  ctx.stroke();
  ctx.setLineDash([]);

  // Cordes et siège.
  const seatX = pivotX + rope * Math.sin(theta);
  const seatY = pivotY + rope * Math.cos(theta);
  ctx.strokeStyle = "#6f6b68";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pivotX, pivotY);
  ctx.lineTo(seatX, seatY);
  ctx.stroke();
  ctx.save();
  ctx.translate(seatX, seatY);
  ctx.rotate(-theta);
  ctx.fillStyle = "#8a6b22";
  ctx.fillRect(-22, -3, 44, 7);
  // Enfant stylisé.
  ctx.strokeStyle = "#4166b0";
  ctx.fillStyle = "#4166b0";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.lineTo(0, -26);
  ctx.moveTo(0, -3);
  ctx.lineTo(12, 10);
  ctx.moveTo(0, -18);
  ctx.lineTo(-7, -36);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -33, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Poussée F(t), tangente à la trajectoire.
  if (p.F0 > 0 && Math.abs(state.F) > 1e-9) {
    const length = (state.F / p.F0) * 46;
    const ux = Math.cos(theta);
    const uy = -Math.sin(theta);
    const startX = seatX + ux * Math.sign(length) * 26;
    const startY = seatY + uy * Math.sign(length) * 26 + 2;
    drawArrow(ctx, startX, startY, startX + ux * length, startY + uy * length, COLORS.force, 3.5);
    ctx.fillStyle = COLORS.force;
    ctx.font = `12px ${CANVAS_MATH_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("Fe", startX + ux * length, startY + uy * length + 6);
  }
  ctx.fillStyle = COLORS.x;
  ctx.font = `12px ${CANVAS_MATH_FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(`x = ${formatSignificant(state.x, 3)} m`, 10, height - 20);
}

/** Diagramme énergétique : parabole E_pot(x) = ½kx², niveau E_mec, barres E_pot et E_cin à la position x(t). */
class EnergyDiagram {
  private readonly context: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D indisponible");
    this.context = context;
  }

  render(state: OscillatorState, xExtent: number, p: OscillatorParameters, initialEmec: number): void {
    const { width, height } = resizeCanvas(this.canvas, this.context, 260, 220);
    const ctx = this.context;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    const padding = { top: 26, right: 18, bottom: 34, left: 18 };
    const plotWidth = width - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;
    const eMax = Math.max(0.5 * p.k * xExtent * xExtent, state.Emec, initialEmec, 1e-9) * 1.08;
    const px = (x: number) => padding.left + ((x + xExtent) / (2 * xExtent)) * plotWidth;
    const py = (energy: number) => padding.top + (1 - energy / eMax) * plotHeight;
    const centerX = px(0);
    const axisY = py(0);

    drawArrow(ctx, padding.left, axisY, width - padding.right + 6, axisY, "#413d3a", 1.4);
    drawArrow(ctx, centerX, axisY + 4, centerX, padding.top - 12, "#413d3a", 1.4);
    ctx.fillStyle = "#413d3a";
    ctx.font = `italic 13px ${CANVAS_MATH_FONT}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillText("x", width - padding.right + 4, axisY + 4);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("E", centerX + 6, padding.top - 12);

    // Parabole E_pot(x) = ½kx².
    ctx.strokeStyle = COLORS.Epot;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let index = 0; index <= 160; index += 1) {
      const x = -xExtent + (2 * xExtent * index) / 160;
      if (index === 0) ctx.moveTo(px(x), py(0.5 * p.k * x * x));
      else ctx.lineTo(px(x), py(0.5 * p.k * x * x));
    }
    ctx.stroke();
    ctx.fillStyle = COLORS.Epot;
    ctx.font = `12px ${CANVAS_MATH_FONT}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    const labelPosition = -0.62 * xExtent;
    ctx.fillText("Epot(x) = ½kx²", px(labelPosition) + 10, py(0.5 * p.k * labelPosition * labelPosition));

    // Rappel de E_mec(0) lorsque l’énergie n’est pas conservée.
    if (Math.abs(initialEmec - state.Emec) > 1e-6 * Math.max(initialEmec, 1e-12)) {
      ctx.strokeStyle = "#b7b3ae";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(padding.left, py(initialEmec));
      ctx.lineTo(width - padding.right, py(initialEmec));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Niveau E_mec et points de retournement ±√(2E_mec/k).
    const levelY = py(state.Emec);
    ctx.strokeStyle = COLORS.Emec;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.moveTo(padding.left, levelY);
    ctx.lineTo(width - padding.right, levelY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    const levelLabel = `Emec = ${formatSignificant(state.Emec, 3)} J`;
    const levelLabelWidth = ctx.measureText(levelLabel).width;
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.fillRect(width - padding.right - levelLabelWidth - 3, levelY - 18, levelLabelWidth + 6, 15);
    ctx.fillStyle = COLORS.Emec;
    ctx.fillText(levelLabel, width - padding.right, levelY - 3);
    const turning = Math.sqrt((2 * state.Emec) / p.k);
    if (turning < xExtent) {
      for (const sign of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(px(sign * turning), levelY, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Barres E_pot puis E_cin à la position x(t).
    const xPixel = px(Math.max(-xExtent, Math.min(xExtent, state.x)));
    const epotY = py(state.Epot);
    ctx.strokeStyle = "rgba(65, 61, 58, 0.25)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(xPixel, axisY);
    ctx.lineTo(xPixel, padding.top);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineCap = "butt";
    ctx.lineWidth = 7;
    ctx.strokeStyle = COLORS.Epot;
    ctx.beginPath();
    ctx.moveTo(xPixel, axisY);
    ctx.lineTo(xPixel, epotY);
    ctx.stroke();
    ctx.strokeStyle = COLORS.Ecin;
    ctx.beginPath();
    ctx.moveTo(xPixel, epotY);
    ctx.lineTo(xPixel, levelY);
    ctx.stroke();
    ctx.lineCap = "round";
    ctx.fillStyle = COLORS.Epot;
    ctx.beginPath();
    ctx.arc(xPixel, epotY, 4, 0, Math.PI * 2);
    ctx.fill();

    const labelOnLeft = xPixel > padding.left + plotWidth * 0.62;
    ctx.font = `12px ${CANVAS_MATH_FONT}`;
    ctx.textAlign = labelOnLeft ? "right" : "left";
    ctx.textBaseline = "middle";
    const labelX = xPixel + (labelOnLeft ? -9 : 9);
    if (axisY - epotY > 14) {
      ctx.fillStyle = COLORS.Epot;
      ctx.fillText("Epot", labelX, (axisY + epotY) / 2);
    }
    if (epotY - levelY > 14) {
      ctx.fillStyle = COLORS.Ecin;
      ctx.fillText("Ecin", labelX, (epotY + levelY) / 2);
    }
    ctx.fillStyle = COLORS.x;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("x(t)", xPixel, axisY + 6);
  }
}

function drawArrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width: number): void {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 1) return;
  const ux = (x2 - x1) / length;
  const uy = (y2 - y1) / length;
  const head = Math.min(9, length * 0.5);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - ux * head * 0.7, y2 - uy * head * 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ux * head - uy * head * 0.55, y2 - uy * head + ux * head * 0.55);
  ctx.lineTo(x2 - ux * head + uy * head * 0.55, y2 - uy * head - ux * head * 0.55);
  ctx.closePath();
  ctx.fill();
}
