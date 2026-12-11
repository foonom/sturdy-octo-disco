import { type Node, freeVars, nodeToString, parseEquation, parseExpr } from "../ast";
import {
  coeffs,
  equivalent,
  factor,
  numeric,
  roots,
  simplify,
  subst,
  tex,
} from "../cas";
import { fmtNumber } from "../fraction";
import { SolveError, type Solution, type SolveOptions } from "../types";
import { StepBuilder, verification } from "../steps";

export function matrixToLatex(rows: string[][]): string {
  return `\\begin{pmatrix}${rows
    .map((row) => row.map((cell) => tex(cell)).join(" & "))
    .join(" \\\\ ")}\\end{pmatrix}`;
}

export function variableOf(input: string, fallback = "x"): string {
  try {
    if (input.includes("=")) {
      const eq = parseEquation(input);
      const vars = new Set([...freeVars(eq.lhs), ...freeVars(eq.rhs)]);
      return [...vars][0] ?? fallback;
    }
    const vars = freeVars(parseExpr(input));
    return [...vars][0] ?? fallback;
  } catch {
    return fallback;
  }
}

function linearTerm(coefficient: string, variable: string): string {
  const coef = simplify(coefficient);
  if (coef === "1") return variable;
  if (coef === "-1") return `-${variable}`;
  return `${tex(coef)}${variable}`;
}

function constantPart(constant: string): string {
  const value = simplify(constant);
  if (value === "0") return "";
  const rendered = tex(value);
  return rendered.trim().startsWith("-")
    ? ` - ${rendered.trim().slice(1)}`
    : ` + ${rendered}`;
}

function normalForm(lhs: Node, rhs: Node): string {
  return `(${nodeToString(lhs)})-(${nodeToString(rhs)})`;
}

function checkEquation(lhs: string, rhs: string, variable: string, value: string): boolean {
  const l = simplify(subst(lhs, variable, value));
  const r = simplify(subst(rhs, variable, value));
  if (equivalent(l, r, variable)) return true;
  const lv = numeric(l);
  const rv = numeric(r);
  return Number.isFinite(lv) && Number.isFinite(rv) && Math.abs(lv - rv) < 1e-9;
}

function linearCoefficients(normal: string, variable: string): { a: string; b: string } | undefined {
  const map = coeffs(normal, variable);
  if (!map) return undefined;
  if (Math.max(...Object.keys(map).map(Number)) > 1) return undefined;
  return { a: simplify(map[1] ?? "0"), b: simplify(map[0] ?? "0") };
}

function quadraticCoefficients(normal: string, variable: string): { a: string; b: string; c: string } | undefined {
  const map = coeffs(normal, variable);
  if (!map) return undefined;
  if (Math.max(...Object.keys(map).map(Number)) !== 2) return undefined;
  return {
    a: simplify(map[2] ?? "0"),
    b: simplify(map[1] ?? "0"),
    c: simplify(map[0] ?? "0"),
  };
}

/* ------------------------------------------------------------------ linear */

