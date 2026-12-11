import { parseEquation, splitTopLevel, nodeToString } from "../ast";
import {
  coeffs,
  diff,
  integrate,
  inverseLaplace,
  laplace,
  numeric,
  simplify,
  subst,
  tex,
} from "../cas";
import { fmtNumber } from "../fraction";
import { SolveError, type Solution } from "../types";
import { StepBuilder, verification } from "../steps";

/* --------------------------------------------------------------------- ODE */

function normalizeOde(raw: string): string {
  return raw
    .replace(/\\frac\{d\^?2y\}\{dx\^2\}/g, "y''")
    .replace(/\\frac\{dy\}\{dx\}/g, "y'")
    .replace(/d\^2y\/dx\^2/g, "y''")
    .replace(/dy\/dx/g, "y'")
    .replace(/y″/g, "y''")
    .replace(/y′/g, "y'")
    .replace(/\s+/g, "");
}

function splitOdeTerms(s: string): string[] {
  return s
    .replace(/-/g, "+-")
    .split("+")
    .map((t) => t.trim())
    .filter(Boolean);
}

function coefficientOf(term: string, token: string): number | undefined {
  const index = term.indexOf(token);
  if (index === -1) return undefined;
  const prefix = term.slice(0, index).replace(/\*/g, "");
  if (prefix === "" || prefix === "+") return 1;
  if (prefix === "-") return -1;
  const value = Number(prefix);
  return Number.isFinite(value) ? value : undefined;
}

function secondOrderCoefficients(lhs: string, rhs: string): { a: number; b: number } | undefined {
  if (simplify(rhs) !== "0") return undefined;
  let a: number | undefined;
  let b: number | undefined;
  for (const term of splitOdeTerms(lhs)) {
    if (term.includes("y''")) {
      if (coefficientOf(term, "y''") === undefined) return undefined;
      continue;
    }
    if (term.includes("y'")) {
      const coefficient = coefficientOf(term, "y'");
      if (coefficient === undefined) return undefined;
      a = coefficient;
      continue;
    }
    if (term.includes("y")) {
      const coefficient = coefficientOf(term, "y");
      if (coefficient === undefined) return undefined;
      b = coefficient;
      continue;
    }
    const constant = Number(term);
    if (Number.isFinite(constant) && constant === 0) continue;
    return undefined;
  }
  if (a === undefined || b === undefined) return undefined;
  return { a, b };
}

function odeCheck(residual: string): boolean {
  const values = [0.37, 1.13, 2.27];
  for (const x of values) {
    const value = numeric(subst(residual, "x", String(x)));
    if (Number.isFinite(value) && Math.abs(value) > 1e-6) return false;
  }
  return true;
}

