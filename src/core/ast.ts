/**
 * Small, dependency-free expression parser used to reason about the *shape*
 * of a problem so we can narrate real transformations. Nerdamer remains the
 * computational authority; this AST is only for structure and step display.
 */

export type Node =
  | { type: "num"; raw: string }
  | { type: "var"; name: string }
  | { type: "add"; terms: Node[] }
  | { type: "mul"; factors: Node[] }
  | { type: "div"; num: Node; den: Node }
  | { type: "pow"; base: Node; exp: Node }
  | { type: "neg"; arg: Node }
  | { type: "fn"; name: string; args: Node[] };

export const FUNCTIONS = new Set([
  "sin", "cos", "tan", "sec", "csc", "cot",
  "asin", "acos", "atan", "arcsin", "arccos", "arctan",
  "sinh", "cosh", "tanh", "sech", "csch", "coth",
  "asinh", "acosh", "atanh",
  "ln", "log", "exp", "sqrt", "cbrt", "abs", "floor", "ceil", "round", "sign",
  "min", "max", "gcd", "lcm", "mod", "binom", "factorial",
]);

type Token = { kind: "num" | "id" | "op" | "lp" | "rp" | "comma"; value: string; pos: number };

function tokenize(input: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const c = input[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const start = i;
      while (i < input.length && /[0-9.]/.test(input[i])) i++;
      // Scientific notation: 1e3 / 2.5e-4 (not the constant e)
      if ((input[i] === "e" || input[i] === "E") && /[0-9+\-]/.test(input[i + 1] ?? "")) {
        i++;
        if (input[i] === "+" || input[i] === "-") i++;
        while (i < input.length && /[0-9]/.test(input[i])) i++;
      }
      const raw = input.slice(start, i);
      if ((raw.match(/\./g) ?? []).length > 1 || raw === ".") {
        throw new Error(`Malformed number "${raw}"`);
      }
      out.push({ kind: "num", value: raw, pos: start });
      continue;
    }
    if (/[a-zA-Z]/.test(c)) {
      const start = i;
      while (i < input.length && /[a-zA-Z]/.test(input[i])) i++;
      const word = input.slice(start, i);
      const lower = word.toLowerCase();
      let lookahead = i;
      while (lookahead < input.length && /\s/.test(input[lookahead])) lookahead++;
      const isCall = input[lookahead] === "(";
      const KEEP = new Set([
        "pi", "e", "i", "infinity",
        "theta", "alpha", "beta", "lambda", "mu", "sigma", "omega", "delta",
      ]);
      if ((isCall && FUNCTIONS.has(lower)) || KEEP.has(lower) || word.length === 1) {
        out.push({ kind: "id", value: word, pos: start });
      } else {
        // School notation: 6xy and 2ab mean 6*x*y and 2*a*b. Split the run
        // of letters into individual variables unless it is a known name.
        for (let k = 0; k < word.length; k++) {
          out.push({ kind: "id", value: word[k], pos: start + k });
        }
      }
      continue;
    }
    if (c === "(" || c === "[") {
      out.push({ kind: "lp", value: c, pos: i++ });
      continue;
    }
    if (c === ")" || c === "]") {
      out.push({ kind: "rp", value: c, pos: i++ });
      continue;
    }
    if (c === ",") {
      out.push({ kind: "comma", value: c, pos: i++ });
      continue;
    }
    if (c === "*" && input[i + 1] === "*") {
      out.push({ kind: "op", value: "^", pos: i });
      i += 2;
      continue;
    }
    if ("+-*/^!".includes(c)) {
      out.push({ kind: "op", value: c, pos: i++ });
      continue;
    }
    throw new Error(`Unexpected character "${c}" at position ${i + 1}`);
  }
  return out;
}

class Parser {
  private tokens: Token[];
  private pos = 0;

  constructor(input: string) {
    this.tokens = tokenize(input);
  }

  parse(): Node {
    if (this.tokens.length === 0) throw new Error("Enter an expression first");
    const node = this.parseAdd();
    if (!this.atEnd()) {
      throw new Error(`Unexpected "${this.peek()?.value ?? "input"}"`);
    }
    return node;
  }

