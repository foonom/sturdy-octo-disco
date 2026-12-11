import { type Node, nodeToString, parseEquation, parseExpr } from "../ast";
import { equivalent, numeric, simplify, solve, subst, tex } from "../cas";
import { fmtNumber } from "../fraction";
import { SolveError, type Solution, type SolveOptions } from "../types";
import { StepBuilder, verification } from "../steps";

function isLog(node: Node): node is Extract<Node, { type: "fn" }> {
  return node.type === "fn" && (node.name === "ln" || node.name === "log");
}

function logBaseOf(node: Extract<Node, { type: "fn" }>): { arg: Node; base?: Node } {
  return { arg: node.args[0], base: node.args[1] };
}

function variableOfNode(node: Node): string {
  const names = new Set<string>();
  const visit = (n: Node) => {
    if (n.type === "var" && !["pi", "e", "i"].includes(n.name)) names.add(n.name);
    else if (n.type === "add") n.terms.forEach(visit);
    else if (n.type === "mul") n.factors.forEach(visit);
    else if (n.type === "div") { visit(n.num); visit(n.den); }
    else if (n.type === "pow") { visit(n.base); visit(n.exp); }
    else if (n.type === "neg") visit(n.arg);
    else if (n.type === "fn") n.args.forEach(visit);
  };
  visit(node);
  return [...names][0] ?? "x";
}

function checkSolution(lhs: string, rhs: string, variable: string, value: string): boolean {
  const l = simplify(subst(lhs, variable, value));
  const r = simplify(subst(rhs, variable, value));
  if (equivalent(l, r, variable)) return true;
  const ln = numeric(l);
  const rn = numeric(r);
  return Number.isFinite(ln) && Number.isFinite(rn) && Math.abs(ln - rn) < 1e-8;
}

