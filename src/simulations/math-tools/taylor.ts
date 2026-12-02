// Onglet « Développements limités » : polynôme de Taylor d’ordre N d’une fonction saisie,
// comparé à la fonction (figure « Développement limité au 4e ordre de sin x » du polycopié).

import { POLY, Viewport, enableDragging } from "./canvas";
import { formatValue, simpleFraction, type UserFunction } from "./model";
import { evaluatePolynomial, taylorCoefficients, type Series } from "./series";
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

const MAX_ORDER = 9;
const SUPERSCRIPTS = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const SUBSCRIPTS = "₀₁₂₃₄₅₆₇₈₉";

interface TaylorScenario {
  id: string;
  title: string;
  expression: string;
  x0: number;
  order: number;
  window: [number, number];
  probe: number;
  /** Ce que le scénario veut faire observer (HTML court). */
  text: string;
}

/** Scénarios tirés du polycopié (développements usuels, exemple du pendule). */
export const TAYLOR_SCENARIOS: TaylorScenario[] = [
  {
    id: "sine",
    title: "sin x à l’ordre 4",
    expression: "sin(x)",
    x0: 0,
    order: 4,
    window: [-6.5, 6.5],
    probe: 1.5,
    text: "C’est la figure du cours : sin x ≃ x − x³/6 au voisinage de 0. Augmentez N : la zone où l’approximation est bonne s’élargit, mais elle reste toujours limitée.",
  },
  {
    id: "pendulum",
    title: "Pendule : sin θ ≃ θ",
    expression: "sin(x)",
    x0: 0,
    order: 1,
    window: [-3.2, 3.2],
    probe: 0.5,
    text: "Approximation des petits angles : on remplace sin θ par θ, en négligeant un terme relatif d’ordre θ². Déplacez le point d’évaluation : jusqu’où l’erreur reste-t-elle acceptable ? Ce seuil dépend de la précision voulue.",
  },
  {
    id: "cosine",
    title: "cos x ≃ 1 − x²/2",
    expression: "cos(x)",
    x0: 0,
    order: 2,
    window: [-4, 4],
    probe: 1,
    text: "À l’ordre 1, cos x ≃ 1 : la tangente en 0 est horizontale. Il faut aller à l’ordre 2 pour voir la courbure.",
  },
  {
    id: "exponential",
    title: "e<sup>x</sup> ≃ 1 + x + x²/2",
    expression: "exp(x)",
    x0: 0,
    order: 2,
    window: [-3, 3],
    probe: 1,
    text: "Tous les coefficients de e<sup>x</sup> sont positifs : 1/n!. Comparez l’erreur pour x > 0 et pour x < 0.",
  },
  {
    id: "square-root",
    title: "√(1 + x) ≃ 1 + x/2",
    expression: "sqrt(1+x)",
    x0: 0,
    order: 1,
    window: [-1, 3],
    probe: 0.5,
    text: "Cas particulier de (1 + x)<sup>α</sup> ≃ 1 + αx avec α = 1/2. La fonction n’est pas définie pour x < −1 : le polynôme, lui, l’est partout.",
  },
  {
    id: "logarithm",
    title: "ln x autour de x₀ = 1",
    expression: "ln(x)",
    x0: 1,
    order: 2,
    window: [0.02, 4],
    probe: 1.5,
    text: "Un développement se fait autour d’un point x₀ quelconque où f est dérivable : ici x₀ = 1, avec h = x − 1. On retrouve ln(1 + h) ≃ h − h²/2.",
  },
];

const DEFAULT = TAYLOR_SCENARIOS[0] as TaylorScenario;