export function solveLinear(input: string, options: SolveOptions): Solution {
  const eq = parseEquation(input);
  if (eq.op !== "=") throw new SolveError("This is an inequality", "Use the inequality view instead.");
  const variable = options.variable ?? variableOf(input);
  const normal = normalForm(eq.lhs, eq.rhs);
  const coef = linearCoefficients(normal, variable);
  if (!coef) throw new SolveError("That is not a linear equation", "The highest power of the variable must be 1.");
  const sb = new StepBuilder();
  sb.given(tex(`${eq.lhsText}=${eq.rhsText}`), "The goal is to get the variable on its own.");

  if (simplify(coef.a) === "0") {
    if (simplify(coef.b) === "0") {
      sb.rule("Simplify both sides", "0 = 0", "The equation is true for every value of the variable.", "identity");
      sb.answer(`\\text{all } ${variable} \\in \\mathbb{R}`, "The equation is an identity.");
      return {
        topic: "linear",
        topicTitle: "Linear equations",
        level: "school",
        input,
        answerLatex: [`\\text{all } ${variable} \\in \\mathbb{R}`],
        steps: sb.steps,
        verification: verification(true, "Every substitution makes both sides equal."),
        tier: "A",
        method: "Identity",
      };
    }
    sb.rule("Simplify both sides", `${tex(coef.b)} = 0`, "There is no variable left, so the equation is a contradiction.", "contradiction");
    sb.answer("\\text{no solution}", "The equation is never true.");
    return {
      topic: "linear",
      topicTitle: "Linear equations",
      level: "school",
      input,
      answerLatex: ["\\text{no solution}"],
      steps: sb.steps,
      verification: verification(true, "The equation reduces to a false statement."),
      tier: "A",
      method: "No solution",
    };
  }

  const variableTerm = linearTerm(coef.a, variable);
  sb.rule(
    "Collect everything on one side",
    `${variableTerm}${constantPart(coef.b)} = 0`,
    "Subtract the right-hand side from both sides and simplify.",
    "collect",
  );
  const rhs = simplify(`-(${coef.b})`);
  const shift = numeric(coef.b);
  const shiftReason = Number.isFinite(shift)
    ? shift > 0
      ? `Subtract ${tex(coef.b)} from both sides.`
      : shift < 0
        ? `Add ${tex(simplify(`-(${coef.b})`))} to both sides.`
        : "The constant term is already zero."
    : "Move the constant term to the other side.";
  sb.rule(
    "Move the constant to the other side",
    `${variableTerm} = ${tex(rhs)}`,
    shiftReason,
    "inverse-add",
  );
  const answer = simplify(`(${rhs})/(${coef.a})`);
  const coefficient = simplify(coef.a);
  const coefficientValue = numeric(coefficient);
  const clearFraction =
    Number.isFinite(coefficientValue) &&
    coefficientValue !== 0 &&
    Math.abs(coefficientValue) < 1;
  const divideReason =
    coefficient === "1"
      ? `The coefficient of ${variable} is already 1.`
      : coefficient === "-1"
        ? "Multiply both sides by -1."
        : clearFraction
          ? `Multiply both sides by ${tex(simplify(`1/(${coefficient})`))}.`
          : `Divide both sides by ${tex(coefficient)}.`;
  sb.rule(
    coefficient === "-1"
      ? "Change the signs"
      : clearFraction
        ? "Clear the fraction coefficient"
        : "Divide both sides by the coefficient",
    `${variable} = ${tex(answer)}`,
    divideReason,
    "inverse-multiply",
  );
  const ok = checkEquation(nodeToString(eq.lhs), nodeToString(eq.rhs), variable, answer);
  sb.verify(
    `Substitute ${variable} = ${tex(answer)} back into the original equation.`,
    `${variable} = ${tex(answer)}`,
    ok ? "Both sides give the same value." : "The check did not balance.",
  );
  sb.answer(`${variable} = ${tex(answer)}`);
  return {
    topic: "linear",
    topicTitle: "Linear equations",
    level: "school",
    input,
    answerLatex: [`${variable} = ${tex(answer)}`],
    steps: sb.steps,
    verification: verification(ok, "Substitute the answer into the original equation."),
    notes: Number.isFinite(numeric(answer)) && !/^-?\d+(\/\d+)?$/.test(answer)
      ? [`Decimal value: ${fmtNumber(numeric(answer), 10)}`]
      : [],
    tier: "A",
    method: "Inverse operations",
  };
}

/* -------------------------------------------------------------- inequality */

export function solveInequality(input: string, options: SolveOptions): Solution {
  const eq = parseEquation(input);
  if (eq.op === "=") throw new SolveError("This is an equation, not an inequality");
  const variable = options.variable ?? variableOf(input);
  const normal = normalForm(eq.lhs, eq.rhs);
  const coef = linearCoefficients(normal, variable);
  if (!coef) throw new SolveError("Only linear inequalities are supported", "The variable power must be 1.");
  const sb = new StepBuilder();
  sb.given(tex(`${eq.lhsText} ${eq.op} ${eq.rhsText}`));
  sb.rule(
    "Collect variable terms on one side",
    `${tex(coef.a)}${variable} + ${tex(coef.b)} ${eq.op} 0`,
    "Subtract the right-hand side from both sides.",
    "collect",
  );
  const flipped = eq.op === "<" ? ">" : eq.op === ">" ? "<" : eq.op === "<=" ? ">=" : "<=";
  const negative = numeric(coef.a) < 0;
  const rhs = simplify(`-(${coef.b})`);
  const op = negative ? flipped : eq.op;
  sb.rule(
    "Isolate the variable term",
    `${tex(coef.a)}${variable} ${op} ${tex(rhs)}`,
    `Move ${tex(coef.b)} to the other side${negative ? " and reverse the inequality" : ""}.`,
    "inverse-add",
  );
  const value = simplify(`(${rhs})/(${coef.a})`);
  const answer = `${variable} ${op} ${tex(value)}`;
  sb.rule(
    negative ? "Divide by a negative — flip the sign" : "Divide by the coefficient",
    answer,
    negative
      ? "Dividing an inequality by a negative number reverses its direction."
      : `Divide both sides by ${tex(coef.a)}.`,
    "inverse-multiply",
  );
  const sample = sampleForInequality(op, numeric(value));
  const ok = evaluateInequality(
    nodeToString(eq.lhs),
    nodeToString(eq.rhs),
    variable,
    sample,
    eq.op,
  );
  sb.verify(
    `Test ${variable} = ${fmtNumber(sample)}`,
    ok ? "\\text{true}" : "\\text{false}",
    ok ? "The test point satisfies the inequality." : "The test point does not satisfy the inequality.",
  );
  sb.answer(answer);
  return {
    topic: "inequalities",
    topicTitle: "Linear inequalities",
    level: "school",
    input,
    answerLatex: [answer],
    steps: sb.steps,
    verification: verification(ok, "A test point from the solution set satisfies the original inequality."),
    notes: [`Interval notation: ${intervalFor(op, numeric(value))}`],
    tier: "A",
    method: "Inverse operations",
  };
}

