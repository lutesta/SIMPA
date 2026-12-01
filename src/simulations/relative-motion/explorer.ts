import {
  RELATIVE_MOTION_SCENARIOS,
  computeRelativeMotion,
  magnitude,
  rotate,
  sampleScenario,
  scenarioById,
  type AccelerationTerms,
  type MotionState,
  type PhysicsResult,
  type RelativeMotionScenario,
  type Vec2,
} from "./model";

type TermKey = "relative" | "origin" | "coriolis" | "euler" | "rotational";
type ViewMode = "laboratory" | "mobile";
type GuessDirection = "up" | "right" | "down" | "left" | "zero";

const EPSILON = 1e-8;

const TERM_DEFINITIONS: Array<{ key: TermKey; label: string; symbol: string; canvasLabel: string; color: string }> = [
  // Libellés repris du polycopié, chap. « Mouvement relatif », section « Lecture des différents termes ».
  { key: "relative", label: "Accélération relative", symbol: "a⃗<sub>rel</sub>", canvasLabel: "a⃗rel", color: "#007480" },
  { key: "origin", label: "Translation de l’origine", symbol: "a⃗<sub>R</sub>(O′)", canvasLabel: "a⃗R(O′)", color: "#8a6b22" },
  { key: "coriolis", label: "Terme de Coriolis", symbol: "2 ω⃗ × v⃗<sub>rel</sub>", canvasLabel: "Coriolis", color: "#ff0000" },
  { key: "euler", label: "Rotation non uniforme", symbol: "<span class=\"overdot\">ω⃗</span> × <span class=\"overarrow\">O′P</span>", canvasLabel: "non unif.", color: "#b51f1f" },
  { key: "rotational", label: "Entraînement centripète", symbol: "ω⃗ × (ω⃗ × <span class=\"overarrow\">O′P</span>)", canvasLabel: "centrip.", color: "#00a79f" },
];

const format = (value: number, digits = 2): string => {
  const normalized = Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value;
  return normalized.toFixed(digits).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1").replace("-", "−");
};

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

