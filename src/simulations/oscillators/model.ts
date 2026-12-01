// Oscillateur amorti et forcé : m ẍ + b ẋ + k x = F₀ cos(ω_e t).
// Polycopié, chapitre 6 « Oscillateurs » : sections « Oscillateur amorti », « Pertes d’énergie
// de l’oscillateur amorti » et « Oscillateur forcé ». Notations du polycopié :
// Ω₀ = √(k/m), γ = b/(2m), f₀ = F₀/m, ẍ + 2γẋ + Ω₀²x = f₀ cos(ω_e t).
// La solution est analytique et exacte : x = x_h + x_F (réponse libre + réponse forcée).

export interface OscillatorParameters {
  /** Masse m (kg). */
  m: number;
  /** Raideur k (N/m). */
  k: number;
  /** Coefficient de frottement visqueux b (kg/s). */
  b: number;
  /** Amplitude de la force extérieure F₀ (N). */
  F0: number;
  /** Pulsation d’excitation ω_e (rad/s). */
  omegaE: number;
  /** Position initiale x₀ (m), mesurée depuis l’équilibre. */
  x0: number;
  /** Vitesse initiale v₀ (m/s). */
  v0: number;
}

/** Régimes de l’oscillateur amorti, selon le signe de Δ = 4(γ² − Ω₀²). */
export type DampingRegime = "undamped" | "underdamped" | "critical" | "overdamped";

export interface OscillatorCharacteristics {
  /** Pulsation propre Ω₀ = √(k/m) (rad/s). */
  Omega0: number;
  /** Taux d’amortissement γ = b/(2m) (1/s). */
  gamma: number;
  /** f₀ = F₀/m (m/s²). */
  f0: number;
  /** Discriminant de l’équation caractéristique Δ = 4(γ² − Ω₀²) (1/s²). */
  delta: number;
  regime: DampingRegime;
  /** Pseudo-pulsation ω = √(Ω₀² − γ²) en régime sous-critique, sinon null. */
  omega: number | null;
  /** Facteur de qualité Q = Ω₀/(2γ) (infini sans amortissement). */
  Q: number;
  /** Pulsation de résonance d’amplitude ω_A = √(Ω₀² − 2γ²), null si 2γ² ≥ Ω₀². */
  omegaA: number | null;
  /** Pulsation de résonance d’absorption ω_P = Ω₀. */
  omegaP: number;
}

export interface OscillatorState {
  t: number;
  /** Position x (m). */
  x: number;
  /** Vitesse ẋ (m/s). */
  v: number;
  /** Accélération ẍ (m/s²). */
  a: number;
  /** Réponse forcée x_F (m). */
  xF: number;
  /** Réponse libre x_h = x − x_F (m). */
  xh: number;
  /** Force extérieure F(t) = F₀ cos(ω_e t) (N). */
  F: number;
  Ecin: number;
  Epot: number;
  Emec: number;
  /** Puissance fournie par la force extérieure P_ext = F ẋ (W). */
  Pext: number;
  /** Puissance dissipée P_diss = b ẋ² (W). */
  Pdiss: number;
}

/** Tolérance relative pour reconnaître γ = Ω₀ (critique) et ω_e = Ω₀ (résonance sans amortissement). */
const RELATIVE_TOLERANCE = 1e-6;

export function characteristics(p: OscillatorParameters): OscillatorCharacteristics {
  const Omega0 = Math.sqrt(p.k / p.m);
  const gamma = p.b / (2 * p.m);
  const f0 = p.F0 / p.m;
  const delta = 4 * (gamma * gamma - Omega0 * Omega0);
  let regime: DampingRegime;
  if (gamma === 0) regime = "undamped";
  else if (Math.abs(gamma - Omega0) <= RELATIVE_TOLERANCE * Omega0) regime = "critical";
  else regime = gamma < Omega0 ? "underdamped" : "overdamped";
  const omega = regime === "undamped" || regime === "underdamped" ? Math.sqrt(Omega0 * Omega0 - gamma * gamma) : null;
  const omegaA = 2 * gamma * gamma < Omega0 * Omega0 ? Math.sqrt(Omega0 * Omega0 - 2 * gamma * gamma) : null;
  return { Omega0, gamma, f0, delta, regime, omega, Q: gamma === 0 ? Infinity : Omega0 / (2 * gamma), omegaA, omegaP: Omega0 };
}