function sampleForInequality(op: string, value: number): number {
  switch (op) {
    case "<":
    case "<=":
      return value - 1;
    case ">":
    case ">=":
      return value + 1;
    default:
      return value;
  }
}

function intervalFor(op: string, value: number): string {
  switch (op) {
    case "<":
      return `(-∞, ${fmtNumber(value)})`;
    case "<=":
      return `(-∞, ${fmtNumber(value)}]`;
    case ">":
      return `(${fmtNumber(value)}, ∞)`;
    case ">=":
      return `[${fmtNumber(value)}, ∞)`;
    default:
      return "";
  }
}

function evaluateInequality(
  lhs: string,
  rhs: string,
  variable: string,
  sample: number,
  op: string,
): boolean {
  const l = numeric(subst(lhs, variable, String(sample)));
  const r = numeric(subst(rhs, variable, String(sample)));
  if (!Number.isFinite(l) || !Number.isFinite(r)) return false;
  switch (op) {
    case "<":
      return l < r;
    case "<=":
      return l <= r;
    case ">":
      return l > r;
    case ">=":
      return l >= r;
    default:
      return false;
  }
}

/* --------------------------------------------------------------- quadratic */

export function solveQuadratic(input: string, options: SolveOptions): Solution {
  const eq = parseEquation(input);
  const variable = options.variable ?? variableOf(input);
  const normal = normalForm(eq.lhs, eq.rhs);
  const coef = quadraticCoefficients(normal, variable);
  if (!coef) throw new SolveError("That is not a quadratic equation", "The highest power of the variable must be 2.");
  const { a, b, c } = coef;
  const sb = new StepBuilder();
  sb.given(tex(`${eq.lhsText}=${eq.rhsText}`), "A quadratic has the form ax² + bx + c = 0.");
  sb.rule(
    "Write in standard form",
    `${tex(a)}${variable}^2 ${signedTerm(b, variable)} ${signedTerm(c, "")} = 0`,
    "Move every term to one side so the equation equals zero.",
    "standard-form",
  );
  sb.rule(
    "Identify the coefficients",
    `a = ${tex(a)},\\quad b = ${tex(b)},\\quad c = ${tex(c)}`,
    "Compare with ax² + bx + c = 0.",
    "coefficients",
  );
  const disc = simplify(`(${b})^2 - 4*(${a})*(${c})`);
  sb.rule(
    "Compute the discriminant",
    `\\Delta = b^2 - 4ac = ${tex(disc)}`,
    "The sign of the discriminant tells us how many real roots there are.",
    "discriminant",
  );
  const rootValues = quadraticRoots(a, b, c, disc);
  sb.rule(
    "Apply the quadratic formula",
    `${variable} = \\frac{-b \\pm \\sqrt{\\Delta}}{2a} = \\frac{${tex(`-(${b})`)} \\pm \\sqrt{${tex(disc)}}}{${tex(`2*(${a})`)}}`,
    "Substitute a, b and c into x = (−b ± √Δ) / 2a.",
    "quadratic-formula",
  );
  if (numeric(disc) < 0) {
    sb.rule(
      "Use i for the square root of a negative number",
      `\\sqrt{${tex(disc)}} = ${tex(`sqrt(-(${disc}))`)}i`,
      "The roots are complex conjugates.",
      "complex-root",
    );
  }
  sb.rule(
    "Simplify the roots",
    rootValues.map((r) => `${variable} = ${tex(r)}`).join(",\\quad "),
    "Simplify each expression exactly.",
    "simplify-roots",
  );
  const realRoots = rootValues.filter((r) => Number.isFinite(numeric(r)));
  const ok =
    realRoots.length > 0
      ? realRoots.every((r) => checkEquation(nodeToString(eq.lhs), nodeToString(eq.rhs), variable, r))
      : numeric(disc) < 0;
  sb.verify(
    "Substitute the roots back into the original equation.",
    rootValues.map((r) => `${variable} = ${tex(r)}`).join(",\\quad "),
    ok ? "The roots satisfy the equation." : "The numeric check did not balance.",
  );
  sb.answer(rootValues.map((r) => `${variable} = ${tex(r)}`));

  const factorized = niceFactorization(a, rootValues, variable);
  const vertexX = simplify(`-(${b})/(2*(${a}))`);
  const vertexY = simplify(subst(normal, variable, vertexX));
  return {
    topic: "quadratic",
    topicTitle: "Quadratic equations",
    level: "school",
    input,
    answerLatex: rootValues.map((r) => `${variable} = ${tex(r)}`),
    steps: sb.steps,
    verification: verification(ok, "Substitute the roots into the original equation."),
    notes: [
      factorized
        ? `Factorised form: ${tex(factorized)}`
        : "The roots are irrational or complex, so the formula is the clearest route.",
      `Line of symmetry: ${variable} = ${fmtNumber(numeric(vertexX))}`,
      `Vertex: (${fmtNumber(numeric(vertexX))}, ${fmtNumber(numeric(vertexY))})`,
      ...realRoots.map((r) => `${variable} ≈ ${fmtNumber(numeric(r), 8)}`),
    ],
    tier: "A",
    method: "Quadratic formula",
    plot: {
      expression: normal,
      variable,
      points: realRoots.map((r) => ({ x: numeric(r), label: "root" })),
    },
  };
}

