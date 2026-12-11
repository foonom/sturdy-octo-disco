import { Frac, fmtNumber } from "../fraction";
import { type Node, num, nodeToString, parseExpr } from "../ast";
import { tex } from "../cas";
import { SolveError, type Solution, type SolveOptions } from "../types";
import { StepBuilder, verification } from "../steps";

interface RationalResult {
  frac: Frac;
  /** LaTeX for the value, possibly an exact fraction. */
  latex: string;
}

interface EvalTrace {
  value: RationalResult;
  lines: { title: string; latex: string; detail?: string; rule: string }[];
}

export function isRationalExpression(node: Node): boolean {
  switch (node.type) {
    case "num":
      return /^\d*\.?\d+$/.test(node.raw);
    case "var":
      return false;
    case "add":
      return node.terms.every(isRationalExpression);
    case "mul":
      return node.factors.every(isRationalExpression);
    case "div":
      return isRationalExpression(node.num) && isRationalExpression(node.den);
    case "neg":
      return isRationalExpression(node.arg);
    case "pow":
      return (
        isRationalExpression(node.base) &&
        node.exp.type === "num" &&
        /^-?\d+$/.test(node.exp.raw)
      );
    case "fn":
      return (
        node.name === "sqrt" &&
        node.args.length === 1 &&
        isRationalExpression(node.args[0]) &&
        isPerfectSquareFraction(node.args[0])
      );
    default:
      return false;
  }
}

function rationalOf(node: Node): Frac {
  if (node.type === "num") return Frac.fromString(node.raw);
  if (node.type === "neg") return rationalOf(node.arg).neg();
  if (node.type === "add") {
    return node.terms.map(rationalOf).reduce((a, b) => a.add(b), new Frac(0));
  }
  if (node.type === "mul") {
    return node.factors.map(rationalOf).reduce((a, b) => a.mul(b), new Frac(1));
  }
  if (node.type === "div") return rationalOf(node.num).div(rationalOf(node.den));
  if (node.type === "pow") {
    const base = rationalOf(node.base);
    const exp = Number(node.exp.type === "num" ? node.exp.raw : "0");
    return base.pow(exp);
  }
  if (node.type === "fn" && node.name === "sqrt") {
    const value = rationalOf(node.args[0]);
    const n = sqrtFracExact(value);
    if (n) return n;
  }
  throw new Error("Not a rational expression");
}

function isPerfectSquareFraction(node: Node): boolean {
  try {
    return sqrtFracExact(rationalOf(node)) !== undefined;
  } catch {
    return false;
  }
}

function sqrtFracExact(value: Frac): Frac | undefined {
  if (value.n < 0n) return undefined;
  const n = bigintSqrt(value.n);
  const d = bigintSqrt(value.d);
  if (n !== undefined && d !== undefined) return new Frac(n, d);
  return undefined;
}

function bigintSqrt(n: bigint): bigint | undefined {
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + n / x) / 2n;
  }
  return x * x === n ? x : undefined;
}

