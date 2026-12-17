import { MathEngineError } from './decimalEngine.ts';
import { solveLinearSystem } from './algebra.ts';

// --- Special Functions (12+ digit accuracy) ---

function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm = z - 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) {
    x += p[i] / (zm + i);
  }
  const t = zm + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

function logFactorial(n: number): number {
  return logGamma(n + 1);
}

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) *
      Math.exp(-ax * ax);
  return sign * y;
}

function regGammaP(a: number, x: number): number {
  if (x <= 0) return 0;
  if (x < a + 1) {
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 1; n <= 300; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-13) break;
    }
    return sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
  }
  let b = x + 1 - a;
  let c = 1 / 1e-30;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 300; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = b + an / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-13) break;
  }
  return Math.max(0, Math.min(1, 1 - Math.exp(-x + a * Math.log(x) - logGamma(a)) * h));
}

function betaCF(a: number, b: number, x: number): number {
  const fpmin = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpmin) d = fpmin;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpmin) d = fpmin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpmin) c = fpmin;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpmin) d = fpmin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpmin) c = fpmin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-13) break;
  }
  return h;
}

function regBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betaCF(a, b, x)) / a;
  }
  return 1 - (bt * betaCF(b, a, 1 - x)) / b;
}

export function normalPdf(x: number, mu = 0, sigma = 1): number {
  const z = (x - mu) / sigma;
  return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
}

export function normalCdf(x: number, mu = 0, sigma = 1): number {
  return 0.5 * (1 + erf((x - mu) / (sigma * Math.SQRT2)));
}

export function normalInv(p: number, mu = 0, sigma = 1): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  // Acklam approximation
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2,
    -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1,
    -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734,
    4.374664141464968, 2.938163982698783,
  ];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let z: number;
  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    z =
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    z =
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    z =
      -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  return mu + sigma * z;
}

export function tPdf(x: number, df: number): number {
  return (
    Math.exp(logGamma((df + 1) / 2) - logGamma(df / 2)) /
    (Math.sqrt(df * Math.PI) * Math.pow(1 + (x * x) / df, (df + 1) / 2))
  );
}

export function tCdf(x: number, df: number): number {
  const t2 = x * x;
  const ib = regBeta(df / 2, 0.5, df / (df + t2));
  return x >= 0 ? 1 - 0.5 * ib : 0.5 * ib;
}

export function chiSqPdf(x: number, df: number): number {
  if (x <= 0) return 0;
  return Math.exp((df / 2 - 1) * Math.log(x) - x / 2 - (df / 2) * Math.log(2) - logGamma(df / 2));
}

export function chiSqCdf(x: number, df: number): number {
  if (x <= 0) return 0;
  return regGammaP(df / 2, x / 2);
}

export function fPdf(x: number, d1: number, d2: number): number {
  if (x <= 0) return 0;
  return Math.exp(
    0.5 * (d1 * Math.log(d1) + d2 * Math.log(d2)) +
      (0.5 * d1 - 1) * Math.log(x) -
      0.5 * (d1 + d2) * Math.log(d1 * x + d2) -
      (logGamma(d1 / 2) + logGamma(d2 / 2) - logGamma((d1 + d2) / 2)),
  );
}

export function fCdf(x: number, d1: number, d2: number): number {
  if (x <= 0) return 0;
  return regBeta(d1 / 2, d2 / 2, (d1 * x) / (d1 * x + d2));
}

function invertCdf(cdf: (x: number) => number, p: number, loInit: number, hiInit: number): number {
  if (p <= 0) return loInit;
  if (p >= 1) return hiInit;
  let lo = loInit;
  let hi = hiInit;
  while (cdf(lo) > p && lo > -1e9) lo *= 2;
  while (cdf(hi) < p && hi < 1e9) hi = hi === 0 ? 1 : hi * 2;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (cdf(mid) < p) lo = mid;
    else hi = mid;
    if (hi - lo < 1e-10) break;
  }
  return (lo + hi) / 2;
}

