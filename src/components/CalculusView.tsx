import { useEffect, useState } from 'react';
import { AlertCircle, LineChart, Sparkles } from 'lucide-react';
import {
  analyzeCriticalPoints,
  computeDerivative,
  computeIntegral,
  computeLimit,
  type CriticalAnalysis,
  type DerivativeResult,
  type IntegralResult,
  type LimitResult,
} from '../math/calculus.ts';
import { MathTex } from './MathTex.tsx';
import type { ActiveContextSnapshot, AngleMode } from '../types.ts';

interface CalculusViewProps {
  angleMode: AngleMode;
  precision: number;
  incomingExpression: { text: string; seq: number } | null;
  onRecordHistory: (entry: { expression: string; result: string; calculationType: string }) => void;
  onPlotExpression: (expr: string, extra?: { showDerivative?: boolean; integral?: [number, number] }) => void;
  onContextChange: (ctx: ActiveContextSnapshot) => void;
  onAskAi: (prompt: string) => void;
  aiEnabled: boolean;
}

type CalcTab = 'derivative' | 'integral' | 'limit' | 'analysis';

export function CalculusView({
  angleMode,
  precision,
  incomingExpression,
  onRecordHistory,
  onPlotExpression,
  onContextChange,
  onAskAi,
  aiEnabled,
}: CalculusViewProps) {
  const [tab, setTab] = useState<CalcTab>('derivative');
  const [expr, setExpr] = useState('3x^3 + 2x^2 - 5x + 7');
  const [order, setOrder] = useState(1);
  const [evalAt, setEvalAt] = useState('');
  const [lower, setLower] = useState('0');
  const [upper, setUpper] = useState('2');
  const [indefinite, setIndefinite] = useState(false);
  const [limitPt, setLimitPt] = useState('0');
  const [rangeMin, setRangeMin] = useState('-5');
  const [rangeMax, setRangeMax] = useState('5');

  const [derivRes, setDerivRes] = useState<DerivativeResult | null>(() =>
    computeDerivative({ expression: '3x^3 + 2x^2 - 5x + 7', order: 1, precision: 8 }),
  );
  const [intRes, setIntRes] = useState<IntegralResult | null>(null);
  const [limRes, setLimRes] = useState<LimitResult | null>(null);
  const [critRes, setCritRes] = useState<CriticalAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!incomingExpression) return;
    setExpr(incomingExpression.text);
  }, [incomingExpression]);

  useEffect(() => {
    const out =
      tab === 'derivative'
        ? derivRes?.symbolic
        : tab === 'integral'
          ? intRes?.value ?? intRes?.antiderivative
          : tab === 'limit'
            ? limRes?.twoSided
            : undefined;
    onContextChange({
      module: 'calculus',
      expression: `${tab}: ${expr}`,
      result: out,
      angleMode: 'RAD',
      precision,
    });
  }, [tab, expr, derivRes, intRes, limRes, precision, onContextChange]);

  const handleCompute = (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    try {
      if (tab === 'derivative') {
        const atNum = evalAt.trim() !== '' ? Number(evalAt) : undefined;
        if (atNum !== undefined && !Number.isFinite(atNum)) {
          setError('Evaluation point must be a finite number.');
          return;
        }
        const r = computeDerivative({ expression: expr, order, evaluateAt: atNum, angleMode: 'RAD', precision });
        setDerivRes(r);
        onRecordHistory({
          expression: `d${order > 1 ? `^${order}` : ''}/dx${order > 1 ? `^${order}` : ''}(${expr})`,
          result: r.symbolic,
          calculationType: 'calculus',
        });
      } else if (tab === 'integral') {
        const r = computeIntegral({
          expression: expr,
          lower: indefinite ? undefined : Number(lower),
          upper: indefinite ? undefined : Number(upper),
          angleMode: 'RAD',
          precision,
        });
        setIntRes(r);
        onRecordHistory({
          expression: indefinite ? `∫(${expr}) dx` : `∫[${lower},${upper}](${expr}) dx`,
          result: r.value !== undefined ? (r.exact ? `${r.exact} (${r.value})` : r.value) : r.antiderivative ?? '',
          calculationType: 'calculus',
        });
      } else if (tab === 'limit') {
        const pt = Number(limitPt);
        if (!Number.isFinite(pt)) {
          setError('Limit point must be a finite number.');
          return;
        }
        const r = computeLimit({ expression: expr, point: pt, angleMode: 'RAD', precision });
        setLimRes(r);
        onRecordHistory({
          expression: `lim(x→${pt}) ${expr}`,
          result: r.twoSided,
          calculationType: 'calculus',
        });
      } else {
        const lo = Number(rangeMin);
        const hi = Number(rangeMax);
        if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) {
          setError('Enter a valid interval with min < max.');
          return;
        }
        setCritRes(analyzeCriticalPoints(expr, lo, hi, 'RAD', Math.min(precision, 6)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Calculation failed.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-1 rounded-xl bg-[#E5E5EA]/70 dark:bg-[#2C2C2E] gap-0.5">
          {(
            [
              { id: 'derivative', label: 'Derivatives' },
              { id: 'integral', label: 'Integrals' },
              { id: 'limit', label: 'Limits' },
              { id: 'analysis', label: 'Critical Points' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white dark:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-[#6E6E73] dark:text-[#A1A1A6]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
          Trigonometric calculus uses radians{angleMode !== 'RAD' ? ` (calculator set to ${angleMode})` : ''}
        </span>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] p-5 sm:p-6 space-y-5">
        <form onSubmit={handleCompute} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">Function f(x)</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={expr}
                onChange={(e) => setExpr(e.target.value)}
                placeholder="3x^3 + 2x^2 - 5x + 7"
                className="flex-1 h-11 px-4 font-mono text-base rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
              />
              <button
                type="submit"
                className="h-11 px-6 text-sm font-semibold rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white whitespace-nowrap shrink-0"
              >
                Compute
              </button>
            </div>
          </div>

          {tab === 'derivative' && (
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <label className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">Order</label>
                <select
                  value={order}
                  onChange={(e) => setOrder(Number(e.target.value))}
                  className="h-9 px-3 text-sm rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E]"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? "1st (f')" : n === 2 ? "2nd (f'')" : n === 3 ? "3rd (f''')" : `${n}th`}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">Evaluate at x =</label>
                <input
                  type="text"
                  value={evalAt}
                  onChange={(e) => setEvalAt(e.target.value)}
                  placeholder="optional"
                  className="w-28 h-9 px-3 font-mono text-sm rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                />
              </div>
            </div>
          )}

          {tab === 'integral' && (
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={indefinite}
                  onChange={(e) => setIndefinite(e.target.checked)}
                  className="rounded border-[#E5E5EA]"
                />
                Indefinite antiderivative
              </label>
              {!indefinite && (
                <>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-[#6E6E73]">Lower a</label>
                    <input
                      type="number"
                      step="any"
                      value={lower}
                      onChange={(e) => setLower(e.target.value)}
                      className="w-24 h-9 px-3 font-mono text-sm rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-[#6E6E73]">Upper b</label>
                    <input
                      type="number"
                      step="any"
                      value={upper}
                      onChange={(e) => setUpper(e.target.value)}
                      className="w-24 h-9 px-3 font-mono text-sm rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'limit' && (
            <div className="flex items-center gap-2">
              <label className="text-xs text-[#6E6E73]">As x →</label>
              <input
                type="number"
                step="any"
                value={limitPt}
                onChange={(e) => setLimitPt(e.target.value)}
                className="w-28 h-9 px-3 font-mono text-sm rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
              />
              <button
                type="button"
                onClick={() => {
                  setExpr('sin(x)/x');
                  setLimitPt('0');
                }}
                className="text-xs font-mono text-[#007AFF] underline underline-offset-2 ml-2"
              >
                Try sin(x)/x → 0
              </button>
            </div>
          )}

          {tab === 'analysis' && (
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <label className="text-xs text-[#6E6E73]">Interval min</label>
                <input
                  type="number"
                  step="any"
                  value={rangeMin}
                  onChange={(e) => setRangeMin(e.target.value)}
                  className="w-24 h-9 px-3 font-mono text-sm rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-[#6E6E73]">max</label>
                <input
                  type="number"
                  step="any"
                  value={rangeMax}
                  onChange={(e) => setRangeMax(e.target.value)}
                  className="w-24 h-9 px-3 font-mono text-sm rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                />
              </div>
            </div>
          )}
        </form>

        {error && (
          <div className="flex items-center gap-2 text-sm text-[#D70015] dark:text-[#FF453A]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {tab === 'derivative' && derivRes && (
          <div className="pt-5 border-t border-[#E5E5EA] dark:border-[#38383A] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                  {derivRes.isSymbolic ? 'Symbolic exact derivative' : 'Numerical finite-difference approximation'}
                </div>
                <div className="text-2xl font-mono font-semibold mt-1">
                  {derivRes.latex ? <MathTex latex={`f^{${derivRes.order === 1 ? "'" : `(${derivRes.order})`}}(x) = ${derivRes.latex}`} /> : derivRes.symbolic}
                </div>
                {derivRes.evaluatedAt && (
                  <div className="text-sm font-mono text-[#007AFF] dark:text-[#0A84FF] mt-1 num-tabular">
                    At x = {derivRes.evaluatedAt.x}: {derivRes.evaluatedAt.exact ? `${derivRes.evaluatedAt.exact} ≈ ` : ''}
                    {derivRes.evaluatedAt.value}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onPlotExpression(derivRes.expression, { showDerivative: true })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E5E5EA] dark:border-[#38383A] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
                >
                  <LineChart className="w-3.5 h-3.5" />
                  Plot with f&apos;(x)
                </button>
                {aiEnabled && (
                  <button
                    type="button"
                    onClick={() => onAskAi(`Differentiate ${derivRes.expression} step by step (order ${derivRes.order}).`)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-[#007AFF] hover:bg-[#007AFF]/10"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Explain
                  </button>
                )}
              </div>
            </div>
            {derivRes.allOrders.length > 1 && (
              <div className="divide-y divide-[#E5E5EA]/70 dark:divide-[#38383A]/70">
                {derivRes.allOrders.map((o) => (
                  <div key={o.order} className="py-2 flex items-center justify-between gap-4 text-sm">
                    <span className="text-xs text-[#6E6E73]">Order {o.order}</span>
                    <span className="font-mono">{o.latex ? <MathTex latex={o.latex} /> : o.expression}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'integral' && intRes && (
          <div className="pt-5 border-t border-[#E5E5EA] dark:border-[#38383A] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                  {intRes.isSymbolic ? 'Symbolic exact result' : 'Numerical approximation (adaptive Simpson)'}
                </div>
                {intRes.value !== undefined ? (
                  <div className="text-2xl font-mono font-semibold mt-1 num-tabular">
                    {intRes.exact ? `${intRes.exact} ≈ ${intRes.value}` : intRes.value}
                  </div>
                ) : (
                  <div className="text-2xl font-mono font-semibold mt-1">
                    {intRes.antiderivativeLatex ? <MathTex latex={intRes.antiderivativeLatex} /> : intRes.antiderivative}
                  </div>
                )}
                {intRes.value !== undefined && intRes.antiderivative && (
                  <div className="text-xs font-mono text-[#6E6E73] dark:text-[#A1A1A6] mt-1">
                    Antiderivative: F(x) = {intRes.antiderivative}
                  </div>
                )}
              </div>
              {intRes.lower !== undefined && intRes.upper !== undefined && (
                <button
                  type="button"
                  onClick={() => onPlotExpression(intRes.expression, { integral: [intRes.lower!, intRes.upper!] })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E5E5EA] dark:border-[#38383A] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
                >
                  <LineChart className="w-3.5 h-3.5" />
                  Shade area
                </button>
              )}
            </div>
            <ol className="list-decimal pl-5 space-y-1 text-sm text-[#1D1D1F] dark:text-[#E5E5EA]">
              {intRes.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>
        )}

        {tab === 'limit' && limRes && (
          <div className="pt-5 border-t border-[#E5E5EA] dark:border-[#38383A] space-y-4">
            <div>
              <div className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">Numerical limit approximation</div>
              <div className="text-2xl font-mono font-semibold mt-1 num-tabular">{limRes.twoSided}</div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E]">
                <div className="text-xs text-[#6E6E73]">Left-hand (x → {limRes.point}⁻)</div>
                <div className="font-mono font-semibold num-tabular">{limRes.leftLimit}</div>
              </div>
              <div className="p-3 rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E]">
                <div className="text-xs text-[#6E6E73]">Right-hand (x → {limRes.point}⁺)</div>
                <div className="font-mono font-semibold num-tabular">{limRes.rightLimit}</div>
              </div>
            </div>
          </div>
        )}

        {tab === 'analysis' && critRes && (
          <div className="pt-5 border-t border-[#E5E5EA] dark:border-[#38383A] grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-xs font-semibold text-[#6E6E73] mb-2">Critical points (f&apos;(x) = 0, numerical)</h3>
              {critRes.criticalPoints.length === 0 ? (
                <p className="text-sm text-[#6E6E73]">None found in this interval.</p>
              ) : (
                <div className="divide-y divide-[#E5E5EA]/70 dark:divide-[#38383A]/70">
                  {critRes.criticalPoints.map((p, i) => (
                    <div key={i} className="py-2 flex items-center justify-between text-sm">
                      <span className="font-mono num-tabular">({p.x}, {p.y})</span>
                      <span className="text-xs text-[#6E6E73]">{p.kind}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <h3 className="text-xs font-semibold text-[#6E6E73] mb-2">Inflection points (f&apos;&apos;(x) = 0, numerical)</h3>
              {critRes.inflectionPoints.length === 0 ? (
                <p className="text-sm text-[#6E6E73]">None found in this interval.</p>
              ) : (
                <div className="divide-y divide-[#E5E5EA]/70 dark:divide-[#38383A]/70">
                  {critRes.inflectionPoints.map((p, i) => (
                    <div key={i} className="py-2 font-mono text-sm num-tabular">
                      ({p.x}, {p.y})
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