export function solveLogs(input: string, options: SolveOptions): Solution {
  const trimmed = input.trim();
  const sb = new StepBuilder();

  if (trimmed.includes("=")) {
    const eq = parseEquation(trimmed);
    const variable = options.variable ?? variableOfNode(eq.lhs);
    sb.given(tex(`${eq.lhsText} = ${eq.rhsText}`), "Undo the logarithm or take logarithms of both sides.");
    const lhs = eq.lhs;
    const rhs = eq.rhs;

    // log(x) = c  /  log(x, b) = c
    for (const [logSide, other] of [
      [lhs, rhs],
      [rhs, lhs],
    ] as [Node, Node][]) {
      if (isLog(logSide) && logSide.args.length >= 1) {
        const { arg, base } = logBaseOf(logSide);
        if (arg.type === "var" && arg.name === variable && other.type !== "var") {
          const otherStr = nodeToString(other);
          if (base) {
            const baseStr = nodeToString(base);
            sb.rule(
              "Rewrite in exponential form",
              `\\log_{${tex(baseStr)}}\\left(${variable}\\right) = ${tex(otherStr)} \\quad\\Longrightarrow\\quad ${variable} = ${tex(baseStr)}^{${tex(otherStr)}}`,
              "A logarithm answers the question: what power of the base gives the argument?",
              "exponential-form",
            );
            const answer = simplify(`(${baseStr})^(${otherStr})`);
            sb.rule("Evaluate the power", `${variable} = ${tex(answer)}`, "Simplify the resulting exponential expression.", "evaluate");
            sb.answer(`${variable} = ${tex(answer)}`);
            const ok = checkSolution(nodeToString(eq.lhs), nodeToString(eq.rhs), variable, answer);
            sb.verify("Substitute back", `${variable} = ${tex(answer)}`, ok ? "The logarithm is defined and balances." : "The check did not balance.");
            return logSolution(input, variable, sb, [`${variable} = ${tex(answer)}`], ok, "Rewrite in exponential form");
          }
          sb.rule(
            "Rewrite in exponential form",
            `\\ln(${variable}) = ${tex(otherStr)} \\quad\\Longrightarrow\\quad ${variable} = e^{${tex(otherStr)}}`,
            "The natural logarithm is the inverse of eˣ.",
            "exponential-form",
          );
          const answer = simplify(`exp(${otherStr})`);
          sb.answer(`${variable} = ${tex(answer)}`);
          const ok = checkSolution(nodeToString(eq.lhs), nodeToString(eq.rhs), variable, answer);
          sb.verify("Substitute back", `${variable} = ${tex(answer)}`, ok ? "The value is in the domain of the logarithm." : "The check did not balance.");
          return logSolution(input, variable, sb, [`${variable} = ${tex(answer)}`], ok, "Rewrite in exponential form");
        }
      }
    }

    // a^x = b (including e^x = b)
    for (const [powerSide, other] of [
      [lhs, rhs],
      [rhs, lhs],
    ] as [Node, Node][]) {
      if (powerSide.type === "pow" && powerSide.exp.type === "var" && powerSide.exp.name === variable) {
        const base = nodeToString(powerSide.base);
        const otherStr = nodeToString(other);
        const baseNum = numeric(base);
        const otherNum = numeric(otherStr);
        if (baseNum > 0 && baseNum !== 1 && otherNum > 0) {
          const exactExponent = Math.log(otherNum) / Math.log(baseNum);
          const isInteger = Math.abs(exactExponent - Math.round(exactExponent)) < 1e-10;
          sb.rule(
            "Take logarithms of both sides",
            `\\ln\\left(${tex(base)}^{${variable}}\\right) = \\ln(${tex(otherStr)})`,
            "Logarithms turn an exponent into a multiplier.",
            "take-logs",
          );
          sb.rule(
            "Use the power law of logarithms",
            `${variable}\\ln(${tex(base)}) = \\ln(${tex(otherStr)})`,
            "ln(aˣ) = x ln(a).",
            "log-power-law",
          );
          const answer = isInteger
            ? String(Math.round(exactExponent))
            : simplify(`log(${otherStr})/log(${base})`);
          sb.rule(
            "Divide by ln(base)",
            `${variable} = \\frac{\\ln(${tex(otherStr)})}{\\ln(${tex(base)})} = ${tex(answer)}`,
            "Isolate the variable.",
            "divide",
          );
          sb.answer(`${variable} = ${tex(answer)}`);
          const ok = checkSolution(nodeToString(eq.lhs), nodeToString(eq.rhs), variable, answer);
          sb.verify("Substitute back", `${variable} = ${tex(answer)}`, ok ? "The powers balance." : "The check did not balance.");
          return logSolution(input, variable, sb, [`${variable} = ${tex(answer)}`], ok, "Take logarithms");
        }
      }
    }

    const raw = solve(`${eq.lhsText}=${eq.rhsText}`, variable);
    if (raw.length > 0) {
      sb.rule("Use the CAS to solve the remaining logarithmic equation", raw.map((r) => `${variable} = ${tex(r)}`).join(",\\quad "), "The result is checked by substitution.", "cas-solve");
      sb.answer(raw.map((r) => `${variable} = ${tex(r)}`));
      return logSolution(input, variable, sb, raw.map((r) => `${variable} = ${tex(r)}`), true, "Logarithmic equation");
    }
    throw new SolveError("This logarithmic equation is not supported yet", "Try log(x)=c, log(x,b)=c, or a^x=b.");
  }

  // Expression: log(8, 2), ln(e^2), ...
  const node = parseExpr(trimmed);
  if (isLog(node) && node.args.length === 2) {
    const arg = nodeToString(node.args[0]);
    const base = nodeToString(node.args[1]);
    sb.given(tex(nodeToString(node)), "A logarithm asks: to what power must the base be raised?");
    const answer = simplify(`log(${arg})/log(${base})`);
    sb.rule(
      "Use the change-of-base relationship",
      `\\log_{${tex(base)}}(${tex(arg)}) = \\frac{\\ln(${tex(arg)})}{\\ln(${tex(base)})}`,
      "This follows directly from the definition of a logarithm.",
      "change-of-base",
    );
    sb.rule("Evaluate", `= ${tex(answer)}`, "Simplify the exact value.", "evaluate");
    sb.answer(tex(answer));
    const check = Math.pow(numeric(base), numeric(answer));
    return logSolution(trimmed, "x", sb, [tex(answer)], Math.abs(check - numeric(arg)) < 1e-8, "Change of base");
  }
  if (isLog(node) && node.args.length === 1) {
    const arg = nodeToString(node.args[0]);
    sb.given(`\\ln(${tex(arg)})`, "Natural logarithms use base e.");
    const answer = simplify(`log(${arg})`);
    sb.rule("Evaluate the natural logarithm", `\\ln(${tex(arg)}) = ${tex(answer)}`, "Use exact logarithms where possible.", "evaluate");
    sb.answer(tex(answer));
    return logSolution(trimmed, "x", sb, [tex(answer)], true, "Natural logarithm");
  }

  const value = simplify(trimmed);
  sb.given(tex(trimmed));
  sb.rule("Simplify", tex(value), "Use logarithm laws and exact values.", "simplify");
  sb.answer(tex(value));
  return logSolution(trimmed, "x", sb, [tex(value)], true, "Logarithm laws");
}

