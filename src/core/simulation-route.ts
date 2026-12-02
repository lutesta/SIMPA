// Ancres d’URL qui sélectionnent une simulation (https://…/SIMPA/#coordinates)
// et, le cas échéant, un onglet ou un scénario (https://…/SIMPA/#coordinates-polar).
// Ces noms sont imprimés dans les QR codes du polycopié : ne jamais les renommer ni les supprimer.
// `home` est la page d’accueil, affichée aussi quand l’URL n’a pas d’ancre.
export const SIMULATION_VIEWS = ["home", "math-tools", "kinematics", "coordinates", "relative-motion", "oscillators"] as const;

export type SimulationView = (typeof SIMULATION_VIEWS)[number];

export const DEFAULT_SIMULATION_VIEW: SimulationView = "home";

/** Onglets des outils mathématiques (sous-ancres `#math-tools-<id>`). */
export const MATH_TOOLS_TAB_IDS = ["trigonometry", "vectors", "calculus", "taylor"] as const;

/** Onglets de la vue « coordonnées » (sous-ancres `#coordinates-<id>`). */
export const COORDINATE_SYSTEM_IDS = ["cartesian", "polar", "cylindrical", "spherical", "frenet"] as const;

/** Scénarios du mouvement relatif (sous-ancres `#relative-motion-<id>`), mêmes ids que `RELATIVE_MOTION_SCENARIOS`. */
export const RELATIVE_MOTION_SCENARIO_IDS = [
  "uniform-translation",
  "accelerated-translation",
  "fixed-on-disk",
  "radial-coriolis",
  "accelerated-rotation",
  "general-motion",
] as const;

/**
 * Onglets de l’oscillateur, puis exemples du cours (sous-ancres `#oscillators-<id>`).
 * Les ids d’exemples sont ceux de `OSCILLATOR_PRESETS` et ouvrent l’onglet « Exemples du cours ».
 */
export const OSCILLATOR_TAB_IDS = ["free", "damped", "forced", "examples"] as const;
export const OSCILLATOR_EXAMPLE_IDS = [
  "door-closer",
  "swing",
  "amplitude-vs-absorption",
  "undamped-resonance",
] as const;

/** Sous-vues (onglets, scénarios) accessibles par une ancre `#<vue>-<id>`. */
export const SIMULATION_SUBVIEWS: Record<SimulationView, readonly string[]> = {
  home: [],
  "math-tools": MATH_TOOLS_TAB_IDS,
  kinematics: [],
  coordinates: COORDINATE_SYSTEM_IDS,
  "relative-motion": RELATIVE_MOTION_SCENARIO_IDS,
  oscillators: [...OSCILLATOR_TAB_IDS, ...OSCILLATOR_EXAMPLE_IDS],
};

export interface SimulationRoute {
  view: SimulationView;
  /** Onglet ou scénario désigné par l’ancre, `null` pour l’ancre de la vue seule. */
  subview: string | null;
}

/** Renvoie la vue (et la sous-vue) désignée par l’ancre, ou `null` si elle n’en désigne aucune. */
export function routeFromHash(hash: string): SimulationRoute | null {
  let name = hash.startsWith("#") ? hash.slice(1) : hash;
  try {
    name = decodeURIComponent(name);
  } catch {
    return null;
  }
  name = name.trim().toLowerCase();
  for (const view of SIMULATION_VIEWS) {
    if (name === view) return { view, subview: null };
    const prefix = `${view}-`;
    if (name.startsWith(prefix) && SIMULATION_SUBVIEWS[view].includes(name.slice(prefix.length))) {
      return { view, subview: name.slice(prefix.length) };
    }
  }
  return null;
}

/** Renvoie la vue désignée par l’ancre (`#coordinates`, `#coordinates-polar`…) ou `null`. */
export function viewFromHash(hash: string): SimulationView | null {
  return routeFromHash(hash)?.view ?? null;
}

export function hashForView(view: SimulationView, subview?: string | null): string {
  return subview ? `#${view}-${subview}` : `#${view}`;
}
