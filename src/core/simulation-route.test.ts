import { describe, expect, it } from "vitest";
import { RELATIVE_MOTION_SCENARIOS } from "../simulations/relative-motion/model";
import { OSCILLATOR_PRESETS } from "../simulations/oscillators/model";
import { OSCILLATOR_TABS } from "../simulations/oscillators/explorer";
import {
  COORDINATE_SYSTEM_IDS,
  DEFAULT_SIMULATION_VIEW,
  MATH_TOOLS_TAB_IDS,
  OSCILLATOR_EXAMPLE_IDS,
  OSCILLATOR_TAB_IDS,
  RELATIVE_MOTION_SCENARIO_IDS,
  hashForView,
  routeFromHash,
  SIMULATION_SUBVIEWS,
  SIMULATION_VIEWS,
  viewFromHash,
} from "./simulation-route";

describe("ancres d’URL des simulations", () => {
  it("reconnaît les ancres utilisées par les QR codes du polycopié", () => {
    expect(viewFromHash("#kinematics")).toBe("kinematics");
    expect(viewFromHash("#coordinates")).toBe("coordinates");
    expect(viewFromHash("#relative-motion")).toBe("relative-motion");
    expect(routeFromHash("#relative-motion")).toEqual({ view: "relative-motion", subview: null });
    expect(routeFromHash("#oscillators")).toEqual({ view: "oscillators", subview: null });
  });

  it("ouvre la page d’accueil par défaut ou avec #home", () => {
    expect(DEFAULT_SIMULATION_VIEW).toBe("home");
    expect(routeFromHash("#home")).toEqual({ view: "home", subview: null });
  });

  it("tolère l’absence de # et les majuscules", () => {
    expect(viewFromHash("coordinates")).toBe("coordinates");
    expect(viewFromHash("#Relative-Motion")).toBe("relative-motion");
    expect(routeFromHash("#Coordinates-Polar")).toEqual({ view: "coordinates", subview: "polar" });
  });

  it("renvoie null pour une ancre vide ou inconnue", () => {
    expect(viewFromHash("")).toBeNull();
    expect(viewFromHash("#")).toBeNull();
    expect(viewFromHash("#oscillateur")).toBeNull();
    expect(viewFromHash("#%E0%A4%A")).toBeNull();
  });

  it("produit une ancre relue à l’identique", () => {
    for (const view of SIMULATION_VIEWS) expect(viewFromHash(hashForView(view))).toBe(view);
  });
});

describe("sous-ancres des onglets et des scénarios", () => {
  it("ouvre un onglet de la vue coordonnées", () => {
    expect(routeFromHash("#coordinates-cartesian")).toEqual({ view: "coordinates", subview: "cartesian" });
    expect(routeFromHash("#coordinates-frenet")).toEqual({ view: "coordinates", subview: "frenet" });
  });

  it("ouvre un scénario du mouvement relatif, y compris les ids contenant des tirets", () => {
    expect(routeFromHash("#relative-motion-radial-coriolis")).toEqual({ view: "relative-motion", subview: "radial-coriolis" });
    expect(routeFromHash("#relative-motion-fixed-on-disk")).toEqual({ view: "relative-motion", subview: "fixed-on-disk" });
  });

  it("refuse une sous-ancre inconnue ou rattachée à la mauvaise vue", () => {
    expect(routeFromHash("#coordinates-toroidal")).toBeNull();
    expect(routeFromHash("#coordinates-")).toBeNull();
    expect(routeFromHash("#kinematics-polar")).toBeNull();
    expect(routeFromHash("#relative-motion-polar")).toBeNull();
    expect(routeFromHash("#coordinates-radial-coriolis")).toBeNull();
  });

  it("produit des sous-ancres relues à l’identique", () => {
    for (const view of SIMULATION_VIEWS) {
      for (const subview of SIMULATION_SUBVIEWS[view]) {
        expect(routeFromHash(hashForView(view, subview))).toEqual({ view, subview });
      }
    }
  });

  it("couvre exactement les scénarios du modèle de mouvement relatif", () => {
    expect([...RELATIVE_MOTION_SCENARIO_IDS].sort()).toEqual(RELATIVE_MOTION_SCENARIOS.map((scenario) => scenario.id).sort());
  });

  it("ouvre un onglet ou un exemple de l’oscillateur", () => {
    expect(routeFromHash("#oscillators-damped")).toEqual({ view: "oscillators", subview: "damped" });
    expect(routeFromHash("#oscillators-swing")).toEqual({ view: "oscillators", subview: "swing" });
    expect(routeFromHash("#oscillators-undamped-resonance")).toEqual({ view: "oscillators", subview: "undamped-resonance" });
    expect(routeFromHash("#oscillators-polar")).toBeNull();
  });

  it("couvre exactement les onglets et les exemples de l’oscillateur", () => {
    expect([...OSCILLATOR_TAB_IDS]).toEqual([...OSCILLATOR_TABS]);
    expect([...OSCILLATOR_EXAMPLE_IDS].sort()).toEqual(OSCILLATOR_PRESETS.map((preset) => preset.id).sort());
  });

  it("ouvre un onglet des outils mathématiques", () => {
    expect(routeFromHash("#math-tools")).toEqual({ view: "math-tools", subview: null });
    expect(routeFromHash("#math-tools-trigonometry")).toEqual({ view: "math-tools", subview: "trigonometry" });
    expect(routeFromHash("#math-tools-taylor")).toEqual({ view: "math-tools", subview: "taylor" });
    expect(routeFromHash("#math-tools-polar")).toBeNull();
    expect([...MATH_TOOLS_TAB_IDS]).toEqual(["trigonometry", "vectors", "calculus", "taylor"]);
  });

  it("conserve la liste des onglets de coordonnées imprimée dans le polycopié", () => {
    expect(COORDINATE_SYSTEM_IDS).toEqual(["cartesian", "polar", "cylindrical", "spherical", "frenet"]);
  });
});
