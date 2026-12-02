import { describe, expect, it } from "vitest";
import { parseExpression } from "../../core/expression";
import { evaluatePolynomial, exactDerivative, taylorCoefficients } from "./series";

const parse = (source: string) => parseExpression(source, { variable: "x", emptyMessage: "vide" });
const coefficients = (source: string, x0: number, order: number) => taylorCoefficients(parse(source), x0, order);

function expectCoefficients(actual: number[], expected: number[]): void {
  expect(actual).toHaveLength(expected.length);
  expected.forEach((value, index) => expect(actual[index], `c${index}`).toBeCloseTo(value, 12));
}

describe("développements limités exacts", () => {
  // Polycopié, « Développements usuels autour de zéro ».
  it("retrouve sin x = x − x³/6 + O(x⁵)", () => {
    expectCoefficients(coefficients("sin(x)", 0, 5), [0, 1, 0, -1 / 6, 0, 1 / 120]);
  });

  it("retrouve cos x = 1 − x²/2 + O(x⁴)", () => {
    expectCoefficients(coefficients("cos(x)", 0, 4), [1, 0, -1 / 2, 0, 1 / 24]);
  });

  it("retrouve eˣ = 1 + x + x²/2 + O(x³)", () => {
    expectCoefficients(coefficients("exp(x)", 0, 3), [1, 1, 1 / 2, 1 / 6]);
  });

  it("retrouve ln(1 + x) = x − x²/2 + O(x³)", () => {
    expectCoefficients(coefficients("ln(1+x)", 0, 3), [0, 1, -1 / 2, 1 / 3]);
  });

  it("retrouve (1 + x)^α = 1 + αx + α(α − 1)x²/2 + O(x³)", () => {
    const alpha = 0.5;
    expectCoefficients(coefficients("(1+x)^0.5", 0, 2), [1, alpha, (alpha * (alpha - 1)) / 2]);
    expectCoefficients(coefficients("sqrt(1+x)", 0, 2), [1, alpha, (alpha * (alpha - 1)) / 2]);
    // 1/(1 + x) ≃ 1 − x.
    expectCoefficients(coefficients("1/(1+x)", 0, 3), [1, -1, 1, -1]);
  });

  // Polycopié, f(x₀ + h) = Σ f⁽ⁿ⁾(x₀) hⁿ/n! : autour d’un point x₀ ≠ 0.
  it("calcule les dérivées successives en un point quelconque", () => {
    const x0 = 0.7;
    expectCoefficients(coefficients("sin(x)", x0, 3), [Math.sin(x0), Math.cos(x0), -Math.sin(x0) / 2, -Math.cos(x0) / 6]);
    expectCoefficients(coefficients("x^3", 2, 4), [8, 12, 6, 1, 0]);
    expectCoefficients(coefficients("ln(x)", 2, 2), [Math.log(2), 1 / 2, -1 / 8]);
  });

  it("traite les compositions, quotients et fonctions réciproques", () => {
    // tan x = x + x³/3 + 2x⁵/15.
    expectCoefficients(coefficients("tan(x)", 0, 5), [0, 1, 0, 1 / 3, 0, 2 / 15]);
    // atan x = x − x³/3 ; asin x = x + x³/6.
    expectCoefficients(coefficients("atan(x)", 0, 3), [0, 1, 0, -1 / 3]);
    expectCoefficients(coefficients("asin(x)", 0, 3), [0, 1, 0, 1 / 6]);
    // Exemple du polycopié : x cos(x²) = x − x⁵/2 + …
    expectCoefficients(coefficients("x*cos(x^2)", 0, 5), [0, 1, 0, 0, 0, -1 / 2]);
    // x^x = exp(x ln x) en x₀ = 1 : 1 + h + h² + h³/2.
    expectCoefficients(coefficients("x^x", 1, 3), [1, 1, 1, 1 / 2]);
  });

  it("refuse un point où la fonction n’est pas dérivable", () => {
    expect(() => coefficients("ln(x)", 0, 2)).toThrow(/pas dérivable/);
    expect(() => coefficients("sqrt(x)", 0, 1)).toThrow(/pas dérivable/);
    expect(() => coefficients("1/x", 0, 0)).toThrow(/pas dérivable/);
  });

  // Cas limite : un polynôme est égal à son développement dès que N ≥ degré.
  it("reproduit exactement un polynôme", () => {
    const series = coefficients("2 - 3*x + x^2", 1.5, 4);
    for (const h of [-2, -0.3, 0, 1, 4]) expect(evaluatePolynomial(series, h)).toBeCloseTo(2 - 3 * (1.5 + h) + (1.5 + h) ** 2, 12);
  });

  it("donne une erreur en O(h^{N+1})", () => {
    const series = coefficients("exp(x)", 0, 2);
    const error = (h: number) => Math.abs(Math.exp(h) - evaluatePolynomial(series, h));
    // Diviser h par 10 divise l’erreur par environ 10³.
    expect(error(0.01) / error(0.001)).toBeCloseTo(1000, -1);
  });

  // Polycopié, f′(x) = lim Δf/Δx : la dérivée automatique donne la pente de la tangente.
  it("calcule la dérivée exacte f′(x)", () => {
    expect(exactDerivative(parse("x^2"), 3)).toBeCloseTo(6, 12);
    expect(exactDerivative(parse("tan(x)"), 0.4)).toBeCloseTo(1 / Math.cos(0.4) ** 2, 12);
    expect(exactDerivative(parse("ln(x)"), 4)).toBeCloseTo(1 / 4, 12);
  });
});
