// Onglet « Vecteurs » : somme et combinaison linéaire, produit scalaire et projection,
// produit vectoriel (polycopié, Introduction, « Rappels de calcul vectoriel »).

import { CANVAS_MATH_FONT, POLY, Viewport, enableDragging } from "./canvas";
import {
  addVectors,
  angleBetween,
  cross,
  dot,
  formatValue,
  norm,
  projection,
  scaleVector,
  subtractVectors,
  vector,
  type Vector3,
} from "./model";
import { bindSlider, required, sliderMarkup, valuesMarkup, type Slider } from "./ui";
import { resizeCanvas } from "../oscillators/plot";

export const VECTOR_MODES = ["sum", "dot", "cross"] as const;
export type VectorMode = (typeof VECTOR_MODES)[number];

const MODE_TITLES: Record<VectorMode, string> = {
  sum: "Somme et différence",
  dot: "Produit scalaire",
  cross: "Produit vectoriel",
};

const COLORS = { u: POLY.blue, v: POLY.red, result: POLY.green, projection: POLY.orange, lambda: POLY.purple };
const LIMIT = 4.5;

/** Vecteur fléché en HTML : flèche combinante U+20D7, centrée par DejaVu Sans. */
const vec = (letter: string): string => `<em class="math-sym">${letter}⃗</em>`;

export function vectorsMarkup(): string {
  const component = (name: string, label: string, value: number) => `
    <label class="math-component"><span>${label}</span>
      <input type="number" step="0.5" min="-${LIMIT}" max="${LIMIT}" value="${value}" data-vec-component="${name}" />
    </label>`;
  return `
    <div class="math-layout">
      <aside class="math-card math-controls" aria-label="Réglages des vecteurs">
        <div class="panel-heading">
          <div><span class="step-label">01</span><h2>Régler</h2></div>
          <button data-vec="reset" class="text-button" type="button">Réinitialiser</button>
        </div>
        <div class="segmented-control math-segmented math-segmented--3" role="group" aria-label="Opération">
          ${VECTOR_MODES.map((mode) => `<button type="button" data-vec-mode="${mode}" aria-pressed="${mode === "sum"}">${MODE_TITLES[mode]}</button>`).join("")}
        </div>
        <p class="math-hint">Faites glisser l’extrémité de ${vec("u")} ou de ${vec("v")}, ou tapez leurs composantes.</p>
        <div class="math-components">
          <span style="--math-color:${COLORS.u}">${vec("u")}</span>
          ${component("ux", "u<sub>x</sub>", 3)}${component("uy", "u<sub>y</sub>", 1)}
          <span style="--math-color:${COLORS.v}">${vec("v")}</span>
          ${component("vx", "v<sub>x</sub>", 1)}${component("vy", "v<sub>y</sub>", 2.5)}
        </div>
        <label class="math-toggle-line"><input type="checkbox" data-vec-toggle="snap" checked /> Accrocher à la grille (pas de 0,5)</label>
        <div data-vec-options="sum" class="math-options">
          <label class="math-toggle-line"><input type="checkbox" data-vec-toggle="difference" /> Différence ${vec("v")} − ${vec("u")}</label>
          <label class="math-toggle-line"><input type="checkbox" data-vec-toggle="lambda" /> Multiple λ${vec("u")}</label>
          <div data-vec="lambda-row">${sliderMarkup({ id: "math-vec-lambda", label: "Coefficient", symbol: "λ", min: -2, max: 2, step: 0.1, value: 1.5 })}</div>
        </div>
        <div data-vec-options="dot" class="math-options" hidden>
          <label class="math-toggle-line"><input type="checkbox" data-vec-toggle="projection" checked /> Projection de ${vec("u")} sur ${vec("v")}</label>
          <button type="button" class="button button--secondary" data-vec="perpendicular">Rendre ${vec("v")} perpendiculaire à ${vec("u")}</button>
        </div>
        <div data-vec-options="cross" class="math-options" hidden>
          <button type="button" class="button button--secondary" data-vec="swap">Échanger ${vec("u")} et ${vec("v")}</button>
          <p class="math-hint">Dans la vue 3D, faites glisser pour tourner le repère.</p>
        </div>
      </aside>

      <section class="math-workspace">
        <div class="math-grid math-grid--vectors">
          <section class="math-card">
            <div class="panel-heading"><div><span class="step-label">02</span><h2 data-vec="plane-title">Dans le plan (<em>O</em>, ê<sub>x</sub>, ê<sub>y</sub>)</h2></div></div>
            <canvas data-vec="plane" class="math-canvas math-canvas--square" aria-label="Vecteurs u et v dans le plan"></canvas>
          </section>
          <section class="math-card">
            <div class="panel-heading"><div><span class="step-label">03</span><h2>Calculer</h2></div></div>
            <div data-vec="formulas" class="math-formulas"></div>
            <p data-vec="note" class="math-note"></p>
          </section>
        </div>
        <section class="math-card" data-vec="space-card" hidden>
          <div class="panel-heading"><div><span class="step-label">04</span><h2>Dans l’espace : règle de la main droite</h2></div></div>
          <canvas data-vec="space" class="math-canvas math-canvas--space" aria-label="Vue en perspective de u, v et de leur produit vectoriel"></canvas>
          <p class="math-caption">Pouce de la main droite le long de ${vec("u")}, index le long de ${vec("v")} : le majeur donne ${vec("u")} × ${vec("v")}. Sa norme est l’aire du parallélogramme construit sur ${vec("u")} et ${vec("v")}.</p>
        </section>
        <p class="math-reference">Polycopié · Introduction, « Rappels de calcul vectoriel »</p>
      </section>
    </div>`;
}

