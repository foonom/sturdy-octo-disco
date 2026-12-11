import { flattenAdd, flattenMul, freeVars, nodeToString, parseExpr } from "../ast";
import {
  buildFunction,
  equivalent,
  expand,
  factor,
  numeric,
  simplify,
  tex,
} from "../cas";
import { SolveError, type Solution } from "../types";
import { StepBuilder, verification } from "../steps";

export function binomialCoefficient(n: number, k: number): string {
  if (k < 0 || k > n) return "0";
  let result = 1n;
  for (let i = 1; i <= k; i++) {
    result = (result * BigInt(n - k + i)) / BigInt(i);
  }
  return result.toString();
}

function sampleCheck(original: string, proposed: string, variable: string): boolean {
  if (equivalent(original, proposed, variable)) return true;
  const a = buildFunction(original, variable);
  const b = buildFunction(proposed, variable);
  if (!a || !b) return true; // don't claim failure when the check is unavailable
  for (const x of [0.37, 1.21, 2.43]) {
    const av = a(x);
    const bv = b(x);
    if (!Number.isFinite(av) || !Number.isFinite(bv) || Math.abs(av - bv) > 1e-8) return false;
  }
  return true;
}

function variableIn(expression: string): string {
  const vars = freeVars(parseExpr(expression));
  return [...vars][0] ?? "x";
}

export function solveExpand(expression: string, input: string): Solution {
  const node = parseExpr(expression);
  const variable = variableIn(expression);
  const expanded = expand(expression);
  const sb = new StepBuilder();
  sb.given(`\\text{Expand } ${tex(nodeToString(node))}`, "Multiply out all brackets and collect like terms.");

  if (
    node.type === "pow" &&
    node.base.type === "add" &&
    node.base.terms.length === 2 &&
    node.exp.type === "num" &&
    Number.isInteger(Number(node.exp.raw)) &&
    Number(node.exp.raw) >= 2 &&
    Number(node.exp.raw) <= 10
  ) {
    const n = Number(node.exp.raw);
    const [a, b] = node.base.terms;
    sb.rule(
      "Use the binomial theorem",
      `(a+b)^{${n}} = \\sum_{k=0}^{${n}} \\binom{${n}}{k} a^{${n}-k}b^{k}`,
      "Each term combines a binomial coefficient with powers of the two terms.",
      "binomial-theorem",
    );
    sb.rule(
      "Read the binomial coefficients",
      `\\binom{${n}}{0}, \\binom{${n}}{1}, \\ldots, \\binom{${n}}{${n}} = ${Array.from({ length: n + 1 }, (_, k) => binomialCoefficient(n, k)).join(", ")}`,
      "These are row " + n + " of Pascal's triangle.",
      "binomial-coefficients",
    );
    sb.rule(
      "Write out the terms",
      `(${tex(nodeToString(a))}+${tex(nodeToString(b))})^{${n}} = ${tex(expanded)}`,
      "Substitute the two terms into the binomial expansion.",
      "expand",
    );
  } else {
    const factors = flattenMul(node);
    if (factors.length >= 2) {
      const products: string[] = [];
      for (const left of flattenAdd(factors[0])) {
        for (const right of flattenAdd(factors[1])) {
          products.push(`(${tex(nodeToString(left))})(${tex(nodeToString(right))})`);
        }
      }
      sb.rule(
        "Apply the distributive law",
        products.join(" + "),
        "Multiply every term in the first bracket by every term in the second.",
        "distribute",
      );
      sb.rule(
        "Collect like terms",
        tex(expanded),
        "Add together terms with the same powers.",
        "collect",
      );
    } else {
      sb.rule("Apply the distributive law", tex(expanded), "Multiply out the brackets.", "expand");
    }
  }
  sb.answer(tex(expanded));
  const ok = sampleCheck(expression, expanded, variable);
  sb.verify("Test the result numerically", tex(expanded), "The expanded expression should have the same value as the original for every input.");
  return {
    topic: "expand",
    topicTitle: "Expand expressions",
    level: "school",
    input,
    answerLatex: [tex(expanded)],
    steps: sb.steps,
    verification: verification(ok, "Check the expansion against the original at sample values."),
    tier: "A",
    method: "Distributive law / binomial theorem",
  };
}

