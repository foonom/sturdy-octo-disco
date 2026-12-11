import { splitTopLevel } from "../ast";
import {
  argument,
  imagPart,
  magnitude,
  numeric,
  realPart,
  simplify,
  tex,
} from "../cas";
import { fmtNumber } from "../fraction";
import { SolveError, type Solution } from "../types";
import { StepBuilder, verification } from "../steps";

/** Exact arguments for the standard angles, with a numeric fallback. */
function argumentExact(z: string, a: string, b: string): string {
  const an = numeric(a);
  const bn = numeric(b);
  if (!Number.isFinite(an) || !Number.isFinite(bn)) return argument(z);
  if (Math.abs(bn) < 1e-12) return an >= 0 ? "0" : "pi";
  if (Math.abs(an) < 1e-12) return bn > 0 ? "pi/2" : "-pi/2";
  const ratio = Math.abs(bn / an);
  const root3 = Math.sqrt(3);
  let base: string | undefined;
  if (Math.abs(ratio - root3) < 1e-9) base = "pi/3";
  else if (Math.abs(ratio - 1) < 1e-9) base = "pi/4";
  else if (Math.abs(ratio - 1 / root3) < 1e-9) base = "pi/6";
  if (!base) return argument(z);
  if (an > 0) {
    return bn > 0 ? base : `-(${base})`;
  }
  const positive = `pi-(${base})`;
  return bn > 0 ? positive : `-(${positive})`;
}

function polarTex(r: string, theta: string): string {
  return `${tex(r)}\\left(\\cos\\left(${tex(theta)}\\right) + i\\sin\\left(${tex(theta)}\\right)\\right) = ${tex(r)}e^{i\\left(${tex(theta)}\\right)}`;
}

export function solveComplex(args: string, input: string, power = false): Solution {
  const sb = new StepBuilder();
  if (power) {
    const parts = splitTopLevel(args);
    if (parts.length !== 2) throw new SolveError("complexpow needs a complex number and an integer power", "Example: complexpow(1+i, 8)");
    const expr = parts[0];
    const n = Number(parts[1]);
    if (!Number.isInteger(n)) throw new SolveError("The power must be an integer");
    const r = magnitude(expr);
    const theta = argumentExact(expr, realPart(expr), imagPart(expr));
    sb.given(`z = ${tex(expr)},\\quad n = ${n}`, "Use De Moivre's theorem to raise a complex number to a power.");
    sb.rule(
      "Write z in polar form",
      `z = ${polarTex(r, theta)}`,
      "The modulus and argument determine the point in the complex plane.",
      "polar-form",
    );
    sb.rule(
      "Apply De Moivre's theorem",
      `z^{${n}} = ${tex(r)}^{${n}}\\left(\\cos\\left(${n}${tex(theta)}\\right) + i\\sin\\left(${n}${tex(theta)}\\right)\\right)`,
      "Multiply the argument by n and raise the modulus to the power n.",
      "de-moivre",
    );
    const exact = simplify(`(${expr})^(${n})`);
    sb.rule("Return to rectangular form", `z^{${n}} = ${tex(exact)}`, "Evaluate the trigonometric expressions and simplify.", "rect-form");
    sb.answer(tex(exact));
    return {
      topic: "complex",
      topicTitle: "Complex numbers",
      level: "university",
      input,
      answerLatex: [tex(exact)],
      steps: sb.steps,
      verification: verification(
        Math.abs(numeric(`(${expr})^(${n})`) - numeric(exact)) < 1e-8,
        "Recompute the power numerically.",
      ),
      notes: [`Decimal value: ${fmtNumber(numeric(exact), 8)}`],
      tier: "A",
      method: "De Moivre's theorem",
    };
  }

  const z = args.trim();
  const a = realPart(z);
  const b = imagPart(z);
  const r = magnitude(z);
  const theta = argumentExact(z, a, b);
  sb.given(`z = ${tex(z)}`, "Read off the real and imaginary parts.");
  sb.rule("Identify the real and imaginary parts", `a = \\operatorname{Re}(z) = ${tex(a)},\\quad b = \\operatorname{Im}(z) = ${tex(b)}`, "Write z = a + bi.", "parts");
  sb.rule(
    "Compute the modulus",
    `\\left|z\\right| = \\sqrt{a^2+b^2} = \\sqrt{(${tex(a)})^2+(${tex(b)})^2} = ${tex(r)}`,
    "The modulus is the distance from the origin.",
    "modulus",
  );
  sb.rule(
    "Compute the argument",
    `\\arg(z) = \\operatorname{atan2}(b,a) = ${tex(theta)}`,
    "The argument is the angle from the positive real axis, in radians.",
    "argument",
  );
  sb.rule("Write the polar form", `z = ${polarTex(r, theta)}`, "Euler's formula connects the polar and rectangular forms.", "polar-form");
  sb.rule("State the conjugate", `\\bar z = ${tex(`${a}-(${b})*i`)}`, "Change the sign of the imaginary part.", "conjugate");
  sb.answer([`z = ${tex(z)}`, `\\left|z\\right| = ${tex(r)}`, `\\arg(z) = ${tex(theta)}`, `z = ${polarTex(r, theta)}`]);
  const rn = numeric(r);
  const an = numeric(a);
  const bn = numeric(b);
  const ok = Number.isFinite(rn) && Math.abs(rn * rn - (an * an + bn * bn)) < 1e-8;
  sb.verify("Check the modulus", `a^2+b^2 = ${tex(simplify(`(${a})^2+(${b})^2`))}`, "This should equal |z|².");
  return {
    topic: "complex",
    topicTitle: "Complex numbers",
    level: "university",
    input,
    answerLatex: [
      `\\left|z\\right| = ${tex(r)}`,
      `\\arg(z) = ${tex(theta)}`,
      `z = ${polarTex(r, theta)}`,
    ],
    steps: sb.steps,
    verification: verification(ok, "Check that |z|² = a² + b²."),
    notes: [
      `Decimal modulus: ${fmtNumber(rn, 8)}`,
      `Decimal argument: ${fmtNumber(numeric(theta), 8)} rad (${fmtNumber((numeric(theta) * 180) / Math.PI, 6)}°)`,
    ],
    tier: "A",
    method: "Modulus–argument form",
  };
}
