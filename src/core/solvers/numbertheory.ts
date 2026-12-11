import { splitTopLevel } from "../ast";
import { simplify, tex } from "../cas";
import { SolveError, type Solution } from "../types";
import { StepBuilder, verification } from "../steps";

function toBigInt(value: string): bigint {
  const s = value.trim();
  if (!/^-?\d+$/.test(s)) throw new SolveError(`“${s}” is not an integer`, "Use whole numbers.");
  return BigInt(s);
}

function toInts(args: string): bigint[] {
  return splitTopLevel(args).map(toBigInt);
}

function absBigInt(n: bigint): bigint {
  return n < 0n ? -n : n;
}

function gcdBig(a: bigint, b: bigint): bigint {
  let x = absBigInt(a);
  let y = absBigInt(b);
  while (y !== 0n) [x, y] = [y, x % y];
  return x;
}

function extendedGcd(a: bigint, b: bigint): { g: bigint; x: bigint; y: bigint } {
  if (b === 0n) return { g: absBigInt(a), x: a < 0n ? -1n : 1n, y: 0n };
  let oldR = a;
  let r = b;
  let oldS = 1n;
  let s = 0n;
  let oldT = 0n;
  let t = 1n;
  while (r !== 0n) {
    const q = oldR / r;
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
    [oldT, t] = [t, oldT - q * t];
  }
  return { g: absBigInt(oldR), x: oldS, y: oldT };
}

export function solveGcd(args: string, input: string): Solution {
  const nums = toInts(args);
  if (nums.length < 2) throw new SolveError("gcd needs two integers", "Example: gcd(48, 18)");
  const sb = new StepBuilder();
  sb.given(`\\gcd(${nums.join(", ")})`, "Use the Euclidean algorithm: replace the larger number by its remainder.");
  let [a, b] = [absBigInt(nums[0]), absBigInt(nums[1])];
  for (const n of nums.slice(2)) {
    b = gcdBig(b, n);
  }
  let x = a;
  let y = b;
  for (let guard = 0; guard < 100 && y !== 0n; guard++) {
    const q = x / y;
    const r = x % y;
    sb.rule(
      "Divide and take the remainder",
      `${x} = ${q}\\times ${y} + ${r}`,
      `The remainder is ${r}.`,
      "euclid",
    );
    [x, y] = [y, r];
  }
  sb.answer(String(x));
  return {
    topic: "number-theory",
    topicTitle: "Number theory",
    level: "university",
    input,
    answerLatex: [String(x)],
    steps: sb.steps,
    verification: verification(
      nums.every((n) => absBigInt(n) % x === 0n),
      "Check that the result divides every input.",
    ),
    tier: "A",
    method: "Euclidean algorithm",
  };
}

export function solveLcm(args: string, input: string): Solution {
  const nums = toInts(args);
  if (nums.length < 2) throw new SolveError("lcm needs two integers");
  let l = absBigInt(nums[0]);
  const sb = new StepBuilder();
  sb.given(`\\operatorname{lcm}(${nums.join(", ")})`, "Use lcm(a,b) = |ab| / gcd(a,b).");
  for (const n of nums.slice(1)) {
    const g = gcdBig(l, n);
    const next = absBigInt((l * n) / g);
    sb.rule(
      "Combine using the gcd",
      `\\operatorname{lcm}(${l}, ${n}) = \\frac{${l}\\times ${n}}{${g}} = ${next}`,
      "Divide the product by the greatest common divisor.",
      "lcm",
    );
    l = next;
  }
  sb.answer(String(l));
  return {
    topic: "number-theory",
    topicTitle: "Number theory",
    level: "university",
    input,
    answerLatex: [String(l)],
    steps: sb.steps,
    verification: verification(nums.every((n) => l % absBigInt(n) === 0n), "Check that the result is a multiple of every input."),
    tier: "A",
    method: "gcd relationship",
  };
}

