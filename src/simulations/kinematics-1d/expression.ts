import { evaluateExpression, parseExpression, type ExpressionNode } from "../../core/expression";

export type AccelerationFunction = (time: number) => number;

// Fragments HTML (exposants non entiers en <sup>). Ils ne contiennent que des nombres, t et des noms de
// fonctions issus de l’analyse syntaxique, jamais le texte brut saisi : on peut les insérer avec innerHTML.
export interface SymbolicKinematicsEquations {
  acceleration: string;
  velocity: string;
  position: string;
}

const PARSE_OPTIONS = { variable: "t", emptyMessage: "Saisissez une expression pour a(t)." };

const numberNode = (value: number): ExpressionNode => ({ kind: "number", value });
const variableNode = (): ExpressionNode => ({ kind: "variable" });
const functionNode = (name: string, argument: ExpressionNode): ExpressionNode => ({
  kind: "function",
  name,
  argument,
});

function negateNode(node: ExpressionNode): ExpressionNode {
  if (node.kind === "number") return numberNode(-node.value);
  if (node.kind === "unary") return node.operand;
  if (node.kind === "binary" && node.operator === "*" && node.left.kind === "number") {
    return { ...node, left: numberNode(-node.left.value) };
  }
  return { kind: "unary", operator: "-", operand: node };
}

function addNodes(...nodes: ExpressionNode[]): ExpressionNode {
  const terms: ExpressionNode[] = [];
  const append = (node: ExpressionNode) => {
    if (node.kind === "binary" && node.operator === "+") {
      append(node.left);
      append(node.right);
    } else {
      terms.push(node);
    }
  };
  nodes.forEach(append);
  const numericTotal = terms
    .filter((term) => term.kind === "number")
    .reduce((total, term) => total + (term.kind === "number" ? term.value : 0), 0);
  const remaining: ExpressionNode[] = terms.filter((term) => term.kind !== "number");
  if (Math.abs(numericTotal) > 1e-12 || remaining.length === 0) remaining.unshift(numberNode(numericTotal));
  let result = remaining[0] ?? numberNode(0);
  for (const term of remaining.slice(1)) result = { kind: "binary", operator: "+", left: result, right: term };
  return result;
}

function multiplyNodes(...nodes: ExpressionNode[]): ExpressionNode {
  const factors: ExpressionNode[] = [];
  const append = (node: ExpressionNode) => {
    if (node.kind === "binary" && node.operator === "*") {
      append(node.left);
      append(node.right);
    } else if (node.kind === "unary") {
      factors.push(numberNode(-1));
      append(node.operand);
    } else {
      factors.push(node);
    }
  };
  nodes.forEach(append);
  const numericProduct = factors
    .filter((factor) => factor.kind === "number")
    .reduce((product, factor) => product * (factor.kind === "number" ? factor.value : 1), 1);
  if (Math.abs(numericProduct) < 1e-14) return numberNode(0);
  const remaining: ExpressionNode[] = factors.filter((factor) => factor.kind !== "number");
  if (remaining.length === 0) return numberNode(numericProduct);
  if (Math.abs(numericProduct - 1) > 1e-12) remaining.unshift(numberNode(numericProduct));
  let result = remaining[0] ?? numberNode(1);
  for (const factor of remaining.slice(1)) result = { kind: "binary", operator: "*", left: result, right: factor };
  return result;
}

function simplify(node: ExpressionNode): ExpressionNode {
  if (node.kind === "number" || node.kind === "constant" || node.kind === "variable") return node;
  if (node.kind === "unary") return negateNode(simplify(node.operand));
  if (node.kind === "function") return functionNode(node.name, simplify(node.argument));

  const left = simplify(node.left);
  const right = simplify(node.right);
  if (node.operator === "+") return addNodes(left, right);
  if (node.operator === "-") return addNodes(left, negateNode(right));
  if (node.operator === "*") return multiplyNodes(left, right);
  if (node.operator === "/") {
    if (left.kind === "number" && Math.abs(left.value) < 1e-14) return numberNode(0);
    if (right.kind === "number") {
      if (Math.abs(right.value - 1) < 1e-12) return left;
      if (left.kind === "number") return numberNode(left.value / right.value);
    }
    return { kind: "binary", operator: "/", left, right };
  }
  if (right.kind === "number") {
    if (Math.abs(right.value) < 1e-12) return numberNode(1);
    if (Math.abs(right.value - 1) < 1e-12) return left;
    if (left.kind === "number") return numberNode(left.value ** right.value);
  }
  return { kind: "binary", operator: "^", left, right };
}