/** Vrai lorsque γ = 0 et ω_e = Ω₀ : il n’existe pas de régime permanent borné. */
export function isUndampedResonance(p: OscillatorParameters): boolean {
  const { Omega0, gamma } = characteristics(p);
  return gamma === 0 && Math.abs(p.omegaE - Omega0) <= RELATIVE_TOLERANCE * Omega0;
}

/** Amplitude du régime permanent C(ω_e) = f₀ / √((Ω₀² − ω_e²)² + (2γω_e)²). */
export function steadyAmplitude(p: OscillatorParameters, omegaE = p.omegaE): number {
  const { Omega0, gamma, f0 } = characteristics(p);
  const denominator = Math.hypot(Omega0 * Omega0 - omegaE * omegaE, 2 * gamma * omegaE);
  if (denominator === 0) return f0 === 0 ? 0 : Infinity;
  return f0 / denominator;
}

/** Déphasage φ(ω_e) = −atan2(2γω_e, Ω₀² − ω_e²), branche continue −π ≤ φ ≤ 0. */
export function steadyPhase(p: OscillatorParameters, omegaE = p.omegaE): number {
  const { Omega0, gamma } = characteristics(p);
  // 0 − atan2 évite un « −0 » lorsque l’angle est nul.
  return 0 - Math.atan2(2 * gamma * omegaE, Omega0 * Omega0 - omegaE * omegaE);
}

/** Puissance moyenne reçue en régime permanent ⟨P_ext⟩ = (F₀²/m) γω_e² / ((Ω₀² − ω_e²)² + 4γ²ω_e²). */
export function meanPower(p: OscillatorParameters, omegaE = p.omegaE): number {
  const { Omega0, gamma } = characteristics(p);
  const D = (Omega0 * Omega0 - omegaE * omegaE) ** 2 + 4 * gamma * gamma * omegaE * omegaE;
  if (D === 0) return 0;
  return ((p.F0 * p.F0) / p.m) * (gamma * omegaE * omegaE) / D;
}

/** Énergie mécanique moyenne stockée en régime permanent ⟨E_mec⟩ = ¼ C² (m ω_e² + k). */
export function meanStoredEnergy(p: OscillatorParameters, omegaE = p.omegaE): number {
  const C = steadyAmplitude(p, omegaE);
  return 0.25 * C * C * (p.m * omegaE * omegaE + p.k);
}

interface ForcedResponse { x: number; v: number }

/** Solution particulière x_F : régime permanent, ou t sin(Ω₀t) à la résonance sans amortissement. */
function forcedResponse(p: OscillatorParameters, t: number): ForcedResponse {
  const { Omega0, f0 } = characteristics(p);
  if (p.F0 === 0) return { x: 0, v: 0 };
  if (isUndampedResonance(p)) {
    // Polycopié, encadré « Sans amortissement : pas de régime permanent borné à la résonance ».
    const factor = f0 / (2 * Omega0);
    return {
      x: factor * t * Math.sin(Omega0 * t),
      v: factor * (Math.sin(Omega0 * t) + Omega0 * t * Math.cos(Omega0 * t)),
    };
  }
  const C = steadyAmplitude(p);
  const phi = steadyPhase(p);
  return {
    x: C * Math.cos(p.omegaE * t + phi),
    v: -C * p.omegaE * Math.sin(p.omegaE * t + phi),
  };
}

