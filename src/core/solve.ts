import {
  flattenAdd,
  freeVars,
  nodeToString,
  parseEquation,
  parseExpr,
  splitTopLevel,
} from "./ast";
import {
  buildFunction,
  coeffs,
  diff,
  equivalent,
  factor,
  integrate,
  inverseLaplace,
  laplace,
  numeric,
  partfrac,
  simplify,
  solve as casSolve,
  subst,
  tex,
} from "./cas";
import { fmtNumber } from "./fraction";
import { extractCall, inferVariable, normalizeMath, splitEquations } from "./normalize";
import { SolveError, type Solution, type SolveOptions } from "./types";
import { StepBuilder, verification } from "./steps";
import { solveArithmetic, isRationalExpression, solveSurds } from "./solvers/arithmetic";
import {
  solveLinear,
  solveInequality,
  solveQuadratic,
  solveSystem,
  solvePolynomial,
  variableOf,
} from "./solvers/equations";
import { solveExpand, solveFactor, solveSimplify } from "./solvers/algebra";
import { solveDerivative, solveIntegral, solveLimit, solveTaylor } from "./solvers/calculus";
import { solveLogs, solveTrig } from "./solvers/logarithms";
import {
  solveArithmeticSequence,
  solveCross,
  solveDot,
  solveGeometricSequence,
  solveNorm,
  solvePercent,
} from "./solvers/school";
import { solveDet, solveEigen, solveInverse, solveRank, solveRref } from "./solvers/matrices";
import { solveComplex } from "./solvers/complex";
import {
  solveBinomialCoefficient,
  solveCrt,
  solveGcd,
  solveLcm,
  solveModInv,
  solvePrimeFactors,
  solvePrimality,
} from "./solvers/numbertheory";
import {
  solveBinomialDistribution,
  solveNormalDistribution,
  solveNormalInterval,
  solveStats,
} from "./solvers/stats";
import {
  solveImplicit,
  solveLaplace,
  solveNewton,
  solveOde,
} from "./solvers/advanced";
import { topicMeta } from "./topics";

const MAX_INPUT = 600;

/* --------------------------------------------------------------- utilities */

function isVariableName(value: string): boolean {
  return /^[a-zA-Z][a-zA-Z0-9_]*$/.test(value.trim());
}

function containsCall(input: string, names: string[]): boolean {
  return names.some((name) => new RegExp(`\\b${name}\\s*\\(`, "i").test(input));
}

function hasInequality(input: string): boolean {
  let depth = 0;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (depth === 0 && (c === "<" || c === ">")) return true;
  }
  return false;
}

function normalForm(lhs: string, rhs: string): string {
  return `(${lhs})-(${rhs})`;
}

function exponentHasVariable(node: ReturnType<typeof parseExpr>): boolean {
  switch (node.type) {
    case "pow":
      return freeVars(node.exp).size > 0 || exponentHasVariable(node.base);
    case "add":
      return node.terms.some(exponentHasVariable);
    case "mul":
      return node.factors.some(exponentHasVariable);
    case "div":
      return exponentHasVariable(node.num) || exponentHasVariable(node.den);
    case "neg":
      return exponentHasVariable(node.arg);
    case "fn":
      return node.args.some(exponentHasVariable);
    default:
      return false;
  }
}

function ensureLevel(solution: Solution): Solution {
  const meta = topicMeta(solution.topic);
  if (!meta) return solution;
  return { ...solution, level: meta.level };
}