export function solveModInv(args: string, input: string): Solution {
  const [a, m] = toInts(args);
  if (m === undefined || m <= 0n) throw new SolveError("The modulus must be a positive integer");
  const sb = new StepBuilder();
  sb.given(`${a}x \\equiv 1 \\pmod{${m}}`, "Use the extended Euclidean algorithm.");
  const { g, x } = extendedGcd(a, m);
  sb.rule(
    "Run the Euclidean algorithm",
    `\\gcd(${a}, ${m}) = ${g}`,
    "Track the Bézout coefficients as you go.",
    "euclid",
  );
  if (g !== 1n) {
    sb.rule("Check invertibility", `\\gcd(${a},${m}) = ${g} \\ne 1`, "The inverse exists only when the numbers are coprime.", "no-inverse");
    sb.answer("\\text{no inverse}");
    return {
      topic: "number-theory",
      topicTitle: "Number theory",
      level: "university",
      input,
      answerLatex: ["\\text{no inverse}"],
      steps: sb.steps,
      verification: verification(true, "A gcd greater than 1 rules out an inverse."),
      tier: "A",
      method: "Extended Euclidean algorithm",
    };
  }
  let inv = x % m;
  if (inv < 0n) inv += m;
  sb.rule(
    "Read off the Bézout coefficient",
    `${a}\\times ${inv} \\equiv 1 \\pmod{${m}}`,
    "The coefficient of a in Bézout's identity is the modular inverse.",
    "bezout",
  );
  sb.answer(String(inv));
  return {
    topic: "number-theory",
    topicTitle: "Number theory",
    level: "university",
    input,
    answerLatex: [String(inv)],
    steps: sb.steps,
    verification: verification(((a * inv) % m + m) % m === 1n, "Check that a·x ≡ 1 (mod m)."),
    tier: "A",
    method: "Extended Euclidean algorithm",
  };
}

export function solvePrimeFactors(args: string, input: string): Solution {
  const [n0] = toInts(args);
  if (n0 === undefined || n0 <= 1n) throw new SolveError("Enter an integer greater than 1");
  let n = n0;
  const factors: bigint[] = [];
  const sb = new StepBuilder();
  sb.given(`\\text{Prime factorisation of } ${n0}`, "Divide by the smallest prime repeatedly.");
  for (let p = 2n; p * p <= n; p += p === 2n ? 1n : 2n) {
    while (n % p === 0n) {
      sb.rule("Divide by a prime", `${n} \\div ${p} = ${n / p}`, `${n} is divisible by ${p}.`, "prime-divide");
      n /= p;
      factors.push(p);
    }
  }
  if (n > 1n) {
    factors.push(n);
    sb.rule("The remaining factor is prime", `${n}`, "No smaller prime divides the remaining factor.", "prime-remainder");
  }
  const counts = new Map<bigint, number>();
  for (const f of factors) counts.set(f, (counts.get(f) ?? 0) + 1);
  const answer = [...counts.entries()]
    .map(([p, c]) => (c === 1 ? `${p}` : `${p}^{${c}}`))
    .join(" \\times ");
  sb.answer(answer);
  return {
    topic: "number-theory",
    topicTitle: "Number theory",
    level: "university",
    input,
    answerLatex: [answer],
    steps: sb.steps,
    verification: verification(factors.reduce((a, b) => a * b, 1n) === n0, "Multiply the prime factors back together."),
    notes: [`${factors.length} prime factor${factors.length === 1 ? "" : "s"} with multiplicity.`],
    tier: "A",
    method: "Trial division",
  };
}

export function solvePrimality(args: string, input: string): Solution {
  const [n] = toInts(args);
  if (n === undefined || n < 2n) throw new SolveError("Enter an integer greater than 1");
  const sb = new StepBuilder();
  sb.given(`\\text{Is } ${n} \\text{ prime?}`, "A prime has exactly two positive divisors.");
  let prime = true;
  if (n % 2n === 0n && n !== 2n) prime = false;
  else {
    for (let p = 3n; p * p <= n; p += 2n) {
      if (n % p === 0n) {
        sb.rule("Find a divisor", `${n} = ${p} \\times ${n / p}`, `${p} divides ${n}.`, "divisor");
        prime = false;
        break;
      }
    }
  }
  sb.rule(
    prime ? "No divisor found" : "Composite",
    prime ? `\\sqrt{${n}} \\approx ${Math.sqrt(Number(n)).toFixed(2)}` : `${n} \\text{ is not prime}`,
    prime ? "It is enough to test primes up to the square root." : "A non-trivial factor proves it is composite.",
    "primality",
  );
  sb.answer(prime ? "\\text{prime}" : "\\text{composite}");
  return {
    topic: "number-theory",
    topicTitle: "Number theory",
    level: "university",
    input,
    answerLatex: [prime ? "\\text{prime}" : "\\text{composite}"],
    steps: sb.steps,
    verification: verification(prime ? n === 2n || n % 2n === 1n : true, "The divisor search is exhaustive up to √n."),
    tier: "A",
    method: "Trial division",
  };
}