export function relativeMotionMarkup(): string {
  return `
    <main id="relative-motion-view" class="shell shell--relative" hidden>
      <header class="topbar relative-topbar">
        <div class="course-mark" aria-label="Simulation de mouvement relatif">
          <span class="course-mark__signal" aria-hidden="true"></span>
          <span>MÉCANIQUE · CINÉMATIQUE DES RÉFÉRENTIELS</span>
        </div>
        <div class="heading">
          <div>
            <p class="eyebrow">Laboratoire 2D</p>
            <h1>Mouvement relatif</h1>
          </div>
          <p class="heading__intro">Comparez simultanément le laboratoire R et le repère mobile R′, puis construisez chaque terme de l’accélération absolue.</p>
        </div>
      </header>

      <div class="relative-layout">
        <aside class="relative-controls-card" aria-label="Paramètres du mouvement relatif">
          <div class="panel-heading">
            <div><span class="step-label">01</span><h2>Choisir une situation</h2></div>
            <button id="relative-reset-scenario" class="text-button" type="button">Réinitialiser</button>
          </div>
          <label class="relative-select-label" for="relative-scenario">Scénario pédagogique</label>
          <select id="relative-scenario" class="relative-select">
            ${RELATIVE_MOTION_SCENARIOS.map((scenario) => `<option value="${scenario.id}"${scenario.id === "radial-coriolis" ? " selected" : ""}>${scenario.shortTitle}</option>`).join("")}
          </select>
          <div class="relative-scenario-meta">
            <strong id="relative-scenario-title"></strong>
            <p id="relative-scenario-description"></p>
            <span id="relative-learning-goal"></span>
          </div>
          <div id="relative-parameters" class="parameter-controls relative-parameters"></div>

          <div class="relative-transport" role="group" aria-label="Contrôles temporels">
            <button id="relative-step-back" type="button" aria-label="Reculer d’un pas">−Δt</button>
            <button id="relative-play" class="button button--primary" type="button"><span aria-hidden="true">▶</span><span>Lecture</span></button>
            <button id="relative-step-forward" type="button" aria-label="Avancer d’un pas">+Δt</button>
            <button id="relative-time-reset" type="button" aria-label="Revenir au début">↺</button>
          </div>
          <div class="relative-speed-control">
            <label for="relative-speed">Vitesse</label>
            <select id="relative-speed">
              <option value="0.25">×0.25</option><option value="0.5">×0.5</option>
              <option value="1" selected>×1</option><option value="2">×2</option><option value="4">×4</option>
            </select>
          </div>
        </aside>

        <section class="relative-workspace">
          <section class="relative-views-card">
            <div class="relative-section-heading">
              <div><span class="step-label">02</span><div><h2>Observer depuis deux référentiels</h2><p>Les deux vues représentent exactement le même événement au même instant.</p></div></div>
              <div class="relative-time-display"><span>t</span><strong id="relative-time">0.00</strong><span>s</span></div>
            </div>
            <div class="relative-reference-legend" aria-label="Objets de référence">
              <span><i aria-hidden="true">🌳</i> fixe dans le laboratoire R</span>
              <span><i aria-hidden="true">⚑</i> fixe dans le repère mobile R′</span>
              <small>Chaque objet paraît se déplacer dans l’autre référentiel.</small>
            </div>
            <div class="relative-canvases">
              <figure class="relative-canvas-panel">
                <figcaption><strong>Référentiel du laboratoire R</strong><span>Axes x, y fixes</span></figcaption>
                <canvas id="relative-lab-canvas" class="relative-canvas" aria-label="Vue depuis le référentiel du laboratoire"></canvas>
              </figure>
              <figure class="relative-canvas-panel">
                <figcaption><strong>Référentiel mobile R′</strong><span>Axes x′, y′ fixes à l’écran</span></figcaption>
                <canvas id="relative-mobile-canvas" class="relative-canvas" aria-label="Vue depuis le référentiel mobile"></canvas>
              </figure>
            </div>
            <div class="relative-timeline">
              <span>0 s</span>
              <input id="relative-time-range" type="range" min="0" max="7" step="0.01" value="0" aria-label="Temps de la simulation" />
              <span id="relative-duration">7 s</span>
            </div>
            <div class="relative-live-values" aria-live="polite">
              <span>θ = <strong id="relative-theta">0°</strong></span>
              <span>ω = <strong id="relative-omega">0 rad/s</strong></span>
              <span>|v⃗<sub>rel</sub>| = <strong id="relative-vrel">0 m/s</strong></span>
              <span>|a⃗<sub>abs</sub>| = <strong id="relative-atotal">0 m/s²</strong></span>
            </div>
          </section>

          <div class="relative-analysis-grid">
            <section class="relative-vectors-card">
              <div class="panel-heading"><div><span class="step-label">03</span><h2>Décomposer l’accélération</h2></div></div>
              <div id="relative-term-switches" class="relative-term-switches">
                ${TERM_DEFINITIONS.map((term) => `
                  <label style="--term-color:${term.color}"><input type="checkbox" data-relative-term="${term.key}" checked /><span></span>${term.label}</label>
                `).join("")}
              </div>
              <label class="relative-construction-toggle"><input id="relative-construct-sum" type="checkbox" /> <span>Construire la somme bout à bout</span></label>
              <div class="relative-terms-table-wrap">
                <table class="relative-terms-table">
                  <thead><tr><th>Terme</th><th>Norme</th><th>Pourquoi est-il nul ?</th></tr></thead>
                  <tbody id="relative-terms-body"></tbody>
                </table>
              </div>
            </section>

            <aside class="relative-equations-card">
              <div class="panel-heading">
                <div><span class="step-label">04</span><h2>Relier aux équations</h2></div>
                <div class="relative-equation-mode" role="group" aria-label="Niveau de détail">
                  <button type="button" data-equation-mode="compact">Compact</button>
                  <button type="button" data-equation-mode="developed" aria-pressed="true">Développé</button>
                </div>
              </div>
              <div id="relative-equations" class="relative-equations"></div>
              <div class="relative-notation-note"><strong>Convention</strong><span>ω⃗ × (ω⃗ × <span class="overarrow">O′P</span>) est le terme d’entraînement centripète, dirigé vers l’axe lorsque ω ≠ 0.</span></div>
            </aside>
          </div>

          <section class="relative-prediction-card">
            <div class="relative-prediction-heading">
              <div><span class="step-label">05</span><div><h2>Prédire avant d’afficher</h2><p>Arrêtez le temps et choisissez la direction de l’accélération de Coriolis dans R′.</p></div></div>
              <button id="relative-prediction-toggle" class="button button--secondary" type="button" aria-pressed="false">Activer le mode prédiction</button>
            </div>
            <div id="relative-prediction-content" class="relative-prediction-content" hidden>
              <div class="relative-prediction-givens">
                <span>ω⃗ : <strong id="relative-omega-direction">⊙</strong></span>
                <span>v⃗<sub>rel</sub> : <strong id="relative-vrel-direction">→</strong></span>
              </div>
              <div class="relative-direction-pad" role="group" aria-label="Direction prédite de l’accélération de Coriolis">
                <button type="button" data-guess="up" aria-label="Vers le haut">↑</button>
                <button type="button" data-guess="left" aria-label="Vers la gauche">←</button>
                <button type="button" data-guess="zero" aria-label="Accélération nulle">0</button>
                <button type="button" data-guess="right" aria-label="Vers la droite">→</button>
                <button type="button" data-guess="down" aria-label="Vers le bas">↓</button>
              </div>
              <p id="relative-prediction-feedback" class="relative-prediction-feedback">Le vecteur rouge reste masqué jusqu’à votre réponse.</p>
            </div>
          </section>
        </section>
      </div>
    </main>
  `;
}