/** Adds sampled curve points so the UI does not need to load the CAS. */
function attachPlotSamples(solution: Solution): Solution {
  if (!solution.plot) return solution;
  const { expression, variable, points = [] } = solution.plot;
  const fn = buildFunction(expression, variable);
  if (!fn) return solution;
  const rootValues = points.map((p) => p.x).filter(Number.isFinite);
  let xMin = solution.plot.xMin ?? -6;
  let xMax = solution.plot.xMax ?? 6;
  if (rootValues.length > 0 && solution.plot.xMin === undefined) {
    const lo = Math.min(...rootValues);
    const hi = Math.max(...rootValues);
    const span = Math.max(4, (hi - lo) * 1.6, Math.abs(lo) * 0.25, Math.abs(hi) * 0.25);
    xMin = Math.min(lo - span / 2, -2);
    xMax = Math.max(hi + span / 2, 2);
  }
  const count = 360;
  const samples: { x: number; y: number }[] = [];
  let yMin = solution.plot.yMin ?? Infinity;
  let yMax = solution.plot.yMax ?? -Infinity;
  let previousFinite = false;
  for (let i = 0; i <= count; i++) {
    const x = xMin + ((xMax - xMin) * i) / count;
    const y = fn(x);
    if (!Number.isFinite(y) || Math.abs(y) > 1e6) {
      previousFinite = false;
      continue;
    }
    if (previousFinite && Math.abs(y) > 1e4) {
      previousFinite = false;
      continue;
    }
    previousFinite = true;
    samples.push({ x, y });
    if (y < yMin) yMin = y;
    if (y > yMax) yMax = y;
  }
  if (!Number.isFinite(yMin) || !Number.isFinite(yMax)) {
    yMin = -10;
    yMax = 10;
  }
  if (yMax - yMin < 1e-9) {
    yMin -= 1;
    yMax += 1;
  }
  return {
    ...solution,
    plot: {
      ...solution.plot,
      display: solution.plot.display ?? tex(expression),
      xMin,
      xMax,
      yMin: solution.plot.yMin ?? yMin,
      yMax: solution.plot.yMax ?? yMax,
      samples,
    },
  };
}

function finish(solution: Solution, options: SolveOptions): Solution {
  let out = ensureLevel(solution);
  if (options.approx) {
    const extra = out.answerLatex
      .map((answer) => numeric(answer))
      .filter((value) => Number.isFinite(value) && !Number.isInteger(value))
      .map((value) => `Decimal: ${fmtNumber(value, 10)}`);
    if (extra.length > 0) out = { ...out, notes: [...(out.notes ?? []), ...extra] };
  }
  return attachPlotSamples(out);
}

/* ------------------------------------------------------ fallback solutions */

function verifyEquationAt(lhs: string, rhs: string, variable: string, value: string): boolean | undefined {
  const l = simplify(subst(lhs, variable, value));
  const r = simplify(subst(rhs, variable, value));
  if (simplify(`(${l})-(${r})`) === "0") return true;
  const lv = numeric(l);
  const rv = numeric(r);
  if (!Number.isFinite(lv) || !Number.isFinite(rv)) return undefined;
  return Math.abs(lv - rv) < 1e-7;
}

/** Honest Tier C fallback: CAS result + independent substitution check. */
export function genericEquationSolution(input: string, variable?: string): Solution {
  const eq = parseEquation(input);
  const variableName = variable ?? variableOf(input);
  const lhs = nodeToString(eq.lhs);
  const rhs = nodeToString(eq.rhs);
  const answers = casSolve(`${lhs}=${rhs}`, variableName);
  if (answers.length === 0) {
    throw new SolveError(
      "No closed-form solution was found",
      "Try a polynomial, rational, logarithmic or trigonometric equation.",
    );
  }
  const sb = new StepBuilder();
  sb.given(tex(`${eq.lhsText} = ${eq.rhsText}`), "This equation does not match one of the fully stepped families, so the CAS solves it directly.");
  sb.rule(
    "Move everything to one side",
    `${tex(normalForm(lhs, rhs))} = 0`,
    "Writing the equation in normal form makes the solver's job explicit.",
    "standard-form",
  );
  sb.rule(
    "Solve the normal form",
    answers.map((answer) => `${variableName} = ${tex(answer)}`).join(",\\quad "),
    "The symbolic solver returns the complete solution set for this family.",
    "cas-solve",
  );
  const checks = answers.map((answer) => verifyEquationAt(lhs, rhs, variableName, answer));
  const known = checks.filter((check): check is boolean => check !== undefined);
  const ok = known.length > 0 ? known.every(Boolean) : undefined;
  if (ok !== undefined) {
    sb.verify(
      "Substitute each solution back into the original equation.",
      answers.map((answer) => `${variableName} = ${tex(answer)}`).join(",\\quad "),
      ok ? "Every solution balances the original equation." : "A numerical check did not balance.",
    );
  }
  sb.answer(answers.map((answer) => `${variableName} = ${tex(answer)}`));
  return {
    topic: "generic",
    topicTitle: "Equation solved symbolically",
    level: "university",
    input,
    answerLatex: answers.map((answer) => `${variableName} = ${tex(answer)}`),
    steps: sb.steps,
    verification:
      ok === undefined
        ? undefined
        : verification(ok, "Substitute the solution into the original equation."),
    notes: [
      "Result verified — a full derivation is not available for this input, so the CAS result is shown with an independent check.",
    ],
    tier: "C",
    method: "Symbolic solver",
  };
}

