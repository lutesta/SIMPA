import { describe, expect, it } from "vitest";
import { compileAccelerationExpression, deriveKinematicsEquations } from "./expression";

describe("expressions d’accélération", () => {
  it("évalue une fonction usuelle du temps", () => {
    const acceleration = compileAccelerationExpression("1 - 0.5*t + 2*sin(pi*t)");
    expect(acceleration(0)).toBeCloseTo(1, 12);
    expect(acceleration(1)).toBeCloseTo(0.5, 12);
  });

  it("respecte les priorités et les puissances", () => {
    expect(compileAccelerationExpression("-t^2 + 3")(2)).toBe(-1);
    expect(compileAccelerationExpression("2^3^2")(0)).toBe(512);
  });

  it("refuse les noms et caractères non autorisés", () => {
    expect(() => compileAccelerationExpression("window.alert(1)")).toThrow(/Caractère|inattendu/);
    expect(() => compileAccelerationExpression("fonction(t)")).toThrow(/Nom inconnu/);
  });

  it("signale une valeur non définie", () => {
    const acceleration = compileAccelerationExpression("1/(t-1)");
    expect(() => acceleration(1)).toThrow(/pas définie/);
  });

  it("déduit les équations explicites pour une accélération sinusoïdale", () => {
    expect(deriveKinematicsEquations("2*sin(t)", -4, 3)).toEqual({
      acceleration: "a(t) = 2 sin(t)",
      velocity: "v(t) = 5 − 2 cos(t)",
      position: "x(t) = −4 + 5t − 2 sin(t)",
    });
  });

  it("déduit les équations explicites pour une accélération polynomiale", () => {
    const equations = deriveKinematicsEquations("1 - 0.3*t", 2, -1);
    expect(equations?.acceleration).toBe("a(t) = 1 − 0.3t");
    expect(equations?.velocity).toBe("v(t) = −1 + t − 0.15t²");
    expect(equations?.position).toBe("x(t) = 2 − t + 0.5t² − 0.05t³");
  });

  it("écrit les puissances en exposant et limite les décimales", () => {
    expect(deriveKinematicsEquations("0.15*t^2", -4, 3)?.position).toBe("x(t) = −4 + 3t + 0.0125t⁴");
    expect(deriveKinematicsEquations("sqrt(t)", -4, 3)?.position).toBe("x(t) = −4 + 3t + 0.2667t<sup>5/2</sup>");
  });
});
