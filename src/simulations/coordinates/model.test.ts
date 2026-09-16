import { describe, expect, it } from "vitest";
import {
  cartesianBasis,
  cross,
  cylindricalBasis,
  cylindricalToCartesian,
  dot,
  frenetFrame,
  magnitude,
  polarToCartesian,
  polarBasis,
  sphericalBasis,
  sphericalToCartesian,
} from "./model";

function expectVectorClose(actual: { x: number; y: number; z: number }, expected: { x: number; y: number; z: number }): void {
  expect(actual.x).toBeCloseTo(expected.x, 12);
  expect(actual.y).toBeCloseTo(expected.y, 12);
  expect(actual.z).toBeCloseTo(expected.z, 12);
}

describe("systèmes de coordonnées", () => {
  it("convertit les coordonnées polaires", () => {
    const point = polarToCartesian(2, 90);
    expect(point.x).toBeCloseTo(0, 12);
    expect(point.y).toBeCloseTo(2, 12);
    expect(point.z).toBe(0);
  });

  it("convertit les coordonnées cylindriques", () => {
    const point = cylindricalToCartesian(3, 180, -2);
    expect(point.x).toBeCloseTo(-3, 12);
    expect(point.y).toBeCloseTo(0, 12);
    expect(point.z).toBe(-2);
  });

  it("convertit les coordonnées sphériques avec θ mesuré depuis z", () => {
    const point = sphericalToCartesian(4, 90, 0);
    expect(point).toEqual({ x: 4, y: 0, z: expect.closeTo(0, 12) });
  });

  it("construit les vecteurs tangent et normal de Frenet", () => {
    const frame = frenetFrame(4.2);
    expect(magnitude(frame.tangent)).toBeCloseTo(1, 12);
    expect(magnitude(frame.normal)).toBeCloseTo(1, 12);
    expect(dot(frame.tangent, frame.normal)).toBeCloseTo(0, 12);
  });

  it("conserve une orientation directe pour toutes les bases", () => {
    const bases = [
      cartesianBasis(),
      polarBasis(137),
      cylindricalBasis(-64),
      sphericalBasis(121, 37),
    ];
    for (const basis of bases) {
      expectVectorClose(cross(basis.first, basis.second), basis.third);
      expect(magnitude(basis.first)).toBeCloseTo(1, 12);
      expect(magnitude(basis.second)).toBeCloseTo(1, 12);
      expect(magnitude(basis.third)).toBeCloseTo(1, 12);
    }
  });

});