const DEFAULTS = { u: vector(3, 1), v: vector(1, 2.5) };

export class VectorsTab {
  private mode: VectorMode = "sum";
  private u: Vector3 = { ...DEFAULTS.u };
  private v: Vector3 = { ...DEFAULTS.v };
  private lambda = 1.5;
  private toggles = { snap: true, difference: false, lambda: false, projection: true };
  private azimuth = -1.1;
  private elevation = 0.42;
  /** Cadrage de la vue 3D, figé pendant la rotation pour éviter un zoom qui « respire ». */
  private spaceFrame: { scale: number; x: number; y: number } | null = null;
  private rotating = false;
  private readonly plane: Viewport;
  private readonly space: HTMLCanvasElement;
  private readonly spaceContext: CanvasRenderingContext2D;
  private readonly lambdaSlider: Slider;

  constructor(private readonly root: HTMLElement) {
    this.plane = new Viewport(required(root, '[data-vec="plane"]'), { equalScale: true, minHeight: 280 });
    this.space = required(root, '[data-vec="space"]');
    const context = this.space.getContext("2d");
    if (!context) throw new Error("Canvas 2D indisponible");
    this.spaceContext = context;
    this.lambdaSlider = bindSlider(root, "math-vec-lambda", (value) => {
      this.lambda = value;
      this.render();
    });

    root.querySelectorAll<HTMLButtonElement>("[data-vec-mode]").forEach((button) => {
      button.addEventListener("click", () => this.setMode(button.dataset.vecMode as VectorMode));
    });
    root.querySelectorAll<HTMLInputElement>("[data-vec-component]").forEach((input) => {
      input.addEventListener("change", () => {
        const value = Number(input.value.replace(",", ".").replace("−", "-"));
        if (!Number.isFinite(value)) return this.render();
        const clamped = Math.max(-LIMIT, Math.min(LIMIT, value));
        const name = input.dataset.vecComponent ?? "";
        const target = name.startsWith("u") ? this.u : this.v;
        if (name.endsWith("x")) target.x = clamped;
        else target.y = clamped;
        this.render();
      });
    });
    root.querySelectorAll<HTMLInputElement>("[data-vec-toggle]").forEach((input) => {
      input.addEventListener("change", () => {
        this.toggles[input.dataset.vecToggle as keyof typeof this.toggles] = input.checked;
        this.render();
      });
    });
    required<HTMLButtonElement>(root, '[data-vec="reset"]').addEventListener("click", () => {
      this.u = { ...DEFAULTS.u };
      this.v = { ...DEFAULTS.v };
      this.lambda = 1.5;
      this.lambdaSlider.set(1.5);
      this.render();
    });
    required<HTMLButtonElement>(root, '[data-vec="perpendicular"]').addEventListener("click", () => {
      // v⃗ devient k (−u_y, u_x), k entier non nul de même signe que l’orientation actuelle :
      // exactement perpendiculaire à u⃗ et sur la grille si u⃗ y est (si u⃗ ≠ 0⃗).
      const uLength = norm(this.u);
      if (uLength === 0) return;
      const sign = this.u.x * this.v.y - this.u.y * this.v.x >= 0 ? 1 : -1;
      let k = Math.max(1, Math.round(norm(this.v) / uLength));
      while (k > 1 && k * Math.max(Math.abs(this.u.x), Math.abs(this.u.y)) > LIMIT) k -= 1;
      this.v = vector(-sign * k * this.u.y, sign * k * this.u.x);
      this.render();
    });
    required<HTMLButtonElement>(root, '[data-vec="swap"]').addEventListener("click", () => {
      [this.u, this.v] = [this.v, this.u];
      this.render();
    });

    enableDragging(
      this.plane,
      () => [
        { id: "v" as const, x: this.plane.px(this.v.x), y: this.plane.py(this.v.y) },
        { id: "u" as const, x: this.plane.px(this.u.x), y: this.plane.py(this.u.y) },
      ],
      (id, world) => {
        const snap = (value: number) => (this.toggles.snap ? Math.round(value * 2) / 2 : Number(value.toFixed(2)));
        const target = id === "u" ? this.u : this.v;
        target.x = Math.max(-LIMIT, Math.min(LIMIT, snap(world.x)));
        target.y = Math.max(-LIMIT, Math.min(LIMIT, snap(world.y)));
        this.render();
      },
    );
    this.enableRotation();
  }

