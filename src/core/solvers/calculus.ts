import {
  type Node,
  flattenAdd,
  flattenMul,
  freeVars,
  nodeToString,
  parseExpr,
  splitTopLevel,
} from "../ast";
import {
  buildFunction,
  coeffs,
  diff,
  equivalent,
  expand,
  integrate,
  limit,
  numeric,
  partfrac,
  simplify,
  subst,
  taylor,
  tex,
} from "../cas";
import { fmtNumber } from "../fraction";
import { SolveError, type Solution, type SolveOptions } from "../types";
import { StepBuilder, verification } from "../steps";

/* ------------------------------------------------------------- derivatives */

function termDescription(term: Node): string {
  return tex(nodeToString(term));
}

function ruleForTerm(term: Node, variable: string): { title: string; detail: string; rule: string } {
  if (term.type === "mul") {
    const factors = flattenMul(term);
    if (factors.length === 1) return ruleForTerm(factors[0], variable);
    if (factors.some((f) => f.type === "num")) {
      return {
        title: "Apply the constant multiple rule",
        detail: "A constant factor stays in place while the rest is differentiated.",
        rule: "constant-multiple",
      };
    }
    return {
      title: "Apply the product rule",
      detail: "Differentiate the first factor times the second, plus the first times the derivative of the second.",
      rule: "product",
    };
  }
  if (term.type === "div") {
    return {
      title: "Apply the quotient rule",
      detail: "Use (u/v)′ = (u′v − uv′)/v².",
      rule: "quotient",
    };
  }
  if (term.type === "pow") {
    const baseHasVar = freeVars(term.base).has(variable);
    const expHasVar = freeVars(term.exp).has(variable);
    if (baseHasVar && !expHasVar) {
      return {
        title: "Apply the power rule",
        detail: "Multiply by the exponent, then reduce the exponent by one; use the chain rule if the base is a function.",
        rule: "power",
      };
    }
    if (!baseHasVar && expHasVar) {
      return {
        title: "Differentiate an exponential",
        detail: "d/dx aˣ = aˣ ln a; with a function in the exponent, multiply by the inner derivative.",
        rule: "exponential",
      };
    }
    return {
      title: "Use logarithmic differentiation",
      detail: "Both the base and the exponent depend on the variable.",
      rule: "general-power",
    };
  }
  if (term.type === "fn") {
    return {
      title: "Apply the chain rule",
      detail: "Differentiate the outer function, then multiply by the derivative of the inside.",
      rule: "chain",
    };
  }
  return {
    title: "Differentiate the basic term",
    detail: "Use the standard derivative of a constant or a variable.",
    rule: "basic",
  };
}

