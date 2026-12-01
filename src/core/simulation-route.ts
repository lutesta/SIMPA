// Ancres d’URL qui sélectionnent une simulation (https://…/SIMPA/#coordinates).
// Ces noms sont imprimés dans les QR codes du polycopié : ne pas les modifier.
export const SIMULATION_VIEWS = ["kinematics", "coordinates", "relative-motion"] as const;

export type SimulationView = (typeof SIMULATION_VIEWS)[number];

export const DEFAULT_SIMULATION_VIEW: SimulationView = "kinematics";

/** Renvoie la vue désignée par l’ancre (`#coordinates`, `coordinates`…) ou `null` si elle n’en désigne aucune. */
export function viewFromHash(hash: string): SimulationView | null {
  let name = hash.startsWith("#") ? hash.slice(1) : hash;
  try {
    name = decodeURIComponent(name);
  } catch {
    return null;
  }
  name = name.trim().toLowerCase();
  return (SIMULATION_VIEWS as readonly string[]).includes(name) ? (name as SimulationView) : null;
}

export function hashForView(view: SimulationView): string {
  return `#${view}`;
}
