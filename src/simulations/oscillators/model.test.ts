import { describe, expect, it } from "vitest";
import {
  OSCILLATOR_PRESETS,
  characteristics,
  dampingForRatio,
  homogeneousPart,
  homogeneousSolution,
  meanPower,
  meanStoredEnergy,
  omegaMaxStoredEnergy,
  overdampedRoots,
  sampleMotion,
  stateAt,
  steadyAmplitude,
  steadyPhase,
  transientEndTime,
  type OscillatorParameters,
} from "./model";

const base: OscillatorParameters = { m: 1, k: 25, b: 1, F0: 2, omegaE: 3, x0: 0.2, v0: 0 };

/** Résidu de l’équation m ẍ + b ẋ + k x − F₀ cos(ω_e t), ẍ calculé par différences finies. */
function residual(p: OscillatorParameters, t: number): number {
  const h = 1e-4;
  const before = stateAt(p, t - h);
  const now = stateAt(p, t);
  const after = stateAt(p, t + h);
  const acceleration = (after.x - 2 * now.x + before.x) / (h * h);
  return p.m * acceleration + p.b * now.v + p.k * now.x - p.F0 * Math.cos(p.omegaE * t);
}

describe("grandeurs caractéristiques", () => {
  it("calcule Ω₀ = √(k/m), γ = b/(2m), Q = Ω₀/(2γ) (polycopié, chap. 6, « Oscillateur amorti » et « Facteur de qualité »)", () => {
    const c = characteristics({ ...base, m: 2, k: 50, b: 4 });
    expect(c.Omega0).toBeCloseTo(5, 12);
    expect(c.gamma).toBeCloseTo(1, 12);
    expect(c.Q).toBeCloseTo(2.5, 12);
    expect(c.delta).toBeCloseTo(4 * (1 - 25), 12);
    expect(c.omega).toBeCloseTo(Math.sqrt(24), 12);
  });

  it("classe les régimes selon le signe de Δ = 4(γ² − Ω₀²)", () => {
    expect(characteristics({ ...base, b: 0 }).regime).toBe("undamped");
    expect(characteristics({ ...base, b: 2 }).regime).toBe("underdamped");
    expect(characteristics({ ...base, b: 10 }).regime).toBe("critical");
    expect(characteristics({ ...base, b: 20 }).regime).toBe("overdamped");
  });

  it("donne ω_A = √(Ω₀² − 2γ²) seulement si 2γ² < Ω₀² (« Résonance d’amplitude »)", () => {
    expect(characteristics({ ...base, b: 4 }).omegaA).toBeCloseTo(Math.sqrt(17), 12);
    expect(characteristics({ ...base, b: 10 * Math.SQRT1_2 + 0.01 }).omegaA).toBeNull();
  });
});

describe("solution exacte x = x_h + x_F", () => {
  const cases: Array<[string, OscillatorParameters]> = [
    ["sans amortissement", { ...base, b: 0 }],
    ["sous-critique forcé", base],
    ["critique forcé", { ...base, b: 10, v0: 1 }],
    ["surcritique forcé", { ...base, b: 16, v0: -0.5 }],
    ["résonance sans amortissement", { ...base, b: 0, omegaE: 5 }],
  ];

  it.each(cases)("vérifie l’équation du mouvement et les conditions initiales (%s)", (_, p) => {
    const start = stateAt(p, 0);
    expect(start.x).toBeCloseTo(p.x0, 12);
    expect(start.v).toBeCloseTo(p.v0, 12);
    for (const t of [0.3, 1.7, 4.2]) expect(Math.abs(residual(p, t))).toBeLessThan(1e-4);
  });

  it("retrouve x(t) = x₀ cos(Ω₀t) + (v₀/Ω₀) sin(Ω₀t) sans amortissement ni force (« Solution générale »)", () => {
    const p = { ...base, b: 0, F0: 0, x0: 0.1, v0: 0.4 };
    for (const t of [0, 0.5, 2.3]) {
      expect(stateAt(p, t).x).toBeCloseTo(0.1 * Math.cos(5 * t) + (0.4 / 5) * Math.sin(5 * t), 12);
    }
  });

  it("retrouve x(t) = (1 + Ω₀t) x₀ e^{−Ω₀t} au régime critique avec ẋ(0) = 0 (« Amortissement critique »)", () => {
    const p = { ...base, b: 10, F0: 0, x0: 1, v0: 0 };
    for (const t of [0.2, 1, 3]) expect(stateAt(p, t).x).toBeCloseTo((1 + 5 * t) * Math.exp(-5 * t), 12);
  });

  it("reproduit la figure du polycopié en régime surcritique (γ/Ω₀ = 2, x/x₀ = 1,07735 e^{−0,26795 Ω₀t} − 0,07735 e^{−3,73205 Ω₀t})", () => {
    const p = { ...base, b: 20, F0: 0, x0: 1, v0: 0 };
    const roots = overdampedRoots(p);
    expect(roots?.slow).toBeCloseTo(-0.267949 * 5, 5);
    expect(roots?.fast).toBeCloseTo(-3.732051 * 5, 5);
    const tau = 1.3 / 5;
    expect(stateAt(p, tau).x).toBeCloseTo(1.07735 * Math.exp(-0.267949 * 1.3) - 0.07735 * Math.exp(-3.732051 * 1.3), 4);
  });

  it("tend vers le régime permanent x_F lorsque t → ∞ (« Oscillateur forcé »)", () => {
    const late = stateAt(base, 80);
    expect(Math.abs(late.x - late.xF)).toBeLessThan(1e-12);
    expect(late.xF).toBeCloseTo(steadyAmplitude(base) * Math.cos(3 * 80 + steadyPhase(base)), 12);
  });

  it("fait croître l’enveloppe linéairement à la résonance sans amortissement : x_p = f₀ t sin(Ω₀t)/(2Ω₀)", () => {
    const p = { ...base, b: 0, F0: 1, omegaE: 5, x0: 0, v0: 0 };
    // Partie avec x(0) = ẋ(0) = 0 : x_p(0) = 0 mais ẋ_p(0) = 0 aussi, donc x = x_p.
    for (const t of [1, 7.3, 20]) expect(stateAt(p, t).x).toBeCloseTo((1 / 10) * t * Math.sin(5 * t), 10);
  });
});

