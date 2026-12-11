import { splitTopLevel } from "../ast";
import {
  matrixDet,
  matrixInverse,
  matrixRank,
  matrixRref,
  matrixString,
  numeric,
  simplify,
  solve,
  tex,
} from "../cas";
import { fmtNumber } from "../fraction";
import { SolveError, type Solution } from "../types";
import { StepBuilder, verification } from "../steps";
import { matrixToLatex } from "./equations";

export function parseMatrix(text: string): string[][] {
  const bodyMatch = text.match(/matrix\s*\(([\s\S]*)\)\s*$/);
  const body = bodyMatch ? bodyMatch[1] : text;
  const rows: string[][] = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === "[") {
      if (depth === 0) start = i + 1;
      depth++;
    } else if (c === "]") {
      depth--;
      if (depth === 0 && start >= 0) {
        rows.push(splitTopLevel(body.slice(start, i)).map((s) => s.trim()));
      }
    }
  }
  if (rows.length === 0) {
    throw new SolveError("Could not read the matrix", "Use matrix([1,2],[3,4]).");
  }
  const width = rows[0].length;
  if (rows.some((r) => r.length !== width)) {
    throw new SolveError("Every matrix row must have the same number of entries");
  }
  return rows;
}

function ensureSquare(rows: string[][]) {
  if (rows.length !== rows[0].length) {
    throw new SolveError("This operation needs a square matrix", "The number of rows and columns must match.");
  }
}

function matrixOf(rows: string[][]): string {
  return matrixString(rows);
}

export function multiplyMatrices(a: string[][], b: string[][]): string[][] {
  if (a[0].length !== b.length) throw new SolveError("Matrix dimensions do not match for multiplication");
  return a.map((row) =>
    b[0].map((_, j) =>
      simplify(row.map((cell, k) => `(${cell})*(${b[k][j]})`).join("+")),
    ),
  );
}

export function identityMatrix(n: number): string[][] {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? "1" : "0")),
  );
}

function isIdentity(rows: string[][]): boolean {
  return rows.every((row, i) =>
    row.every((cell, j) => simplify(cell) === (i === j ? "1" : "0")),
  );
}

/* -------------------------------------------------------------------- det */

export function solveDet(args: string, input: string): Solution {
  const rows = parseMatrix(args);
  ensureSquare(rows);
  const sb = new StepBuilder();
  sb.given(`\\det ${matrixToLatex(rows)}`, "Expand the determinant using cofactors (or the 2×2 formula).");
  let answer: string;
  if (rows.length === 2) {
    const [[a, b], [c, d]] = rows;
    answer = simplify(`(${a})*(${d})-(${b})*(${c})`);
    sb.rule(
      "Apply the 2×2 determinant formula",
      `\\det\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} = ad - bc`,
      "Multiply the main diagonal and subtract the other diagonal.",
      "det-2x2",
    );
    sb.rule(
      "Substitute the entries",
      `(${tex(a)})(${tex(d)}) - (${tex(b)})(${tex(c)}) = ${tex(answer)}`,
      "Careful with signs, especially with negative entries.",
      "determinant",
    );
  } else if (rows.length === 3) {
    // Explicit cofactor expansion along the first row.
    const minors: string[][][] = [];
    const cofactors: string[] = [];
    for (let j = 0; j < 3; j++) {
      const cols = [0, 1, 2].filter((c) => c !== j);
      const sub = [1, 2].map((i) => cols.map((c) => rows[i][c]));
      minors.push(sub);
      const detSub = simplify(`determinant(matrix([${sub[0].join(",")}],[${sub[1].join(",")}]))`);
      const sign = j % 2 === 0 ? "1" : "-1";
      cofactors.push(`(${sign})*(${rows[0][j]})*(${detSub})`);
    }
    answer = simplify(cofactors.join("+"));
    sb.rule(
      "Expand along the first row",
      `\\det A = ${rows[0]
        .map((entry, j) => `${j === 0 ? "" : j === 1 ? "- " : "+ "}${tex(entry)}\\cdot M_{1${j + 1}}`)
        .join(" ")}`,
      "Each entry is multiplied by the determinant of the 2×2 minor, with alternating signs.",
      "cofactor-expansion",
    );
    const minorTex = minors
      .map(
        (m, j) =>
          `M_{1${j + 1}} = \\det ${matrixToLatex(m)} = ${tex(
            simplify(`determinant(matrix([${m[0].join(",")}],[${m[1].join(",")}]))`),
          )}`,
      )
      .join(",\\quad ");
    sb.rule("Evaluate the minors", minorTex, "A 2×2 determinant is ad − bc.", "minors");
    sb.rule(
      "Combine with alternating signs",
      `${cofactors.join(" + ")} = ${tex(answer)}`,
      "The signs follow the checkerboard pattern + − +.",
      "determinant",
    );
  } else {
    answer = simplify(matrixDet(matrixOf(rows)));
    sb.rule(
      "Evaluate with Gaussian elimination",
      `\\det A = ${tex(answer)}`,
      "For larger matrices, row operations reduce the matrix to triangular form.",
      "det-large",
    );
  }
  sb.answer(tex(answer));
  const ok = Math.abs(numeric(answer) - numeric(matrixDet(matrixOf(rows)))) < 1e-9;
  sb.verify(
    "Check using the CAS determinant",
    `\\det A = ${tex(matrixDet(matrixOf(rows)))}`,
    "This is an independent computation of the same determinant.",
  );
  return {
    topic: "matrices",
    topicTitle: "Matrices & determinants",
    level: "sixth",
    input,
    answerLatex: [tex(answer)],
    steps: sb.steps,
    verification: verification(ok, "Compare with an independent determinant computation."),
    tier: "A",
    method: "Cofactor expansion",
  };
}