function signedTerm(value: string, variable: string): string {
  const v = simplify(value);
  const n = numeric(v);
  if (n === 0) return "";
  if (n < 0 || v.startsWith("-")) {
    const body = simplify(`-(${v})`);
    return `- ${tex(body)}${variable}`;
  }
  return `+ ${tex(v)}${variable}`;
}

function quadraticRoots(a: string, b: string, c: string, disc: string): string[] {
  const d = numeric(disc);
  if (d < 0) {
    const real = simplify(`-(${b})/(2*(${a}))`);
    const imag = simplify(`sqrt(-(${disc}))/(2*(${a}))`);
    return [simplify(`(${real})+(${imag})*i`), simplify(`(${real})-(${imag})*i`)];
  }
  if (d === 0) return [simplify(`-(${b})/(2*(${a}))`)];
  return [
    simplify(`(-(${b})+sqrt(${disc}))/(2*(${a}))`),
    simplify(`(-(${b})-sqrt(${disc}))/(2*(${a}))`),
  ];
}

function intOf(value: string): bigint | undefined {
  return /^-?\d+$/.test(String(value)) ? BigInt(value) : undefined;
}

function niceFactorization(a: string, rootValues: string[], variable: string): string | undefined {
  if (rootValues.length !== 2) return undefined;
  const r1 = intOf(rootValues[0]);
  const r2 = intOf(rootValues[1]);
  const coefficient = intOf(simplify(a));
  if (r1 === undefined || r2 === undefined || coefficient === undefined) return undefined;
  const term = (r: bigint) => (r < 0n ? `+ ${-r}` : `- ${r}`);
  return `${coefficient}(${variable} ${term(r1)})(${variable} ${term(r2)})`;
}

/* ----------------------------------------------------------------- systems */

interface SystemRow {
  coefficients: string[];
  constant: string;
  original: string;
}

function linearSystemRows(equations: string[], variables: string[]): SystemRow[] | undefined {
  const rows: SystemRow[] = [];
  for (const equation of equations) {
    const eq = parseEquation(equation);
    if (eq.op !== "=") return undefined;
    const normal = normalForm(eq.lhs, eq.rhs);
    for (const variable of variables) {
      const map = coeffs(normal, variable);
      if (!map || Math.max(...Object.keys(map).map(Number)) > 1) return undefined;
    }
    let atZero = normal;
    for (const variable of variables) atZero = subst(atZero, variable, "0");
    const constant = simplify(`-(${atZero})`);
    const coefficients: string[] = [];
    for (const variable of variables) {
      let atUnit = normal;
      for (const other of variables) atUnit = subst(atUnit, other, other === variable ? "1" : "0");
      const coefficient = simplify(`(${atUnit})-(${atZero})`);
      if (freeVars(parseExpr(coefficient)).size > 0) return undefined;
      coefficients.push(coefficient);
    }
    rows.push({ coefficients, constant, original: equation });
  }
  return rows;
}

