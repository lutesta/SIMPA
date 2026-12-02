import "./styles.css";
import { AnimationClock } from "./core/animation-clock";
import { registerWebMcpTools } from "./core/webmcp";
import { DEFAULT_SIMULATION_VIEW, hashForView, routeFromHash, type SimulationRoute, type SimulationView } from "./core/simulation-route";
import { homeMarkup } from "./home/home";
import { coordinateExplorerMarkup, initCoordinateExplorer } from "./simulations/coordinates/explorer";
import { initRelativeMotion, relativeMotionMarkup } from "./simulations/relative-motion/explorer";
import { initOscillators, oscillatorsMarkup } from "./simulations/oscillators/explorer";
import { initMathTools, mathToolsMarkup } from "./simulations/math-tools/explorer";
import {
  compileAccelerationExpression,
  deriveKinematicsEquations,
  type AccelerationFunction,
  type SymbolicKinematicsEquations,
} from "./simulations/kinematics-1d/expression";
import {
  DEFAULT_PARAMETERS,
  formatNumber,
  sampleTrajectory,
  signedTerm,
  stateAt,
  stateFromTrajectory,
  type KinematicsParameters,
} from "./simulations/kinematics-1d/model";
import { LineChart } from "./ui/line-chart";
import { MotionTrack } from "./ui/motion-track";

