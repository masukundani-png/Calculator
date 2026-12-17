import { useEffect, useMemo, useState } from 'react';
import {
  cAdd,
  cConj,
  cDiv,
  cFromPolar,
  cMul,
  cNthRoots,
  cPow,
  cSub,
  formatComplex,
  formatPolar,
  type ComplexNum,
} from '../math/complex.ts';
import { formatNum } from '../math/decimalEngine.ts';
import type { ActiveContextSnapshot, AngleMode } from '../types.ts';

interface ComplexViewProps {
  angleMode: AngleMode;
  precision: number;
  onContextChange: (ctx: ActiveContextSnapshot) => void;
}

type ComplexOp = 'add' | 'sub' | 'mul' | 'div' | 'pow' | 'roots';

export function ComplexView({ angleMode, precision, onContextChange }: ComplexViewProps) {
  const [form, setForm] = useState<'rect' | 'polar'>('rect');
  const [a1, setA1] = useState('3');
  const [b1, setB1] = useState('4');
  const [a2, setA2] = useState('1');
  const [b2, setB2] = useState('-2');
  const [op, setOp] = useState<ComplexOp>('mul');
  const [rootN, setRootN] = useState('3');

  const toRad = (v: number) => (angleMode === 'DEG' ? (v * Math.PI) / 180 : angleMode === 'GRAD' ? (v * Math.PI) / 200 : v);

  const z1: ComplexNum = useMemo(() => {
    const x = Number(a1) || 0;
    const y = Number(b1) || 0;
    return form === 'rect' ? { re: x, im: y } : cFromPolar(x, toRad(y));
  }, [a1, b1, form, angleMode]);

  const z2: ComplexNum = useMemo(() => {
    const x = Number(a2) || 0;
    const y = Number(b2) || 0;
    return form === 'rect' ? { re: x, im: y } : cFromPolar(x, toRad(y));
  }, [a2, b2, form, angleMode]);

  const output = useMemo(() => {
    try {
      if (op === 'roots') {
        const roots = cNthRoots(z1, Number(rootN) || 2);
        return { single: null as ComplexNum | null, roots, error: null as string | null };
      }
      const res =
        op === 'add'
          ? cAdd(z1, z2)
          : op === 'sub'
            ? cSub(z1, z2)
            : op === 'mul'
              ? cMul(z1, z2)
              : op === 'div'
                ? cDiv(z1, z2)
                : cPow(z1, z2);
      return { single: res, roots: [] as ComplexNum[], error: null };
    } catch (err) {
      return { single: null, roots: [], error: err instanceof Error ? err.message : 'Error' };
    }
  }, [z1, z2, op, rootN]);

  const p = Math.min(precision, 6);
  const z1Pol = formatPolar(z1, angleMode, p);
  const resPol = output.single ? formatPolar(output.single, angleMode, p) : null;

  useEffect(() => {
    onContextChange({
      module: 'complex',
      expression: `z₁ = ${formatComplex(z1, p)}, op = ${op}`,
      result: output.single ? formatComplex(output.single, p) : `${output.roots.length} roots`,
      angleMode,
      precision,
    });
  }, [z1, op, output, p, angleMode, precision, onContextChange]);

  const plotPoints = [z1, ...(op !== 'roots' ? [z2] : []), ...(output.single ? [output.single] : output.roots)];
  const maxR = Math.max(2, ...plotPoints.map((pt) => Math.max(Math.abs(pt.re), Math.abs(pt.im)))) * 1.25;
  const cx = 150;
  const cy = 150;
  const scale = 120 / maxR;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-1 rounded-xl bg-[#E5E5EA]/70 dark:bg-[#2C2C2E] text-xs">
          <button
            type="button"
            onClick={() => setForm('rect')}
            className={`px-3 py-1.5 rounded-lg font-medium ${form === 'rect' ? 'bg-white dark:bg-[#1C1C1E] text-[#007AFF]' : 'text-[#6E6E73]'}`}
          >
            Rectangular (a + bi)
          </button>
          <button
            type="button"
            onClick={() => setForm('polar')}
            className={`px-3 py-1.5 rounded-lg font-medium ${form === 'polar' ? 'bg-white dark:bg-[#1C1C1E] text-[#007AFF]' : 'text-[#6E6E73]'}`}
          >
            Polar (r ∠ θ)
          </button>
        </div>
        <span className="text-xs text-[#6E6E73]">Angle unit: {angleMode}</span>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6">
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#007AFF]">z₁</div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="any"
                  value={a1}
                  onChange={(e) => setA1(e.target.value)}
                  className="w-full h-10 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                />
                <span className="font-mono text-sm text-[#6E6E73]">{form === 'rect' ? '+' : '∠'}</span>
                <input
                  type="number"
                  step="any"
                  value={b1}
                  onChange={(e) => setB1(e.target.value)}
                  className="w-full h-10 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                />
                {form === 'rect' && <span className="font-mono text-sm text-[#6E6E73]">i</span>}
              </div>
              <div className="text-xs font-mono text-[#6E6E73] dark:text-[#A1A1A6]">
                {form === 'rect' ? `Polar: ${z1Pol.r} ∠ ${z1Pol.theta}${z1Pol.unit}` : `Rect: ${formatComplex(z1, p)}`} · z̄₁ = {formatComplex(cConj(z1), p)}
              </div>
            </div>

            {op === 'roots' ? (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#6E6E73]">Root degree (n)</div>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={rootN}
                  onChange={(e) => setRootN(e.target.value)}
                  className="w-28 h-10 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                />
              </div>
            ) : (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#248A3D]">z₂</div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="any"
                    value={a2}
                    onChange={(e) => setA2(e.target.value)}
                    className="w-full h-10 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                  />
                  <span className="font-mono text-sm text-[#6E6E73]">{form === 'rect' ? '+' : '∠'}</span>
                  <input
                    type="number"
                    step="any"
                    value={b2}
                    onChange={(e) => setB2(e.target.value)}
                    className="w-full h-10 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                  />
                  {form === 'rect' && <span className="font-mono text-sm text-[#6E6E73]">i</span>}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['add', 'z₁ + z₂'],
                ['sub', 'z₁ − z₂'],
                ['mul', 'z₁ × z₂'],
                ['div', 'z₁ ÷ z₂'],
                ['pow', 'z₁ ^ z₂'],
                ['roots', 'ⁿ√z₁'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setOp(id)}
                className={`px-3.5 py-2 text-xs font-mono font-medium rounded-xl transition-colors ${
                  op === id
                    ? 'bg-[#007AFF] text-white'
                    : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {output.error && <p className="text-sm text-[#D70015]">{output.error}</p>}

          {output.single && resPol && (
            <div className="pt-4 border-t border-[#E5E5EA] dark:border-[#38383A] space-y-3">
              <div className="text-xs text-[#6E6E73]">Result</div>
              <div className="text-2xl font-mono font-semibold num-tabular">{formatComplex(output.single, p)}</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono num-tabular">
                <div className="p-3 rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E]">
                  <div className="text-[#6E6E73] mb-0.5">Modulus |z|</div>
                  <div className="font-semibold text-sm">{resPol.r}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E]">
                  <div className="text-[#6E6E73] mb-0.5">Argument arg(z)</div>
                  <div className="font-semibold text-sm">{resPol.theta}{resPol.unit}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E]">
                  <div className="text-[#6E6E73] mb-0.5">Conjugate z̄</div>
                  <div className="font-semibold text-sm">{formatComplex(cConj(output.single), p)}</div>
                </div>
              </div>
              <div className="text-xs font-mono text-[#6E6E73]">Euler form: {resPol.euler}</div>
            </div>
          )}

          {output.roots.length > 0 && (
            <div className="pt-4 border-t border-[#E5E5EA] dark:border-[#38383A] space-y-2">
              <div className="text-xs text-[#6E6E73]">All {output.roots.length} complex roots of z₁</div>
              <div className="divide-y divide-[#E5E5EA]/70 dark:divide-[#38383A]/70 font-mono text-sm num-tabular">
                {output.roots.map((rt, i) => {
                  const pol = formatPolar(rt, angleMode, p);
                  return (
                    <div key={i} className="py-1.5 flex items-center justify-between gap-4">
                      <span>w{i} = {formatComplex(rt, p)}</span>
                      <span className="text-xs text-[#6E6E73]">{pol.r} ∠ {pol.theta}{pol.unit}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Argand Plane SVG */}
        <div className="space-y-2">
          <div className="text-xs text-[#6E6E73]">Argand diagram (scale ±{formatNum(maxR, 3)})</div>
          <svg viewBox="0 0 300 300" className="w-full aspect-square rounded-xl bg-[#FAFAFC] dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A]">
            <line x1={15} y1={cy} x2={285} y2={cy} stroke="#AEAEB2" strokeWidth={1} />
            <line x1={cx} y1={15} x2={cx} y2={285} stroke="#AEAEB2" strokeWidth={1} />
            <circle cx={cx} cy={cy} r={Math.hypot(z1.re, z1.im) * scale} fill="none" stroke="#007AFF" strokeOpacity={0.18} strokeDasharray="3 3" />
            <text x={278} y={cy - 6} fontSize={10} textAnchor="end" fill="#86868B">Re</text>
            <text x={cx + 6} y={24} fontSize={10} fill="#86868B">Im</text>

            {/* z1 */}
            <line x1={cx} y1={cy} x2={cx + z1.re * scale} y2={cy - z1.im * scale} stroke="#007AFF" strokeWidth={2} />
            <circle cx={cx + z1.re * scale} cy={cy - z1.im * scale} r={4} fill="#007AFF" />

            {/* z2 */}
            {op !== 'roots' && (
              <>
                <line x1={cx} y1={cy} x2={cx + z2.re * scale} y2={cy - z2.im * scale} stroke="#248A3D" strokeWidth={2} />
                <circle cx={cx + z2.re * scale} cy={cy - z2.im * scale} r={4} fill="#248A3D" />
              </>
            )}

            {/* Result */}
            {output.single && (
              <>
                <line x1={cx} y1={cy} x2={cx + output.single.re * scale} y2={cy - output.single.im * scale} stroke="#D70015" strokeWidth={2.2} />
                <circle cx={cx + output.single.re * scale} cy={cy - output.single.im * scale} r={5} fill="#D70015" />
              </>
            )}

            {output.roots.map((rt, i) => (
              <g key={i}>
                <line x1={cx} y1={cy} x2={cx + rt.re * scale} y2={cy - rt.im * scale} stroke="#D70015" strokeWidth={1.6} />
                <circle cx={cx + rt.re * scale} cy={cy - rt.im * scale} r={4} fill="#D70015" />
              </g>
            ))}
          </svg>
        </div>
      </div>
    </div>
  );
}