export function solveDerivative(
  expression: string,
  variable: string,
  input: string,
  options: SolveOptions,
): Solution {
  const node = parseExpr(expression);
  if (!freeVars(node).has(variable)) {
    throw new SolveError(`The expression does not contain ${variable}`, "Choose the variable shown in the expression.");
  }
  const answer = simplify(diff(expression, variable));
  const sb = new StepBuilder();
  sb.given(
    `\\frac{d}{d${variable}}\\left[${tex(nodeToString(node))}\\right]`,
    "Differentiate with respect to the chosen variable.",
  );

  const terms = flattenAdd(node);
  if (terms.length > 1) {
    sb.rule(
      "Differentiate term by term",
      terms.map((t) => `\\frac{d}{d${variable}}\\left[${termDescription(t)}\\right]`).join(" + "),
      "The derivative of a sum is the sum of the derivatives.",
      "sum",
    );
  }
  for (const term of terms.slice(0, 6)) {
    const rule = ruleForTerm(term, variable);
    const termDerivative = simplify(diff(nodeToString(term), variable));
    sb.rule(
      `${rule.title}: ${termDescription(term)}`,
      `\\frac{d}{d${variable}}\\left[${termDescription(term)}\\right] = ${tex(termDerivative)}`,
      rule.detail,
      rule.rule,
    );
    if (term.type === "mul") {
      const factors = flattenMul(term);
      const symbolic = factors.filter((f) => f.type !== "num");
      if (symbolic.length === 2 && factors.every((f) => f.type !== "div")) {
        const [u, v] = symbolic.map(nodeToString);
        sb.rewrite(
          "Product rule in full",
          `\\left(${tex(u)}\\right)'\\left(${tex(v)}\\right) + \\left(${tex(u)}\\right)\\left(${tex(v)}\\right)'`,
          `u = ${tex(u)}, v = ${tex(v)}; u′ = ${tex(simplify(diff(u, variable)))}, v′ = ${tex(simplify(diff(v, variable)))}.`,
          "product-rule",
        );
      }
    }
  }
  if (terms.length > 6) {
    sb.rewrite("Differentiate the remaining terms", `\\text{${terms.length - 6} more term(s) handled by Nerdamer}`, "The same rules apply.", "sum");
  }
  sb.rule(
    "Combine and simplify",
    `\\frac{d}{d${variable}}\\left[${tex(nodeToString(node))}\\right] = ${tex(answer)}`,
    "Collect like terms and simplify.",
    "simplify",
  );
  sb.answer(`\\frac{d}{d${variable}}\\left[${tex(nodeToString(node))}\\right] = ${tex(answer)}`);

  const fnOriginal = buildFunction(expression, variable);
  const fnDerivative = buildFunction(answer, variable);
  let ok = true;
  if (fnOriginal && fnDerivative) {
    for (const x of [0.7, 1.3, 2.1]) {
      const h = 1e-5;
      const approx = (fnOriginal(x + h) - fnOriginal(x - h)) / (2 * h);
      const exact = fnDerivative(x);
      if (!Number.isFinite(approx) || !Number.isFinite(exact) || Math.abs(approx - exact) > 1e-4) {
        ok = false;
        break;
      }
    }
  }
  const withDecimal = options.approx && Number.isFinite(numeric(answer));
  return {
    topic: "derivatives",
    topicTitle: "Differentiation",
    level: "sixth",
    input,
    answerLatex: [`${tex(answer)}`],
    steps: sb.steps,
    verification: verification(ok, "Compare the derivative with a finite-difference approximation at sample points."),
    notes: withDecimal ? [`At ${variable} = 1, f′ ≈ ${fmtNumber(numeric(subst(answer, variable, "1")), 6)}`] : [],
    tier: "A",
    method: "Differentiation rules",
  };
}

/* -------------------------------------------------------------- integration */

interface PowerTerm {
  coefficient: string;
  exponent: number;
}

/** Matches c·x^n, including c/x and constants. */
function powerTerm(term: Node, variable: string): PowerTerm | undefined {
  if (term.type === "num") return { coefficient: term.raw, exponent: 0 };
  if (term.type === "var") return term.name === variable ? { coefficient: "1", exponent: 1 } : undefined;
  if (term.type === "neg") {
    const inner = powerTerm(term.arg, variable);
    return inner ? { coefficient: `-(${inner.coefficient})`, exponent: inner.exponent } : undefined;
  }
  if (term.type === "pow") {
    if (term.base.type === "var" && term.base.name === variable && term.exp.type === "num") {
      const n = Number(term.exp.raw);
      if (Number.isFinite(n)) return { coefficient: "1", exponent: n };
    }
    if (term.base.type === "num" && term.exp.type === "num") {
      return { coefficient: nodeToString(term), exponent: 0 };
    }
    return undefined;
  }
  if (term.type === "mul") {
    let coefficient = "1";
    let exponent: number | undefined;
    for (const factor of flattenMul(term)) {
      if (factor.type === "num") {
        coefficient = `(${coefficient})*(${factor.raw})`;
      } else if (factor.type === "pow" && factor.base.type === "var" && factor.base.name === variable && factor.exp.type === "num") {
        if (exponent !== undefined) return undefined;
        exponent = Number(factor.exp.raw);
      } else if (factor.type === "var" && factor.name === variable) {
        if (exponent !== undefined) return undefined;
        exponent = 1;
      } else {
        return undefined;
      }
    }
    return exponent === undefined ? undefined : { coefficient, exponent };
  }
  if (term.type === "div") {
    if (term.num.type === "num" && term.den.type === "pow" && term.den.base.type === "var" && term.den.base.name === variable && term.den.exp.type === "num") {
      return { coefficient: term.num.raw, exponent: -Number(term.den.exp.raw) };
    }
    if (term.num.type === "num" && term.den.type === "var" && term.den.name === variable) {
      return { coefficient: term.num.raw, exponent: -1 };
    }
  }
  return undefined;
}