/** Réponse libre x_h, dont les constantes sont fixées par x_h(0) = X₀ et ẋ_h(0) = V₀. */
function freeResponse(p: OscillatorParameters, X0: number, V0: number, t: number): ForcedResponse {
  const { gamma, regime, omega, Omega0 } = characteristics(p);
  if (regime === "undamped" || regime === "underdamped") {
    // x_h = e^{−γt} [A cos(ωt) + B sin(ωt)]
    const w = omega as number;
    const A = X0;
    const B = (V0 + gamma * X0) / w;
    const decay = Math.exp(-gamma * t);
    const cos = Math.cos(w * t);
    const sin = Math.sin(w * t);
    return {
      x: decay * (A * cos + B * sin),
      v: decay * ((B * w - gamma * A) * cos - (A * w + gamma * B) * sin),
    };
  }
  if (regime === "critical") {
    // x_h = (A + Bt) e^{−γt}, avec γ = Ω₀.
    const g = Omega0;
    const A = X0;
    const B = V0 + g * X0;
    const decay = Math.exp(-g * t);
    return { x: (A + B * t) * decay, v: (B - g * (A + B * t)) * decay };
  }
  // x_h = A e^{λ_lent t} + B e^{λ_rapide t}
  const root = Math.sqrt(gamma * gamma - Omega0 * Omega0);
  const slow = -gamma + root;
  const fast = -gamma - root;
  const A = (V0 - fast * X0) / (slow - fast);
  const B = (slow * X0 - V0) / (slow - fast);
  return {
    x: A * Math.exp(slow * t) + B * Math.exp(fast * t),
    v: A * slow * Math.exp(slow * t) + B * fast * Math.exp(fast * t),
  };
}

/** Racines λ_lent et λ_rapide du régime surcritique (null sinon). */
export function overdampedRoots(p: OscillatorParameters): { slow: number; fast: number } | null {
  const { gamma, Omega0, regime } = characteristics(p);
  if (regime !== "overdamped") return null;
  const root = Math.sqrt(gamma * gamma - Omega0 * Omega0);
  return { slow: -gamma + root, fast: -gamma - root };
}

/**
 * Réponse libre écrite comme somme de deux contributions, x_h = first + second, comme dans le polycopié :
 * sous-critique e^{−γt}A cos(ωt) + e^{−γt}B sin(ωt) ; critique Ae^{−γt} + Bte^{−γt} ;
 * surcritique x_lent = Ae^{λ_lent t} + x_rapide = Be^{λ_rapide t}.
 */
export interface HomogeneousSolution {
  regime: DampingRegime;
  A: number;
  B: number;
  first(t: number): number;
  second(t: number): number;
  /** Majorant décroissant (à terme) de |x_h(t)| : C e^{−γt}, (|A| + |B|t) e^{−γt} ou |A|e^{λ_lent t} + |B|e^{λ_rapide t}. */
  envelope(t: number): number;
}

export function homogeneousSolution(p: OscillatorParameters, X0: number, V0: number): HomogeneousSolution {
  const { gamma, regime, omega, Omega0 } = characteristics(p);
  if (regime === "undamped" || regime === "underdamped") {
    const w = omega as number;
    const A = X0;
    const B = (V0 + gamma * X0) / w;
    const amplitude = Math.hypot(A, B);
    return {
      regime, A, B,
      first: (t) => Math.exp(-gamma * t) * A * Math.cos(w * t),
      second: (t) => Math.exp(-gamma * t) * B * Math.sin(w * t),
      envelope: (t) => amplitude * Math.exp(-gamma * t),
    };
  }
  if (regime === "critical") {
    const A = X0;
    const B = V0 + Omega0 * X0;
    return {
      regime, A, B,
      first: (t) => A * Math.exp(-Omega0 * t),
      second: (t) => B * t * Math.exp(-Omega0 * t),
      envelope: (t) => (Math.abs(A) + Math.abs(B) * t) * Math.exp(-Omega0 * t),
    };
  }
  const { slow, fast } = overdampedRoots(p) as { slow: number; fast: number };
  const A = (V0 - fast * X0) / (slow - fast);
  const B = (slow * X0 - V0) / (slow - fast);
  return {
    regime, A, B,
    first: (t) => A * Math.exp(slow * t),
    second: (t) => B * Math.exp(fast * t),
    envelope: (t) => Math.abs(A) * Math.exp(slow * t) + Math.abs(B) * Math.exp(fast * t),
  };
}