export function taylorMarkup(): string {
  return `
    <div class="math-layout">
      <aside class="math-card math-controls" aria-label="Réglages du développement limité">
        <div class="panel-heading"><div><span class="step-label">01</span><h2>Régler</h2></div></div>
        ${functionFieldMarkup("math-taylor", DEFAULT.expression, [
          { expression: "sin(x)", label: "sin x", window: [-6.5, 6.5] },
          { expression: "cos(x)", label: "cos x", window: [-6.5, 6.5] },
          { expression: "exp(x)", label: "e<sup>x</sup>", window: [-3, 3] },
          { expression: "ln(1+x)", label: "ln(1 + x)", window: [-0.98, 3] },
          { expression: "1/(1+x)", label: "1/(1 + x)", window: [-0.95, 3] },
          { expression: "tan(x)", label: "tan x", window: [-1.5, 1.5] },
        ])}
        ${windowMarkup("math-taylor", DEFAULT.window)}
        <div class="math-parameters">
          ${sliderMarkup({ id: "math-taylor-x0", label: "Point de développement", symbol: "x₀", min: DEFAULT.window[0], max: DEFAULT.window[1], step: 0.01, value: DEFAULT.x0 })}
          <div class="math-order">
            <span>Ordre du développement <em>N</em></span>
            <div class="math-order__buttons" role="group" aria-label="Ordre N">
              ${Array.from({ length: MAX_ORDER + 1 }, (_, order) => `<button type="button" data-taylor-order="${order}" aria-pressed="${order === DEFAULT.order}">${order}</button>`).join("")}
            </div>
          </div>
          ${sliderMarkup({ id: "math-taylor-probe", label: "Point d’évaluation", symbol: "x", min: DEFAULT.window[0], max: DEFAULT.window[1], step: 0.01, value: DEFAULT.probe })}
          <label class="math-select"><span>Précision voulue</span>
            <select data-taylor="tolerance">
              <option value="0.001">|f − P| &lt; 0,001</option>
              <option value="0.01" selected>|f − P| &lt; 0,01</option>
              <option value="0.1">|f − P| &lt; 0,1</option>
            </select>
          </label>
        </div>
      </aside>

      <section class="math-workspace">
        <div class="math-scenarios" role="group" aria-label="Exemples du cours">
          ${TAYLOR_SCENARIOS.map((scenario) => `<button type="button" data-taylor-scenario="${scenario.id}" aria-pressed="${scenario.id === DEFAULT.id}">${scenario.title}</button>`).join("")}
        </div>
        <p data-taylor="scenario-text" class="math-card math-scenario-text"></p>
        <div class="math-grid math-grid--wide">
          <section class="math-card">
            <div class="panel-heading"><div><span class="step-label">02</span><h2>Fonction et polynôme</h2></div></div>
            <canvas data-taylor="main" class="math-canvas math-canvas--tall" aria-label="Fonction et polynôme de Taylor"></canvas>
          </section>
          <section class="math-card">
            <div class="panel-heading"><div><span class="step-label">03</span><h2>Lire le développement</h2></div></div>
            <p class="math-formula">f(x₀ + h) = Σ<sub>n=0</sub><sup>N</sup> <span class="math-fraction"><span>f<sup>(n)</sup>(x₀)</span><span>n!</span></span> h<sup>n</sup> + O(h<sup>N+1</sup>), &nbsp; h = x − x₀</p>
            <p data-taylor="polynomial" class="math-formula math-formula--main"></p>
            <dl data-taylor="values" class="math-values"></dl>
            <p data-taylor="note" class="math-note"></p>
          </section>
        </div>
        <section class="math-card">
          <div class="panel-heading"><div><span class="step-label">04</span><h2>Différence f(x) − P<sub>N</sub>(x)</h2></div></div>
          <canvas data-taylor="error" class="math-canvas" aria-label="Différence entre f et le polynôme"></canvas>
          <p class="math-caption">Le développement est <strong>local</strong> : la différence est nulle en x₀, très petite tout autour, puis grandit vite quand on s’en éloigne. La bande verte correspond à la précision voulue.</p>
        </section>
        <p class="math-reference">Polycopié · Introduction, « Développements limités »</p>
      </section>
    </div>`;
}

export class TaylorTab {
  private x0 = DEFAULT.x0;
  private order = DEFAULT.order;
  private probe = DEFAULT.probe;
  private tolerance = 0.01;
  private window: [number, number] = [...DEFAULT.window];
  private yRange: [number, number] = [-1, 1];
  private coefficients: Series | null = null;
  private seriesError = "";
  private scenario: TaylorScenario | null = DEFAULT;
  private readonly main: Viewport;
  private readonly errorView: Viewport;
  private readonly field: FunctionField;
  private readonly windowField: WindowField;
  private readonly x0Slider: Slider;
  private readonly probeSlider: Slider;

