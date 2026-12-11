import { describe, it } from "vitest";
import { rectform, simplify, tex, numeric } from "../src/core/cas";

describe("complex probe", () => {
  it("prints", () => {
    for (const expr of ["(1+i)^(8)", "(1 + i)^(8)", "(1+i)^8"]) {
      try {
        console.log(expr, "rectform=>", rectform(expr), "simplify=>", simplify(expr), "tex=>", tex(simplify(expr)), "num=>", numeric(expr));
      } catch (e) {
        console.log(expr, "ERR", (e as Error).message);
      }
    }
  });
});
