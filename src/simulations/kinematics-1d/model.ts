export interface KinematicsParameters {
  x0: number;
  v0: number;
  a: number;
  duration: number;
  timeScale: number;
}

export interface KinematicsState {
  t: number;
  x: number;
  v: number;
  a: number;
}

export type AccelerationFunction = (time: number) => number;

export const DEFAULT_PARAMETERS: KinematicsParameters = {
  x0: -4,
  v0: 3,
  a: 0.8,
  duration: 8,
  timeScale: 1,
};

export function stateAt(t: number, parameters: KinematicsParameters): KinematicsState {
  const boundedTime = Math.max(0, Math.min(t, parameters.duration));
  return {
    t: boundedTime,
    x: parameters.x0 + parameters.v0 * boundedTime + 0.5 * parameters.a * boundedTime ** 2,
    v: parameters.v0 + parameters.a * boundedTime,
    a: parameters.a,
  };
}

export function sampleTrajectory(
  parameters: KinematicsParameters,
  sampleCount = 240,
  accelerationFunction?: AccelerationFunction,
): KinematicsState[] {
  const count = Math.max(2, Math.floor(sampleCount));
  if (!accelerationFunction) {
    return Array.from({ length: count }, (_, index) =>
      stateAt((index / (count - 1)) * parameters.duration, parameters),
    );
  }

  const samples: KinematicsState[] = [{
    t: 0,
    x: parameters.x0,
    v: parameters.v0,
    a: accelerationFunction(0),
  }];
  let state = samples[0] as KinematicsState;

  for (let index = 1; index < count; index += 1) {
    const targetTime = (index / (count - 1)) * parameters.duration;
    const interval = targetTime - state.t;
    const steps = Math.max(1, Math.ceil(interval * 240));
    const step = interval / steps;

    for (let integrationStep = 0; integrationStep < steps; integrationStep += 1) {
      const t = state.t;
      const x = state.x;
      const v = state.v;
      const a1 = accelerationFunction(t);
      const a2 = accelerationFunction(t + step / 2);
      const a3 = accelerationFunction(t + step / 2);
      const a4 = accelerationFunction(t + step);
      const v1 = v;
      const v2 = v + (a1 * step) / 2;
      const v3 = v + (a2 * step) / 2;
      const v4 = v + a3 * step;
      state = {
        t: t + step,
        x: x + (step / 6) * (v1 + 2 * v2 + 2 * v3 + v4),
        v: v + (step / 6) * (a1 + 2 * a2 + 2 * a3 + a4),
        a: a4,
      };
      if (![state.x, state.v, state.a].every(Number.isFinite)) {
        throw new Error("La fonction produit une trajectoire qui dépasse les limites numériques.");
      }
    }

    state = { ...state, t: targetTime, a: accelerationFunction(targetTime) };
    samples.push(state);
  }

  return samples;
}

export function stateFromTrajectory(
  samples: KinematicsState[],
  time: number,
  accelerationFunction?: AccelerationFunction,
): KinematicsState {
  const first = samples[0];
  const last = samples.at(-1);
  if (!first || !last) throw new Error("La trajectoire doit contenir au moins un échantillon.");
  const boundedTime = Math.max(first.t, Math.min(time, last.t));
  if (boundedTime <= first.t) return { ...first, a: accelerationFunction?.(boundedTime) ?? first.a };
  if (boundedTime >= last.t) return { ...last, a: accelerationFunction?.(boundedTime) ?? last.a };

  let upperIndex = 1;
  while ((samples[upperIndex]?.t ?? last.t) < boundedTime) upperIndex += 1;
  const lower = samples[upperIndex - 1] ?? first;
  const upper = samples[upperIndex] ?? last;
  const ratio = (boundedTime - lower.t) / (upper.t - lower.t);
  return {
    t: boundedTime,
    x: lower.x + (upper.x - lower.x) * ratio,
    v: lower.v + (upper.v - lower.v) * ratio,
    a: accelerationFunction?.(boundedTime) ?? lower.a + (upper.a - lower.a) * ratio,
  };
}

export function formatNumber(value: number, digits = 2): string {
  const rounded = Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value;
  // Signe moins typographique ; une valeur arrondie à zéro ne garde pas de signe.
  return rounded.toFixed(digits).replace("-", "−");
}

export function signedTerm(value: number, digits = 2): string {
  return `${value < 0 ? "−" : "+"} ${formatNumber(Math.abs(value), digits)}`;
}
