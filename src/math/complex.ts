import { formatNum, MathEngineError } from './decimalEngine.ts';
import type { AngleMode } from '../types.ts';

export interface ComplexNum {
  re: number;
  im: number;
}

export function cAdd(a: ComplexNum, b: ComplexNum): ComplexNum {
  return { re: a.re + b.re, im: a.im + b.im };
}

export function cSub(a: ComplexNum, b: ComplexNum): ComplexNum {
  return { re: a.re - b.re, im: a.im - b.im };
}

export function cMul(a: ComplexNum, b: ComplexNum): ComplexNum {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}

export function cDiv(a: ComplexNum, b: ComplexNum): ComplexNum {
  const denom = b.re * b.re + b.im * b.im;
  if (denom === 0) throw new MathEngineError('Cannot divide by 0 + 0i.');
  return {
    re: (a.re * b.re + a.im * b.im) / denom,
    im: (a.im * b.re - a.re * b.im) / denom,
  };
}

export function cConj(z: ComplexNum): ComplexNum {
  return { re: z.re, im: -z.im };
}

export function cMod(z: ComplexNum): number {
  return Math.hypot(z.re, z.im);
}

export function cArgRad(z: ComplexNum): number {
  return Math.atan2(z.im, z.re);
}

export function cFromPolar(r: number, thetaRad: number): ComplexNum {
  return { re: r * Math.cos(thetaRad), im: r * Math.sin(thetaRad) };
}

export function cPow(z: ComplexNum, w: ComplexNum): ComplexNum {
  const r = cMod(z);
  if (r === 0) {
    if (w.re > 0) return { re: 0, im: 0 };
    throw new MathEngineError('0 raised to a non-positive power is undefined.');
  }
  const theta = cArgRad(z);
  const lnR = Math.log(r);
  const mag = Math.exp(w.re * lnR - w.im * theta);
  const ang = w.re * theta + w.im * lnR;
  return { re: mag * Math.cos(ang), im: mag * Math.sin(ang) };
}

export function cNthRoots(z: ComplexNum, n: number): ComplexNum[] {
  const k = Math.round(n);
  if (!Number.isInteger(k) || k < 1 || k > 12) {
    throw new MathEngineError('Root degree n must be an integer between 1 and 12.');
  }
  const r = Math.pow(cMod(z), 1 / k);
  const theta = cArgRad(z);
  const roots: ComplexNum[] = [];
  for (let i = 0; i < k; i++) {
    const ang = (theta + 2 * Math.PI * i) / k;
    roots.push({ re: r * Math.cos(ang), im: r * Math.sin(ang) });
  }
  return roots;
}

export function formatComplex(z: ComplexNum, precision = 6): string {
  const re = Math.abs(z.re) < 1e-11 ? 0 : z.re;
  const im = Math.abs(z.im) < 1e-11 ? 0 : z.im;
  if (im === 0) return formatNum(re, precision);
  const imAbs = Math.abs(im);
  const imCoeff = Math.abs(imAbs - 1) < 1e-11 ? '' : formatNum(imAbs, precision);
  if (re === 0) return `${im < 0 ? '-' : ''}${imCoeff}i`;
  return `${formatNum(re, precision)} ${im < 0 ? '−' : '+'} ${imCoeff}i`;
}

export function formatPolar(z: ComplexNum, angleMode: AngleMode, precision = 6): {
  r: string;
  theta: string;
  unit: string;
  euler: string;
} {
  const r = cMod(z);
  const rad = cArgRad(z);
  const theta = angleMode === 'DEG' ? (rad * 180) / Math.PI : angleMode === 'GRAD' ? (rad * 200) / Math.PI : rad;
  const unit = angleMode === 'DEG' ? '°' : angleMode === 'GRAD' ? ' grad' : ' rad';
  const rStr = formatNum(r, precision);
  const tStr = formatNum(theta, precision);
  return {
    r: rStr,
    theta: tStr,
    unit,
    euler: `${rStr} · e^(${tStr}${unit} · i)`,
  };
}