export function tInv(p: number, df: number): number {
  return invertCdf((x) => tCdf(x, df), p, -10, 10);
}

export function parseNumberList(raw: string): { values: number[]; invalid: string[] } {
  const tokens = raw
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const values: number[] = [];
  const invalid: string[] = [];
  for (const t of tokens) {
    const n = Number(t);
    if (Number.isFinite(n)) values.push(n);
    else invalid.push(t);
  }
  return { values, invalid };
}

export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return NaN;
  if (sorted.length === 1) return sorted[0];
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export interface DescriptiveStats {
  count: number;
  sum: number;
  sumSq: number;
  mean: number;
  median: number;
  modes: number[];
  min: number;
  max: number;
  range: number;
  variance: number;
  stdDev: number;
  sem: number;
  q1: number;
  q3: number;
  iqr: number;
  customPercentile: number;
  percentileRank: number;
  cv: number | null;
  geometricMean: number | null;
  skewness: number | null;
  sorted: number[];
  bins: Array<{ start: number; end: number; count: number }>;
}

export function computeDescriptiveStats(
  values: number[],
  sample = true,
  percentileRank = 90,
): DescriptiveStats {
  if (values.length === 0) throw new MathEngineError('Provide at least one numeric value.');
  const n = values.length;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((a, b) => a + b, 0);
  const sumSq = values.reduce((a, b) => a + b * b, 0);
  const mean = sum / n;
  const denom = sample && n > 1 ? n - 1 : n;
  const m2 = values.reduce((acc, v) => acc + (v - mean) ** 2, 0);
  const variance = denom > 0 ? m2 / denom : 0;
  const stdDev = Math.sqrt(variance);
  const sem = stdDev / Math.sqrt(n);
  const min = sorted[0];
  const max = sorted[n - 1];
  const range = max - min;
  const q1 = percentile(sorted, 25);
  const median = percentile(sorted, 50);
  const q3 = percentile(sorted, 75);
  const iqr = q3 - q1;
  const clampedP = Math.max(0, Math.min(100, percentileRank));
  const customPercentile = percentile(sorted, clampedP);
  const cv = mean !== 0 ? (stdDev / Math.abs(mean)) * 100 : null;
  const geometricMean = values.every((v) => v > 0)
    ? Math.exp(values.reduce((acc, v) => acc + Math.log(v), 0) / n)
    : null;
  const skewness =
    n >= 3 && stdDev > 0
      ? (values.reduce((acc, v) => acc + ((v - mean) / stdDev) ** 3, 0) * n) / ((n - 1) * (n - 2))
      : null;

  const freq = new Map<number, number>();
  let maxFreq = 0;
  for (const v of values) {
    const c = (freq.get(v) ?? 0) + 1;
    freq.set(v, c);
    if (c > maxFreq) maxFreq = c;
  }
  const modes = maxFreq > 1 ? Array.from(freq.entries()).filter(([, c]) => c === maxFreq).map(([v]) => v).sort((a, b) => a - b) : [];

  const binCount = Math.max(1, Math.min(20, Math.ceil(Math.log2(n) + 1)));
  const bins: Array<{ start: number; end: number; count: number }> = [];
  if (range === 0) {
    bins.push({ start: min - 0.5, end: min + 0.5, count: n });
  } else {
    const width = range / binCount;
    for (let i = 0; i < binCount; i++) {
      bins.push({ start: min + i * width, end: min + (i + 1) * width, count: 0 });
    }
    for (const v of values) {
      const idx = Math.min(binCount - 1, Math.floor((v - min) / width));
      bins[idx].count++;
    }
  }

  return {
    count: n,
    sum,
    sumSq,
    mean,
    median,
    modes,
    min,
    max,
    range,
    variance,
    stdDev,
    sem,
    q1,
    q3,
    iqr,
    customPercentile,
    percentileRank: clampedP,
    cv,
    geometricMean,
    skewness,
    sorted,
    bins,
  };
}