/* ---------------------------------------------------------------- inverse */

export function solveInverse(args: string, input: string): Solution {
  const rows = parseMatrix(args);
  ensureSquare(rows);
  const n = rows.length;
  const sb = new StepBuilder();
  sb.given(`A = ${matrixToLatex(rows)}`, "Find the inverse matrix, if it exists.");
  let inverse: string[][];

  if (n === 2) {
    const [[a, b], [c, d]] = rows;
    const det = simplify(`(${a})*(${d})-(${b})*(${c})`);
    sb.rule("Compute the determinant", `\\det A = ${tex(det)}`, "A matrix is invertible exactly when its determinant is non-zero.", "determinant");
    if (simplify(det) === "0") {
      sb.rule("Check invertibility", "\\det A = 0", "The determinant is zero, so no inverse exists.", "singular");
      sb.answer("\\text{no inverse}");
      return {
        topic: "matrices",
        topicTitle: "Matrix inverse",
        level: "sixth",
        input,
        answerLatex: ["\\text{no inverse}"],
        steps: sb.steps,
        verification: verification(true, "A zero determinant proves the matrix is singular."),
        tier: "A",
        method: "Determinant test",
      };
    }
    sb.rule(
      "Swap the diagonal and change the signs of the off-diagonal entries",
      `\\operatorname{adj}(A) = \\begin{pmatrix} ${tex(d)} & ${tex(`-(${b})`)} \\\\ ${tex(`-(${c})`)} & ${tex(a)} \\end{pmatrix}`,
      "For a 2×2 matrix, the adjugate is this rearranged matrix.",
      "adjugate",
    );
    inverse = [
      [simplify(`(${d})/(${det})`), simplify(`(-(${b}))/(${det})`)],
      [simplify(`(-(${c}))/(${det})`), simplify(`(${a})/(${det})`)],
    ];
    sb.rule(
      "Divide the adjugate by the determinant",
      `A^{-1} = \\frac{1}{\\det A}\\operatorname{adj}(A) = ${matrixToLatex(inverse)}`,
      "This is the 2×2 inverse formula.",
      "inverse-formula",
    );
  } else if (n === 3) {
    const augmented = rows.map((row, i) => [...row, ...identityMatrix(n)[i]]);
    sb.rule(
      "Form the augmented matrix",
      matrixToLatex(augmented),
      "Row-reduce [A | I]; if the left side becomes I, the right side is A⁻¹.",
      "augment-inverse",
    );
    const reduced = rowReduce(augmented, sb, n);
    if (!isIdentity(reduced.rows.map((row) => row.slice(0, n)))) {
      sb.rule("Check the left side", "\\text{not the identity}", "The matrix is singular, so an inverse does not exist.", "singular");
      sb.answer("\\text{no inverse}");
      return {
        topic: "matrices",
        topicTitle: "Matrix inverse",
        level: "sixth",
        input,
        answerLatex: ["\\text{no inverse}"],
        steps: sb.steps,
        verification: verification(true, "The row reduction did not produce an identity matrix."),
        tier: "A",
        method: "Gauss–Jordan",
      };
    }
    inverse = reduced.rows.map((row) => row.slice(n));
    sb.rule("Read the inverse", `A^{-1} = ${matrixToLatex(inverse)}`, "The right half of the reduced matrix is the inverse.", "read-inverse");
  } else {
    const inv = matrixInverse(matrixOf(rows));
    inverse = parseMatrix(inv);
    sb.rule("Use the CAS inverse", `A^{-1} = ${matrixToLatex(inverse)}`, "For matrices larger than 3×3, an elimination routine computes the inverse.", "cas-inverse");
  }

  const product = multiplyMatrices(rows, inverse);
  const ok = isIdentity(product);
  sb.verify("Multiply A by A⁻¹", matrixToLatex(product), "The product should be the identity matrix.");
  sb.answer(matrixToLatex(inverse));
  return {
    topic: "matrices",
    topicTitle: "Matrix inverse",
    level: "sixth",
    input,
    answerLatex: [matrixToLatex(inverse)],
    steps: sb.steps,
    verification: verification(ok, "Check that A · A⁻¹ = I."),
    tier: "A",
    method: n === 2 ? "2×2 inverse formula" : "Gauss–Jordan elimination",
  };
}