interface ParameterDefinition {
  key: keyof KinematicsParameters;
  label: string;
  symbol: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

const parameterDefinitions: ParameterDefinition[] = [
  { key: "x0", label: "Position initiale", symbol: "x₀", unit: "m", min: -10, max: 10, step: 0.5 },
  { key: "v0", label: "Vitesse initiale", symbol: "v₀", unit: "m/s", min: -10, max: 10, step: 0.5 },
  { key: "a", label: "Accélération", symbol: "a", unit: "m/s²", min: -5, max: 5, step: 0.1 },
  { key: "duration", label: "Durée", symbol: "T", unit: "s", min: 2, max: 30, step: 1 },
  { key: "timeScale", label: "Vitesse de lecture", symbol: "×", unit: "", min: 0.25, max: 3, step: 0.25 },
];

type AccelerationMode = "constant" | "function";

const DEFAULT_ACCELERATION_EXPRESSION = "0.8 + 0.6*sin(t)";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("Élément #app introuvable");

app.innerHTML = `
  <div class="application-frame">
    <nav class="simulation-switcher" aria-label="Choisir une simulation">
      <button id="show-home" class="simulation-switcher__brand" type="button" aria-label="SIMPA · Mécanique, page d’accueil"><span aria-hidden="true"></span><strong>SIMPA · MÉCANIQUE</strong></button>
      <div class="simulation-switcher__options" role="group" aria-label="Simulations disponibles">
        <button id="show-math-tools" type="button" aria-pressed="false"><small>00</small><span>Outils mathématiques</span></button>
        <button id="show-kinematics" type="button" aria-pressed="false"><small>01</small><span>Cinématique 1D</span></button>
        <button id="show-coordinates" type="button" aria-pressed="false"><small>02</small><span>Systèmes de coordonnées</span></button>
        <button id="show-relative-motion" type="button" aria-pressed="false"><small>03</small><span>Mouvement relatif</span></button>
        <button id="show-oscillators" type="button" aria-pressed="false"><small>04</small><span>Oscillateurs</span></button>
      </div>
    </nav>
  ${homeMarkup()}
  ${mathToolsMarkup()}
  <main id="kinematics-view" class="shell" hidden>
    <header class="topbar">
      <div class="course-mark" aria-label="Simulations de mécanique">
        <span class="course-mark__signal" aria-hidden="true"></span>
        <span>MÉCANIQUE · 1RE ANNÉE</span>
      </div>
      <div class="heading">
        <div>
          <p class="eyebrow">Cinématique rectiligne</p>
          <h1>Cinématique 1D interactive</h1>
        </div>
        <p class="heading__intro">Choisissez une accélération constante ou écrivez votre propre fonction a(t), puis observez le mouvement sous quatre angles.</p>
      </div>
    </header>

    <div class="learning-layout">
      <aside class="controls-card" aria-label="Paramètres de la simulation">
        <div class="panel-heading">
          <div>
            <span class="step-label">01</span>
            <h2>Régler</h2>
          </div>
          <button id="preset-button" class="text-button" type="button">Exemple</button>
        </div>
        <div class="acceleration-law">
          <span class="acceleration-law__label">Loi d’accélération</span>
          <div class="segmented-control" role="group" aria-label="Type d’accélération">
            <button id="constant-mode-button" type="button" aria-pressed="true">Constante</button>
            <button id="function-mode-button" type="button" aria-pressed="false">Fonction de t</button>
          </div>
        </div>
        <div id="function-editor" class="function-editor" hidden>
          <label for="acceleration-expression">Expression de l’accélération</label>
          <div class="expression-field">
            <span aria-hidden="true">a(t) =</span>
            <input id="acceleration-expression" type="text" value="${DEFAULT_ACCELERATION_EXPRESSION}" autocomplete="off" spellcheck="false" aria-describedby="expression-feedback expression-help" />
            <button id="apply-expression-button" type="button">Appliquer</button>
          </div>
          <p id="expression-feedback" class="expression-feedback" aria-live="polite">Fonction prête à être utilisée.</p>
          <p id="expression-help" class="expression-help">Utilisez t, pi, + − * / ^ et sin, cos, tan, sqrt, abs, exp ou ln.</p>
          <div class="expression-examples" aria-label="Exemples de fonctions">
            <button type="button" data-expression="2*sin(t)">Oscillation</button>
            <button type="button" data-expression="1 - 0.3*t">Freinage progressif</button>
            <button type="button" data-expression="0.15*t^2">Croissance quadratique</button>
          </div>
        </div>
        <div id="parameter-controls" class="parameter-controls"></div>
        <div class="transport" role="group" aria-label="Contrôles de lecture">
          <button id="play-button" class="button button--primary" type="button">
            <span class="play-icon" aria-hidden="true">▶</span>
            <span class="play-label">Démarrer</span>
          </button>
          <button id="reset-button" class="button button--secondary" type="button">Réinitialiser</button>
        </div>
        <p class="keyboard-hint"><kbd>Espace</kbd> lecture · <kbd>R</kbd> remise à zéro</p>
      </aside>

      <section class="workspace" aria-label="Résultats de la simulation">
        <div class="motion-card">
          <div class="motion-card__header">
            <div>
              <span class="step-label">02</span>
              <h2>Observer le mouvement</h2>
            </div>
            <div class="time-display"><span>t</span><strong id="time-value">0.00</strong><span>s</span></div>
          </div>
          <canvas id="motion-track" class="motion-track" aria-label="Animation du mobile sur un axe horizontal"></canvas>
          <div class="instant-values" aria-live="polite" aria-atomic="true">
            <div class="instant-value instant-value--x"><span>Position <em>x(t)</em></span><strong id="x-value">−4.00 m</strong></div>
            <div class="instant-value instant-value--v"><span>Vitesse <em>v(t)</em></span><strong id="v-value">3.00 m/s</strong></div>
            <div class="instant-value instant-value--a"><span>Accélération <em>a(t)</em></span><strong id="a-value">0.80 m/s²</strong></div>
          </div>
        </div>

        <div class="analysis-grid">
          <section class="graphs-card">
            <div class="panel-heading panel-heading--graphs">
              <div><span class="step-label">03</span><h2>Lire les graphes</h2></div>
              <span class="legend-note">Le curseur vertical suit le mobile</span>
            </div>
            <div class="charts" aria-label="Graphes synchronisés de position, vitesse et accélération">
              <canvas id="chart-x" class="chart" aria-label="Graphe de la position en fonction du temps"></canvas>
              <canvas id="chart-v" class="chart" aria-label="Graphe de la vitesse en fonction du temps"></canvas>
              <canvas id="chart-a" class="chart" aria-label="Graphe de l'accélération en fonction du temps"></canvas>
            </div>
          </section>

          <aside class="equations-card">
            <div class="panel-heading"><div><span class="step-label">04</span><h2>Relier aux équations</h2></div></div>
            <div class="equation-block equation-block--x">
              <div id="equation-x" class="equation">x(t) = x₀ + v₀t + <span class="fraction"><span>1</span><span>2</span></span>at²</div>
              <div id="equation-x-detail" class="equation-detail"></div>
            </div>
            <div class="equation-block equation-block--v">
              <div id="equation-v" class="equation">v(t) = v₀ + at</div>
              <div id="equation-v-detail" class="equation-detail"></div>
            </div>
            <div class="equation-block equation-block--a">
              <div id="equation-a" class="equation">a(t) = a = constante</div>
              <div id="equation-a-detail" class="equation-detail"></div>
            </div>
            <div class="concept-note">
              <span class="concept-note__icon" aria-hidden="true">↗</span>
              <p><strong>À observer</strong> La pente de x(t) donne v(t), et la pente de v(t) donne a(t).</p>
            </div>
          </aside>
        </div>
      </section>
    </div>
  </main>
  ${coordinateExplorerMarkup()}
  ${relativeMotionMarkup()}
  ${oscillatorsMarkup()}
  </div>
`;

const requiredElement = <T extends Element>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Élément introuvable: ${selector}`);
  return element;
};

const homeView = requiredElement<HTMLElement>("#home-view");
const showHomeButton = requiredElement<HTMLButtonElement>("#show-home");
const mathToolsView = requiredElement<HTMLElement>("#math-tools-view");
const kinematicsView = requiredElement<HTMLElement>("#kinematics-view");
const coordinatesView = requiredElement<HTMLElement>("#coordinates-view");
const relativeMotionView = requiredElement<HTMLElement>("#relative-motion-view");
const oscillatorsView = requiredElement<HTMLElement>("#oscillators-view");
const showMathToolsButton = requiredElement<HTMLButtonElement>("#show-math-tools");
const showKinematicsButton = requiredElement<HTMLButtonElement>("#show-kinematics");
const showCoordinatesButton = requiredElement<HTMLButtonElement>("#show-coordinates");
const showRelativeMotionButton = requiredElement<HTMLButtonElement>("#show-relative-motion");
const showOscillatorsButton = requiredElement<HTMLButtonElement>("#show-oscillators");
// Changer d’onglet ou de scénario met à jour la sous-ancre (#coordinates-polar…) si la vue est affichée.
// L’accueil s’affiche sans ancre : l’adresse racine reste celle du site.
const replaceHash = (view: SimulationView, subview: string | null): void => {
  const hash = view === "home" ? "" : hashForView(view, subview);
  if (location.hash !== hash) history.replaceState(null, "", hash || location.pathname + location.search);
};
const relativeMotionController = initRelativeMotion(relativeMotionView, {
  onScenarioChange: (id) => { if (!relativeMotionView.hidden) replaceHash("relative-motion", id); },
});
const mathToolsController = initMathTools(mathToolsView, {
  onSubviewChange: (id) => { if (!mathToolsView.hidden) replaceHash("math-tools", id); },
});
const oscillatorsController = initOscillators(oscillatorsView, {
  onSubviewChange: (id) => { if (!oscillatorsView.hidden) replaceHash("oscillators", id); },
});

function showSimulation(view: SimulationView): void {
  const showsHome = view === "home";
  const showsMathTools = view === "math-tools";
  const showsKinematics = view === "kinematics";
  const showsCoordinates = view === "coordinates";
  const showsRelativeMotion = view === "relative-motion";
  const showsOscillators = view === "oscillators";
  homeView.hidden = !showsHome;
  mathToolsView.hidden = !showsMathTools;
  kinematicsView.hidden = !showsKinematics;
  coordinatesView.hidden = !showsCoordinates;
  relativeMotionView.hidden = !showsRelativeMotion;
  oscillatorsView.hidden = !showsOscillators;
  showHomeButton.setAttribute("aria-current", String(showsHome));
  showMathToolsButton.setAttribute("aria-pressed", String(showsMathTools));
  showKinematicsButton.setAttribute("aria-pressed", String(showsKinematics));
  showCoordinatesButton.setAttribute("aria-pressed", String(showsCoordinates));
  showRelativeMotionButton.setAttribute("aria-pressed", String(showsRelativeMotion));
  showOscillatorsButton.setAttribute("aria-pressed", String(showsOscillators));
  if (!showsKinematics) {
    clock?.pause();
    syncPlayButton?.();
  }
  if (!showsMathTools) mathToolsController.pause();
  else mathToolsController.resize();
  if (!showsRelativeMotion) relativeMotionController.pause();
  else relativeMotionController.resize();
  if (!showsOscillators) oscillatorsController.pause();
  else oscillatorsController.resize();
  if (showsHome) window.scrollTo(0, 0);
  window.requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
}

// Onglet ou scénario affiché dans une vue, pour écrire l’ancre complète.
function currentSubview(view: SimulationView): string | null {
  if (view === "math-tools") return mathToolsController.activeSubview();
  if (view === "coordinates") return coordinateController.activeSystem();
  if (view === "relative-motion") return relativeMotionController.activeScenario();
  if (view === "oscillators") return oscillatorsController.activeSubview();
  return null;
}

// L’ancre garde l’URL partageable ; replaceState évite d’empiler une entrée d’historique par clic.
function selectSimulation(view: SimulationView): void {
  if (view === "home" || routeFromHash(location.hash)?.view !== view) replaceHash(view, currentSubview(view));
  showSimulation(view);
}

function applyRoute(route: SimulationRoute): void {
  if (route.subview && route.view === "math-tools") mathToolsController.selectSubview(route.subview);
  if (route.subview && route.view === "coordinates") coordinateController.selectSystem(route.subview);
  if (route.subview && route.view === "relative-motion") relativeMotionController.selectScenario(route.subview);
  if (route.subview && route.view === "oscillators") oscillatorsController.selectSubview(route.subview);
  showSimulation(route.view);
}

showHomeButton.addEventListener("click", () => selectSimulation("home"));
showMathToolsButton.addEventListener("click", () => selectSimulation("math-tools"));
showKinematicsButton.addEventListener("click", () => selectSimulation("kinematics"));
showCoordinatesButton.addEventListener("click", () => selectSimulation("coordinates"));
showRelativeMotionButton.addEventListener("click", () => selectSimulation("relative-motion"));
showOscillatorsButton.addEventListener("click", () => selectSimulation("oscillators"));
const coordinateController = initCoordinateExplorer(coordinatesView, {
  onSystemChange: (id) => { if (!coordinatesView.hidden) replaceHash("coordinates", id); },
});
// Les canevas dessinent les symboles avec la police des formules : on les redessine une fois celle-ci chargée.
void document.fonts?.ready.then(() => window.dispatchEvent(new Event("resize")));

let parameters: KinematicsParameters = { ...DEFAULT_PARAMETERS };
let accelerationMode: AccelerationMode = "constant";
let accelerationExpression = DEFAULT_ACCELERATION_EXPRESSION;
let customAcceleration: AccelerationFunction = compileAccelerationExpression(accelerationExpression);
let customEquations: SymbolicKinematicsEquations | null = deriveKinematicsEquations(
  accelerationExpression,
  parameters.x0,
  parameters.v0,
);
let samples = sampleTrajectory(parameters);
const clock = new AnimationClock();
const motionTrack = new MotionTrack(requiredElement<HTMLCanvasElement>("#motion-track"));
const charts = [
  new LineChart(requiredElement<HTMLCanvasElement>("#chart-x"), { key: "x", symbol: "x", unit: "m", color: "#ff0000" }),
  new LineChart(requiredElement<HTMLCanvasElement>("#chart-v"), { key: "v", symbol: "v", unit: "m/s", color: "#00a79f" }),
  new LineChart(requiredElement<HTMLCanvasElement>("#chart-a"), { key: "a", symbol: "a", unit: "m/s²", color: "#007480" }),
];

const controlsContainer = requiredElement<HTMLDivElement>("#parameter-controls");
const playButton = requiredElement<HTMLButtonElement>("#play-button");
const playIcon = requiredElement<HTMLSpanElement>(".play-icon");
const playLabel = requiredElement<HTMLSpanElement>(".play-label");
const constantModeButton = requiredElement<HTMLButtonElement>("#constant-mode-button");
const functionModeButton = requiredElement<HTMLButtonElement>("#function-mode-button");
const functionEditor = requiredElement<HTMLDivElement>("#function-editor");
const expressionInput = requiredElement<HTMLInputElement>("#acceleration-expression");
const expressionFeedback = requiredElement<HTMLParagraphElement>("#expression-feedback");

for (const definition of parameterDefinitions) {
  const row = document.createElement("div");
  row.className = "parameter-row";
  row.id = `parameter-${definition.key}`;
  row.innerHTML = `
    <div class="parameter-row__label">
      <label for="${definition.key}-range"><span>${definition.label}</span><em>${definition.symbol}</em></label>
      <div class="number-field">
        <input id="${definition.key}-number" type="number" min="${definition.min}" max="${definition.max}" step="${definition.step}" value="${parameters[definition.key]}" aria-label="${definition.label}" />
        ${definition.unit ? `<span>${definition.unit}</span>` : ""}
      </div>
    </div>
    <input id="${definition.key}-range" class="range" type="range" min="${definition.min}" max="${definition.max}" step="${definition.step}" value="${parameters[definition.key]}" aria-label="${definition.label}" />
  `;
  controlsContainer.append(row);

  const range = requiredElement<HTMLInputElement>(`#${definition.key}-range`);
  const number = requiredElement<HTMLInputElement>(`#${definition.key}-number`);
  const update = (rawValue: string) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;
    const value = Math.min(definition.max, Math.max(definition.min, parsed));
    const nextParameters = { ...parameters, [definition.key]: value };
    if (commitParameters(nextParameters)) {
      range.value = String(value);
      number.value = String(value);
    } else {
      range.value = String(parameters[definition.key]);
      number.value = String(parameters[definition.key]);
    }
  };
  range.addEventListener("input", () => update(range.value));
  number.addEventListener("change", () => update(number.value));
}

