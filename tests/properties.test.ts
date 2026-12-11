import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { diff, equivalent, expand, numeric, subst } from "../src/core/cas";
import { solveDirect } from "../src/core/solve";

describe("algebraic properties", () => {
  it("differentiates random quadratics correctly", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -9, max: 9 }),
        fc.integer({ min: -20, max: 20 }),
        fc.integer({ min: -20, max: 20 }),
        (a, b, c) => {
          const expression = `(${a})*x^2+(${b})*x+(${c})`;
          const derivative = diff(expression, "x");
          const point = 1.37;
          const actual = numeric(subst(derivative, "x", String(point)));
          const expected = 2 * a * point + b;
          expect(Math.abs(actual - expected)).toBeLessThan(1e-7);
        },
      ),
      { numRuns: 25 },
    );
  });

  it("expands random binomial products correctly", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -12, max: 12 }),
        fc.integer({ min: -12, max: 12 }),
        (a, b) => {
          const expanded = expand(`(x+(${a}))*(x+(${b}))`);
          const expected = `x^2+(${a + b})*x+(${a * b})`;
          expect(equivalent(expanded, expected)).toBe(true);
        },
      ),
      { numRuns: 20 },
    );
  });

  it("verifies every random integer linear equation it solves", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -9, max: 9 }).filter((a) => a !== 0),
        fc.integer({ min: -20, max: 20 }),
        fc.integer({ min: -20, max: 20 }),
        (a, b, c) => {
          const solution = solveDirect(`${a}x + ${b} = ${c}`);
          expect(solution.verification).toBeDefined();
          expect(solution.verification?.ok).toBe(true);
        },
      ),
      { numRuns: 20 },
    );
  });
});