function verifySystem(equations: string[], variables: string[], values: string[]): boolean {
  for (const equation of equations) {
    const eq = parseEquation(equation);
    let lhs = nodeToString(eq.lhs);
    let rhs = nodeToString(eq.rhs);
    variables.forEach((v, i) => {
      lhs = subst(lhs, v, values[i]);
      rhs = subst(rhs, v, values[i]);
    });
    if (simplify(`(${lhs})-(${rhs})`) !== "0" && Math.abs(numeric(lhs) - numeric(rhs)) > 1e-8) {
      return false;
    }
  }
  return true;
}

export function solveSystem(input: string, options: SolveOptions): Solution {
  const equations = input.split(/\n|;/).map((s) => s.trim()).filter(Boolean);
  if (equations.length < 2) throw new SolveError("Enter at least two equations", "Put each equation on its own line.");
  const variables = [
    ...new Set(
      equations.flatMap((eq) => {
        const parsed = parseEquation(eq);
        return [...freeVars(parsed.lhs), ...freeVars(parsed.rhs)];
      }),
    ),
  ].sort();
  if (variables.length < 2 || variables.length > 3) {
    throw new SolveError("Systems with 2 or 3 variables are supported", "Separate equations with a new line.");
  }
  if (equations.length !== variables.length) {
    throw new SolveError(
      "Use the same number of equations as variables",
      `${variables.length} variables need ${variables.length} equations.`,
    );
  }
  const rows = linearSystemRows(equations, variables);
  if (!rows) throw new SolveError("This system is not linear", "Every variable must appear to the first power.");
  const augmented = rows.map((row) => [...row.coefficients, row.constant]);
  const sb = new StepBuilder();
  sb.given(
    equations.map((eq) => tex(eq)).join(";\\quad "),
    "Write the system as an augmented matrix, then eliminate variables.",
  );
  sb.rule(
    "Write the augmented matrix",
    matrixToLatex(augmented),
    "Each row is an equation; the last column is the constant.",
    "augmented-matrix",
  );
  const result = gaussJordan(augmented, sb, variables);
  let ok = result.kind === "unique";
  if (result.kind === "unique") {
    const values = variables.map((v) => result.values[v]);
    ok = verifySystem(equations, variables, values);
  }
  if (result.kind === "unique") {
    sb.verify(
      "Substitute the solution into every original equation.",
      Object.entries(result.values).map(([v, val]) => `${v} = ${tex(val)}`).join(",\\quad "),
      ok ? "Every equation balances." : "The numeric check did not balance.",
    );
  }
  sb.answer(result.answer);
  return {
    topic: "systems",
    topicTitle: "Simultaneous equations",
    level: "school",
    input,
    answerLatex: [result.answer],
    steps: sb.steps,
    verification:
      result.kind === "unique"
        ? verification(ok, "Substitute the solution into every original equation.")
        : undefined,
    notes: result.notes,
    tier: "A",
    method: "Gaussian elimination",
  };
}

type GaussResult =
  | { kind: "unique"; values: Record<string, string>; answer: string; notes: string[] }
  | { kind: "none"; answer: string; notes: string[] }
  | { kind: "free"; answer: string; notes: string[] };

