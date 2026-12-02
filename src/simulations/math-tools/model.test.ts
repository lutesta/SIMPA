import { describe, expect, it } from "vitest";
import {
  REMARKABLE_ANGLES,
  addVectors,
  angleBetween,
  compileFunction,
  cross,
  cumulativeIntegral,
  dot,
  formatValue,
  mixedProduct,
  norm,
  normalizeAngle,
  projection,
  remarkableAngle,
  riemannRectangles,
  riemannSum,
  secantSlope,
  simpleFraction,
  simpsonIntegral,
  subtractVectors,
  vector,
} from "./model";

const expectVector = (actual: { x: number; y: number; z: number }, x: number, y: number, z: number) => {
  expect(actual.x).toBeCloseTo(x, 12);
  expect(actual.y).toBeCloseTo(y, 12);
  expect(actual.z).toBeCloseTo(z, 12);
};

describe("calcul vectoriel", () => {
  const u = vector(1, 2, 3);
  const v = vector(4, -5, 6);

  // Polycopié, « Somme, différence et combinaison linéaire » : composante par composante.
  it("additionne et soustrait composante par composante", () => {
    expectVector(addVectors(u, v), 5, -3, 9);
    expectVector(subtractVectors(v, u), 3, -7, 3);
  });

  // Polycopié, u⃗ · v⃗ = u_x v_x + u_y v_y + u_z v_z = ‖u⃗‖ ‖v⃗‖ cos θ.
  it("calcule le produit scalaire des deux façons", () => {
    expect(dot(u, v)).toBe(12);
    expect(norm(u) * norm(v) * Math.cos(angleBetween(u, v))).toBeCloseTo(12, 12);
    expect(norm(vector(3, 4))).toBe(5);
  });

  it("annule le produit scalaire de deux vecteurs perpendiculaires", () => {
    expect(dot(vector(2, 1), vector(-1, 2))).toBe(0);
    expect(angleBetween(vector(2, 1), vector(-1, 2))).toBeCloseTo(Math.PI / 2, 12);
    // Cas limite (quiz) : avec un vecteur nul, l’angle n’est pas défini.
    expect(angleBetween(vector(0, 0), vector(1, 0))).toBeNaN();
  });

  // Polycopié, proj_v⃗(u⃗) = (u⃗ · v⃗ / ‖v⃗‖²) v⃗.
  it("projette u⃗ sur la direction de v⃗", () => {
    expectVector(projection(vector(3, 4), vector(2, 0)), 3, 0, 0);
    const p = projection(u, v);
    // Le reste u⃗ − proj est perpendiculaire à v⃗.
    expect(dot(subtractVectors(u, p), v)).toBeCloseTo(0, 12);
  });

  // Polycopié, composantes de u⃗ × v⃗ et règle de la main droite : ê_x × ê_y = ê_z.
  it("calcule le produit vectoriel dans une base directe", () => {
    expectVector(cross(vector(1, 0, 0), vector(0, 1, 0)), 0, 0, 1);
    expectVector(cross(u, v), 27, 6, -13);
    // Antisymétrie et u⃗ × u⃗ = 0⃗.
    expectVector(cross(v, u), -27, -6, 13);
    expectVector(cross(u, u), 0, 0, 0);
    // ‖u⃗ × v⃗‖ = ‖u⃗‖ ‖v⃗‖ |sin θ|, et u⃗ × v⃗ ⟂ u⃗, v⃗.
    expect(norm(cross(u, v))).toBeCloseTo(norm(u) * norm(v) * Math.sin(angleBetween(u, v)), 12);
    expect(dot(cross(u, v), u)).toBeCloseTo(0, 12);
  });

  // Polycopié, double produit vectoriel et invariance cyclique du produit mixte.
  it("vérifie les identités du produit mixte et du double produit", () => {
    const w = vector(-2, 1, 0.5);
    expect(mixedProduct(u, v, w)).toBeCloseTo(mixedProduct(v, w, u), 12);
    expect(mixedProduct(u, v, w)).toBeCloseTo(mixedProduct(w, u, v), 12);
    const left = cross(u, cross(v, w));
    const right = subtractVectors(vector(v.x * dot(u, w), v.y * dot(u, w), v.z * dot(u, w)), vector(w.x * dot(u, v), w.y * dot(u, v), w.z * dot(u, v)));
    expectVector(left, right.x, right.y, right.z);
  });
});

