// Onglet « Trigonométrie » : cercle trigonométrique (figure « Cercle trigonométrique et fonctions
// associées » du polycopié), courbes sin, cos, tan et identités usuelles.

import { POLY, Viewport, enableDragging } from "./canvas";
import { REMARKABLE_ANGLES, formatValue, normalizeAngle, remarkableAngle } from "./model";
import { bindSlider, required, sliderMarkup, valuesMarkup, type Slider } from "./ui";

const TAU = 2 * Math.PI;

export function trigonometryMarkup(): string {
  return `
    <div class="math-layout">
      <aside class="math-card math-controls" aria-label="Réglages de la trigonométrie">
        <div class="panel-heading"><div><span class="step-label">01</span><h2>Régler</h2></div></div>
        <p class="math-hint">Déplacez le point <em>P</em> sur le cercle, ou réglez l’angle ci-dessous.</p>
        <div class="math-parameters">
          ${sliderMarkup({ id: "math-trig-theta", label: "Angle", symbol: "θ", unit: "rad", min: 0, max: 6.28, step: 0.01, value: 0.7 })}
        </div>
        <p class="math-subtitle">Angles remarquables</p>
        <div class="math-chips" role="group" aria-label="Angles remarquables">
          ${REMARKABLE_ANGLES.map((angle) => `<button type="button" data-trig-angle="${angle.value}" aria-pressed="false">${angle.label}</button>`).join("")}
        </div>
        <p class="math-subtitle">Afficher</p>
        <div class="math-toggles">
          <label><input type="checkbox" data-trig-toggle="tan" checked /> Tangente tan θ</label>
          <label><input type="checkbox" data-trig-toggle="arc" /> Longueur d’arc <span class="math-sym">s = Rθ</span></label>
          <label><input type="checkbox" data-trig-toggle="symmetry" /> Angles associés : π − θ, π + θ, −θ</label>
        </div>
      </aside>

      <section class="math-workspace">
        <div class="math-grid math-grid--circle">
          <section class="math-card">
            <div class="panel-heading"><div><span class="step-label">02</span><h2>Cercle trigonométrique</h2></div></div>
            <canvas data-trig="circle" class="math-canvas math-canvas--square" aria-label="Cercle trigonométrique de rayon 1"></canvas>
          </section>
          <section class="math-card">
            <div class="panel-heading"><div><span class="step-label">03</span><h2>Lire les valeurs</h2></div></div>
            <dl data-trig="values" class="math-values"></dl>
            <p data-trig="exact" class="math-note"></p>
            <div class="math-legend">
              <span style="--math-color:${POLY.green}"><i></i>cos θ : projection sur l’axe horizontal</span>
              <span style="--math-color:${POLY.purple}"><i></i>sin θ : projection sur l’axe vertical</span>
              <span style="--math-color:${POLY.orange}"><i></i>tan θ : segment sur la tangente en (1, 0)</span>
            </div>
          </section>
        </div>

        <section class="math-card">
          <div class="panel-heading"><div><span class="step-label">04</span><h2>Courbes sin θ, cos θ et tan θ</h2></div></div>
          <canvas data-trig="graph" class="math-canvas" aria-label="Courbes de sin, cos et tan entre 0 et 2π"></canvas>
          <p class="math-caption">Le trait vertical suit l’angle θ. Faites un tour complet : sin et cos sont périodiques de période 2π, tan de période π.</p>
        </section>

        <section class="math-card">
          <div class="panel-heading"><div><span class="step-label">≡</span><h2>Identités du cours</h2></div></div>
          <div data-trig="identities" class="math-identities"></div>
          <p class="math-reference">Polycopié · Introduction, « Rappels de trigonométrie »</p>
        </section>
      </section>
    </div>`;
}

/** Valeur exacte écrite « a/b » (√2/2, 3π/4, −√3/3) en fraction HTML empilée. */
export function exactHtml(text: string): string {
  const match = /^(−?)(.+)\/(\d+)$/.exec(text);
  if (!match) return text;
  const [, sign, numerator, denominator] = match;
  return `${sign}<span class="math-fraction"><span>${numerator}</span><span>${denominator}</span></span>`;
}