  constructor(private readonly root: HTMLElement) {
    this.main = new Viewport(required(root, '[data-taylor="main"]'), { padding: { top: 16, right: 18, bottom: 16, left: 18 }, minHeight: 280 });
    this.errorView = new Viewport(required(root, '[data-taylor="error"]'), { padding: { top: 16, right: 18, bottom: 16, left: 18 }, minHeight: 180 });
    this.x0Slider = bindSlider(root, "math-taylor-x0", (value) => {
      this.x0 = value;
      this.leaveScenario();
      this.recompute();
    });
    this.probeSlider = bindSlider(root, "math-taylor-probe", (value) => {
      this.probe = value;
      this.render();
    });
    this.windowField = bindWindow(root, "math-taylor", DEFAULT.window, (window) => this.setWindow(window));
    this.field = bindFunctionField(root, "math-taylor", () => {
      this.leaveScenario();
      this.refreshRange();
    }, {
      validate: (f) => requireDefinedOn(f.evaluate, this.window),
      onExampleWindow: (window) => this.applyWindow(window),
    });
    this.field.setMessage("Tapez votre propre fonction, puis appuyez sur Entrée.", "neutral");
    root.querySelectorAll<HTMLButtonElement>("[data-taylor-order]").forEach((button) => {
      button.addEventListener("click", () => {
        this.order = Number(button.dataset.taylorOrder);
        this.recompute();
      });
    });
    required<HTMLSelectElement>(root, '[data-taylor="tolerance"]').addEventListener("change", (event) => {
      this.tolerance = Number((event.target as HTMLSelectElement).value);
      this.render();
    });
    root.querySelectorAll<HTMLButtonElement>("[data-taylor-scenario]").forEach((button) => {
      button.addEventListener("click", () => this.selectScenario(button.dataset.taylorScenario ?? ""));
    });
    enableDragging(
      this.main,
      () => [
        { id: "probe" as const, x: this.main.px(this.probe), y: this.main.py(this.clampY(this.f.evaluate(this.probe))) },
        { id: "x0" as const, x: this.main.px(this.x0), y: this.main.py(this.clampY(this.f.evaluate(this.x0))) },
      ],
      (id, world) => {
        const x = Math.max(this.window[0], Math.min(this.window[1], Math.round(world.x * 100) / 100));
        if (id === "x0") {
          this.x0 = x;
          this.x0Slider.set(x);
          this.leaveScenario();
          this.recompute();
        } else {
          this.probe = x;
          this.probeSlider.set(x);
          this.render();
        }
      },
    );
    this.selectScenario(DEFAULT.id);
  }

  private get f(): UserFunction {
    return this.field.current;
  }

  get activeScenario(): string | null {
    return this.scenario?.id ?? null;
  }

  selectScenario(id: string): void {
    const scenario = TAYLOR_SCENARIOS.find((item) => item.id === id);
    if (!scenario) return;
    this.applyWindow(scenario.window);
    this.x0 = scenario.x0;
    this.order = scenario.order;
    this.probe = scenario.probe;
    this.x0Slider.set(scenario.x0);
    this.probeSlider.set(scenario.probe);
    this.scenario = scenario;
    if (this.field.apply(scenario.expression)) this.field.setMessage("Fonction du scénario. Vous pouvez la modifier.", "neutral");
    // apply() a quitté le scénario : on le rétablit.
    this.scenario = scenario;
    this.syncScenarioButtons();
    this.recompute();
  }

  private leaveScenario(): void {
    if (!this.scenario) return;
    this.scenario = null;
    this.syncScenarioButtons();
  }

