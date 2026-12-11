import { describe, expect, it } from "vitest";
import { solveDirect } from "../src/core/solve";

function answer(input: string): string {
  const solution = solveDirect(input);
  return solution.answerLatex.join(" | ");
}

describe("probe", () => {
  it("arithmetic", () => {
    expect(answer("12 + 3 * 4")).toContain("24");
  });
  it("fractions", () => {
    expect(answer("3/4 + 5/6")).toContain("19");
  });
  it("linear", () => {
    expect(answer("2x + 5 = 17")).toContain("6");
  });
  it("quadratic", () => {
    expect(answer("x^2 - 5x + 6 = 0")).toContain("3");
  });
  it("expand", () => {
    expect(answer("expand((x+3)(x-4))")).toContain("x");
  });
  it("factor", () => {
    expect(answer("factor(x^2 - 9)")).toContain("x");
  });
  it("derivative", () => {
    expect(answer("diff(x^3 sin(x), x)")).toContain("x");
  });
  it("integral", () => {
    expect(answer("integrate(3x^2 + 2x, x)")).toContain("x");
  });
  it("limit", () => {
    expect(answer("limit(sin(x)/x, x, 0)")).toContain("1");
  });
  it("det", () => {
    expect(answer("det(matrix([1,2],[3,4]))")).toContain("-2");
  });
  it("inverse", () => {
    expect(answer("inverse(matrix([2,1],[1,1]))")).toContain("1");
  });
  it("gcd", () => {
    expect(answer("gcd(48, 18)")).toContain("6");
  });
  it("stats", () => {
    expect(answer("stats(4, 8, 6, 5, 3)")).toContain("5");
  });
  it("trig", () => {
    expect(answer("sin(x) = 1/2")).toContain("x");
  });
  it("logs", () => {
    expect(answer("log(x) = 3")).toContain("x");
  });
  it("system", () => {
    expect(answer("y = 2x + 1\ny = -x + 7")).toContain("x");
  });
  it("line", () => {
    expect(answer("y = 3x - 2")).toContain("3");
  });
  it("percent", () => {
    expect(answer("15% of 240")).toContain("36");
  });
});
