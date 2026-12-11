/** Exact rational arithmetic with BigInt numerators/denominators. */
export class Frac {
  readonly n: bigint;
  readonly d: bigint;

  constructor(n: bigint | number, d: bigint | number = 1n) {
    let num = typeof n === "bigint" ? n : BigInt(n);
    let den = typeof d === "bigint" ? d : BigInt(d);
    if (den === 0n) throw new Error("Division by zero");
    if (den < 0n) {
      num = -num;
      den = -den;
    }
    const g = gcd(abs(num), den);
    this.n = num / g;
    this.d = den / g;
  }

  static fromString(raw: string): Frac {
    const s = raw.trim();
    if (!s) throw new Error("Empty number");
    if (s.includes("/")) {
      const [a, b] = s.split("/");
      return new Frac(Number(a), Number(b));
    }
    if (s.includes(".")) {
      const [whole, frac = ""] = s.split(".");
      const sign = whole.startsWith("-") ? -1n : 1n;
      const w = BigInt(whole.replace("-", "") || "0");
      const den = 10n ** BigInt(frac.length);
      const num = w * den + BigInt(frac || "0");
      return new Frac(sign * num, den);
    }
    return new Frac(Number(s));
  }

  add(o: Frac) {
    return new Frac(this.n * o.d + o.n * this.d, this.d * o.d);
  }
  sub(o: Frac) {
    return new Frac(this.n * o.d - o.n * this.d, this.d * o.d);
  }
  mul(o: Frac) {
    return new Frac(this.n * o.n, this.d * o.d);
  }
  div(o: Frac) {
    return new Frac(this.n * o.d, this.d * o.n);
  }
  pow(k: number): Frac {
    if (!Number.isInteger(k)) throw new Error("Non-integer exponent");
    if (k < 0) return new Frac(1).div(this.pow(-k));
    let out = new Frac(1);
    for (let i = 0; i < k; i++) out = out.mul(this);
    return out;
  }
  neg() {
    return new Frac(-this.n, this.d);
  }
  eq(o: Frac) {
    return this.n === o.n && this.d === o.d;
  }
  lt(o: Frac) {
    return this.n * o.d < o.n * this.d;
  }
  isZero() {
    return this.n === 0n;
  }
  isNeg() {
    return this.n < 0n;
  }
  toNumber() {
    return Number(this.n) / Number(this.d);
  }
  toString(): string {
    return this.d === 1n ? this.n.toString() : `${this.n}/${this.d}`;
  }
  toLatex(): string {
    if (this.d === 1n) return this.n.toString();
    return this.n < 0n
      ? `-\\frac{${abs(this.n).toString()}}{${this.d.toString()}}`
      : `\\frac{${this.n.toString()}}{${this.d.toString()}}`;
  }
}

export function abs(x: bigint): bigint {
  return x < 0n ? -x : x;
}

export function gcd(a: bigint, b: bigint): bigint {
  let x = a;
  let y = b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

export function powBigInt(base: bigint, exp: number): bigint {
  let out = 1n;
  for (let i = 0; i < exp; i++) out *= base;
  return out;
}

/** Formats a JS number for display without floating-point noise. */
export function fmtNumber(x: number, digits = 6): string {
  if (!Number.isFinite(x)) return x > 0 ? "\\infty" : "-\\infty";
  if (Number.isInteger(x)) return String(x);
  return Number(x.toPrecision(digits)).toString();
}
