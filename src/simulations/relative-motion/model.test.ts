import { describe, expect, it } from "vitest";
import { computeRelativeMotion, rotate, type MotionState } from "./model";

const state = (overrides: Partial<MotionState> = {}): MotionState => ({
  frame: {
    origin: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
    acceleration: { x: 0, y: 0 },
    theta: 0,
    omega: 0,
    alpha: 0,
    ...overrides.frame,
  },
  particle: {
    position: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
    acceleration: { x: 0, y: 0 },
    ...overrides.particle,
  },
});

describe("moteur du mouvement relatif", () => {
  it("effectue une rotation directe dans le plan", () => {
    const result = rotate({ x: 2, y: 0 }, Math.PI / 2);
    expect(result.x).toBeCloseTo(0);
    expect(result.y).toBeCloseTo(2);
  });

  it("calcule le terme de Coriolis avec le bon sens", () => {
    const result = computeRelativeMotion(state({
      frame: { omega: 2 } as MotionState["frame"],
      particle: { velocity: { x: 3, y: 0 } } as MotionState["particle"],
    }));
    expect(result.termsInMobileFrame.coriolis).toEqual({ x: -0, y: 12 });
  });

  it("calcule le terme d’entraînement centripète", () => {
    const result = computeRelativeMotion(state({
      frame: { omega: 2 } as MotionState["frame"],
      particle: { position: { x: 3, y: -1 } } as MotionState["particle"],
    }));
    expect(result.termsInMobileFrame.rotational.x).toBeCloseTo(-12);
    expect(result.termsInMobileFrame.rotational.y).toBeCloseTo(4);
  });

  it("calcule le terme de rotation non uniforme perpendiculairement à la position", () => {
    const result = computeRelativeMotion(state({
      frame: { alpha: 0.5 } as MotionState["frame"],
      particle: { position: { x: 4, y: 0 } } as MotionState["particle"],
    }));
    expect(result.termsInMobileFrame.euler).toEqual({ x: -0, y: 2 });
  });

  it("additionne les cinq contributions dans l'accélération absolue", () => {
    const result = computeRelativeMotion(state({
      frame: {
        acceleration: { x: 1, y: 0 }, theta: 0, omega: 1, alpha: 0.5,
      } as MotionState["frame"],
      particle: {
        position: { x: 2, y: 0 }, velocity: { x: 1, y: 0 }, acceleration: { x: 0, y: 3 },
      } as MotionState["particle"],
    }));
    expect(result.absoluteAcceleration.x).toBeCloseTo(-1);
    expect(result.absoluteAcceleration.y).toBeCloseTo(6);
  });
});
