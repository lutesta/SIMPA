// Onglet « Dérivées et intégrales » : de la sécante à la tangente (figure « Le quotient Δf/Δx est
// la pente de la sécante » du polycopié), puis des rectangles à l’intégrale et à la primitive.

import { POLY, Viewport, enableDragging } from "./canvas";
import {
  cumulativeIntegral,
  formatValue,
  riemannRectangles,
  riemannSum,
  secantSlope,
  simpsonIntegral,
  type RiemannRule,
  type UserFunction,
} from "./model";
import {
  autoYRange,
  bindFunctionField,
  bindSlider,
  bindWindow,
  functionFieldMarkup,
  requireDefinedOn,
  required,
  sliderMarkup,
  valuesMarkup,
  windowMarkup,
  type FunctionField,
  type Slider,
  type WindowField,
} from "./ui";

export const CALCULUS_MODES = ["derivative", "integral"] as const;
export type CalculusMode = (typeof CALCULUS_MODES)[number];

// Fonction de la figure du polycopié : f(x) = 0.17 e^{0.65x}, x = 1.65 et x + Δx = 3.95.
const DEFAULT_EXPRESSION = "0.17*exp(0.65*x)";
const DEFAULT_WINDOW: [number, number] = [0, 5];
const DELTA_MIN_EXPONENT = -3;
const DELTA_MAX_EXPONENT = Math.log10(3);

const RULE_LABELS: Record<RiemannRule, string> = { left: "À gauche", midpoint: "Au milieu", right: "À droite" };

export function calculusMarkup(): string {
  return `
    <div class="math-layout">
      <aside class="math-card math-controls" aria-label="Réglages des dérivées et intégrales">
        <div class="panel-heading"><div><span class="step-label">01</span><h2>Régler</h2></div></div>
        <div class="segmented-control math-segmented" role="group" aria-label="Notion étudiée">
          <button type="button" data-calc-mode="derivative" aria-pressed="true">Dérivée</button>
          <button type="button" data-calc-mode="integral" aria-pressed="false">Intégrale</button>
        </div>
        ${functionFieldMarkup("math-calc", DEFAULT_EXPRESSION, [
          { expression: DEFAULT_EXPRESSION, label: "Figure du cours", window: DEFAULT_WINDOW },
          { expression: "sin(x)", label: "sin x", window: [-1, 7] },
          { expression: "x^2", label: "x²", window: [-3, 3] },
          { expression: "ln(x)", label: "ln x", window: [0, 6] },
          { expression: "x*cos(x^2)", label: "x cos(x²)", window: [-0.5, 3] },
          { expression: "1/x", label: "1/x", window: [-3, 3] },
        ])}
        ${windowMarkup("math-calc", DEFAULT_WINDOW)}
        <div data-calc-options="derivative" class="math-parameters">
          ${sliderMarkup({ id: "math-calc-x", label: "Point étudié", symbol: "x", min: 0, max: 5, step: 0.01, value: 1.65 })}
          <div class="parameter-row">
            <div class="parameter-row__label">
              <label for="math-calc-delta"><span>Écart</span><em>Δx</em></label>
              <output data-calc="delta-value" class="math-output">2.3</output>
            </div>
            <input id="math-calc-delta" class="range" type="range" min="0" max="1000" step="1" aria-label="Écart Δx (échelle logarithmique)" />
          </div>
          <button type="button" class="button button--primary" data-calc="shrink">Faire tendre Δx vers 0</button>
          <label class="math-toggle-line"><input type="checkbox" data-calc-toggle="derivativeGraph" checked /> Tracer la fonction dérivée f′(x)</label>
        </div>
        <div data-calc-options="integral" class="math-parameters" hidden>
          ${sliderMarkup({ id: "math-calc-a", label: "Borne inférieure", symbol: "a", min: 0, max: 5, step: 0.01, value: 0.5 })}
          ${sliderMarkup({ id: "math-calc-b", label: "Borne supérieure", symbol: "b", min: 0, max: 5, step: 0.01, value: 4 })}
          ${sliderMarkup({ id: "math-calc-n", label: "Nombre de rectangles", symbol: "n", min: 1, max: 100, step: 1, value: 6 })}
          <div class="segmented-control math-segmented math-segmented--3" role="group" aria-label="Hauteur des rectangles">
            ${(Object.keys(RULE_LABELS) as RiemannRule[]).map((rule) => `<button type="button" data-calc-rule="${rule}" aria-pressed="${rule === "left"}">${RULE_LABELS[rule]}</button>`).join("")}
          </div>
          <label class="math-toggle-line"><input type="checkbox" data-calc-toggle="primitiveGraph" checked /> Tracer la primitive <em>F</em>(<em>x</em>)</label>
        </div>
      </aside>

      <section class="math-workspace">
        <div class="math-grid math-grid--wide">
          <section class="math-card">
            <div class="panel-heading"><div><span class="step-label">02</span><h2 data-calc="main-title">De la sécante à la tangente</h2></div></div>
            <canvas data-calc="main" class="math-canvas math-canvas--tall" aria-label="Graphe de f"></canvas>
          </section>
          <section class="math-card">
            <div class="panel-heading"><div><span class="step-label">03</span><h2>Calculer</h2></div></div>
            <p data-calc="formula" class="math-formula math-formula--main"></p>
            <dl data-calc="values" class="math-values"></dl>
            <p data-calc="note" class="math-note"></p>
          </section>
        </div>
        <section class="math-card" data-calc="second-card">
          <div class="panel-heading"><div><span class="step-label">04</span><h2 data-calc="second-title">Fonction dérivée</h2></div></div>
          <canvas data-calc="second" class="math-canvas" aria-label="Graphe associé"></canvas>
          <p data-calc="second-caption" class="math-caption"></p>
        </section>
        <p class="math-reference">Polycopié · Introduction, « Calcul différentiel et intégral »</p>
      </section>
    </div>`;
}

