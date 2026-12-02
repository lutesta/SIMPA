import { describe, expect, it } from "vitest";
import { parseExpression } from "../../core/expression";
import { taylorCoefficients } from "./series";
import { polynomialText } from "./taylor";

const text = (source: string, x0: number, order: number) =>
  polynomialText(taylorCoefficients(parseExpression(source, { variable: "x", emptyMessage: "vide" }), x0, order), x0);

describe("écriture du polynôme de Taylor dans la légende", () => {
  // Polycopié, « Développements usuels autour de zéro ».
  it("écrit les développements usuels avec des fractions", () => {
    expect(text("sin(x)", 0, 4)).toBe("x − x³/6");
    expect(text("cos(x)", 0, 2)).toBe("1 − x²/2");
    expect(text("tan(x)", 0, 5)).toBe("x + x³/3 + 2x⁵/15");
  });

  it("écrit h = x − x₀ autour d’un point non nul", () => {
    expect(text("ln(x)", 1, 2)).toBe("(x − 1) − (x − 1)²/2");
  });

  it("écrit 0 pour un développement nul et le signe moins typographique", () => {
    expect(text("sin(x)", 0, 0)).toBe("0");
    expect(text("-exp(x)", 0, 1)).toBe("−1 − x");
  });
});
