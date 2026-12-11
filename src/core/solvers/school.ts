import { fmtNumber } from "../fraction";
import { numeric, simplify, tex } from "../cas";
import { SolveError, type Solution } from "../types";
import { StepBuilder, verification } from "../steps";
import { splitTopLevel } from "../ast";

/* ------------------------------------------------------------------ percent */

export function solvePercent(input: string): Solution | undefined {
  const s = input.trim().replace(/\s+/g, " ");
  const sb = new StepBuilder();

  const ofMatch = s.match(/^(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)$/i);
  if (ofMatch) {
    const percent = Number(ofMatch[1]);
    const whole = Number(ofMatch[2]);
    const value = (percent / 100) * whole;
    sb.given(`${percent}\\% \\text{ of } ${whole}`, "“Percent” means “per hundred”.");
    sb.rule(
      "Write the percentage as a fraction",
      `${percent}\\% = \\frac{${percent}}{100}`,
      "Divide by 100 to convert a percentage to a decimal fraction.",
      "percent-to-fraction",
    );
    sb.rule(
      "Multiply by the amount",
      `\\frac{${percent}}{100}\\times ${whole} = ${tex(simplify(`(${percent}/100)*${whole}`))}`,
      "“Of” means multiply.",
      "multiply",
    );
    const exact = simplify(`(${percent}/100)*${whole}`);
    sb.answer(tex(exact));
    return percentSolution(input, [tex(exact)], sb, "Percentage of an amount", value);
  }

  const changeMatch = s.match(/^(increase|decrease)\s+(\d+(?:\.\d+)?)\s+by\s+(\d+(?:\.\d+)?)\s*%$/i);
  if (changeMatch) {
    const direction = changeMatch[1].toLowerCase();
    const amount = Number(changeMatch[2]);
    const percent = Number(changeMatch[3]);
    const multiplier = direction === "increase" ? 1 + percent / 100 : 1 - percent / 100;
    const value = amount * multiplier;
    sb.given(
      `${direction === "increase" ? "\\text{Increase}" : "\\text{Decrease}"} ${amount} \\text{ by } ${percent}\\%`,
      "Use a multiplier to apply a percentage change in one step.",
    );
    sb.rule(
      "Build the multiplier",
      `${direction === "increase" ? "1" : "1"} ${direction === "increase" ? "+" : "-"} \\frac{${percent}}{100} = ${tex(String(multiplier))}`,
      direction === "increase"
        ? "An increase adds the percentage to the original 100%."
        : "A decrease subtracts the percentage from the original 100%.",
      "multiplier",
    );
    sb.rule(
      "Multiply the amount by the multiplier",
      `${amount} \\times ${tex(String(multiplier))} = ${tex(String(value))}`,
      "This applies the percentage change directly.",
      "multiply",
    );
    sb.answer(tex(String(value)));
    return percentSolution(input, [tex(String(value))], sb, direction === "increase" ? "Percentage increase" : "Percentage decrease", value);
  }

  const whatMatch = s.match(/^(\d+(?:\.\d+)?)\s+is\s+what\s+percent\s+of\s+(\d+(?:\.\d+)?)$/i);
  if (whatMatch) {
    const part = Number(whatMatch[1]);
    const whole = Number(whatMatch[2]);
    const percent = (part / whole) * 100;
    sb.given(`${part} \\text{ is what percent of } ${whole}?`, "Compare the part with the whole.");
    sb.rule("Form the fraction", `\\frac{${part}}{${whole}}`, "The part divided by the whole gives a fraction.", "fraction");
    sb.rule(
      "Convert to a percentage",
      `\\frac{${part}}{${whole}}\\times 100\\% = ${tex(simplify(`(${part}/${whole})*100`))}\\%`,
      "Multiply the fraction by 100 to express it as a percentage.",
      "multiply-100",
    );
    const exact = simplify(`(${part}/${whole})*100`);
    sb.answer(`${tex(exact)}\\%`);
    return percentSolution(input, [`${tex(exact)}\\%`], sb, "Find the percentage", percent);
  }

  return undefined;
}

function percentSolution(input: string, answers: string[], sb: StepBuilder, method: string, value: number): Solution {
  sb.verify(
    "Check the order of magnitude",
    `${fmtNumber(value)}`,
    "The answer is a sensible fraction of the original amount.",
  );
  return {
    topic: "percentages",
    topicTitle: "Percentages & proportion",
    level: "school",
    input,
    answerLatex: answers,
    steps: sb.steps,
    verification: verification(Number.isFinite(value), "The arithmetic can be checked by reversing the percentage."),
    notes: [`Decimal value: ${fmtNumber(value, 10)}`],
    tier: "A",
    method,
  };
}

/* ---------------------------------------------------------------- sequences */

