import { derivative, parse as mathParse, rationalize, simplify } from 'mathjs';
import {
  CalcDecimal,
  compileRealFunction,
  formatDecimal,
  formatNum,
  MathEngineError,
  normalizeExpression,
  toExactForm,
} from './decimalEngine.ts';
import type { AngleMode } from '../types.ts';

function prepMathJs(expr: string): string {
  return normalizeExpression(expr)
    .replace(/\bln\(/g, 'log(')
    .replace(/\blog10\(/g, 'log10(');
}

function cleanDisplayExpr(expr: string): string {
  return expr
    .replace(/\s*\*\s*(?=[a-zA-Z(])/g, '')
    .replace(/\s*\*\s*/g, '·')
    .replace(/\s*\^\s*/g, '^')
    .replace(/\blog\(/g, 'ln(');
}

function safeLatex(expr: string): string | undefined {
  try {
    return mathParse(expr).toTex({ parenthesis: 'auto' });
  } catch {
    return undefined;
  }
}

export interface DerivativeResult {
  expression: string;
  variable: string;
  order: number;
  symbolic: string;
  symbolicRaw: string;
  latex?: string;
  isSymbolic: boolean;
  evaluatedAt?: { x: number; value: string; exact?: string };
  allOrders: Array<{ order: number; expression: string; latex?: string }>;
  steps: string[];
}

export function computeDerivative(params: {
  expression: string;
  variable?: string;
  order?: number;
  evaluateAt?: number;
  angleMode?: AngleMode;
  precision?: number;
}): DerivativeResult {
  const { expression, variable = 'x', order = 1, evaluateAt, angleMode = 'RAD', precision = 8 } = params;
  const trimmed = expression.trim();
  if (!trimmed) throw new MathEngineError('Enter a function to differentiate.');
  if (!/^[a-zA-Z]$/.test(variable)) throw new MathEngineError('Differentiation variable must be a single letter.');
  const safeOrder = Math.max(1, Math.min(5, Math.round(order)));

  const prepped = prepMathJs(trimmed);
  let current = simplify(mathParse(prepped));
  const allOrders: Array<{ order: number; expression: string; latex?: string }> = [];
  const steps: string[] = [`Start with f(${variable}) = ${trimmed}.`];

  try {
    for (let k = 1; k <= safeOrder; k++) {
      current = simplify(derivative(current, variable));
      const rawStr = current.toString();
      const disp = cleanDisplayExpr(rawStr);
      allOrders.push({ order: k, expression: disp, latex: safeLatex(rawStr) });
      const prime = k === 1 ? "'" : k === 2 ? "''" : k === 3 ? "'''" : `^{(${k})}`;
      steps.push(`Order ${k}: f${prime}(${variable}) = ${disp}`);
    }
  } catch (err) {
    // Fallback to numerical differentiation if evaluateAt provided
    if (evaluateAt !== undefined && Number.isFinite(evaluateAt)) {
      const f = compileRealFunction(trimmed, angleMode);
      const val = numericDerivative(f, evaluateAt, safeOrder);
      return {
        expression: trimmed,
        variable,
        order: safeOrder,
        symbolic: `Numerical approximation at ${variable} = ${evaluateAt}`,
        symbolicRaw: '',
        isSymbolic: false,
        evaluatedAt: { x: evaluateAt, value: formatNum(val, precision) },
        allOrders: [],
        steps: ['Symbolic differentiation unavailable for this expression; used central finite-difference approximation.'],
      };
    }
    throw new MathEngineError(err instanceof Error ? err.message : 'Unable to differentiate expression.');
  }

  const finalRaw = current.toString();
  const finalDisp = cleanDisplayExpr(finalRaw);
  let evaluatedAtResult: { x: number; value: string; exact?: string } | undefined;

  if (evaluateAt !== undefined && Number.isFinite(evaluateAt)) {
    const fDeriv = compileRealFunction(finalRaw.replace(/\blog\(/g, 'ln('), angleMode);
    const numVal = fDeriv(evaluateAt);
    if (Number.isFinite(numVal)) {
      const exact = toExactForm(new CalcDecimal(numVal));
      evaluatedAtResult = {
        x: evaluateAt,
        value: formatNum(numVal, precision),
        exact: exact?.text,
      };
      steps.push(`Evaluate at ${variable} = ${evaluateAt}: ${exact ? `${exact.text} ≈ ${evaluatedAtResult.value}` : evaluatedAtResult.value}.`);
    } else {
      evaluatedAtResult = { x: evaluateAt, value: 'Undefined' };
    }
  }

  return {
    expression: trimmed,
    variable,
    order: safeOrder,
    symbolic: finalDisp,
    symbolicRaw: finalRaw.replace(/\blog\(/g, 'ln('),
    latex: safeLatex(finalRaw),
    isSymbolic: true,
    evaluatedAt: evaluatedAtResult,
    allOrders,
    steps,
  };
}

export function numericDerivative(f: (x: number) => number, x: number, order = 1): number {
  const h = order === 1 ? 1e-5 : 1e-4;
  if (order === 1) {
    // 5-point stencil
    return (-f(x + 2 * h) + 8 * f(x + h) - 8 * f(x - h) + f(x - 2 * h)) / (12 * h);
  }
  if (order === 2) {
    return (-f(x + 2 * h) + 16 * f(x + h) - 30 * f(x) + 16 * f(x - h) - f(x - 2 * h)) / (12 * h * h);
  }
  const h2 = 1e-3;
  return (numericDerivative(f, x + h2, order - 1) - numericDerivative(f, x - h2, order - 1)) / (2 * h2);
}

function adaptiveSimpson(
  f: (x: number) => number,
  a: number,
  b: number,
  eps: number,
  maxDepth: number,
): number {
  const simpson = (l: number, r: number, fl: number, fm: number, fr: number) =>
    ((r - l) / 6) * (fl + 4 * fm + fr);

  const recurse = (
    l: number,
    r: number,
    fl: number,
    fm: number,
    fr: number,
    whole: number,
    tol: number,
    depth: number,
  ): number => {
    const m = (l + r) / 2;
    const lm = (l + m) / 2;
    const rm = (m + r) / 2;
    const flm = f(lm);
    const frm = f(rm);
    const left = simpson(l, m, fl, flm, fm);
    const right = simpson(m, r, fm, frm, fr);
    const delta = left + right - whole;
    if (depth <= 0 || Math.abs(delta) <= 15 * tol) {
      return left + right + delta / 15;
    }
    return (
      recurse(l, m, fl, flm, fm, left, tol / 2, depth - 1) +
      recurse(m, r, fm, frm, fr, right, tol / 2, depth - 1)
    );
  };

  // Split into 8 panels first to avoid symmetric cancellation (e.g. sin(x) over [0, 2pi])
  const panels = 8;
  const h = (b - a) / panels;
  let total = 0;
  for (let i = 0; i < panels; i++) {
    const l = a + i * h;
    const r = l + h;
    const m = (l + r) / 2;
    const fl = f(l);
    const fm = f(m);
    const fr = f(r);
    if (!Number.isFinite(fl) || !Number.isFinite(fm) || !Number.isFinite(fr)) {
      // Midpoint composite fallback near integrable endpoint singularity
      const subN = 200;
      const sh = (r - l) / subN;
      let acc = 0;
      for (let j = 0; j < subN; j++) {
        const v = f(l + (j + 0.5) * sh);
        if (!Number.isFinite(v)) return NaN;
        acc += v * sh;
      }
      total += acc;
      continue;
    }
    const whole = simpson(l, r, fl, fm, fr);
    total += recurse(l, r, fl, fm, fr, whole, eps / panels, maxDepth);
  }
  return total;
}

function trySymbolicAntiderivative(expr: string): { text: string; latex: string; evalFn?: (x: number) => number } | null {
  try {
    const rat = rationalize(prepMathJs(expr), {}, true) as { coefficients?: number[] };
    if (rat && Array.isArray(rat.coefficients) && rat.coefficients.length > 0 && rat.coefficients.length <= 12) {
      const coeffs = rat.coefficients; // ascending
      const terms: string[] = [];
      const texTerms: string[] = [];
      for (let p = coeffs.length - 1; p >= 0; p--) {
        const c = coeffs[p];
        if (Math.abs(c) < 1e-12) continue;
        const np = p + 1;
        const ratio = new CalcDecimal(c).div(np);
        const exact = toExactForm(ratio);
        const sign = c < 0 ? (terms.length === 0 ? '-' : ' - ') : terms.length === 0 ? '' : ' + ';
        const absRatio = ratio.abs();
        const isOne = absRatio.minus(1).abs().lt('1e-12');
        const cStr = isOne ? '' : exact ? `(${exact.text.replace(/^-/, '')})` : formatDecimal(absRatio, { precision: 6 }).text;
        const cTex = isOne ? '' : exact ? exact.latex.replace(/^-/, '') : formatDecimal(absRatio, { precision: 6 }).text;
        const xStr = np === 1 ? 'x' : `x^${np}`;
        terms.push(`${sign}${cStr}${xStr}`);
        texTerms.push(`${sign}${cTex}${xStr}`);
      }
      if (terms.length === 0) return { text: 'C', latex: 'C', evalFn: () => 0 };
      return {
        text: `${terms.join('')} + C`,
        latex: `${texTerms.join('')} + C`,
        evalFn: (x: number) => coeffs.reduce((sum, c, p) => sum + (c / (p + 1)) * Math.pow(x, p + 1), 0),
      };
    }
  } catch {
    // Non-polynomial; fall through to standard elementary forms
  }
  const compact = normalizeExpression(expr).replace(/\s+/g, '');
  const table: Record<string, { text: string; latex: string }> = {
    'sin(x)': { text: '-cos(x) + C', latex: '-\\cos(x) + C' },
    'cos(x)': { text: 'sin(x) + C', latex: '\\sin(x) + C' },
    'exp(x)': { text: 'e^x + C', latex: 'e^x + C' },
    'e^x': { text: 'e^x + C', latex: 'e^x + C' },
    '1/x': { text: 'ln|x| + C', latex: '\\ln|x| + C' },
    'sec(x)^2': { text: 'tan(x) + C', latex: '\\tan(x) + C' },
    '1/sqrt(1-x^2)': { text: 'sin⁻¹(x) + C', latex: '\\sin^{-1}(x) + C' },
    '1/(1+x^2)': { text: 'tan⁻¹(x) + C', latex: '\\tan^{-1}(x) + C' },
    'sinh(x)': { text: 'cosh(x) + C', latex: '\\cosh(x) + C' },
    'cosh(x)': { text: 'sinh(x) + C', latex: '\\sinh(x) + C' },
    'sqrt(x)': { text: '(2/3)x^(3/2) + C', latex: '\\frac{2}{3}x^{3/2} + C' },
    'ln(x)': { text: 'x·ln(x) - x + C', latex: 'x\\ln(x) - x + C' },
  };
  return table[compact] ?? null;
}

export interface IntegralResult {
  expression: string;
  lower?: number;
  upper?: number;
  value?: string;
  exact?: string;
  antiderivative?: string;
  antiderivativeLatex?: string;
  isSymbolic: boolean;
  steps: string[];
}

export function computeIntegral(params: {
  expression: string;
  lower?: number;
  upper?: number;
  angleMode?: AngleMode;
  precision?: number;
}): IntegralResult {
  const { expression, lower, upper, angleMode = 'RAD', precision = 8 } = params;
  const trimmed = expression.trim();
  if (!trimmed) throw new MathEngineError('Enter a function to integrate.');

  const anti = trySymbolicAntiderivative(trimmed);
  const steps: string[] = [];

  if (lower === undefined || upper === undefined) {
    if (anti) {
      return {
        expression: trimmed,
        antiderivative: anti.text,
        antiderivativeLatex: anti.latex,
        isSymbolic: true,
        steps: [
          `Recognized integrable form for f(x) = ${trimmed}.`,
          `Symbolic antiderivative: F(x) = ${anti.text}.`,
        ],
      };
    }
    throw new MathEngineError(
      'Enter lower and upper bounds [a, b] for numerical integration of non-elementary/general functions.',
    );
  }

  if (!Number.isFinite(lower) || !Number.isFinite(upper)) {
    throw new MathEngineError('Integration bounds must be finite numbers.');
  }

  if (Math.abs(upper - lower) < 1e-14) {
    return {
      expression: trimmed,
      lower,
      upper,
      value: '0',
      exact: '0',
      antiderivative: anti?.text,
      antiderivativeLatex: anti?.latex,
      isSymbolic: true,
      steps: ['Upper and lower bounds are equal, so the definite integral is 0.'],
    };
  }

  if (anti?.evalFn) {
    const val = anti.evalFn(upper) - anti.evalFn(lower);
    const exact = toExactForm(new CalcDecimal(val));
    steps.push(`Symbolic antiderivative: F(x) = ${anti.text}.`);
    steps.push(`Apply Fundamental Theorem of Calculus: F(${upper}) − F(${lower}).`);
    return {
      expression: trimmed,
      lower,
      upper,
      value: formatNum(val, precision),
      exact: exact?.text,
      antiderivative: anti.text,
      antiderivativeLatex: anti.latex,
      isSymbolic: true,
      steps,
    };
  }

  const f = compileRealFunction(trimmed, angleMode);
  const sign = upper < lower ? -1 : 1;
  const a = Math.min(lower, upper);
  const b = Math.max(lower, upper);
  const val = sign * adaptiveSimpson(f, a, b, 1e-11, 14);
  if (!Number.isFinite(val)) {
    throw new MathEngineError('Integral may be divergent or undefined on the chosen interval.');
  }
  const exact = toExactForm(new CalcDecimal(val));
  if (anti) steps.push(`Known antiderivative: F(x) = ${anti.text}.`);
  steps.push(`Evaluated numerically over [${lower}, ${upper}] using adaptive Simpson quadrature (tolerance 10⁻¹¹).`);

  return {
    expression: trimmed,
    lower,
    upper,
    value: formatNum(val, precision),
    exact: exact?.text,
    antiderivative: anti?.text,
    antiderivativeLatex: anti?.latex,
    isSymbolic: false,
    steps,
  };
}

export interface LimitResult {
  expression: string;
  point: string;
  leftLimit: string;
  rightLimit: string;
  twoSided: string;
  exists: boolean;
  isSymbolic: false;
  steps: string[];
}

export function computeLimit(params: {
  expression: string;
  point: number;
  angleMode?: AngleMode;
  precision?: number;
}): LimitResult {
  const { expression, point, angleMode = 'RAD', precision = 8 } = params;
  const f = compileRealFunction(expression, angleMode);
  const hs = [1e-2, 1e-4, 1e-6, 1e-8];

  const probe = (dir: -1 | 1): { value: number | null; label: string } => {
    const vals = hs.map((h) => f(point + dir * h)).filter((v) => Number.isFinite(v));
    if (vals.length === 0) return { value: null, label: 'Undefined' };
    const last = vals[vals.length - 1];
    if (Math.abs(last) > 1e7) return { value: null, label: last > 0 ? '+∞' : '-∞' };
    if (vals.length >= 2 && Math.abs(vals[vals.length - 1] - vals[vals.length - 2]) > 1e-2) {
      return { value: null, label: 'Does not converge' };
    }
    return { value: last, label: formatNum(last, precision) };
  };

  const left = probe(-1);
  const right = probe(1);
  const exists =
    left.value !== null && right.value !== null && Math.abs(left.value - right.value) < 1e-4 * Math.max(1, Math.abs(left.value));
  const twoSided = exists
    ? formatNum(((left.value as number) + (right.value as number)) / 2, precision)
    : left.label === right.label && (left.label === '+∞' || left.label === '-∞')
      ? left.label
      : 'Does not exist (one-sided limits differ)';

  return {
    expression,
    point: String(point),
    leftLimit: left.label,
    rightLimit: right.label,
    twoSided,
    exists,
    isSymbolic: false,
    steps: [
      `Approached x → ${point}⁻ using offsets h = 10⁻², 10⁻⁴, 10⁻⁶, 10⁻⁸ → ${left.label}.`,
      `Approached x → ${point}⁺ using offsets h = 10⁻², 10⁻⁴, 10⁻⁶, 10⁻⁸ → ${right.label}.`,
      exists ? `Both one-sided limits agree at approximately ${twoSided}.` : `Two-sided limit: ${twoSided}.`,
    ],
  };
}

export interface CriticalAnalysis {
  criticalPoints: Array<{ x: string; y: string; kind: 'Local minimum' | 'Local maximum' | 'Stationary / saddle' }>;
  inflectionPoints: Array<{ x: string; y: string }>;
}

export function analyzeCriticalPoints(
  expression: string,
  xMin: number,
  xMax: number,
  angleMode: AngleMode = 'RAD',
  precision = 6,
): CriticalAnalysis {
  const f = compileRealFunction(expression, angleMode);
  const df = (x: number) => numericDerivative(f, x, 1);
  const d2f = (x: number) => numericDerivative(f, x, 2);

  const findZeros = (g: (x: number) => number): number[] => {
    const n = 600;
    const dx = (xMax - xMin) / n;
    const roots: number[] = [];
    let px = xMin;
    let py = g(px);
    for (let i = 1; i <= n; i++) {
      const x = xMin + i * dx;
      const y = g(x);
      if (Number.isFinite(py) && Number.isFinite(y) && py * y < 0) {
        let a = px;
        let b = x;
        let fa = py;
        for (let k = 0; k < 40; k++) {
          const m = (a + b) / 2;
          const fm = g(m);
          if (!Number.isFinite(fm)) break;
          if (fa * fm <= 0) b = m;
          else {
            a = m;
            fa = fm;
          }
        }
        const r = (a + b) / 2;
        if (Math.abs(g(r)) < 1e-2 && !roots.some((u) => Math.abs(u - r) < dx)) {
          roots.push(r);
        }
      }
      px = x;
      py = y;
      if (roots.length >= 10) break;
    }
    return roots;
  };

  const critXs = findZeros(df);
  const criticalPoints = critXs
    .map((x) => {
      const y = f(x);
      if (!Number.isFinite(y)) return null;
      const conc = d2f(x);
      const kind: 'Local minimum' | 'Local maximum' | 'Stationary / saddle' =
        conc > 1e-4 ? 'Local minimum' : conc < -1e-4 ? 'Local maximum' : 'Stationary / saddle';
      return { x: formatNum(x, precision), y: formatNum(y, precision), kind };
    })
    .filter((p): p is NonNullable<typeof p> => p !== null);

  const infXs = findZeros(d2f);
  const inflectionPoints = infXs
    .map((x) => {
      const y = f(x);
      if (!Number.isFinite(y)) return null;
      return { x: formatNum(x, precision), y: formatNum(y, precision) };
    })
    .filter((p): p is NonNullable<typeof p> => p !== null);

  return { criticalPoints, inflectionPoints };
}