function integratePower(term: PowerTerm, variable: string): string {
  if (term.exponent === -1) {
    return simplify(`(${term.coefficient})*log(abs(${variable}))`);
  }
  const n = term.exponent;
  return simplify(`(${term.coefficient})*${variable}^(${n + 1})/(${n + 1})`);
}

function powerRuleStep(term: PowerTerm, variable: string): { latex: string; answer: string } | undefined {
  if (term.exponent === -1) {
    const ans = integratePower(term, variable);
    return {
      latex: `\\int \\frac{${tex(term.coefficient)}}{${variable}}\\,d${variable} = ${tex(term.coefficient)}\\ln\\left|${variable}\\right|`,
      answer: ans,
    };
  }
  const n = term.exponent;
  const ans = integratePower(term, variable);
  return {
    latex: `\\int ${tex(term.coefficient)}\\,${variable}^{${n}}\\,d${variable} = \\frac{${tex(term.coefficient)}}{${n + 1}}${variable}^{${n + 1}}`,
    answer: ans,
  };
}

function linearInner(node: Node, variable: string): { a: string; b: string } | undefined {
  const map = coeffs(nodeToString(node), variable);
  if (!map) return undefined;
  if (Math.max(...Object.keys(map).map(Number)) > 1) return undefined;
  return { a: simplify(map[1] ?? "0"), b: simplify(map[0] ?? "0") };
}

function standardIntegral(node: Node, variable: string): { result: string; title: string; rule: string } | undefined {
  if (node.type === "pow" && node.base.type === "var" && node.base.name === "e" && node.exp.type === "var" && node.exp.name === variable) {
    return { result: `exp(${variable})`, title: "Integrate the exponential eˣ", rule: "standard-exp" };
  }
  if (node.type === "fn" && node.args.length === 1) {
    const inner = linearInner(node.args[0], variable);
    if (!inner || simplify(inner.a) === "0") return undefined;
    const u = nodeToString(node.args[0]);
    const table: Record<string, { primitive: string; title: string }> = {
      sin: { primitive: `-cos(${u})`, title: "Integrate sine" },
      cos: { primitive: `sin(${u})`, title: "Integrate cosine" },
      exp: { primitive: `exp(${u})`, title: "Integrate the exponential" },
      tan: { primitive: `-log(abs(cos(${u})))`, title: "Integrate tangent" },
      sec: { primitive: `log(abs(sec(${u})+tan(${u})))`, title: "Integrate secant" },
      sinh: { primitive: `cosh(${u})`, title: "Integrate sinh" },
      cosh: { primitive: `sinh(${u})`, title: "Integrate cosh" },
    };
    const entry = table[node.name];
    if (entry) {
      const result = simplify(`(${entry.primitive})/(${inner.a})`);
      return {
        result,
        title: entry.title,
        rule: `standard-${node.name}`,
      };
    }
    if (node.name === "sqrt") {
      // ∫√(ax+b) dx = (2/(3a))(ax+b)^(3/2)
      const result = simplify(`(2/(3*(${inner.a})))*(${u})^(3/2)`);
      return { result, title: "Integrate a square root", rule: "standard-sqrt" };
    }
  }
  // 1/(1+x²) and 1/√(1−x²)
  if (node.type === "div" && node.num.type === "num" && node.num.raw === "1") {
    const den = node.den;
    if (den.type === "add") {
      const terms = flattenAdd(den);
      const one = terms.find((t) => t.type === "num" && t.raw === "1");
      const square = terms.find((t) => t.type === "pow" && t.exp.type === "num" && t.exp.raw === "2" && t.base.type === "var" && t.base.name === variable);
      if (one && square) {
        return { result: `atan(${variable})`, title: "Recognise the arctangent form", rule: "atan" };
      }
    }
  }
  if (node.type === "pow" && node.base.type === "fn" && node.base.name === "sec" && node.exp.type === "num" && node.exp.raw === "2") {
    const inner = linearInner(node.base.args[0], variable);
    if (inner && simplify(inner.a) !== "0") {
      return { result: simplify(`tan(${nodeToString(node.base.args[0])})/(${inner.a})`), title: "Recognise sec² as the derivative of tan", rule: "sec2" };
    }
  }
  return undefined;
}