  private syncScenarioButtons(): void {
    this.root.querySelectorAll<HTMLButtonElement>("[data-taylor-scenario]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.taylorScenario === this.scenario?.id));
    });
    const text = required<HTMLElement>(this.root, '[data-taylor="scenario-text"]');
    text.hidden = !this.scenario;
    text.innerHTML = this.scenario?.text ?? "";
  }

  private applyWindow(window: [number, number]): void {
    this.window = [...window];
    this.windowField.set(window);
    const step = window[1] - window[0] > 20 ? 0.1 : 0.01;
    this.x0Slider.setBounds(window[0], window[1], step);
    this.probeSlider.setBounds(window[0], window[1], step);
    this.x0 = this.x0Slider.value;
    this.probe = this.probeSlider.value;
  }

  private setWindow(window: [number, number]): void {
    try {
      requireDefinedOn(this.f.evaluate, window);
      this.applyWindow(window);
      this.refreshRange();
    } catch (error) {
      this.windowField.set(this.window);
      this.field.setMessage(error instanceof Error ? error.message : "Fenêtre invalide.", "error");
    }
  }

  private refreshRange(): void {
    const [low, high] = this.window;
    this.yRange = autoYRange(Array.from({ length: 401 }, (_, index) => this.f.evaluate(low + ((high - low) * index) / 400)));
    this.recompute();
  }

  private recompute(): void {
    try {
      this.coefficients = taylorCoefficients(this.f.node, this.x0, this.order);
      this.seriesError = "";
    } catch (error) {
      this.coefficients = null;
      this.seriesError = error instanceof Error ? error.message : "Développement impossible en ce point.";
    }
    this.root.querySelectorAll<HTMLButtonElement>("[data-taylor-order]").forEach((button) => {
      button.setAttribute("aria-pressed", String(Number(button.dataset.taylorOrder) === this.order));
    });
    this.render();
  }

  private clampY(y: number): number {
    return Number.isFinite(y) ? Math.max(this.yRange[0], Math.min(this.yRange[1], y)) : 0;
  }

  private polynomial(x: number): number {
    return this.coefficients ? evaluatePolynomial(this.coefficients, x - this.x0) : Number.NaN;
  }

  /** Plus grand intervalle autour de x₀ où |f − P_N| < ε (balayage pas à pas). */
  private validityInterval(): [number, number] | null {
    if (!this.coefficients) return null;
    const [low, high] = this.window;
    const step = (high - low) / 1200;
    const ok = (x: number) => Math.abs(this.f.evaluate(x) - this.polynomial(x)) < this.tolerance;
    if (!ok(this.x0)) return null;
    let left = this.x0;
    while (left - step >= low && ok(left - step)) left -= step;
    let right = this.x0;
    while (right + step <= high && ok(right + step)) right += step;
    return [left, right];
  }

  render(): void {
    const f = this.f.evaluate;
    const interval = this.validityInterval();
    const view = this.main;
    view.begin({ xMin: this.window[0], xMax: this.window[1], yMin: this.yRange[0], yMax: this.yRange[1] });
    if (interval) {
      const ctx = view.ctx;
      ctx.fillStyle = "rgba(57, 115, 90, 0.11)";
      ctx.fillRect(view.px(interval[0]), 0, view.px(interval[1]) - view.px(interval[0]), view.height);
    }
    view.drawAxes({ xLabel: "x", yLabel: "y" });
    view.curve(f, POLY.blue, 3.4);
    if (this.coefficients) view.curve((x) => this.polynomial(x), POLY.green, 3.2, [10, 5]);
    this.labelCurves();
    if (interval) {
      view.segment(interval[0], view.visible.yMin, interval[1], view.visible.yMin, "#6fb592", 6);
    }
    // Écart au point d’évaluation.
    const fProbe = f(this.probe);
    const pProbe = this.polynomial(this.probe);
    if (Number.isFinite(fProbe) && Number.isFinite(pProbe)) {
      view.segment(this.probe, this.clampY(fProbe), this.probe, this.clampY(pProbe), POLY.red, 3);
      view.point(this.probe, this.clampY(pProbe), POLY.green, 4.5);
    }
    view.handle(this.probe, this.clampY(fProbe), POLY.red);
    view.handle(this.x0, this.clampY(f(this.x0)), POLY.ink);
    view.label("x₀", this.x0, this.clampY(f(this.x0)), POLY.ink, { dx: -10, dy: -14, align: "right", bold: true });
    this.drawLegend();

    this.renderError(interval);
    this.renderFormula(fProbe, pProbe, interval);
  }

  /** Légende dans le graphe : la fonction et le polynôme, avec leurs expressions. */
  private drawLegend(): void {
    this.main.legend([
      { kind: "line", color: POLY.blue, text: `f(x) = ${this.f.source}` },
      ...(this.coefficients ? [{ kind: "dashed" as const, color: POLY.green, text: `P${this.orderSubscript()}(x) = ${polynomialText(this.coefficients, this.x0)}` }] : []),
    ], [this.f.evaluate, (x) => this.polynomial(x)]);
  }

  /** Étiquettes « f » et « P_N » posées sur les courbes, là où elles sont dans la fenêtre. */
  private labelCurves(): void {
    const view = this.main;
    const [low, high] = this.window;
    const { yMin, yMax } = view.visible;
    const inside = (y: number) => Number.isFinite(y) && y > yMin + 0.08 * (yMax - yMin) && y < yMax - 0.08 * (yMax - yMin);
    const place = (g: (x: number) => number, text: string, color: string, fractions: number[], above: boolean) => {
      for (const fraction of fractions) {
        const x = low + fraction * (high - low);
        if (inside(g(x))) {
          view.label(text, x, g(x), color, { align: "center", dy: above ? -16 : 18, size: 15, bold: true });
          return;
        }
      }
    };
    place(this.f.evaluate, "f", POLY.blue, [0.88, 0.8, 0.12, 0.2, 0.7, 0.3], true);
    if (this.coefficients) place((x) => this.polynomial(x), `P${this.orderSubscript()}`, POLY.green, [0.4, 0.33, 0.62, 0.7, 0.25, 0.55], false);
  }

  private orderSubscript(): string {
    return String(this.order).split("").map((digit) => SUBSCRIPTS[Number(digit)]).join("");
  }

  private renderError(interval: [number, number] | null): void {
    const view = this.errorView;
    const limit = 5 * this.tolerance;
    view.begin({ xMin: this.window[0], xMax: this.window[1], yMin: -limit, yMax: limit });
    const ctx = view.ctx;
    ctx.fillStyle = "rgba(57, 115, 90, 0.14)";
    ctx.fillRect(0, view.py(this.tolerance), view.width, view.py(-this.tolerance) - view.py(this.tolerance));
    if (interval) {
      ctx.fillStyle = "rgba(57, 115, 90, 0.11)";
      ctx.fillRect(view.px(interval[0]), 0, view.px(interval[1]) - view.px(interval[0]), view.height);
    }
    view.drawAxes({ xLabel: "x", yLabel: "f − P" });
    if (this.coefficients) view.curve((x) => this.f.evaluate(x) - this.polynomial(x), POLY.red, 2.6);
    view.segment(this.x0, -limit, this.x0, limit, "rgba(65, 61, 58, 0.4)", 1, [4, 4]);
    view.point(this.probe, Math.max(-limit, Math.min(limit, this.f.evaluate(this.probe) - this.polynomial(this.probe))), POLY.red, 5);
    view.label(`±${formatValue(this.tolerance, 3)}`, this.window[1], this.tolerance, POLY.green, { align: "right", dx: -4, dy: -9, size: 11, italic: false });
  }

  private renderFormula(fProbe: number, pProbe: number, interval: [number, number] | null): void {
    const polynomial = required<HTMLElement>(this.root, '[data-taylor="polynomial"]');
    const note = required<HTMLElement>(this.root, '[data-taylor="note"]');
    const values = required<HTMLElement>(this.root, '[data-taylor="values"]');
    const subscript = this.orderSubscript();
    if (!this.coefficients) {
      polynomial.textContent = "Pas de développement en ce point.";
      values.innerHTML = "";
      note.textContent = this.seriesError;
      return;
    }
    polynomial.innerHTML = `P${subscript}(x) = ${polynomialHtml(this.coefficients, this.x0)}`;
    const gap = fProbe - pProbe;
    const relative = Math.abs(fProbe) > 1e-9 ? Math.abs(gap / fProbe) : Number.NaN;
    values.innerHTML = valuesMarkup([
      ["Point d’évaluation x", `${formatValue(this.probe, 2)} (h = ${formatValue(this.probe - this.x0, 2)})`],
      [`<span style="color:${POLY.blue}">f(x)</span>`, formatValue(fProbe, 5)],
      [`<span style="color:${POLY.green}">P${subscript}(x)</span>`, formatValue(pProbe, 5)],
      [`<span style="color:${POLY.red}">Écart f(x) − P${subscript}(x)</span>`, formatValue(gap, 5)],
      ["Écart relatif", Number.isFinite(relative) ? `${formatValue(100 * relative, 2)} %` : "—"],
      ["Précision atteinte pour", interval ? `x ∈ [${formatValue(interval[0], 2)} ; ${formatValue(interval[1], 2)}]` : "—"],
    ]);
    note.innerHTML = this.scenario?.id === "pendulum" && Number.isFinite(relative)
      ? `À θ = ${formatValue(this.probe, 2)} rad (${formatValue((this.probe * 180) / Math.PI, 0)}°), remplacer sin θ par θ fait une erreur relative de ${formatValue(100 * relative, 1)} %.`
      : "Changez l’ordre N ou le point x₀ : le polynôme colle à la fonction près de x₀, et s’en écarte loin de x₀.";
  }
}

