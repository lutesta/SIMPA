// Simulation 00 · Outils mathématiques : quatre onglets qui suivent l’introduction du polycopié.

import { MATH_TOOLS_TAB_IDS } from "../../core/simulation-route";
import { CalculusTab, calculusMarkup } from "./calculus";
import { TaylorTab, taylorMarkup } from "./taylor";
import { TrigonometryTab, trigonometryMarkup } from "./trigonometry";
import { VectorsTab, vectorsMarkup } from "./vectors";

type TabId = (typeof MATH_TOOLS_TAB_IDS)[number];

const TAB_TITLES: Record<TabId, string> = {
  trigonometry: "Trigonométrie",
  vectors: "Vecteurs",
  calculus: "Dérivées et intégrales",
  taylor: "Développements limités",
};

export function mathToolsMarkup(): string {
  return `
    <main id="math-tools-view" class="shell shell--math" hidden>
      <header class="topbar">
        <div class="course-mark" aria-label="Outils mathématiques">
          <span class="course-mark__signal" aria-hidden="true"></span>
          <span>MÉCANIQUE · OUTILS MATHÉMATIQUES</span>
        </div>
        <div class="heading">
          <div>
            <p class="eyebrow">Polycopié · Introduction</p>
            <h1>Outils mathématiques</h1>
          </div>
          <p class="heading__intro">Les outils dont on se sert tout le semestre : trigonométrie, opérations sur les vecteurs, dérivées et intégrales, développements limités. Manipulez les figures, et tapez vos propres fonctions.</p>
        </div>
      </header>

      <nav class="math-tabs" role="tablist" aria-label="Choisir un outil">
        ${MATH_TOOLS_TAB_IDS.map((tab, index) => `<button type="button" role="tab" id="math-tab-${tab}" data-math-tab="${tab}" aria-controls="math-panel-${tab}" aria-selected="${index === 0}"><span>${String(index + 1).padStart(2, "0")}</span>${TAB_TITLES[tab]}</button>`).join("")}
      </nav>

      <section id="math-panel-trigonometry" data-math-panel="trigonometry" role="tabpanel" aria-labelledby="math-tab-trigonometry">${trigonometryMarkup()}</section>
      <section id="math-panel-vectors" data-math-panel="vectors" role="tabpanel" aria-labelledby="math-tab-vectors" hidden>${vectorsMarkup()}</section>
      <section id="math-panel-calculus" data-math-panel="calculus" role="tabpanel" aria-labelledby="math-tab-calculus" hidden>${calculusMarkup()}</section>
      <section id="math-panel-taylor" data-math-panel="taylor" role="tabpanel" aria-labelledby="math-tab-taylor" hidden>${taylorMarkup()}</section>
    </main>`;
}

export interface MathToolsController {
  pause(): void;
  resize(): void;
  /** Ouvre un onglet (`trigonometry`, `vectors`, `calculus`, `taylor`). */
  selectSubview(id: string): void;
  activeSubview(): string;
}

export function initMathTools(root: HTMLElement, options: { onSubviewChange?: (id: string) => void } = {}): MathToolsController {
  const panel = (id: TabId): HTMLElement => {
    const element = root.querySelector<HTMLElement>(`[data-math-panel="${id}"]`);
    if (!element) throw new Error(`Onglet introuvable : ${id}`);
    return element;
  };
  const tabs = {
    trigonometry: new TrigonometryTab(panel("trigonometry")),
    vectors: new VectorsTab(panel("vectors")),
    calculus: new CalculusTab(panel("calculus")),
    taylor: new TaylorTab(panel("taylor")),
  };
  let active: TabId = "trigonometry";

  const render = () => tabs[active].render();

  const select = (id: TabId, notify: boolean) => {
    active = id;
    tabs.calculus.pause();
    root.querySelectorAll<HTMLButtonElement>("[data-math-tab]").forEach((button) => {
      button.setAttribute("aria-selected", String(button.dataset.mathTab === id));
    });
    root.querySelectorAll<HTMLElement>("[data-math-panel]").forEach((element) => {
      element.hidden = element.dataset.mathPanel !== id;
    });
    // Le panneau vient d’être affiché : on attend la mise en page pour mesurer les canevas.
    requestAnimationFrame(render);
    if (notify) options.onSubviewChange?.(id);
  };

  root.querySelectorAll<HTMLButtonElement>("[data-math-tab]").forEach((button) => {
    button.addEventListener("click", () => select(button.dataset.mathTab as TabId, true));
  });

  let resizeFrame = 0;
  new ResizeObserver(() => {
    if (root.hidden) return;
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(render);
  }).observe(root);

  return {
    pause: () => tabs.calculus.pause(),
    resize: () => requestAnimationFrame(render),
    selectSubview(id: string) {
      if ((MATH_TOOLS_TAB_IDS as readonly string[]).includes(id)) select(id as TabId, false);
    },
    activeSubview: () => active,
  };
}