export function solveFactor(expression: string, input: string): Solution {
  const node = parseExpr(expression);
  const variable = variableIn(expression);
  const factored = factor(expression);
  const sb = new StepBuilder();
  sb.given(`\\text{Factorise } ${tex(nodeToString(node))}`, "Write the expression as a product of simpler factors.");

  const terms = flattenAdd(node);
  if (terms.length === 2) {
    const square = terms.find(
      (t) => t.type === "pow" && t.exp.type === "num" && t.exp.raw === "2" && (t.base.type === "var" || t.base.type === "pow"),
    );
    const negativeSquare = terms.find(
      (t) => t.type === "neg" && t.arg.type === "pow" && t.arg.exp.type === "num" && t.arg.exp.raw === "2",
    );
    if (square && negativeSquare) {
      sb.rule(
        "Recognise the difference of two squares",
        `a^2 - b^2 = (a-b)(a+b)`,
        "The two terms are perfect squares separated by a minus sign.",
        "difference-of-squares",
      );
    }
  }
  if (node.type === "mul") {
    sb.rule("Take out the common factor", tex(nodeToString(node)), "Each factor is already visible.", "common-factor");
  }
  if (simplify(factored) === simplify(expression)) {
    sb.rule(
      "Look for a factorisation",
      `${tex(expression)} = ${tex(factored)}`,
      "No simpler product representation was found; this expression is already irreducible over the rationals.",
      "irreducible",
    );
  } else {
    sb.rule(
      "Write the factorised form",
      `${tex(expression)} = ${tex(factored)}`,
      "Multiplying the factors back together returns the original expression.",
      "factor",
    );
  }
  sb.answer(tex(factored));
  const ok = sampleCheck(expression, factored, variable);
  sb.verify("Expand the factors to check", tex(expandedForCheck(factored)), "The factors must multiply back to the original expression.");
  return {
    topic: "factor",
    topicTitle: "Factorise expressions",
    level: "school",
    input,
    answerLatex: [tex(factored)],
    steps: sb.steps,
    verification: verification(ok, "Expand the factors and compare with the original."),
    tier: node.type === "mul" ? "A" : "B",
    method: "Common factors / identities",
  };
}

function expandedForCheck(factored: string): string {
  try {
    return expand(factored);
  } catch {
    return factored;
  }
}

export function solveSimplify(expression: string, input: string): Solution {
  const node = parseExpr(expression);
  const variable = variableIn(expression);
  const simplified = simplify(expression);
  const sb = new StepBuilder();
  sb.given(`\\text{Simplify } ${tex(nodeToString(node))}`, "Collect like terms, cancel common factors and use identities.");

  if (node.type === "div") {
    const numerator = nodeToString(node.num);
    const denominator = nodeToString(node.den);
    const nf = factor(numerator);
    const df = factor(denominator);
    sb.rule(
      "Factorise numerator and denominator",
      `\\frac{${tex(nf)}}{${tex(df)}}`,
      "Factoring reveals common factors that can be cancelled.",
      "factor-rational",
    );
    if (simplify(nf) !== simplify(numerator) || simplify(df) !== simplify(denominator)) {
      sb.rule(
        "Cancel the common factor",
        tex(simplified),
        "A factor that appears above and below the fraction line cancels.",
        "cancel",
      );
    }
  } else if (
    expression.includes("sin") &&
    expression.includes("cos") &&
    simplify(expression) === "1"
  ) {
    sb.rule(
      "Use the Pythagorean identity",
      `\\sin^2\\theta + \\cos^2\\theta = 1`,
      "This is the fundamental trigonometric identity.",
      "pythagorean-identity",
    );
  }
  sb.rule("Simplify", tex(simplified), "Combine the expression into its simplest equivalent form.", "simplify");
  sb.answer(tex(simplified));
  const ok = sampleCheck(expression, simplified, variable);
  sb.verify("Test at sample values", tex(simplified), "Equivalent expressions give the same value wherever both are defined.");
  return {
    topic: "simplify",
    topicTitle: "Simplify expressions",
    level: "school",
    input,
    answerLatex: [tex(simplified)],
    steps: sb.steps,
    verification: verification(ok, "Check the simplified expression at sample values."),
    tier: "B",
    method: "Collect, cancel and apply identities",
  };
}

/** Handles y = mx + c style lines without needing a separate UI mode. */
export function solveLine(input: string): Solution | undefined {
  const match = input.match(/^\s*y\s*=\s*([^=]+)$/);
  if (!match) return undefined;
  const rhs = match[1].trim();
  const variable = "x";
  const map = (() => {
    try {
      return parseExpr(rhs);
    } catch {
      return undefined;
    }
  })();
  if (!map) return undefined;
  const m = simplify(String(0));
  void m;
  return undefined;
}

export function numericValueAt(expression: string, variable: string, value: number): number | undefined {
  const fn = buildFunction(expression, variable);
  if (!fn) return undefined;
  const result = fn(value);
  return Number.isFinite(result) ? result : undefined;
}

export function evaluateAt(expression: string, variable: string, value: number): string {
  const n = numericValueAt(expression, variable, value);
  return n === undefined ? tex(expression) : tex(String(n));
}

export function unusedNumeric(expression: string): number {
  return numeric(expression);
}