  private atEnd() {
    return this.pos >= this.tokens.length;
  }
  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }
  private next(): Token | undefined {
    return this.tokens[this.pos++];
  }
  private isOp(value: string): boolean {
    const t = this.peek();
    return t?.kind === "op" && t.value === value;
  }
  private eatOp(value: string): boolean {
    if (this.isOp(value)) {
      this.pos++;
      return true;
    }
    return false;
  }

  private parseAdd(): Node {
    const first = this.parseMul();
    const terms: Node[] = [first];
    for (;;) {
      if (this.eatOp("+")) {
        terms.push(this.parseMul());
      } else if (this.eatOp("-")) {
        terms.push({ type: "neg", arg: this.parseMul() });
      } else break;
    }
    return terms.length === 1 ? first : { type: "add", terms };
  }

  private startsImplicitFactor(): boolean {
    const t = this.peek();
    if (!t) return false;
    return t.kind === "num" || t.kind === "id" || t.kind === "lp";
  }

  private parseMul(): Node {
    const factors: Node[] = [this.parseUnary()];
    for (;;) {
      if (this.eatOp("*")) {
        factors.push(this.parseUnary());
      } else if (this.eatOp("/")) {
        const rhs = this.parseUnary();
        if (factors.length === 1) {
          factors[0] = { type: "div", num: factors[0], den: rhs };
        } else {
          // a*b/c parses as (a*b)/c
          const left: Node = factors.length === 2 ? factors[0] : { type: "mul", factors: [...factors] };
          factors.length = 0;
          factors.push({ type: "div", num: left, den: rhs });
        }
      } else if (this.startsImplicitFactor()) {
        // Implicit multiplication: 2x, 3(x+1), (x+1)(x-1), 2pi, ...
        factors.push(this.parseUnary());
      } else break;
    }
    return factors.length === 1 ? factors[0] : { type: "mul", factors };
  }

  private parseUnary(): Node {
    if (this.eatOp("+")) return this.parseUnary();
    if (this.eatOp("-")) return { type: "neg", arg: this.parseUnary() };
    return this.parsePower();
  }

  private parsePower(): Node {
    const base = this.parsePostfix();
    if (this.eatOp("^")) {
      // Right-associative, and the exponent may carry a unary sign.
      return { type: "pow", base, exp: this.parseUnary() };
    }
    return base;
  }

  private parsePostfix(): Node {
    let node = this.parsePrimary();
    while (this.eatOp("!")) {
      node = { type: "fn", name: "factorial", args: [node] };
    }
    return node;
  }

  private parsePrimary(): Node {
    const t = this.next();
    if (!t) throw new Error("Expected a number, variable or bracket");
    if (t.kind === "num") return { type: "num", raw: t.value };
    if (t.kind === "lp") {
      const node = this.parseAdd();
      const close = this.next();
      if (!close || close.kind !== "rp") throw new Error("Missing closing bracket");
      return node;
    }
    if (t.kind === "id") {
      const lower = t.value.toLowerCase();
      if (this.peek()?.kind === "lp") {
        this.next(); // (
        const args: Node[] = [];
        if (this.peek()?.kind !== "rp") {
          args.push(this.parseAdd());
          while (this.peek()?.kind === "comma") {
            this.next();
            args.push(this.parseAdd());
          }
        }
        const close = this.next();
        if (!close || close.kind !== "rp") throw new Error(`Missing ")" after ${t.value}(`);
        return { type: "fn", name: lower, args };
      }
      if (lower === "pi" || lower === "e" || lower === "i") {
        return { type: "var", name: lower };
      }
      return { type: "var", name: t.value };
    }
    throw new Error(`Unexpected "${t.value}"`);
  }
}

export function parseExpr(input: string): Node {
  return new Parser(input.trim()).parse();
}

export interface ParsedEquation {
  lhs: Node;
  rhs: Node;
  op: "=" | "<" | ">" | "<=" | ">=";
  lhsText: string;
  rhsText: string;
}

/** Splits on top-level separators, respecting brackets and function calls. */
export function splitTopLevel(input: string, separator = ","): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") depth--;
    else if (depth === 0 && input.startsWith(separator, i)) {
      out.push(input.slice(start, i).trim());
      start = i + separator.length;
      i += separator.length - 1;
    }
  }
  out.push(input.slice(start).trim());
  return out.filter(Boolean);
}