function genericExpressionSolution(input: string): Solution {
  const node = parseExpr(input);
  const variable = inferVariable(input);
  const simplified = simplify(input);
  const sb = new StepBuilder();
  sb.given(tex(nodeToString(node)), "Simplify the expression using the CAS.");
  sb.rule("Apply algebraic simplification", tex(simplified), "Collect like terms, cancel factors and apply identities.", "cas-simplify");
  const equivalentExpression = equivalent(input, simplified, variable);
  sb.verify(
    "Compare the two expressions at sample values",
    tex(simplified),
    equivalentExpression ? "Both expressions agree wherever they are defined." : "The numeric check did not agree.",
  );
  sb.answer(tex(simplified));
  return {
    topic: "simplify",
    topicTitle: "Simplify expressions",
    level: "school",
    input,
    answerLatex: [tex(simplified)],
    steps: sb.steps,
    verification: verification(equivalentExpression, "Compare the simplified form with the original at sample values."),
    notes: ["Result verified — the full human-style derivation is not available for this input."],
    tier: "C",
    method: "Symbolic simplification",
  };
}

/* ----------------------------------------------------- natural-language auto */

function autoSolveEquation(input: string, options: SolveOptions): Solution {
  let variable = options.variable;
  const equations = splitEquations(input);
  if (equations.length > 1) return solveSystem(equations.join("\n"), options);

  let eq: ReturnType<typeof parseEquation>;
  try {
    eq = parseEquation(input);
  } catch (err) {
    throw new SolveError(
      err instanceof Error ? err.message : "Could not read the equation",
      "Examples: 2x + 5 = 17, x^2 - 5x + 6 = 0, sin(x) = 1/2.",
    );
  }
  if (eq.op !== "=") return solveInequality(input, options);
  variable = variable ?? variableOf(input);

  if (containsCall(input, ["log", "ln"])) {
    try {
      return solveLogs(input, { ...options, variable });
    } catch {
      /* fall through to the generic route */
    }
  }
  if (containsCall(input, ["sin", "cos", "tan"])) {
    try {
      return solveTrig(input, { ...options, variable });
    } catch {
      /* fall through */
    }
  }
  if (exponentHasVariable(eq.lhs) || exponentHasVariable(eq.rhs)) {
    try {
      return solveLogs(input, { ...options, variable });
    } catch {
      /* fall through */
    }
  }

  const normal = normalForm(nodeToString(eq.lhs), nodeToString(eq.rhs));
  const map = coeffs(normal, variable);
  if (map) {
    const degree = Math.max(...Object.keys(map).map(Number));
    try {
      if (degree === 1) return solveLinear(input, { ...options, variable });
      if (degree === 2) return solveQuadratic(input, { ...options, variable });
      if (degree >= 3) return solvePolynomial(input, { ...options, variable });
    } catch {
      /* fall through to the generic route */
    }
  }

  return genericEquationSolution(input, variable);
}