function activeAcceleration(): AccelerationFunction | undefined {
  return accelerationMode === "function" ? customAcceleration : undefined;
}

function setExpressionFeedback(message: string, state: "neutral" | "success" | "error"): void {
  expressionFeedback.textContent = message;
  expressionFeedback.classList.toggle("is-success", state === "success");
  expressionFeedback.classList.toggle("is-error", state === "error");
}

function resetClockAndRender(): void {
  clock.pause();
  clock.reset();
  syncPlayButton();
  render();
}

function commitParameters(nextParameters: KinematicsParameters): boolean {
  try {
    const nextSamples = sampleTrajectory(nextParameters, 240, activeAcceleration());
    const nextEquations = accelerationMode === "function"
      ? deriveKinematicsEquations(accelerationExpression, nextParameters.x0, nextParameters.v0)
      : customEquations;
    parameters = nextParameters;
    samples = nextSamples;
    customEquations = nextEquations;
    if (accelerationMode === "function") {
      setExpressionFeedback("Fonction valide — trajectoire recalculée.", "success");
    }
    resetClockAndRender();
    return true;
  } catch (error) {
    setExpressionFeedback(error instanceof Error ? error.message : "Impossible de calculer cette trajectoire.", "error");
    return false;
  }
}

function syncAccelerationControls(): void {
  const usesFunction = accelerationMode === "function";
  constantModeButton.setAttribute("aria-pressed", String(!usesFunction));
  functionModeButton.setAttribute("aria-pressed", String(usesFunction));
  functionEditor.hidden = !usesFunction;
  requiredElement<HTMLDivElement>("#parameter-a").hidden = usesFunction;
}

