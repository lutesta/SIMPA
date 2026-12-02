// Éléments d’interface partagés par les onglets des outils mathématiques.

import { compileFunction, type UserFunction } from "./model";

export interface SliderDefinition {
  id: string;
  label: string;
  /** Symbole en HTML (indices en <sub>). */
  symbol: string;
  unit?: string;
  min: number;
  max: number;
  step: number;
  value: number;
}

/** Ligne « libellé + champ numérique + curseur », mêmes classes que les autres simulations. */
export function sliderMarkup(definition: SliderDefinition): string {
  return `
    <div class="parameter-row" data-math-slider="${definition.id}">
      <div class="parameter-row__label">
        <label for="${definition.id}-range"><span>${definition.label}</span><em>${definition.symbol}</em></label>
        <div class="number-field">
          <input id="${definition.id}-number" type="number" min="${definition.min}" max="${definition.max}" step="${definition.step}" value="${definition.value}" aria-label="${definition.label}" />
          ${definition.unit ? `<span>${definition.unit}</span>` : ""}
        </div>
      </div>
      <input id="${definition.id}-range" class="range" type="range" min="${definition.min}" max="${definition.max}" step="${definition.step}" value="${definition.value}" aria-label="${definition.label}" />
    </div>`;
}

export interface Slider {
  readonly value: number;
  set(value: number): void;
  setBounds(min: number, max: number, step?: number): void;
}

/** Relie le curseur et le champ numérique ; `onChange` reçoit la valeur bornée. */
export function bindSlider(root: HTMLElement, id: string, onChange: (value: number) => void): Slider {
  const range = required<HTMLInputElement>(root, `#${id}-range`);
  const number = required<HTMLInputElement>(root, `#${id}-number`);
  let current = Number(range.value);
  const clamp = (value: number) => Math.min(Number(range.max), Math.max(Number(range.min), value));
  const show = (value: number) => {
    range.value = String(value);
    // Le champ affiche une valeur arrondie au pas, sans « −0 ».
    const decimals = Math.max(0, -Math.floor(Math.log10(Number(range.step) || 1)));
    const rounded = Number(value.toFixed(Math.min(decimals + 1, 6)));
    number.value = String(rounded === 0 ? 0 : rounded);
  };
  const commit = (raw: string) => {
    const parsed = Number(raw.replace(",", ".").replace("−", "-"));
    if (!Number.isFinite(parsed)) {
      show(current);
      return;
    }
    current = clamp(parsed);
    show(current);
    onChange(current);
  };
  range.addEventListener("input", () => commit(range.value));
  number.addEventListener("change", () => commit(number.value));
  show(current);
  return {
    get value() {
      return current;
    },
    set(value: number) {
      current = clamp(value);
      show(current);
    },
    setBounds(min: number, max: number, step?: number) {
      for (const input of [range, number]) {
        input.min = String(min);
        input.max = String(max);
        if (step !== undefined) input.step = String(step);
      }
      current = clamp(current);
      show(current);
    },
  };
}

export interface FunctionExample {
  expression: string;
  label: string;
  /** Fenêtre [x_min, x_max] adaptée à l’exemple. */
  window?: [number, number];
}

/** Champ « f(x) = … » avec bouton Appliquer, message de validation et exemples. */
export function functionFieldMarkup(id: string, initial: string, examples: FunctionExample[]): string {
  return `
    <div class="function-editor math-function-editor">
      <label for="${id}-expression">Fonction étudiée</label>
      <div class="expression-field">
        <span aria-hidden="true">f(x) =</span>
        <input id="${id}-expression" type="text" value="${initial}" autocomplete="off" spellcheck="false" autocapitalize="off" aria-describedby="${id}-feedback ${id}-help" />
        <button id="${id}-apply" type="button">Appliquer</button>
      </div>
      <p id="${id}-feedback" class="expression-feedback" aria-live="polite"></p>
      <p id="${id}-help" class="expression-help">Utilisez x, pi, + − * / ^ et sin, cos, tan, sqrt, exp, ln, abs, atan, asin, acos. Exemple : x*cos(x^2).</p>
      <div class="expression-examples" aria-label="Exemples de fonctions">
        ${examples.map((example) => `<button type="button" data-math-expression="${example.expression}"${example.window ? ` data-math-window="${example.window.join(",")}"` : ""}>${example.label}</button>`).join("")}
      </div>
    </div>`;
}

export interface FunctionField {
  readonly current: UserFunction;
  /** Applique une expression (exemple, scénario) ; renvoie false si elle est invalide. */
  apply(source: string): boolean;
  setMessage(message: string, state: "neutral" | "success" | "error"): void;
}

/**
 * Relie le champ de saisie. `validate` peut refuser une fonction valide syntaxiquement
 * (par exemple non définie sur la fenêtre) en levant une erreur au message explicite.
 */