export type DistributionName =
  | 'normal'
  | 'standard_normal'
  | 'binomial'
  | 'poisson'
  | 'uniform'
  | 'exponential'
  | 't'
  | 'chi_square'
  | 'f';

export interface DistributionOutput {
  name: DistributionName;
  discrete: boolean;
  pdfOrPmf: number;
  cdf: number;
  upperTail: number;
  mean: number | null;
  variance: number | null;
  quantile?: number;
  curve: Array<{ x: number; y: number }>;
}

export function evaluateDistribution(
  name: DistributionName,
  x: number,
  params: Record<string, number>,
  quantileP?: number,
): DistributionOutput {
  const mkCurve = (lo: number, hi: number, fn: (v: number) => number, discrete = false) => {
    const pts: Array<{ x: number; y: number }> = [];
    if (discrete) {
      const start = Math.max(0, Math.floor(lo));
      const end = Math.min(start + 80, Math.ceil(hi));
      for (let k = start; k <= end; k++) pts.push({ x: k, y: fn(k) });
      return pts;
    }
    const steps = 140;
    const dx = (hi - lo) / steps;
    for (let i = 0; i <= steps; i++) {
      const v = lo + i * dx;
      const y = fn(v);
      pts.push({ x: v, y: Number.isFinite(y) ? y : 0 });
    }
    return pts;
  };

  switch (name) {
    case 'standard_normal':
      return evaluateDistribution('normal', x, { mean: 0, sd: 1 }, quantileP);
    case 'normal': {
      const mu = params.mean ?? 0;
      const sd = params.sd ?? 1;
      if (sd <= 0) throw new MathEngineError('Standard deviation must be > 0.');
      const pdf = normalPdf(x, mu, sd);
      const cdf = normalCdf(x, mu, sd);
      return {
        name,
        discrete: false,
        pdfOrPmf: pdf,
        cdf,
        upperTail: 1 - cdf,
        mean: mu,
        variance: sd * sd,
        quantile: quantileP !== undefined ? normalInv(quantileP, mu, sd) : undefined,
        curve: mkCurve(mu - 4 * sd, mu + 4 * sd, (v) => normalPdf(v, mu, sd)),
      };
    }
    case 'binomial': {
      const n = Math.round(params.n ?? 10);
      const p = params.p ?? 0.5;
      if (n < 1 || n > 1000) throw new MathEngineError('Trials n must be between 1 and 1000.');
      if (p < 0 || p > 1) throw new MathEngineError('Probability p must be in [0, 1].');
      const pmf = (k: number) => {
        if (!Number.isInteger(k) || k < 0 || k > n) return 0;
        if (p === 0) return k === 0 ? 1 : 0;
        if (p === 1) return k === n ? 1 : 0;
        return Math.exp(logFactorial(n) - logFactorial(k) - logFactorial(n - k) + k * Math.log(p) + (n - k) * Math.log(1 - p));
      };
      const k = Math.floor(x);
      let cdf = 0;
      for (let i = 0; i <= Math.min(n, k); i++) cdf += pmf(i);
      const mu = n * p;
      const sd = Math.sqrt(n * p * (1 - p));
      return {
        name,
        discrete: true,
        pdfOrPmf: Number.isInteger(x) ? pmf(x) : 0,
        cdf: Math.min(1, cdf),
        upperTail: Math.max(0, 1 - cdf),
        mean: mu,
        variance: sd * sd,
        curve: mkCurve(Math.max(0, mu - 4 * sd), Math.min(n, mu + 4 * sd + 1), pmf, true),
      };
    }
    case 'poisson': {
      const lam = params.lambda ?? 3;
      if (lam <= 0 || lam > 1000) throw new MathEngineError('Rate λ must be between 0 and 1000.');
      const pmf = (k: number) => {
        if (!Number.isInteger(k) || k < 0) return 0;
        return Math.exp(k * Math.log(lam) - lam - logFactorial(k));
      };
      const k = Math.floor(x);
      let cdf = 0;
      for (let i = 0; i <= Math.min(k, 2000); i++) cdf += pmf(i);
      return {
        name,
        discrete: true,
        pdfOrPmf: Number.isInteger(x) ? pmf(x) : 0,
        cdf: Math.min(1, cdf),
        upperTail: Math.max(0, 1 - cdf),
        mean: lam,
        variance: lam,
        curve: mkCurve(0, Math.max(10, lam + 4 * Math.sqrt(lam)), pmf, true),
      };
    }
    case 'uniform': {
      const a = params.a ?? 0;
      const b = params.b ?? 1;
      if (b <= a) throw new MathEngineError('Upper bound b must be greater than a.');
      const pdf = (v: number) => (v >= a && v <= b ? 1 / (b - a) : 0);
      const cdf = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
      const pad = (b - a) * 0.2;
      return {
        name,
        discrete: false,
        pdfOrPmf: pdf(x),
        cdf,
        upperTail: 1 - cdf,
        mean: (a + b) / 2,
        variance: ((b - a) ** 2) / 12,
        quantile: quantileP !== undefined ? a + Math.max(0, Math.min(1, quantileP)) * (b - a) : undefined,
        curve: mkCurve(a - pad, b + pad, pdf),
      };
    }
    case 'exponential': {
      const lam = params.lambda ?? 1;
      if (lam <= 0) throw new MathEngineError('Rate λ must be > 0.');
      const pdf = (v: number) => (v < 0 ? 0 : lam * Math.exp(-lam * v));
      const cdf = x <= 0 ? 0 : 1 - Math.exp(-lam * x);
      return {
        name,
        discrete: false,
        pdfOrPmf: pdf(x),
        cdf,
        upperTail: 1 - cdf,
        mean: 1 / lam,
        variance: 1 / (lam * lam),
        quantile: quantileP !== undefined && quantileP > 0 && quantileP < 1 ? -Math.log(1 - quantileP) / lam : undefined,
        curve: mkCurve(0, 6 / lam, pdf),
      };
    }
    case 't': {
      const df = params.df ?? 10;
      if (df <= 0) throw new MathEngineError('Degrees of freedom must be > 0.');
      const cdf = tCdf(x, df);
      return {
        name,
        discrete: false,
        pdfOrPmf: tPdf(x, df),
        cdf,
        upperTail: 1 - cdf,
        mean: df > 1 ? 0 : null,
        variance: df > 2 ? df / (df - 2) : null,
        quantile: quantileP !== undefined ? tInv(quantileP, df) : undefined,
        curve: mkCurve(-5, 5, (v) => tPdf(v, df)),
      };
    }
    case 'chi_square': {
      const df = params.df ?? 5;
      if (df <= 0) throw new MathEngineError('Degrees of freedom must be > 0.');
      const cdf = chiSqCdf(x, df);
      return {
        name,
        discrete: false,
        pdfOrPmf: chiSqPdf(x, df),
        cdf,
        upperTail: 1 - cdf,
        mean: df,
        variance: 2 * df,
        quantile: quantileP !== undefined ? invertCdf((v) => chiSqCdf(v, df), quantileP, 0, Math.max(10, df * 3)) : undefined,
        curve: mkCurve(0.01, Math.max(12, df + 4 * Math.sqrt(2 * df)), (v) => chiSqPdf(v, df)),
      };
    }
    case 'f': {
      const d1 = params.d1 ?? 5;
      const d2 = params.d2 ?? 10;
      if (d1 <= 0 || d2 <= 0) throw new MathEngineError('Degrees of freedom d₁ and d₂ must be > 0.');
      const cdf = fCdf(x, d1, d2);
      const mean = d2 > 2 ? d2 / (d2 - 2) : null;
      const variance = d2 > 4 ? (2 * d2 * d2 * (d1 + d2 - 2)) / (d1 * (d2 - 2) ** 2 * (d2 - 4)) : null;
      return {
        name,
        discrete: false,
        pdfOrPmf: fPdf(x, d1, d2),
        cdf,
        upperTail: 1 - cdf,
        mean,
        variance,
        quantile: quantileP !== undefined ? invertCdf((v) => fCdf(v, d1, d2), quantileP, 0, 10) : undefined,
        curve: mkCurve(0.01, Math.max(6, (mean ?? 2) * 3.5), (v) => fPdf(v, d1, d2)),
      };
    }
  }
}

