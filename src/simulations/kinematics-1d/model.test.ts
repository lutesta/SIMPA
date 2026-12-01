import { describe, expect, it } from "vitest";
import {
  formatNumber,
  signedTerm,
  sampleTrajectory,
  stateAt,
  stateFromTrajectory,
  type KinematicsParameters,
} from "./model";

const parameters: KinematicsParameters = {
  x0: 2,
  v0: 3,
  a: -1,
  duration: 10,
  timeScale: 1,
};

describe("cinématique 1D à accélération constante", () => {
  it("retrouve exactement les conditions initiales", () => {
    expect(stateAt(0, parameters)).toEqual({ t: 0, x: 2, v: 3, a: -1 });
  });

  it("applique x=x0+v0t+1/2at² et v=v0+at", () => {
    const state = stateAt(4, parameters);
    expect(state.x).toBeCloseTo(6, 12);
    expect(state.v).toBeCloseTo(-1, 12);
    expect(state.a).toBe(-1);
  });

  it("échantillonne les deux extrémités de l'intervalle", () => {
    const samples = sampleTrajectory(parameters, 11);
    expect(samples).toHaveLength(11);
    expect(samples[0]?.t).toBe(0);
    expect(samples.at(-1)?.t).toBe(10);
  });

  it("intègre une accélération variable a(t)=2t", () => {
    const variableParameters = { ...parameters, x0: 0, v0: 0, duration: 3 };
    const samples = sampleTrajectory(variableParameters, 121, (time) => 2 * time);
    const finalState = samples.at(-1);
    expect(finalState?.a).toBeCloseTo(6, 10);
    expect(finalState?.v).toBeCloseTo(9, 7);
    expect(finalState?.x).toBeCloseTo(9, 7);
  });

  it("interpole l’état courant dans une trajectoire calculée", () => {
    const samples = sampleTrajectory(parameters, 101, (time) => 2 * time);
    const state = stateFromTrajectory(samples, 2.55, (time) => 2 * time);
    expect(state.t).toBe(2.55);
    expect(state.a).toBeCloseTo(5.1, 12);
  });
});

describe("affichage des nombres", () => {
  it("conserve le signe des valeurs comprises entre −1 et 0", () => {
    expect(formatNumber(-0.5)).toBe("−0.50");
    expect(formatNumber(-0.4)).toBe("−0.40");
    expect(formatNumber(-1.5)).toBe("−1.50");
  });

  it("n’affiche pas de zéro négatif", () => {
    expect(formatNumber(-0.004)).toBe("0.00");
    expect(formatNumber(-0)).toBe("0.00");
  });

  it("écrit les termes signés avec le signe moins typographique", () => {
    expect(signedTerm(-0.5)).toBe("− 0.50");
    expect(signedTerm(0.5)).toBe("+ 0.50");
  });
});
