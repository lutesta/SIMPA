// Développements limités exacts d’une fonction saisie : arithmétique des séries tronquées
// (« dérivation automatique d’ordre élevé »). Chaque nœud de l’expression devient la liste
// c₀, c₁, …, c_N des coefficients de f(x₀ + h) = Σ cₙ hⁿ + O(h^{N+1}), avec cₙ = f⁽ⁿ⁾(x₀)/n!.
// Les dérivées sont exactes (aux erreurs d’arrondi près) : pas de différences finies.

import type { ExpressionNode } from "../../core/expression";

export type Series = number[];

const constant = (value: number, order: number): Series => {
  const series = new Array<number>(order + 1).fill(0);
  series[0] = value;
  return series;
};

const add = (a: Series, b: Series): Series => a.map((value, index) => value + (b[index] ?? 0));
const subtract = (a: Series, b: Series): Series => a.map((value, index) => value - (b[index] ?? 0));
const scale = (a: Series, factor: number): Series => a.map((value) => value * factor);

function multiply(a: Series, b: Series): Series {
  const result = new Array<number>(a.length).fill(0);
  for (let k = 0; k < a.length; k += 1) {
    let sum = 0;
    for (let j = 0; j <= k; j += 1) sum += (a[j] ?? 0) * (b[k - j] ?? 0);
    result[k] = sum;
  }
  return result;
}

function divide(a: Series, b: Series): Series {
  const b0 = b[0] ?? 0;
  if (b0 === 0) return a.map(() => Number.NaN);
  const result = new Array<number>(a.length).fill(0);
  for (let k = 0; k < a.length; k += 1) {
    let sum = a[k] ?? 0;
    for (let j = 1; j <= k; j += 1) sum -= (b[j] ?? 0) * (result[k - j] ?? 0);
    result[k] = sum / b0;
  }
  return result;
}

/** Série de la dérivée par rapport à h (le dernier coefficient est perdu : on le met à zéro). */
function derivative(a: Series): Series {
  return a.map((_, k) => (k + 1 < a.length ? (k + 1) * (a[k + 1] ?? 0) : 0));
}

/** Primitive nulle en h = 0, à laquelle on ajoute la valeur initiale. */
function integrate(derivativeSeries: Series, initial: number): Series {
  return derivativeSeries.map((_, k) => (k === 0 ? initial : (derivativeSeries[k - 1] ?? 0) / k));
}

function exponential(a: Series): Series {
  const result = new Array<number>(a.length).fill(0);
  result[0] = Math.exp(a[0] ?? 0);
  for (let k = 1; k < a.length; k += 1) {
    let sum = 0;
    for (let j = 1; j <= k; j += 1) sum += j * (a[j] ?? 0) * (result[k - j] ?? 0);
    result[k] = sum / k;
  }
  return result;
}

function logarithm(a: Series): Series {
  const a0 = a[0] ?? 0;
  if (!(a0 > 0)) return a.map(() => Number.NaN);
  // (ln a)′ = a′/a.
  return integrate(divide(derivative(a), a), Math.log(a0));
}

function sineCosine(a: Series): { sin: Series; cos: Series } {
  const sin = new Array<number>(a.length).fill(0);
  const cos = new Array<number>(a.length).fill(0);
  sin[0] = Math.sin(a[0] ?? 0);
  cos[0] = Math.cos(a[0] ?? 0);
  for (let k = 1; k < a.length; k += 1) {
    let s = 0;
    let c = 0;
    for (let j = 1; j <= k; j += 1) {
      s += j * (a[j] ?? 0) * (cos[k - j] ?? 0);
      c -= j * (a[j] ?? 0) * (sin[k - j] ?? 0);
    }
    sin[k] = s / k;
    cos[k] = c / k;
  }
  return { sin, cos };
}

/** a^α pour un exposant constant α. */
function power(a: Series, exponent: number): Series {
  const a0 = a[0] ?? 0;
  if (Number.isInteger(exponent) && exponent >= 0) {
    let result = constant(1, a.length - 1);
    for (let index = 0; index < exponent; index += 1) result = multiply(result, a);
    return result;
  }
  if (Number.isInteger(exponent) && a0 !== 0) return divide(constant(1, a.length - 1), power(a, -exponent));
  if (!(a0 > 0)) return a.map(() => Number.NaN);
  // Récurrence de J.C.P. Miller : k a₀ b_k = Σ_{j=1..k} ((α + 1) j − k) a_j b_{k−j}.
  const result = new Array<number>(a.length).fill(0);
  result[0] = a0 ** exponent;
  for (let k = 1; k < a.length; k += 1) {
    let sum = 0;
    for (let j = 1; j <= k; j += 1) sum += ((exponent + 1) * j - k) * (a[j] ?? 0) * (result[k - j] ?? 0);
    result[k] = sum / (k * a0);
  }
  return result;
}