export class TrigonometryTab {
  private theta = 0.7;
  private show = { tan: true, arc: false, symmetry: false };
  private readonly circle: Viewport;
  private readonly graph: Viewport;
  private readonly slider: Slider;

  constructor(private readonly root: HTMLElement) {
    this.circle = new Viewport(required(root, '[data-trig="circle"]'), { equalScale: true, minHeight: 260 });
    this.graph = new Viewport(required(root, '[data-trig="graph"]'), { padding: { top: 14, right: 18, bottom: 22, left: 34 }, minHeight: 200 });
    this.slider = bindSlider(root, "math-trig-theta", (value) => this.setTheta(value));
    root.querySelectorAll<HTMLButtonElement>("[data-trig-angle]").forEach((button) => {
      button.addEventListener("click", () => this.setTheta(Number(button.dataset.trigAngle)));
    });
    root.querySelectorAll<HTMLInputElement>("[data-trig-toggle]").forEach((input) => {
      input.addEventListener("change", () => {
        this.show[input.dataset.trigToggle as keyof typeof this.show] = input.checked;
        this.render();
      });
    });
    enableDragging(
      this.circle,
      () => [{ id: "P" as const, x: this.circle.px(Math.cos(this.theta)), y: this.circle.py(Math.sin(this.theta)) }],
      (_, world) => {
        // Accroche douce aux angles remarquables (à 2° près).
        let angle = normalizeAngle(Math.atan2(world.y, world.x));
        const snap = REMARKABLE_ANGLES.find((item) => Math.abs(item.value - angle) < (2 * Math.PI) / 180);
        if (snap) angle = snap.value;
        this.setTheta(angle);
      },
      { radius: 30 },
    );
  }

  private setTheta(value: number): void {
    this.theta = normalizeAngle(value);
    this.slider.set(this.theta);
    this.render();
  }

  render(): void {
    this.renderCircle();
    this.renderGraph();
    this.renderValues();
  }

