import { describe, expect, it } from "vitest";
import { routeFromHash, SIMULATION_SUBVIEWS, SIMULATION_VIEWS } from "../core/simulation-route";
import { HOME_CARDS, homeMarkup } from "./home";

describe("page d’accueil", () => {
  it("présente une carte par simulation, dans l’ordre du menu", () => {
    expect(HOME_CARDS.map((card) => card.view)).toEqual(SIMULATION_VIEWS.filter((view) => view !== "home"));
    expect(HOME_CARDS.map((card) => card.number)).toEqual(["00", "01", "02", "03", "04"]);
  });

  it("propose un raccourci vers chaque onglet et chaque scénario", () => {
    for (const card of HOME_CARDS) {
      expect(card.shortcuts.map((shortcut) => shortcut.subview)).toEqual([...SIMULATION_SUBVIEWS[card.view]]);
    }
  });

  it("ne contient que des liens vers des ancres valides", () => {
    const hrefs = [...homeMarkup().matchAll(/href="([^"]*)"/g)].map((match) => match[1]);
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) expect(routeFromHash(href), href).not.toBeNull();
  });
});