/** Polynôme Σ cₙ hⁿ écrit en HTML : fractions simples si possible, variable x si x₀ = 0. */
export function polynomialHtml(coefficients: Series, x0: number): string {
  const variable = Math.abs(x0) < 1e-12 ? "x" : `(x ${x0 > 0 ? "−" : "+"} ${formatValue(Math.abs(x0), 2)})`;
  const terms: string[] = [];
  coefficients.forEach((coefficient, power) => {
    if (Math.abs(coefficient) < 1e-12) return;
    const sign = coefficient < 0 ? "−" : "+";
    const magnitude = Math.abs(coefficient);
    const fraction = simpleFraction(magnitude, 5040);
    const monomial = power === 0 ? "" : `${variable}${power > 1 ? String(power).split("").map((digit) => SUPERSCRIPTS[Number(digit)]).join("") : ""}`;
    let factor: string;
    if (fraction && fraction.denominator > 1 && fraction.numerator > 0) {
      factor = `<span class="math-fraction"><span>${fraction.numerator}</span><span>${fraction.denominator}</span></span>`;
    } else if (Math.abs(magnitude - 1) < 1e-12 && power > 0) {
      factor = "";
    } else {
      factor = Number(magnitude.toPrecision(4)).toString();
    }
    terms.push(`${sign} ${factor}${monomial}`.trim());
  });
  if (terms.length === 0) return "0";
  const text = terms.join(" ");
  return text.startsWith("+ ") ? text.slice(2) : text.replace(/^− /, "−");
}