  private renderCircle(): void {
    const view = this.circle;
    view.begin({ xMin: -1.35, xMax: this.show.tan ? 1.75 : 1.45, yMin: -1.35, yMax: 1.35 });
    const { ctx } = view;
    const theta = this.theta;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    // Axes et cercle unité.
    ctx.strokeStyle = POLY.grid;
    ctx.lineWidth = 1;
    for (const value of [-1, -0.5, 0.5, 1]) {
      view.line(value, -1.3, value, 1.3);
      view.line(-1.3, value, view.visible.xMax, value);
    }
    ctx.strokeStyle = POLY.axis;
    ctx.lineWidth = 1.3;
    view.line(-1.3, 0, view.visible.xMax - 0.05, 0);
    view.line(0, -1.3, 0, 1.3);
    view.arrowHead(view.px(view.visible.xMax - 0.05), view.py(0), 0, POLY.axis, 8);
    view.arrowHead(view.px(0), view.py(1.3), -Math.PI / 2, POLY.axis, 8);
    ctx.strokeStyle = POLY.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(view.px(0), view.py(0), view.unit, 0, TAU);
    ctx.stroke();
    view.label("1", 1, 0, POLY.muted, { dx: 4, dy: 10, size: 12, italic: false });
    view.label("−1", -1, 0, POLY.muted, { dx: -18, dy: 10, size: 12, italic: false });
    view.label("1", 0, 1, POLY.muted, { dx: -12, dy: -8, size: 12, italic: false });
    view.label("−1", 0, -1, POLY.muted, { dx: -20, dy: 8, size: 12, italic: false });
    view.label("O", 0, 0, POLY.ink, { dx: -14, dy: 10, size: 13 });

    // Angles associés (points estompés).
    if (this.show.symmetry) {
      const associated: Array<[number, string]> = [[Math.PI - theta, "π − θ"], [Math.PI + theta, "π + θ"], [-theta, "−θ"]];
      for (const [angle, text] of associated) {
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        view.segment(0, 0, x, y, "#b9c7d0", 1.6, [5, 4]);
        view.point(x, y, "#8aa3b3", 4.5);
        view.label(text, x, y, "#5d7a8c", { dx: x >= 0 ? 8 : -8, dy: y >= 0 ? -10 : 12, align: x >= 0 ? "left" : "right", size: 12, italic: false });
      }
    }

    // Longueur d’arc.
    if (this.show.arc) {
      ctx.save();
      ctx.strokeStyle = `${POLY.yellow}`;
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(view.px(0), view.py(0), view.unit, 0, -theta, true);
      ctx.stroke();
      ctx.restore();
      const middle = theta / 2;
      view.label(`s = Rθ = ${formatValue(theta, 2)}`, 1.24 * Math.cos(middle), 1.24 * Math.sin(middle), "#9a6c0f", { align: Math.cos(middle) >= 0 ? "left" : "right", size: 12 });
    }

    // Tangente en (1, 0) et segment tan θ.
    const tanDefined = Math.abs(cos) > 1e-9;
    const tan = sin / cos;
    if (this.show.tan) {
      ctx.strokeStyle = POLY.ink;
      ctx.lineWidth = 1.4;
      view.line(1, -1.3, 1, 1.3);
      if (tanDefined && Math.abs(tan) < 1.3) {
        // Prolongement du rayon jusqu’à la tangente (dans le sens de P ou opposé).
        view.segment(cos, sin, 1, tan, POLY.blue, 1.4, [5, 4]);
        if (cos < 0) view.segment(0, 0, 1, tan, POLY.blue, 1.2, [5, 4]);
        view.segment(1, 0, 1, tan, POLY.orange, 4);
        view.point(1, tan, POLY.orange, 4.5);
        view.label("T", 1, tan, POLY.orange, { dx: 8, dy: tan >= 0 ? -8 : 8 });
        view.label("tan θ", 1, tan / 2, POLY.orange, { dx: 8, size: 13 });
      } else {
        view.label(tanDefined ? `T hors du cadre (tan θ = ${formatValue(tan, 2)})` : "tan θ non définie", 1, 1.2, POLY.orange, { dx: 6, size: 11, italic: false });
      }
    }

    // Projections cos θ et sin θ.
    view.segment(cos, sin, cos, 0, POLY.ink, 1, [4, 4]);
    view.segment(cos, sin, 0, sin, POLY.ink, 1, [4, 4]);
    view.segment(0, 0, cos, 0, POLY.green, 4.5);
    view.segment(0, 0, 0, sin, POLY.purple, 4.5);
    view.label("cos θ", cos / 2, 0, POLY.green, { align: "center", dy: sin >= 0 ? 14 : -14, size: 13 });
    view.label("sin θ", 0, sin / 2, POLY.purple, { align: cos >= 0 ? "right" : "left", dx: cos >= 0 ? -8 : 8, size: 13 });

    // Angle droit au pied de la projection.
    if (Math.abs(sin) > 0.08 && Math.abs(cos) > 0.08) {
      const size = 0.06;
      const sx = -Math.sign(cos) * size;
      const sy = Math.sign(sin) * size;
      ctx.strokeStyle = POLY.ink;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(view.px(cos + sx), view.py(0));
      ctx.lineTo(view.px(cos + sx), view.py(sy));
      ctx.lineTo(view.px(cos), view.py(sy));
      ctx.stroke();
    }

    // Arc d’angle θ et rayon OP.
    ctx.save();
    ctx.strokeStyle = POLY.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(view.px(0), view.py(0), view.unit * 0.24, 0, -theta, true);
    ctx.stroke();
    ctx.restore();
    if (theta > 0.12) {
      const end = theta;
      view.arrowHead(view.px(0.24 * Math.cos(end)), view.py(0.24 * Math.sin(end)), -end - Math.PI / 2, POLY.ink, 7);
    }
    view.label("θ", 0.34 * Math.cos(theta / 2), 0.34 * Math.sin(theta / 2), POLY.ink, { align: "center", size: 14 });
    view.segment(0, 0, cos, sin, POLY.blue, 3);
    view.handle(cos, sin, POLY.blue);
    view.label("P", cos, sin, POLY.blue, { dx: cos >= 0 ? 12 : -12, dy: sin >= 0 ? -12 : 12, align: cos >= 0 ? "left" : "right", bold: true });
  }