function isConstant(node: ExpressionNode): boolean {
  if (node.kind === "variable") return false;
  if (node.kind === "number" || node.kind === "constant") return true;
  if (node.kind === "unary") return isConstant(node.operand);
  if (node.kind === "function") return isConstant(node.argument);
  return isConstant(node.left) && isConstant(node.right);
}

function linearCoefficients(node: ExpressionNode): { slope: number; intercept: number } | null {
  const simplified = simplify(node);
  if (isConstant(simplified)) return { slope: 0, intercept: evaluateExpression(simplified, 0) };
  if (simplified.kind === "variable") return { slope: 1, intercept: 0 };
  if (simplified.kind === "unary") {
    const operand = linearCoefficients(simplified.operand);
    return operand ? { slope: -operand.slope, intercept: -operand.intercept } : null;
  }
  if (simplified.kind !== "binary") return null;
  const left = linearCoefficients(simplified.left);
  const right = linearCoefficients(simplified.right);
  if (!left || !right) return null;
  if (simplified.operator === "+" || simplified.operator === "-") {
    const sign = simplified.operator === "+" ? 1 : -1;
    return { slope: left.slope + sign * right.slope, intercept: left.intercept + sign * right.intercept };
  }
  if (simplified.operator === "*") {
    if (left.slope === 0) return { slope: left.intercept * right.slope, intercept: left.intercept * right.intercept };
    if (right.slope === 0) return { slope: right.intercept * left.slope, intercept: right.intercept * left.intercept };
  }
  if (simplified.operator === "/" && right.slope === 0 && right.intercept !== 0) {
    return { slope: left.slope / right.intercept, intercept: left.intercept / right.intercept };
  }
  return null;
}