describe("contributions de la réponse libre", () => {
  it.each([
    ["sous-critique", 2],
    ["critique", 10],
    ["surcritique", 20],
  ])("donne x_h = première + seconde contribution (%s)", (_, b) => {
    const p = { ...base, b, F0: 0, x0: 0.3, v0: -0.7 };
    const h = homogeneousSolution(p, p.x0, p.v0);
    for (const t of [0, 0.4, 1.9]) {
      expect(h.first(t) + h.second(t)).toBeCloseTo(stateAt(p, t).x, 12);
      expect(h.envelope(t)).toBeGreaterThanOrEqual(Math.abs(stateAt(p, t).x) - 1e-12);
    }
  });

  it("retrouve la décomposition de la figure du polycopié : x_lent = 0.65 x₀ e^{λ_lent t}, x_rapide = 0.35 x₀ e^{λ_rapide t} (γ/Ω₀ = 1.6)", () => {
    // Polycopié, figure « Décomposition d’un mouvement surcritique » : A = 0.65 x₀, B = 0.35 x₀.
    const p = { ...base, b: 16, F0: 0, x0: 1 };
    const slow = -0.350999 * 5;
    const fast = -2.848999 * 5;
    const h = homogeneousSolution(p, 1, 0.65 * slow + 0.35 * fast);
    expect(h.A).toBeCloseTo(0.65, 5);
    expect(h.B).toBeCloseTo(0.35, 5);
  });

  it("règle b pour obtenir γ/Ω₀ demandé (b = 2mγ)", () => {
    expect(dampingForRatio({ ...base, m: 2, k: 50 }, 1)).toBeCloseTo(20, 12);
    expect(characteristics({ ...base, b: dampingForRatio(base, 2) }).regime).toBe("overdamped");
  });
});

describe("fin du régime transitoire", () => {
  it("vaut ln(C_h/(0.01 C))/γ en régime sous-critique (enveloppe C_h e^{−γt} de x_h)", () => {
    const h = homogeneousPart(base);
    const expected = Math.log(Math.hypot(h.A, h.B) / (0.01 * steadyAmplitude(base))) / 0.5;
    expect(transientEndTime(base)).toBeCloseTo(expected, 8);
  });

  it("laisse ensuite |x − x_F| sous 1 % de C, dans tous les régimes", () => {
    for (const b of [1, 10, 20]) {
      const p = { ...base, b };
      const end = transientEndTime(p) as number;
      for (const t of [end, end + 0.3, end + 2]) {
        const state = stateAt(p, t);
        expect(Math.abs(state.x - state.xF)).toBeLessThanOrEqual(0.01 * steadyAmplitude(p) + 1e-12);
      }
    }
  });

  it("n’existe pas sans force ou sans amortissement", () => {
    expect(transientEndTime({ ...base, F0: 0 })).toBeNull();
    expect(transientEndTime({ ...base, b: 0 })).toBeNull();
  });
});

