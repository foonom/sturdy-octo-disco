import { describe, it } from "vitest";
import { solveDirect } from "../src/core/solve";
import { TOPICS } from "../src/core/topics";

describe("all topic examples", () => {
  it("runs and reports", () => {
    const failures: string[] = [];
    for (const topic of TOPICS) {
      for (const example of topic.examples) {
        try {
          const s = solveDirect(example);
          const titles = s.steps.map((step) => step.title).join(" / ");
          console.log(`OK [${topic.id}] ${JSON.stringify(example)} => ${s.answerLatex.join(" | ")} :: ${s.tier} :: ${titles}`);
        } catch (err) {
          failures.push(`${topic.id} :: ${example} :: ${(err as Error).message}`);
          console.log(`FAIL [${topic.id}] ${JSON.stringify(example)} => ${(err as Error).message}`);
        }
      }
    }
    console.log(`\n${failures.length} failures\n${failures.join("\n")}`);
  });
});
