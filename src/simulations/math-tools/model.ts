// Outils mathématiques : modèle pur (aucun accès au DOM).
// Polycopié, chapitre « Introduction » : rappels de calcul vectoriel, de trigonométrie,
// calcul différentiel et intégral, développements limités.

import { evaluateExpression, parseExpression, type ExpressionNode } from "../../core/expression";
import { exactDerivative } from "./series";

/* ───────────────────────────── Vecteurs ───────────────────────────── */

export interface Vector3 {
  x: number;
  y: number;
  z: number;
}

export const vector = (x: number, y: number, z = 0): Vector3 => ({ x, y, z });
export const addVectors = (u: Vector3, v: Vector3): Vector3 => vector(u.x + v.x, u.y + v.y, u.z + v.z);
export const subtractVectors = (u: Vector3, v: Vector3): Vector3 => vector(u.x - v.x, u.y - v.y, u.z - v.z);
export const scaleVector = (u: Vector3, lambda: number): Vector3 => vector(lambda * u.x, lambda * u.y, lambda * u.z);

/** u⃗ · v⃗ = u_x v_x + u_y v_y + u_z v_z. */
export const dot = (u: Vector3, v: Vector3): number => u.x * v.x + u.y * v.y + u.z * v.z;

/** u⃗ × v⃗ dans une base orthonormée directe. */
export const cross = (u: Vector3, v: Vector3): Vector3 =>
  vector(u.y * v.z - u.z * v.y, u.z * v.x - u.x * v.z, u.x * v.y - u.y * v.x);

/** ‖u⃗‖ = √(u⃗ · u⃗). */
export const norm = (u: Vector3): number => Math.sqrt(dot(u, u));

/** Angle θ ∈ [0, π] entre deux vecteurs non nuls ; NaN si l’un est nul (angle non défini). */
export function angleBetween(u: Vector3, v: Vector3): number {
  const product = norm(u) * norm(v);
  if (product === 0) return Number.NaN;
  return Math.acos(Math.max(-1, Math.min(1, dot(u, v) / product)));
}

/** proj_v⃗(u⃗) = (u⃗ · v⃗ / ‖v⃗‖²) v⃗. */
export function projection(u: Vector3, v: Vector3): Vector3 {
  const squared = dot(v, v);
  if (squared === 0) return vector(0, 0, 0);
  return scaleVector(v, dot(u, v) / squared);
}

/** Produit mixte u⃗ · (v⃗ × w⃗). */
export const mixedProduct = (u: Vector3, v: Vector3, w: Vector3): number => dot(u, cross(v, w));

/* ─────────────────────────── Trigonométrie ─────────────────────────── */

/** Ramène un angle dans [0, 2π[. */
export function normalizeAngle(angle: number): number {
  const turn = 2 * Math.PI;
  const value = ((angle % turn) + turn) % turn;
  return value >= turn - 1e-12 ? 0 : value;
}

export interface RemarkableAngle {
  /** Angle en radians. */
  value: number;
  /** Écriture de l’angle (π/6…), en texte. */
  label: string;
  degrees: number;
  /** Valeurs exactes, en texte (√3/2…). */
  cos: string;
  sin: string;
  tan: string;
}

/** cos et sin exacts des angles α ∈ [0, π/2[ du premier quadrant, en degrés. */
const FIRST_QUADRANT: Record<number, { cos: string; sin: string }> = {
  0: { cos: "1", sin: "0" },
  30: { cos: "√3/2", sin: "1/2" },
  45: { cos: "√2/2", sin: "√2/2" },
  60: { cos: "1/2", sin: "√3/2" },
};

const negate = (text: string): string => (text === "0" || text === "non défini" ? text : `−${text}`);

/** Angles remarquables de [0, 2π[ (multiples de π/6 et de π/4), avec cos, sin et tan exacts. */
export const REMARKABLE_ANGLES: RemarkableAngle[] = Array.from({ length: 360 }, (_, degrees) => degrees)
  .filter((degrees) => degrees % 30 === 0 || degrees % 45 === 0)
  .map((degrees) => {
    // θ = qπ/2 + α : on tourne de q quarts de tour le couple (cos α, sin α).
    const base = FIRST_QUADRANT[degrees % 90] ?? { cos: "", sin: "" };
    const quarter = Math.floor(degrees / 90);
    const [cos, sin] = [
      [base.cos, base.sin],
      [negate(base.sin), base.cos],
      [negate(base.cos), negate(base.sin)],
      [base.sin, negate(base.cos)],
    ][quarter] as [string, string];
    return { value: (degrees * Math.PI) / 180, label: angleLabel(degrees), degrees, cos, sin, tan: tangentText(degrees) };
  });

function angleLabel(degrees: number): string {
  if (degrees === 0) return "0";
  // Fraction irréductible de π : degrees/180.
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(degrees, 180);
  const numerator = degrees / divisor;
  const denominator = 180 / divisor;
  const top = numerator === 1 ? "π" : `${numerator}π`;
  return denominator === 1 ? top : `${top}/${denominator}`;
}

function tangentText(degrees: number): string {
  const values: Record<number, string> = { 0: "0", 30: "√3/3", 45: "1", 60: "√3" };
  const reduced = degrees % 180;
  if (reduced === 90) return "non défini";
  if (reduced <= 90) return values[reduced] ?? "";
  return negate(values[180 - reduced] ?? "");
}