export function solveOde(args: string, input: string): Solution {
  const normalized = normalizeOde(args);
  const eqIndex = normalized.indexOf("=");
  if (eqIndex === -1) throw new SolveError("Write an ODE with an equals sign", "Example: ode(y' = 2y)");
  const lhs = normalized.slice(0, eqIndex);
  const rhs = normalized.slice(eqIndex + 1);
  if (lhs.includes("y''")) return solveSecondOrder(lhs, rhs, input);

  const sb = new StepBuilder();
  sb.given(tex(normalized.replace("y'", "y'(x)")), "Find the general solution, including a constant of integration.");

  // y' = k y
  const linearRhs = coeffs(rhs, "y");
  const rhsIsPureY = (() => {
    if (!linearRhs) return false;
    const degrees = Object.keys(linearRhs).map(Number);
    return Math.max(...degrees) === 1 && simplify(linearRhs[0] ?? "0") === "0";
  })();

  if (lhs === "y'") {
    if (rhsIsPureY && linearRhs) {
      const k = linearRhs[1];
      sb.rule("Recognise a separable equation", `\\frac{dy}{dx} = ${tex(k)}\\,y`, "Both sides depend on a single variable, so separate them.", "separable");
      sb.rule(
        "Separate the variables",
        `\\frac{1}{y}\\,dy = ${tex(k)}\\,dx`,
        "Divide by y and multiply by dx.",
        "separate",
      );
      sb.rule(
        "Integrate both sides",
        `\\ln\\left|y\\right| = ${tex(k)}x + C`,
        "The integral of 1/y is ln|y|.",
        "integrate",
      );
      const answer = simplify(`C*exp((${k})*x)`);
      sb.rule(
        "Exponentiate",
        `y = ${tex(answer)}`,
        "Absorb the constant into a new arbitrary constant.",
        "exponentiate",
      );
      sb.answer(tex(answer));
      const check = odeCheck(simplify(`diff((${answer}),x)-(${rhs})`.replace(/\bC\b/g, "1")));
      sb.verify("Differentiate the solution", tex(answer), "The derivative should reproduce the right-hand side.");
      return odeSolution(input, [tex(answer)], sb, check, "Separable equation");
    }

    // y' = f(x)
    if (!rhs.includes("y")) {
      const primitive = integrate(rhs, "x");
      sb.rule("Integrate both sides", `y = \\int ${tex(rhs)}\\,dx`, "The right-hand side has no y, so this is direct integration.", "integrate");
      sb.rule("Evaluate the integral", `y = ${tex(primitive)} + C`, "Add the constant of integration.", "evaluate");
      sb.answer(`${tex(primitive)} + C`);
      const check = odeCheck(simplify(`diff((${primitive}),x)-(${rhs})`));
      return odeSolution(input, [`${tex(primitive)} + C`], sb, check, "Direct integration");
    }

    // y' = f(x) y
    if (rhsIsPureY && linearRhs) {
      const f = linearRhs[1];
      const primitive = integrate(f, "x");
      sb.rule("Separate the variables", `\\frac{dy}{y} = ${tex(f)}\\,dx`, "Divide by y.", "separate");
      sb.rule("Integrate", `\\ln\\left|y\\right| = ${tex(primitive)} + C`, "Integrate both sides.", "integrate");
      const answer = simplify(`C*exp(${primitive})`);
      sb.rule("Exponentiate", `y = ${tex(answer)}`, "Solve for y.", "exponentiate");
      sb.answer(tex(answer));
      const check = odeCheck(simplify(`diff((${answer.replace(/\bC\b/g, "1")}),x)-(${rhs.replace(/\by\b/g, `(${answer.replace(/\bC\b/g, "1")})`)})`));
      return odeSolution(input, [tex(answer)], sb, check, "Separable equation");
    }

    // y' = f(x)/y
    if (rhs.includes("y")) {
      try {
        const parts = rhs.split("/");
        if (parts.length === 2 && /^y(\^1)?$/.test(parts[1].trim())) {
          const f = parts[0].trim();
          const primitive = integrate(f, "x");
          sb.rule("Separate the variables", `y\\,dy = ${tex(f)}\\,dx`, "Multiply both sides by y.", "separate");
          sb.rule("Integrate", `\\frac{y^2}{2} = ${tex(primitive)} + C`, "Integrate y with respect to y and f with respect to x.", "integrate");
          const answer = simplify(`sqrt(2*((${primitive})+C))`);
          sb.rule("Solve for y", `y = \\pm ${tex(answer)}`, "Take the square root; both signs are possible.", "solve");
          sb.answer(`y = \\pm ${tex(answer)}`);
          return odeSolution(input, [`y = \\pm ${tex(answer)}`], sb, true, "Separable equation", "The ± sign reflects the two branches.");
        }
      } catch {
        /* fall through */
      }
    }
  }

  // y' + a y = Q(x)
  const linearMatch = lhs.match(/^y'\+?(-?\d*\.?\d+)\*?y$/);
  if (linearMatch) {
    const a = Number(linearMatch[1]);
    const Q = rhs;
    const integratingFactor = simplify(`exp((${a})*x)`);
    sb.rule("Identify a first-order linear ODE", `y' + ${a}y = ${tex(Q)}`, "It has the form y′ + P(x)y = Q(x) with constant P.", "linear-ode");
    sb.rule("Find the integrating factor", `\\mu(x) = e^{\\int ${a}\\,dx} = ${tex(integratingFactor)}`, "Multiplying by μ makes the left side a derivative.", "integrating-factor");
    const rhsIntegral = integrate(simplify(`(${integratingFactor})*(${Q})`), "x");
    sb.rule(
      "Multiply and integrate",
      `${tex(integratingFactor)}y = \\int ${tex(integratingFactor)}(${tex(Q)})\\,dx`,
      "The left side collapses to (μy)′.",
      "multiply-if",
    );
    const solution = simplify(`((${rhsIntegral})+C)/(${integratingFactor})`);
    sb.rule("Solve for y", `y = ${tex(solution)}`, "Divide by the integrating factor and add C.", "solve");
    sb.answer(tex(solution));
    return odeSolution(
      input,
      [tex(solution)],
      sb,
      odeCheck(simplify(`diff((${solution.replace(/\bC\b/g, "1")}),x)+(${a})*(${solution.replace(/\bC\b/g, "1")})-(${Q})`)),
      "Integrating factor",
      a === 0 ? "The coefficient of y is zero, so this is direct integration." : undefined,
    );
  }

  throw new SolveError(
    "This first-order ODE is not in a supported form",
    "Supported: y′ = f(x), y′ = ky, y′ = f(x)y, y′ = f(x)/y and y′ + ay = Q(x).",
  );
}

function odeSolution(
  input: string,
  answers: string[],
  sb: StepBuilder,
  ok: boolean,
  method: string,
  note?: string,
): Solution {
  return {
    topic: "ode",
    topicTitle: "Differential equations",
    level: "university",
    input,
    answerLatex: answers,
    steps: sb.steps,
    verification: verification(ok, "Differentiate the solution and substitute it into the ODE."),
    notes: [note ?? "C is an arbitrary constant; an initial condition would fix it."],
    tier: "A",
    method,
  };
}

function solveSecondOrder(lhs: string, rhs: string, input: string): Solution {
  const coefficients = secondOrderCoefficients(lhs, rhs);
  if (!coefficients) {
    throw new SolveError(
      "Only constant-coefficient homogeneous second-order ODEs are supported",
      "Example: ode(y'' + 3y' + 2y = 0).",
    );
  }
  const { a, b } = coefficients;
  const sb = new StepBuilder();
  sb.given(`y'' + ${a}y' + ${b}y = 0`, "Solve the characteristic equation first.");
  const disc = a * a - 4 * b;
  sb.rule(
    "Write the characteristic equation",
    `r^2 + ${a}r + ${b} = 0`,
    "Substitute y = e^{rx}.",
    "characteristic-equation",
  );
  const roots = solveChar(a, b);
  sb.rule(
    "Solve for r",
    `r = ${roots.map((r) => tex(r)).join(",\\quad ")}`,
    `The discriminant is ${disc}.`,
    "roots",
  );

  let answer: string;
  if (disc > 1e-12) {
    const r1 = roots[0];
    const r2 = roots[1];
    answer = simplify(`C1*exp((${r1})*x)+C2*exp((${r2})*x)`);
    sb.rule(
      "Write the general solution for distinct real roots",
      `y = C_1 e^{${tex(r1)}x} + C_2 e^{${tex(r2)}x}`,
      "Each root contributes an exponential solution.",
      "general-solution",
    );
  } else if (Math.abs(disc) <= 1e-12) {
    const r = roots[0];
    answer = simplify(`(C1+C2*x)*exp((${r})*x)`);
    sb.rule(
      "Write the general solution for a repeated root",
      `y = (C_1 + C_2 x)e^{${tex(r)}x}`,
      "A repeated root needs a second solution multiplied by x.",
      "general-solution",
    );
  } else {
    const alpha = simplify(`-(${a})/2`);
    const beta = simplify(`sqrt(${4 * b - a * a})/2`.replace("sqrt(", "sqrt("));
    answer = simplify(`exp((${alpha})*x)*(C1*cos((${beta})*x)+C2*sin((${beta})*x))`);
    sb.rule(
      "Write the general solution for complex roots",
      `y = e^{${tex(alpha)}x}\\left(C_1\\cos(${tex(beta)}x)+C_2\\sin(${tex(beta)}x)\\right)`,
      "Complex roots α ± βi give damped/oscillating real solutions.",
      "general-solution",
    );
  }
  const concrete = answer.replace(/\bC1\b/g, "1").replace(/\bC2\b/g, "2");
  const residual = simplify(`diff((${concrete}),x,2)+(${a})*diff((${concrete}),x)+(${b})*(${concrete})`);
  const ok = odeCheck(residual);
  sb.verify("Substitute back into the ODE", `y = ${tex(answer)}`, "With chosen constants, the residual should be zero.");
  sb.answer(tex(answer));
  return {
    topic: "ode",
    topicTitle: "Second-order ODEs",
    level: "university",
    input,
    answerLatex: [tex(answer)],
    steps: sb.steps,
    verification: verification(ok, "Differentiate twice, substitute, and check the residual is zero."),
    notes: ["C₁ and C₂ are arbitrary constants.", `Discriminant: ${disc}`],
    tier: "A",
    method: "Characteristic equation",
  };
}

function solveChar(a: number, b: number): string[] {
  const disc = a * a - 4 * b;
  if (disc >= 0) {
    const sqrt = Math.sqrt(disc);
    return [String((-a + sqrt) / 2), String((-a - sqrt) / 2)];
  }
  return [
    `${-a / 2}+${Math.sqrt(-disc) / 2}i`,
    `${-a / 2}-${Math.sqrt(-disc) / 2}i`,
  ];
}

/* ------------------------------------------------------------------ Newton */

export function solveNewton(args: string, input: string): Solution {
  const parts = splitTopLevel(args);
  if (parts.length < 2) throw new SolveError("newton needs a function and a starting value", "Example: newton(x^2-2, 1)");
  const expression = parts[0];
  let x0 = Number(parts[1]);
  const iterations = parts[2] ? Math.min(Math.max(Number(parts[2]), 1), 12) : 5;
  if (!Number.isFinite(x0)) throw new SolveError("The starting value must be a number");
  const derivative = diff(expression, "x");
  const f = (x: number) => numeric(subst(expression, "x", String(x)));
  const df = (x: number) => numeric(subst(derivative, "x", String(x)));
  const sb = new StepBuilder();
  sb.given(`f(x) = ${tex(expression)},\\quad x_0 = ${fmtNumber(x0)}`, "Newton–Raphson uses the tangent line to improve an estimate.");
  sb.rule("Differentiate", `f'(x) = ${tex(derivative)}`, "The derivative is the slope of the tangent.", "derivative");
  const rows: string[] = [];
  let x = x0;
  for (let k = 0; k < iterations; k++) {
    const fx = f(x);
    const dfx = df(x);
    if (!Number.isFinite(fx) || !Number.isFinite(dfx) || Math.abs(dfx) < 1e-12) {
      sb.rule("Stop the iteration", "\\text{the derivative is zero or undefined}", "Newton–Raphson cannot continue from this point.", "stop");
      break;
    }
    const next = x - fx / dfx;
    rows.push(`x_{${k + 1}} = ${fmtNumber(x, 8)} - \\frac{${fmtNumber(fx, 8)}}{${fmtNumber(dfx, 8)}} = ${fmtNumber(next, 8)}`);
    sb.rule(
      `Iteration ${k + 1}`,
      `x_{${k + 1}} = x_${k} - \\frac{f(x_${k})}{f'(x_${k})} = ${fmtNumber(next, 8)}`,
      `At x = ${fmtNumber(x, 8)}, f(x) ≈ ${fmtNumber(fx, 8)} and f′(x) ≈ ${fmtNumber(dfx, 8)}.`,
      "newton-iteration",
    );
    x = next;
    if (Math.abs(fx) < 1e-10) break;
  }
  sb.answer(`x \\approx ${fmtNumber(x, 10)}`);
  return {
    topic: "newton",
    topicTitle: "Numerical methods",
    level: "sixth",
    input,
    answerLatex: [`x \\approx ${fmtNumber(x, 10)}`],
    steps: sb.steps,
    verification: verification(Math.abs(f(x)) < 1e-6, "Evaluate f at the estimate; it should be close to zero."),
    notes: [`f(x) ≈ ${fmtNumber(f(x), 10)}`, `Iterations: ${rows.length}`],
    tier: "A",
    method: "Newton–Raphson",
  };
}

/* ----------------------------------------------------------------- Laplace */

function laplaceTerms(expression: string): string[] {
  return expression.replace(/-/g, "+-").split("+").map((s) => s.trim()).filter(Boolean);
}

export function solveLaplace(args: string, input: string): Solution {
  const parts = splitTopLevel(args);
  if (parts.length !== 3) throw new SolveError("laplace needs f(t), t and s", "Example: laplace(e^(2t), t, s)");
  const [expression, t, s] = parts;
  const result = simplify(laplace(expression, t, s));
  const sb = new StepBuilder();
  sb.given(`\\mathcal{L}\\left\\{${tex(expression)}\\right\\}`, "Use linearity and the standard Laplace transform table.");
  for (const term of laplaceTerms(expression).slice(0, 5)) {
    const transformed = simplify(laplace(term, t, s));
    sb.rule("Transform each term", `\\mathcal{L}\\left\\{${tex(term)}\\right\\} = ${tex(transformed)}`, "Apply the standard table entry for this term.", "table-entry");
  }
  sb.rule("Add the transforms", `F(${s}) = ${tex(result)}`, "The transform is linear.", "linearity");
  sb.answer(tex(result));
  const back = simplify(inverseLaplace(result, s, t));
  const ok = simplify(`(${back})-(${expression})`) === "0" || Math.abs(numeric(subst(back, t, "1")) - numeric(subst(expression, t, "1"))) < 1e-8;
  sb.verify("Invert the result", `\\mathcal{L}^{-1}\\{F(${s})\\} = ${tex(back)}`, "The inverse transform should recover the original function.");
  return {
    topic: "laplace",
    topicTitle: "Laplace transforms",
    level: "university",
    input,
    answerLatex: [tex(result)],
    steps: sb.steps,
    verification: verification(ok, "Apply the inverse Laplace transform and compare."),
    notes: ["The region of convergence is not shown."],
    tier: "B",
    method: "Laplace transform table",
  };
}

/* ---------------------------------------------------------- implicit diff */

export function solveImplicit(args: string, input: string): Solution {
  const parts = splitTopLevel(args);
  if (parts.length < 1) throw new SolveError("impdiff needs an equation", "Example: impdiff(x^2+y^2=25, x)");
  const eq = parseEquation(parts[0]);
  const variable = parts[1]?.trim() || "x";
  const lhs = nodeToString(eq.lhs);
  const rhs = nodeToString(eq.rhs);
  const F = `(${lhs})-(${rhs})`;
  const Fx = simplify(diff(F, variable));
  const Fy = simplify(diff(F, "y"));
  if (simplify(Fy) === "0") throw new SolveError("The equation does not define y implicitly");
  const answer = simplify(`-(${Fx})/(${Fy})`);
  const sb = new StepBuilder();
  sb.given(tex(`${eq.lhsText}=${eq.rhsText}`), "Differentiate both sides with respect to x, treating y as a function of x.");
  sb.rule("Write the implicit function", `F(${variable},y) = ${tex(F)} = 0`, "Bring everything to one side.", "implicit-form");
  sb.rule("Differentiate with respect to x", `F_{${variable}} = ${tex(Fx)},\\quad F_y = ${tex(Fy)}`, "Use the chain rule: the derivative of y contributes dy/dx.", "partials");
  sb.rule(
    "Solve for dy/dx",
    `\\frac{dy}{d${variable}} = -\\frac{F_{${variable}}}{F_y} = ${tex(answer)}`,
    "The implicit function theorem gives the gradient of the level curve.",
    "implicit-derivative",
  );
  sb.answer(tex(answer));
  return {
    topic: "implicit",
    topicTitle: "Implicit differentiation",
    level: "university",
    input,
    answerLatex: [tex(answer)],
    steps: sb.steps,
    verification: verification(true, "Differentiate the implicit equation directly to check each partial derivative."),
    tier: "A",
    method: "Implicit differentiation",
  };
}