  get activeMode(): VectorMode {
    return this.mode;
  }

  setMode(mode: VectorMode): void {
    if (!VECTOR_MODES.includes(mode)) return;
    this.mode = mode;
    this.root.querySelectorAll<HTMLButtonElement>("[data-vec-mode]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.vecMode === mode));
    });
    this.root.querySelectorAll<HTMLElement>("[data-vec-options]").forEach((element) => {
      element.hidden = element.dataset.vecOptions !== mode;
    });
    required<HTMLElement>(this.root, '[data-vec="space-card"]').hidden = mode !== "cross";
    this.render();
  }

  render(): void {
    this.root.querySelectorAll<HTMLInputElement>("[data-vec-component]").forEach((input) => {
      const name = input.dataset.vecComponent ?? "";
      const source = name.startsWith("u") ? this.u : this.v;
      if (document.activeElement !== input) input.value = String(name.endsWith("x") ? source.x : source.y);
    });
    required<HTMLElement>(this.root, '[data-vec="lambda-row"]').hidden = !this.toggles.lambda;
    this.renderPlane();
    this.renderFormulas();
    if (this.mode === "cross") this.renderSpace();
  }

  private renderPlane(): void {
    const view = this.plane;
    view.begin({ xMin: -5, xMax: 5, yMin: -5, yMax: 5 });
    view.drawAxes({ xLabel: "x", yLabel: "y" });
    const { u, v } = this;

    if (this.mode === "sum") {
      const sum = addVectors(u, v);
      // Règle du parallélogramme : v⃗ translaté au bout de u⃗, et u⃗ au bout de v⃗.
      view.segment(u.x, u.y, sum.x, sum.y, COLORS.v, 1.6, [6, 5]);
      view.segment(v.x, v.y, sum.x, sum.y, COLORS.u, 1.6, [6, 5]);
      view.vector(0, 0, sum.x, sum.y, COLORS.result, 3.4);
      view.label("u⃗ + v⃗", sum.x, sum.y, COLORS.result, { dx: 8, dy: -10, bold: true });
      if (this.toggles.difference) {
        const difference = subtractVectors(v, u);
        view.vector(u.x, u.y, v.x, v.y, POLY.rouge, 2.6);
        view.label("v⃗ − u⃗", (u.x + v.x) / 2, (u.y + v.y) / 2, POLY.rouge, { dx: 6, dy: 12 });
        view.vector(0, 0, difference.x, difference.y, `${POLY.rouge}66`, 2);
      }
      if (this.toggles.lambda) {
        const multiple = scaleVector(u, this.lambda);
        // Large et translucide : u⃗ reste visible quand λu⃗ lui est superposé.
        view.vector(0, 0, multiple.x, multiple.y, `${COLORS.lambda}88`, 7);
        view.label(`${formatValue(this.lambda, 1)} u⃗`, multiple.x, multiple.y, COLORS.lambda, { dx: 8, dy: 12 });
      }
    }

    if (this.mode === "dot") {
      const theta = angleBetween(u, v);
      if (Number.isFinite(theta)) this.angleArc(theta);
      if (this.toggles.projection && norm(v) > 0) {
        const p = projection(u, v);
        // Droite portant v⃗, perpendiculaire abaissée depuis l’extrémité de u⃗.
        const direction = scaleVector(v, 1 / norm(v));
        view.segment(-6 * direction.x, -6 * direction.y, 6 * direction.x, 6 * direction.y, "rgba(166, 61, 64, 0.25)", 1.2);
        view.segment(u.x, u.y, p.x, p.y, POLY.ink, 1.2, [4, 4]);
        view.vector(0, 0, p.x, p.y, COLORS.projection, 5);
        view.label("proj", p.x, p.y, COLORS.projection, { dx: 6, dy: 14, size: 12, italic: false });
        this.rightAngle(p, direction, subtractVectors(u, p));
      }
    }

    if (this.mode === "cross") {
      const sum = addVectors(u, v);
      const ctx = view.ctx;
      const z = cross(u, v).z;
      ctx.save();
      ctx.fillStyle = z >= 0 ? "rgba(57, 115, 90, 0.16)" : "rgba(166, 61, 64, 0.14)";
      ctx.beginPath();
      ctx.moveTo(view.px(0), view.py(0));
      ctx.lineTo(view.px(u.x), view.py(u.y));
      ctx.lineTo(view.px(sum.x), view.py(sum.y));
      ctx.lineTo(view.px(v.x), view.py(v.y));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      view.segment(u.x, u.y, sum.x, sum.y, COLORS.v, 1.2, [5, 4]);
      view.segment(v.x, v.y, sum.x, sum.y, COLORS.u, 1.2, [5, 4]);
      this.orientationSymbol(z, sum);
    }

    view.vector(0, 0, v.x, v.y, COLORS.v, 3.2);
    view.vector(0, 0, u.x, u.y, COLORS.u, 3.2);
    view.handle(u.x, u.y, COLORS.u);
    view.handle(v.x, v.y, COLORS.v);
    view.label("u⃗", u.x, u.y, COLORS.u, { dx: 12, dy: -12, bold: true, size: 16 });
    view.label("v⃗", v.x, v.y, COLORS.v, { dx: 12, dy: -12, bold: true, size: 16 });
  }

  private angleArc(theta: number): void {
    const view = this.plane;
    const start = Math.atan2(this.u.y, this.u.x);
    const end = Math.atan2(this.v.y, this.v.x);
    // Arc dans le sens où l’écart vaut θ ∈ [0, π].
    let delta = end - start;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    const radius = 0.9;
    const ctx = view.ctx;
    ctx.save();
    ctx.strokeStyle = POLY.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(view.px(0), view.py(0), radius * view.unit, -start, -(start + delta), delta > 0);
    ctx.stroke();
    ctx.restore();
    const middle = start + delta / 2;
    view.label(`θ = ${formatValue((theta * 180) / Math.PI, 0)}°`, (radius + 0.25) * Math.cos(middle), (radius + 0.25) * Math.sin(middle), POLY.ink, { align: Math.cos(middle) >= 0 ? "left" : "right", size: 13 });
  }

  private rightAngle(corner: Vector3, along: Vector3, toward: Vector3): void {
    const length = norm(toward);
    if (length < 0.2) return;
    const size = 0.22;
    const a = scaleVector(along, size * (dot(along, scaleVector(corner, -1)) >= 0 ? 1 : -1));
    const b = scaleVector(toward, size / length);
    const view = this.plane;
    const ctx = view.ctx;
    ctx.save();
    ctx.strokeStyle = POLY.ink;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(view.px(corner.x + a.x), view.py(corner.y + a.y));
    ctx.lineTo(view.px(corner.x + a.x + b.x), view.py(corner.y + a.y + b.y));
    ctx.lineTo(view.px(corner.x + b.x), view.py(corner.y + b.y));
    ctx.stroke();
    ctx.restore();
  }

  /** ⊙ (vers l’observateur) ou ⊗ (dans la feuille) au centre du parallélogramme. */
  private orientationSymbol(z: number, sum: Vector3): void {
    if (Math.abs(z) < 1e-9) return;
    const view = this.plane;
    const ctx = view.ctx;
    const x = view.px(sum.x / 2);
    const y = view.py(sum.y / 2);
    const color = z > 0 ? POLY.green : POLY.red;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = "#ffffff";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    if (z > 0) {
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, 2 * Math.PI);
      ctx.fill();
    } else {
      const d = 13 / Math.SQRT2;
      ctx.beginPath();
      ctx.moveTo(x - d, y - d);
      ctx.lineTo(x + d, y + d);
      ctx.moveTo(x + d, y - d);
      ctx.lineTo(x - d, y + d);
      ctx.stroke();
    }
    ctx.restore();
    view.label("u⃗ × v⃗", sum.x / 2, sum.y / 2, color, { dx: 18, dy: -7, size: 13 });
    view.label(`aire = ${formatValue(Math.abs(z), 2)}`, sum.x / 2, sum.y / 2, color, { dx: 18, dy: 10, size: 12, italic: false });
  }

  private renderFormulas(): void {
    const { u, v } = this;
    const f = (value: number) => formatValue(value, 2);
    const p = (value: number) => (value < 0 ? `(${f(value)})` : f(value));
    const formulas = required<HTMLElement>(this.root, '[data-vec="formulas"]');
    const note = required<HTMLElement>(this.root, '[data-vec="note"]');
    const components = `<p class="math-formula">${vec("u")} = (${f(u.x)}, ${f(u.y)}) &nbsp;·&nbsp; ${vec("v")} = (${f(v.x)}, ${f(v.y)})</p>`;
    const norms = valuesMarkup([
      [`‖${vec("u")}‖ = √(u<sub>x</sub>² + u<sub>y</sub>²)`, f(norm(u))],
      [`‖${vec("v")}‖`, f(norm(v))],
    ]);

    if (this.mode === "sum") {
      const sum = addVectors(u, v);
      const difference = subtractVectors(v, u);
      const multiple = scaleVector(u, this.lambda);
      formulas.innerHTML = `${components}
        <p class="math-formula math-formula--main">${vec("u")} + ${vec("v")} = (u<sub>x</sub> + v<sub>x</sub>) ê<sub>x</sub> + (u<sub>y</sub> + v<sub>y</sub>) ê<sub>y</sub></p>
        <dl class="math-values">${valuesMarkup([
          [`${vec("u")} + ${vec("v")}`, `(${f(sum.x)}, ${f(sum.y)})`],
          ...(this.toggles.difference ? [[`${vec("v")} − ${vec("u")}`, `(${f(difference.x)}, ${f(difference.y)})`] as [string, string]] : []),
          ...(this.toggles.lambda ? [[`λ${vec("u")} avec λ = ${f(this.lambda)}`, `(${f(multiple.x)}, ${f(multiple.y)})`] as [string, string]] : []),
          [`‖${vec("u")} + ${vec("v")}‖`, f(norm(sum))],
          ["‖u⃗‖ + ‖v⃗‖", f(norm(u) + norm(v))],
        ])}</dl>`;
      note.textContent = "Les opérations se font composante par composante. La norme de la somme ne dépasse jamais la somme des normes : l’égalité n’a lieu que si u⃗ et v⃗ ont même direction et même sens.";
      return;
    }

    if (this.mode === "dot") {
      const product = dot(u, v);
      const theta = angleBetween(u, v);
      const proj = projection(u, v);
      const perpendicular = Math.abs(product) < 1e-9 && norm(u) > 0 && norm(v) > 0;
      formulas.innerHTML = `${components}
        <p class="math-formula math-formula--main">${vec("u")} · ${vec("v")} = u<sub>x</sub>v<sub>x</sub> + u<sub>y</sub>v<sub>y</sub> = ‖${vec("u")}‖ ‖${vec("v")}‖ cos θ</p>
        <dl class="math-values">${valuesMarkup([
          ["Par les composantes", `${f(u.x)}·${p(v.x)} + ${f(u.y)}·${p(v.y)} = <strong class="${perpendicular ? "math-zero" : ""}">${f(product)}</strong>`],
          ["Par les normes et l’angle", Number.isFinite(theta) ? `${f(norm(u))} × ${f(norm(v))} × cos(${formatValue((theta * 180) / Math.PI, 1)}°) = ${f(norm(u) * norm(v) * Math.cos(theta))}` : "angle non défini"],
          [`proj<sub>${vec("v")}</sub>(${vec("u")}) = (${vec("u")} · ${vec("v")} / ‖${vec("v")}‖²) ${vec("v")}`, `(${f(proj.x)}, ${f(proj.y)})`],
        ])}</dl>
        <dl class="math-values">${norms}</dl>`;
      note.innerHTML = perpendicular
        ? `<strong>${vec("u")} · ${vec("v")} = 0 : les deux vecteurs sont perpendiculaires.</strong>`
        : !Number.isFinite(theta)
          ? "Un des vecteurs est nul : le produit scalaire vaut 0, mais l’angle n’est pas défini. C’est le petit piège du quiz !"
          : product > 0
            ? "θ < 90° : le produit scalaire est positif, la projection est dans le sens de v⃗."
            : "θ > 90° : le produit scalaire est négatif, la projection est dans le sens opposé à v⃗.";
      return;
    }

    const w = cross(u, v);
    const theta = angleBetween(u, v);
    formulas.innerHTML = `${components}
      <p class="math-formula math-formula--main">${vec("u")} × ${vec("v")} = (u<sub>y</sub>v<sub>z</sub> − u<sub>z</sub>v<sub>y</sub>, u<sub>z</sub>v<sub>x</sub> − u<sub>x</sub>v<sub>z</sub>, u<sub>x</sub>v<sub>y</sub> − u<sub>y</sub>v<sub>x</sub>)</p>
      <dl class="math-values">${valuesMarkup([
        ["Avec u<sub>z</sub> = v<sub>z</sub> = 0", `(0, 0, ${f(u.x)}·${p(v.y)} − ${f(u.y)}·${p(v.x)}) = (0, 0, <strong>${f(w.z)}</strong>)`],
        [`‖${vec("u")} × ${vec("v")}‖ = ‖${vec("u")}‖ ‖${vec("v")}‖ |sin θ|`, Number.isFinite(theta) ? `${f(norm(u))} × ${f(norm(v))} × ${f(Math.abs(Math.sin(theta)))} = ${f(norm(w))}` : "0"],
        ["Aire du parallélogramme", f(Math.abs(w.z))],
      ])}</dl>`;
    note.innerHTML = Math.abs(w.z) < 1e-9
      ? `${vec("u")} et ${vec("v")} sont colinéaires : ${vec("u")} × ${vec("v")} = 0⃗.`
      : w.z > 0
        ? `${vec("u")} × ${vec("v")} est dirigé selon +ê<sub>z</sub> : il sort de la feuille (⊙). Échangez ${vec("u")} et ${vec("v")} : le sens s’inverse.`
        : `${vec("u")} × ${vec("v")} est dirigé selon −ê<sub>z</sub> : il rentre dans la feuille (⊗). Échangez ${vec("u")} et ${vec("v")} : le sens s’inverse.`;
  }

  /* ───────────── Vue 3D (projection orthographique) ───────────── */

  private enableRotation(): void {
    let last: { x: number; y: number } | null = null;
    this.space.addEventListener("pointerdown", (event) => {
      last = { x: event.clientX, y: event.clientY };
      this.rotating = true;
      this.space.setPointerCapture(event.pointerId);
      this.space.classList.add("is-dragging");
    });
    this.space.addEventListener("pointermove", (event) => {
      if (!last) return;
      this.azimuth -= (event.clientX - last.x) * 0.01;
      this.elevation = Math.max(-1.4, Math.min(1.4, this.elevation + (event.clientY - last.y) * 0.01));
      last = { x: event.clientX, y: event.clientY };
      this.renderSpace();
    });
    const release = () => {
      last = null;
      this.rotating = false;
      this.space.classList.remove("is-dragging");
    };
    this.space.addEventListener("pointerup", release);
    this.space.addEventListener("pointercancel", release);
  }

  private renderSpace(): void {
    const ctx = this.spaceContext;
    const { width, height } = resizeCanvas(this.space, ctx, 260, 240);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    const { u, v } = this;
    const w = cross(u, v);
    // Le produit vectoriel est une aire : on le réduit pour qu’il tienne dans la vue.
    const longest = Math.max(norm(u), norm(v), 1);
    const wScale = norm(w) > 0 ? Math.min(1, (1.2 * longest) / norm(w)) : 1;
    const shownW = scaleVector(w, wScale);
    // Plan quadrillé à la taille de u⃗ et v⃗ ; 46 px réservés en bas pour la légende.
    const extent = Math.max(longest, 2) * 1.2;
    const usable = height - 46;
    const a = this.azimuth;
    const e = this.elevation;
    const right = vector(-Math.sin(a), Math.cos(a), 0);
    const up = vector(-Math.sin(e) * Math.cos(a), -Math.sin(e) * Math.sin(a), Math.cos(e));
    if (!this.rotating || !this.spaceFrame) {
      // Boîte englobante (à l’échelle 1) des points dessinés, puis cadrage centré.
      const points = [
        vector(-extent, -extent, 0), vector(extent, -extent, 0), vector(extent, extent, 0), vector(-extent, extent, 0),
        vector(0, 0, extent), u, v, addVectors(u, v), shownW,
      ];
      const xs = points.map((p) => dot(p, right));
      const ys = points.map((p) => dot(p, up));
      const [xMin, xMax, yMin, yMax] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const scale = Math.min((width - 60) / (xMax - xMin), (usable - 40) / (yMax - yMin));
      this.spaceFrame = { scale, x: width / 2 - (scale * (xMin + xMax)) / 2, y: 12 + usable / 2 + (scale * (yMin + yMax)) / 2 };
    }
    const frame = this.spaceFrame;
    const project = (p: Vector3) => ({ x: frame.x + frame.scale * dot(p, right), y: frame.y - frame.scale * dot(p, up) });

    const segment = (from: Vector3, to: Vector3, color: string, lineWidth: number, dash: number[] = []) => {
      const p = project(from);
      const q = project(to);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.setLineDash(dash);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
      ctx.restore();
    };
    const arrow = (to: Vector3, color: string, lineWidth: number, label: string) => {
      const origin = project(vector(0, 0, 0));
      const tip = project(to);
      const length = Math.hypot(tip.x - origin.x, tip.y - origin.y);
      if (length < 2) return;
      const angle = Math.atan2(tip.y - origin.y, tip.x - origin.x);
      const head = Math.min(12, length * 0.4);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      ctx.lineTo(tip.x - Math.cos(angle) * head * 0.8, tip.y - Math.sin(angle) * head * 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(tip.x - head * Math.cos(angle - 0.38), tip.y - head * Math.sin(angle - 0.38));
      ctx.lineTo(tip.x - head * Math.cos(angle + 0.38), tip.y - head * Math.sin(angle + 0.38));
      ctx.closePath();
      ctx.fill();
      ctx.font = `italic 700 15px ${CANVAS_MATH_FONT}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.strokeText(label, tip.x + 7, tip.y - 8);
      ctx.fillText(label, tip.x + 7, tip.y - 8);
      ctx.restore();
    };

    // Plan (O, ê_x, ê_y) quadrillé.
    ctx.save();
    const corner = (x: number, y: number) => project(vector(x, y, 0));
    ctx.fillStyle = "rgba(36, 91, 120, 0.05)";
    ctx.beginPath();
    const c = [corner(-extent, -extent), corner(extent, -extent), corner(extent, extent), corner(-extent, extent)];
    ctx.moveTo(c[0]!.x, c[0]!.y);
    for (const point of c.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    for (let k = -Math.floor(extent); k <= Math.floor(extent); k += 1) {
      segment(vector(k, -extent, 0), vector(k, extent, 0), POLY.grid, 1);
      segment(vector(-extent, k, 0), vector(extent, k, 0), POLY.grid, 1);
    }

    // Axes du repère.
    for (const [axis, label] of [[vector(1, 0, 0), "x"], [vector(0, 1, 0), "y"], [vector(0, 0, 1), "z"]] as const) {
      segment(scaleVector(axis, -extent * 0.15), scaleVector(axis, extent), POLY.axis, 1.2);
      const tip = project(scaleVector(axis, extent));
      ctx.font = `italic 13px ${CANVAS_MATH_FONT}`;
      ctx.fillStyle = POLY.muted;
      ctx.fillText(label, tip.x + 4, tip.y - 4);
    }

    // Parallélogramme et vecteurs.
    const sum = addVectors(u, v);
    ctx.save();
    ctx.fillStyle = w.z >= 0 ? "rgba(57, 115, 90, 0.18)" : "rgba(166, 61, 64, 0.16)";
    ctx.beginPath();
    const quad = [vector(0, 0, 0), u, sum, v].map(project);
    ctx.moveTo(quad[0]!.x, quad[0]!.y);
    for (const point of quad.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = w.z >= 0 ? "rgba(57, 115, 90, 0.7)" : "rgba(166, 61, 64, 0.7)";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.restore();
    // Aire du parallélogramme = ‖u⃗ × v⃗‖, en légende (pastille de la couleur du parallélogramme).
    if (norm(w) > 1e-9) {
      const color = w.z >= 0 ? POLY.green : POLY.red;
      ctx.save();
      ctx.fillStyle = w.z >= 0 ? "rgba(57, 115, 90, 0.3)" : "rgba(166, 61, 64, 0.28)";
      ctx.fillRect(10, height - 40, 18, 14);
      ctx.font = `600 13px ${CANVAS_MATH_FONT}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = color;
      ctx.fillText(`Aire du parallélogramme = ‖u⃗ × v⃗‖ = ${formatValue(norm(w), 2)}`, 36, height - 33);
      ctx.restore();
    }
    arrow(u, COLORS.u, 3, "u⃗");
    arrow(v, COLORS.v, 3, "v⃗");
    if (norm(w) > 1e-9) arrow(shownW, COLORS.result, 3.6, "u⃗ × v⃗");
    ctx.font = `12px ${CANVAS_MATH_FONT}`;
    ctx.fillStyle = POLY.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(wScale < 1 ? `u⃗ × v⃗ dessiné à l’échelle ×${formatValue(wScale, 2)} (c’est une aire)` : "Faites glisser pour tourner la vue", 10, height - 8);
  }
}