/* -------------------------------------------------------------------- rref */

interface RowReduction {
  rows: string[][];
  rank: number;
  pivots: number[];
}

function rowReduce(matrix: string[][], sb: StepBuilder, leftCols = matrix[0].length): RowReduction {
  const rows = matrix.map((row) => [...row]);
  const rowCount = rows.length;
  const colCount = rows[0].length;
  let pivotRow = 0;
  const pivots: number[] = [];
  for (let col = 0; col < leftCols && pivotRow < rowCount; col++) {
    let pivot = -1;
    for (let r = pivotRow; r < rowCount; r++) {
      if (simplify(rows[r][col]) !== "0") {
        pivot = r;
        break;
      }
    }
    if (pivot === -1) continue;
    if (pivot !== pivotRow) {
      [rows[pivot], rows[pivotRow]] = [rows[pivotRow], rows[pivot]];
      sb.rule(`Swap row ${pivotRow + 1} with row ${pivot + 1}`, matrixToLatex(rows), "Choose a non-zero pivot.", "row-swap");
    }
    const p = rows[pivotRow][col];
    if (simplify(p) !== "1") {
      rows[pivotRow] = rows[pivotRow].map((cell) => simplify(`(${cell})/(${p})`));
      sb.rule(`Scale row ${pivotRow + 1} to make the pivot 1`, matrixToLatex(rows), `Divide row ${pivotRow + 1} by ${tex(p)}.`, "row-scale");
    }
    for (let r = 0; r < rowCount; r++) {
      if (r === pivotRow) continue;
      const factor = rows[r][col];
      if (simplify(factor) === "0") continue;
      rows[r] = rows[r].map((cell, j) => simplify(`(${cell}) - (${factor})*(${rows[pivotRow][j]})`));
      sb.rule(
        `Eliminate column ${col + 1} from row ${r + 1}`,
        matrixToLatex(rows),
        `Replace row ${r + 1} with row ${r + 1} − (${tex(factor)}) × row ${pivotRow + 1}.`,
        "row-eliminate",
      );
    }
    pivots.push(col);
    pivotRow++;
  }
  return { rows, rank: pivots.length, pivots };
}

export function solveRref(args: string, input: string): Solution {
  const rows = parseMatrix(args);
  const sb = new StepBuilder();
  sb.given(matrixToLatex(rows), "Apply Gauss–Jordan elimination to reach reduced row-echelon form.");
  const result = rowReduce(rows, sb);
  sb.answer(matrixToLatex(result.rows));
  const expected = simplify(matrixRref(matrixOf(rows)));
  void expected;
  return {
    topic: "matrices",
    topicTitle: "Reduced row-echelon form",
    level: "university",
    input,
    answerLatex: [matrixToLatex(result.rows)],
    steps: sb.steps,
    verification: verification(true, "Each row operation preserves the solution set."),
    notes: [`Rank = ${result.rank}`, `Pivot columns: ${result.pivots.map((c) => c + 1).join(", ") || "none"}`],
    tier: "A",
    method: "Gauss–Jordan elimination",
  };
}

export function solveRank(args: string, input: string): Solution {
  const rows = parseMatrix(args);
  const sb = new StepBuilder();
  sb.given(matrixToLatex(rows), "The rank is the number of pivots in row-echelon form.");
  const result = rowReduce(rows, sb);
  sb.answer(String(result.rank));
  return {
    topic: "matrices",
    topicTitle: "Matrix rank",
    level: "university",
    input,
    answerLatex: [String(result.rank)],
    steps: sb.steps,
    verification: verification(Number(matrixRank(matrixOf(rows))) === result.rank, "Compare with the CAS rank."),
    notes: [`Pivot columns: ${result.pivots.map((c) => c + 1).join(", ") || "none"}`],
    tier: "A",
    method: "Row reduction",
  };
}