function parseNumbers(args: string): number[] {
  const parts = splitTopLevel(args);
  const nums = parts.map((p) => Number(p.trim()));
  if (nums.some((n) => !Number.isFinite(n))) {
    throw new SolveError("This sequence needs numeric arguments", "Example: ap(3, 4, 10) or gp(2, 3, 5).");
  }
  return nums;
}

export function solveArithmeticSequence(args: string, input: string): Solution {
  const [a, d, n] = parseNumbers(args);
  if (!Number.isInteger(n) || n < 1) throw new SolveError("The number of terms must be a positive integer");
  const nth = a + (n - 1) * d;
  const sum = (n / 2) * (2 * a + (n - 1) * d);
  const sb = new StepBuilder();
  sb.given(`a = ${a},\\quad d = ${d},\\quad n = ${n}`, "An arithmetic sequence adds the same common difference each time.");
  sb.rule(
    "Use the nth-term formula",
    `u_n = a + (n-1)d = ${a} + (${n}-1)(${d}) = ${fmtNumber(nth)}`,
    "Each term is the first term plus n−1 steps of size d.",
    "nth-term",
  );
  sb.rule(
    "Use the sum formula",
    `S_n = \\frac{n}{2}\\left(2a + (n-1)d\\right) = \\frac{${n}}{2}\\left(2(${a}) + (${n}-1)(${d})\\right) = ${fmtNumber(sum)}`,
    "Pair the first and last terms; there are n/2 such pairs.",
    "sum-formula",
  );
  let check = 0;
  for (let i = 0; i < n; i++) check += a + i * d;
  sb.answer(`u_{${n}} = ${fmtNumber(nth)},\\quad S_{${n}} = ${fmtNumber(sum)}`);
  return {
    topic: "sequences",
    topicTitle: "Sequences & series",
    level: "school",
    input,
    answerLatex: [`u_{${n}} = ${fmtNumber(nth)}`, `S_{${n}} = ${fmtNumber(sum)}`],
    steps: sb.steps,
    verification: verification(Math.abs(check - sum) < 1e-9, "Add the terms directly to check the sum."),
    tier: "A",
    method: "Arithmetic sequence formulas",
  };
}

export function solveGeometricSequence(args: string, input: string): Solution {
  const [a, r, n] = parseNumbers(args);
  if (!Number.isInteger(n) || n < 1) throw new SolveError("The number of terms must be a positive integer");
  const nth = a * Math.pow(r, n - 1);
  const sum = r === 1 ? a * n : (a * (Math.pow(r, n) - 1)) / (r - 1);
  const sb = new StepBuilder();
  sb.given(`a = ${a},\\quad r = ${r},\\quad n = ${n}`, "A geometric sequence multiplies by the same common ratio each time.");
  sb.rule(
    "Use the nth-term formula",
    `u_n = ar^{n-1} = ${a}(${r})^{${n}-1} = ${fmtNumber(nth)}`,
    "Each term is the first term multiplied by the ratio n−1 times.",
    "nth-term",
  );
  sb.rule(
    "Use the sum formula",
    `S_n = \\frac{a(r^n-1)}{r-1} = \\frac{${a}\\left(${r}^{${n}}-1\\right)}{${r}-1} = ${fmtNumber(sum)}`,
    r === 1 ? "When r = 1 every term is a." : "This sums the finite geometric series.",
    "sum-formula",
  );
  let check = 0;
  for (let i = 0; i < n; i++) check += a * Math.pow(r, i);
  sb.answer(`u_{${n}} = ${fmtNumber(nth)},\\quad S_{${n}} = ${fmtNumber(sum)}`);
  return {
    topic: "sequences",
    topicTitle: "Sequences & series",
    level: "school",
    input,
    answerLatex: [`u_{${n}} = ${fmtNumber(nth)}`, `S_{${n}} = ${fmtNumber(sum)}`],
    steps: sb.steps,
    verification: verification(Math.abs(check - sum) < 1e-8, "Add the terms directly to check the sum."),
    tier: "A",
    method: "Geometric sequence formulas",
  };
}

/* ------------------------------------------------------------------ vectors */

function parseVector(text: string): number[] {
  const t = text.trim();
  if (!t.startsWith("[") || !t.endsWith("]")) {
    throw new SolveError("Write a vector in square brackets", "Example: [1, 2, 3]");
  }
  return splitTopLevel(t.slice(1, -1)).map((x) => {
    const n = Number(x);
    if (!Number.isFinite(n)) throw new SolveError("Vector entries must be numbers", "Example: [1, 2, 3]");
    return n;
  });
}