export function bindFunctionField(
  root: HTMLElement,
  id: string,
  onApply: (f: UserFunction) => void,
  options: {
    validate?: (f: UserFunction) => void;
    /** Appelé avant d’appliquer un exemple qui précise sa fenêtre. */
    onExampleWindow?: (window: [number, number]) => void;
  } = {},
): FunctionField {
  const validate = options.validate ?? (() => {});
  const input = required<HTMLInputElement>(root, `#${id}-expression`);
  const feedback = required<HTMLElement>(root, `#${id}-feedback`);
  let current = compileFunction(input.value);
  const setMessage = (message: string, state: "neutral" | "success" | "error") => {
    feedback.textContent = message;
    feedback.classList.toggle("is-success", state === "success");
    feedback.classList.toggle("is-error", state === "error");
  };
  const apply = (source: string): boolean => {
    try {
      const next = compileFunction(source);
      validate(next);
      current = next;
      input.value = next.source;
      setMessage("Fonction valide, graphes mis à jour.", "success");
      onApply(next);
      return true;
    } catch (error) {
      input.value = source;
      setMessage(error instanceof Error ? error.message : "Expression invalide.", "error");
      return false;
    }
  };
  required<HTMLButtonElement>(root, `#${id}-apply`).addEventListener("click", () => apply(input.value));
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") apply(input.value);
  });
  input.addEventListener("input", () => setMessage("Modification non appliquée : appuyez sur Entrée.", "neutral"));
  root.querySelectorAll<HTMLButtonElement>("[data-math-expression]").forEach((button) => {
    button.addEventListener("click", () => {
      const window = button.dataset.mathWindow?.split(",").map(Number);
      if (window && window.length === 2) options.onExampleWindow?.([window[0] ?? -1, window[1] ?? 1]);
      apply(button.dataset.mathExpression ?? "");
    });
  });
  return {
    get current() {
      return current;
    },
    apply,
    setMessage,
  };
}

/** Liste « grandeur : valeur » (balises <dl>). */
export function valuesMarkup(rows: Array<[string, string]>): string {
  return rows.map(([term, value]) => `<div><dt>${term}</dt><dd>${value}</dd></div>`).join("");
}

export function required<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Élément introuvable : ${selector}`);
  return element;
}

/** Fenêtre d’affichage en y : quantiles des valeurs (asymptotes écartées), zéro inclus. */
export function autoYRange(values: number[], options: { includeZero?: boolean; minSpan?: number } = {}): [number, number] {
  const finite = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (finite.length === 0) return [-1, 1];
  const pick = (q: number) => finite[Math.min(finite.length - 1, Math.max(0, Math.round(q * (finite.length - 1))))] ?? 0;
  let low = pick(0.03);
  let high = pick(0.97);
  // Si les quantiles écartent peu de valeurs (fonction régulière), on garde les extrêmes.
  const fullLow = finite[0] ?? low;
  const fullHigh = finite[finite.length - 1] ?? high;
  if (fullHigh - fullLow < 4 * (high - low + 1e-12)) {
    low = fullLow;
    high = fullHigh;
  }
  if (options.includeZero !== false) {
    low = Math.min(low, 0);
    high = Math.max(high, 0);
  }
  const minSpan = options.minSpan ?? 1;
  if (high - low < minSpan) {
    const middle = (high + low) / 2;
    low = middle - minSpan / 2;
    high = middle + minSpan / 2;
  }
  const margin = (high - low) * 0.1;
  return [low - margin, high + margin];
}

/** Champs « fenêtre : x de … à … ». */
export function windowMarkup(id: string, window: [number, number]): string {
  return `
    <div class="math-window" role="group" aria-label="Fenêtre d’affichage">
      <span>Fenêtre</span>
      <label><em>x</em> de <input id="${id}-xmin" type="number" step="0.5" value="${window[0]}" aria-label="x minimal" /></label>
      <label>à <input id="${id}-xmax" type="number" step="0.5" value="${window[1]}" aria-label="x maximal" /></label>
    </div>`;
}

export interface WindowField {
  readonly value: [number, number];
  set(window: [number, number]): void;
}

/** Relie les champs de fenêtre ; on impose x_min < x_max et une largeur raisonnable. */
export function bindWindow(root: HTMLElement, id: string, initial: [number, number], onChange: (window: [number, number]) => void): WindowField {
  const minInput = required<HTMLInputElement>(root, `#${id}-xmin`);
  const maxInput = required<HTMLInputElement>(root, `#${id}-xmax`);
  let current: [number, number] = [...initial];
  const show = () => {
    minInput.value = String(current[0]);
    maxInput.value = String(current[1]);
  };
  const commit = () => {
    const low = Number(minInput.value.replace(",", ".").replace("−", "-"));
    const high = Number(maxInput.value.replace(",", ".").replace("−", "-"));
    if (Number.isFinite(low) && Number.isFinite(high) && high - low >= 0.1 && high - low <= 200) {
      current = [low, high];
      onChange(current);
    }
    show();
  };
  minInput.addEventListener("change", commit);
  maxInput.addEventListener("change", commit);
  return {
    get value() {
      return current;
    },
    set(window: [number, number]) {
      current = [...window];
      show();
    },
  };
}

/** Échantillonne f sur la fenêtre ; erreur explicite si f n’y est presque jamais définie. */
export function requireDefinedOn(f: (x: number) => number, window: [number, number]): void {
  let defined = 0;
  for (let index = 0; index <= 200; index += 1) {
    if (Number.isFinite(f(window[0] + ((window[1] - window[0]) * index) / 200))) defined += 1;
  }
  if (defined < 10) throw new Error("f(x) n’est pas définie sur la fenêtre choisie : changez la fenêtre ou la fonction.");
}
