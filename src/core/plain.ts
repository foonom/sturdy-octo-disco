/**
 * Converts the small LaTeX subset produced by the solvers into readable plain
 * text. Used for step headings, explanations, notes and graph captions, which
 * are intentionally rendered as prose rather than mathematics.
 */
const SYMBOLS: [RegExp, string][] = [
  [/\\left|\\right/g, ""],
  [/\\cdot/g, "·"],
  [/\\times/g, "×"],
  [/\\div/g, "÷"],
  [/\\pm/g, "±"],
  [/\\mp/g, "∓"],
  [/\\le(?:q)?\b/g, "≤"],
  [/\\ge(?:q)?\b/g, "≥"],
  [/\\neq?\b/g, "≠"],
  [/\\approx/g, "≈"],
  [/\\equiv/g, "≡"],
  [/\\infty/g, "∞"],
  [/\\Delta/g, "Δ"],
  [/\\delta/g, "δ"],
  [/\\lambda/g, "λ"],
  [/\\mu/g, "μ"],
  [/\\sigma/g, "σ"],
  [/\\pi/g, "π"],
  [/\\theta/g, "θ"],
  [/\\phi/g, "φ"],
  [/\\omega/g, "ω"],
  [/\\in\b/g, "∈"],
  [/\\pmod\{([^{}]*)\}/g, "(mod $1)"],
  [/\\quad|\\qquad|\\,|\\;|\\:|\\!/g, " "],
  [/\\sin/g, "sin"],
  [/\\cos/g, "cos"],
  [/\\tan/g, "tan"],
  [/\\arcsin/g, "arcsin"],
  [/\\arccos/g, "arccos"],
  [/\\arctan/g, "arctan"],
  [/\\ln/g, "ln"],
  [/\\log/g, "log"],
  [/\\exp/g, "exp"],
];

const SUPERSCRIPTS: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
  n: "ⁿ",
  i: "ⁱ",
};

function groupEnd(input: string, open: number): number {
  let depth = 0;
  for (let i = open; i < input.length; i += 1) {
    if (input[i] === "{") depth += 1;
    if (input[i] === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function replaceCommand(
  input: string,
  command: string,
  arity: number,
  render: (...args: string[]) => string,
): string {
  let output = input;
  for (let guard = 0; guard < 200; guard += 1) {
    const start = output.indexOf(`\\${command}{`);
    if (start < 0) break;
    let position = start + command.length + 1;
    const args: string[] = [];
    let valid = true;
    for (let arg = 0; arg < arity; arg += 1) {
      if (output[position] !== "{") {
        valid = false;
        break;
      }
      const end = groupEnd(output, position);
      if (end < 0) {
        valid = false;
        break;
      }
      args.push(output.slice(position + 1, end));
      position = end + 1;
    }
    if (!valid) break;
    output = output.slice(0, start) + render(...args) + output.slice(position);
  }
  return output;
}

/** A conservative LaTeX-to-text conversion for non-mathematical fields. */
export function plainMath(input: string): string {
  if (!input) return input;
  let output = input;

  output = output.replace(
    /\\begin\{pmatrix\}([\s\S]*?)\\end\{pmatrix\}/g,
    (_match, body: string) => {
      const rows = body
        .split(/\\\\/)
        .map((row) => row.split("&").map((cell) => cell.trim()).join(", "))
        .join("; ");
      return `(${rows})`;
    },
  );

  output = output
    .replace(/\\mathbb\{R\}/g, "ℝ")
    .replace(/\\mathbb\{N\}/g, "ℕ")
    .replace(/\\mathbb\{Z\}/g, "ℤ")
    .replace(/\\mathbb\{C\}/g, "ℂ");

  output = replaceCommand(output, "frac", 2, (numerator, denominator) => {
    const wrap = (value: string) => (/[+-]/.test(value) ? `(${value})` : value);
    return `${wrap(numerator.trim())}/${wrap(denominator.trim())}`;
  });
  output = replaceCommand(output, "sqrt", 1, (value) => `√(${value.trim()})`);
  for (const wrapper of ["text", "mathrm", "mathbf", "mathit", "mathcal", "operatorname", "mathbb"]) {
    output = replaceCommand(output, wrapper, 1, (value) => value);
  }

  for (const [pattern, replacement] of SYMBOLS) {
    output = output.replace(pattern, replacement);
  }

  output = output
    .replace(/\^\{([^{}]+)\}/g, (_match, exponent: string) => {
      const compact = exponent.replace(/\s+/g, "");
      const mapped = [...compact].map((char) => SUPERSCRIPTS[char]).join("");
      if (mapped && mapped.length === compact.length) return mapped;
      return exponent.length === 1 ? `^${exponent}` : `^(${exponent})`;
    })
    .replace(/_\{([^{}]+)\}/g, (_match, subscript: string) =>
      subscript.length === 1 ? `_${subscript}` : `_(${subscript})`,
    )
    .replace(/\\([{}%$&#_])/g, "$1")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  return output;
}