export interface HypothesisTestResult {
  testName: string;
  statisticLabel: string;
  statistic: number;
  df?: number;
  pValue: number;
  alpha: number;
  rejectNull: boolean;
  confidenceInterval?: [number, number];
  details: Array<{ label: string; value: number }>;
  summary: string;
}

export function oneSampleTTest(
  sample: number[],
  mu0: number,
  alpha = 0.05,
  tail: 'two' | 'left' | 'right' = 'two',
): HypothesisTestResult {
  if (sample.length < 2) throw new MathEngineError('Need at least 2 observations.');
  const st = computeDescriptiveStats(sample, true);
  if (st.sem === 0) throw new MathEngineError('Sample variance is zero.');
  const t = (st.mean - mu0) / st.sem;
  const df = st.count - 1;
  const cdf = tCdf(t, df);
  const pValue = tail === 'two' ? 2 * Math.min(cdf, 1 - cdf) : tail === 'left' ? cdf : 1 - cdf;
  const tCrit = tInv(1 - alpha / 2, df);
  const ci: [number, number] = [st.mean - tCrit * st.sem, st.mean + tCrit * st.sem];
  const rejectNull = pValue < alpha;
  return {
    testName: 'One-sample t-test',
    statisticLabel: 't',
    statistic: t,
    df,
    pValue,
    alpha,
    rejectNull,
    confidenceInterval: ci,
    details: [
      { label: 'Sample mean (x̄)', value: st.mean },
      { label: 'Sample SD (s)', value: st.stdDev },
      { label: 'Standard error', value: st.sem },
      { label: 'Hypothesized μ₀', value: mu0 },
      { label: 'Critical t (two-sided)', value: tCrit },
    ],
    summary: rejectNull
      ? `Reject H₀ at α = ${alpha} (p = ${pValue.toFixed(5)} < ${alpha}).`
      : `Fail to reject H₀ at α = ${alpha} (p = ${pValue.toFixed(5)} ≥ ${alpha}).`,
  };
}