  private renderGraph(): void {
    const view = this.graph;
    const yLimit = this.show.tan ? 2.6 : 1.3;
    view.begin({ xMin: -0.15, xMax: TAU + 0.35, yMin: -yLimit, yMax: yLimit });
    const piTicks = [
      { value: Math.PI / 2, label: "π/2" },
      { value: Math.PI, label: "π" },
      { value: (3 * Math.PI) / 2, label: "3π/2" },
      { value: TAU, label: "2π" },
    ];
    view.drawAxes({ xLabel: "θ", xTicks: piTicks });
    if (this.show.tan) view.curve(Math.tan, POLY.orange, 2, [], [0, TAU]);
    view.curve(Math.cos, POLY.green, 2.6, [], [0, TAU]);
    view.curve(Math.sin, POLY.purple, 2.6, [], [0, TAU]);
    view.segment(this.theta, view.visible.yMin, this.theta, view.visible.yMax, "rgba(36, 91, 120, 0.55)", 1.2, [4, 4]);
    view.point(this.theta, Math.cos(this.theta), POLY.green);
    view.point(this.theta, Math.sin(this.theta), POLY.purple);
    if (this.show.tan && Math.abs(Math.cos(this.theta)) > 1e-9) view.point(this.theta, Math.tan(this.theta), POLY.orange);
    // Étiquettes aux maxima : cos 0 = 1 et sin(π/2) = 1.
    view.label("cos", 0, 1, POLY.green, { dx: 4, dy: -12, size: 12 });
    view.label("sin", Math.PI / 2, 1, POLY.purple, { align: "center", dy: -12, size: 12 });
  }

  private renderValues(): void {
    const theta = this.theta;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const exact = remarkableAngle(theta, 1e-4);
    const tanDefined = Math.abs(cos) > 1e-9 && !(exact && exact.tan === "non défini");
    const degrees = (theta * 180) / Math.PI;
    // Angle remarquable : valeur exacte en fraction, puis valeur approchée.
    const withExact = (text: string | undefined, value: number) =>
      text && text !== "0" && !/^−?1$/.test(text) ? `${exactHtml(text)} <span class="math-approx">≈ ${formatValue(value, 4)}</span>` : text ? exactHtml(text) : formatValue(value, 4);
    required<HTMLElement>(this.root, '[data-trig="values"]').innerHTML = valuesMarkup([
      ["Angle θ", exact ? `${exactHtml(exact.label)} rad = ${exact.degrees}°` : `${formatValue(theta, 3)} rad = ${formatValue(degrees, 1)}°`],
      ["cos θ", withExact(exact?.cos, cos)],
      ["sin θ", withExact(exact?.sin, sin)],
      ["tan θ = sin θ / cos θ", tanDefined ? withExact(exact?.tan, sin / cos) : "non définie (cos θ = 0)"],
      ["sin²θ + cos²θ", exact ? "1" : formatValue(sin * sin + cos * cos, 6)],
    ]);
    required<HTMLElement>(this.root, '[data-trig="exact"]').innerHTML = exact
      ? `θ = ${exactHtml(exact.label)} est un angle remarquable : les valeurs ci-dessus sont exactes. Apprenez-les !`
      : "Choisissez un angle remarquable pour lire les valeurs exactes.";
    this.root.querySelectorAll<HTMLButtonElement>("[data-trig-angle]").forEach((button) => {
      button.setAttribute("aria-pressed", String(exact !== null && Math.abs(Number(button.dataset.trigAngle) - exact.value) < 1e-9));
    });

    const row = (formula: string, left: number, right: number) =>
      `<div class="math-identity"><span>${formula}</span><span class="math-identity__check">${formatValue(left, 4)} = ${formatValue(right, 4)}</span></div>`;
    required<HTMLElement>(this.root, '[data-trig="identities"]').innerHTML = [
      row("sin²θ + cos²θ = 1", sin * sin + cos * cos, 1),
      row("sin(π − θ) = sin θ", Math.sin(Math.PI - theta), sin),
      row("cos(π − θ) = −cos θ", Math.cos(Math.PI - theta), -cos),
      row("sin(θ) cos(θ) = ½ sin(2θ)", sin * cos, 0.5 * Math.sin(2 * theta)),
    ].join("");
  }
}