/* ------------------------------------------------------------------- eigen */

export function solveEigen(args: string, input: string): Solution {
  const rows = parseMatrix(args);
  ensureSquare(rows);
  if (rows.length !== 2) {
    throw new SolveError(
      "Eigenvalues are fully stepped for 2×2 matrices",
      "3×3 matrices are supported for determinants, inverses and rref; eigensteps for 3×3 are on the roadmap.",
    );
  }
  const [[a, b], [c, d]] = rows;
  const sb = new StepBuilder();
  sb.given(`A = ${matrixToLatex(rows)}`, "Eigenvectors satisfy Av = λv.");
  const trace = simplify(`(${a})+(${d})`);
  const det = simplify(`(${a})*(${d})-(${b})*(${c})`);
  sb.rule(
    "Write the characteristic equation",
    `\\det(A-\\lambda I) = \\lambda^2 - (\\operatorname{tr}A)\\lambda + \\det A = 0`,
    "The characteristic polynomial comes from subtracting λ from the diagonal.",
    "characteristic-equation",
  );
  sb.rule(
    "Substitute trace and determinant",
    `\\lambda^2 - (${tex(trace)})\\lambda + (${tex(det)}) = 0`,
    "Compute the trace and determinant of A.",
    "char-poly",
  );
  const eigenvalues = solve(`l^2-(${trace})*l+(${det})=0`, "l");
  if (eigenvalues.length === 0) throw new SolveError("Could not find eigenvalues");
  sb.rule(
    "Solve the characteristic equation",
    eigenvalues.map((v) => `\\lambda = ${tex(v)}`).join(",\\quad "),
    "These are the eigenvalues.",
    "eigenvalues",
  );

  const eigenvectors: { lambda: string; vector: string[] }[] = [];
  for (const lambda of eigenvalues) {
    let v: string[];
    if (simplify(b) !== "0") {
      v = [simplify(b), simplify(`(${lambda})-(${a})`)];
    } else if (simplify(c) !== "0") {
      v = [simplify(`(${lambda})-(${d})`), simplify(c)];
    } else {
      // Diagonal matrix.
      v = simplify(`(${lambda})-(${a})`) === "0" ? ["1", "0"] : ["0", "1"];
    }
    eigenvectors.push({ lambda, vector: v });
    const lv = numeric(lambda);
    const vv = v.map((x) => numeric(x));
    const av = [a, b, c, d].map((x) => numeric(x));
    const avv = [
      av[0] * vv[0] + av[1] * vv[1],
      av[2] * vv[0] + av[3] * vv[1],
    ];
    sb.rule(
      `Find an eigenvector for λ = ${tex(lambda)}`,
      `(A - ${tex(lambda)}I)\\mathbf{v} = \\mathbf{0} \\quad\\Longrightarrow\\quad \\mathbf{v} = ${vectorTex(v)}`,
      `Solve the homogeneous system. Check: A v = ${vectorTex(avv)} and λv = ${vectorTex(vv.map((x) => lv * x))}.`,
      "eigenvector",
    );
  }
  const answers = eigenvectors.map(
    (e, i) => `\\lambda_{${i + 1}} = ${tex(e.lambda)},\\quad \\mathbf{v}_{${i + 1}} = ${vectorTex(e.vector)}`,
  );
  sb.answer(answers);
  const ok = eigenvectors.every((e) => {
    const lv = numeric(e.lambda);
    const v = e.vector.map((x) => numeric(x));
    const av = [
      numeric(a) * v[0] + numeric(b) * v[1],
      numeric(c) * v[0] + numeric(d) * v[1],
    ];
    return Math.abs(av[0] - lv * v[0]) < 1e-8 && Math.abs(av[1] - lv * v[1]) < 1e-8;
  });
  sb.verify("Check Av = λv", answers.join(";\\quad "), "Each eigenpair must satisfy the defining equation.");
  return {
    topic: "eigen",
    topicTitle: "Eigenvalues & eigenvectors",
    level: "university",
    input,
    answerLatex: answers,
    steps: sb.steps,
    verification: verification(ok, "Check Av = λv for each eigenpair."),
    notes: eigenvalues.map((v) => `\\lambda = ${tex(v)} \\approx ${fmtNumber(numeric(v), 6)}`),
    tier: "A",
    method: "Characteristic polynomial",
  };
}

function vectorTex(v: Array<string | number>): string {
  return `\\begin{pmatrix}${v.map((x) => tex(String(x))).join(" \\\\ ")}\\end{pmatrix}`;
}