describe("énergie", () => {
  it("conserve E_mec = ½kC² sans amortissement ni force (« Énergie de l’oscillateur libre »)", () => {
    const p = { ...base, b: 0, F0: 0, x0: 0.1, v0: 0.4 };
    const C2 = 0.1 ** 2 + (0.4 / 5) ** 2;
    for (const state of sampleMotion(p, 5, 200)) expect(state.Emec).toBeCloseTo(0.5 * 25 * C2, 12);
  });

  it("vérifie dE_mec/dt = F ẋ − b ẋ² (« Bilan énergétique : libre, amorti et forcé »)", () => {
    const h = 1e-5;
    for (const p of [base, { ...base, b: 14 }, { ...base, F0: 0 }]) {
      for (const t of [0.4, 2.1]) {
        const derivative = (stateAt(p, t + h).Emec - stateAt(p, t - h).Emec) / (2 * h);
        const state = stateAt(p, t);
        expect(derivative).toBeCloseTo(state.Pext - state.Pdiss, 5);
      }
    }
  });

  it("fait décroître E_mec sans force extérieure (« Pertes d’énergie de l’oscillateur amorti »)", () => {
    const samples = sampleMotion({ ...base, F0: 0 }, 8, 400);
    samples.slice(1).forEach((state, index) => expect(state.Emec).toBeLessThanOrEqual(samples[index].Emec + 1e-15));
  });

  it("égalise ⟨P_ext⟩ et ⟨P_diss⟩ sur une période du régime permanent", () => {
    const p = { ...base, x0: 0, v0: 0 };
    const period = (2 * Math.PI) / p.omegaE;
    const start = 80;
    const n = 4000;
    let ext = 0;
    let diss = 0;
    for (let index = 0; index < n; index += 1) {
      const state = stateAt(p, start + (index / n) * period);
      ext += state.Pext / n;
      diss += state.Pdiss / n;
    }
    expect(ext).toBeCloseTo(diss, 8);
    expect(ext).toBeCloseTo(meanPower(p), 8);
  });
});

describe("régime permanent et résonance", () => {
  const p: OscillatorParameters = { m: 2, k: 50, b: 2, F0: 4, omegaE: 5, x0: 0, v0: 0 };

  it("donne C = f₀/(2γΩ₀) et φ = −π/2 à ω_e = Ω₀ (« Trois limites à retenir »)", () => {
    // Ω₀ = 5, γ = 0,5, f₀ = 2 : C = 2/(2·0,5·5) = 0,4 m.
    expect(steadyAmplitude(p, 5)).toBeCloseTo(0.4, 12);
    expect(steadyPhase(p, 5)).toBeCloseTo(-Math.PI / 2, 12);
  });

  it("donne C ≃ F₀/k et φ ≃ 0 pour ω_e ≪ Ω₀, C ≃ F₀/(mω_e²) et φ → −π pour ω_e ≫ Ω₀", () => {
    expect(steadyAmplitude(p, 1e-4)).toBeCloseTo(4 / 50, 6);
    expect(steadyPhase(p, 1e-4)).toBeCloseTo(0, 4);
    expect(steadyAmplitude(p, 500) / (4 / (2 * 500 ** 2))).toBeCloseTo(1, 3);
    expect(steadyPhase(p, 500)).toBeCloseTo(-Math.PI, 2);
  });

  it("garde φ dans [−π, 0] sans « −0 » lorsque γ = 0", () => {
    const undamped = { ...p, b: 0 };
    expect(Object.is(steadyPhase(undamped, 2), 0)).toBe(true);
    expect(steadyPhase(undamped, 8)).toBeCloseTo(-Math.PI, 12);
  });

  it("atteint le maximum de C en ω_A = √(Ω₀² − 2γ²)", () => {
    const strong = { ...p, b: 8 }; // γ = 2, ω_A = √17
    const omegaA = characteristics(strong).omegaA as number;
    expect(steadyAmplitude(strong, omegaA)).toBeGreaterThan(steadyAmplitude(strong, omegaA - 0.01));
    expect(steadyAmplitude(strong, omegaA)).toBeGreaterThan(steadyAmplitude(strong, omegaA + 0.01));
  });

  it("atteint ⟨P_ext⟩_max = F₀²/(2b) en ω_P = Ω₀ (« Puissance moyenne et résonance d’absorption »)", () => {
    const strong = { ...p, b: 8 };
    expect(meanPower(strong, 5)).toBeCloseTo(16 / 16, 12);
    expect(meanPower(strong, 5)).toBeGreaterThan(meanPower(strong, 4.99));
    expect(meanPower(strong, 5)).toBeGreaterThan(meanPower(strong, 5.01));
  });

  it("donne ⟨E_mec⟩ = ¼C²(mω_e² + k) et un maximum différent de ω_A et de Ω₀ (« Ce que l’on maximise réellement »)", () => {
    const strong = { ...p, b: 8 };
    const C = steadyAmplitude(strong, 3);
    expect(meanStoredEnergy(strong, 3)).toBeCloseTo(0.25 * C * C * (2 * 9 + 50), 12);
    const omegaE = omegaMaxStoredEnergy(strong, 15);
    expect(Math.abs(omegaE - 5)).toBeGreaterThan(0.05);
    expect(Math.abs(omegaE - Math.sqrt(17))).toBeGreaterThan(0.05);
  });
});

describe("préréglages « Exemples du cours »", () => {
  it("place le ferme-porte au régime critique", () => {
    const preset = OSCILLATOR_PRESETS.find((candidate) => candidate.id === "door-closer")!;
    expect(characteristics(preset.parameters).regime).toBe("critical");
  });

  it("donne à la balançoire une amplitude Q fois plus grande que F₀/k", () => {
    const preset = OSCILLATOR_PRESETS.find((candidate) => candidate.id === "swing")!;
    const { Q } = characteristics(preset.parameters);
    expect(steadyAmplitude(preset.parameters) / (preset.parameters.F0 / preset.parameters.k)).toBeCloseTo(Q, 10);
  });
});