export class CalculusTab {
  private mode: CalculusMode = "derivative";
  private x = 1.65;
  private deltaX = 2.3;
  private a = 0.5;
  private b = 4;
  private n = 6;
  private rule: RiemannRule = "left";
  private toggles = { derivativeGraph: true, primitiveGraph: true };
  private window: [number, number] = [...DEFAULT_WINDOW];
  private yRange: [number, number] = [-1, 1];
  private shrinkFrame = 0;
  private readonly main: Viewport;
  private readonly second: Viewport;
  private readonly field: FunctionField;
  private readonly windowField: WindowField;
  private readonly xSlider: Slider;
  private readonly aSlider: Slider;
  private readonly bSlider: Slider;
  private readonly deltaRange: HTMLInputElement;

  constructor(private readonly root: HTMLElement) {
    this.main = new Viewport(required(root, '[data-calc="main"]'), { padding: { top: 16, right: 18, bottom: 16, left: 18 }, minHeight: 280 });
    this.second = new Viewport(required(root, '[data-calc="second"]'), { padding: { top: 16, right: 18, bottom: 16, left: 18 }, minHeight: 190 });
    this.xSlider = bindSlider(root, "math-calc-x", (value) => this.update(() => (this.x = value)));
    this.aSlider = bindSlider(root, "math-calc-a", (value) => this.update(() => (this.a = value)));
    this.bSlider = bindSlider(root, "math-calc-b", (value) => this.update(() => (this.b = value)));
    bindSlider(root, "math-calc-n", (value) => this.update(() => (this.n = Math.round(value))));
    this.deltaRange = required(root, "#math-calc-delta");
    this.deltaRange.addEventListener("input", () => {
      this.stopShrink();
      this.deltaX = this.deltaFromRange(Number(this.deltaRange.value));
      this.render();
    });
    this.windowField = bindWindow(root, "math-calc", DEFAULT_WINDOW, (window) => this.setWindow(window));
    this.field = bindFunctionField(root, "math-calc", () => this.refreshRange(), {
      validate: (f) => requireDefinedOn(f.evaluate, this.window),
      onExampleWindow: (window) => {
        this.window = [...window];
        this.windowField.set(window);
        this.syncBounds();
      },
    });
    this.field.setMessage("Tapez votre propre fonction, puis appuyez sur Entrée.", "neutral");

    root.querySelectorAll<HTMLButtonElement>("[data-calc-mode]").forEach((button) => {
      button.addEventListener("click", () => this.setMode(button.dataset.calcMode as CalculusMode));
    });
    root.querySelectorAll<HTMLButtonElement>("[data-calc-rule]").forEach((button) => {
      button.addEventListener("click", () => {
        this.rule = button.dataset.calcRule as RiemannRule;
        root.querySelectorAll<HTMLButtonElement>("[data-calc-rule]").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
        this.render();
      });
    });
    root.querySelectorAll<HTMLInputElement>("[data-calc-toggle]").forEach((input) => {
      input.addEventListener("change", () => {
        this.toggles[input.dataset.calcToggle as keyof typeof this.toggles] = input.checked;
        this.render();
      });
    });
    required<HTMLButtonElement>(root, '[data-calc="shrink"]').addEventListener("click", () => this.shrink());

    enableDragging(
      this.main,
      () => {
        const f = this.f.evaluate;
        if (this.mode === "derivative") {
          return [
            { id: "x" as const, x: this.main.px(this.x), y: this.main.py(this.clampY(f(this.x))) },
            { id: "delta" as const, x: this.main.px(this.x + this.deltaX), y: this.main.py(this.clampY(f(this.x + this.deltaX))) },
          ];
        }
        return [
          { id: "a" as const, x: this.main.px(this.a), y: this.main.py(0) },
          { id: "b" as const, x: this.main.px(this.b), y: this.main.py(0) },
        ];
      },
      (id, world) => {
        const [low, high] = this.window;
        const x = Math.max(low, Math.min(high, Math.round(world.x * 100) / 100));
        this.stopShrink();
        if (id === "x") this.x = x;
        if (id === "delta") this.deltaX = Math.min(10 ** DELTA_MAX_EXPONENT, Math.max(10 ** DELTA_MIN_EXPONENT, x - this.x));
        if (id === "a") this.a = x;
        if (id === "b") this.b = x;
        this.render();
      },
    );
    this.syncBounds();
    this.refreshRange();
  }