/** Angle remarquable le plus proche à `tolerance` près, sinon null. */
export function remarkableAngle(angle: number, tolerance = 1e-6): RemarkableAngle | null {
  const value = normalizeAngle(angle);
  return REMARKABLE_ANGLES.find((item) => Math.abs(item.value - value) < tolerance) ?? null;
}

/* ──────────────────── Fonctions saisies par l’étudiant ──────────────────── */

export interface UserFunction {
  /** Texte saisi, nettoyé. */
  source: string;
  node: ExpressionNode;
  /** f(x), NaN hors du domaine de définition. */
  evaluate(x: number): number;
  /** f′(x) exacte (dérivation automatique), NaN si non dérivable. */
  derivative(x: number): number;
}

export function compileFunction(source: string): UserFunction {
  const cleaned = source.trim();
  const node = parseExpression(cleaned, { variable: "x", emptyMessage: "Saisissez une expression pour f(x)." });
  return {
    source: cleaned,
    node,
    evaluate: (x) => {
      const value = evaluateExpression(node, x);
      return Number.isFinite(value) ? value : Number.NaN;
    },
    derivative: (x) => {
      const value = exactDerivative(node, x);
      return Number.isFinite(value) ? value : Number.NaN;
    },
  };
}

/* ───────────────────── Calcul différentiel et intégral ───────────────────── */

/** Pente de la sécante Δf/Δx entre x et x + Δx. */
export function secantSlope(f: (x: number) => number, x: number, deltaX: number): number {
  return (f(x + deltaX) - f(x)) / deltaX;
}

export type RiemannRule = "left" | "midpoint" | "right";

export interface RiemannRectangle {
  /** Bord gauche et bord droit du rectangle. */
  from: number;
  to: number;
  /** Abscisse où l’on évalue f. */
  sample: number;
  height: number;
}

/** Rectangles de largeur Δx = (b − a)/n pour approcher ∫_a^b f(x) dx. */
export function riemannRectangles(f: (x: number) => number, a: number, b: number, n: number, rule: RiemannRule): RiemannRectangle[] {
  const count = Math.max(1, Math.floor(n));
  const width = (b - a) / count;
  const offset = rule === "left" ? 0 : rule === "right" ? 1 : 0.5;
  return Array.from({ length: count }, (_, index) => {
    const from = a + index * width;
    const sample = from + offset * width;
    return { from, to: from + width, sample, height: f(sample) };
  });
}

/** Somme Σ f(xᵢ) Δx des rectangles. */
export function riemannSum(rectangles: RiemannRectangle[]): number {
  return rectangles.reduce((total, rectangle) => total + rectangle.height * (rectangle.to - rectangle.from), 0);
}

/** ∫_a^b f(x) dx par la méthode de Simpson composite (n pair de sous-intervalles). */
export function simpsonIntegral(f: (x: number) => number, a: number, b: number, n = 2000): number {
  const count = Math.max(2, Math.ceil(n / 2) * 2);
  const h = (b - a) / count;
  let sum = f(a) + f(b);
  for (let index = 1; index < count; index += 1) sum += (index % 2 === 1 ? 4 : 2) * f(a + index * h);
  return (sum * h) / 3;
}

/** Primitive F(x) = ∫_a^x f(s) ds aux abscisses xs (cumul de Simpson sur chaque intervalle). */
export function cumulativeIntegral(f: (x: number) => number, a: number, xs: number[]): number[] {
  const sorted = xs.map((x, index) => ({ x, index }));
  const result = new Array<number>(xs.length).fill(Number.NaN);
  // Vers la droite puis vers la gauche de a, pour que F(a) = 0.
  const right = sorted.filter((item) => item.x >= a).sort((p, q) => p.x - q.x);
  const left = sorted.filter((item) => item.x < a).sort((p, q) => q.x - p.x);
  for (const branch of [right, left]) {
    let previous = a;
    let total = 0;
    for (const item of branch) {
      total += simpsonIntegral(f, previous, item.x, Math.max(8, Math.ceil(Math.abs(item.x - previous) * 400)));
      previous = item.x;
      result[item.index] = total;
    }
  }
  return result;
}

/* ─────────────────────────────── Affichage ─────────────────────────────── */

/** Signe moins typographique, jamais de « −0 » (on arrondit avant de tester le signe). */
export function formatValue(value: number, digits = 3): string {
  if (Number.isNaN(value)) return "non défini";
  if (!Number.isFinite(value)) return value > 0 ? "∞" : "−∞";
  const rounded = Number(value.toFixed(digits));
  if (rounded === 0) return "0";
  return String(rounded).replace("-", "−");
}

/** Fraction simple p/q (q ≤ maxDenominator) égale à la valeur, sinon null. */
export function simpleFraction(value: number, maxDenominator = 720): { numerator: number; denominator: number } | null {
  if (!Number.isFinite(value)) return null;
  for (let denominator = 1; denominator <= maxDenominator; denominator += 1) {
    const numerator = Math.round(value * denominator);
    if (Math.abs(numerator / denominator - value) < 1e-9 * Math.max(1, Math.abs(value))) {
      return { numerator, denominator };
    }
  }
  return null;
}
