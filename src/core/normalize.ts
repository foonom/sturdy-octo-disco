const SUPERSCRIPTS: Record<string, string> = {
  "⁰": "^0", "¹": "^1", "²": "^2", "³": "^3", "⁴": "^4",
  "⁵": "^5", "⁶": "^6", "⁷": "^7", "⁸": "^8", "⁹": "^9",
  "⁻": "^-", "⁺": "^+",
};

const GREEK: Record<string, string> = {
  "π": "pi", "∞": "Infinity", "θ": "theta", "α": "alpha", "β": "beta", "λ": "lambda",
  "μ": "mu", "σ": "sigma", "ω": "omega", "Δ": "Delta",
};

function readGroup(src: string, start: number): { body: string; end: number } {
  if (src[start] !== "{") throw new Error("Expected a brace group");
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return { body: src.slice(start + 1, i), end: i + 1 };
    }
  }
  throw new Error("Unclosed brace");
}

/** Replaces \frac{a}{b} and \sqrt[n]{a} recursively. */
function expandLatexStructures(input: string): string {
  let s = input;
  for (let guard = 0; guard < 200; guard++) {
    const frac = s.indexOf("\\frac");
    const sqrt = s.indexOf("\\sqrt");
    if (frac === -1 && sqrt === -1) break;
    if (frac !== -1 && (sqrt === -1 || frac < sqrt)) {
      const aStart = s.indexOf("{", frac);
      const a = readGroup(s, aStart);
      const bStart = s.indexOf("{", a.end);
      const b = readGroup(s, bStart);
      s = s.slice(0, frac) + `((${expandLatexStructures(a.body)})/(${expandLatexStructures(b.body)}))` + s.slice(b.end);
    } else {
      let cursor = sqrt + 5;
      let index = "";
      if (s[cursor] === "[") {
        const close = s.indexOf("]", cursor);
        index = s.slice(cursor + 1, close);
        cursor = close + 1;
      }
      const bodyStart = s.indexOf("{", cursor);
      const body = readGroup(s, bodyStart);
      const inner = expandLatexStructures(body.body);
      s = s.slice(0, sqrt) + (index ? `((${inner})^(1/(${index})))` : `sqrt(${inner})`) + s.slice(body.end);
    }
  }
  return s;
}

const LATEX_SYMBOLS: [RegExp, string][] = [
  [/\\left|\\right|\\displaystyle|\\,|\\!|\\;|\\:/g, ""],
  [/\\cdot|\\times/g, "*"],
  [/\\div/g, "/"],
  [/\\pi/g, "pi"],
  [/\\infty/g, "Infinity"],
  [/\\le(q)?/g, "<="],
  [/\\ge(q)?/g, ">="],
  [/\\ne(q)?/g, "!="],
  [/\\sqrt/g, "sqrt"],
  [/\\ln/g, "ln"],
  [/\\log/g, "log"],
  [/\\sin/g, "sin"], [/\\cos/g, "cos"], [/\\tan/g, "tan"],
  [/\\sec/g, "sec"], [/\\csc/g, "csc"], [/\\cot/g, "cot"],
  [/\\arcsin/g, "asin"], [/\\arccos/g, "acos"], [/\\arctan/g, "atan"],
  [/\\sinh/g, "sinh"], [/\\cosh/g, "cosh"], [/\\tanh/g, "tanh"],
  [/\\exp/g, "exp"],
  [/\\operatorname\{([^}]*)\}/g, "$1"],
  [/\\text\{([^}]*)\}/g, "$1"],
  [/\\begin\{pmatrix\}|\\end\{pmatrix\}/g, ""],
  [/\\begin\{bmatrix\}|\\end\{bmatrix\}/g, ""],
];

/** Unicode/LaTeX → plain notation understood by our parser and Nerdamer. */
export function normalizeMath(input: string): string {
  let s = expandLatexStructures(input.trim());
  for (const [pattern, replacement] of LATEX_SYMBOLS) {
    s = s.replace(pattern, replacement);
  }
  s = s.replace(/[−–—]/g, "-")
    .replace(/[×·⋅]/g, "*")
    .replace(/÷/g, "/")
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/≠/g, "!=")
    .replace(/√/g, "sqrt")
    .replace(/∛/g, "cbrt");
  for (const [sup, repl] of Object.entries(SUPERSCRIPTS)) {
    s = s.replaceAll(sup, repl);
  }
  for (const [greek, repl] of Object.entries(GREEK)) {
    s = s.replaceAll(greek, repl);
  }
  s = s.replace(/\{/g, "(").replace(/\}/g, ")");
  s = s.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
  return s;
}

export const COMMANDS = [
  "solve", "simplify", "expand", "factor", "diff", "differentiate", "integrate",
  "limit", "taylor", "laplace", "ilaplace", "det", "determinant", "inverse",
  "rref", "rank", "eigen", "eigenvalues", "gcd", "lcm", "modinv", "pfactor",
  "isprime", "crt", "dot", "cross", "norm", "stats", "mean", "median",
  "binomial", "normal", "normalcdf", "binom", "newton", "ap", "gp", "complex",
  "complexpow", "polar", "ode", "dsolve", "impdiff", "partfrac", "div", "sum",
  "product", "plot", "ilaplace", "eigenvalues",
  "roots", "coeffs", "deg", "pythag", "trig", "percent",
] as const;

export function extractCall(input: string): { command: string; args: string } | undefined {
  const s = input.trim();
  const match = s.match(/^([a-zA-Z]+)\s*\(([\s\S]*)\)$/);
  if (match) {
    const command = match[1].toLowerCase();
    if ((COMMANDS as readonly string[]).includes(command)) {
      return { command, args: match[2].trim() };
    }
  }
  // Prefix form: "solve 2x + 5 = 17"
  const prefix = s.match(/^([a-zA-Z]+)\s+([\s\S]+)$/);
  if (prefix) {
    const command = prefix[1].toLowerCase();
    if ((COMMANDS as readonly string[]).includes(command)) {
      return { command, args: prefix[2].trim() };
    }
  }
  return undefined;
}

export function splitEquations(input: string): string[] {
  const byLine = input
    .split(/\n|;/)
    .map((s) => s.trim())
    .filter(Boolean);
  return byLine.length > 1 ? byLine : [input.trim()];
}

/** Finds the first variable in an expression, ignoring constants. */
export function inferVariable(input: string): string {
  const cleaned = input.replace(/\b(sin|cos|tan|log|ln|sqrt|exp|abs|pi|e)\b/g, " ");
  const matches = cleaned.match(/[a-zA-Z]/g);
  if (!matches) return "x";
  const counts = new Map<string, number>();
  for (const m of matches) counts.set(m, (counts.get(m) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
}
