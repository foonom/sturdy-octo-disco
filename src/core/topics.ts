import type { Level, TopicMeta } from "./types";

export const LEVELS: { id: Level; label: string; short: string }[] = [
  { id: "school", label: "School", short: "School" },
  { id: "sixth", label: "Sixth form", short: "Sixth" },
  { id: "university", label: "University", short: "Uni" },
];

export const LEVEL_LABEL: Record<Level, string> = {
  school: "School",
  sixth: "Sixth form",
  university: "University",
};

export const TOPICS: TopicMeta[] = [
  {
    id: "arithmetic",
    title: "Arithmetic & order of operations",
    level: "school",
    blurb: "Evaluate expressions exactly, following BIDMAS/PEMDAS.",
    examples: ["12 + 3 × 4", "(8 − 3)² ÷ 5", "2^10 − 24"],
  },
  {
    id: "fractions",
    title: "Fractions",
    level: "school",
    blurb: "Add, subtract, multiply and divide fractions with exact working.",
    examples: ["3/4 + 5/6", "7/8 − 2/3", "(2/3) × (9/10)"],
  },
  {
    id: "percentages",
    title: "Percentages & proportion",
    level: "school",
    blurb: "Percentage of an amount, percentage change and reverse percentages.",
    examples: ["15% of 240", "increase 80 by 12.5%", "18 is what percent of 45"],
  },
  {
    id: "surds",
    title: "Surds & rationalising",
    level: "school",
    blurb: "Simplify square roots and remove surds from denominators.",
    examples: ["sqrt(72)", "3 sqrt(50)", "1/sqrt(2)"],
  },
  {
    id: "simplify",
    title: "Simplify expressions",
    level: "school",
    blurb: "Collect like terms, cancel factors and apply identities.",
    examples: ["simplify((x^2-1)/(x-1))", "simplify(sin(x)^2 + cos(x)^2)", "simplify(3x + 5x - 2x)"],
  },
  {
    id: "expand",
    title: "Expand expressions",
    level: "school",
    blurb: "Multiply out brackets, including binomial powers.",
    examples: ["expand((x+3)(x-4))", "expand((2x-1)^4)", "expand((x+2)(x^2-x+1))"],
  },
  {
    id: "factor",
    title: "Factorise expressions",
    level: "school",
    blurb: "Take out common factors and recognise standard identities.",
    examples: ["factor(x^2 - 9)", "factor(2x^2 + 7x + 3)", "factor(x^3 - x)"],
  },
  {
    id: "linear",
    title: "Linear equations",
    level: "school",
    blurb: "Solve equations with inverse operations, step by step.",
    examples: ["2x + 5 = 17", "3(x - 4) = 2x + 7", "5 - 2x = 11"],
  },
  {
    id: "inequalities",
    title: "Linear inequalities",
    level: "school",
    blurb: "Solve and represent inequalities, including sign flips.",
    examples: ["3x + 4 < 19", "5 - 2x ≥ 11", "2(x+1) ≤ 4x - 6"],
  },
  {
    id: "lines",
    title: "Straight lines",
    level: "school",
    blurb: "Read the gradient and intercepts from a linear equation.",
    examples: ["y = 3x - 2", "y = -1/2 x + 4", "y = 5 - 2x"],
  },
  {
    id: "quadratic",
    title: "Quadratic equations",
    level: "school",
    blurb: "Discriminant, quadratic formula, roots and vertex.",
    examples: ["x^2 - 5x + 6 = 0", "2x^2 + 3x - 2 = 0", "x^2 + 2x + 5 = 0"],
  },
  {
    id: "systems",
    title: "Simultaneous equations",
    level: "school",
    blurb: "Solve 2×2 and 3×3 linear systems by Gauss–Jordan elimination.",
    examples: ["y = 2x + 1\ny = -x + 7", "2x + 3y = 12\nx - y = 1", "x + y + z = 6\nx - y + z = 2\n2x + y - z = 1"],
  },
  {
    id: "polynomial",
    title: "Polynomial equations",
    level: "sixth",
    blurb: "Factorise higher-degree polynomials and find all roots.",
    examples: ["x^3 - 6x^2 + 11x - 6 = 0", "x^4 - 5x^2 + 4 = 0", "2x^3 + x^2 - 8x - 4 = 0"],
  },
  {
    id: "logarithms",
    title: "Logs & exponentials",
    level: "sixth",
    blurb: "Log laws, exponential equations and logarithmic equations.",
    examples: ["log(x) = 3", "2^x = 32", "log(8, 2)", "ln(e^3)"],
  },
  {
    id: "trig-equations",
    title: "Trigonometric equations",
    level: "sixth",
    blurb: "General solutions using inverse functions and periodicity.",
    examples: ["sin(x) = 1/2", "cos(x) = -sqrt(3)/2", "tan(x) = 1"],
  },
  {
    id: "sequences",
    title: "Sequences & series",
    level: "sixth",
    blurb: "Arithmetic and geometric nth terms and sums.",
    examples: ["ap(3, 4, 10)", "gp(2, 3, 5)", "ap(10, -2, 8)"],
  },
  {
    id: "vectors",
    title: "Vectors",
    level: "sixth",
    blurb: "Dot products, cross products and magnitudes.",
    examples: ["dot([1, 2, 3], [4, 5, 6])", "cross([1, 0, 0], [0, 1, 0])", "norm([3, 4])"],
  },
  {
    id: "derivatives",
    title: "Differentiation",
    level: "sixth",
    blurb: "Rules for differentiating sums, products, quotients and chains.",
    examples: ["diff(x^3 sin(x), x)", "diff((x^2+1)/(x-1), x)", "diff(exp(2x) cos(3x), x)"],
  },
  {
    id: "integrals",
    title: "Integration",
    level: "sixth",
    blurb: "Power rule, standard integrals, substitution, parts and definite integrals.",
    examples: ["integrate(3x^2 + 2x, x)", "integrate(x e^x, x)", "integrate(1/(x^2-1), x)", "integrate(x^2, 0, 2)"],
  },
  {
    id: "matrices",
    title: "Matrices & determinants",
    level: "sixth",
    blurb: "Determinants, inverses, rref, rank and eigenvalues with row operations.",
    examples: ["det(matrix([1,2],[3,4]))", "inverse(matrix([2,1],[1,1]))", "rref(matrix([1,2,3],[4,5,6]))", "eigen(matrix([2,1],[1,2]))"],
  },
  {
    id: "newton",
    title: "Numerical methods",
    level: "sixth",
    blurb: "Newton–Raphson iteration with a table of estimates.",
    examples: ["newton(x^2 - 2, 1)", "newton(x^3 - x - 2, 1.5)", "newton(cos(x) - x, 0.5)"],
  },
  {
    id: "limits",
    title: "Limits",
    level: "university",
    blurb: "Direct substitution, L'Hôpital and numerical checks.",
    examples: ["limit(sin(x)/x, x, 0)", "limit((1-cos(x))/x^2, x, 0)", "limit((2x^2+1)/(x^2-3), x, Infinity)"],
  },
  {
    id: "taylor",
    title: "Taylor & Maclaurin series",
    level: "university",
    blurb: "Build polynomials term by term from derivatives at a point.",
    examples: ["taylor(exp(x), x, 0, 5)", "taylor(sin(x), x, 0, 7)", "taylor(ln(x), x, 1, 4)"],
  },
  {
    id: "complex",
    title: "Complex numbers",
    level: "university",
    blurb: "Modulus, argument, polar form and De Moivre's theorem.",
    examples: ["complex(3 + 4i)", "complexpow(1 + i, 8)", "complex(1 - sqrt(3) i)"],
  },
  {
    id: "ode",
    title: "Differential equations",
    level: "university",
    blurb: "Separable first-order ODEs and constant-coefficient second-order ODEs.",
    examples: ["ode(y' = 2y)", "ode(y' = 3x^2)", "ode(y'' + 3y' + 2y = 0)"],
  },
  {
    id: "laplace",
    title: "Laplace transforms",
    level: "university",
    blurb: "Forward and inverse transforms using the standard table.",
    examples: ["laplace(exp(2t), t, s)", "laplace(sin(3t), t, s)", "laplace(t^2, t, s)"],
  },
  {
    id: "implicit",
    title: "Implicit differentiation",
    level: "university",
    blurb: "Find dy/dx from an implicit curve using partial derivatives.",
    examples: ["impdiff(x^2 + y^2 = 25, x)", "impdiff(x^3 + y^3 = 6xy, x)"],
  },
  {
    id: "statistics",
    title: "Descriptive statistics",
    level: "school",
    blurb: "Mean, median, mode, range and standard deviation.",
    examples: ["stats(4, 8, 6, 5, 3)", "stats(12, 15, 11, 15, 18, 10)", "stats(2, 4, 4, 4, 5, 7, 9)"],
  },
  {
    id: "distributions",
    title: "Probability distributions",
    level: "university",
    blurb: "Binomial and normal probabilities with exact and numerical working.",
    examples: ["binomial(10, 0.3, 3)", "normal(0, 1, 1.96)", "normalcdf(0, 1, -1, 1)"],
  },
  {
    id: "number-theory",
    title: "Number theory & combinatorics",
    level: "university",
    blurb: "Euclid's algorithm, modular inverses, CRT, primes and binomial coefficients.",
    examples: ["gcd(48, 18)", "modinv(17, 43)", "pfactor(360)", "crt([2, 3], [3, 5])", "binom(10, 3)"],
  },
];

export const TOPIC_BY_ID = new Map(TOPICS.map((topic) => [topic.id, topic]));

export const CURATED_EXAMPLES = [
  "2x + 5 = 17",
  "x^2 - 5x + 6 = 0",
  "3/4 + 5/6",
  "diff(x^3 sin(x), x)",
  "integrate(1/(x^2-1), x)",
  "limit(sin(x)/x, x, 0)",
  "rref(matrix([1,2,3],[4,5,6]))",
  "y = 2x + 1\ny = -x + 7",
];

export function topicsAtLevel(level: Level | "all"): TopicMeta[] {
  return level === "all" ? TOPICS : TOPICS.filter((topic) => topic.level === level);
}

/** Best-effort mapping from a solution topic id to browse metadata. */
export function topicMeta(id: string): TopicMeta | undefined {
  return TOPIC_BY_ID.get(id);
}