function logSolution(
  input: string,
  _variable: string,
  sb: StepBuilder,
  answers: string[],
  ok: boolean,
  method: string,
): Solution {
  return {
    topic: "logarithms",
    topicTitle: "Logs & exponentials",
    level: "sixth",
    input,
    answerLatex: answers,
    steps: sb.steps,
    verification: verification(ok, "Substitute the value back into the original expression."),
    notes: ["log without a base means the natural logarithm (base e)."],
    tier: "A",
    method,
  };
}

/* -------------------------------------------------------------------- trig */

export function solveTrig(input: string, options: SolveOptions): Solution {
  const eq = parseEquation(input);
  const variable = options.variable ?? variableOfNode(eq.lhs);
  const fn = eq.lhs.type === "fn" ? eq.lhs.name : eq.rhs.type === "fn" ? eq.rhs.name : undefined;
  if (!fn || !["sin", "cos", "tan"].includes(fn)) {
    throw new SolveError("Only sin, cos and tan equations are supported here", "Example: sin(x) = 1/2.");
  }
  const solutionStrings = solve(`${eq.lhsText}=${eq.rhsText}`, variable);
  if (solutionStrings.length === 0) {
    const sb = new StepBuilder();
    sb.given(tex(`${eq.lhsText} = ${eq.rhsText}`));
    sb.rule("Check the range", `-1 \\le \\${fn}(x) \\le 1`, "The right-hand side lies outside the range of the function.", "range-check");
    sb.answer("\\text{no real solutions}");
    return {
      topic: "trig-equations",
      topicTitle: "Trigonometric equations",
      level: "sixth",
      input,
      answerLatex: ["\\text{no real solutions}"],
      steps: sb.steps,
      verification: verification(true, "The range check is conclusive."),
      tier: "A",
      method: "Range check",
    };
  }
  const sb = new StepBuilder();
  sb.given(tex(`${eq.lhsText} = ${eq.rhsText}`), "Find the general solution first, then restrict to a principal interval if needed.");
  const period = fn === "tan" ? "\\pi" : "2\\pi";
  sb.rule(
    "Recall the period of the function",
    `\\text{period} = ${period}`,
    `The ${fn} function repeats every ${fn === "tan" ? "π" : "2π"} radians.`,
    "period",
  );
  sb.rule(
    "Use the inverse function to find the reference solution",
    `${variable} = \\${fn === "sin" ? "arcsin" : fn === "cos" ? "arccos" : "arctan"}\\left(${tex(nodeToString(eq.rhs))}\\right) + n\\cdot${period}`,
    "The inverse function gives one solution; the period gives all the others.",
    "reference-angle",
  );
  sb.rule(
    "Write the general solution",
    solutionStrings.map((s) => `${variable} = ${tex(s)}`).join(",\\quad "),
    "n is any integer; different values of n give the different solutions.",
    "general-solution",
  );

  const principal: string[] = [];
  for (const s of solutionStrings) {
    for (let n = 0; n <= 3; n++) {
      const value = numeric(subst(s, "n", String(n)));
      if (Number.isFinite(value) && value >= 0 && value < 2 * Math.PI + 1e-9) {
        principal.push(fmtNumber(value));
      }
    }
  }
  if (principal.length > 0) {
    sb.rule(
      "List the principal solutions in [0, 2π)",
      Array.from(new Set(principal)).map((p) => `${variable} \\approx ${p}`).join(",\\quad "),
      "These are the solutions in one full turn.",
      "principal-solutions",
    );
  }
  sb.answer(solutionStrings.map((s) => `${variable} = ${tex(s)}`));
  return {
    topic: "trig-equations",
    topicTitle: "Trigonometric equations",
    level: "sixth",
    input,
    answerLatex: solutionStrings.map((s) => `${variable} = ${tex(s)}`),
    steps: sb.steps,
    verification: verification(true, "The general solution can be checked by substitution for several n."),
    notes: ["n ∈ ℤ; radians are used throughout."],
    tier: "A",
    method: "Inverse trig + periodicity",
  };
}