interface CanvasSnapshot {
  scenario: RelativeMotionScenario;
  time: number;
  state: MotionState;
  result: PhysicsResult;
  samples: ReturnType<typeof sampleScenario>;
  selectedTerms: Set<TermKey>;
  constructSum: boolean;
  hideCoriolis: boolean;
}

const INERTIAL_REFERENCE: Vec2 = { x: -2.25, y: -1.75 };
const MOBILE_REFERENCE: Vec2 = { x: -1.55, y: -1.35 };

function inertialReferenceInMobileFrame(state: MotionState): Vec2 {
  return rotate({
    x: INERTIAL_REFERENCE.x - state.frame.origin.x,
    y: INERTIAL_REFERENCE.y - state.frame.origin.y,
  }, -state.frame.theta);
}

function mobileReferenceInLaboratory(state: MotionState): Vec2 {
  const rotated = rotate(MOBILE_REFERENCE, state.frame.theta);
  return {
    x: state.frame.origin.x + rotated.x,
    y: state.frame.origin.y + rotated.y,
  };
}

class RelativeMotionCanvas {
  private readonly context: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly mode: ViewMode) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D indisponible");
    this.context = context;
  }

  private resize(): void {
    const bounds = this.canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(320, Math.round(bounds.width));
    const height = Math.max(300, Math.round(bounds.height));
    if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio)) {
      this.canvas.width = Math.round(width * ratio);
      this.canvas.height = Math.round(height * ratio);
    }
    this.width = width;
    this.height = height;
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  render(snapshot: CanvasSnapshot): void {
    this.resize();
    const ctx = this.context;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.fillStyle = "#fcfcfa";
    ctx.fillRect(0, 0, this.width, this.height);

    const points = snapshot.samples.flatMap((sample) => this.mode === "laboratory"
      ? [sample.state.frame.origin, sample.result.absolutePosition, INERTIAL_REFERENCE, mobileReferenceInLaboratory(sample.state)]
      : [{ x: 0, y: 0 }, sample.state.particle.position, MOBILE_REFERENCE, inertialReferenceInMobileFrame(sample.state)]);
    const maxExtent = Math.max(2.5, ...points.map((point) => Math.max(Math.abs(point.x), Math.abs(point.y)))) + 0.65;
    const worldScale = Math.min((this.width - 64) / (2 * maxExtent), (this.height - 58) / (2 * maxExtent));
    const center = { x: this.width / 2, y: this.height / 2 + 8 };
    const project = (point: Vec2): Vec2 => ({ x: center.x + point.x * worldScale, y: center.y - point.y * worldScale });
    const displayedPosition = this.mode === "laboratory" ? snapshot.result.absolutePosition : snapshot.state.particle.position;
    const displayedOrigin = this.mode === "laboratory" ? snapshot.state.frame.origin : { x: 0, y: 0 };
    const particleScreen = project(displayedPosition);
    const originScreen = project(displayedOrigin);
    const inertialReference = this.mode === "laboratory" ? INERTIAL_REFERENCE : inertialReferenceInMobileFrame(snapshot.state);
    const mobileReference = this.mode === "laboratory" ? mobileReferenceInLaboratory(snapshot.state) : MOBILE_REFERENCE;

    this.drawGrid(project, maxExtent);
    if (this.mode === "laboratory") {
      this.drawAxes(project({ x: 0, y: 0 }), 0, worldScale, "x", "y", "#5b5957", "#5b5957");
      this.drawAxes(originScreen, snapshot.state.frame.theta, worldScale, "x′", "y′", "#ff0000", "#00a79f");
    } else {
      this.drawAxes(originScreen, 0, worldScale, "x′", "y′", "#ff0000", "#00a79f");
    }

    const hasRotation = Math.abs(snapshot.state.frame.omega) > EPSILON || Math.abs(snapshot.state.frame.alpha) > EPSILON;
    if (hasRotation) {
      const radius = magnitude(snapshot.state.particle.position) * worldScale;
      ctx.beginPath();
      ctx.arc(originScreen.x, originScreen.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(202, 199, 199, 0.12)";
      ctx.fill();
      ctx.strokeStyle = "rgba(111, 107, 104, 0.25)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    this.drawReferenceTrajectory(snapshot, project);
    this.drawTrajectory(snapshot, project);

    this.drawReferenceObject(project(inertialReference), "🌳", "fixe dans R", "#6d7f39");
    this.drawReferenceObject(project(mobileReference), "⚑", "fixe dans R′", "#8f4c92");

    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = "rgba(65, 61, 58, 0.45)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(originScreen.x, originScreen.y);
    ctx.lineTo(particleScreen.x, particleScreen.y);
    ctx.stroke();
    ctx.restore();

    this.drawPoint(originScreen, 4, "#413d3a", "O′", -12, 18);
    this.drawPoint(particleScreen, 6, "#ff0000", "P", 10, -9);

    const velocity = this.mode === "laboratory"
      ? snapshot.result.absoluteVelocity
      : snapshot.state.particle.velocity;
    this.drawScaledArrow(particleScreen, velocity, 40, this.mode === "laboratory" ? "v⃗abs" : "v⃗rel", "#295f9e", 2);

    const terms = this.mode === "laboratory" ? snapshot.result.terms : snapshot.result.termsInMobileFrame;
    this.drawAccelerationTerms(particleScreen, terms, snapshot.selectedTerms, snapshot.constructSum, snapshot.hideCoriolis);

    ctx.fillStyle = "rgba(65, 61, 58, 0.62)";
    ctx.font = "11px Arial, sans-serif";
    ctx.fillText(`1 m = ${Math.round(worldScale)} px`, 12, this.height - 12);
  }

  private drawGrid(project: (point: Vec2) => Vec2, extent: number): void {
    const ctx = this.context;
    ctx.save();
    ctx.strokeStyle = "rgba(202, 199, 199, 0.24)";
    ctx.lineWidth = 1;
    const limit = Math.ceil(extent);
    for (let value = -limit; value <= limit; value += 1) {
      const verticalStart = project({ x: value, y: -limit });
      const verticalEnd = project({ x: value, y: limit });
      const horizontalStart = project({ x: -limit, y: value });
      const horizontalEnd = project({ x: limit, y: value });
      ctx.beginPath(); ctx.moveTo(verticalStart.x, verticalStart.y); ctx.lineTo(verticalEnd.x, verticalEnd.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(horizontalStart.x, horizontalStart.y); ctx.lineTo(horizontalEnd.x, horizontalEnd.y); ctx.stroke();
    }
    ctx.restore();
  }

  private drawAxes(origin: Vec2, angle: number, scale: number, xLabel: string, yLabel: string, xColor: string, yColor: string): void {
    const length = Math.min(scale * 1.25, 68);
    const xDirection = rotate({ x: 1, y: 0 }, angle);
    const yDirection = rotate({ x: 0, y: 1 }, angle);
    this.drawArrowPixels(origin, { x: xDirection.x * length, y: -xDirection.y * length }, xColor, xLabel, 1.6);
    this.drawArrowPixels(origin, { x: yDirection.x * length, y: -yDirection.y * length }, yColor, yLabel, 1.6);
  }

  private drawTrajectory(snapshot: CanvasSnapshot, project: (point: Vec2) => Vec2): void {
    const ctx = this.context;
    const indexAtTime = Math.round((snapshot.time / snapshot.scenario.duration) * (snapshot.samples.length - 1));
    const pointFor = (index: number): Vec2 => {
      const sample = snapshot.samples[index]!;
      return this.mode === "laboratory" ? sample.result.absolutePosition : sample.state.particle.position;
    };
    const strokePart = (from: number, to: number, color: string, width: number, dashed: boolean) => {
      if (to <= from) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      if (dashed) ctx.setLineDash([4, 5]);
      ctx.beginPath();
      for (let index = from; index <= to; index += 1) {
        const point = project(pointFor(index));
        if (index === from) ctx.moveTo(point.x, point.y); else ctx.lineTo(point.x, point.y);
      }
      ctx.stroke();
      ctx.restore();
    };
    strokePart(indexAtTime, snapshot.samples.length - 1, "rgba(181, 31, 31, 0.25)", 1.2, true);
    strokePart(0, Math.max(1, indexAtTime), "rgba(181, 31, 31, 0.8)", 2.2, false);

    if (this.mode === "laboratory") {
      ctx.save();
      ctx.strokeStyle = "rgba(65, 61, 58, 0.28)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      snapshot.samples.forEach((sample, index) => {
        const point = project(sample.state.frame.origin);
        if (index === 0) ctx.moveTo(point.x, point.y); else ctx.lineTo(point.x, point.y);
      });
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawReferenceTrajectory(snapshot: CanvasSnapshot, project: (point: Vec2) => Vec2): void {
    const ctx = this.context;
    const indexAtTime = Math.round((snapshot.time / snapshot.scenario.duration) * (snapshot.samples.length - 1));
    const pointFor = (state: MotionState): Vec2 => this.mode === "laboratory"
      ? mobileReferenceInLaboratory(state)
      : inertialReferenceInMobileFrame(state);
    const drawPart = (from: number, to: number, color: string, width: number, dashed: boolean) => {
      if (to <= from) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      if (dashed) ctx.setLineDash([3, 5]);
      ctx.beginPath();
      for (let index = from; index <= to; index += 1) {
        const point = project(pointFor(snapshot.samples[index]!.state));
        if (index === from) ctx.moveTo(point.x, point.y); else ctx.lineTo(point.x, point.y);
      }
      ctx.stroke();
      ctx.restore();
    };
    drawPart(indexAtTime, snapshot.samples.length - 1, "rgba(143, 76, 146, 0.18)", 1.1, true);
    drawPart(0, Math.max(1, indexAtTime), "rgba(143, 76, 146, 0.55)", 1.6, false);
  }

  private drawAccelerationTerms(origin: Vec2, terms: AccelerationTerms, selected: Set<TermKey>, construct: boolean, hideCoriolis: boolean): void {
    const visible = TERM_DEFINITIONS.filter((term) => selected.has(term.key) && !(hideCoriolis && term.key === "coriolis"));
    const maxMagnitude = Math.max(0.25, ...visible.map((term) => magnitude(terms[term.key])));
    const vectorScale = Math.min(58, 90 / maxMagnitude);
    let cursor = { ...origin };

    visible.forEach((definition) => {
      const vector = terms[definition.key];
      const start = construct ? cursor : origin;
      this.drawScaledArrow(start, vector, vectorScale, definition.canvasLabel, definition.color, 2.4);
      if (construct) cursor = { x: cursor.x + vector.x * vectorScale, y: cursor.y - vector.y * vectorScale };
    });

    const includesEveryTerm = TERM_DEFINITIONS.every((term) => selected.has(term.key) || (hideCoriolis && term.key === "coriolis"));
    if (includesEveryTerm && !hideCoriolis) {
      this.drawScaledArrow(origin, terms.total, vectorScale, "a⃗abs", "#222222", 3);
    }
  }

  private drawScaledArrow(origin: Vec2, vector: Vec2, scale: number, label: string, color: string, width = 2): void {
    if (magnitude(vector) < EPSILON) return;
    this.drawArrowPixels(origin, { x: vector.x * scale, y: -vector.y * scale }, color, label, width);
  }

  private drawArrowPixels(origin: Vec2, delta: Vec2, color: string, label: string, width: number): void {
    const length = magnitude(delta);
    if (length < 2) return;
    const ctx = this.context;
    const end = { x: origin.x + delta.x, y: origin.y + delta.y };
    const angle = Math.atan2(delta.y, delta.x);
    const head = clamp(length * 0.22, 6, 11);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(origin.x, origin.y); ctx.lineTo(end.x, end.y); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(end.x - head * Math.cos(angle - Math.PI / 6), end.y - head * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(end.x - head * Math.cos(angle + Math.PI / 6), end.y - head * Math.sin(angle + Math.PI / 6));
    ctx.closePath(); ctx.fill();
    ctx.font = "bold 11px Arial, sans-serif";
    ctx.fillText(label, end.x + 6 * Math.cos(angle), end.y + 6 * Math.sin(angle) - 5);
    ctx.restore();
  }

  private drawPoint(point: Vec2, radius: number, color: string, label: string, offsetX: number, offsetY: number): void {
    const ctx = this.context;
    ctx.beginPath(); ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
    ctx.font = "bold 12px Arial, sans-serif";
    ctx.fillText(label, point.x + offsetX, point.y + offsetY);
  }

  private drawReferenceObject(point: Vec2, icon: string, label: string, color: string): void {
    const ctx = this.context;
    ctx.save();
    ctx.font = "21px 'Noto Color Emoji', 'Segoe UI Emoji', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(icon, point.x, point.y - 5);
    ctx.font = "bold 9px Arial, sans-serif";
    ctx.fillStyle = color;
    ctx.fillText(label, point.x, point.y + 13);
    ctx.restore();
  }
}

export interface RelativeMotionController {
  pause: () => void;
  resize: () => void;
  /** Charge le scénario demandé (sans notifier `onScenarioChange`) ; ignoré s’il est déjà affiché. */
  selectScenario: (id: string) => void;
  activeScenario: () => string;
}

export interface RelativeMotionOptions {
  /** Appelé quand l’utilisateur choisit un autre scénario. */
  onScenarioChange?: (id: string) => void;
}

export function initRelativeMotion(root: HTMLElement, options: RelativeMotionOptions = {}): RelativeMotionController {
  const required = <T extends Element>(selector: string): T => {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Élément du mouvement relatif introuvable : ${selector}`);
    return element;
  };

  let scenario = scenarioById("radial-coriolis");
  let parameters = { ...scenario.defaults };
  let samples = sampleScenario(scenario, parameters);
  let time = 0;
  let running = false;
  let previousTimestamp: number | null = null;
  let timeScale = 1;
  let equationMode: "compact" | "developed" = "developed";
  let constructSum = false;
  let predictionMode = false;
  let predictionAnswered = false;
  const selectedTerms = new Set<TermKey>(TERM_DEFINITIONS.map((term) => term.key));

  const labCanvas = new RelativeMotionCanvas(required<HTMLCanvasElement>("#relative-lab-canvas"), "laboratory");
  const mobileCanvas = new RelativeMotionCanvas(required<HTMLCanvasElement>("#relative-mobile-canvas"), "mobile");
  const scenarioSelect = required<HTMLSelectElement>("#relative-scenario");
  const parameterContainer = required<HTMLDivElement>("#relative-parameters");
  const timeRange = required<HTMLInputElement>("#relative-time-range");
  const playButton = required<HTMLButtonElement>("#relative-play");
  const playIcon = playButton.querySelector("span:first-child") as HTMLSpanElement;
  const playLabel = playButton.querySelector("span:last-child") as HTMLSpanElement;
  const predictionContent = required<HTMLDivElement>("#relative-prediction-content");
  const predictionFeedback = required<HTMLParagraphElement>("#relative-prediction-feedback");

  function current(): { state: MotionState; result: PhysicsResult } {
    const state = scenario.evaluate(time, parameters);
    return { state, result: computeRelativeMotion(state) };
  }

  function resetPrediction(): void {
    predictionAnswered = false;
    predictionFeedback.textContent = "Le vecteur rouge reste masqué jusqu’à votre réponse.";
    predictionFeedback.className = "relative-prediction-feedback";
    root.querySelectorAll<HTMLButtonElement>("[data-guess]").forEach((button) => button.removeAttribute("aria-pressed"));
  }

  function setTime(nextTime: number): void {
    time = clamp(nextTime, 0, scenario.duration);
    previousTimestamp = null;
    if (predictionMode) resetPrediction();
    render();
  }

  function syncPlayButton(): void {
    playIcon.textContent = running ? "Ⅱ" : "▶";
    playLabel.textContent = running ? "Pause" : time >= scenario.duration ? "Rejouer" : "Lecture";
    playButton.setAttribute("aria-pressed", String(running));
  }

  function togglePlay(): void {
    if (running) running = false;
    else {
      if (time >= scenario.duration) time = 0;
      running = true;
      if (predictionMode) {
        predictionMode = false;
        predictionContent.hidden = true;
        required<HTMLButtonElement>("#relative-prediction-toggle").setAttribute("aria-pressed", "false");
      }
    }
    previousTimestamp = null;
    syncPlayButton();
    render();
  }

  function renderParameters(): void {
    parameterContainer.innerHTML = "";
    scenario.parameters.forEach((definition) => {
      const row = document.createElement("div");
      row.className = "parameter-row";
      row.innerHTML = `
        <div class="parameter-row__label">
          <label for="relative-${definition.key}-range"><span>${definition.label}</span><em>${definition.symbol}</em></label>
          <div class="number-field"><input id="relative-${definition.key}-number" type="number" min="${definition.min}" max="${definition.max}" step="${definition.step}" value="${parameters[definition.key]}" /><span>${definition.unit}</span></div>
        </div>
        <input id="relative-${definition.key}-range" class="range" type="range" min="${definition.min}" max="${definition.max}" step="${definition.step}" value="${parameters[definition.key]}" />
      `;
      parameterContainer.append(row);
      const range = row.querySelector<HTMLInputElement>("input[type=range]")!;
      const number = row.querySelector<HTMLInputElement>("input[type=number]")!;
      const update = (raw: string) => {
        const parsed = Number(raw);
        if (!Number.isFinite(parsed)) return;
        const value = clamp(parsed, definition.min, definition.max);
        parameters[definition.key] = value;
        range.value = String(value);
        number.value = String(value);
        samples = sampleScenario(scenario, parameters);
        running = false;
        syncPlayButton();
        resetPrediction();
        render();
      };
      range.addEventListener("input", () => update(range.value));
      number.addEventListener("change", () => update(number.value));
    });
  }

  function setScenario(id: string): void {
    scenario = scenarioById(id);
    parameters = { ...scenario.defaults };
    samples = sampleScenario(scenario, parameters);
    time = 0;
    running = false;
    previousTimestamp = null;
    scenarioSelect.value = scenario.id;
    timeRange.max = String(scenario.duration);
    required<HTMLElement>("#relative-duration").textContent = `${format(scenario.duration)} s`;
    required<HTMLElement>("#relative-scenario-title").textContent = scenario.title;
    required<HTMLElement>("#relative-scenario-description").textContent = scenario.description;
    required<HTMLElement>("#relative-learning-goal").textContent = scenario.learningGoal;
    renderParameters();
    resetPrediction();
    syncPlayButton();
    render();
  }

  function zeroReason(key: TermKey, state: MotionState, value: Vec2): string {
    if (magnitude(value) >= 0.0005) return "—";
    if (key === "relative") return "a⃗<sub>rel</sub> = 0⃗";
    if (key === "origin") return "a⃗<sub>R</sub>(O′) = 0⃗";
    if (key === "coriolis") {
      if (Math.abs(state.frame.omega) < EPSILON) return "ω = 0";
      if (magnitude(state.particle.velocity) < EPSILON) return "v⃗<sub>rel</sub> = 0⃗";
      return "produit vectoriel nul";
    }
    if (key === "euler") return "α = ω\u0307 = 0";
    if (Math.abs(state.frame.omega) < EPSILON) return "ω = 0";
    return '<span class="overarrow">O′P</span> = 0⃗';
  }

  function renderTerms(state: MotionState, result: PhysicsResult): void {
    required<HTMLTableSectionElement>("#relative-terms-body").innerHTML = TERM_DEFINITIONS.map((definition) => {
      const value = result.terms[definition.key];
      return `<tr class="${magnitude(value) < 0.0005 ? "is-zero" : ""}"><td><span style="--term-color:${definition.color}"></span>${definition.symbol}</td><td>${format(magnitude(value))} m/s²</td><td>${zeroReason(definition.key, state, value)}</td></tr>`;
    }).join("");
  }

  function renderEquations(): void {
    const container = required<HTMLDivElement>("#relative-equations");
    if (equationMode === "compact") {
      container.innerHTML = `
        <div class="relative-equation-main"><span>a⃗<sub>abs</sub> = a⃗<sub>rel</sub> + a⃗<sub>entr</sub> + 2 ω⃗ × v⃗<sub>rel</sub></span></div>
        <div class="relative-equation-secondary">a⃗<sub>entr</sub> = a⃗<sub>R</sub>(O′) + <span class="overdot">ω⃗</span> × <span class="overarrow">O′P</span> + ω⃗ × (ω⃗ × <span class="overarrow">O′P</span>)</div>
        <div class="relative-equation-velocity">v⃗<sub>abs</sub> = v⃗<sub>R</sub>(O′) + v⃗<sub>rel</sub> + ω⃗ × <span class="overarrow">O′P</span></div>
      `;
    } else {
      container.innerHTML = `
        <div class="relative-equation-main">
          <span>a⃗<sub>abs</sub> = a⃗<sub>R</sub>(O′) + a⃗<sub>rel</sub></span>
          <span>+ 2 ω⃗ × v⃗<sub>rel</sub></span>
          <span>+ <span class="overdot">ω⃗</span> × <span class="overarrow">O′P</span></span>
          <span>+ ω⃗ × (ω⃗ × <span class="overarrow">O′P</span>)</span>
        </div>
        <div class="relative-equation-legend">
          ${TERM_DEFINITIONS.map((term) => `<span style="--term-color:${term.color}"><i></i>${term.label}</span>`).join("")}
        </div>
        <div class="relative-equation-velocity">v⃗<sub>abs</sub> = v⃗<sub>R</sub>(O′) + v⃗<sub>rel</sub> + ω⃗ × <span class="overarrow">O′P</span></div>
      `;
    }
  }

  function vectorDirection(vector: Vec2): GuessDirection {
    if (magnitude(vector) < 0.0005) return "zero";
    if (Math.abs(vector.x) >= Math.abs(vector.y)) return vector.x >= 0 ? "right" : "left";
    return vector.y >= 0 ? "up" : "down";
  }

  function directionArrow(vector: Vec2): string {
    const direction = vectorDirection(vector);
    return ({ up: "↑", right: "→", down: "↓", left: "←", zero: "0" } as const)[direction];
  }

  function render(): void {
    const { state, result } = current();
    const snapshot: CanvasSnapshot = {
      scenario, time, state, result, samples, selectedTerms, constructSum,
      hideCoriolis: predictionMode && !predictionAnswered,
    };
    labCanvas.render(snapshot);
    mobileCanvas.render(snapshot);
    timeRange.value = String(time);
    required<HTMLElement>("#relative-time").textContent = time.toFixed(2);
    required<HTMLElement>("#relative-theta").textContent = `${format((state.frame.theta * 180) / Math.PI, 1)}°`;
    required<HTMLElement>("#relative-omega").textContent = `${format(state.frame.omega)} rad/s`;
    required<HTMLElement>("#relative-vrel").textContent = `${format(magnitude(state.particle.velocity))} m/s`;
    required<HTMLElement>("#relative-atotal").textContent = `${format(magnitude(result.absoluteAcceleration))} m/s²`;
    required<HTMLElement>("#relative-omega-direction").textContent = state.frame.omega > EPSILON ? "⊙" : state.frame.omega < -EPSILON ? "⊗" : "0";
    required<HTMLElement>("#relative-vrel-direction").textContent = directionArrow(state.particle.velocity);
    renderTerms(state, result);
  }

  function answerPrediction(guess: GuessDirection, button: HTMLButtonElement): void {
    const { result } = current();
    const expected = vectorDirection(result.termsInMobileFrame.coriolis);
    predictionAnswered = true;
    root.querySelectorAll<HTMLButtonElement>("[data-guess]").forEach((choice) => choice.setAttribute("aria-pressed", String(choice === button)));
    const correct = guess === expected;
    predictionFeedback.className = `relative-prediction-feedback ${correct ? "is-correct" : "is-incorrect"}`;
    predictionFeedback.textContent = correct
      ? "Correct — le vecteur rouge confirme votre prédiction."
      : `Pas tout à fait : le terme de Coriolis 2 ω⃗ × v⃗rel pointe ${({ up: "vers le haut", right: "vers la droite", down: "vers le bas", left: "vers la gauche", zero: "dans aucune direction car le terme est nul" } as const)[expected]}.`;
    render();
  }

  scenarioSelect.addEventListener("change", () => {
    setScenario(scenarioSelect.value);
    options.onScenarioChange?.(scenario.id);
  });
  required<HTMLButtonElement>("#relative-reset-scenario").addEventListener("click", () => setScenario(scenario.id));
  playButton.addEventListener("click", togglePlay);
  required<HTMLButtonElement>("#relative-step-back").addEventListener("click", () => { running = false; syncPlayButton(); setTime(time - 0.05); });
  required<HTMLButtonElement>("#relative-step-forward").addEventListener("click", () => { running = false; syncPlayButton(); setTime(time + 0.05); });
  required<HTMLButtonElement>("#relative-time-reset").addEventListener("click", () => { running = false; syncPlayButton(); setTime(0); });
  timeRange.addEventListener("input", () => { running = false; syncPlayButton(); setTime(Number(timeRange.value)); });
  required<HTMLSelectElement>("#relative-speed").addEventListener("change", (event) => { timeScale = Number((event.target as HTMLSelectElement).value); });
  required<HTMLInputElement>("#relative-construct-sum").addEventListener("change", (event) => { constructSum = (event.target as HTMLInputElement).checked; render(); });
  root.querySelectorAll<HTMLInputElement>("[data-relative-term]").forEach((input) => {
    input.addEventListener("change", () => {
      const key = input.dataset.relativeTerm as TermKey;
      if (input.checked) selectedTerms.add(key); else selectedTerms.delete(key);
      render();
    });
  });
  root.querySelectorAll<HTMLButtonElement>("[data-equation-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      equationMode = button.dataset.equationMode as "compact" | "developed";
      root.querySelectorAll<HTMLButtonElement>("[data-equation-mode]").forEach((choice) => choice.setAttribute("aria-pressed", String(choice === button)));
      renderEquations();
    });
  });
  required<HTMLButtonElement>("#relative-prediction-toggle").addEventListener("click", (event) => {
    predictionMode = !predictionMode;
    running = false;
    syncPlayButton();
    (event.currentTarget as HTMLButtonElement).setAttribute("aria-pressed", String(predictionMode));
    (event.currentTarget as HTMLButtonElement).textContent = predictionMode ? "Quitter le mode prédiction" : "Activer le mode prédiction";
    predictionContent.hidden = !predictionMode;
    resetPrediction();
    render();
  });
  root.querySelectorAll<HTMLButtonElement>("[data-guess]").forEach((button) => {
    button.addEventListener("click", () => answerPrediction(button.dataset.guess as GuessDirection, button));
  });

  let resizeFrame = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(render);
  }).observe(required<HTMLElement>(".relative-views-card"));

  function animate(timestamp: number): void {
    if (running) {
      if (previousTimestamp !== null) {
        time = Math.min(scenario.duration, time + Math.min((timestamp - previousTimestamp) / 1000, 0.1) * timeScale);
        if (time >= scenario.duration) {
          running = false;
          syncPlayButton();
        }
        render();
      }
      previousTimestamp = timestamp;
    } else previousTimestamp = null;
    requestAnimationFrame(animate);
  }

  renderEquations();
  setScenario(scenario.id);
  requestAnimationFrame(animate);

  return {
    pause() { running = false; previousTimestamp = null; syncPlayButton(); },
    resize() { render(); },
    selectScenario(id) {
      if (id === scenario.id || !RELATIVE_MOTION_SCENARIOS.some((candidate) => candidate.id === id)) return;
      setScenario(id);
    },
    activeScenario: () => scenario.id,
  };
}