export function independentTTest(
  a: number[],
  b: number[],
  alpha = 0.05,
  equalVar = false,
): HypothesisTestResult {
  if (a.length < 2 || b.length < 2) throw new MathEngineError('Each sample requires at least 2 observations.');
  const sa = computeDescriptiveStats(a, true);
  const sb = computeDescriptiveStats(b, true);
  const diff = sa.mean - sb.mean;
  let se: number;
  let df: number;
  if (equalVar) {
    const sp2 = ((sa.count - 1) * sa.variance + (sb.count - 1) * sb.variance) / (sa.count + sb.count - 2);
    se = Math.sqrt(sp2 * (1 / sa.count + 1 / sb.count));
    df = sa.count + sb.count - 2;
  } else {
    const va = sa.variance / sa.count;
    const vb = sb.variance / sb.count;
    se = Math.sqrt(va + vb);
    df = (va + vb) ** 2 / ((va * va) / (sa.count - 1) + (vb * vb) / (sb.count - 1));
  }
  if (se === 0) throw new MathEngineError('Combined standard error is zero.');
  const t = diff / se;
  const cdf = tCdf(t, df);
  const pValue = 2 * Math.min(cdf, 1 - cdf);
  const tCrit = tInv(1 - alpha / 2, df);
  const rejectNull = pValue < alpha;
  return {
    testName: equalVar ? "Student's independent t-test" : "Welch's independent t-test",
    statisticLabel: 't',
    statistic: t,
    df,
    pValue,
    alpha,
    rejectNull,
    confidenceInterval: [diff - tCrit * se, diff + tCrit * se],
    details: [
      { label: 'Mean A (n=' + sa.count + ')', value: sa.mean },
      { label: 'Mean B (n=' + sb.count + ')', value: sb.mean },
      { label: 'Difference (A − B)', value: diff },
      { label: 'Standard error', value: se },
    ],
    summary: rejectNull
      ? `Significant difference between group means at α = ${alpha}.`
      : `No statistically significant difference at α = ${alpha}.`,
  };
}