function isConstantNode(node: ExpressionNode): boolean {
  if (node.kind === "variable") return false;
  if (node.kind === "number" || node.kind === "constant") return true;
  if (node.kind === "unary") return isConstantNode(node.operand);
  if (node.kind === "function") return isConstantNode(node.argument);
  return isConstantNode(node.left) && isConstantNode(node.right);
}

function seriesOf(node: ExpressionNode, x0: number, order: number): Series {
  switch (node.kind) {
    case "number":
    case "constant":
      return constant(node.value, order);
    case "variable": {
      const series = constant(x0, order);
      if (order >= 1) series[1] = 1;
      return series;
    }
    case "unary":
      return scale(seriesOf(node.operand, x0, order), -1);
    case "binary": {
      const left = seriesOf(node.left, x0, order);
      if (node.operator === "^" && isConstantNode(node.right)) {
        return power(left, seriesOf(node.right, x0, 0)[0] ?? Number.NaN);
      }
      const right = seriesOf(node.right, x0, order);
      if (node.operator === "+") return add(left, right);
      if (node.operator === "-") return subtract(left, right);
      if (node.operator === "*") return multiply(left, right);
      if (node.operator === "/") return divide(left, right);
      // f^g = exp(g ln f) quand l’exposant dépend de x.
      return exponential(multiply(right, logarithm(left)));
    }
    case "function": {
      const a = seriesOf(node.argument, x0, order);
      const a0 = a[0] ?? 0;
      switch (node.name) {
        case "sin":
          return sineCosine(a).sin;
        case "cos":
          return sineCosine(a).cos;
        case "tan": {
          const { sin, cos } = sineCosine(a);
          return divide(sin, cos);
        }
        case "exp":
          return exponential(a);
        case "ln":
        case "log":
          return logarithm(a);
        case "sqrt":
          return a0 === 0 ? a.map(() => Number.NaN) : power(a, 0.5);
        case "abs":
          return a0 === 0 ? a.map(() => Number.NaN) : scale(a, Math.sign(a0));
        case "atan":
          // atan′(u) = u′/(1 + u²).
          return integrate(divide(derivative(a), add(constant(1, order), multiply(a, a))), Math.atan(a0));
        case "asin":
        case "acos": {
          if (!(Math.abs(a0) < 1)) return a.map(() => Number.NaN);
          const root = power(subtract(constant(1, order), multiply(a, a)), 0.5);
          const asin = integrate(divide(derivative(a), root), Math.asin(a0));
          // acos u = π/2 − asin u.
          return node.name === "asin" ? asin : add(constant(Math.PI / 2, order), scale(asin, -1));
        }
        default:
          throw new Error(`Nom inconnu « ${node.name} ».`);
      }
    }
  }
}

/**
 * Coefficients cₙ = f⁽ⁿ⁾(x₀)/n! pour n = 0…N (polycopié, « Développements limités »).
 * Lève une erreur si la fonction ou l’une de ses dérivées n’est pas définie en x₀.
 */
export function taylorCoefficients(node: ExpressionNode, x0: number, order: number): Series {
  const coefficients = seriesOf(node, x0, Math.max(0, Math.floor(order)));
  if (!coefficients.every(Number.isFinite)) {
    throw new Error(`La fonction n’est pas dérivable ${order} fois en x₀ = ${String(Number(x0.toFixed(3))).replace("-", "−")}.`);
  }
  return coefficients;
}

/** Valeur du polynôme Σ cₙ hⁿ (schéma de Horner). */
export function evaluatePolynomial(coefficients: Series, h: number): number {
  let value = 0;
  for (let index = coefficients.length - 1; index >= 0; index -= 1) value = value * h + (coefficients[index] ?? 0);
  return value;
}

/** Dérivée exacte f′(x) (premier coefficient de la série), NaN si elle n’existe pas. */
export function exactDerivative(node: ExpressionNode, x: number): number {
  const series = seriesOf(node, x, 1);
  return series[1] ?? Number.NaN;
}