/** Même polynôme en texte brut, pour le canevas : x − x³/6, 2x⁵/15, 0.5403(x − 1)… */
export function polynomialText(coefficients: Series, x0: number): string {
  const variable = Math.abs(x0) < 1e-12 ? "x" : `(x ${x0 > 0 ? "−" : "+"} ${formatValue(Math.abs(x0), 2)})`;
  const terms: string[] = [];
  coefficients.forEach((coefficient, power) => {
    if (Math.abs(coefficient) < 1e-12) return;
    const magnitude = Math.abs(coefficient);
    const fraction = simpleFraction(magnitude, 5040);
    const monomial = power === 0 ? "" : `${variable}${power > 1 ? String(power).split("").map((digit) => SUPERSCRIPTS[Number(digit)]).join("") : ""}`;
    let body: string;
    if (fraction && fraction.denominator > 1 && fraction.numerator > 0) {
      const numerator = fraction.numerator === 1 && monomial ? "" : String(fraction.numerator);
      body = `${numerator}${monomial}/${fraction.denominator}`;
    } else if (Math.abs(magnitude - 1) < 1e-12 && monomial) {
      body = monomial;
    } else {
      body = `${Number(magnitude.toPrecision(4))}${monomial}`;
    }
    terms.push(terms.length === 0 ? (coefficient < 0 ? `−${body}` : body) : `${coefficient < 0 ? "−" : "+"} ${body}`);
  });
  return terms.length === 0 ? "0" : terms.join(" ");
}
