import { describe, expect, it } from "vitest";
import {
  cartesianBasis,
  cross,
  cylindricalBasis,
  cylindricalToCartesian,
  dot,
  exactCellMeasure,
  frenetFrame,
  magnitude,
  polarToCartesian,
  polarBasis,
  sphericalBasis,
  sphericalToCartesian,
  volumeElement,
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

// Polycopié, chap. 1 « Cinématique du point matériel », paragraphes « Élément de volume » / « Élément de surface »
// des sections Coordonnées cartésiennes, polaires, cylindriques et sphériques.
describe("éléments de volume", () => {
  it("donne dV = dx dy dz en cartésiennes, quel que soit le point", () => {
    // Section « Coordonnées cartésiennes » : dV = dx dy dz.
    const element = volumeElement("cartesian", { x: -3, y: 1, z: 2 }, { x: 0.1, y: 0.2, z: 0.5 });
    expect(element.measure).toBeCloseTo(0.01, 12);
  });

  it("calcule à la main dV = ρ dρ dφ dz et dV = r² sin θ dr dθ dφ", () => {
    // Sections « Coordonnées cylindriques » et « Coordonnées sphériques » (formules encadrées).
    // ρ = 2 m, dρ = dz = 0,1 m, dφ = 90° : dV = 2 × 0,1 × (π/2) × 0,1 = 0,01π m³.
    const cylinder = volumeElement("cylindrical", { rho: 2, phi: 30, z: 1 }, { rho: 0.1, phi: 90, z: 0.1 });
    expect(cylinder.measure).toBeCloseTo(0.01 * Math.PI, 12);
    // r = 2 m, θ = 30°, dr = 0,1 m, dθ = dφ = 90° : dV = 4 × 0,5 × 0,1 × (π/2)² = 0,05π² m³.
    const sphere = volumeElement("spherical", { r: 2, theta: 30, phi: 10 }, { r: 0.1, theta: 90, phi: 90 });
    expect(sphere.measure).toBeCloseTo(0.05 * Math.PI ** 2, 12);
    // Section « Coordonnées polaires » : dS = ρ dρ dφ.
    const polar = volumeElement("polar", { rho: 3, phi: 0 }, { rho: 0.2, phi: 60 });
    expect(polar.measure).toBeCloseTo(3 * 0.2 * Math.PI / 3, 12);
  });

  it("s’annule sur l’axe (ρ = 0) et aux pôles (θ = 0)", () => {
    // Polycopié : l’élément « s’écrase près de l’axe z (θ → 0 ou π) ».
    expect(volumeElement("cylindrical", { rho: 0, phi: 40, z: 1 }, { rho: 0.1, phi: 10, z: 0.1 }).measure).toBe(0);
    expect(volumeElement("spherical", { r: 3, theta: 0, phi: 40 }, { r: 0.1, theta: 10, phi: 10 }).measure).toBe(0);
  });

  it("coïncide avec le produit mixte des arêtes (volume du parallélépipède, chap. 0)", () => {
    const values = { r: 2.5, theta: 121, phi: 37 };
    const element = volumeElement("spherical", values, { r: 0.1, theta: 2, phi: 3 });
    const basis = sphericalBasis(values.theta, values.phi);
    const [a, b, c] = element.edges as [number, number, number];
    const scaled = (u: { x: number; y: number; z: number }, k: number) => ({ x: u.x * k, y: u.y * k, z: u.z * k });
    const mixed = dot(scaled(basis.first, a), cross(scaled(basis.second, b), scaled(basis.third, c)));
    expect(mixed).toBeCloseTo(element.measure, 12);
  });

  it("tend vers le volume exact de la cellule quand les accroissements diminuent", () => {
    for (const step of [1, 0.1, 0.01]) {
      const values = { r: 2, theta: 50, phi: 20 };
      const increments = { r: 0.1 * step, theta: 5 * step, phi: 5 * step };
      const ratio = volumeElement("spherical", values, increments).measure / exactCellMeasure("spherical", values, increments);
      expect(Math.abs(ratio - 1)).toBeLessThan(0.1 * step);
    }
  });

  it("retrouve le volume de la boule 4πR³/3 en sommant les cellules", () => {
    // Section « Coordonnées sphériques » : ∫∫∫ r² sin θ dr dθ dφ = 4πR³/3.
    const radius = 1.5;
    const n = 60;
    let total = 0;
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        const values = { r: radius * (i + 0.5) / n, theta: 180 * (j + 0.5) / n, phi: 0 };
        total += volumeElement("spherical", values, { r: radius / n, theta: 180 / n, phi: 360 }).measure;
      }
    }
    expect(total).toBeCloseTo(4 / 3 * Math.PI * radius ** 3, 2);
  });
});