function setAccelerationMode(mode: AccelerationMode): void {
  if (mode === "function") {
    applyAccelerationExpression(expressionInput.value);
    return;
  }
  accelerationMode = "constant";
  samples = sampleTrajectory(parameters);
  syncAccelerationControls();
  resetClockAndRender();
}

function applyAccelerationExpression(source: string): void {
  try {
    const expression = source.trim();
    const acceleration = compileAccelerationExpression(expression);
    const nextSamples = sampleTrajectory(parameters, 240, acceleration);
    const nextEquations = deriveKinematicsEquations(expression, parameters.x0, parameters.v0);
    accelerationExpression = expression;
    customAcceleration = acceleration;
    customEquations = nextEquations;
    accelerationMode = "function";
    samples = nextSamples;
    expressionInput.value = expression;
    setExpressionFeedback("Fonction valide — trajectoire recalculée.", "success");
    syncAccelerationControls();
    resetClockAndRender();
  } catch (error) {
    setExpressionFeedback(error instanceof Error ? error.message : "Expression invalide.", "error");
  }
}

function togglePlayback(): void {
  if (clock.isRunning) clock.pause();
  else {
    if (clock.time >= parameters.duration) clock.reset();
    clock.play();
  }
  syncPlayButton();
}

function reset(): void {
  clock.pause();
  clock.reset();
  syncPlayButton();
  render();
}

