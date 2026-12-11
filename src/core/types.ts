export type Level = "school" | "sixth" | "university";

export type StepKind =
  | "given"
  | "rewrite"
  | "rule"
  | "substitute"
  | "simplify"
  | "solve"
  | "verify"
  | "answer";

export interface Step {
  id: string;
  kind: StepKind;
  /** Short imperative heading, e.g. "Apply the quadratic formula". */
  title: string;
  /** Display maths. Already converted to KaTeX-safe LaTeX. */
  latex?: string;
  /** One or two sentences explaining why this move is legal. */
  detail?: string;
  /** Machine-readable rule name used by tests and the UI tag. */
  rule?: string;
}

export interface Verification {
  ok: boolean;
  /** What was checked, e.g. "Substitute x = 2 into the original equation". */
  label: string;
  latex?: string;
}

export interface PlotSpec {
  /** Nerdamer-compatible expression in one variable. */
  expression: string;
  /** LaTeX for the curve label; falls back to `expression` when absent. */
  display?: string;
  variable: string;
  /** Optional points to mark (roots, stationary points, ...). */
  points?: { x: number; y?: number; label: string }[];
  yMin?: number;
  yMax?: number;
  /** Curve sampled inside the worker so the UI never needs the CAS. */
  samples?: { x: number; y: number }[];
  xMin?: number;
  xMax?: number;
}

export interface Solution {
  topic: string;
  topicTitle: string;
  level: Level;
  input: string;
  /** Each entry is an independent answer (e.g. two branches). */
  answerLatex: string[];
  steps: Step[];
  verification?: Verification;
  notes?: string[];
  warnings?: string[];
  tier: "A" | "B" | "C";
  plot?: PlotSpec;
  /** Method label shown in the answer card, e.g. "Quadratic formula". */
  method?: string;
}

export interface SolveOptions {
  /** Exact answers stay exact; approx adds decimal values. */
  approx?: boolean;
  /** Variable to solve for. Inferred when omitted. */
  variable?: string;
  /** Optional method hint from the UI. */
  method?: string;
}

export class SolveError extends Error {
  hint?: string;
  constructor(message: string, hint?: string) {
    super(message);
    this.name = "SolveError";
    this.hint = hint;
  }
}

export interface TopicMeta {
  id: string;
  title: string;
  level: Level;
  blurb: string;
  examples: string[];
  /** Shown in the sidebar group order. */
  order?: number;
}

export interface ParsedInput {
  raw: string;
  normalized: string;
  command?: string;
  args?: string;
  equations: string[];
  isEquation: boolean;
  isInequality: boolean;
}