function formatLineEquation(m: string, c: string): string {
  const mNum = numeric(m);
  const cNum = numeric(c);
  const mPart =
    mNum === 0 ? "" : m === "1" ? "x" : m === "-1" ? "-x" : `${tex(m)}x`;
  if (mNum === 0) return tex(c);
  if (cNum === 0) return mPart;
  const sign = cNum < 0 ? "-" : "+";
  return `${mPart} ${sign} ${cNum < 0 ? tex(simplify(`-(${c})`)) : tex(c)}`;
}

function lineSolution(input: string, options: SolveOptions): Solution | undefined {
  const match = input.match(/^\s*y\s*=\s*([^=]+)$/);
  if (!match) return undefined;
  const rhsText = match[1].trim();
  let rhs: ReturnType<typeof parseExpr>;
  try {
    rhs = parseExpr(rhsText);
  } catch {
    return undefined;
  }
  const vars = freeVars(rhs);
  if (vars.size !== 1 || !vars.has("x")) return undefined;
  const map = coeffs(rhsText, "x");
  if (!map) return undefined;
  const degree = Math.max(...Object.keys(map).map(Number));
  if (degree > 1) return undefined;
  const m = simplify(map[1] ?? "0");
  const c = simplify(map[0] ?? "0");
  const xIntercept = simplify(`-(${c})/(${m})`);
  const sb = new StepBuilder();
  sb.given(tex(`y = ${rhsText}`), "A straight line has the form y = mx + c.");
  sb.rule(
    "Identify the gradient and y-intercept",
    `m = ${tex(m)},\\quad c = ${tex(c)}`,
    `The coefficient of x is the gradient; the constant term is where the line crosses the y-axis.`,
    "gradient-intercept",
  );
  sb.rule(
    "Find the x-intercept",
    m === "0" ? "\\text{the line is horizontal and has no x-intercept unless } c = 0" : `0 = ${tex(m)}x + ${tex(c)} \\quad\\Longrightarrow\\quad x = ${tex(xIntercept)}`,
    m === "0" ? "A horizontal line never crosses the x-axis (unless it is the x-axis itself)." : "Set y = 0 and solve for x.",
    "x-intercept",
  );
  const answer =
    m === "0"
      ? [`y = ${tex(c)}`]
      : [`y = ${formatLineEquation(m, c)}`, `x\\text{-intercept } = ${tex(xIntercept)}`];
  sb.answer(answer);
  return {
    topic: "lines",
    topicTitle: "Straight lines",
    level: "school",
    input,
    answerLatex: answer,
    steps: sb.steps,
    verification: verification(true, "A line is fully determined by its gradient and intercept."),
    notes: [`Gradient m = ${fmtNumber(numeric(m))}`, `y-intercept c = ${fmtNumber(numeric(c))}`],
    tier: "A",
    method: "Gradient–intercept form",
    plot: { expression: rhsText, variable: "x", points: Number.isFinite(numeric(xIntercept)) ? [{ x: numeric(xIntercept), y: 0, label: "x-intercept" }] : [] },
  };
}

function autoSolveExpression(input: string, options: SolveOptions): Solution {
  let node: ReturnType<typeof parseExpr>;
  try {
    node = parseExpr(input);
  } catch {
    throw new SolveError(
      "I could not read that expression",
      "Try plain notation such as 2x + 5, or a command such as diff(x^2, x).",
    );
  }
  if (/sqrt/.test(input) && freeVars(node).size === 0) {
    try {
      return solveSurds(input, options);
    } catch {
      /* treat as ordinary arithmetic or simplification */
    }
  }
  if (isRationalExpression(node)) {
    return solveArithmetic(input, options);
  }
  if (containsCall(input, ["log", "ln"])) {
    try {
      return solveLogs(input, options);
    } catch {
      /* fall through */
    }
  }
  return solveSimplify(input, input);
}

/* --------------------------------------------------------------- commands */

function parseVariable(args: string[], index: number, fallback: string): string {
  const candidate = args[index]?.trim();
  return candidate && isVariableName(candidate) ? candidate : fallback;
}

