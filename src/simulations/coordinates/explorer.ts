import {
  cartesianBasis,
  cylindricalBasis,
  cylindricalToCartesian,
  frenetFrame,
  polarBasis,
  polarToCartesian,
  sphericalBasis,
  sphericalToCartesian,
  volumeElement,
  type Vector3,
} from "./model";
import type { COORDINATE_SYSTEM_IDS } from "../../core/simulation-route";

// Les ids servent aussi de sous-ancres d’URL (#coordinates-<id>) : ne pas les renommer.
export type CoordinateSystemId = (typeof COORDINATE_SYSTEM_IDS)[number];

export interface CoordinateExplorerController {
  /** Affiche l’onglet demandé (sans notifier `onSystemChange`). */
  selectSystem: (id: string) => void;
  activeSystem: () => CoordinateSystemId;
}

export interface CoordinateExplorerOptions {
  /** Appelé quand l’utilisateur change d’onglet. */
  onSystemChange?: (id: CoordinateSystemId) => void;
}

interface CoordinateParameter {
  key: string;
  label: string;
  symbol: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

interface CoordinateSystemDefinition {
  id: CoordinateSystemId;
  shortLabel: string;
  title: string;
  subtitle: string;
  description: string;
  parameters: CoordinateParameter[];
  defaults: Record<string, number>;
  equations: Array<{ quantity: "Position" | "Vitesse" | "Accélération"; expression: string }>;
  basis: string[];
  observation: string;
  element: ElementDefinition;
}

/** Élément infinitésimal (volume, surface ou longueur) dessiné à partir de P. */
interface ElementDefinition {
  /** Nom affiché : « volume », « surface » ou « longueur ». */
  kind: "volume" | "surface" | "longueur";
  symbol: "dV" | "dS" | "ds";
  formula: string;
  /** Accroissements finis utilisés pour le dessin (m ou °), un par coordonnée. */
  increments: Record<string, number>;
  /** Étiquettes des arêtes issues de P, en texte brut pour le canevas. */
  canvasLabels: string[];
  observation: string;
}

const unitVector = (index: string): string =>
  `<span class="unit-vector">ê<sub>${index}</sub></span>`;

const vectorSymbol = (symbol: string): string =>
  symbol === "r₀" ? "r⃗₀" : `${symbol}⃗`;

// Point(s) de dérivée combinants : la police des formules (DejaVu Sans) les centre sur chaque lettre.
const timeDerivative = (symbol: string, order: 1 | 2 = 1): string =>
  `${symbol}${order === 1 ? "\u0307" : "\u0308"}`;

const systems: CoordinateSystemDefinition[] = [
  {
    id: "cartesian",
    shortLabel: "Cartésiennes",
    title: "Coordonnées cartésiennes",
    subtitle: "Trois distances signées sur des axes fixes",
    description: "Le point est repéré par ses projections orthogonales sur les trois axes. La base ne dépend pas de la position.",
    parameters: [
      { key: "x", label: "Abscisse", symbol: "x", unit: "m", min: -4, max: 4, step: 0.1 },
      { key: "y", label: "Ordonnée", symbol: "y", unit: "m", min: -4, max: 4, step: 0.1 },
      { key: "z", label: "Hauteur", symbol: "z", unit: "m", min: -4, max: 4, step: 0.1 },
    ],
    defaults: { x: 2.6, y: 1.8, z: 2.2 },
    equations: [
      { quantity: "Position", expression: `${vectorSymbol("r")} = x ${unitVector("x")} + y ${unitVector("y")} + z ${unitVector("z")}` },
      { quantity: "Vitesse", expression: `${vectorSymbol("v")} = ${timeDerivative("x")} ${unitVector("x")} + ${timeDerivative("y")} ${unitVector("y")} + ${timeDerivative("z")} ${unitVector("z")}` },
      { quantity: "Accélération", expression: `${vectorSymbol("a")} = ${timeDerivative("x", 2)} ${unitVector("x")} + ${timeDerivative("y", 2)} ${unitVector("y")} + ${timeDerivative("z", 2)} ${unitVector("z")}` },
    ],
    basis: [`${unitVector("x")} : direction x`, `${unitVector("y")} : direction y`, `${unitVector("z")} : direction z`],
    observation: "Déplacez chaque projection : les trois directions de base restent parallèles à elles-mêmes.",
    element: {
      kind: "volume",
      symbol: "dV",
      formula: "dV = dx dy dz",
      increments: { x: 1, y: 1, z: 1 },
      canvasLabels: ["dx", "dy", "dz"],
      observation: "L’élément de volume est un cube de même taille partout : il ne dépend pas de la position de P.",
    },
  },
  {
    id: "polar",
    shortLabel: "Polaires",
    title: "Coordonnées polaires",
    subtitle: "Une distance et un angle dans le plan",
    description: "Le rayon ρ mesure la distance à l’origine et φ l’angle orienté depuis l’axe x dans le plan.",
    parameters: [
      { key: "rho", label: "Rayon", symbol: "ρ", unit: "m", min: 0, max: 5, step: 0.1 },
      { key: "phi", label: "Angle", symbol: "φ", unit: "°", min: 0, max: 360, step: 1 },
    ],
    defaults: { rho: 3.4, phi: 42 },
    equations: [
      { quantity: "Position", expression: `${vectorSymbol("r")} = ρ ${unitVector("ρ")}` },
      { quantity: "Vitesse", expression: `${vectorSymbol("v")} = ${timeDerivative("ρ")} ${unitVector("ρ")} + ρ ${timeDerivative("φ")} ${unitVector("φ")}` },
      { quantity: "Accélération", expression: `${vectorSymbol("a")} = (${timeDerivative("ρ", 2)} − ρ ${timeDerivative("φ")}²) ${unitVector("ρ")} + (ρ ${timeDerivative("φ", 2)} + 2 ${timeDerivative("ρ")} ${timeDerivative("φ")}) ${unitVector("φ")}` },
    ],
    basis: [`${unitVector("ρ")} : direction radiale`, `${unitVector("φ")} : sens d’augmentation de φ`],
    observation: "Faites varier φ : contrairement à la base cartésienne, les directions radiale et tangentielle tournent avec le point.",
    element: {
      kind: "surface",
      symbol: "dS",
      formula: "dS = ρ dρ dφ",
      increments: { rho: 1, phi: 20 },
      canvasLabels: ["dρ", "ρ dφ"],
      observation: "Augmentez ρ : à dφ fixé, l’arc ρ dφ s’allonge, donc l’élément de surface grandit loin de l’origine.",
    },
  },
  {
    id: "cylindrical",
    shortLabel: "Cylindriques",
    title: "Coordonnées cylindriques",
    subtitle: "Des polaires complétées par une hauteur",
    description: "Le couple (ρ, φ) repère la projection sur le plan xy, tandis que z mesure la hauteur sur l’axe vertical.",
    parameters: [
      { key: "rho", label: "Rayon cylindrique", symbol: "ρ", unit: "m", min: 0, max: 4, step: 0.1 },
      { key: "phi", label: "Azimut", symbol: "φ", unit: "°", min: 0, max: 360, step: 1 },
      { key: "z", label: "Hauteur", symbol: "z", unit: "m", min: -4, max: 4, step: 0.1 },
    ],
    defaults: { rho: 3, phi: 48, z: 2.4 },
    equations: [
      { quantity: "Position", expression: `${vectorSymbol("r")} = ρ ${unitVector("ρ")} + z ${unitVector("z")}` },
      { quantity: "Vitesse", expression: `${vectorSymbol("v")} = ${timeDerivative("ρ")} ${unitVector("ρ")} + ρ ${timeDerivative("φ")} ${unitVector("φ")} + ${timeDerivative("z")} ${unitVector("z")}` },
      { quantity: "Accélération", expression: `${vectorSymbol("a")} = (${timeDerivative("ρ", 2)} − ρ ${timeDerivative("φ")}²) ${unitVector("ρ")}<span class="equation-line">+ (ρ ${timeDerivative("φ", 2)} + 2 ${timeDerivative("ρ")} ${timeDerivative("φ")}) ${unitVector("φ")} + ${timeDerivative("z", 2)} ${unitVector("z")}</span>` },
    ],
    basis: [`${unitVector("ρ")} : radiale dans xy`, `${unitVector("φ")} : tangente au cercle`, `${unitVector("z")} : verticale fixe`],
    observation: "La coordonnée z est indépendante de la rotation autour de l’axe ; ρ reste la distance à cet axe.",
    element: {
      kind: "volume",
      symbol: "dV",
      formula: "dV = ρ dρ dφ dz",
      increments: { rho: 1, phi: 20, z: 1 },
      canvasLabels: ["dρ", "ρ dφ", "dz"],
      observation: "Augmentez ρ : seule l’arête ρ dφ s’allonge ; z ne change pas la taille de l’élément.",
    },
  },
  {
    id: "spherical",
    shortLabel: "Sphériques",
    title: "Coordonnées sphériques",
    subtitle: "Une distance, un angle polaire et un azimut",
    description: "L’angle polaire θ ∈ [0°, 180°] est mesuré depuis l’axe z, l’azimut φ ∈ [0°, 360°[ dans le plan xy depuis l’axe x.",
    parameters: [
      { key: "r", label: "Rayon", symbol: "r", unit: "m", min: 0, max: 5, step: 0.1 },
      { key: "theta", label: "Angle polaire", symbol: "θ", unit: "°", min: 0, max: 180, step: 1 },
      { key: "phi", label: "Azimut", symbol: "φ", unit: "°", min: 0, max: 360, step: 1 },
    ],
    defaults: { r: 4, theta: 58, phi: 38 },
    equations: [
      { quantity: "Position", expression: `${vectorSymbol("r")} = r ${unitVector("r")}` },
      { quantity: "Vitesse", expression: `${vectorSymbol("v")} = ${timeDerivative("r")} ${unitVector("r")} + r ${timeDerivative("θ")} ${unitVector("θ")} + r ${timeDerivative("φ")} sin θ ${unitVector("φ")}` },
      { quantity: "Accélération", expression: `${vectorSymbol("a")} = (${timeDerivative("r", 2)} − r ${timeDerivative("θ")}² − r sin²θ ${timeDerivative("φ")}²) ${unitVector("r")}<span class="equation-line">+ (r ${timeDerivative("θ", 2)} + 2 ${timeDerivative("r")} ${timeDerivative("θ")} − r sin θ cos θ ${timeDerivative("φ")}²) ${unitVector("θ")}</span><span class="equation-line">+ (r sin θ ${timeDerivative("φ", 2)} + 2 ${timeDerivative("r")} ${timeDerivative("φ")} sin θ + 2r ${timeDerivative("θ")} ${timeDerivative("φ")} cos θ) ${unitVector("φ")}</span>` },
    ],
    basis: [`${unitVector("r")} : radiale`, `${unitVector("θ")} : direction polaire`, `${unitVector("φ")} : direction azimutale`],
    observation: "Comparez θ et φ : le premier incline le rayon depuis z, le second le fait tourner autour de z.",
    element: {
      kind: "volume",
      symbol: "dV",
      formula: "dV = r² sin θ dr dθ dφ",
      increments: { r: 1, theta: 20, phi: 20 },
      canvasLabels: ["dr", "r dθ", "r sinθ dφ"],
      observation: "Approchez θ de 0° ou 180° : l’arête r sin θ dφ se réduit, et l’élément s’écrase près de l’axe z.",
    },
  },
  {
    id: "frenet",
    shortLabel: "Frenet",
    title: "Repère de Frenet — coordonnées curvilignes",
    subtitle: "Deux vecteurs attachés à une courbe",
    description: "L’abscisse curviligne s suit la trajectoire. Le repère local tangent–normal se déplace et tourne avec le point de la courbe.",
    parameters: [
      { key: "s", label: "Abscisse curviligne", symbol: "s", unit: "m", min: 0, max: 13, step: 0.1 },
    ],
    defaults: { s: 5.2 },
    equations: [
      { quantity: "Position", expression: `${vectorSymbol("r")} = ${vectorSymbol("r₀")}(s)` },
      { quantity: "Vitesse", expression: `${vectorSymbol("v")} = v ${unitVector("τ")}` },
      { quantity: "Accélération", expression: `${vectorSymbol("a")} = ${timeDerivative("v")} ${unitVector("τ")} + (v²/R) ${unitVector("n")}` },
    ],
    basis: [`${unitVector("τ")} : vecteur tangent unitaire`, `${unitVector("n")} : vecteur normal principal`],
    observation: "Parcourez la courbe avec s : les deux vecteurs de base tournent et se déplacent avec le point de référence.",
    element: {
      kind: "longueur",
      symbol: "ds",
      formula: "ds = v dt",
      increments: { s: 1.2 },
      canvasLabels: ["ds"],
      observation: "Sur une courbe, l’élément utile est une longueur : ds mesure la distance parcourue le long de la trajectoire.",
    },
  },
];

const systemById = new Map(systems.map((system) => [system.id, system]));

export function coordinateExplorerMarkup(): string {
  return `
    <main id="coordinates-view" class="shell shell--coordinates" hidden>
      <header class="topbar coordinates-topbar">
        <div class="course-mark" aria-label="Simulation de systèmes de coordonnées">
          <span class="course-mark__signal" aria-hidden="true"></span>
          <span>MÉCANIQUE · REPÉRAGE DANS L’ESPACE</span>
        </div>
        <div class="heading">
          <div>
            <p class="eyebrow">Géométrie interactive</p>
            <h1>Systèmes de coordonnées</h1>
          </div>
          <p class="heading__intro">Manipulez un même point de vue géométrique et observez comment coordonnées et base locale changent.</p>
        </div>
      </header>

      <div class="coordinate-tabs" role="tablist" aria-label="Systèmes de coordonnées">
        ${systems.map((system, index) => `
          <button id="coordinate-tab-${system.id}" role="tab" type="button" data-coordinate-system="${system.id}" aria-selected="${index === 0}" aria-controls="coordinate-panel">
            <span>0${index + 1}</span>${system.shortLabel}
          </button>
        `).join("")}
      </div>

      <section id="coordinate-panel" class="coordinate-layout" role="tabpanel" aria-labelledby="coordinate-tab-cartesian">
        <aside class="coordinate-controls-card">
          <div class="panel-heading">
            <div><span class="step-label">01</span><h2>Positionner</h2></div>
            <button id="coordinate-reset" class="text-button" type="button">Réinitialiser</button>
          </div>
          <div class="coordinate-system-meta">
            <span id="coordinate-symbol" class="coordinate-symbol">(x, y, z)</span>
            <div><strong id="coordinate-control-title">Coordonnées cartésiennes</strong><span id="coordinate-control-subtitle"></span></div>
          </div>
          <div id="coordinate-controls" class="parameter-controls coordinate-controls"></div>
          <label class="math-toggle-line coordinate-element-toggle"><input id="coordinate-element-toggle" type="checkbox" /> <span id="coordinate-element-toggle-label">Afficher l’élément de volume dV</span></label>
          <div id="coordinate-vector-legend" class="coordinate-legend" aria-label="Code couleur des vecteurs de base"></div>
        </aside>

        <section class="coordinate-workspace">
          <div class="coordinate-visual-card">
            <div class="coordinate-visual-header">
              <div><span class="step-label">02</span><div><h2 id="coordinate-title"></h2><p id="coordinate-description"></p></div></div>
              <span id="coordinate-dimension" class="dimension-badge">3D</span>
            </div>
            <div class="coordinate-camera-bar">
              <span id="coordinate-camera-hint">Clic gauche maintenu + glisser pour tourner · molette pour zoomer</span>
              <button id="coordinate-camera-reset" class="text-button" type="button">Vue initiale</button>
            </div>
            <canvas id="coordinate-canvas" class="coordinate-canvas" tabindex="0" aria-label="Visualisation interactive du système de coordonnées. Glisser pour tourner, utiliser la molette pour zoomer."></canvas>
            <div class="coordinate-readout" aria-live="polite" aria-atomic="true">
              <div><span>Coordonnées actives</span><strong id="coordinate-tuple"></strong></div>
              <div><span>Point cartésien correspondant</span><strong id="coordinate-cartesian"></strong></div>
              <div id="coordinate-element-readout" class="coordinate-readout__element" hidden><span id="coordinate-element-caption"></span><strong id="coordinate-element-value"></strong></div>
            </div>
          </div>

          <div class="coordinate-analysis-grid">
            <section class="coordinate-theory-card">
              <div class="panel-heading"><div><span class="step-label">03</span><h2>Position, vitesse et accélération</h2></div></div>
              <div id="coordinate-formulas" class="coordinate-formulas"></div>
            </section>
            <aside class="coordinate-basis-card">
              <div class="panel-heading"><div><span class="step-label">04</span><h2>Lire la base locale</h2></div></div>
              <div id="coordinate-basis" class="coordinate-basis-list"></div>
              <div class="coordinate-observation"><strong>À observer</strong><p id="coordinate-observation"></p></div>
            </aside>
          </div>
        </section>
      </section>
    </main>
  `;
}

function formatValue(value: number, digits = 2): string {
  const rounded = Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value;
  return rounded.toFixed(digits).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1").replace("-", "−");
}

function coordinatePoint(system: CoordinateSystemId, values: Record<string, number>): Vector3 {
  if (system === "cartesian") return { x: values.x ?? 0, y: values.y ?? 0, z: values.z ?? 0 };
  if (system === "polar") return polarToCartesian(values.rho ?? 0, values.phi ?? 0);
  if (system === "cylindrical") return cylindricalToCartesian(values.rho ?? 0, values.phi ?? 0, values.z ?? 0);
  if (system === "spherical") return sphericalToCartesian(values.r ?? 0, values.theta ?? 0, values.phi ?? 0);
  return frenetFrame(values.s ?? 0).curvePoint;
}

function tupleFor(system: CoordinateSystemId, values: Record<string, number>): string {
  if (system === "cartesian") return `(x, y, z) = (${formatValue(values.x ?? 0)}, ${formatValue(values.y ?? 0)}, ${formatValue(values.z ?? 0)}) m`;
  if (system === "polar") return `(ρ, φ) = (${formatValue(values.rho ?? 0)} m, ${formatValue(values.phi ?? 0)}°)`;
  if (system === "cylindrical") return `(ρ, φ, z) = (${formatValue(values.rho ?? 0)} m, ${formatValue(values.phi ?? 0)}°, ${formatValue(values.z ?? 0)} m)`;
  if (system === "spherical") return `(r, θ, φ) = (${formatValue(values.r ?? 0)} m, ${formatValue(values.theta ?? 0)}°, ${formatValue(values.phi ?? 0)}°)`;
  return `s = ${formatValue(values.s ?? 0)} m`;
}

function symbolFor(system: CoordinateSystemId): string {
  if (system === "polar") return "(ρ, φ)";
  if (system === "cylindrical") return "(ρ, φ, z)";
  if (system === "spherical") return "(r, θ, φ)";
  if (system === "frenet") return "(s)";
  return "(x, y, z)";
}

const ELEMENT_LABEL_FONT = "italic 700 13px \"SIMPA Formules\", \"DejaVu Sans\", sans-serif";

class CoordinateCanvas {
  private readonly context: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private scale = 1;
  private origin = { x: 0, y: 0 };
  private yaw = 45 * Math.PI / 180;
  private pitch = 30 * Math.PI / 180;
  private zoom = 1;
  private currentSystem: CoordinateSystemId = "cartesian";
  private currentValues: Record<string, number> = {};
  private showElement = false;
  private pointerId: number | null = null;
  private lastPointer = { x: 0, y: 0 };

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D indisponible");
    this.context = context;
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", (event) => {
      if (this.currentSystem === "polar") return;
      if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
      event.preventDefault();
      this.pointerId = event.pointerId;
      this.lastPointer = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add("is-dragging");
      canvas.focus({ preventScroll: true });
    });
    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerId !== this.pointerId) return;
      event.preventDefault();
      const deltaX = event.clientX - this.lastPointer.x;
      const deltaY = event.clientY - this.lastPointer.y;
      this.lastPointer = { x: event.clientX, y: event.clientY };
      this.yaw -= deltaX * 0.008;
      this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch + deltaY * 0.006));
      this.renderCurrent();
    });
    const finishDrag = (event: PointerEvent) => {
      if (event.pointerId !== this.pointerId) return;
      this.pointerId = null;
      canvas.classList.remove("is-dragging");
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    };
    canvas.addEventListener("pointerup", finishDrag);
    canvas.addEventListener("pointercancel", finishDrag);
    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      this.zoom = Math.max(0.55, Math.min(2.4, this.zoom * Math.exp(-event.deltaY * 0.001)));
      this.renderCurrent();
    }, { passive: false });
    canvas.addEventListener("dragstart", (event) => event.preventDefault());
    canvas.addEventListener("dblclick", () => this.resetView());
  }

  render(system: CoordinateSystemId, values: Record<string, number>, showElement = false): void {
    this.currentSystem = system;
    this.currentValues = values;
    this.showElement = showElement;
    this.canvas.classList.toggle("is-planar", system === "polar");
    this.renderCurrent();
  }

  resetView(): void {
    this.yaw = 45 * Math.PI / 180;
    this.pitch = 30 * Math.PI / 180;
    this.zoom = 1;
    this.renderCurrent();
  }

  private renderCurrent(): void {
    this.resize();
    const ctx = this.context;
    ctx.clearRect(0, 0, this.width, this.height);
    const gradient = ctx.createLinearGradient(0, 0, this.width, this.height);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(1, "#f4f4f2");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.width, this.height);
    if (this.currentSystem === "polar") {
      this.origin = { x: this.width * 0.5, y: this.height * 0.52 };
      this.scale = Math.min(this.width / 12.2, this.height / 12.2) * this.zoom;
    } else {
      this.origin = { x: this.width * 0.49, y: this.height * 0.62 };
      this.scale = Math.min(this.width / 12.5, this.height / 9.5) * this.zoom;
    }

    if (this.currentSystem === "polar") this.drawPolar(this.currentValues);
    else if (this.currentSystem === "cartesian") this.drawCartesian(this.currentValues);
    else if (this.currentSystem === "cylindrical") this.drawCylindrical(this.currentValues);
    else if (this.currentSystem === "spherical") this.drawSpherical(this.currentValues);
    else this.drawFrenet(this.currentValues);
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(440, Math.round(rect.width));
    this.height = Math.max(360, Math.round(rect.height));
    const internalWidth = Math.round(this.width * ratio);
    const internalHeight = Math.round(this.height * ratio);
    if (this.canvas.width !== internalWidth || this.canvas.height !== internalHeight) {
      this.canvas.width = internalWidth;
      this.canvas.height = internalHeight;
    }
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  private project(point: Vector3): { x: number; y: number } {
    if (this.currentSystem === "polar") {
      return {
        x: this.origin.x + this.scale * point.x,
        y: this.origin.y - this.scale * point.y,
      };
    }
    const displayY = -point.y;
    const horizontal = Math.cos(this.yaw) * point.x - Math.sin(this.yaw) * displayY;
    const depth = Math.sin(this.yaw) * point.x + Math.cos(this.yaw) * displayY;
    const vertical = Math.sin(this.pitch) * depth - Math.cos(this.pitch) * point.z;
    return {
      x: this.origin.x + this.scale * horizontal,
      y: this.origin.y + this.scale * vertical,
    };
  }

  private line3d(from: Vector3, to: Vector3, color: string, width = 1.5, dash: number[] = []): void {
    const start = this.project(from);
    const end = this.project(to);
    const ctx = this.context;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    ctx.restore();
  }

  private polyline3d(points: Vector3[], color: string, width = 1.5, dash: number[] = []): void {
    if (points.length < 2) return;
    const ctx = this.context;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    points.forEach((point, index) => {
      const projected = this.project(point);
      if (index === 0) ctx.moveTo(projected.x, projected.y);
      else ctx.lineTo(projected.x, projected.y);
    });
    ctx.stroke();
    ctx.restore();
  }

  private orientedArc3d(points: Vector3[], color: string, label: string, labelPoint: Vector3): void {
    if (points.length < 2) return;
    this.polyline3d(points, color, 2.4);
    const end = this.project(points[points.length - 1] as Vector3);
    let previous = end;
    for (let index = points.length - 2; index >= 0; index -= 1) {
      previous = this.project(points[index] as Vector3);
      if (Math.hypot(end.x - previous.x, end.y - previous.y) >= 4) break;
    }
    const segmentLength = Math.hypot(end.x - previous.x, end.y - previous.y);
    if (segmentLength >= 1) {
      const angle = Math.atan2(end.y - previous.y, end.x - previous.x);
      const ctx = this.context;
      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(end.x - 9 * Math.cos(angle - 0.52), end.y - 9 * Math.sin(angle - 0.52));
      ctx.lineTo(end.x - 9 * Math.cos(angle + 0.52), end.y - 9 * Math.sin(angle + 0.52));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    const projectedLabel = this.project(labelPoint);
    const ctx = this.context;
    ctx.save();
    ctx.font = "italic 700 14px \"SIMPA Formules\", \"DejaVu Sans\", Georgia, serif";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    ctx.strokeText(label, projectedLabel.x, projectedLabel.y);
    ctx.fillStyle = color;
    ctx.fillText(label, projectedLabel.x, projectedLabel.y);
    ctx.restore();
  }

  private fillPolygon3d(points: Vector3[], fill: string, stroke = "rgba(65, 61, 58, 0.16)"): void {
    if (points.length < 3) return;
    const ctx = this.context;
    ctx.save();
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    points.forEach((point, index) => {
      const projected = this.project(point);
      if (index === 0) ctx.moveTo(projected.x, projected.y);
      else ctx.lineTo(projected.x, projected.y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private arrow3d(from: Vector3, to: Vector3, color: string, label?: string, width = 2.5): void {
    const start = this.project(from);
    const end = this.project(to);
    const ctx = this.context;
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(end.x - 9 * Math.cos(angle - 0.48), end.y - 9 * Math.sin(angle - 0.48));
    ctx.lineTo(end.x - 9 * Math.cos(angle + 0.48), end.y - 9 * Math.sin(angle + 0.48));
    ctx.closePath();
    ctx.fill();
    if (label) {
      ctx.font = "700 13px Arial, sans-serif";
      ctx.fillText(label, end.x + 7, end.y - 7);
    }
    ctx.restore();
  }

  private drawBasis3d(
    origin: Vector3,
    first: Vector3,
    second: Vector3,
    third: Vector3,
    labels: [string, string, string],
  ): void {
    // Les arêtes de l’élément, aux couleurs de la base, prennent la place des vecteurs unitaires.
    if (this.showElement) return;
    const length = 1.15;
    const end = (direction: Vector3): Vector3 => ({
      x: origin.x + direction.x * length,
      y: origin.y + direction.y * length,
      z: origin.z + direction.z * length,
    });
    this.arrow3d(origin, end(first), "#ff0000", labels[0], 2.4);
    this.arrow3d(origin, end(second), "#00a79f", labels[1], 2.4);
    this.arrow3d(origin, end(third), "#007480", labels[2], 2.4);
  }

  private drawBasis2d(
    origin: Vector3,
    first: Vector3,
    second: Vector3,
    labels: [string, string],
  ): void {
    // Les arêtes de l’élément, aux couleurs de la base, prennent la place des vecteurs unitaires.
    if (this.showElement) return;
    const length = 1.15;
    const end = (direction: Vector3): Vector3 => ({
      x: origin.x + direction.x * length,
      y: origin.y + direction.y * length,
      z: 0,
    });
    this.arrow3d(origin, end(first), "#ff0000", labels[0], 2.4);
    this.arrow3d(origin, end(second), "#00a79f", labels[1], 2.4);
  }

  private drawCartesianCube(point: Vector3): void {
    const origin = { x: 0, y: 0, z: 0 };
    const x = { x: point.x, y: 0, z: 0 };
    const y = { x: 0, y: point.y, z: 0 };
    const z = { x: 0, y: 0, z: point.z };
    const xy = { x: point.x, y: point.y, z: 0 };
    const xz = { x: point.x, y: 0, z: point.z };
    const yz = { x: 0, y: point.y, z: point.z };
    this.fillPolygon3d([
      origin, x, xy, y,
    ], "rgba(202, 199, 199, 0.10)");
    this.fillPolygon3d([
      y, xy, point, yz,
    ], "rgba(0, 167, 159, 0.055)");
    this.fillPolygon3d([
      x, xy, point, xz,
    ], "rgba(255, 0, 0, 0.045)");
    const edges: [Vector3, Vector3][] = [
      [origin, x], [x, xy], [xy, y], [y, origin],
      [z, xz], [xz, point], [point, yz], [yz, z],
      [origin, z], [x, xz], [xy, point], [y, yz],
    ];
    edges.forEach(([from, to]) => this.line3d(from, to, "rgba(65, 61, 58, 0.22)", 1));
  }

  private drawCylinderShade(radius: number, height: number): void {
    if (radius < 0.02 || Math.abs(height) < 0.02) return;
    const steps = 48;
    for (let index = 0; index < steps; index += 1) {
      const start = index / steps * Math.PI * 2;
      const end = (index + 1) / steps * Math.PI * 2;
      this.fillPolygon3d([
        { x: radius * Math.cos(start), y: radius * Math.sin(start), z: 0 },
        { x: radius * Math.cos(end), y: radius * Math.sin(end), z: 0 },
        { x: radius * Math.cos(end), y: radius * Math.sin(end), z: height },
        { x: radius * Math.cos(start), y: radius * Math.sin(start), z: height },
      ], index % 2 === 0 ? "rgba(0, 116, 128, 0.032)" : "rgba(0, 167, 159, 0.024)", "transparent");
    }
    const base = Array.from({ length: steps }, (_, index) => {
      const angle = index / steps * Math.PI * 2;
      return { x: radius * Math.cos(angle), y: radius * Math.sin(angle), z: 0 };
    });
    const top = base.map((point) => ({ ...point, z: height }));
    this.fillPolygon3d(base, "rgba(0, 167, 159, 0.055)");
    this.fillPolygon3d(top, "rgba(0, 116, 128, 0.065)");
  }

  private drawSphereShade(radius: number): void {
    if (radius < 0.02) return;
    const center = this.project({ x: 0, y: 0, z: 0 });
    const ctx = this.context;
    const screenRadius = radius * this.scale;
    const gradient = ctx.createRadialGradient(
      center.x - screenRadius * 0.28,
      center.y - screenRadius * 0.30,
      screenRadius * 0.08,
      center.x,
      center.y,
      screenRadius,
    );
    gradient.addColorStop(0, "rgba(255, 255, 255, 0.03)");
    gradient.addColorStop(0.72, "rgba(0, 167, 159, 0.055)");
    gradient.addColorStop(1, "rgba(0, 116, 128, 0.13)");
    ctx.save();
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(center.x, center.y, screenRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawAxes3d(limit = 4.4): void {
    const gridColor = "rgba(65, 61, 58, 0.10)";
    for (let value = -4; value <= 4; value += 1) {
      this.line3d({ x: -4, y: value, z: 0 }, { x: 4, y: value, z: 0 }, gridColor, 1);
      this.line3d({ x: value, y: -4, z: 0 }, { x: value, y: 4, z: 0 }, gridColor, 1);
    }
    const origin = { x: 0, y: 0, z: 0 };
    this.line3d({ x: -limit * 0.58, y: 0, z: 0 }, origin, "rgba(255, 0, 0, 0.30)", 1.3, [4, 4]);
    this.line3d({ x: 0, y: -limit * 0.58, z: 0 }, origin, "rgba(0, 167, 159, 0.34)", 1.3, [4, 4]);
    this.line3d({ x: 0, y: 0, z: -limit * 0.42 }, origin, "rgba(0, 116, 128, 0.34)", 1.3, [4, 4]);
    this.arrow3d(origin, { x: limit, y: 0, z: 0 }, "#ff0000", "x > 0", 2.4);
    this.arrow3d(origin, { x: 0, y: limit, z: 0 }, "#00a79f", "y > 0", 2.4);
    this.arrow3d(origin, { x: 0, y: 0, z: limit }, "#007480", "z > 0", 2.4);
  }

  private drawAxes2d(limit = 5.3): void {
    const gridColor = "rgba(65, 61, 58, 0.10)";
    for (let value = -5; value <= 5; value += 1) {
      this.line3d({ x: -5, y: value, z: 0 }, { x: 5, y: value, z: 0 }, gridColor, 1);
      this.line3d({ x: value, y: -5, z: 0 }, { x: value, y: 5, z: 0 }, gridColor, 1);
    }
    const origin = { x: 0, y: 0, z: 0 };
    this.line3d({ x: -limit, y: 0, z: 0 }, origin, "rgba(255, 0, 0, 0.30)", 1.3, [4, 4]);
    this.line3d({ x: 0, y: -limit, z: 0 }, origin, "rgba(0, 167, 159, 0.34)", 1.3, [4, 4]);
    this.arrow3d(origin, { x: limit, y: 0, z: 0 }, "#ff0000", "x > 0", 2.4);
    this.arrow3d(origin, { x: 0, y: limit, z: 0 }, "#00a79f", "y > 0", 2.4);
  }

  private drawPoint(point: Vector3, label = "P"): void {
    const projected = this.project(point);
    const ctx = this.context;
    ctx.save();
    ctx.shadowColor = "rgba(181, 31, 31, 0.28)";
    ctx.shadowBlur = 15;
    ctx.fillStyle = "#b51f1f";
    ctx.beginPath();
    ctx.arc(projected.x, projected.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#413d3a";
    ctx.font = "700 13px Arial, sans-serif";
    ctx.fillText(label, projected.x + 10, projected.y - 10);
    ctx.restore();
  }

  private drawTrajectoryStart(): void {
    const start = frenetFrame(0);
    const halfWidth = 0.34;
    const capStart = {
      x: start.curvePoint.x - start.normal.x * halfWidth,
      y: start.curvePoint.y - start.normal.y * halfWidth,
      z: start.curvePoint.z - start.normal.z * halfWidth,
    };
    const capEnd = {
      x: start.curvePoint.x + start.normal.x * halfWidth,
      y: start.curvePoint.y + start.normal.y * halfWidth,
      z: start.curvePoint.z + start.normal.z * halfWidth,
    };
    this.line3d(capStart, capEnd, "#413d3a", 3.2);
    const marker = this.project(start.curvePoint);
    const ctx = this.context;
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#413d3a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(marker.x, marker.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = "700 12px Arial, sans-serif";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.94)";
    ctx.strokeText("Début · s = 0", marker.x + 10, marker.y - 9);
    ctx.fillStyle = "#413d3a";
    ctx.fillText("Début · s = 0", marker.x + 10, marker.y - 9);
    ctx.restore();
  }

  private canvasLabel(text: string, at: Vector3, color: string): void {
    this.screenLabel(text, this.project(at), color);
  }

  private screenLabel(text: string, projected: { x: number; y: number }, color: string): void {
    const ctx = this.context;
    ctx.save();
    ctx.font = ELEMENT_LABEL_FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.94)";
    ctx.strokeText(text, projected.x, projected.y);
    ctx.fillStyle = color;
    ctx.fillText(text, projected.x, projected.y);
    ctx.restore();
  }

  /**
   * Dessine la cellule [q, q + dq] issue de P : chaque arête suit une ligne de coordonnée,
   * d’où des faces courbes en coordonnées curvilignes.
   */
  private drawVolumeElement(map: (q: number[]) => Vector3, start: number[], deltas: number[], labels: string[]): void {
    const dims = start.length;
    const steps = 14;
    const at = (bits: number[]): Vector3 => map(start.map((value, index) => value + (bits[index] ?? 0) * (deltas[index] ?? 0)));
    const along = (axis: number, fixed: number[], from = 0, to = 1): Vector3[] =>
      Array.from({ length: steps + 1 }, (_, index) => {
        const bits = [...fixed];
        bits[axis] = from + (to - from) * index / steps;
        return at(bits);
      });
    const faceFill = "rgba(181, 31, 31, 0.10)";
    const pairs: Array<[number, number, number | null]> = dims === 2
      ? [[0, 1, null]]
      : [[0, 1, 2], [1, 2, 0], [0, 2, 1]];
    for (const [i, j, k] of pairs) {
      for (const side of k === null ? [0] : [0, 1]) {
        const base = Array.from({ length: dims }, () => 0);
        if (k !== null) base[k] = side;
        const bi = [...base]; bi[i] = 1;
        const bj = [...base]; bj[j] = 1;
        const loop = [
          ...along(i, base),
          ...along(j, bi),
          ...along(i, bj, 1, 0),
          ...along(j, base, 1, 0),
        ];
        this.fillPolygon3d(loop, faceFill, "transparent");
      }
    }
    const corners = Array.from({ length: 2 ** dims }, (_, index) => Array.from({ length: dims }, (_, bit) => (index >> bit) & 1));
    for (let axis = 0; axis < dims; axis += 1) {
      for (const corner of corners.filter((bits) => bits[axis] === 0)) {
        if (corner.every((bit) => bit === 0)) continue;
        this.polyline3d(along(axis, corner), "rgba(181, 31, 31, 0.55)", 1.2);
      }
    }
    const colors = ["#ff0000", "#00a79f", "#007480"];
    const ctx = this.context;
    ctx.save();
    ctx.font = ELEMENT_LABEL_FONT;
    const placed: Array<{ text: string; color: string; x: number; y: number; width: number }> = [];
    for (let axis = 0; axis < dims; axis += 1) {
      const edge = along(axis, Array.from({ length: dims }, () => 0));
      const color = colors[axis] ?? "#413d3a";
      this.polyline3d(edge, color, 3.2);
      // Étiquette placée au-delà du bout de l’arête, dans son prolongement.
      const text = labels[axis] ?? "";
      const width = ctx.measureText(text).width;
      const tail = this.project(edge[0] as Vector3);
      const tip = this.project(edge[steps] as Vector3);
      const direction = { x: tip.x - tail.x, y: tip.y - tail.y };
      const length = Math.hypot(direction.x, direction.y) || 1;
      const gap = 12 + width * 0.5 * Math.abs(direction.x) / length;
      placed.push({ text, color, x: tip.x + direction.x / length * gap, y: tip.y + direction.y / length * gap, width });
    }
    ctx.restore();
    // Deux arêtes presque parallèles à l’écran : on place leurs étiquettes côte à côte.
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const a = placed[i];
        const b = placed[j];
        if (!a || !b) continue;
        const minDx = (a.width + b.width) / 2 + 6;
        if (Math.abs(a.y - b.y) >= 16 || Math.abs(a.x - b.x) >= minDx) continue;
        const [left, right] = a.x <= b.x ? [a, b] : [b, a];
        const middle = (left.x + right.x) / 2;
        left.x = middle - minDx / 2;
        right.x = middle + minDx / 2;
      }
    }
    placed.forEach((label) => this.screenLabel(label.text, label, label.color));
  }

  private drawElementFor(system: CoordinateSystemId, values: Record<string, number>): void {
    const definition = systemById.get(system);
    if (!this.showElement || !definition) return;
    const { increments, canvasLabels } = definition.element;
    if (system === "frenet") {
      const s = values.s ?? 0;
      const ds = increments.s ?? 0;
      const arc = Array.from({ length: 21 }, (_, index) => frenetFrame(s + ds * index / 20).curvePoint);
      this.polyline3d(arc, "#ff0000", 5);
      const middle = frenetFrame(s + ds / 2);
      this.canvasLabel(canvasLabels[0] ?? "ds", {
        x: middle.curvePoint.x - middle.normal.x * 0.45,
        y: middle.curvePoint.y - middle.normal.y * 0.45,
        z: middle.curvePoint.z - middle.normal.z * 0.45,
      }, "#ff0000");
      return;
    }
    const keys = definition.parameters.map((parameter) => parameter.key);
    const map = (q: number[]): Vector3 => coordinatePoint(system, Object.fromEntries(keys.map((key, index) => [key, q[index] ?? 0])));
    this.drawVolumeElement(
      map,
      keys.map((key) => values[key] ?? 0),
      keys.map((key) => increments[key] ?? 0),
      canvasLabels,
    );
  }

  private drawCartesian(values: Record<string, number>): void {
    const point = coordinatePoint("cartesian", values);
    this.drawCartesianCube(point);
    this.drawAxes3d();
    const xPoint = { x: point.x, y: 0, z: 0 };
    const xyPoint = { x: point.x, y: point.y, z: 0 };
    const yPoint = { x: 0, y: point.y, z: 0 };
    this.line3d({ x: 0, y: 0, z: 0 }, xPoint, "#ff0000", 3);
    this.line3d(xPoint, xyPoint, "#00a79f", 3);
    this.line3d(yPoint, xyPoint, "rgba(65, 61, 58, 0.38)", 1.2, [5, 5]);
    this.line3d(xyPoint, point, "#007480", 3);
    this.line3d({ x: 0, y: 0, z: 0 }, point, "#b51f1f", 2.2);
    this.drawElementFor("cartesian", values);
    const basis = cartesianBasis();
    this.drawBasis3d(
      point,
      basis.first,
      basis.second,
      basis.third,
      ["êx", "êy", "êz"],
    );
    this.drawPoint(point);
  }

  private drawPolar(values: Record<string, number>): void {
    const radius = values.rho ?? 0;
    const angle = (values.phi ?? 0) * Math.PI / 180;
    const point = coordinatePoint("polar", values);
    const origin = { x: 0, y: 0, z: 0 };
    for (let ringRadius = 1; ringRadius <= 5; ringRadius += 1) {
      const ring = Array.from({ length: 97 }, (_, index) => {
        const ringAngle = index / 96 * Math.PI * 2;
        return { x: ringRadius * Math.cos(ringAngle), y: ringRadius * Math.sin(ringAngle), z: 0 };
      });
      this.polyline3d(ring, "rgba(65, 61, 58, 0.12)", 1);
    }
    this.drawAxes2d(5.3);
    this.line3d(point, { x: point.x, y: 0, z: 0 }, "rgba(65, 61, 58, 0.40)", 1.2, [5, 5]);
    this.line3d({ x: point.x, y: 0, z: 0 }, origin, "rgba(65, 61, 58, 0.40)", 1.2, [5, 5]);
    this.line3d(origin, point, "#b51f1f", 3);
    const arcRadius = Math.min(1.2, Math.max(radius * 0.34, 0.55));
    const arc = Array.from({ length: 33 }, (_, index) => {
      const arcAngle = angle * index / 32;
      return { x: arcRadius * Math.cos(arcAngle), y: arcRadius * Math.sin(arcAngle), z: 0 };
    });
    this.orientedArc3d(arc, "#007480", "φ", {
      x: (arcRadius + 0.18) * Math.cos(angle / 2),
      y: (arcRadius + 0.18) * Math.sin(angle / 2),
      z: 0,
    });
    this.drawElementFor("polar", values);
    const basis = polarBasis(values.phi ?? 0);
    this.drawBasis2d(
      point,
      basis.first,
      basis.second,
      ["êρ", "êφ"],
    );
    this.drawPoint(point);
  }

  private drawCylindrical(values: Record<string, number>): void {
    const radius = values.rho ?? 0;
    const phi = (values.phi ?? 0) * Math.PI / 180;
    const point = coordinatePoint("cylindrical", values);
    const base = { x: point.x, y: point.y, z: 0 };
    this.drawCylinderShade(radius, point.z);
    this.drawAxes3d();
    const circle = Array.from({ length: 97 }, (_, index) => {
      const angle = index / 96 * Math.PI * 2;
      return { x: radius * Math.cos(angle), y: radius * Math.sin(angle), z: 0 };
    });
    this.polyline3d(circle, "rgba(0, 167, 159, 0.55)", 1.5);
    this.line3d({ x: 0, y: 0, z: 0 }, base, "#b51f1f", 2.6);
    this.line3d(base, point, "#007480", 3);
    this.line3d({ x: 0, y: 0, z: point.z }, point, "rgba(65, 61, 58, 0.35)", 1.2, [5, 5]);
    const arcRadius = Math.min(1.2, Math.max(radius * 0.45, 0.6));
    const arc = Array.from({ length: 33 }, (_, index) => {
      const angle = phi * index / 32;
      return { x: arcRadius * Math.cos(angle), y: arcRadius * Math.sin(angle), z: 0 };
    });
    this.orientedArc3d(arc, "#ff0000", "φ", {
      x: (arcRadius + 0.18) * Math.cos(phi / 2),
      y: (arcRadius + 0.18) * Math.sin(phi / 2),
      z: 0,
    });
    this.drawElementFor("cylindrical", values);
    const basis = cylindricalBasis(values.phi ?? 0);
    this.drawBasis3d(
      point,
      basis.first,
      basis.second,
      basis.third,
      ["êρ", "êφ", "êz"],
    );
    this.drawPoint(point);
  }

  private drawSpherical(values: Record<string, number>): void {
    const radius = values.r ?? 0;
    const theta = (values.theta ?? 0) * Math.PI / 180;
    const phi = (values.phi ?? 0) * Math.PI / 180;
    this.drawSphereShade(radius);
    this.drawAxes3d();
    const equator = Array.from({ length: 97 }, (_, index) => {
      const angle = index / 96 * Math.PI * 2;
      return { x: radius * Math.cos(angle), y: radius * Math.sin(angle), z: 0 };
    });
    this.polyline3d(equator, "rgba(65, 61, 58, 0.18)", 1.1);
    const point = coordinatePoint("spherical", values);
    const base = { x: point.x, y: point.y, z: 0 };
    const latitudeRadius = radius * Math.sin(theta);
    const latitudeCircle = Array.from({ length: 97 }, (_, index) => {
      const angle = index / 96 * Math.PI * 2;
      return { x: latitudeRadius * Math.cos(angle), y: latitudeRadius * Math.sin(angle), z: point.z };
    });
    const longitudeCircle = Array.from({ length: 97 }, (_, index) => {
      const angle = index / 96 * Math.PI * 2;
      return {
        x: radius * Math.cos(angle) * Math.cos(phi),
        y: radius * Math.cos(angle) * Math.sin(phi),
        z: radius * Math.sin(angle),
      };
    });
    this.polyline3d(latitudeCircle, "rgba(0, 167, 159, 0.36)", 1.2);
    this.polyline3d(longitudeCircle, "rgba(181, 31, 31, 0.30)", 1.2);
    this.line3d({ x: 0, y: 0, z: 0 }, point, "#b51f1f", 3);
    this.line3d(base, point, "#007480", 1.4, [5, 5]);
    this.line3d({ x: 0, y: 0, z: 0 }, base, "rgba(255, 0, 0, 0.52)", 1.4, [5, 5]);
    const phiArc = Array.from({ length: 33 }, (_, index) => {
      const angle = phi * index / 32;
      return { x: 0.9 * Math.cos(angle), y: 0.9 * Math.sin(angle), z: 0 };
    });
    const thetaArc = Array.from({ length: 33 }, (_, index) => {
      const angle = theta * index / 32;
      return { x: 1.15 * Math.sin(angle) * Math.cos(phi), y: 1.15 * Math.sin(angle) * Math.sin(phi), z: 1.15 * Math.cos(angle) };
    });
    this.orientedArc3d(phiArc, "#ff0000", "φ", {
      x: 1.08 * Math.cos(phi / 2),
      y: 1.08 * Math.sin(phi / 2),
      z: 0,
    });
    this.orientedArc3d(thetaArc, "#007480", "θ", {
      x: 1.38 * Math.sin(theta / 2) * Math.cos(phi),
      y: 1.38 * Math.sin(theta / 2) * Math.sin(phi),
      z: 1.38 * Math.cos(theta / 2),
    });
    this.drawElementFor("spherical", values);
    const basis = sphericalBasis(values.theta ?? 0, values.phi ?? 0);
    this.drawBasis3d(
      point,
      basis.first,
      basis.second,
      basis.third,
      ["êᵣ", "êθ", "êφ"],
    );
    this.drawPoint(point);
  }

  private drawFrenet(values: Record<string, number>): void {
    this.origin = { x: this.width * 0.5, y: this.height * 0.76 };
    this.scale = Math.min(this.width / 11, this.height / 9.8) * this.zoom;
    const curve = Array.from({ length: 181 }, (_, index) => frenetFrame(index / 180 * 13).curvePoint);
    this.polyline3d(curve, "rgba(65, 61, 58, 0.42)", 2);
    this.drawTrajectoryStart();
    this.drawElementFor("frenet", values);
    const frame = frenetFrame(values.s ?? 0);
    const end = (direction: Vector3, length: number): Vector3 => ({
      x: frame.curvePoint.x + direction.x * length,
      y: frame.curvePoint.y + direction.y * length,
      z: frame.curvePoint.z + direction.z * length,
    });
    this.arrow3d(frame.curvePoint, end(frame.tangent, 1.5), "#ff0000", "êτ");
    this.arrow3d(frame.curvePoint, end(frame.normal, 1.5), "#00a79f", "ên");
    this.drawPoint(frame.curvePoint, "P");
  }
}

export function initCoordinateExplorer(root: HTMLElement, options: CoordinateExplorerOptions = {}): CoordinateExplorerController {
  const required = <T extends Element>(selector: string): T => {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Élément introuvable: ${selector}`);
    return element;
  };
  const values = Object.fromEntries(systems.map((system) => [system.id, { ...system.defaults }])) as Record<CoordinateSystemId, Record<string, number>>;
  let activeSystem: CoordinateSystemId = "cartesian";
  const elementToggle = required<HTMLInputElement>("#coordinate-element-toggle");
  const canvas = new CoordinateCanvas(required<HTMLCanvasElement>("#coordinate-canvas"));
  const controls = required<HTMLDivElement>("#coordinate-controls");

  const renderCanvasAndValues = () => {
    const system = systemById.get(activeSystem);
    if (!system) return;
    const currentValues = values[activeSystem];
    const point = coordinatePoint(activeSystem, currentValues);
    canvas.render(activeSystem, currentValues, elementToggle.checked);
    required<HTMLElement>("#coordinate-tuple").textContent = tupleFor(activeSystem, currentValues);
    required<HTMLElement>("#coordinate-cartesian").textContent = `P(${formatValue(point.x)}, ${formatValue(point.y)}, ${formatValue(point.z)}) m`;
    const readout = required<HTMLElement>("#coordinate-element-readout");
    readout.hidden = !elementToggle.checked;
    if (elementToggle.checked) {
      const { element } = system;
      const caption = system.parameters.map((parameter) =>
        `d${parameter.symbol} = ${formatValue(element.increments[parameter.key] ?? 0)}${parameter.unit === "°" ? "°" : ` ${parameter.unit}`}`,
      ).join(", ");
      required<HTMLElement>("#coordinate-element-caption").textContent = `Élément de ${element.kind} dessiné, pour ${caption}`;
      const unit = element.kind === "volume" ? "m³" : element.kind === "surface" ? "m²" : "m";
      const measure = activeSystem === "frenet"
        ? element.increments.s ?? 0
        : volumeElement(activeSystem, currentValues, element.increments).measure;
      const lhs = activeSystem === "frenet" ? element.symbol : element.formula.split(" = ")[1];
      required<HTMLElement>("#coordinate-element-value").textContent = `${lhs} = ${formatValue(measure, 3)} ${unit}`;
    }
  };

  const renderControls = () => {
    const system = systemById.get(activeSystem);
    if (!system) return;
    const currentValues = values[activeSystem];
    controls.innerHTML = system.parameters.map((parameter) => `
      <div class="parameter-row coordinate-parameter-row">
        <div class="parameter-row__label">
          <label for="coordinate-${parameter.key}-range"><span>${parameter.label}</span><em>${parameter.symbol}</em></label>
          <div class="number-field">
            <input id="coordinate-${parameter.key}-number" type="number" min="${parameter.min}" max="${parameter.max}" step="${parameter.step}" value="${currentValues[parameter.key]}" aria-label="${parameter.label}" />
            <span>${parameter.unit}</span>
          </div>
        </div>
        <input id="coordinate-${parameter.key}-range" class="range" type="range" min="${parameter.min}" max="${parameter.max}" step="${parameter.step}" value="${currentValues[parameter.key]}" aria-label="${parameter.label}" />
      </div>
    `).join("");

    for (const parameter of system.parameters) {
      const range = required<HTMLInputElement>(`#coordinate-${parameter.key}-range`);
      const number = required<HTMLInputElement>(`#coordinate-${parameter.key}-number`);
      const update = (raw: string) => {
        const parsed = Number(raw);
        if (!Number.isFinite(parsed)) return;
        const value = Math.max(parameter.min, Math.min(parameter.max, parsed));
        currentValues[parameter.key] = value;
        range.value = String(value);
        number.value = String(value);
        renderCanvasAndValues();
      };
      range.addEventListener("input", () => update(range.value));
      number.addEventListener("change", () => update(number.value));
    }
  };

  const renderSystem = () => {
    const system = systemById.get(activeSystem);
    if (!system) return;
    root.querySelectorAll<HTMLButtonElement>("[data-coordinate-system]").forEach((button) => {
      const selected = button.dataset.coordinateSystem === activeSystem;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    required<HTMLElement>("#coordinate-panel").setAttribute("aria-labelledby", `coordinate-tab-${activeSystem}`);
    required<HTMLElement>("#coordinate-symbol").textContent = symbolFor(activeSystem);
    required<HTMLElement>("#coordinate-control-title").textContent = system.title;
    required<HTMLElement>("#coordinate-control-subtitle").textContent = system.subtitle;
    required<HTMLElement>("#coordinate-title").textContent = system.title;
    required<HTMLElement>("#coordinate-description").textContent = system.description;
    required<HTMLElement>("#coordinate-dimension").textContent = activeSystem === "polar" ? "2D" : "3D";
    required<HTMLElement>("#coordinate-camera-hint").textContent = activeSystem === "polar"
      ? "Vue du haut fixe · molette pour zoomer"
      : "Clic gauche maintenu + glisser pour tourner · molette pour zoomer";
    required<HTMLButtonElement>("#coordinate-camera-reset").textContent = activeSystem === "polar"
      ? "Zoom initial"
      : "Vue initiale";
    const elementRow = elementToggle.checked
      ? [{ quantity: `Élément de ${system.element.kind}`, expression: system.element.formula }]
      : [];
    required<HTMLElement>("#coordinate-formulas").innerHTML = [...system.equations, ...elementRow].map((equation) => `
      <div class="coordinate-equation-row">
        <span class="coordinate-equation-label">${equation.quantity}</span>
        <span class="coordinate-equation-expression">${equation.expression}</span>
      </div>
    `).join("");
    required<HTMLElement>("#coordinate-element-toggle-label").textContent =
      `Afficher l’élément de ${system.element.kind} ${system.element.symbol}`;
    required<HTMLElement>("#coordinate-basis").innerHTML = system.basis.map((item, index) => `<div><i class="basis-dot basis-dot--${index + 1}"></i><span>${item}</span></div>`).join("");
    required<HTMLElement>("#coordinate-vector-legend").innerHTML = system.basis.map((item, index) =>
      `<span><i class="axis-swatch axis-swatch--${index === 0 ? "x" : index === 1 ? "y" : "z"}"></i>${item.split(":")[0]?.trim() ?? item}</span>`,
    ).join("");
    required<HTMLElement>("#coordinate-observation").textContent = elementToggle.checked
      ? system.element.observation
      : activeSystem === "frenet"
        ? `${system.observation} Pour la courbe affichée : κ = ${formatValue(frenetFrame(values.frenet.s ?? 0).curvature, 3)} m⁻¹.`
        : system.observation;
    renderControls();
    renderCanvasAndValues();
  };

  root.querySelectorAll<HTMLButtonElement>("[data-coordinate-system]").forEach((button) => {
    button.addEventListener("click", () => {
      activeSystem = button.dataset.coordinateSystem as CoordinateSystemId;
      renderSystem();
      options.onSystemChange?.(activeSystem);
    });
    button.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const currentIndex = systems.findIndex((system) => system.id === activeSystem);
      const direction = event.key === "ArrowRight" ? 1 : -1;
      const next = systems[(currentIndex + direction + systems.length) % systems.length];
      if (!next) return;
      activeSystem = next.id;
      renderSystem();
      options.onSystemChange?.(activeSystem);
      required<HTMLButtonElement>(`#coordinate-tab-${activeSystem}`).focus();
    });
  });

  required<HTMLButtonElement>("#coordinate-reset").addEventListener("click", () => {
    const system = systemById.get(activeSystem);
    if (!system) return;
    values[activeSystem] = { ...system.defaults };
    renderSystem();
  });

  elementToggle.addEventListener("change", renderSystem);

  required<HTMLButtonElement>("#coordinate-camera-reset").addEventListener("click", () => {
    canvas.resetView();
  });

  let resizeFrame = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(renderCanvasAndValues);
  }).observe(required<HTMLElement>(".coordinate-visual-card"));

  renderSystem();

  return {
    selectSystem(id) {
      if (id === activeSystem || !systemById.has(id as CoordinateSystemId)) return;
      activeSystem = id as CoordinateSystemId;
      renderSystem();
    },
    activeSystem: () => activeSystem,
  };
}
