import { splitTopLevel } from "../ast";
import { numeric, simplify, tex } from "../cas";
import { fmtNumber } from "../fraction";
import { SolveError, type Solution } from "../types";
import { StepBuilder, verification } from "../steps";

function parseData(args: string): number[] {
  const values = splitTopLevel(args).map((s) => Number(s.trim()));
  if (values.length === 0 || values.some((v) => !Number.isFinite(v))) {
    throw new SolveError("Enter a list of numbers", "Example: stats(4, 8, 6, 5, 3)");
  }
  return values;
}

function median(sorted: number[]): number {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function solveStats(args: string, input: string): Solution {
  const data = parseData(args);
  const n = data.length;
  const sum = data.reduce((a, b) => a + b, 0);
  const mean = sum / n;
  const sorted = [...data].sort((a, b) => a - b);
  const med = median(sorted);
  const counts = new Map<number, number>();
  for (const value of data) counts.set(value, (counts.get(value) ?? 0) + 1);
  const maxCount = Math.max(...counts.values());
  const modes = [...counts.entries()].filter(([, c]) => c === maxCount).map(([v]) => v);
  const range = sorted[sorted.length - 1] - sorted[0];
  const variance = data.reduce((acc, value) => acc + (value - mean) ** 2, 0) / n;
  const sampleVariance = n > 1 ? data.reduce((acc, value) => acc + (value - mean) ** 2, 0) / (n - 1) : 0;
  const sd = Math.sqrt(variance);
  const sampleSd = Math.sqrt(sampleVariance);
  const sb = new StepBuilder();
  sb.given(`\\text{Data: } ${data.join(", ")}`, "Summarise the centre and spread of the data.");
  sb.rule(
    "Add the values",
    `${data.join(" + ")} = ${fmtNumber(sum, 10)}`,
    `There are ${n} values.`,
    "sum",
  );
  sb.rule(
    "Compute the mean",
    `\\bar{x} = \\frac{${fmtNumber(sum, 10)}}{${n}} = ${fmtNumber(mean, 10)}`,
    "The mean is the total divided by the count.",
    "mean",
  );
  sb.rule(
    "Order the values and find the median",
    `${sorted.join(", ")} \\;\\Longrightarrow\\; \\text{median} = ${fmtNumber(med, 10)}`,
    n % 2 === 1 ? "The median is the middle value." : "The median is the average of the two middle values.",
    "median",
  );
  sb.rule(
    "Find the mode",
    maxCount === 1 ? "\\text{no mode (every value occurs once)}" : `\\text{mode} = ${modes.join(", ")}`,
    maxCount === 1 ? "Every value occurs once, so there is no repeated mode." : `The highest frequency is ${maxCount}.`,
    "mode",
  );
  sb.rule(
    "Compute the population variance and standard deviation",
    `\\sigma^2 = \\frac{1}{${n}}\\sum (x_i-\\bar x)^2 = ${fmtNumber(variance, 8)},\\quad \\sigma = ${fmtNumber(sd, 8)}`,
    "The population variance divides by n; the sample version divides by n−1.",
    "variance",
  );
  sb.rule(
    "State the range and sample standard deviation",
    `\\text{range} = ${fmtNumber(range, 8)},\\quad s = ${fmtNumber(sampleSd, 8)}`,
    "Range = maximum − minimum.",
    "range",
  );
  const answer = [
    `\\bar{x} = ${fmtNumber(mean, 8)}`,
    `\\text{median} = ${fmtNumber(med, 8)}`,
    maxCount === 1 ? "\\text{no mode}" : `\\text{mode} = ${modes.join(", ")}`,
    `\\sigma = ${fmtNumber(sd, 8)}`,
  ];
  sb.answer(answer);
  return {
    topic: "statistics",
    topicTitle: "Descriptive statistics",
    level: "school",
    input,
    answerLatex: answer,
    steps: sb.steps,
    verification: verification(
      Math.abs(mean - sum / n) < 1e-12 && Math.abs(sd * sd - variance) < 1e-12,
      "Recompute the mean and variance from the data.",
    ),
    notes: [
      `Population standard deviation: ${fmtNumber(sd, 8)}`,
      `Sample standard deviation: ${fmtNumber(sampleSd, 8)}`,
      `Interquartile range: ${fmtNumber(quartile(sorted, 0.75) - quartile(sorted, 0.25), 8)}`,
    ],
    tier: "A",
    method: "Summary statistics",
  };
}

function quartile(sorted: number[], p: number): number {
  const pos = (sorted.length - 1) * p;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base + 1] !== undefined ? sorted[base] + rest * (sorted[base + 1] - sorted[base]) : sorted[base];
}

