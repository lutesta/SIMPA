// Analyse syntaxique d’expressions saisies par les étudiants (a(t) = …, f(x) = …).
// Grammaire volontairement réduite : nombres, une variable, e et pi, + − * / ^, parenthèses
// et quelques fonctions usuelles. Aucun eval : le texte saisi n’est jamais exécuté.

export type ExpressionNode =
  | { kind: "number"; value: number }
  | { kind: "variable" }
  | { kind: "constant"; name: "e" | "pi"; value: number }
  | { kind: "unary"; operator: "-"; operand: ExpressionNode }
  | { kind: "binary"; operator: "+" | "-" | "*" | "/" | "^"; left: ExpressionNode; right: ExpressionNode }
  | { kind: "function"; name: string; argument: ExpressionNode };

export interface ParseOptions {
  /** Nom de la variable (`t` pour a(t), `x` pour f(x)). */
  variable: string;
  /** Message affiché si le champ est vide. */
  emptyMessage: string;
}

interface Token {
  type: "number" | "identifier" | "operator" | "eof";
  value: string;
  position: number;
}

export const EXPRESSION_FUNCTIONS: Record<string, (value: number) => number> = {
  abs: Math.abs,
  acos: Math.acos,
  asin: Math.asin,
  atan: Math.atan,
  cos: Math.cos,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log,
  sin: Math.sin,
  sqrt: Math.sqrt,
  tan: Math.tan,
};

const constants: Record<string, number> = {
  e: Math.E,
  pi: Math.PI,
};

class ExpressionParser {
  private index = 0;

  constructor(private readonly tokens: Token[], private readonly variable: string) {}

  parse(): ExpressionNode {
    const expression = this.parseAddition();
    const remaining = this.current();
    if (remaining.type !== "eof") {
      throw new Error(`Élément inattendu « ${remaining.value} » à la position ${remaining.position + 1}.`);
    }
    return expression;
  }

  private parseAddition(): ExpressionNode {
    let left = this.parseMultiplication();
    while (this.matches("+") || this.matches("-")) {
      const operator = this.advance().value;
      const right = this.parseMultiplication();
      left = { kind: "binary", operator: operator as "+" | "-", left, right };
    }
    return left;
  }

  private parseMultiplication(): ExpressionNode {
    let left = this.parseUnary();
    while (this.matches("*") || this.matches("/")) {
      const operator = this.advance().value;
      const right = this.parseUnary();
      left = { kind: "binary", operator: operator as "*" | "/", left, right };
    }
    return left;
  }

  private parseUnary(): ExpressionNode {
    if (this.matches("+") || this.matches("-")) {
      const operator = this.advance().value;
      const value = this.parseUnary();
      return operator === "+" ? value : { kind: "unary", operator: "-", operand: value };
    }
    return this.parsePower();
  }

  private parsePower(): ExpressionNode {
    const base = this.parsePrimary();
    if (!this.matches("^")) return base;
    this.advance();
    const exponent = this.parseUnary();
    return { kind: "binary", operator: "^", left: base, right: exponent };
  }

  private parsePrimary(): ExpressionNode {
    const token = this.advance();
    if (token.type === "number") {
      const value = Number(token.value);
      return { kind: "number", value };
    }

    if (token.type === "identifier") {
      if (token.value === this.variable) return { kind: "variable" };
      if (token.value in constants) {
        const value = constants[token.value] ?? 0;
        return { kind: "constant", name: token.value as "e" | "pi", value };
      }

      const mathFunction = EXPRESSION_FUNCTIONS[token.value];
      if (!mathFunction) throw new Error(`Nom inconnu « ${token.value} ».`);
      this.expect("(");
      const argument = this.parseAddition();
      this.expect(")");
      return { kind: "function", name: token.value, argument };
    }

    if (token.value === "(") {
      const value = this.parseAddition();
      this.expect(")");
      return value;
    }

    throw new Error(`Expression incomplète à la position ${token.position + 1}.`);
  }

  private current(): Token {
    return this.tokens[this.index] ?? { type: "eof", value: "", position: 0 };
  }

  private matches(value: string): boolean {
    return this.current().value === value;
  }

  private advance(): Token {
    const token = this.current();
    if (token.type !== "eof") this.index += 1;
    return token;
  }

  private expect(value: string): void {
    const token = this.advance();
    if (token.value !== value) {
      throw new Error(`« ${value} » attendu à la position ${token.position + 1}.`);
    }
  }
}

function tokenize(source: string, emptyMessage: string): Token[] {
  const normalized = source
    .trim()
    .toLowerCase()
    .replace(/math\./g, "")
    .replace(/π/g, "pi")
    .replace(/[−–—]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/(\d),(\d)/g, "$1.$2");
  const tokens: Token[] = [];
  let position = 0;

  while (position < normalized.length) {
    const remaining = normalized.slice(position);
    const whitespace = remaining.match(/^\s+/)?.[0];
    if (whitespace) {
      position += whitespace.length;
      continue;
    }

    const number = remaining.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i)?.[0];
    if (number) {
      tokens.push({ type: "number", value: number, position });
      position += number.length;
      continue;
    }

    const identifier = remaining.match(/^[a-z_][a-z0-9_]*/i)?.[0];
    if (identifier) {
      tokens.push({ type: "identifier", value: identifier, position });
      position += identifier.length;
      continue;
    }

    const character = normalized[position] ?? "";
    if ("+-*/^()".includes(character)) {
      tokens.push({ type: "operator", value: character, position });
      position += 1;
      continue;
    }

    throw new Error(`Caractère non reconnu « ${character} » à la position ${position + 1}.`);
  }

  if (tokens.length === 0) throw new Error(emptyMessage);
  tokens.push({ type: "eof", value: "", position: normalized.length });
  return tokens;
}

/** Analyse le texte saisi ; lève une erreur en français, avec la position, s’il est invalide. */
export function parseExpression(source: string, options: ParseOptions): ExpressionNode {
  return new ExpressionParser(tokenize(source, options.emptyMessage), options.variable).parse();
}

/** Valeur de l’expression pour une valeur de la variable (NaN ou ±∞ hors du domaine). */
export function evaluateExpression(node: ExpressionNode, variable: number): number {
  switch (node.kind) {
    case "number":
    case "constant":
      return node.value;
    case "variable":
      return variable;
    case "unary":
      return -evaluateExpression(node.operand, variable);
    case "binary": {
      const left = evaluateExpression(node.left, variable);
      const right = evaluateExpression(node.right, variable);
      if (node.operator === "+") return left + right;
      if (node.operator === "-") return left - right;
      if (node.operator === "*") return left * right;
      if (node.operator === "/") return left / right;
      return left ** right;
    }
    case "function": {
      const mathFunction = EXPRESSION_FUNCTIONS[node.name];
      if (!mathFunction) throw new Error(`Nom inconnu « ${node.name} ».`);
      return mathFunction(evaluateExpression(node.argument, variable));
    }
  }
}