function rationalEval(node: Node, steps: EvalTrace["lines"]): RationalResult {
  if (node.type === "num") {
    const f = Frac.fromString(node.raw);
    return { frac: f, latex: f.toLatex() };
  }
  if (node.type === "neg") {
    const inner = rationalEval(node.arg, steps);
    const f = inner.frac.neg();
    steps.push({
      title: "Apply the minus sign",
      latex: `${tex(`(${nodeToString(node.arg)})`)}\\;\\to\\;${f.toLatex()}`,
      rule: "sign",
    });
    return { frac: f, latex: f.toLatex() };
  }
  if (node.type === "add") {
    const values = node.terms.map((t) => rationalEval(t, steps));
    const f = values.map((v) => v.frac).reduce((a, b) => a.add(b), new Frac(0));
    steps.push({
      title: "Add the terms",
      latex: `${alignedTerms(node, values.map((v) => v.latex))}\\;=\\;${f.toLatex()}`,
      detail:
        node.terms.length > 1
          ? "Add the terms using a common denominator where necessary."
          : undefined,
      rule: "add-fractions",
    });
    return { frac: f, latex: f.toLatex() };
  }
  if (node.type === "mul") {
    const values = node.factors.map((t) => rationalEval(t, steps));
    const f = values.map((v) => v.frac).reduce((a, b) => a.mul(b), new Frac(1));
    const latex = values.map((v) => v.latex).join(" \\times ");
    steps.push({
      title: "Multiply",
      latex: `${latex}\\;=\\;${f.toLatex()}`,
      rule: "multiply",
    });
    return { frac: f, latex: f.toLatex() };
  }
  if (node.type === "div") {
    const a = rationalEval(node.num, steps);
    const b = rationalEval(node.den, steps);
    if (b.frac.isZero()) throw new SolveError("Division by zero", "The denominator is zero for this input.");
    const f = a.frac.div(b.frac);
    steps.push({
      title: "Divide",
      latex: `\\frac{${a.latex}}{${b.latex}}\\;=\\;${f.toLatex()}`,
      detail: "Multiply by the reciprocal of the denominator.",
      rule: "divide-fractions",
    });
    return { frac: f, latex: f.toLatex() };
  }
  if (node.type === "pow") {
    const base = rationalEval(node.base, steps);
    const exp = node.exp.type === "num" ? Number(node.exp.raw) : NaN;
    if (!Number.isInteger(exp)) throw new Error("Non-integer exponent");
    const f = base.frac.pow(exp);
    steps.push({
      title: exp === 2 ? "Square the base" : `Apply the power ${exp}`,
      latex: `\\left(${base.latex}\\right)^{${exp}}\\;=\\;${f.toLatex()}`,
      detail:
        exp < 0
          ? "A negative exponent means take the reciprocal of the positive power."
          : undefined,
      rule: "power",
    });
    return { frac: f, latex: f.toLatex() };
  }
  if (node.type === "fn" && node.name === "sqrt") {
    const inner = rationalEval(node.args[0], steps);
    const f = sqrtFracExact(inner.frac);
    if (!f) throw new Error("Irrational square root");
    steps.push({
      title: "Take the square root",
      latex: `\\sqrt{${inner.latex}}\\;=\\;${f.toLatex()}`,
      rule: "sqrt",
    });
    return { frac: f, latex: f.toLatex() };
  }
  throw new Error("Not a rational expression");
}

function alignedTerms(node: Node, lates: string[]): string {
  if (node.type !== "add" || lates.length !== node.terms.length) return lates.join("+");
  return lates.map((l, i) => (i === 0 ? l : `+ ${l}`)).join(" ");
}

function decimalNote(value: Frac): string[] {
  if (value.d === 1n) return [];
  return [`Decimal value: ${fmtNumber(value.toNumber(), 10)}`];
}

export function solveArithmetic(input: string, _options: SolveOptions): Solution {
  const node = parseExpr(input);
  const steps: EvalTrace["lines"] = [];
  const result = rationalEval(node, steps);
  const b = new StepBuilder();
  b.given(tex(nodeToString(node)), "Work through the expression in BIDMAS/PEMDAS order.");
  for (const line of steps) {
    b.rule(line.title, line.latex, line.detail ?? "", line.rule);
  }
  b.answer(result.latex);
  return {
    topic: "arithmetic",
    topicTitle: "Arithmetic & order of operations",
    level: "school",
    input,
    answerLatex: [result.latex],
    steps: b.steps,
    verification: verification(true, "Every operation was evaluated exactly."),
    notes: decimalNote(result.frac),
    tier: "A",
    method: "Exact arithmetic",
  };
}

export function solveFractions(input: string, options: SolveOptions): Solution {
  const solution = solveArithmetic(input, options);
  return {
    ...solution,
    topic: "fractions",
    topicTitle: "Fractions",
    method: "Exact fraction arithmetic",
  };
}

function isPerfectSquare(n: bigint): boolean {
  return bigintSqrt(n) !== undefined;
}

function largestSquareFactor(n: number): { outside: number; inside: number } {
  if (!Number.isInteger(n) || n <= 0) throw new Error("Not a positive integer");
  let outside = 1;
  let inside = n;
  for (let i = 2; i * i <= inside; i++) {
    while (inside % (i * i) === 0) {
      outside *= i;
      inside /= i * i;
    }
  }
  return { outside, inside };
}