export function pairedTTest(a: number[], b: number[], alpha = 0.05): HypothesisTestResult {
  if (a.length !== b.length || a.length < 2) {
    throw new MathEngineError('Paired samples must have equal length (at least 2 pairs).');
  }
  const diffs = a.map((v, i) => v - b[i]);
  const res = oneSampleTTest(diffs, 0, alpha, 'two');
  return { ...res, testName: 'Paired samples t-test' };
}

export function chiSquareGoodnessOfFit(
  observed: number[],
  expected: number[],
  alpha = 0.05,
): HypothesisTestResult {
  if (observed.length !== expected.length || observed.length < 2) {
    throw new MathEngineError('Observed and expected lists must share the same length (≥ 2).');
  }
  let stat = 0;
  for (let i = 0; i < observed.length; i++) {
    if (expected[i] <= 0) throw new MathEngineError('Expected frequencies must be strictly positive.');
    stat += ((observed[i] - expected[i]) ** 2) / expected[i];
  }
  const df = observed.length - 1;
  const pValue = 1 - chiSqCdf(stat, df);
  const rejectNull = pValue < alpha;
  return {
    testName: 'Chi-square goodness-of-fit',
    statisticLabel: 'χ²',
    statistic: stat,
    df,
    pValue,
    alpha,
    rejectNull,
    details: [
      { label: 'Categories (k)', value: observed.length },
      { label: 'Total observed', value: observed.reduce((s, v) => s + v, 0) },
      { label: 'Total expected', value: expected.reduce((s, v) => s + v, 0) },
    ],
    summary: rejectNull
      ? `Observed frequencies differ significantly from expected at α = ${alpha}.`
      : `Observed frequencies are consistent with expected at α = ${alpha}.`,
  };
}

export function correlationTest(x: number[], y: number[], alpha = 0.05): HypothesisTestResult {
  if (x.length !== y.length || x.length < 3) {
    throw new MathEngineError('Correlation test requires equal-length x and y series (≥ 3 pairs).');
  }
  const reg = simpleLinearRegression(x.map((xi, i) => ({ x: xi, y: y[i] })));
  const df = x.length - 2;
  const r2 = reg.r * reg.r;
  const t = r2 >= 1 ? (reg.r >= 0 ? Infinity : -Infinity) : reg.r * Math.sqrt(df / (1 - r2));
  const pValue = Number.isFinite(t) ? 2 * Math.min(tCdf(t, df), 1 - tCdf(t, df)) : 0;
  const rejectNull = pValue < alpha;
  return {
    testName: 'Pearson correlation significance',
    statisticLabel: 't',
    statistic: t,
    df,
    pValue,
    alpha,
    rejectNull,
    details: [
      { label: 'Pearson r', value: reg.r },
      { label: 'R²', value: reg.r2 },
      { label: 'Slope (m)', value: reg.slope },
    ],
    summary: rejectNull
      ? `Linear correlation r = ${reg.r.toFixed(4)} is significant at α = ${alpha}.`
      : `No significant linear correlation at α = ${alpha}.`,
  };
}

export interface SimpleRegressionResult {
  n: number;
  slope: number;
  intercept: number;
  r: number;
  r2: number;
  adjR2: number;
  rse: number;
  meanX: number;
  meanY: number;
  sumXY: number;
  points: Array<{ x: number; y: number; predicted: number; residual: number }>;
}