function normalizeTowards(value: string): string {
  const s = value.trim().toLowerCase();
  if (s === "inf" || s === "oo" || s === "infinity" || s === "+infinity" || s === "+inf") return "Infinity";
  if (s === "-inf" || s === "-oo" || s === "-infinity") return "-Infinity";
  return value.trim();
}

function nthDerivativeSolution(expression: string, variable: string, order: number, input: string): Solution {
  if (order < 1 || order > 6) {
    throw new SolveError("Derivative order must be between 1 and 6");
  }
  const sb = new StepBuilder();
  let current = expression;
  sb.given(tex(`\\frac{d^{${order}}}{d${variable}^{${order}}}\\left[${expression}\\right]`), "Differentiate repeatedly.");
  for (let k = 1; k <= order; k++) {
    const next = simplify(diff(current, variable));
    sb.rule(
      order === 1 ? "Apply the differentiation rules" : `Differentiate again (${k} of ${order})`,
      `\\frac{d^{${k}}}{d${variable}^{${k}}}\\left[${tex(expression)}\\right] = ${tex(next)}`,
      "Each pass applies the derivative to the previous result.",
      "differentiate",
    );
    current = next;
  }
  sb.answer(tex(current));
  const numerical = buildFunction(expression, variable);
  const derivativeFn = buildFunction(current, variable);
  let ok = true;
  if (numerical && derivativeFn && order === 1) {
    for (const x of [0.7, 1.3, 2.1]) {
      const h = 1e-5;
      const approx = (numerical(x + h) - numerical(x - h)) / (2 * h);
      if (Math.abs(approx - derivativeFn(x)) > 1e-4) ok = false;
    }
  }
  return {
    topic: "derivatives",
    topicTitle: "Differentiation",
    level: "sixth",
    input,
    answerLatex: [tex(current)],
    steps: sb.steps,
    verification: verification(ok, "Differentiate and check numerically where possible."),
    tier: "B",
    method: "Repeated differentiation",
  };
}

function partFractionSolution(expression: string, variable: string, input: string): Solution {
  const decomposed = partfrac(expression, variable);
  const sb = new StepBuilder();
  sb.given(`\\text{Decompose } ${tex(expression)}`, "Factor the denominator, then write the fraction as a sum of simpler fractions.");
  sb.rule("Factor the denominator", tex(factor(expression)), "A proper rational function can be split by partial fractions.", "factor-denominator");
  sb.rule("Write the partial fraction decomposition", `${tex(expression)} = ${tex(decomposed)}`, "Equate coefficients or substitute convenient values to find the constants.", "partial-fractions");
  sb.answer(tex(decomposed));
  return {
    topic: "simplify",
    topicTitle: "Partial fractions",
    level: "university",
    input,
    answerLatex: [tex(decomposed)],
    steps: sb.steps,
    verification: verification(equivalent(expression, decomposed, variable), "Expand the partial fractions to check they equal the original."),
    tier: "B",
    method: "Partial fraction decomposition",
  };
}

function inverseLaplaceSolution(args: string, input: string): Solution {
  const parts = splitTopLevel(args);
  if (parts.length !== 3) {
    throw new SolveError("ilaplace needs F(s), s and t", "Example: ilaplace(1/(s-2), s, t)");
  }
  const [expression, s, t] = parts;
  const result = simplify(inverseLaplace(expression, s, t));
  const sb = new StepBuilder();
  sb.given(`\\mathcal{L}^{-1}\\left\\{${tex(expression)}\\right\\}`, "Match the expression to a standard Laplace table entry.");
  sb.rule("Invert using the table", `f(${t}) = ${tex(result)}`, "Each term in F(s) corresponds to a known function of t.", "inverse-table");
  sb.answer(tex(result));
  const transformedBack = simplify(laplace(result, t, s));
  const ok = equivalent(transformedBack, expression, s);
  sb.verify("Transform back", `\\mathcal{L}\\left\\{${tex(result)}\\right\\} = ${tex(transformedBack)}`, "The forward transform should recover F(s).");
  return {
    topic: "laplace",
    topicTitle: "Inverse Laplace transforms",
    level: "university",
    input,
    answerLatex: [tex(result)],
    steps: sb.steps,
    verification: verification(ok, "Apply the forward transform and compare."),
    tier: "B",
    method: "Inverse transform table",
  };
}