/** Réponse libre x_h de la solution complète : constantes fixées par x₀ − x_F(0) et v₀ − ẋ_F(0). */
export function homogeneousPart(p: OscillatorParameters): HomogeneousSolution {
  const forced0 = forcedResponse(p, 0);
  return homogeneousSolution(p, p.x0 - forced0.x, p.v0 - forced0.v);
}

/**
 * Estimation de la fin du régime transitoire : premier instant après lequel l’enveloppe de x_h reste
 * inférieure à `ratio`·C (1 % par défaut). Null sans force ou sans amortissement (pas de régime permanent atteint).
 */
export function transientEndTime(p: OscillatorParameters, ratio = 0.01): number | null {
  const { gamma, Omega0 } = characteristics(p);
  if (p.F0 === 0 || gamma === 0) return null;
  const threshold = ratio * steadyAmplitude(p);
  const h = homogeneousPart(p);
  const rate = h.regime === "overdamped" ? -(overdampedRoots(p) as { slow: number }).slow : gamma;
  // L’enveloppe décroît partout, sauf au régime critique où elle croît jusqu’à t = 1/Ω₀ − |A|/|B|.
  const start = h.regime === "critical" && h.B !== 0 ? Math.max(0, 1 / Omega0 - Math.abs(h.A) / Math.abs(h.B)) : 0;
  if (h.envelope(start) <= threshold) return start;
  let low = start;
  let high = start + 1 / rate;
  while (h.envelope(high) > threshold) high += (high - start);
  for (let iteration = 0; iteration < 80; iteration += 1) {
    const middle = (low + high) / 2;
    if (h.envelope(middle) > threshold) low = middle;
    else high = middle;
  }
  return high;
}

export function stateAt(p: OscillatorParameters, t: number): OscillatorState {
  const { Omega0, gamma, f0 } = characteristics(p);
  const forced0 = forcedResponse(p, 0);
  const forced = forcedResponse(p, t);
  const free = freeResponse(p, p.x0 - forced0.x, p.v0 - forced0.v, t);
  const x = forced.x + free.x;
  const v = forced.v + free.v;
  const F = p.F0 * Math.cos(p.omegaE * t);
  // L’accélération découle de l’équation du mouvement : ẍ = f₀ cos(ω_e t) − 2γẋ − Ω₀²x.
  const a = f0 * Math.cos(p.omegaE * t) - 2 * gamma * v - Omega0 * Omega0 * x;
  const Ecin = 0.5 * p.m * v * v;
  const Epot = 0.5 * p.k * x * x;
  return { t, x, v, a, xF: forced.x, xh: free.x, F, Ecin, Epot, Emec: Ecin + Epot, Pext: F * v, Pdiss: p.b * v * v };
}

/** Nombre d’échantillons pour tracer au moins ~40 points par période. */
export function sampleCount(p: OscillatorParameters, duration: number): number {
  const fastest = Math.max(characteristics(p).Omega0, p.omegaE, 1e-9);
  return Math.round(Math.min(8000, Math.max(600, (duration * fastest * 40) / (2 * Math.PI))));
}

export function sampleMotion(p: OscillatorParameters, duration: number, count = sampleCount(p, duration)): OscillatorState[] {
  return Array.from({ length: count + 1 }, (_, index) => stateAt(p, (index / count) * duration));
}

