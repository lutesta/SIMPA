import { describe, expect, it } from "vitest";
import { hashForView, SIMULATION_VIEWS, viewFromHash } from "./simulation-route";

describe("ancres d’URL des simulations", () => {
  it("reconnaît les trois ancres utilisées par les QR codes du polycopié", () => {
    expect(viewFromHash("#kinematics")).toBe("kinematics");
    expect(viewFromHash("#coordinates")).toBe("coordinates");
    expect(viewFromHash("#relative-motion")).toBe("relative-motion");
  });

  it("tolère l’absence de # et les majuscules", () => {
    expect(viewFromHash("coordinates")).toBe("coordinates");
    expect(viewFromHash("#Relative-Motion")).toBe("relative-motion");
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
