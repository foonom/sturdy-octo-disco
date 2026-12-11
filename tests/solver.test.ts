import { describe, expect, it } from "vitest";
import { solveDirect } from "../src/core/solve";
import { SolveError } from "../src/core/types";

function answer(input: string): string {
  return solveDirect(input).answerLatex.join(" | ");
}

describe("worked solutions", () => {
  it("evaluates arithmetic in the right order", () => {
    expect(answer("12 + 3 * 4")).toContain("24");
    expect(answer("2^10 - 24")).toContain("1000");
  });

  it("keeps fractions exact", () => {
    expect(answer("3/4 + 5/6")).toContain("\\frac{19}{12}");
  });

  it("solves linear equations", () => {
    expect(answer("2x + 5 = 17")).toMatch(/x\s*=\s*6|6/);
  });

  it("solves quadratics with the formula", () => {
    const solution = solveDirect("x^2 - 5x + 6 = 0");
    expect(solution.answerLatex.join(" ")).toMatch(/2|3/);
    expect(solution.steps.some((step) => /quadratic|factor/i.test(step.title))).toBe(true);
  });

  it("expands and factorises expressions", () => {
    expect(answer("expand((x+3)(x-4))")).toContain("x^{2}");
    expect(answer("factor(x^2 - 9)")).toContain("x");
  });

  it("differentiates products", () => {
    expect(answer("diff(x^3 sin(x), x)")).toContain("\\cos");
  });

  it("integrates by parts", () => {
    expect(answer("integrate(x e^x, x)")).toContain("e^{x}");
  });

  it("evaluates limits", () => {
    expect(answer("limit(sin(x)/x, x, 0)")).toBe("1");
  });

  it("computes determinants and inverses", () => {
    expect(answer("det(matrix([1,2],[3,4]))")).toContain("-2");
    expect(answer("inverse(matrix([2,1],[1,1]))")).toContain("\\begin{pmatrix}");
  });

  it("handles number theory and statistics", () => {
    expect(answer("gcd(48, 18)")).toContain("6");
    expect(answer("modinv(17, 43)")).toContain("38");
    expect(answer("stats(4, 8, 6, 5, 3)")).toContain("5.2");
  });

  it("solves simultaneous equations", () => {
    expect(answer("y = 2x + 1\ny = -x + 7")).toContain("x");
  });

  it("returns exact complex powers", () => {
    expect(answer("complexpow(1 + i, 8)")).toBe("16");
  });

  it("keeps step headings and explanations free of raw LaTeX", () => {
    for (const query of [
      "x^2 - 5x + 6 = 0",
      "diff(x^3 sin(x), x)",
      "diff(exp(2x) cos(3x), x)",
      "eigen(matrix([2,1],[1,2]))",
    ]) {
      const solution = solveDirect(query);
      for (const step of solution.steps) {
        expect(step.title).not.toContain("\\");
        expect(step.detail ?? "").not.toContain("\\");
      }
    }
    expect(solveDirect("x^2 - 5x + 6 = 0").plot?.display).toContain("x^{2}");
  });

  it("labels results with an honesty tier", () => {
    const solution = solveDirect("x^2 - 5x + 6 = 0");
    expect(["A", "B", "C"]).toContain(solution.tier);
    expect(solution.steps.length).toBeGreaterThan(1);
    expect(solution.verification || solution.steps.some((step) => step.kind === "verify")).toBeTruthy();
  });

  it("rejects empty and malformed input with a hint", () => {
    expect(() => solveDirect("")).toThrow(SolveError);
    try {
      solveDirect("@@@");
    } catch (error) {
      expect(error).toBeInstanceOf(SolveError);
      expect((error as SolveError).message.length).toBeGreaterThan(0);
    }
  });

  it("caps very large inputs", () => {
    expect(() => solveDirect("1+".repeat(2000))).toThrow(/too long/i);
  });
});