/** Pulsation qui maximise ⟨E_mec⟩ stockée (recherche numérique sur [0, ω_max]). */
export function omegaMaxStoredEnergy(p: OscillatorParameters, omegaMax: number): number {
  let best = 0;
  let bestValue = -Infinity;
  const steps = 4000;
  for (let index = 0; index <= steps; index += 1) {
    const w = (index / steps) * omegaMax;
    const value = meanStoredEnergy({ ...p, F0: 1 }, w);
    if (value > bestValue) {
      bestValue = value;
      best = w;
    }
  }
  return best;
}

/** Réglages de départ de chaque onglet. */
export const TAB_DEFAULTS = {
  free: { parameters: { m: 1, k: 25, b: 0, F0: 0, omegaE: 5, x0: 0.2, v0: 0 }, duration: 6 },
  damped: { parameters: { m: 1, k: 25, b: 2, F0: 0, omegaE: 5, x0: 0.2, v0: 0 }, duration: 8 },
  forced: { parameters: { m: 1, k: 25, b: 1, F0: 2, omegaE: 3, x0: 0.2, v0: 0 }, duration: 20 },
} satisfies Record<string, { parameters: OscillatorParameters; duration: number }>;

/** Rapports γ/Ω₀ des boutons « sous-critique », « critique », « surcritique » et des courbes de comparaison. */
export const REGIME_RATIOS = { underdamped: 0.2, critical: 1, overdamped: 2 } as const;

/** b qui donne le rapport γ/Ω₀ demandé : b = 2mγ = 2m·ratio·Ω₀. */
export function dampingForRatio(p: OscillatorParameters, ratio: number): number {
  return 2 * p.m * ratio * Math.sqrt(p.k / p.m);
}

export interface OscillatorPreset {
  id: string;
  title: string;
  /** Titres des encadrés du polycopié auxquels l’exemple renvoie. */
  sources: string[];
  /** Graphes utilisés : réponse libre amortie ou oscillateur forcé. */
  view: "damped" | "forced";
  parameters: OscillatorParameters;
  duration: number;
  showRegimes?: boolean;
  resonanceMode?: "amplitude" | "compare";
  /** Animation propre à l’exemple : porte vue de dessus ou balançoire (masse–ressort par défaut). */
  scene?: "door" | "swing";
}

// Exemples du cours : chacun place les curseurs selon un encadré du chapitre 6.
export const OSCILLATOR_PRESETS: OscillatorPreset[] = [
  {
    id: "door-closer",
    title: "Ferme-porte",
    sources: ["Porte équipée d’un ferme-porte"],
    view: "damped",
    parameters: { m: 1, k: 25, b: 10, F0: 0, omegaE: 5, x0: 0.3, v0: 0 },
    duration: 6,
    showRegimes: true,
    scene: "door",
  },
  {
    id: "swing",
    title: "Pousser une balançoire",
    sources: ["Pousser une balançoire"],
    view: "forced",
    parameters: { m: 1, k: 25, b: 0.25, F0: 0.5, omegaE: 5, x0: 0, v0: 0 },
    duration: 40,
    scene: "swing",
  },
  {
    id: "amplitude-vs-absorption",
    title: "Résonance d’amplitude et résonance d’absorption",
    sources: ["Deux questions différentes sur la résonance", "Ce que l’on maximise réellement"],
    view: "forced",
    parameters: { m: 1, k: 25, b: 4, F0: 5, omegaE: 4.1, x0: 0, v0: 0 },
    duration: 10,
    resonanceMode: "compare",
  },
  {
    id: "undamped-resonance",
    title: "Sans amortissement",
    sources: ["Sans amortissement : pas de régime permanent borné à la résonance"],
    view: "forced",
    parameters: { m: 1, k: 25, b: 0, F0: 1, omegaE: 5, x0: 0, v0: 0 },
    duration: 30,
  },
];

export function presetById(id: string): OscillatorPreset | undefined {
  return OSCILLATOR_PRESETS.find((preset) => preset.id === id);
}