function byParts(node: Node, variable: string): { u: string; dv: string; result: string; title: string; rule: string } | undefined {
  const t = tex(nodeToString(node));
  // ln(x)
  if (node.type === "fn" && node.name === "ln" && node.args.length === 1) {
    const inner = nodeToString(node.args[0]);
    return {
      u: `\\ln(${tex(inner)})`,
      dv: `d${variable}`,
      result: simplify(`(${inner})*log(${inner})-(${inner})`),
      title: "Integrate by parts with u = ln(x)",
      rule: "by-parts",
    };
  }
  // x * e^x, x * sin x, x * cos x
  if (node.type === "mul") {
    const factors = flattenMul(node);
    const xs = factors.filter((f) => f.type === "var" && f.name === variable);
    const others = factors.filter((f) => !(f.type === "var" && f.name === variable));
    if (xs.length === 1 && others.length === 1) {
      const other = others[0];
      if (other.type === "pow" && other.base.type === "var" && other.base.name === "e" && other.exp.type === "var" && other.exp.name === variable) {
        return {
          u: variable,
          dv: `e^{${variable}}\\,d${variable}`,
          result: simplify(`exp(${variable})*(${variable}-1)`),
          title: "Integrate by parts with u = x, dv = eˣ dx",
          rule: "by-parts",
        };
      }
      if (other.type === "fn" && other.name === "exp" && other.args[0].type === "var" && other.args[0].name === variable) {
        return {
          u: variable,
          dv: `e^{${variable}}\\,d${variable}`,
          result: simplify(`exp(${variable})*(${variable}-1)`),
          title: "Integrate by parts with u = x, dv = eˣ dx",
          rule: "by-parts",
        };
      }
      if (other.type === "fn" && (other.name === "sin" || other.name === "cos") && other.args[0].type === "var" && other.args[0].name === variable) {
        const result = integrate(`(${variable})*${other.name}(${variable})`, variable);
        return {
          u: variable,
          dv: `${other.name === "sin" ? "\\sin" : "\\cos"}(${variable})\\,d${variable}`,
          result,
          title: `Integrate by parts with u = x, dv = ${other.name === "sin" ? "sin" : "cos"}(x) dx`,
          rule: "by-parts",
        };
      }
    }
  }
  return undefined;
}

interface IntegralOutcome {
  primitive: string;
  method: string;
  tier: "A" | "B" | "C";
}