function syncPlayButton(): void {
  playIcon.textContent = clock.isRunning ? "Ⅱ" : "▶";
  playLabel.textContent = clock.isRunning ? "Pause" : clock.time >= parameters.duration ? "Rejouer" : "Démarrer";
  playButton.setAttribute("aria-pressed", String(clock.isRunning));
}

function syncControls(): void {
  for (const definition of parameterDefinitions) {
    requiredElement<HTMLInputElement>(`#${definition.key}-range`).value = String(parameters[definition.key]);
    requiredElement<HTMLInputElement>(`#${definition.key}-number`).value = String(parameters[definition.key]);
  }
  expressionInput.value = accelerationExpression;
  syncAccelerationControls();
}

function currentState() {
  const acceleration = activeAcceleration();
  return acceleration
    ? stateFromTrajectory(samples, clock.time, acceleration)
    : stateAt(clock.time, parameters);
}

function render(): void {
  const state = currentState();
  requiredElement<HTMLElement>("#time-value").textContent = formatNumber(state.t);
  requiredElement<HTMLElement>("#x-value").textContent = `${formatNumber(state.x)} m`;
  requiredElement<HTMLElement>("#v-value").textContent = `${formatNumber(state.v)} m/s`;
  requiredElement<HTMLElement>("#a-value").textContent = `${formatNumber(state.a)} m/s²`;
  const equationX = requiredElement<HTMLElement>("#equation-x");
  const equationV = requiredElement<HTMLElement>("#equation-v");
  const equationA = requiredElement<HTMLElement>("#equation-a");
  const equationXDetail = requiredElement<HTMLElement>("#equation-x-detail");
  const equationVDetail = requiredElement<HTMLElement>("#equation-v-detail");
  const equationADetail = requiredElement<HTMLElement>("#equation-a-detail");

  if (accelerationMode === "constant") {
    equationX.innerHTML = "x(t) = x₀ + v₀t + <span class=\"fraction\"><span>1</span><span>2</span></span>at²";
    equationV.textContent = "v(t) = v₀ + at";
    equationA.textContent = "a(t) = a = constante";
    equationXDetail.textContent =
      `x(t) = ${formatNumber(parameters.x0)} ${signedTerm(parameters.v0)}t ${signedTerm(0.5 * parameters.a)}t²`;
    equationVDetail.textContent = `v(t) = ${formatNumber(parameters.v0)} ${signedTerm(parameters.a)}t`;
    equationADetail.textContent = `a(t) = ${formatNumber(parameters.a)} m/s²`;
  } else {
    if (customEquations) {
      equationX.innerHTML = customEquations.position;
      equationV.innerHTML = customEquations.velocity;
      equationA.innerHTML = customEquations.acceleration;
      equationXDetail.textContent = `À t = ${formatNumber(state.t)} s : x = ${formatNumber(state.x)} m`;
      equationVDetail.textContent = `À t = ${formatNumber(state.t)} s : v = ${formatNumber(state.v)} m/s`;
      equationADetail.textContent = `À t = ${formatNumber(state.t)} s : a = ${formatNumber(state.a)} m/s²`;
    } else {
      equationX.textContent = `x(${formatNumber(state.t)}) = ${formatNumber(state.x)} m`;
      equationV.textContent = `v(${formatNumber(state.t)}) = ${formatNumber(state.v)} m/s`;
      equationA.textContent = `a(t) = ${accelerationExpression}`;
      equationXDetail.textContent = "Valeur mise à jour par le calcul numérique.";
      equationVDetail.textContent = "Valeur mise à jour par le calcul numérique.";
      equationADetail.textContent = `a(${formatNumber(state.t)}) = ${formatNumber(state.a)} m/s²`;
    }
  }
  motionTrack.render(samples, state);
  charts.forEach((chart) => chart.render(samples, state, parameters.duration));
}

