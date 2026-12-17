import { rationalize, simplify, parse as mathParse } from 'mathjs';
import {
  CalcDecimal,
  compileRealFunction,
  evaluateExpression,
  formatDecimal,
  formatNum,
  MathEngineError,
  normalizeExpression,
  toExactForm,
} from './decimalEngine.ts';
import type { AngleMode } from '../types.ts';

export interface AlgebraResult {
  operation: string;
  input: string;
  output: string;
  latex?: string;
  isSymbolic: boolean;
  classification?: string;
  roots?: Array<{ label: string; value: string; exact?: string; isComplex: boolean; realValue?: number }>;
  metadata?: Array<{ label: string; value: string }>;
  steps: string[];
  plotExpression?: string;
}

function prepMathJs(expr: string): string {
  return normalizeExpression(expr)
    .replace(/\bln\(/g, 'log(')
    .replace(/\blog10\(/g, 'log10(');
}

function safeMathLatex(expr: string): string | undefined {
  try {
    return mathParse(expr).toTex({ parenthesis: 'auto' });
  } catch {
    return undefined;
  }
}

function gcdNum(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function formatPolyTerm(coeff: number, power: number, isFirst: boolean): string {
  if (Math.abs(coeff) < 1e-10) return '';
  const sign = coeff < 0 ? (isFirst ? '-' : ' - ') : isFirst ? '' : ' + ';
  const abs = Math.abs(coeff);
  const absStr = Math.abs(abs - Math.round(abs)) < 1e-9 ? String(Math.round(abs)) : formatNum(abs, 6);
  if (power === 0) return `${sign}${absStr}`;
  const coeffPart = Math.abs(abs - 1) < 1e-9 ? '' : absStr;
  if (power === 1) return `${sign}${coeffPart}x`;
  return `${sign}${coeffPart}x^${power}`;
}

export function formatPolynomial(coeffsDesc: number[]): string {
  const deg = coeffsDesc.length - 1;
  let out = '';
  for (let i = 0; i <= deg; i++) {
    out += formatPolyTerm(coeffsDesc[i], deg - i, out === '');
  }
  return out || '0';
}

function formatLinearFactor(a: number, b: number): string {
  // represents (a*x + b) with integer a > 0
  const ax = a === 1 ? 'x' : `${a}x`;
  if (b === 0) return ax;
  return b > 0 ? `(${ax} + ${b})` : `(${ax} - ${Math.abs(b)})`;
}

function getDivisors(n: number): number[] {
  const abs = Math.abs(Math.round(n));
  if (abs === 0 || abs > 100000) return [];
  const divs: number[] = [];
  for (let i = 1; i * i <= abs; i++) {
    if (abs % i === 0) {
      divs.push(i);
      if (i * i !== abs) divs.push(abs / i);
    }
  }
  return divs.sort((a, b) => a - b);
}

export function factorUnivariatePolynomial(coeffsDesc: number[]): { factored: string; steps: string[] } | null {
  if (coeffsDesc.some((c) => !Number.isFinite(c) || Math.abs(c - Math.round(c)) > 1e-9)) {
    return null;
  }
  let coeffs = coeffsDesc.map((c) => Math.round(c));
  while (coeffs.length > 1 && coeffs[0] === 0) coeffs.shift();
  if (coeffs.length <= 1) return { factored: String(coeffs[0] ?? 0), steps: ['Constant polynomial.'] };

  const steps: string[] = [];
  let leadSign = 1;
  if (coeffs[0] < 0) {
    leadSign = -1;
    coeffs = coeffs.map((c) => -c);
  }
  const common = coeffs.reduce((g, c) => (c === 0 ? g : g === 0 ? Math.abs(c) : gcdNum(g, c)), 0) || 1;
  if (common > 1 || leadSign === -1) {
    coeffs = coeffs.map((c) => c / common);
    steps.push(`Factor out common factor ${leadSign * common}: ${leadSign * common === -1 ? '-' : leadSign * common}(${formatPolynomial(coeffs)})`);
  }

  let xPower = 0;
  while (coeffs.length > 1 && coeffs[coeffs.length - 1] === 0) {
    coeffs.pop();
    xPower++;
  }
  if (xPower > 0) {
    steps.push(`Factor out x${xPower > 1 ? `^${xPower}` : ''}.`);
  }

  const linearFactors: string[] = [];
  let found = true;
  while (found && coeffs.length > 2) {
    found = false;
    const pDivs = getDivisors(coeffs[coeffs.length - 1]);
    const qDivs = getDivisors(coeffs[0]);
    for (const q of qDivs) {
      for (const pAbs of pDivs) {
        if (gcdNum(pAbs, q) !== 1) continue;
        for (const p of [pAbs, -pAbs]) {
          // Synthetic division for root p/q -> factor (q*x - p)
          let rem = 0;
          const quot: number[] = [];
          let exactDiv = true;
          for (let i = 0; i < coeffs.length; i++) {
            const val = coeffs[i] + rem;
            if (i < coeffs.length - 1) {
              if (val % q !== 0) {
                exactDiv = false;
                break;
              }
              const qVal = val / q;
              quot.push(qVal);
              rem = qVal * p;
            } else {
              rem = val;
            }
          }
          if (exactDiv && rem === 0) {
            const fac = formatLinearFactor(q, -p);
            linearFactors.push(fac);
            steps.push(`Found rational root x = ${q === 1 ? p : `${p}/${q}`}, dividing out ${fac}.`);
            coeffs = quot;
            found = true;
            break;
          }
        }
        if (found) break;
      }
      if (found) break;
    }
  }

  if (coeffs.length === 2) {
    linearFactors.push(formatLinearFactor(coeffs[0], coeffs[1]));
    coeffs = [1];
  }

  // Group repeated linear factors
  const counts = new Map<string, number>();
  for (const f of linearFactors) {
    counts.set(f, (counts.get(f) ?? 0) + 1);
  }
  const parts: string[] = [];
  if (leadSign * common === -1) parts.push('-');
  else if (leadSign * common !== 1) parts.push(String(leadSign * common));
  if (xPower === 1) parts.push('x');
  else if (xPower > 1) parts.push(`x^${xPower}`);
  for (const [fac, cnt] of counts.entries()) {
    parts.push(cnt > 1 ? `${fac}^${cnt}` : fac);
  }
  if (coeffs.length > 1) {
    parts.push(`(${formatPolynomial(coeffs)})`);
  }

  return { factored: parts.join('') || '0', steps };
}

function extractPolyCoeffsDesc(expr: string): number[] | null {
  try {
    const rat = rationalize(prepMathJs(expr), {}, true) as { coefficients?: number[] };
    if (!rat || !Array.isArray(rat.coefficients)) return null;
    if (rat.coefficients.length === 0) return [0];
    if (rat.coefficients.length > 9) return null;
    // mathjs returns ascending powers [c0, c1, c2, ...]
    return [...rat.coefficients].reverse();
  } catch {
    return null;
  }
}

export function solveQuadratic(a: number, b: number, c: number, precision = 8): AlgebraResult {
  const input = `${formatPolynomial([a, b, c])} = 0`;
  const plotExpression = formatPolynomial([a, b, c]);
  if (Math.abs(a) < 1e-14) {
    if (Math.abs(b) < 1e-14) {
      return {
        operation: 'solve',
        input,
        output: Math.abs(c) < 1e-14 ? 'All real numbers (identity)' : 'No solution',
        isSymbolic: true,
        classification: Math.abs(c) < 1e-14 ? 'Identity' : 'Inconsistent',
        steps: ['Both quadratic and linear coefficients are zero.'],
      };
    }
    const rootDec = new CalcDecimal(-c).div(b);
    const exact = toExactForm(rootDec);
    const fmt = formatDecimal(rootDec, { precision }).text;
    return {
      operation: 'solve',
      input,
      output: `x = ${exact ? `${exact.text} (${fmt})` : fmt}`,
      isSymbolic: true,
      classification: 'Linear equation (a = 0)',
      roots: [{ label: 'x', value: fmt, exact: exact?.text, isComplex: false, realValue: rootDec.toNumber() }],
      steps: [
        'Since a = 0, the equation reduces to bx + c = 0.',
        `Subtract c and divide by b: x = -(${c}) / (${b}) = ${exact?.text ?? fmt}.`,
      ],
      plotExpression,
    };
  }

  const da = new CalcDecimal(a);
  const db = new CalcDecimal(b);
  const dc = new CalcDecimal(c);
  const disc = db.mul(db).minus(da.mul(dc).mul(4));
  const twoA = da.mul(2);
  const vx = db.neg().div(twoA);
  const vy = da.mul(vx).mul(vx).plus(db.mul(vx)).plus(dc);

  const steps = [
    `Identify coefficients: a = ${a}, b = ${b}, c = ${c}.`,
    `Compute discriminant: Δ = b² − 4ac = (${b})² − 4(${a})(${c}) = ${formatDecimal(disc, { precision }).text}.`,
  ];

  const metadata = [
    { label: 'Discriminant (Δ)', value: formatDecimal(disc, { precision }).text },
    {
      label: 'Vertex',
      value: `(${formatDecimal(vx, { precision }).text}, ${formatDecimal(vy, { precision }).text})`,
    },
    { label: 'Axis of symmetry', value: `x = ${formatDecimal(vx, { precision }).text}` },
    { label: 'y-intercept', value: `(0, ${formatDecimal(dc, { precision }).text})` },
    { label: 'Concavity', value: a > 0 ? 'Opens upward' : 'Opens downward' },
  ];

  if (disc.gt('1e-24')) {
    const sqrtD = disc.sqrt();
    const r1 = db.neg().plus(sqrtD).div(twoA);
    const r2 = db.neg().minus(sqrtD).div(twoA);
    const [lo, hi] = r1.lte(r2) ? [r1, r2] : [r2, r1];
    const loFmt = formatDecimal(lo, { precision }).text;
    const hiFmt = formatDecimal(hi, { precision }).text;
    const loExact = toExactForm(lo);
    const hiExact = toExactForm(hi);
    steps.push('Since Δ > 0, apply the quadratic formula x = (−b ± √Δ) / (2a).');
    steps.push(`Root 1: x₁ = ${loExact ? `${loExact.text} ≈ ${loFmt}` : loFmt}`);
    steps.push(`Root 2: x₂ = ${hiExact ? `${hiExact.text} ≈ ${hiFmt}` : hiFmt}`);
    return {
      operation: 'solve',
      input,
      output: `x₁ = ${loExact?.text ?? loFmt}, x₂ = ${hiExact?.text ?? hiFmt}`,
      latex: `x_1 = ${loExact?.latex ?? loFmt}, \\quad x_2 = ${hiExact?.latex ?? hiFmt}`,
      isSymbolic: Boolean(loExact || lo.isInteger()) && Boolean(hiExact || hi.isInteger()),
      classification: 'Two distinct real roots',
      roots: [
        { label: 'x₁', value: loFmt, exact: loExact?.text, isComplex: false, realValue: lo.toNumber() },
        { label: 'x₂', value: hiFmt, exact: hiExact?.text, isComplex: false, realValue: hi.toNumber() },
      ],
      metadata,
      steps,
      plotExpression,
    };
  }

  if (disc.abs().lte('1e-24')) {
    const r = db.neg().div(twoA);
    const fmt = formatDecimal(r, { precision }).text;
    const exact = toExactForm(r);
    steps.push('Since Δ = 0, there is one repeated real root x = −b / (2a).');
    steps.push(`x = ${exact?.text ?? fmt}`);
    return {
      operation: 'solve',
      input,
      output: `x = ${exact?.text ?? fmt} (double root)`,
      latex: `x = ${exact?.latex ?? fmt}`,
      isSymbolic: true,
      classification: 'One repeated real root',
      roots: [{ label: 'x₁,₂', value: fmt, exact: exact?.text, isComplex: false, realValue: r.toNumber() }],
      metadata,
      steps,
      plotExpression,
    };
  }

  const imag = disc.abs().sqrt().div(twoA.abs());
  const reFmt = formatDecimal(vx, { precision }).text;
  const imFmt = formatDecimal(imag, { precision }).text;
  steps.push('Since Δ < 0, roots are complex conjugates: x = (−b ± i√|Δ|) / (2a).');
  steps.push(`x₁ = ${reFmt} + ${imFmt}i, x₂ = ${reFmt} − ${imFmt}i`);
  return {
    operation: 'solve',
    input,
    output: `x₁ = ${reFmt} + ${imFmt}i, x₂ = ${reFmt} − ${imFmt}i`,
    latex: `x_{1,2} = ${reFmt} \\pm ${imFmt}i`,
    isSymbolic: false,
    classification: 'Two complex conjugate roots',
    roots: [
      { label: 'x₁', value: `${reFmt} + ${imFmt}i`, isComplex: true },
      { label: 'x₂', value: `${reFmt} − ${imFmt}i`, isComplex: true },
    ],
    metadata,
    steps,
    plotExpression,
  };
}

export function solvePolynomialNumeric(coeffsDesc: number[], precision = 8): AlgebraResult {
  const c = [...coeffsDesc];
  while (c.length > 1 && Math.abs(c[0]) < 1e-14) c.shift();
  const deg = c.length - 1;
  if (deg <= 2) {
    return solveQuadratic(c[deg - 2] ?? 0, c[deg - 1] ?? 0, c[deg] ?? 0, precision);
  }
  const input = `${formatPolynomial(c)} = 0`;
  const lead = c[0];
  const monic = c.map((v) => v / lead);

  // Aberth-Ehrlich / Durand-Kerner method for all complex & real roots
  const radius = 1 + Math.max(...monic.slice(1).map((v) => Math.abs(v)));
  const rInit = Math.max(0.4, Math.min(radius, 10));
  const roots: Array<{ re: number; im: number }> = [];
  for (let k = 0; k < deg; k++) {
    const angle = (2 * Math.PI * k) / deg + 0.37;
    roots.push({ re: rInit * Math.cos(angle), im: rInit * Math.sin(angle) });
  }

  const evalPoly = (z: { re: number; im: number }) => {
    let re = monic[0];
    let im = 0;
    for (let i = 1; i <= deg; i++) {
      const nre = re * z.re - im * z.im + monic[i];
      const nim = re * z.im + im * z.re;
      re = nre;
      im = nim;
    }
    return { re, im };
  };

  for (let iter = 0; iter < 400; iter++) {
    let maxStep = 0;
    for (let i = 0; i < deg; i++) {
      const p = evalPoly(roots[i]);
      let dRe = 1;
      let dIm = 0;
      for (let j = 0; j < deg; j++) {
        if (i === j) continue;
        const diffRe = roots[i].re - roots[j].re;
        const diffIm = roots[i].im - roots[j].im;
        const nre = dRe * diffRe - dIm * diffIm;
        const nim = dRe * diffIm + dIm * diffRe;
        dRe = nre;
        dIm = nim;
      }
      const denom = dRe * dRe + dIm * dIm;
      if (denom < 1e-30) continue;
      const sRe = (p.re * dRe + p.im * dIm) / denom;
      const sIm = (p.im * dRe - p.re * dIm) / denom;
      roots[i].re -= sRe;
      roots[i].im -= sIm;
      maxStep = Math.max(maxStep, Math.hypot(sRe, sIm));
    }
    if (maxStep < 1e-13) break;
  }

  const formattedRoots = roots
    .sort((a, b) => {
      const aReal = Math.abs(a.im) < 1e-7;
      const bReal = Math.abs(b.im) < 1e-7;
      if (aReal !== bReal) return aReal ? -1 : 1;
      if (Math.abs(a.re - b.re) > 1e-7) return a.re - b.re;
      return b.im - a.im;
    })
    .map((r, idx) => {
      if (Math.abs(r.im) < 1e-7) {
        const clean = Math.abs(r.re - Math.round(r.re)) < 1e-9 ? Math.round(r.re) : r.re;
        const exact = toExactForm(new CalcDecimal(clean));
        return {
          label: `x${idx + 1}`,
          value: formatNum(clean, precision),
          exact: exact?.text,
          isComplex: false,
          realValue: clean,
        };
      }
      const reStr = formatNum(r.re, precision);
      const imStr = formatNum(Math.abs(r.im), precision);
      return {
        label: `x${idx + 1}`,
        value: `${reStr} ${r.im < 0 ? '−' : '+'} ${imStr}i`,
        isComplex: true,
      };
    });

  const realCount = formattedRoots.filter((r) => !r.isComplex).length;
  const complexCount = formattedRoots.length - realCount;

  const factored = factorUnivariatePolynomial(c);
  const steps: string[] = [
    `Normalized polynomial of degree ${deg}.`,
    ...(factored ? [`Factored form: ${factored.factored} = 0.`] : []),
    `Solved all ${deg} roots via Durand–Kerner numerical iteration (${realCount} real, ${complexCount} complex).`,
  ];

  return {
    operation: 'solve',
    input,
    output: formattedRoots.map((r) => `${r.label} = ${r.exact ?? r.value}`).join(', '),
    isSymbolic: Boolean(factored && formattedRoots.every((r) => !r.isComplex && (r.exact || Number.isInteger(r.realValue)))),
    classification: `Degree-${deg} polynomial (${realCount} real, ${complexCount} complex)`,
    roots: formattedRoots,
    steps,
    plotExpression: formatPolynomial(c),
  };
}

export function solveLinearSystem(
  matrix: number[][],
  rhs: number[],
  precision = 8,
): {
  status: 'unique' | 'inconsistent' | 'dependent';
  determinant: string;
  solution?: Array<{ variable: string; value: string; exact?: string; numeric: number }>;
  steps: string[];
} {
  const n = matrix.length;
  if (n === 0 || n > 6 || rhs.length !== n) {
    throw new MathEngineError('Linear system must be between 1×1 and 6×6.');
  }
  const names = ['x', 'y', 'z', 'w', 'u', 'v'].slice(0, n);
  const aug = matrix.map((row, i) => [...row.map((v) => new CalcDecimal(v)), new CalcDecimal(rhs[i])]);
  const tol = new CalcDecimal('1e-24');
  let det = new CalcDecimal(1);
  let swapSign = 1;
  const steps: string[] = [];

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = aug[col][col].abs();
    for (let r = col + 1; r < n; r++) {
      if (aug[r][col].abs().gt(maxVal)) {
        maxVal = aug[r][col].abs();
        pivotRow = r;
      }
    }
    if (maxVal.lte(tol)) {
      det = new CalcDecimal(0);
      continue;
    }
    if (pivotRow !== col) {
      [aug[col], aug[pivotRow]] = [aug[pivotRow], aug[col]];
      swapSign = -swapSign;
      steps.push(`Swap row ${col + 1} with row ${pivotRow + 1} for numerical stability.`);
    }
    const pivot = aug[col][col];
    det = det.mul(pivot);

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = aug[r][col].div(pivot);
      if (factor.abs().lte(tol)) continue;
      for (let c = col; c <= n; c++) {
        aug[r][c] = aug[r][c].minus(factor.mul(aug[col][c]));
      }
      steps.push(
        `Eliminate ${names[col]} from row ${r + 1}: R${r + 1} ← R${r + 1} − (${formatDecimal(factor, { precision: 4 }).text})·R${col + 1}.`,
      );
    }
  }

  det = det.mul(swapSign);
  const detStr = formatDecimal(det, { precision }).text;

  for (let r = 0; r < n; r++) {
    const allZero = aug[r].slice(0, n).every((v) => v.abs().lte(tol));
    if (allZero && aug[r][n].abs().gt(tol)) {
      return {
        status: 'inconsistent',
        determinant: detStr,
        steps: [...steps, 'A zero row equals a non-zero constant: the system has no solution.'],
      };
    }
  }

  if (det.abs().lte(tol)) {
    return {
      status: 'dependent',
      determinant: detStr,
      steps: [...steps, 'det(A) = 0 with consistent equations: infinitely many solutions exist.'],
    };
  }

  const solution = names.map((variable, i) => {
    const val = aug[i][n].div(aug[i][i]);
    const exact = toExactForm(val);
    return {
      variable,
      value: formatDecimal(val, { precision }).text,
      exact: exact?.text,
      numeric: val.toNumber(),
    };
  });

  steps.push(`Normalize pivots to obtain unique solution: ${solution.map((s) => `${s.variable} = ${s.exact ?? s.value}`).join(', ')}.`);
  return { status: 'unique', determinant: detStr, solution, steps };
}

export function runAlgebraOperation(params: {
  operation: 'solve' | 'simplify' | 'expand' | 'factor' | 'substitute';
  expression: string;
  variable?: string;
  substituteValue?: string;
  angleMode?: AngleMode;
  precision?: number;
  rangeMin?: number;
  rangeMax?: number;
}): AlgebraResult {
  const { operation, expression, angleMode = 'RAD', precision = 8 } = params;
  const trimmed = expression.trim();
  if (!trimmed) throw new MathEngineError('Enter an expression or equation.');
  if (trimmed.length > 400) throw new MathEngineError('Expression exceeds maximum length.');

  if (operation === 'simplify') {
    const prepped = prepMathJs(trimmed);
    const out = simplify(prepped).toString().replace(/\s*\*\s*/g, ' * ');
    return {
      operation,
      input: trimmed,
      output: out,
      latex: safeMathLatex(out),
      isSymbolic: true,
      steps: [`Parsed expression: ${trimmed}`, `Combined like terms and applied algebraic identities: ${out}`],
    };
  }

  if (operation === 'expand') {
    const prepped = prepMathJs(trimmed);
    const out = rationalize(prepped).toString();
    return {
      operation,
      input: trimmed,
      output: out,
      latex: safeMathLatex(out),
      isSymbolic: true,
      steps: [`Parsed expression: ${trimmed}`, `Expanded products and collected powers: ${out}`],
    };
  }

  if (operation === 'factor') {
    const coeffs = extractPolyCoeffsDesc(trimmed);
    if (!coeffs) {
      throw new MathEngineError('Factorisation currently supports univariate polynomials in x with integer coefficients.');
    }
    const factored = factorUnivariatePolynomial(coeffs);
    if (!factored) {
      throw new MathEngineError('Factorisation requires integer polynomial coefficients.');
    }
    return {
      operation,
      input: trimmed,
      output: factored.factored,
      latex: safeMathLatex(factored.factored),
      isSymbolic: true,
      steps: factored.steps.length > 0 ? factored.steps : ['Polynomial is already irreducible over the integers.'],
      plotExpression: trimmed,
    };
  }

  if (operation === 'substitute') {
    const varName = (params.variable || 'x').trim();
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(varName)) {
      throw new MathEngineError('Invalid variable name.');
    }
    const subValStr = (params.substituteValue ?? '').trim();
    if (!subValStr) throw new MathEngineError(`Enter a value to substitute for ${varName}.`);
    const subEval = evaluateExpression(subValStr, { angleMode, precision });
    if (!subEval.decimal) throw new MathEngineError('Substitution value must be a real number.');
    const res = evaluateExpression(trimmed, {
      angleMode,
      precision,
      variables: { [varName]: subEval.decimal },
    });
    return {
      operation,
      input: `${trimmed}  at  ${varName} = ${subValStr}`,
      output: res.exactText ? `${res.exactText} (≈ ${res.formatted})` : res.formatted,
      latex: res.exactLatex ?? res.latex,
      isSymbolic: res.isExact,
      steps: [
        `Evaluate ${varName} = ${subValStr} → ${subEval.formatted}.`,
        `Substitute into ${trimmed} and compute at high precision.`,
        `Result: ${res.formatted}`,
      ],
    };
  }

  // Solve equation (defaults to = 0 if no '=' is present)
  const parts = trimmed.split('=');
  if (parts.length > 2) throw new MathEngineError('Equation may contain only one "=" sign.');
  const targetExpr = parts.length === 2 ? `(${parts[0]}) - (${parts[1]})` : trimmed;
  const polyCoeffs = extractPolyCoeffsDesc(targetExpr);
  if (polyCoeffs && polyCoeffs.length <= 7) {
    return solvePolynomialNumeric(polyCoeffs, precision);
  }

  // General numerical root finding via sign-change scanning + bisection on [rangeMin, rangeMax]
  const f = compileRealFunction(targetExpr, angleMode);
  const lo = params.rangeMin ?? -20;
  const hi = params.rangeMax ?? 20;
  const samples = 2000;
  const dx = (hi - lo) / samples;
  const found: number[] = [];

  let prevX = lo;
  let prevY = f(prevX);
  for (let i = 1; i <= samples; i++) {
    const x = lo + i * dx;
    const y = f(x);
    if (Number.isFinite(y) && Math.abs(y) < 1e-10) {
      if (!found.some((r) => Math.abs(r - x) < 1e-4)) found.push(x);
    } else if (Number.isFinite(prevY) && Number.isFinite(y) && prevY * y < 0) {
      let a = prevX;
      let b = x;
      let fa = prevY;
      for (let k = 0; k < 60; k++) {
        const mid = (a + b) / 2;
        const fm = f(mid);
        if (!Number.isFinite(fm)) break;
        if (Math.abs(fm) < 1e-12 || (b - a) < 1e-12) {
          a = b = mid;
          break;
        }
        if (fa * fm <= 0) {
          b = mid;
        } else {
          a = mid;
          fa = fm;
        }
      }
      const root = (a + b) / 2;
      if (Math.abs(f(root)) < 1e-5 && !found.some((r) => Math.abs(r - root) < 1e-4)) {
        found.push(root);
      }
    }
    prevX = x;
    prevY = y;
    if (found.length >= 12) break;
  }

  if (found.length === 0) {
    return {
      operation: 'solve',
      input: trimmed,
      output: `No real roots found in [${lo}, ${hi}]`,
      isSymbolic: false,
      classification: 'Numerical search',
      roots: [],
      steps: [
        `Rewrote equation as g(x) = ${targetExpr} = 0.`,
        `Scanned ${samples} points across [${lo}, ${hi}] with no sign changes detected.`,
      ],
      plotExpression: targetExpr,
    };
  }

  const roots = found.map((r, i) => ({
    label: `x${i + 1}`,
    value: formatNum(r, precision),
    isComplex: false,
    realValue: r,
  }));

  return {
    operation: 'solve',
    input: trimmed,
    output: roots.map((r) => `${r.label} ≈ ${r.value}`).join(', '),
    isSymbolic: false,
    classification: `Numerical roots on [${lo}, ${hi}]`,
    roots,
    steps: [
      `Rewrote equation as g(x) = ${targetExpr} = 0.`,
      `Detected ${roots.length} sign-change bracket${roots.length === 1 ? '' : 's'} on [${lo}, ${hi}] and refined each with 60-step bisection.`,
    ],
    plotExpression: targetExpr,
  };
}