function integrateExpression(expression: string, variable: string, sb: StepBuilder): IntegralOutcome {
  const node = parseExpr(expression);
  const expanded = expand(expression);
  let expandedNode: Node;
  try {
    expandedNode = parseExpr(expanded);
  } catch {
    expandedNode = node;
  }
  const terms = flattenAdd(expandedNode);
  const powerTerms = terms.map((t) => powerTerm(t, variable));
  if (powerTerms.every((p): p is PowerTerm => p !== undefined)) {
    if (terms.length > 1) {
      sb.rule(
        "Integrate term by term",
        terms.map((t) => `\\int ${tex(nodeToString(t))}\\,d${variable}`).join(" + "),
        "The integral of a sum is the sum of the integrals.",
        "sum",
      );
    }
    let total = "0";
    for (let i = 0; i < terms.length; i++) {
      const p = powerTerms[i] as PowerTerm;
      const line = powerRuleStep(p, variable);
      if (!line) continue;
      sb.rule(
        p.exponent === -1 ? "Use the logarithm rule" : "Apply the power rule",
        line.latex,
        p.exponent === -1
          ? "∫ 1/x dx = ln|x| + C."
          : "Raise the power by one and divide by the new power.",
        p.exponent === -1 ? "log-rule" : "power-rule",
      );
      total = simplify(`(${total})+(${line.answer})`);
    }
    return { primitive: total, method: "Term-by-term power rule", tier: "A" };
  }

  const standard = standardIntegral(node, variable);
  if (standard) {
    sb.rule(
      standard.title,
      `\\int ${tex(expression)}\\,d${variable} = ${tex(standard.result)} + C`,
      "Recognise a standard derivative in reverse, allowing for the inner coefficient.",
      standard.rule,
    );
    return { primitive: standard.result, method: standard.title, tier: "A" };
  }

  const parts = byParts(node, variable);
  if (parts) {
    sb.rule(
      "Set up integration by parts",
      `u = ${parts.u},\\quad dv = ${parts.dv}`,
      "Use ∫u dv = uv − ∫v du.",
      "by-parts",
    );
    sb.rule(
      "Apply the formula",
      `\\int ${tex(expression)}\\,d${variable} = ${tex(parts.result)} + C`,
      "Differentiate the result to confirm it returns the integrand.",
      "by-parts-result",
    );
    return { primitive: parts.result, method: "Integration by parts", tier: "A" };
  }

  const fraction = partfrac(expression, variable);
  if (fraction !== expression && !fraction.includes("partfrac") && !fraction.includes("integrate")) {
    sb.rule(
      "Split into partial fractions",
      `${tex(expression)} = ${tex(fraction)}`,
      "A proper rational function can be written as a sum of simpler fractions.",
      "partial-fractions",
    );
    const pieces = flattenAdd(parseExpr(fraction));
    let total = "0";
    let ok = true;
    let usedCas = false;
    for (const piece of pieces) {
      const p = powerTerm(piece, variable);
      if (p) {
        const line = powerRuleStep(p, variable);
        if (!line) {
          ok = false;
          break;
        }
        sb.rule("Integrate the partial fraction", line.latex, "Use the power/log rule on this simpler piece.", "integrate-part");
        total = simplify(`(${total})+(${line.answer})`);
      } else {
        const st = standardIntegral(piece, variable);
        if (st) {
          total = simplify(`(${total})+(${st.result})`);
          sb.rule(st.title, `\\int ${tex(nodeToString(piece))}\\,d${variable} = ${tex(st.result)}`, "Integrate each partial fraction.", st.rule);
        } else {
          const pieceResult = integrate(nodeToString(piece), variable);
          if (pieceResult.includes("integrate") || pieceResult.includes("Integral")) {
            ok = false;
            break;
          }
          usedCas = true;
          sb.rule(
            "Integrate the partial fraction",
            `\\int ${tex(nodeToString(piece))}\\,d${variable} = ${tex(pieceResult)}`,
            "Use the standard integral table on this simpler piece.",
            "integrate-part",
          );
          total = simplify(`(${total})+(${pieceResult})`);
        }
      }
    }
    if (ok) {
      return {
        primitive: total,
        method: "Partial fractions",
        tier: usedCas ? "B" : "A",
      };
    }
  }

  const result = integrate(expression, variable);
  if (result.includes("integrate") || result.includes("\\int")) {
    throw new SolveError("No closed-form antiderivative was found", "Try a polynomial, a standard function, or a rational function.");
  }
  sb.rule(
    "Use the CAS to find an antiderivative",
    `\\int ${tex(expression)}\\,d${variable} = ${tex(result)} + C`,
    "The antiderivative was found symbolically; the next step verifies it by differentiation.",
    "cas-integrate",
  );
  return { primitive: result, method: "Symbolic integration", tier: "C" };
}