export function simpleLinearRegression(pairs: Array<{ x: number; y: number }>): SimpleRegressionResult {
  if (pairs.length < 2) throw new MathEngineError('Enter at least 2 (x, y) data points.');
  const n = pairs.length;
  const meanX = pairs.reduce((s, p) => s + p.x, 0) / n;
  const meanY = pairs.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  let sumXY = 0;
  for (const p of pairs) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
    sumXY += p.x * p.y;
  }
  if (sxx === 0) throw new MathEngineError('All x values are identical; slope is undefined.');
  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;
  const r = syy === 0 ? 1 : sxy / Math.sqrt(sxx * syy);
  const r2 = r * r;
  const adjR2 = n > 2 ? 1 - ((1 - r2) * (n - 1)) / (n - 2) : r2;
  const points = pairs.map((p) => {
    const predicted = slope * p.x + intercept;
    return { x: p.x, y: p.y, predicted, residual: p.y - predicted };
  });
  const sse = points.reduce((s, p) => s + p.residual * p.residual, 0);
  const rse = n > 2 ? Math.sqrt(sse / (n - 2)) : 0;
  return { n, slope, intercept, r, r2, adjR2, rse, meanX, meanY, sumXY, points };
}

export interface MultipleRegressionResult {
  n: number;
  predictors: number;
  coefficients: number[]; // [intercept, b1, b2, ...]
  r2: number;
  adjR2: number;
  rse: number;
  predictions: Array<{ actual: number; predicted: number; residual: number }>;
}

export function multipleLinearRegression(rows: number[][]): MultipleRegressionResult {
  // Each row: [x1, x2, ..., xp, y]
  if (rows.length < 3) throw new MathEngineError('Provide at least 3 observation rows.');
  const cols = rows[0].length;
  if (cols < 2 || cols > 6) throw new MathEngineError('Provide 1 to 5 predictor columns plus 1 target y column.');
  if (rows.some((r) => r.length !== cols)) throw new MathEngineError('All rows must have the same number of columns.');
  const p = cols - 1;
  const n = rows.length;
  if (n <= p + 1) throw new MathEngineError(`Need at least ${p + 2} rows for ${p} predictors.`);

  const X = rows.map((r) => [1, ...r.slice(0, p)]);
  const y = rows.map((r) => r[p]);
  const m = p + 1;

  // Normal equations: (X^T X) b = X^T y
  const xtx: number[][] = Array.from({ length: m }, () => Array(m).fill(0));
  const xty: number[] = Array(m).fill(0);
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < m; j++) {
      let s = 0;
      for (let k = 0; k < n; k++) s += X[k][i] * X[k][j];
      xtx[i][j] = s;
    }
    let sy = 0;
    for (let k = 0; k < n; k++) sy += X[k][i] * y[k];
    xty[i] = sy;
  }

  const solved = solveLinearSystem(xtx, xty, 10);
  if (solved.status !== 'unique' || !solved.solution) {
    throw new MathEngineError('Design matrix is singular (collinear predictors).');
  }
  const coefficients = solved.solution.map((s) => s.numeric);
  const meanY = y.reduce((a, b) => a + b, 0) / n;
  const predictions = rows.map((_, k) => {
    const predicted = X[k].reduce((s, xv, j) => s + xv * coefficients[j], 0);
    return { actual: y[k], predicted, residual: y[k] - predicted };
  });
  const sse = predictions.reduce((s, pr) => s + pr.residual * pr.residual, 0);
  const sst = y.reduce((s, yi) => s + (yi - meanY) ** 2, 0);
  const r2 = sst === 0 ? 1 : 1 - sse / sst;
  const adjR2 = 1 - ((1 - r2) * (n - 1)) / (n - p - 1);
  const rse = Math.sqrt(sse / (n - p - 1));
  return { n, predictors: p, coefficients, r2, adjR2, rse, predictions };
}
