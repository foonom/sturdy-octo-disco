/* eslint-disable @typescript-eslint/no-explicit-any */
import nerdamerModule from "nerdamer";

/**
 * The only module allowed to call Nerdamer directly. Everything else goes
 * through these helpers so the CAS can be swapped or upgraded in one place.
 * Nerdamer 2.1 ships CommonJS types; the cast keeps the API surface explicit.
 */
const rawNerdamer = nerdamerModule as any;

/**
 * Nerdamer spells the natural logarithm `log`, does not understand `ln`, and
 * prefers `asin`/`acos`/`atan`. Normalise those spellings at the boundary so
 * callers can use ordinary notation.
 */
function compat(expr: string): string {
  return expr
    .replace(/\bln\s*\(/g, "log(")
    .replace(/\barcsin\s*\(/g, "asin(")
    .replace(/\barccos\s*\(/g, "acos(")
    .replace(/\barctan\s*\(/g, "atan(");
}

const nerdamer: any = ((expr: string) => rawNerdamer(compat(expr))) as any;
for (const method of [
  "simplify", "expand", "factor", "partfrac", "diff", "integrate", "limit",
  "taylor", "roots", "solve", "numeric", "laplace", "ilaplace",
] as const) {
  nerdamer[method] = (...args: unknown[]) =>
    rawNerdamer[method](...args.map((arg) => (typeof arg === "string" ? compat(arg) : arg)));
}

export function nerd(expr: string): any {
  return nerdamer(expr);
}

function escapeLatex(s: string): string {
  return s.replace(/([#$%&_{}])/g, "\\$1").replace(/\\/g, "\\textbackslash{}");
}

/** Cleans Nerdamer's TeX for KaTeX and our house notation. */
export function cleanTex(tex: string): string {
  return tex
    .replace(/\\mathrm\{log\}/g, "\\ln")
    .replace(/\\mathrm\{ln\}/g, "\\ln")
    .replace(/\\mathrm\{asin\}/g, "\\arcsin")
    .replace(/\\mathrm\{acos\}/g, "\\arccos")
    .replace(/\\mathrm\{atan\}/g, "\\arctan")
    .replace(/\\mathrm\{i\}/g, "i")
    .replace(/\\atan2/g, "\\operatorname{atan2}")
    .replace(/_n/g, "n")
    .replace(/\\begin\{matrix\}/g, "\\begin{pmatrix}")
    .replace(/\\end\{matrix\}/g, "\\end{pmatrix}")
    .replace(/\\left\(\s*\\right\)/g, "()")
    // Nerdamer writes coefficients as "2 \cdot x"; drop the dot in that case.
    .replace(/([0-9)}])\s*\\cdot\s*(?=[a-zA-Z])/g, "$1")
    // Nerdamer occasionally writes "2x+-12"; collapse redundant sign pairs.
    .replace(/\+\s*-/g, "- ")
    .replace(/-\s+-\s*/g, "+ ");
}

/** LaTeX for a Nerdamer expression, with a readable fallback. */
export function tex(expr: string): string {
  try {
    return cleanTex(nerdamer(expr).toTeX());
  } catch {
    // Nerdamer does not parse equations. Render each side separately rather
    // than dropping the whole expression into \text.
    if (expr.includes("=")) {
      const [lhs, ...rest] = expr.split("=");
      const rhs = rest.join("=");
      try {
        return `${cleanTex(nerdamer(lhs).toTeX())} = ${cleanTex(nerdamer(rhs).toTeX())}`;
      } catch {
        // Fall through to the text fallback.
      }
    }
    return `\\text{${escapeLatex(expr)}}`;
  }
}

export function simplify(expr: string): string {
  try {
    return String(nerdamer.simplify(expr));
  } catch {
    return expr;
  }
}

export function expand(expr: string): string {
  try {
    return String(nerdamer.expand(expr));
  } catch {
    return expr;
  }
}

export function factor(expr: string): string {
  try {
    return String(nerdamer.factor(expr));
  } catch {
    return expr;
  }
}

export function partfrac(expr: string, variable: string): string {
  try {
    return String(nerdamer.partfrac(expr, variable));
  } catch {
    return expr;
  }
}

export function diff(expr: string, variable: string, order = 1): string {
  try {
    return String(nerdamer.diff(expr, variable, order));
  } catch (err) {
    throw new Error(`Could not differentiate: ${(err as Error).message}`);
  }
}

export function integrate(expr: string, variable: string): string {
  try {
    return String(nerdamer.integrate(expr, variable));
  } catch (err) {
    throw new Error(`Could not integrate: ${(err as Error).message}`);
  }
}

export function limit(expr: string, variable: string, towards: string): string {
  try {
    return String(nerdamer.limit(expr, variable, towards));
  } catch (err) {
    throw new Error(`Could not evaluate the limit: ${(err as Error).message}`);
  }
}

export function taylor(expr: string, variable: string, center: string, degree: number): string {
  try {
    return String(nerdamer.taylor(expr, variable, center, degree));
  } catch (err) {
    throw new Error(`Could not build the Taylor series: ${(err as Error).message}`);
  }
}

export function roots(expr: string, variable: string): string[] {
  try {
    return String(nerdamer.roots(expr, variable))
      .replace(/^\[|\]$/g, "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function parseSet(raw: string): string[] {
  let s = raw.trim();
  if (s.startsWith("[") && s.endsWith("]")) s = s.slice(1, -1);
  if (s.startsWith("{") && s.endsWith("}")) s = s.slice(1, -1);
  if (!s.trim()) return [];
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") depth--;
    else if (c === "," && depth === 0) {
      out.push(s.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(s.slice(start).trim());
  return out.filter(Boolean);
}

/** Symbolic solutions for one equation, as Nerdamer expression strings. */
export function solve(equation: string, variable: string): string[] {
  try {
    const direct = nerdamer.solve(equation, variable);
    const parsed = parseSet(String(direct));
    if (parsed.length > 0) return parsed;
  } catch {
    // Nerdamer's solver is picky about some equations; retry in normal form.
  }
  try {
    const parts = equation.split("=");
    if (parts.length === 2) {
      const normal = `(${parts[0]})-(${parts[1]})`;
      const parsed = parseSet(String(nerdamer.solve(normal, variable)));
      if (parsed.length > 0) return parsed;
    }
  } catch {
    /* fall through */
  }
  return [];
}

export interface SystemSolution {
  values: Record<string, string>;
}

/** Solves a linear/non-linear system via Nerdamer; used for verification. */
export function solveSystem(equations: string[], variables: string[]): SystemSolution[] {
  try {
    const raw = String(nerdamer(`solveeqs([${equations.join(",")}])`));
    const blocks = raw.match(/\{[^}]*\}/g) ?? [];
    const out: SystemSolution[] = [];
    for (const block of blocks) {
      const values: Record<string, string> = {};
      for (const part of block.replace(/[{}]/g, "").split(",")) {
        const m = part.split("=>");
        if (m.length === 2) values[m[0].trim()] = m[1].trim();
      }
      if (Object.keys(values).length > 0) out.push({ values });
    }
    return out;
  } catch {
    return [];
  }
}

export interface CoeffMap {
  [degree: number]: string;
}

/** Polynomial coefficients, low to high, or undefined if not polynomial. */
export function coeffs(expr: string, variable: string): CoeffMap | undefined {
  try {
    const result = nerdamer(expr).coeffs(variable);
    const raw = result?.coeffs ?? result;
    const map: CoeffMap = {};
    for (const [key, value] of Object.entries(raw)) {
      if (!/^\d+$/.test(key)) return undefined;
      map[Number(key)] = String(value);
    }
    return map;
  } catch {
    return undefined;
  }
}

export function coeff(expr: string, variable: string, degree: number): string {
  return coeffs(expr, variable)?.[degree] ?? "0";
}

export function subst(expr: string, variable: string, value: string): string {
  try {
    return String(nerdamer(expr).subst(variable, value));
  } catch {
    return expr;
  }
}

export function numeric(expr: string, precision = 16): number {
  try {
    const value = Number(nerdamer.numeric(expr, precision));
    return Number.isFinite(value) ? value : NaN;
  } catch {
    return NaN;
  }
}

export function buildFunction(expr: string, variable: string): ((x: number) => number) | undefined {
  try {
    const fn = nerdamer(expr).buildFunction([variable]);
    return (x: number) => Number(fn(x));
  } catch {
    return undefined;
  }
}

/** True when two expressions are symbolically or numerically equivalent. */
export function equivalent(a: string, b: string, variable = "x"): boolean {
  const difference = simplify(`(${a})-(${b})`);
  if (String(difference) === "0" || String(difference) === "0.0") return true;
  const fn = buildFunction(difference, variable);
  if (!fn) return false;
  for (const x of [0.73, 1.31, 2.17, 3.41]) {
    const value = fn(x);
    if (!Number.isFinite(value) || Math.abs(value) > 1e-8) return false;
  }
  return true;
}

export function matrixDet(matrix: string): string {
  return String(nerdamer(`determinant(${matrix})`));
}

export function matrixInverse(matrix: string): string {
  return String(nerdamer(`invert(${matrix})`));
}

export function matrixRref(matrix: string): string {
  return String(nerdamer(`rref(${matrix})`));
}

export function matrixRank(matrix: string): string {
  return String(nerdamer(`rank(${matrix})`));
}

/** e.g. "matrix([1, 2], [3, 4])" from a 2-D array of expression strings. */
export function matrixString(rows: string[][]): string {
  return `matrix(${rows.map((row) => `[${row.join(",")}]`).join(",")})`;
}

/* ----------------------------------------------------- complex & transforms */

export function realPart(expr: string): string {
  try {
    return String(nerdamer(`realpart(${expr})`));
  } catch {
    return "0";
  }
}

export function imagPart(expr: string): string {
  try {
    return String(nerdamer(`imagpart(${expr})`));
  } catch {
    return "0";
  }
}

export function magnitude(expr: string): string {
  try {
    return String(nerdamer(`magnitude(${expr})`));
  } catch {
    return "0";
  }
}

export function argument(expr: string): string {
  try {
    return String(nerdamer(`arg(${expr})`));
  } catch {
    return "0";
  }
}

export function rectform(expr: string): string {
  try {
    return String(nerdamer(`rectform(${expr})`));
  } catch {
    return expr;
  }
}

export function polarform(expr: string): string {
  try {
    return String(nerdamer(`polarform(${expr})`));
  } catch {
    return expr;
  }
}

export function laplace(expr: string, t: string, s: string): string {
  try {
    return String(nerdamer(`laplace(${expr},${t},${s})`));
  } catch (err) {
    throw new Error(`Could not compute the Laplace transform: ${(err as Error).message}`);
  }
}

export function inverseLaplace(expr: string, s: string, t: string): string {
  try {
    return String(nerdamer(`ilaplace(${expr},${s},${t})`));
  } catch (err) {
    throw new Error(`Could not compute the inverse Laplace transform: ${(err as Error).message}`);
  }
}