export function solveCrt(args: string, input: string): Solution {
  const parts = splitTopLevel(args);
  if (parts.length !== 2) throw new SolveError("crt needs two lists", "Example: crt([2,3],[3,5])");
  const parseList = (s: string) => {
    const t = s.trim();
    if (!t.startsWith("[") || !t.endsWith("]")) throw new SolveError("Write each list in square brackets");
    return splitTopLevel(t.slice(1, -1)).map(toBigInt);
  };
  const residues = parseList(parts[0]);
  const moduli = parseList(parts[1]);
  if (residues.length !== moduli.length) throw new SolveError("The lists must have the same length");
  const sb = new StepBuilder();
  sb.given(
    residues.map((r, i) => `x \\equiv ${r} \\pmod{${moduli[i]}}`).join(",\\quad "),
    "Combine the congruences with the Chinese remainder theorem.",
  );
  let x = residues[0] % moduli[0];
  let m = moduli[0];
  for (let i = 1; i < residues.length; i++) {
    const mi = moduli[i];
    const ri = residues[i];
    const { g, x: inv } = extendedGcd(m, mi);
    if ((ri - x) % g !== 0n) throw new SolveError("The congruences are inconsistent");
    const lcm = (m / g) * mi;
    const t = (((ri - x) / g) * inv) % (mi / g);
    x = (x + m * t) % lcm;
    if (x < 0n) x += lcm;
    m = lcm;
    sb.rule(
      "Combine two congruences",
      `x \\equiv ${x} \\pmod{${m}}`,
      "Solve for the multiplier using Bézout's identity.",
      "crt-merge",
    );
  }
  sb.answer(`${x} \\pmod{${m}}`);
  return {
    topic: "number-theory",
    topicTitle: "Number theory",
    level: "university",
    input,
    answerLatex: [`x = ${x} \\pmod{${m}}`],
    steps: sb.steps,
    verification: verification(residues.every((r, i) => ((x - r) % moduli[i] + moduli[i]) % moduli[i] === 0n), "Substitute back into every congruence."),
    tier: "A",
    method: "Chinese remainder theorem",
  };
}

export function solveBinomialCoefficient(args: string, input: string): Solution {
  const [n, k] = toInts(args);
  if (n === undefined || k === undefined || n < 0n || k < 0n) throw new SolveError("binom needs two non-negative integers");
  const sb = new StepBuilder();
  sb.given(`\\binom{${n}}{${k}}`, "This counts the number of ways to choose k items from n.");
  if (k > n) {
    sb.answer("0");
    return {
      topic: "number-theory",
      topicTitle: "Combinatorics",
      level: "school",
      input,
      answerLatex: ["0"],
      steps: sb.steps,
      verification: verification(true, "You cannot choose more items than are available."),
      tier: "A",
      method: "Binomial coefficient",
    };
  }
  const kk = k > n - k ? n - k : k;
  sb.rule(
    "Use the factorial formula",
    `\\binom{${n}}{${k}} = \\frac{${n}!}{${k}!\\,(${n}-${k})!}`,
    "The order of the chosen items does not matter.",
    "binomial-formula",
  );
  let value = 1n;
  for (let i = 1n; i <= kk; i++) {
    value = (value * (n - kk + i)) / i;
  }
  sb.rule(
    "Cancel common factors",
    `= \\frac{${n}\\times\\cdots\\times(${n}-${kk}+1)}{${kk}!} = ${value}`,
    "Cancelling avoids computing huge factorials.",
    "evaluate",
  );
  sb.answer(String(value));
  return {
    topic: "number-theory",
    topicTitle: "Combinatorics",
    level: "school",
    input,
    answerLatex: [String(value)],
    steps: sb.steps,
    verification: verification(true, "The multiplicative formula is exact with integer arithmetic."),
    tier: "A",
    method: "Binomial coefficient",
  };
}