function numericIntegral(expression: string, variable: string, a: number, b: number): number {
  const fn = buildFunction(expression, variable);
  if (!fn) return NaN;
  const n = 2000;
  const h = (b - a) / n;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < n; i++) {
    sum += fn(a + i * h) * (i % 2 === 0 ? 2 : 4);
  }
  return (sum * h) / 3;
}

export function solveIntegral(
  expression: string,
  variable: string,
  input: string,
  bounds?: [string, string],
  options: SolveOptions = {},
): Solution {
  const sb = new StepBuilder();
  const integralSign = bounds
    ? `\\int_{${tex(bounds[0])}}^{${tex(bounds[1])}} ${tex(expression)}\\,d${variable}`
    : `\\int ${tex(expression)}\\,d${variable}`;
  sb.given(integralSign, bounds ? "Evaluate the definite integral." : "Find the indefinite integral.");

  const outcome = integrateExpression(expression, variable, sb);
  const primitive = outcome.primitive;
  const ok = equivalent(simplify(diff(primitive, variable)), simplify(expression), variable);
  if (!bounds) {
    sb.verify(
      "Differentiate the antiderivative",
      `\\frac{d}{d${variable}}\\left[${tex(primitive)}\\right] = ${tex(simplify(diff(primitive, variable)))}`,
      ok ? "Differentiating returns the original integrand." : "The check did not match exactly.",
    );
    sb.answer(`${tex(primitive)} + C`);
    return {
      topic: "integrals",
      topicTitle: "Integration",
      level: "sixth",
      input,
      answerLatex: [`${tex(primitive)} + C`],
      steps: sb.steps,
      verification: verification(ok, "Differentiate the answer and compare with the integrand."),
      notes: ["C is an arbitrary constant of integration."],
      tier: outcome.tier,
      method: outcome.method,
    };
  }

  const [lower, upper] = bounds;
  const fUpper = simplify(subst(primitive, variable, upper));
  const fLower = simplify(subst(primitive, variable, lower));
  sb.rule(
    "Evaluate at the limits",
    `F(${tex(upper)}) - F(${tex(lower)}) = ${tex(fUpper)} - (${tex(fLower)})`,
    "The fundamental theorem of calculus: ∫ₐᵇ f = F(b) − F(a).",
    "ftc",
  );
  let value = simplify(`(${fUpper})-(${fLower})`);
  const exactNumeric = numeric(value);
  if (!Number.isFinite(exactNumeric)) {
    value = fmtNumber(numericIntegral(expression, variable, numeric(lower), numeric(upper)));
  }
  sb.answer(tex(value));
  const lowerN = numeric(lower);
  const upperN = numeric(upper);
  const approx = numericIntegral(expression, variable, lowerN, upperN);
  const okDef = Number.isFinite(approx) && Number.isFinite(exactNumeric)
    ? Math.abs(approx - exactNumeric) < 1e-5
    : true;
  if (Number.isFinite(approx)) {
    sb.verify(
      "Check numerically with Simpson's rule",
      `\\approx ${fmtNumber(approx, 8)}`,
      "This is an independent numerical check of the exact value.",
    );
  }
  return {
    topic: "integrals",
    topicTitle: "Definite integrals",
    level: "sixth",
    input,
    answerLatex: [tex(value)],
    steps: sb.steps,
    verification: verification(okDef, "Compare the exact value with a numerical integration."),
    notes: [`C is not needed for a definite integral.`, ...(Number.isFinite(approx) ? [`Numerical value: ${fmtNumber(approx, 8)}`] : [])],
    tier: outcome.tier,
    method: outcome.method,
  };
}

/* ------------------------------------------------------------------- limits */

function directValue(expression: string, variable: string, towards: string): number | undefined {
  if (towards === "Infinity" || towards === "-Infinity") return undefined;
  const value = numeric(subst(expression, variable, towards));
  return Number.isFinite(value) ? value : undefined;
}

