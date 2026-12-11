import { plainMath } from "./plain";
import type { Step, StepKind, Verification } from "./types";

let counter = 0;
export function resetStepIds() {
  counter = 0;
}

export class StepBuilder {
  readonly steps: Step[] = [];

  add(
    kind: StepKind,
    title: string,
    latex?: string,
    detail?: string,
    rule?: string,
  ): this {
    this.steps.push({
      id: `s${++counter}`,
      kind,
      title: plainMath(title),
      latex,
      detail: detail === undefined ? detail : plainMath(detail),
      rule,
    });
    return this;
  }

  given(latex: string, detail = "This is the problem we are asked to solve.") {
    return this.add("given", "Start with the problem", latex, detail, "given");
  }

  rewrite(title: string, latex: string, detail?: string, rule = "rewrite") {
    return this.add("rewrite", title, latex, detail, rule);
  }

  rule(title: string, latex: string, detail: string, rule: string) {
    return this.add("rule", title, latex, detail, rule);
  }

  solve(title: string, latex: string, detail?: string) {
    return this.add("solve", title, latex, detail, "solve");
  }

  verify(label: string, latex?: string, detail?: string) {
    return this.add("verify", "Check the answer", latex, detail ?? label, "verify");
  }

  answer(latex: string | string[], detail = "This is the final result.") {
    const values = Array.isArray(latex) ? latex : [latex];
    return this.add("answer", "Answer", values.join("\\quad\\text{or}\\quad"), detail, "answer");
  }

  get last(): Step | undefined {
    return this.steps[this.steps.length - 1];
  }
}

export function verification(ok: boolean, label: string, latex?: string): Verification {
  return { ok, label: plainMath(label), latex };
}

/** Joins multiple display lines with generous spacing. */
export function lines(...items: string[]): string {
  return items.filter(Boolean).join("\\qquad ");
}

export function aligned(...items: string[]): string {
  return `\\begin{aligned}${items.join("\\\\")}\\end{aligned}`;
}

/** Small helper for "x = ...,\ y = ..." style answers. */
export function assignments(values: Record<string, string>): string {
  return Object.entries(values)
    .map(([k, v]) => `${k} = ${v}`)
    .join(",\\quad ");
}
