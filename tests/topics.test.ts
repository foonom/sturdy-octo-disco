import { describe, expect, it } from "vitest";
import { solveDirect } from "../src/core/solve";
import { TOPICS } from "../src/core/topics";

describe("every curated topic example", () => {
  for (const topic of TOPICS) {
    describe(topic.title, () => {
      topic.examples.forEach((example, index) => {
        it(`example ${index + 1}: ${example.replace(/\n/g, " / ")}`, () => {
          const solution = solveDirect(example);
          expect(solution.steps.length).toBeGreaterThan(0);
          expect(solution.answerLatex.length).toBeGreaterThan(0);
          expect(solution.answerLatex.join(" ")).not.toMatch(/\bundefined\b|\bNaN\b/);
          expect(["A", "B", "C"]).toContain(solution.tier);
          expect(solution.topicTitle.trim().length).toBeGreaterThan(0);
          expect(solution.steps.some((step) => step.kind === "answer")).toBe(true);
        });
      });
    });
  }
});