function gaussJordan(matrix: string[][], sb: StepBuilder, variables: string[]): GaussResult {
  const rows = matrix.map((row) => [...row]);
  const n = variables.length;
  let pivotRow = 0;
  for (let col = 0; col < n && pivotRow < rows.length; col++) {
    let pivot = -1;
    for (let r = pivotRow; r < rows.length; r++) {
      if (simplify(rows[r][col]) !== "0") {
        pivot = r;
        break;
      }
    }
    if (pivot === -1) continue;
    if (pivot !== pivotRow) {
      [rows[pivot], rows[pivotRow]] = [rows[pivotRow], rows[pivot]];
      sb.rule(
        `Swap row ${pivotRow + 1} and row ${pivot + 1}`,
        matrixToLatex(rows),
        "Reordering rows makes the pivot usable.",
        "row-swap",
      );
    }
    const p = rows[pivotRow][col];
    if (simplify(p) !== "1") {
      rows[pivotRow] = rows[pivotRow].map((cell) => simplify(`(${cell})/(${p})`));
      sb.rule(
        `Scale row ${pivotRow + 1} so the pivot is 1`,
        matrixToLatex(rows),
        `Divide the whole row by ${tex(p)}.`,
        "row-scale",
      );
    }
    for (let r = 0; r < rows.length; r++) {
      if (r === pivotRow) continue;
      const factor = rows[r][col];
      if (simplify(factor) === "0") continue;
      rows[r] = rows[r].map((cell, j) => simplify(`(${cell})-(${factor})*(${rows[pivotRow][j]})`));
      sb.rule(
        `Eliminate ${variables[col]} from row ${r + 1}`,
        matrixToLatex(rows),
        `Replace row ${r + 1} with row ${r + 1} − (${tex(factor)}) × row ${pivotRow + 1}.`,
        "row-eliminate",
      );
    }
    pivotRow++;
  }

  for (const row of rows) {
    const left = row.slice(0, n);
    if (left.every((cell) => simplify(cell) === "0") && simplify(row[n]) !== "0") {
      sb.rule(
        "Read the inconsistent row",
        `0 = ${tex(row[n])}`,
        "This row is impossible, so there is no solution.",
        "inconsistent",
      );
      return { kind: "none", answer: "\\text{no solution}", notes: ["The system is inconsistent."] };
    }
  }

  const pivotCols = new Set<number>();
  for (const row of rows) {
    const first = row.slice(0, n).findIndex((cell) => simplify(cell) !== "0");
    if (first >= 0) pivotCols.add(first);
  }
  if (pivotCols.size < n) {
    const free = variables.filter((_, i) => !pivotCols.has(i));
    sb.rule(
      "Identify the free variable",
      `\\text{infinitely many solutions; } ${free.join(", ")} \\text{ free}`,
      "There are fewer pivots than variables.",
      "free-variable",
    );
    return {
      kind: "free",
      answer: "\\text{infinitely many solutions}",
      notes: [`Free variable(s): ${free.join(", ")}.`],
    };
  }

  const values: Record<string, string> = {};
  for (let r = 0; r < n; r++) values[variables[r]] = simplify(rows[r][n]);
  const answer = Object.entries(values)
    .map(([v, val]) => `${v} = ${tex(val)}`)
    .join(",\\quad ");
  sb.rule(
    "Read the solution from the reduced matrix",
    answer,
    "The matrix is now in reduced row-echelon form.",
    "back-substitution",
  );
  return { kind: "unique", values, answer, notes: ["Solved by Gauss–Jordan elimination."] };
}

/* --------------------------------------------------------------- polynomial */

export function solvePolynomial(input: string, options: SolveOptions): Solution {
  const eq = parseEquation(input);
  const variable = options.variable ?? variableOf(input);
  const normal = normalForm(eq.lhs, eq.rhs);
  const map = coeffs(normal, variable);
  if (!map) throw new SolveError("Could not read this polynomial");
  const degree = Math.max(...Object.keys(map).map(Number));
  const sb = new StepBuilder();
  sb.given(tex(`${eq.lhsText}=${eq.rhsText}`));
  sb.rule("Move everything to one side", `${tex(normal)} = 0`, "Collect the polynomial in standard form.", "standard-form");
  const factored = factor(normal);
  sb.rule(
    "Factorise the polynomial",
    `${tex(factored)} = 0`,
    "A product is zero when at least one factor is zero.",
    "factor",
  );
  const rootValues = roots(normal, variable);
  if (rootValues.length === 0) throw new SolveError("No roots were found for this polynomial");
  sb.rule(
    "Set each factor equal to zero",
    rootValues.map((r) => `${variable} = ${tex(r)}`).join(",\\quad "),
    `A degree-${degree} polynomial has ${degree} roots over the complex numbers (with multiplicity).`,
    "zero-product",
  );
  sb.answer(rootValues.map((r) => `${variable} = ${tex(r)}`));
  return {
    topic: "polynomial",
    topicTitle: "Polynomial equations",
    level: "sixth",
    input,
    answerLatex: rootValues.map((r) => `${variable} = ${tex(r)}`),
    steps: sb.steps,
    verification: verification(
      rootValues.every((r) => Math.abs(numeric(subst(normal, variable, r))) < 1e-8),
      "Substitute each root into the polynomial.",
    ),
    tier: "B",
    method: "Factorise and use the zero-product property",
  };
}