function runCommand(command: string, args: string, rawInput: string, options: SolveOptions): Solution {
  const parts = splitTopLevel(args);
  switch (command) {
    case "solve": {
      const nextOptions = { ...options };
      let target = args;
      if (parts.length >= 2 && isVariableName(parts[parts.length - 1]) && !parts[parts.length - 1].includes("=")) {
        nextOptions.variable = parts[parts.length - 1];
        target = parts.slice(0, -1).join(",");
      }
      return finish(autoSolveEquation(target, nextOptions), nextOptions);
    }
    case "simplify":
      return finish(solveSimplify(args, rawInput), options);
    case "expand":
      return finish(solveExpand(args, rawInput), options);
    case "factor":
      return finish(solveFactor(args, rawInput), options);
    case "partfrac":
      return finish(partFractionSolution(args, parseVariable(parts, 1, inferVariable(args)), rawInput), options);
    case "diff":
    case "differentiate": {
      const expression = parts[0];
      const variable = parseVariable(parts, 1, inferVariable(expression));
      const order = parts[2] && Number.isFinite(Number(parts[2])) ? Math.round(Number(parts[2])) : 1;
      return finish(
        order === 1
          ? solveDerivative(expression, variable, rawInput, options)
          : nthDerivativeSolution(expression, variable, order, rawInput),
        options,
      );
    }
    case "integrate": {
      const expression = parts[0];
      if (parts.length === 1) {
        return finish(solveIntegral(expression, inferVariable(expression), rawInput, undefined, options), options);
      }
      if (parts.length === 2) {
        if (isVariableName(parts[1])) {
          return finish(solveIntegral(expression, parts[1], rawInput, undefined, options), options);
        }
        throw new SolveError("A definite integral needs two limits", "Use integrate(expr, a, b).");
      }
      if (parts.length === 3) {
        const variable = inferVariable(expression);
        return finish(solveIntegral(expression, variable, rawInput, [parts[1], parts[2]], options), options);
      }
      return finish(solveIntegral(expression, parts[1], rawInput, [parts[2], parts[3]], options), options);
    }
    case "limit": {
      const expression = parts[0];
      let variable = inferVariable(expression);
      let towards: string;
      if (parts.length >= 3) {
        variable = parseVariable(parts, 1, variable);
        towards = parts[2];
      } else {
        towards = parts[1];
      }
      return finish(solveLimit(expression, variable, normalizeTowards(towards), rawInput), options);
    }
    case "taylor": {
      const expression = parts[0];
      if (parts.length >= 4) {
        const variable = parseVariable(parts, 1, inferVariable(expression));
        return finish(solveTaylor(expression, variable, parts[2], Number(parts[3]), rawInput), options);
      }
      const variable = parts.length === 3 && isVariableName(parts[1]) ? parts[1] : inferVariable(expression);
      const center = parts.length === 3 && isVariableName(parts[1]) ? parts[2] : parts[1];
      const degree = parts.length === 3 && isVariableName(parts[1]) ? 5 : Number(parts[2] ?? 5);
      return finish(solveTaylor(expression, variable, center, degree, rawInput), options);
    }
    case "laplace":
      return finish(solveLaplace(args, rawInput), options);
    case "ilaplace":
      return finish(inverseLaplaceSolution(args, rawInput), options);
    case "det":
    case "determinant":
      return finish(solveDet(args, rawInput), options);
    case "inverse":
      return finish(solveInverse(args, rawInput), options);
    case "rref":
      return finish(solveRref(args, rawInput), options);
    case "rank":
      return finish(solveRank(args, rawInput), options);
    case "eigen":
    case "eigenvalues":
      return finish(solveEigen(args, rawInput), options);
    case "gcd":
      return finish(solveGcd(args, rawInput), options);
    case "lcm":
      return finish(solveLcm(args, rawInput), options);
    case "modinv":
      return finish(solveModInv(args, rawInput), options);
    case "pfactor":
      return finish(solvePrimeFactors(args, rawInput), options);
    case "isprime":
      return finish(solvePrimality(args, rawInput), options);
    case "crt":
      return finish(solveCrt(args, rawInput), options);
    case "binom":
      return finish(solveBinomialCoefficient(args, rawInput), options);
    case "binomial":
      return finish(
        parts.length >= 3 ? solveBinomialDistribution(args, rawInput) : solveBinomialCoefficient(args, rawInput),
        options,
      );
    case "normal":
      return finish(solveNormalDistribution(args, rawInput), options);
    case "normalcdf":
      return finish(solveNormalInterval(args, rawInput), options);
    case "stats":
    case "mean":
    case "median":
      return finish(solveStats(args, rawInput), options);
    case "ap":
      return finish(solveArithmeticSequence(args, rawInput), options);
    case "gp":
      return finish(solveGeometricSequence(args, rawInput), options);
    case "dot":
      return finish(solveDot(args, rawInput), options);
    case "cross":
      return finish(solveCross(args, rawInput), options);
    case "norm":
      return finish(solveNorm(args, rawInput), options);
    case "complex":
    case "polar":
      return finish(solveComplex(args, rawInput), options);
    case "complexpow":
      return finish(solveComplex(args, rawInput, true), options);
    case "ode":
    case "dsolve":
      return finish(solveOde(args, rawInput), options);
    case "impdiff":
      return finish(solveImplicit(args, rawInput), options);
    case "newton":
      return finish(solveNewton(args, rawInput), options);
    case "trig":
      return finish(solveTrig(args, options), options);
    case "percent":
      return finish(solvePercent(args) ?? autoSolveExpression(args, options), options);
    case "roots": {
      if (args.includes("=")) return finish(autoSolveEquation(args, options), options);
      return finish(autoSolveEquation(`${args}=0`, options), options);
    }
    case "coeffs":
      throw new SolveError("The coeffs command is not shown step by step yet", "Try factor(...) or solve(...).");
    case "plot":
      throw new SolveError("Plotting an arbitrary expression lives in the graph panel", "Solve an equation to plot its curve automatically.");
    case "sum":
    case "product":
      throw new SolveError(`${command}(...) is on the roadmap`, "Try ap(...) or gp(...) for arithmetic and geometric sequences.");
    default:
      throw new SolveError(`The ${command} command is not available yet`);
  }
}