function integrateExpression(node: ExpressionNode): ExpressionNode | null {
  const simplified = simplify(node);
  if (isConstant(simplified)) return multiplyNodes(simplified, variableNode());
  if (simplified.kind === "variable") {
    return multiplyNodes(numberNode(0.5), { kind: "binary", operator: "^", left: variableNode(), right: numberNode(2) });
  }
  if (simplified.kind === "unary") {
    const primitive = integrateExpression(simplified.operand);
    return primitive ? negateNode(primitive) : null;
  }
  if (simplified.kind === "binary") {
    if (simplified.operator === "+" || simplified.operator === "-") {
      const left = integrateExpression(simplified.left);
      const right = integrateExpression(simplified.right);
      if (!left || !right) return null;
      return simplify({ kind: "binary", operator: simplified.operator, left, right });
    }
    if (simplified.operator === "*") {
      if (isConstant(simplified.left)) {
        const primitive = integrateExpression(simplified.right);
        return primitive ? multiplyNodes(simplified.left, primitive) : null;
      }
      if (isConstant(simplified.right)) {
        const primitive = integrateExpression(simplified.left);
        return primitive ? multiplyNodes(simplified.right, primitive) : null;
      }
      return null;
    }
    if (simplified.operator === "/" && isConstant(simplified.right)) {
      const denominator = evaluateExpression(simplified.right, 0);
      const primitive = integrateExpression(simplified.left);
      return primitive && denominator !== 0 ? multiplyNodes(numberNode(1 / denominator), primitive) : null;
    }
    if (simplified.operator === "^") {
      if (!isConstant(simplified.right)) return null;
      const exponent = evaluateExpression(simplified.right, 0);
      const linear = linearCoefficients(simplified.left);
      if (!linear || Math.abs(linear.slope) < 1e-12) return null;
      if (Math.abs(exponent + 1) < 1e-12) {
        return multiplyNodes(numberNode(1 / linear.slope), functionNode("ln", functionNode("abs", simplified.left)));
      }
      return multiplyNodes(
        numberNode(1 / (linear.slope * (exponent + 1))),
        { kind: "binary", operator: "^", left: simplified.left, right: numberNode(exponent + 1) },
      );
    }
    return null;
  }

  if (simplified.kind === "function") {
    const linear = linearCoefficients(simplified.argument);
    if (!linear || Math.abs(linear.slope) < 1e-12) return null;
    const scale = linear.slope;
    if (simplified.name === "sin") return multiplyNodes(numberNode(-1 / scale), functionNode("cos", simplified.argument));
    if (simplified.name === "cos") return multiplyNodes(numberNode(1 / scale), functionNode("sin", simplified.argument));
    if (simplified.name === "exp") return multiplyNodes(numberNode(1 / scale), functionNode("exp", simplified.argument));
    if (simplified.name === "sqrt") {
      return multiplyNodes(
        numberNode(2 / (3 * scale)),
        { kind: "binary", operator: "^", left: simplified.argument, right: numberNode(1.5) },
      );
    }
    if (simplified.name === "tan") {
      return multiplyNodes(numberNode(-1 / scale), functionNode("ln", functionNode("abs", functionNode("cos", simplified.argument))));
    }
    if (simplified.name === "abs") {
      return multiplyNodes(numberNode(1 / (2 * scale)), simplified.argument, functionNode("abs", simplified.argument));
    }
    if (simplified.name === "ln" || simplified.name === "log") {
      return multiplyNodes(
        numberNode(1 / scale),
        addNodes(
          multiplyNodes(simplified.argument, functionNode("ln", simplified.argument)),
          negateNode(simplified.argument),
        ),
      );
    }
    if (simplified.name === "asin") {
      return multiplyNodes(
        numberNode(1 / scale),
        addNodes(
          multiplyNodes(simplified.argument, functionNode("asin", simplified.argument)),
          functionNode("sqrt", addNodes(numberNode(1), negateNode({ kind: "binary", operator: "^", left: simplified.argument, right: numberNode(2) }))),
        ),
      );
    }
    if (simplified.name === "acos") {
      return multiplyNodes(
        numberNode(1 / scale),
        addNodes(
          multiplyNodes(simplified.argument, functionNode("acos", simplified.argument)),
          negateNode(functionNode("sqrt", addNodes(numberNode(1), negateNode({ kind: "binary", operator: "^", left: simplified.argument, right: numberNode(2) })))),
        ),
      );
    }
    if (simplified.name === "atan") {
      return multiplyNodes(
        numberNode(1 / scale),
        addNodes(
          multiplyNodes(simplified.argument, functionNode("atan", simplified.argument)),
          multiplyNodes(numberNode(-0.5), functionNode("ln", addNodes(numberNode(1), { kind: "binary", operator: "^", left: simplified.argument, right: numberNode(2) }))),
        ),
      );
    }
  }
  return null;
}

function formatNumber(value: number): string {
  // Quatre chiffres significatifs suffisent à l’affichage (0.2666667 → 0.2667).
  const normalized = Math.abs(value) < 1e-12 ? 0 : Number(value.toPrecision(4));
  return String(normalized).replace("-", "−");
}

const SUPERSCRIPT_DIGITS: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻",
};

// Exposant entier en exposants Unicode (t⁴), sinon fraction simple ou décimal dans un <sup> (t<sup>5/2</sup>).
function formatExponent(exponent: number): string {
  if (Number.isInteger(exponent)) return String(exponent).replace(/[-0-9]/g, (digit) => SUPERSCRIPT_DIGITS[digit] ?? digit);
  for (let denominator = 2; denominator <= 6; denominator += 1) {
    const numerator = exponent * denominator;
    if (Math.abs(numerator - Math.round(numerator)) < 1e-9) {
      return `<sup>${String(Math.round(numerator)).replace("-", "−")}/${denominator}</sup>`;
    }
  }
  return `<sup>${formatNumber(exponent)}</sup>`;
}

function precedence(node: ExpressionNode): number {
  if (node.kind === "binary") {
    if (node.operator === "+" || node.operator === "-") return 1;
    if (node.operator === "*" || node.operator === "/") return 2;
    return 4;
  }
  if (node.kind === "unary") return 3;
  return 5;
}

function negativeTerm(node: ExpressionNode): { negative: boolean; absolute: ExpressionNode } {
  if (node.kind === "number" && node.value < 0) return { negative: true, absolute: numberNode(-node.value) };
  if (node.kind === "unary") return { negative: true, absolute: node.operand };
  if (node.kind === "binary" && node.operator === "*" && node.left.kind === "number" && node.left.value < 0) {
    return { negative: true, absolute: multiplyNodes(numberNode(-node.left.value), node.right) };
  }
  return { negative: false, absolute: node };
}

