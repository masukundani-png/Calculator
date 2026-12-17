import { compileRealFunction, formatNum } from './decimalEngine.ts';
import { numericDerivative } from './calculus.ts';
import type { AngleMode, GraphBounds } from '../types.ts';

export interface KeyPoint {
  x: number;
  y: number;
  kind: 'root' | 'min' | 'max' | 'yintercept' | 'intersection';
  label: string;
}

export function niceTickStep(span: number, targetTicks = 8): number {
  if (!Number.isFinite(span) || span <= 0) return 1;
  const raw = span / Math.max(2, targetTicks);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  if (norm < 1.5) return mag;
  if (norm < 3) return 2 * mag;
  if (norm < 7) return 5 * mag;
  return 10 * mag;
}

function bisectZero(g: (x: number) => number, aInit: number, bInit: number, faInit: number): number | null {
  let a = aInit;
  let b = bInit;
  let fa = faInit;
  for (let i = 0; i < 48; i++) {
    const m = (a + b) / 2;
    const fm = g(m);
    if (!Number.isFinite(fm)) return null;
    if (Math.abs(fm) < 1e-11 || b - a < 1e-11) return m;
    if (fa * fm <= 0) b = m;
    else {
      a = m;
      fa = fm;
    }
  }
  return (a + b) / 2;
}

export function analyzeGraphFunction(
  expr: string,
  bounds: GraphBounds,
  angleMode: AngleMode,
): { points: KeyPoint[]; table: Array<{ x: number; y: number | null }> } {
  const f = compileRealFunction(expr, angleMode);
  const { xMin, xMax, yMin, yMax } = bounds;
  const points: KeyPoint[] = [];
  const ySpan = Math.max(1, yMax - yMin);
  const n = 500;
  const dx = (xMax - xMin) / n;

  const pushUnique = (pt: KeyPoint) => {
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
    if (pt.y < yMin - ySpan * 0.5 || pt.y > yMax + ySpan * 0.5) return;
    if (points.some((p) => p.kind === pt.kind && Math.abs(p.x - pt.x) < dx * 1.5)) return;
    points.push(pt);
  };

  if (xMin <= 0 && xMax >= 0) {
    const y0 = f(0);
    if (Number.isFinite(y0)) {
      pushUnique({ x: 0, y: y0, kind: 'yintercept', label: `y-int (0, ${formatNum(y0, 4)})` });
    }
  }

  let px = xMin;
  let py = f(px);
  let pdy = numericDerivative(f, px, 1);

  for (let i = 1; i <= n; i++) {
    const x = xMin + i * dx;
    const y = f(x);
    const dy = numericDerivative(f, x, 1);

    if (Number.isFinite(py) && Number.isFinite(y) && Math.abs(y - py) < ySpan * 3) {
      if (py * y < 0) {
        const r = bisectZero(f, px, x, py);
        if (r !== null && Math.abs(f(r)) < 1e-3 * ySpan) {
          pushUnique({ x: r, y: 0, kind: 'root', label: `Root (${formatNum(r, 4)}, 0)` });
        }
      } else if (Math.abs(y) < 1e-9) {
        pushUnique({ x, y: 0, kind: 'root', label: `Root (${formatNum(x, 4)}, 0)` });
      }
    }

    if (Number.isFinite(pdy) && Number.isFinite(dy) && pdy * dy < 0 && Math.abs(y - py) < ySpan * 2) {
      const df = (t: number) => numericDerivative(f, t, 1);
      const ex = bisectZero(df, px, x, pdy);
      if (ex !== null) {
        const ey = f(ex);
        if (Number.isFinite(ey)) {
          const kind = pdy > 0 ? 'max' : 'min';
          pushUnique({
            x: ex,
            y: ey,
            kind,
            label: `${kind === 'max' ? 'Max' : 'Min'} (${formatNum(ex, 4)}, ${formatNum(ey, 4)})`,
          });
        }
      }
    }

    px = x;
    py = y;
    pdy = dy;
    if (points.length >= 20) break;
  }

  const tableStep = niceTickStep(xMax - xMin, 10);
  const start = Math.ceil(xMin / tableStep) * tableStep;
  const table: Array<{ x: number; y: number | null }> = [];
  for (let x = start; x <= xMax + tableStep * 0.001 && table.length < 25; x += tableStep) {
    const cx = Math.abs(x) < 1e-10 ? 0 : x;
    const y = f(cx);
    table.push({ x: cx, y: Number.isFinite(y) ? y : null });
  }

  return { points, table };
}

export function findIntersections(
  exprA: string,
  exprB: string,
  bounds: GraphBounds,
  angleMode: AngleMode,
): KeyPoint[] {
  const f = compileRealFunction(exprA, angleMode);
  const g = compileRealFunction(exprB, angleMode);
  const diff = (x: number) => f(x) - g(x);
  const { xMin, xMax, yMin, yMax } = bounds;
  const ySpan = Math.max(1, yMax - yMin);
  const n = 500;
  const dx = (xMax - xMin) / n;
  const pts: KeyPoint[] = [];

  let px = xMin;
  let pd = diff(px);
  for (let i = 1; i <= n; i++) {
    const x = xMin + i * dx;
    const d = diff(x);
    if (Number.isFinite(pd) && Number.isFinite(d) && Math.abs(d - pd) < ySpan * 4 && pd * d < 0) {
      const ix = bisectZero(diff, px, x, pd);
      if (ix !== null) {
        const iy = f(ix);
        if (Number.isFinite(iy) && Math.abs(iy - g(ix)) < 1e-2 * ySpan && !pts.some((p) => Math.abs(p.x - ix) < dx * 1.5)) {
          pts.push({
            x: ix,
            y: iy,
            kind: 'intersection',
            label: `Intersect (${formatNum(ix, 4)}, ${formatNum(iy, 4)})`,
          });
        }
      }
    }
    px = x;
    pd = d;
    if (pts.length >= 10) break;
  }
  return pts;
}