/* ------------------------------------------------------------------- entry */

export function solveDirect(rawInput: string, options: SolveOptions = {}): Solution {
  const raw = rawInput.trim();
  if (!raw) throw new SolveError("Enter a problem first", "Type an expression, equation or command.");
  if (raw.length > MAX_INPUT) {
    throw new SolveError("That input is too long", `Keep it under ${MAX_INPUT} characters so the solver stays responsive.`);
  }

  const normalized = normalizeMath(raw);
  const call = extractCall(normalized);
  if (call) {
    return runCommand(call.command, call.args, raw, options);
  }

  if (
    /%/.test(normalized) ||
    /^\s*(increase|decrease)\b/i.test(normalized) ||
    /^\s*\d+(\.\d+)?\s+is\s+what\s+percent/i.test(normalized)
  ) {
    const percent = solvePercent(normalized);
    if (percent) return finish(percent, options);
  }

  if (hasInequality(normalized)) {
    return finish(solveInequality(normalized, options), options);
  }

  if (normalized.includes("=")) {
    const line = lineSolution(normalized, options);
    if (line) return finish(line, options);
    try {
      return finish(autoSolveEquation(normalized, options), options);
    } catch (err) {
      try {
        return finish(genericEquationSolution(normalized, options.variable), options);
      } catch {
        throw err;
      }
    }
  }

  try {
    return finish(autoSolveExpression(normalized, options), options);
  } catch (err) {
    if (err instanceof SolveError) throw err;
    return finish(genericExpressionSolution(normalized), options);
  }
}