function formatExpression(node: ExpressionNode, parentPrecedence = 0): string {
  const simplified = simplify(node);
  if (simplified.kind === "number") return formatNumber(simplified.value);
  if (simplified.kind === "constant") return simplified.name === "pi" ? "π" : "e";
  if (simplified.kind === "variable") return "t";
  if (simplified.kind === "unary") {
    const text = `−${formatExpression(simplified.operand, precedence(simplified))}`;
    return precedence(simplified) < parentPrecedence ? `(${text})` : text;
  }
  if (simplified.kind === "function") {
    const argument = formatExpression(simplified.argument);
    if (simplified.name === "sqrt") return `√(${argument})`;
    if (simplified.name === "abs") return `|${argument}|`;
    return `${simplified.name === "log" ? "ln" : simplified.name}(${argument})`;
  }

  if (simplified.operator === "+" || simplified.operator === "-") {
    const terms: ExpressionNode[] = [];
    const collect = (term: ExpressionNode) => {
      if (term.kind === "binary" && term.operator === "+") {
        collect(term.left);
        collect(term.right);
      } else terms.push(term);
    };
    collect(simplified);
    const text = terms.map((term, index) => {
      const signed = negativeTerm(term);
      const body = formatExpression(signed.absolute, 1);
      if (index === 0) return signed.negative ? `−${body}` : body;
      return `${signed.negative ? " − " : " + "}${body}`;
    }).join("");
    return parentPrecedence > 1 ? `(${text})` : text;
  }

  if (simplified.operator === "*") {
    const left = formatExpression(simplified.left, 2);
    const right = formatExpression(simplified.right, 2);
    const compact = simplified.left.kind === "number" || simplified.left.kind === "constant";
    const separator = !compact ? " · " : simplify(simplified.right).kind === "function" ? " " : "";
    const text = `${left}${separator}${right}`;
    return parentPrecedence > 2 ? `(${text})` : text;
  }

  if (simplified.operator === "/") {
    const text = `${formatExpression(simplified.left, 2)} / ${formatExpression(simplified.right, 3)}`;
    return parentPrecedence > 2 ? `(${text})` : text;
  }

  const exponent = simplified.right.kind === "number" ? simplified.right.value : null;
  const exponentText = exponent !== null ? formatExponent(exponent) : `<sup>${formatExpression(simplified.right)}</sup>`;
  const text = `${formatExpression(simplified.left, 4)}${exponentText}`;
  return parentPrecedence > 4 ? `(${text})` : text;
}

export function compileAccelerationExpression(source: string): AccelerationFunction {
  const expression = parseExpression(source, PARSE_OPTIONS);
  return (time) => {
    if (!Number.isFinite(time)) throw new Error("Le temps doit être un nombre fini.");
    const value = evaluateExpression(expression, time);
    if (!Number.isFinite(value)) {
      throw new Error(`a(t) n’est pas définie à t = ${time.toFixed(2)} s.`);
    }
    if (Math.abs(value) > 1000) {
      throw new Error("La valeur de a(t) doit rester comprise entre −1000 et 1000 m/s².");
    }
    return value;
  };
}

export function deriveKinematicsEquations(
  source: string,
  x0: number,
  v0: number,
): SymbolicKinematicsEquations | null {
  const acceleration = simplify(parseExpression(source, PARSE_OPTIONS));
  const accelerationPrimitive = integrateExpression(acceleration);
  if (!accelerationPrimitive) return null;
  const velocity = simplify(addNodes(
    numberNode(v0),
    accelerationPrimitive,
    numberNode(-evaluateExpression(accelerationPrimitive, 0)),
  ));
  const velocityPrimitive = integrateExpression(velocity);
  if (!velocityPrimitive) return null;
  const position = simplify(addNodes(
    numberNode(x0),
    velocityPrimitive,
    numberNode(-evaluateExpression(velocityPrimitive, 0)),
  ));
  return {
    acceleration: `a(t) = ${formatExpression(acceleration)}`,
    velocity: `v(t) = ${formatExpression(velocity)}`,
    position: `x(t) = ${formatExpression(position)}`,
  };
}