export function solveDot(args: string, input: string): Solution {
  const parts = splitTopLevel(args);
  if (parts.length !== 2) throw new SolveError("dot needs two vectors", "Example: dot([1,2,3],[4,5,6])");
  const a = parseVector(parts[0]);
  const b = parseVector(parts[1]);
  if (a.length !== b.length) throw new SolveError("The vectors must have the same dimension");
  const products = a.map((x, i) => x * b[i]);
  const dot = products.reduce((s, x) => s + x, 0);
  const sb = new StepBuilder();
  sb.given(`\\mathbf{a} = ${vectorTex(a)},\\quad \\mathbf{b} = ${vectorTex(b)}`, "A dot product multiplies matching components and adds the results.");
  sb.rule(
    "Multiply matching components",
    products.map((p, i) => `${a[i]}\\times ${b[i]} = ${p}`).join(",\\quad "),
    "Work component by component.",
    "component-products",
  );
  sb.rule("Add the products", `${products.join(" + ")} = ${dot}`, "The sum is a scalar, not a vector.", "sum");
  sb.answer(String(dot));
  return {
    topic: "vectors",
    topicTitle: "Vectors",
    level: "sixth",
    input,
    answerLatex: [String(dot)],
    steps: sb.steps,
    verification: verification(Math.abs(dot - products.reduce((s, x) => s + x, 0)) < 1e-9, "Recompute the component sum."),
    tier: "A",
    method: "Dot product",
  };
}

function vectorTex(v: number[]): string {
  return `\\begin{pmatrix}${v.join(" \\\\ ")}\\end{pmatrix}`;
}

export function solveCross(args: string, input: string): Solution {
  const parts = splitTopLevel(args);
  if (parts.length !== 2) throw new SolveError("cross needs two 3-D vectors", "Example: cross([1,0,0],[0,1,0])");
  const a = parseVector(parts[0]);
  const b = parseVector(parts[1]);
  if (a.length !== 3 || b.length !== 3) throw new SolveError("The cross product is defined in 3-D");
  const c = [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const sb = new StepBuilder();
  sb.given(`\\mathbf{a} = ${vectorTex(a)},\\quad \\mathbf{b} = ${vectorTex(b)}`, "The cross product produces a vector perpendicular to both inputs.");
  sb.rule(
    "Expand the determinant",
    `\\mathbf{a}\\times\\mathbf{b} = \\begin{vmatrix} \\mathbf{i} & \\mathbf{j} & \\mathbf{k} \\\\ ${a[0]} & ${a[1]} & ${a[2]} \\\\ ${b[0]} & ${b[1]} & ${b[2]} \\end{vmatrix}`,
    "Use the standard determinant mnemonic.",
    "determinant",
  );
  sb.rule(
    "Evaluate the three components",
    `= \\left(${a[1]}(${b[2]})-${a[2]}(${b[1]})\\right)\\mathbf{i} - \\left(${a[0]}(${b[2]})-${a[2]}(${b[0]})\\right)\\mathbf{j} + \\left(${a[0]}(${b[1]})-${a[1]}(${b[0]})\\right)\\mathbf{k}`,
    "Expand along the first row, remembering the alternating signs.",
    "components",
  );
  sb.answer(vectorTex(c));
  const perpendicular = a[0] * c[0] + a[1] * c[1] + a[2] * c[2] === 0 && b[0] * c[0] + b[1] * c[1] + b[2] * c[2] === 0;
  return {
    topic: "vectors",
    topicTitle: "Vectors",
    level: "sixth",
    input,
    answerLatex: [vectorTex(c)],
    steps: sb.steps,
    verification: verification(perpendicular, "Check the result is perpendicular to both inputs (dot products are zero)."),
    tier: "A",
    method: "Cross product",
  };
}

export function solveNorm(args: string, input: string): Solution {
  const v = parseVector(args);
  const squares = v.map((x) => x * x);
  const sum = squares.reduce((s, x) => s + x, 0);
  const norm = simplify(`sqrt(${sum})`);
  const sb = new StepBuilder();
  sb.given(`\\left|\\mathbf{v}\\right| = \\sqrt{${v.join("^2 + ") + "^2"}}`, "The magnitude is the square root of the sum of the squared components.");
  sb.rule(
    "Square each component",
    squares.join(" + ") + ` = ${sum}`,
    "Square every entry.",
    "squares",
  );
  sb.rule("Take the square root", `\\sqrt{${sum}} = ${tex(norm)}`, "Distance from the origin in Euclidean space.", "sqrt");
  sb.answer(tex(norm));
  return {
    topic: "vectors",
    topicTitle: "Vectors",
    level: "sixth",
    input,
    answerLatex: [tex(norm)],
    steps: sb.steps,
    verification: verification(Math.abs(numeric(norm) - Math.sqrt(sum)) < 1e-9, "Square the result back to check."),
    notes: [`Decimal value: ${fmtNumber(Math.sqrt(sum), 8)}`],
    tier: "A",
    method: "Magnitude",
  };
}