function animate(timestamp: number): void {
  if (clock.tick(timestamp, parameters.timeScale, parameters.duration)) {
    render();
    if (!clock.isRunning) syncPlayButton();
  }
  requestAnimationFrame(animate);
}

playButton.addEventListener("click", togglePlayback);
constantModeButton.addEventListener("click", () => setAccelerationMode("constant"));
functionModeButton.addEventListener("click", () => setAccelerationMode("function"));
requiredElement<HTMLButtonElement>("#apply-expression-button").addEventListener("click", () => {
  applyAccelerationExpression(expressionInput.value);
});
expressionInput.addEventListener("input", () => {
  setExpressionFeedback("Modification non appliquée.", "neutral");
});
expressionInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") applyAccelerationExpression(expressionInput.value);
});
document.querySelectorAll<HTMLButtonElement>("[data-expression]").forEach((button) => {
  button.addEventListener("click", () => {
    expressionInput.value = button.dataset.expression ?? DEFAULT_ACCELERATION_EXPRESSION;
    applyAccelerationExpression(expressionInput.value);
  });
});
requiredElement<HTMLButtonElement>("#reset-button").addEventListener("click", reset);
requiredElement<HTMLButtonElement>("#preset-button").addEventListener("click", () => {
  parameters = { ...DEFAULT_PARAMETERS };
  accelerationMode = "constant";
  accelerationExpression = DEFAULT_ACCELERATION_EXPRESSION;
  customAcceleration = compileAccelerationExpression(accelerationExpression);
  customEquations = deriveKinematicsEquations(accelerationExpression, parameters.x0, parameters.v0);
  samples = sampleTrajectory(parameters);
  setExpressionFeedback("Fonction prête à être utilisée.", "neutral");
  syncControls();
  resetClockAndRender();
});

