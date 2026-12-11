import { describe, it } from "vitest";
import { diff, factor, integrate, limit, numeric, partfrac, simplify, tex } from "../src/core/cas";

describe("cas probe", () => {
  it("prints", () => {
    const show = (label: string, value: () => unknown) => {
      try {
        console.log(label, "=>", value());
      } catch (err) {
        console.log(label, "ERR", (err as Error).message);
      }
    };
    show("partfrac", () => partfrac("1/(x^2-1)", "x"));
    show("simplify partfrac", () => simplify(partfrac("1/(x^2-1)", "x")));
    show("limit inf", () => limit("(2x^2+1)/(x^2-3)", "x", "Infinity"));
    show("limit inf original", () => limit("(2*x^2+1)/(x^2-3)", "x", "Infinity"));
    show("diff Fx", () => diff("(x^3+y^3)-(6*x*y)", "x"));
    show("diff Fy", () => diff("(x^3+y^3)-(6*x*y)", "y"));
    show("implicit", () => simplify("-(3x^2-6y)/(3y^2-6x)"));
    show("implicit2", () => simplify("(6*y-3*x^2)/(3*y^2-6*x)"));
    show("complexpow", () => simplify("(1+i)^8"));
    show("complexpow tex", () => tex(simplify("(1+i)^8")));
    show("factor diff squares", () => factor("x^2-9"));
    show("numeric complexpow", () => numeric("(1+i)^8"));
    show("integrate bye", () => integrate("x*e^x", "x"));
  });
});