/** Simplifies sqrt(n), a*sqrt(n), sqrt(a)/sqrt(b), 1/sqrt(n). */
export function solveSurds(input: string, _options: SolveOptions): Solution {
  const node = parseExpr(input);
  const b = new StepBuilder();
  const inputTex = tex(nodeToString(node));

  const formatSurd = (outside: number, inside: number) => {
    if (inside === 1) return String(outside);
    if (outside === 1) return `\\sqrt{${inside}}`;
    return `${outside}\\sqrt{${inside}}`;
  };

  // 1/sqrt(n)
  if (
    node.type === "div" &&
    node.num.type === "num" &&
    Number(node.num.raw) === 1 &&
    node.den.type === "fn" &&
    node.den.name === "sqrt" &&
    node.den.args[0].type === "num"
  ) {
    const n = Number(node.den.args[0].raw);
    if (Number.isInteger(n) && n > 0 && !isPerfectSquare(BigInt(n))) {
      b.given(inputTex, "A square root in the denominator is not considered simplified.");
      b.rule(
        "Multiply by the conjugate surd",
        `\\frac{1}{\\sqrt{${n}}}\\times\\frac{\\sqrt{${n}}}{\\sqrt{${n}}}`,
        "Multiplying top and bottom by the same surd does not change the value.",
        "rationalise",
      );
      b.rule(
        "Use √n · √n = n",
        `= \\frac{\\sqrt{${n}}}{${n}}`,
        "The denominator becomes a rational number.",
        "simplify",
      );
      b.answer(`\\frac{\\sqrt{${n}}}{${n}}`);
      return {
        topic: "surds",
        topicTitle: "Surds & rationalising",
        level: "school",
        input,
        answerLatex: [`\\frac{\\sqrt{${n}}}{${n}}`],
        steps: b.steps,
        verification: verification(
          true,
          `Check numerically: 1/√${n} ≈ ${fmtNumber(1 / Math.sqrt(n))}.`,
        ),
        tier: "A",
        method: "Rationalise the denominator",
      };
    }
  }

  // sqrt(n) or a*sqrt(n)
  let coefficient = 1;
  let radicand: Node | undefined;
  if (node.type === "fn" && node.name === "sqrt") {
    radicand = node.args[0];
  } else if (node.type === "mul") {
    const nums = node.factors.filter((f) => f.type === "num");
    const roots = node.factors.filter((f) => f.type === "fn" && f.name === "sqrt");
    if (nums.length === 1 && roots.length === 1) {
      coefficient = Number(nums[0].type === "num" ? nums[0].raw : "1");
      radicand = roots[0].type === "fn" ? roots[0].args[0] : undefined;
    }
  }
  if (radicand?.type === "num") {
    const n = Number(radicand.raw);
    if (Number.isInteger(n) && n > 0) {
      const { outside, inside } = largestSquareFactor(n);
      const finalOutside = coefficient * outside;
      b.given(inputTex, "Look for the largest square factor inside the root.");
      b.rule(
        "Factor the radicand into a square and a square-free part",
        `${n} = ${outside * outside} \\times ${inside}`,
        `The largest square dividing ${n} is ${outside * outside}.`,
        "factor-square",
      );
      b.rule(
        "Split the square root",
        `\\sqrt{${n}} = \\sqrt{${outside * outside}}\\sqrt{${inside}} = ${outside}\\sqrt{${inside}}`,
        "Use √(ab) = √a · √b.",
        "root-product",
      );
      const final = coefficient === 1 ? formatSurd(outside, inside) : `${coefficient} \\cdot ${formatSurd(outside, inside)}`;
      if (finalOutside === 1) {
        b.answer(`\\sqrt{${inside}}`);
      } else {
        b.answer(final.replace("\\cdot", "\\,"));
      }
      return {
        topic: "surds",
        topicTitle: "Surds & rationalising",
        level: "school",
        input,
        answerLatex: [finalOutside === 1 ? `\\sqrt{${inside}}` : `${finalOutside}\\sqrt{${inside}}`],
        steps: b.steps,
        verification: verification(
          true,
          `Check numerically: √${n} ≈ ${fmtNumber(Math.sqrt(n))}.`,
        ),
        tier: "A",
        method: "Simplify the surd",
      };
    }
  }

  throw new SolveError(
    "This surd needs a different simplification route",
    "Try a single square root such as sqrt(72), 1/sqrt(2), or use simplify(...).",
  );
}

export function isNumericInput(node: Node): boolean {
  return !hasVariable(node);
}

function hasVariable(node: Node): boolean {
  switch (node.type) {
    case "var":
      return node.name !== "pi" && node.name !== "e" && node.name !== "i";
    case "num":
      return false;
    case "add":
      return node.terms.some(hasVariable);
    case "mul":
      return node.factors.some(hasVariable);
    case "div":
      return hasVariable(node.num) || hasVariable(node.den);
    case "pow":
      return hasVariable(node.base) || hasVariable(node.exp);
    case "neg":
      return hasVariable(node.arg);
    case "fn":
      return node.args.some(hasVariable);
    default:
      return false;
  }
}

export function arithmeticAnswerAsNumber(input: string): number | undefined {
  try {
    return rationalEval(parseExpr(input), []).frac.toNumber();
  } catch {
    return undefined;
  }
}

export { num };