  get activeMode(): CalculusMode {
    return this.mode;
  }

  private get f(): UserFunction {
    return this.field.current;
  }

  setMode(mode: CalculusMode): void {
    if (!CALCULUS_MODES.includes(mode)) return;
    this.mode = mode;
    this.stopShrink();
    this.root.querySelectorAll<HTMLButtonElement>("[data-calc-mode]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.calcMode === mode));
    });
    this.root.querySelectorAll<HTMLElement>("[data-calc-options]").forEach((element) => {
      element.hidden = element.dataset.calcOptions !== mode;
    });
    this.render();
  }

  pause(): void {
    this.stopShrink();
  }

  private update(change: () => void): void {
    this.stopShrink();
    change();
    this.render();
  }

  private setWindow(window: [number, number]): void {
    try {
      requireDefinedOn(this.f.evaluate, window);
      this.window = window;
      this.syncBounds();
      this.refreshRange();
    } catch (error) {
      this.windowField.set(this.window);
      this.field.setMessage(error instanceof Error ? error.message : "Fenêtre invalide.", "error");
    }
  }

  /** Les curseurs x, a et b restent dans la fenêtre. */
  private syncBounds(): void {
    const [low, high] = this.window;
    const step = high - low > 20 ? 0.1 : 0.01;
    this.xSlider.setBounds(low, high, step);
    this.aSlider.setBounds(low, high, step);
    this.bSlider.setBounds(low, high, step);
    this.x = this.xSlider.value;
    this.a = this.aSlider.value;
    this.b = this.bSlider.value;
  }

  private refreshRange(): void {
    const [low, high] = this.window;
    const values = Array.from({ length: 401 }, (_, index) => this.f.evaluate(low + ((high - low) * index) / 400));
    this.yRange = autoYRange(values);
    this.render();
  }

  private clampY(y: number): number {
    return Number.isFinite(y) ? Math.max(this.yRange[0], Math.min(this.yRange[1], y)) : 0;
  }

  private deltaFromRange(value: number): number {
    return 10 ** (DELTA_MIN_EXPONENT + ((DELTA_MAX_EXPONENT - DELTA_MIN_EXPONENT) * value) / 1000);
  }

  private rangeFromDelta(delta: number): number {
    return Math.round((1000 * (Math.log10(delta) - DELTA_MIN_EXPONENT)) / (DELTA_MAX_EXPONENT - DELTA_MIN_EXPONENT));
  }

  /** Animation : Δx décroît exponentiellement jusqu’à 0,001 en trois secondes environ. */
  private shrink(): void {
    this.stopShrink();
    if (this.deltaX <= 0.0011) this.deltaX = 2;
    let previous = performance.now();
    const step = (now: number) => {
      const elapsed = Math.min(0.05, (now - previous) / 1000);
      previous = now;
      this.deltaX = Math.max(10 ** DELTA_MIN_EXPONENT, this.deltaX * Math.exp(-3 * elapsed));
      this.render();
      if (this.deltaX > 10 ** DELTA_MIN_EXPONENT) this.shrinkFrame = requestAnimationFrame(step);
      else this.shrinkFrame = 0;
    };
    this.shrinkFrame = requestAnimationFrame(step);
  }

  private stopShrink(): void {
    if (this.shrinkFrame) cancelAnimationFrame(this.shrinkFrame);
    this.shrinkFrame = 0;
  }

  render(): void {
    required<HTMLElement>(this.root, '[data-calc="delta-value"]').textContent = formatValue(this.deltaX, this.deltaX < 0.01 ? 4 : 3);
    this.deltaRange.value = String(this.rangeFromDelta(this.deltaX));
    if (this.mode === "derivative") this.renderDerivative();
    else this.renderIntegral();
  }

  private beginMain(): void {
    this.main.begin({ xMin: this.window[0], xMax: this.window[1], yMin: this.yRange[0], yMax: this.yRange[1] });
    this.main.drawAxes({ xLabel: "x", yLabel: "f(x)" });
  }

  private renderDerivative(): void {
    const f = this.f.evaluate;
    const view = this.main;
    const x = this.x;
    const x2 = x + this.deltaX;
    const fx = f(x);
    const fx2 = f(x2);
    const slope = secantSlope(f, x, this.deltaX);
    const exact = this.f.derivative(x);
    required<HTMLElement>(this.root, '[data-calc="main-title"]').textContent = "De la sécante à la tangente";

    this.beginMain();
    // Projections sur les axes, comme sur la figure du cours.
    if (Number.isFinite(fx) && Number.isFinite(fx2)) {
      view.segment(x, 0, x, fx, POLY.axis, 1, [4, 4]);
      view.segment(x2, 0, x2, fx2, POLY.axis, 1, [4, 4]);
    }
    view.curve(f, POLY.red, 2.8);
    if (Number.isFinite(exact) && Number.isFinite(fx)) {
      const { xMin, xMax } = view.visible;
      view.segment(xMin, fx + exact * (xMin - x), xMax, fx + exact * (xMax - x), POLY.orange, 2.4);
    }
    if (Number.isFinite(slope) && Number.isFinite(fx)) {
      const { xMin, xMax } = view.visible;
      view.segment(xMin, fx + slope * (xMin - x), xMax, fx + slope * (xMax - x), POLY.blue, 2.2, [8, 6]);
      // Triangle des variations Δx et Δf.
      view.segment(x, fx, x2, fx, POLY.rouge, 3);
      view.segment(x2, fx, x2, fx2, POLY.rouge, 3);
      if (view.px(x2) - view.px(x) > 26) view.label("Δx", (x + x2) / 2, fx, POLY.rouge, { align: "center", dy: fx2 >= fx ? 14 : -14, italic: false });
      if (Math.abs(view.py(fx2) - view.py(fx)) > 22) view.label("Δf", x2, (fx + fx2) / 2, POLY.rouge, { dx: 8, italic: false });
    }
    view.handle(x2, this.clampY(fx2), POLY.blue);
    view.handle(x, this.clampY(fx), POLY.ink);
    view.label("x", x, view.visible.yMin, POLY.ink, { align: "center", dy: -10 });
    if (view.px(x2) - view.px(x) > 40) view.label("x + Δx", x2, view.visible.yMin, POLY.blue, { align: "center", dy: -10 });

    view.legend([
      { kind: "line", color: POLY.red, text: `f(x) = ${this.f.source}` },
      { kind: "dashed", color: POLY.blue, text: "sécante, pente Δf/Δx" },
      { kind: "line", color: POLY.orange, text: "tangente, pente f′(x)" },
    ], [f, (s) => fx + slope * (s - x), (s) => fx + exact * (s - x)]);
    required<HTMLElement>(this.root, '[data-calc="formula"]').innerHTML =
      `f′(x) = lim<sub>Δx→0</sub> <span class="math-fraction"><span>f(x + Δx) − f(x)</span><span>Δx</span></span> = <span class="math-fraction"><span>d<em>f</em></span><span>d<em>x</em></span></span>`;
    const gap = slope - exact;
    required<HTMLElement>(this.root, '[data-calc="values"]').innerHTML = valuesMarkup([
      ["f(x)", formatValue(fx, 4)],
      ["f(x + Δx)", formatValue(fx2, 4)],
      ["Δx", formatValue(this.deltaX, 4)],
      ["Δf = f(x + Δx) − f(x)", formatValue(fx2 - fx, 4)],
      [`<span style="color:${POLY.blue}">Pente de la sécante Δf/Δx</span>`, formatValue(slope, 4)],
      [`<span style="color:${POLY.orange}">Pente de la tangente f′(x)</span>`, Number.isFinite(exact) ? formatValue(exact, 4) : "non définie"],
      ["Écart Δf/Δx − f′(x)", Number.isFinite(exact) && Number.isFinite(slope) ? formatValue(gap, 4) : "—"],
    ]);
    required<HTMLElement>(this.root, '[data-calc="note"]').textContent = !Number.isFinite(exact)
      ? "f n’est pas dérivable en ce point (ou n’y est pas définie)."
      : this.deltaX > 0.05
        ? "Diminuez Δx : la sécante pivote autour du point (x, f(x)) et se rapproche de la tangente."
        : "Δx est petit : la pente de la sécante est presque égale à f′(x). L’écart est environ proportionnel à Δx.";

    const card = required<HTMLElement>(this.root, '[data-calc="second-card"]');
    card.hidden = !this.toggles.derivativeGraph;
    if (card.hidden) return;
    required<HTMLElement>(this.root, '[data-calc="second-title"]').textContent = "Fonction dérivée f′(x)";
    required<HTMLElement>(this.root, '[data-calc="second-caption"]').innerHTML =
      `En chaque point, la hauteur de f′ est la pente de la tangente à f. Le point bleu est la pente de la sécante : il rejoint la courbe quand Δx → 0.`;
    const [low, high] = this.window;
    const derivativeValues = Array.from({ length: 301 }, (_, index) => this.f.derivative(low + ((high - low) * index) / 300));
    const range = autoYRange([...derivativeValues, slope]);
    this.second.begin({ xMin: low, xMax: high, yMin: range[0], yMax: range[1] });
    this.second.drawAxes({ xLabel: "x", yLabel: "f′(x)" });
    this.second.curve(this.f.derivative, POLY.orange, 2.6);
    this.second.segment(x, this.second.visible.yMin, x, this.second.visible.yMax, "rgba(65, 61, 58, 0.35)", 1, [4, 4]);
    this.second.point(x, slope, POLY.blue, 6);
    this.second.point(x, exact, POLY.orange, 5);
  }

  private renderIntegral(): void {
    const f = this.f.evaluate;
    const view = this.main;
    const [a, b] = [this.a, this.b];
    const rectangles = riemannRectangles(f, a, b, this.n, this.rule);
    const sum = riemannSum(rectangles);
    const integral = simpsonIntegral(f, a, b, 4000);
    const defined = Number.isFinite(integral) && Number.isFinite(sum);
    required<HTMLElement>(this.root, '[data-calc="main-title"]').textContent = "Aire sous la courbe";

    this.beginMain();
    view.fillUnder(f, a, b, "rgba(57, 115, 90, 0.18)", "rgba(166, 61, 64, 0.16)");
    const ctx = view.ctx;
    for (const rectangle of rectangles) {
      if (!Number.isFinite(rectangle.height)) continue;
      const left = view.px(rectangle.from);
      const right = view.px(rectangle.to);
      const top = view.py(this.clampY(rectangle.height));
      const base = view.py(0);
      ctx.fillStyle = rectangle.height >= 0 ? "rgba(36, 91, 120, 0.2)" : "rgba(125, 38, 56, 0.18)";
      ctx.fillRect(Math.min(left, right), Math.min(top, base), Math.abs(right - left), Math.abs(base - top));
      if (Math.abs(right - left) > 3) {
        ctx.strokeStyle = POLY.blue;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(Math.min(left, right), Math.min(top, base), Math.abs(right - left), Math.abs(base - top));
      }
      if (this.n <= 30) view.point(rectangle.sample, this.clampY(rectangle.height), POLY.blue, 3, false);
    }
    view.curve(f, POLY.red, 2.8);
    for (const [value, name] of [[a, "a"], [b, "b"]] as const) {
      view.segment(value, view.visible.yMin, value, view.visible.yMax, POLY.ink, 1.2, [5, 4]);
      view.handle(value, 0, POLY.ink);
      view.label(name, value, 0, POLY.ink, { dx: 8, dy: 16, bold: true });
    }

    view.legend([
      { kind: "line", color: POLY.red, text: `f(x) = ${this.f.source}` },
      { kind: "zone", color: "rgba(36, 91, 120, 0.45)", text: "rectangles, largeur Δx = (b − a)/n" },
      { kind: "zone", color: "rgba(57, 115, 90, 0.45)", text: "aire comptée positivement" },
      { kind: "zone", color: "rgba(166, 61, 64, 0.4)", text: "aire comptée négativement" },
    ], [f]);
    required<HTMLElement>(this.root, '[data-calc="formula"]').innerHTML =
      `Σ f(x<sub>i</sub>) Δx &nbsp;→&nbsp; ∫<sub>a</sub><sup>b</sup> f(x) dx = F(b) − F(a) &nbsp; quand n → ∞`;
    required<HTMLElement>(this.root, '[data-calc="values"]').innerHTML = valuesMarkup([
      ["a, b", `${formatValue(a, 2)} ; ${formatValue(b, 2)}`],
      ["Δx = (b − a)/n", formatValue((b - a) / this.n, 4)],
      [`<span style="color:${POLY.blue}">Somme des rectangles Σ f(x<sub>i</sub>) Δx</span>`, formatValue(sum, 4)],
      [`<span style="color:${POLY.green}">Intégrale ∫<sub>a</sub><sup>b</sup> f(x) dx</span>`, defined ? formatValue(integral, 4) : "non définie"],
      ["Écart", defined ? formatValue(sum - integral, 4) : "—"],
    ]);
    required<HTMLElement>(this.root, '[data-calc="note"]').textContent = !defined
      ? "f n’est pas définie (ou pas bornée) sur tout l’intervalle [a, b] : l’intégrale n’a pas de sens ici."
      : b < a
        ? "b < a : on parcourt l’intervalle à l’envers, l’intégrale change de signe."
        : this.n < 20
          ? "Augmentez n : les rectangles épousent mieux la courbe et leur somme tend vers l’intégrale."
          : "Avec beaucoup de rectangles, la somme est très proche de l’intégrale. Les parties sous l’axe comptent négativement.";

    const card = required<HTMLElement>(this.root, '[data-calc="second-card"]');
    card.hidden = !this.toggles.primitiveGraph;
    if (card.hidden) return;
    required<HTMLElement>(this.root, '[data-calc="second-title"]').innerHTML = "Primitive F(x) = ∫<sub>a</sub><sup>x</sup> f(s) ds";
    required<HTMLElement>(this.root, '[data-calc="second-caption"]').innerHTML =
      `F est la primitive de f qui s’annule en a : F′ = f. La hauteur du segment vert, F(b) − F(a), est exactement l’intégrale.`;
    const [low, high] = this.window;
    const xs = Array.from({ length: 301 }, (_, index) => low + ((high - low) * index) / 300);
    const primitive = cumulativeIntegral(f, a, xs);
    // Interpolation linéaire entre les points calculés ; NaN là où f n’est pas intégrable.
    const lookup = (x: number) => {
      const position = Math.max(0, Math.min(300, ((x - low) / (high - low)) * 300));
      const index = Math.min(299, Math.floor(position));
      const left = primitive[index] ?? Number.NaN;
      const right = primitive[index + 1] ?? Number.NaN;
      return left + (right - left) * (position - index);
    };
    const range = autoYRange(primitive);
    this.second.begin({ xMin: low, xMax: high, yMin: range[0], yMax: range[1] });
    this.second.drawAxes({ xLabel: "x", yLabel: "F(x)" });
    this.second.curve(lookup, POLY.purple, 2.6);
    if (defined) {
      this.second.segment(b, 0, b, integral, POLY.green, 4);
      this.second.point(a, 0, POLY.ink, 4.5);
      this.second.point(b, integral, POLY.green, 5);
      this.second.label("F(b) − F(a)", b, integral / 2, POLY.green, { dx: 8, size: 12 });
    }
  }
}
