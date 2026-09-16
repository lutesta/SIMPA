import { describe, expect, it } from "vitest";
import { integerAxisBounds } from "./line-chart";

describe("bornes verticales des graphes", () => {
  it("arrondit les extrêmes vers des entiers extérieurs", () => {
    expect(integerAxisBounds([-2.2, 3.1])).toEqual({ min: -3, max: 4 });
  });

  it("conserve zéro comme origine pour une série positive", () => {
    expect(integerAxisBounds([0.2, 0.8])).toEqual({ min: 0, max: 1 });
  });

  it("donne une échelle utile à une série nulle", () => {
    expect(integerAxisBounds([0, 0])).toEqual({ min: -1, max: 1 });
  });
});