function erf(x: number): number {
  // Abramowitz & Stegun 7.1.26, maximum error ~1.5e-7.
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

export function solveBinomialDistribution(args: string, input: string): Solution {
  const parts = splitTopLevel(args).map(Number);
  if (parts.length !== 3 || parts.some((x) => !Number.isFinite(x))) {
    throw new SolveError("binomial needs n, p and k", "Example: binomial(10, 0.3, 3)");
  }
  const [n, p, k] = parts;
  if (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 0 || k > n || p < 0 || p > 1) {
    throw new SolveError("Check the parameters", "n and k are integers with 0 ≤ k ≤ n, and 0 ≤ p ≤ 1.");
  }
  const sb = new StepBuilder();
  sb.given(`X \\sim \\operatorname{Binomial}(${n}, ${p}),\\quad P(X=${k})`, "Use the binomial probability formula.");
  const comb = simplify(`binom(${n},${k})`);
  const exact = simplify(`(${comb})*(${p})^(${k})*(1-(${p}))^(${n}-${k})`);
  const value = numeric(exact);
  sb.rule(
    "Choose which trials succeed",
    `\\binom{${n}}{${k}} = ${tex(comb)}`,
    "There are C(n,k) ways to choose which k trials are successes.",
    "combination",
  );
  sb.rule(
    "Multiply by the success and failure probabilities",
    `P(X=${k}) = \\binom{${n}}{${k}}(${tex(String(p))})^{${k}}(1-${tex(String(p))})^{${n}-${k}}`,
    "Each specific sequence of k successes and n−k failures has this probability.",
    "binomial-formula",
  );
  sb.rule(
    "Evaluate",
    `P(X=${k}) = ${tex(exact)} \\approx ${fmtNumber(value, 8)}`,
    "Simplify the exact expression, then give a decimal.",
    "evaluate",
  );
  sb.answer(tex(exact));
  const logP = Math.log(numeric(comb)) + k * Math.log(p) + (n - k) * Math.log(1 - p);
  const ok = Math.abs(value - Math.exp(logP)) < 1e-8;
  sb.verify(
    "Check with logarithms",
    `\\ln P \\approx ${fmtNumber(logP, 8)}`,
    "An independent log-space calculation avoids underflow.",
  );
  return {
    topic: "distributions",
    topicTitle: "Probability distributions",
    level: "university",
    input,
    answerLatex: [tex(exact), `\\approx ${fmtNumber(value, 8)}`],
    steps: sb.steps,
    verification: verification(ok, "Cross-check the probability with a log-space computation."),
    notes: [`Mean = np = ${fmtNumber(n * p, 8)}`, `Variance = np(1−p) = ${fmtNumber(n * p * (1 - p), 8)}`],
    tier: "A",
    method: "Binomial distribution",
  };
}

export function solveNormalDistribution(args: string, input: string): Solution {
  const parts = splitTopLevel(args).map(Number);
  if (parts.length < 3 || parts.some((x) => !Number.isFinite(x))) {
    throw new SolveError("normal needs μ, σ and x", "Example: normal(0, 1, 1.96)");
  }
  const [mu, sigma, x] = parts;
  if (sigma <= 0) throw new SolveError("The standard deviation must be positive");
  const z = (x - mu) / sigma;
  const probability = normalCdf(z);
  const sb = new StepBuilder();
  sb.given(`X \\sim N(${mu}, ${sigma}^2),\\quad P(X \\le ${x})`, "Standardise, then use the normal CDF.");
  sb.rule(
    "Standardise the value",
    `z = \\frac{x-\\mu}{\\sigma} = \\frac{${x}-(${mu})}{${sigma}} = ${fmtNumber(z, 8)}`,
    "The z-score counts standard deviations from the mean.",
    "z-score",
  );
  sb.rule(
    "Use the standard normal CDF",
    `P(X \\le ${x}) = \\Phi(${fmtNumber(z, 8)}) \\approx ${fmtNumber(probability, 8)}`,
    "Φ is the area under the standard normal curve to the left of z.",
    "normal-cdf",
  );
  sb.answer(fmtNumber(probability, 8));
  return {
    topic: "distributions",
    topicTitle: "Probability distributions",
    level: "university",
    input,
    answerLatex: [fmtNumber(probability, 8)],
    steps: sb.steps,
    verification: verification(probability >= 0 && probability <= 1, "The result is a probability, so it must lie in [0,1]."),
    notes: [
      `P(X ≤ ${x}) ≈ ${fmtNumber(probability, 8)}`,
      `P(X > ${x}) ≈ ${fmtNumber(1 - probability, 8)}`,
      "Φ is evaluated with a high-accuracy numerical approximation.",
    ],
    tier: "A",
    method: "Standard normal distribution",
  };
}

export function solveNormalInterval(args: string, input: string): Solution {
  const parts = splitTopLevel(args).map(Number);
  if (parts.length !== 4 || parts.some((x) => !Number.isFinite(x))) {
    throw new SolveError("normalcdf needs μ, σ, a and b", "Example: normalcdf(0, 1, -1, 1)");
  }
  const [mu, sigma, a, b] = parts;
  if (sigma <= 0) throw new SolveError("The standard deviation must be positive");
  const za = (a - mu) / sigma;
  const zb = (b - mu) / sigma;
  const probability = normalCdf(zb) - normalCdf(za);
  const sb = new StepBuilder();
  sb.given(`X \\sim N(${mu}, ${sigma}^2),\\quad P(${a} \\le X \\le ${b})`, "Convert both endpoints to z-scores.");
  sb.rule(
    "Standardise both endpoints",
    `z_1 = ${fmtNumber(za, 8)},\\quad z_2 = ${fmtNumber(zb, 8)}`,
    "Subtract the mean and divide by the standard deviation.",
    "z-scores",
  );
  sb.rule(
    "Subtract the CDF values",
    `P = \\Phi(${fmtNumber(zb, 8)}) - \\Phi(${fmtNumber(za, 8)}) \\approx ${fmtNumber(probability, 8)}`,
    "The area between two values is the difference of the left-tail areas.",
    "interval",
  );
  sb.answer(fmtNumber(probability, 8));
  return {
    topic: "distributions",
    topicTitle: "Probability distributions",
    level: "university",
    input,
    answerLatex: [fmtNumber(probability, 8)],
    steps: sb.steps,
    verification: verification(probability >= 0 && probability <= 1, "The result must be a probability."),
    tier: "A",
    method: "Normal distribution interval",
  };
}