describe("trigonométrie", () => {
  it("ramène les angles dans [0, 2π[", () => {
    expect(normalizeAngle(-Math.PI / 2)).toBeCloseTo((3 * Math.PI) / 2, 12);
    expect(normalizeAngle(2 * Math.PI)).toBe(0);
    expect(normalizeAngle(7)).toBeCloseTo(7 - 2 * Math.PI, 12);
  });

  // Polycopié, « valeurs de sin et cos pour θ = 0, π/4, π/3, π/2… ».
  it("donne les valeurs exactes des angles remarquables", () => {
    expect(REMARKABLE_ANGLES.map((angle) => angle.degrees)).toEqual([0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330]);
    expect(remarkableAngle(Math.PI / 3)).toMatchObject({ label: "π/3", cos: "1/2", sin: "√3/2", tan: "√3" });
    expect(remarkableAngle((3 * Math.PI) / 4)).toMatchObject({ label: "3π/4", cos: "−√2/2", sin: "√2/2", tan: "−1" });
    expect(remarkableAngle(Math.PI)).toMatchObject({ label: "π", cos: "−1", sin: "0", tan: "0" });
    expect(remarkableAngle((3 * Math.PI) / 2)).toMatchObject({ label: "3π/2", cos: "0", sin: "−1", tan: "non défini" });
    expect(remarkableAngle((11 * Math.PI) / 6)).toMatchObject({ label: "11π/6", cos: "√3/2", sin: "−1/2", tan: "−√3/3" });
    expect(remarkableAngle(1)).toBeNull();
  });

  it("donne des valeurs exactes cohérentes avec cos et sin", () => {
    const read = (text: string) => Number(text.replace("−", "-").replace("√2", String(Math.SQRT2)).replace("√3", String(Math.sqrt(3))).replace(/^(-?[\d.]+)\/(\d+)$/, (_, a, b) => String(Number(a) / Number(b))));
    for (const angle of REMARKABLE_ANGLES) {
      expect(read(angle.cos), angle.label).toBeCloseTo(Math.cos(angle.value), 12);
      expect(read(angle.sin), angle.label).toBeCloseTo(Math.sin(angle.value), 12);
      // sin²θ + cos²θ = 1.
      expect(read(angle.cos) ** 2 + read(angle.sin) ** 2).toBeCloseTo(1, 12);
    }
  });
});

describe("fonctions saisies", () => {
  it("évalue f(x) et sa dérivée exacte", () => {
    const f = compileFunction("x*cos(x^2)");
    expect(f.evaluate(1)).toBeCloseTo(Math.cos(1), 12);
    expect(f.derivative(1)).toBeCloseTo(Math.cos(1) - 2 * Math.sin(1), 12);
  });

  it("renvoie NaN hors du domaine de définition", () => {
    expect(compileFunction("ln(x)").evaluate(-1)).toBeNaN();
    expect(compileFunction("1/x").evaluate(0)).toBeNaN();
  });

  it("signale les erreurs de saisie", () => {
    expect(() => compileFunction("")).toThrow(/f\(x\)/);
    expect(() => compileFunction("sin(t)")).toThrow(/Nom inconnu/);
  });
});

describe("dérivées et intégrales", () => {
  // Polycopié, f′(x) = lim_{Δx→0} [f(x + Δx) − f(x)]/Δx.
  it("fait tendre la pente de la sécante vers f′(x)", () => {
    const f = (x: number) => Math.exp(0.65 * x);
    const exact = 0.65 * Math.exp(0.65 * 1.65);
    const errors = [1, 0.1, 0.01].map((deltaX) => Math.abs(secantSlope(f, 1.65, deltaX) - exact));
    expect(errors[1]).toBeLessThan(errors[0] ?? 0);
    expect(errors[2]).toBeLessThan(errors[1] ?? 0);
    // Pour une droite, la sécante est la tangente.
    expect(secantSlope((x) => 3 * x - 1, 2, 0.7)).toBeCloseTo(3, 12);
  });

  // Polycopié, ∫_a^b f(x) dx = F(b) − F(a).
  it("calcule une intégrale définie à partir d’une primitive", () => {
    expect(simpsonIntegral(Math.cos, 0, Math.PI / 2)).toBeCloseTo(1, 10);
    expect(simpsonIntegral((x) => x ** 2, 0, 3)).toBeCloseTo(9, 10);
    // Exemple du polycopié : ∫ x cos(x²) dx = ½ sin(x²).
    expect(simpsonIntegral((x) => x * Math.cos(x * x), 0, 1.5)).toBeCloseTo(0.5 * Math.sin(2.25), 8);
  });

  it("fait converger les sommes de rectangles vers l’intégrale", () => {
    const f = (x: number) => x ** 2;
    const sums = [4, 40, 400].map((n) => riemannSum(riemannRectangles(f, 0, 3, n, "left")));
    expect(Math.abs((sums[2] ?? 0) - 9)).toBeLessThan(Math.abs((sums[1] ?? 0) - 9));
    expect(Math.abs((sums[1] ?? 0) - 9)).toBeLessThan(Math.abs((sums[0] ?? 0) - 9));
    // Cas limite : f constante, la somme est exacte avec un seul rectangle.
    expect(riemannSum(riemannRectangles(() => 2, -1, 4, 1, "right"))).toBe(10);
    // Rectangles à gauche et à droite encadrent l’intégrale d’une fonction croissante.
    expect(riemannSum(riemannRectangles(f, 0, 3, 10, "left"))).toBeLessThan(9);
    expect(riemannSum(riemannRectangles(f, 0, 3, 10, "right"))).toBeGreaterThan(9);
  });

  it("construit la primitive nulle en a", () => {
    const xs = [-1, 0, 0.5, 1, 2];
    const F = cumulativeIntegral(Math.cos, 0.5, xs);
    xs.forEach((x, index) => expect(F[index]).toBeCloseTo(Math.sin(x) - Math.sin(0.5), 8));
  });
});

describe("affichage des nombres", () => {
  it("n’écrit jamais « −0 » et utilise le signe moins typographique", () => {
    expect(formatValue(-0.0004)).toBe("0");
    expect(formatValue(-1.23456)).toBe("−1.235");
    expect(formatValue(Number.NaN)).toBe("non défini");
  });

  it("reconnaît les fractions simples des coefficients de Taylor", () => {
    expect(simpleFraction(-1 / 6)).toEqual({ numerator: -1, denominator: 6 });
    expect(simpleFraction(1 / 120)).toEqual({ numerator: 1, denominator: 120 });
    expect(simpleFraction(Math.SQRT2)).toBeNull();
  });
});