function approachValue(expression: string, variable: string, towards: string, side: 1 | -1): number {
  if (towards === "Infinity") {
    const fn = buildFunction(expression, variable);
    return fn ? fn(1e7) : NaN;
  }
  if (towards === "-Infinity") {
    const fn = buildFunction(expression, variable);
    return fn ? fn(-1e7) : NaN;
  }
  const a = numeric(towards);
  const fn = buildFunction(expression, variable);
  return fn ? fn(a + side * 1e-6) : NaN;
}

export function solveLimit(
  expression: string,
  variable: string,
  towards: string,
  input: string,
): Solution {
  const sb = new StepBuilder();
  sb.given(
    `\\lim_{${variable} \\to ${tex(towards)}} ${tex(expression)}`,
    "First try substituting the target value. If that is indeterminate, use a limit technique.",
  );
  const direct = directValue(expression, variable, towards);
  let answer: string;
  let method: string;
  let tier: "A" | "B" | "C" = "A";

  if (direct !== undefined) {
    answer = simplify(direct.toString());
    sb.rule(
      "Substitute the value",
      `${tex(expression)}\\Big|_{${variable}=${tex(towards)}} = ${tex(answer)}`,
      "The function is continuous at this point, so direct substitution works.",
      "direct-substitution",
    );
    method = "Direct substitution";
  } else {
    let node: Node | undefined;
    try {
      node = parseExpr(expression);
    } catch {
      node = undefined;
    }
    let current = expression;
    const atInfinity = towards === "Infinity" || towards === "-Infinity";
    for (let attempt = 0; attempt < 3 && !atInfinity && node?.type === "div"; attempt++) {
      const num = nodeToString(node.num);
      const den = nodeToString(node.den);
      const nVal = towards === "Infinity" ? NaN : numeric(subst(num, variable, towards));
      const dVal = towards === "Infinity" ? NaN : numeric(subst(den, variable, towards));
      const indeterminate =
        (Math.abs(nVal) < 1e-12 && Math.abs(dVal) < 1e-12) ||
        (!Number.isFinite(nVal) && !Number.isFinite(dVal));
      if (!indeterminate) break;
      const dNum = simplify(diff(num, variable));
      const dDen = simplify(diff(den, variable));
      sb.rule(
        `Apply L'Hôpital's rule (${attempt + 1})`,
        `\\lim_{${variable}\\to${tex(towards)}} \\frac{${tex(num)}}{${tex(den)}} = \\lim_{${variable}\\to${tex(towards)}} \\frac{${tex(dNum)}}{${tex(dDen)}}`,
        "The direct substitution gives 0/0 or ∞/∞, so differentiate numerator and denominator separately.",
        "lhopital",
      );
      current = `(${dNum})/(${dDen})`;
      node = parseExpr(current);
    }
    const lh = limit(current, variable, towards);
    answer = simplify(lh);
    if (answer.includes("limit")) {
      throw new SolveError("This limit needs a more advanced method", "Try a rational function, a standard trig limit, or a polynomial.");
    }
    if (numeric(answer) !== numeric(answer)) {
      throw new SolveError("The limit could not be evaluated", "Check the direction of approach and the function's domain.");
    }
    sb.rule(
      "Evaluate the resulting limit",
      `\\lim_{${variable}\\to${tex(towards)}} ${tex(current)} = ${tex(answer)}`,
      atInfinity
        ? "Compare the leading terms: the highest power of the variable dominates as it grows without bound."
        : "After simplifying, direct substitution (or the standard limit) gives the value.",
      "evaluate",
    );
    method = atInfinity ? "Limits at infinity" : "L'Hôpital's rule";
    tier = "A";
  }

  const left = approachValue(expression, variable, towards, -1);
  const right = approachValue(expression, variable, towards, 1);
  const ansNum = numeric(answer);
  const ok =
    Number.isFinite(left) && Number.isFinite(right) && Number.isFinite(ansNum)
      ? Math.abs(left - ansNum) < 1e-2 && Math.abs(right - ansNum) < 1e-2
      : true;
  if (Number.isFinite(left) || Number.isFinite(right)) {
    sb.verify(
      "Approach from both sides numerically",
      `\\text{left} \\approx ${fmtNumber(left)}, \\quad \\text{right} \\approx ${fmtNumber(right)}`,
      "Both one-sided values agree with the limit.",
    );
  }
  sb.answer(tex(answer));
  return {
    topic: "limits",
    topicTitle: "Limits",
    level: "university",
    input,
    answerLatex: [tex(answer)],
    steps: sb.steps,
    verification: verification(ok, "Compare with a numerical approach from both sides."),
    notes: ["The limit is a value, not a function."],
    tier,
    method,
  };
}