export function parseEquation(input: string): ParsedEquation {
  const s = input.trim();
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (depth === 0) {
      const two = s.slice(i, i + 2);
      if (two === "<=" || two === ">=") {
        return {
          lhs: parseExpr(s.slice(0, i)),
          rhs: parseExpr(s.slice(i + 2)),
          op: two,
          lhsText: s.slice(0, i),
          rhsText: s.slice(i + 2),
        };
      }
      if (two === "!=") throw new Error("Use = for equations; ≠ is not supported yet");
      if (c === "=") {
        return {
          lhs: parseExpr(s.slice(0, i)),
          rhs: parseExpr(s.slice(i + 1)),
          op: "=",
          lhsText: s.slice(0, i),
          rhsText: s.slice(i + 1),
        };
      }
      if (c === "<" || c === ">") {
        return {
          lhs: parseExpr(s.slice(0, i)),
          rhs: parseExpr(s.slice(i + 1)),
          op: c,
          lhsText: s.slice(0, i),
          rhsText: s.slice(i + 1),
        };
      }
    }
  }
  throw new Error("Expected an equation such as 2x + 5 = 17");
}

export function hasTopLevel(input: string, chars: string): boolean {
  let depth = 0;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (depth === 0 && chars.includes(c)) {
      // Ignore signs that are part of an exponent or scientific notation.
      if ((c === "+" || c === "-") && /[eE]/.test(input[i - 1] ?? "")) continue;
      return true;
    }
  }
  return false;
}

export function isNumberNode(n: Node): n is Extract<Node, { type: "num" }> {
  return n.type === "num";
}
export function num(raw: string | number): Node {
  return { type: "num", raw: String(raw) };
}
export function isZero(n: Node): boolean {
  return n.type === "num" && Number(n.raw) === 0;
}
export function isOne(n: Node): boolean {
  return n.type === "num" && Number(n.raw) === 1;
}

export function containsVar(node: Node, name: string): boolean {
  switch (node.type) {
    case "var":
      return node.name === name;
    case "num":
      return false;
    case "add":
      return node.terms.some((t) => containsVar(t, name));
    case "mul":
      return node.factors.some((f) => containsVar(f, name));
    case "div":
      return containsVar(node.num, name) || containsVar(node.den, name);
    case "pow":
      return containsVar(node.base, name) || containsVar(node.exp, name);
    case "neg":
      return containsVar(node.arg, name);
    case "fn":
      return node.args.some((a) => containsVar(a, name));
  }
}

export function freeVars(node: Node, out = new Set<string>()): Set<string> {
  switch (node.type) {
    case "var":
      if (node.name !== "pi" && node.name !== "e" && node.name !== "i") out.add(node.name);
      break;
    case "num":
      break;
    case "add":
      node.terms.forEach((t) => freeVars(t, out));
      break;
    case "mul":
      node.factors.forEach((f) => freeVars(f, out));
      break;
    case "div":
      freeVars(node.num, out);
      freeVars(node.den, out);
      break;
    case "pow":
      freeVars(node.base, out);
      freeVars(node.exp, out);
      break;
    case "neg":
      freeVars(node.arg, out);
      break;
    case "fn":
      node.args.forEach((a) => freeVars(a, out));
      break;
  }
  return out;
}

/** Nerdamer notation. `ln` is Nerdamer's `log`; everything is explicit. */
export function nodeToString(node: Node): string {
  switch (node.type) {
    case "num":
      return node.raw;
    case "var":
      return node.name;
    case "add":
      return `(${node.terms.map(nodeToString).join("+")})`;
    case "mul":
      return `(${node.factors.map(nodeToString).join("*")})`;
    case "div":
      return `((${nodeToString(node.num)})/(${nodeToString(node.den)}))`;
    case "pow":
      return `((${nodeToString(node.base)})^(${nodeToString(node.exp)}))`;
    case "neg":
      return `(-(${nodeToString(node.arg)}))`;
    case "fn": {
      const name = node.name === "ln" ? "log" : node.name;
      return `${name}(${node.args.map(nodeToString).join(",")})`;
    }
  }
}

/** Human-readable, mildly simplified form (not LaTeX). */
export function nodeToText(node: Node): string {
  return nodeToString(node)
    .replace(/\(\(([^()]+)\)\)/g, "$1")
    .replace(/\*/g, "·")
    .replace(/\s+/g, "");
}

/** Structural equality after parsing; intentionally conservative. */
export function sameNode(a: Node, b: Node): boolean {
  return nodeToString(a) === nodeToString(b);
}

/** Takes a derivative-shaped node and neutralises trivial +, *, ^ wrappers. */
export function flattenAdd(node: Node): Node[] {
  if (node.type === "add") return node.terms.flatMap(flattenAdd);
  return [node];
}
export function flattenMul(node: Node): Node[] {
  if (node.type === "mul") return node.factors.flatMap(flattenMul);
  return [node];
}