document.addEventListener("keydown", (event) => {
  const target = event.target as HTMLElement | null;
  if (target?.matches("input, button")) return;
  if (kinematicsView.hidden) return;
  if (event.code === "Space") {
    event.preventDefault();
    togglePlayback();
  }
  if (event.key.toLowerCase() === "r") reset();
});

let resizeFrame = 0;
new ResizeObserver(() => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(render);
}).observe(requiredElement<HTMLElement>(".workspace"));

registerWebMcpTools({
  setParameters(next) {
    const nextParameters = { ...parameters, ...next };
    samples = sampleTrajectory(nextParameters, 240, activeAcceleration());
    if (accelerationMode === "function") {
      customEquations = deriveKinematicsEquations(accelerationExpression, nextParameters.x0, nextParameters.v0);
    }
    parameters = nextParameters;
    syncControls();
    resetClockAndRender();
    return { ...parameters };
  },
  control(action) {
    if (action === "play") {
      if (!clock.isRunning) togglePlayback();
    } else if (action === "pause") {
      clock.pause();
      syncPlayButton();
    } else reset();
  },
  getSnapshot() {
    return { parameters: { ...parameters }, state: currentState(), running: clock.isRunning };
  },
});

syncAccelerationControls();
render();
requestAnimationFrame(animate);

// Vue initiale lue dans l’ancre (QR codes du polycopié), puis suivi des changements d’ancre.
// Appelé en fin de fichier : showSimulation utilise l’horloge de la cinématique, déclarée plus haut.
// Sans ancre (ou avec l’ancre vide laissée par le bouton « précédent »), on revient à l’accueil.
const routeFromLocation = (): SimulationRoute | null =>
  routeFromHash(location.hash) ?? (location.hash.length <= 1 ? { view: DEFAULT_SIMULATION_VIEW, subview: null } : null);
applyRoute(routeFromLocation() ?? { view: DEFAULT_SIMULATION_VIEW, subview: null });
window.addEventListener("hashchange", () => {
  const route = routeFromLocation();
  if (route) applyRoute(route);
});