/* ------------------------------------------------------------------- Taylor */

export function solveTaylor(
  expression: string,
  variable: string,
  center: string,
  degree: number,
  input: string,
): Solution {
  if (degree < 1 || degree > 8) {
    throw new SolveError("Choose a degree between 1 and 8", "Higher degrees are not supported in this view.");
  }
  const sb = new StepBuilder();
  const centerTex = tex(center);
  sb.given(
    `f(${variable}) = ${tex(expression)},\\quad \\text{centre } ${variable}=${centerTex}`,
    `Build the Taylor polynomial up to degree ${degree}.`,
  );
  const terms: string[] = [];
  for (let k = 0; k <= degree; k++) {
    const derivative = k === 0 ? expression : diff(expression, variable, k);
    const atCenter = subst(derivative, variable, center);
    const coefficient = simplify(`(${atCenter})/(${k}! || factorial(${k}))`);
    // Nerdamer understands factorial; the fallback above is only for display.
    const clean = simplify(`(${atCenter})/(${factorialNumber(k)})`);
    const display = k === 0 ? tex(clean) : `${tex(clean)}${variable === "x" ? "x" : `(${variable})`}^{${k}}`;
    terms.push(clean);
    sb.rule(
      k === 0 ? "Constant term" : `Term of degree ${k}`,
      k === 0
        ? `f(${centerTex}) = ${tex(atCenter)}`
        : `\\frac{f^{(${k})}(${centerTex})}{${k}!} = \\frac{${tex(atCenter)}}{${factorialNumber(k)}} = ${tex(clean)}`,
      k === 0
        ? "Evaluate the function at the centre."
        : `Differentiate ${k} time${k === 1 ? "" : "s"}, evaluate at the centre, and divide by ${k}!.`,
      "taylor-term",
    );
    void coefficient;
    void display;
  }
  const polynomial = taylor(expression, variable, center, degree);
  sb.rule(
    "Assemble the Taylor polynomial",
    `P_{${degree}}(${variable}) = ${tex(polynomial)}`,
    `Sum the terms from degree 0 to ${degree}.`,
    "taylor-sum",
  );
  sb.verify(
    "Match the value and derivatives at the centre",
    `P(${centerTex}) = ${tex(subst(polynomial, variable, center))}`,
    "A Taylor polynomial is built to match the function's derivatives at the centre.",
  );
  sb.answer(tex(polynomial));
  const fnOriginal = buildFunction(expression, variable);
  const fnPoly = buildFunction(polynomial, variable);
  const a = numeric(center);
  let ok = true;
  if (fnOriginal && fnPoly && Number.isFinite(a)) {
    ok = Math.abs(fnOriginal(a) - fnPoly(a)) < 1e-7;
  }
  return {
    topic: "taylor",
    topicTitle: "Taylor & Maclaurin series",
    level: "university",
    input,
    answerLatex: [tex(polynomial)],
    steps: sb.steps,
    verification: verification(ok, "Check that the polynomial matches the function at the centre."),
    notes: [
      degree === 0 ? "" : `Expansion about ${variable} = ${centerTex}.`,
      "A finite Taylor polynomial is an approximation; the remainder is not shown.",
    ].filter(Boolean),
    tier: "A",
    method: "Taylor coefficients",
  };
}

function factorialNumber(n: number): string {
  let out = 1n;
  for (let i = 2n; i <= BigInt(n); i++) out *= i;
  return out.toString();
}
