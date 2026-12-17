import { useMemo, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import {
  calcAnnuity,
  calcBond,
  calcCompoundInterest,
  calcEffectiveRate,
  calcLoan,
  calcNpvIrr,
  calcPresentValue,
  calcSimpleInterest,
} from '../math/financial.ts';
import { parseNumberList } from '../math/statistics.ts';

type FinMode = 'compound' | 'simple' | 'pv' | 'npv' | 'annuity' | 'loan' | 'ear' | 'bond';

const MODES: Array<{ id: FinMode; label: string }> = [
  { id: 'compound', label: 'Compound / FV' },
  { id: 'loan', label: 'Loan Repayment' },
  { id: 'npv', label: 'NPV & IRR' },
  { id: 'pv', label: 'Present Value' },
  { id: 'annuity', label: 'Annuities' },
  { id: 'bond', label: 'Bond / YTM' },
  { id: 'ear', label: 'Effective Rate' },
  { id: 'simple', label: 'Simple Interest' },
];

export function FinancialView() {
  const [mode, setMode] = useState<FinMode>('compound');
  const [principal, setPrincipal] = useState('10000');
  const [rate, setRate] = useState('6.5');
  const [years, setYears] = useState('10');
  const [freq, setFreq] = useState('12');
  const [contrib, setContrib] = useState('200');
  const [cashFlows, setCashFlows] = useState('-25000, 7000, 8500, 9500, 11000');
  const [annuityDue, setAnnuityDue] = useState(false);
  const [couponRate, setCouponRate] = useState('5');
  const [bondSolve, setBondSolve] = useState<'price' | 'ytm'>('price');
  const [marketPrice, setMarketPrice] = useState('960');

  const result = useMemo(() => {
    try {
      const P = Number(principal);
      const r = Number(rate);
      const t = Number(years);
      const m = Number(freq);
      if (mode === 'simple') return { data: calcSimpleInterest(P, r, t), error: null };
      if (mode === 'compound') return { data: calcCompoundInterest(P, r, t, m, Number(contrib) || 0), error: null };
      if (mode === 'pv') return { data: calcPresentValue(P, r, t, m), error: null };
      if (mode === 'npv') return { data: calcNpvIrr(r, parseNumberList(cashFlows).values), error: null };
      if (mode === 'annuity') return { data: calcAnnuity(P, r, t, m, annuityDue), error: null };
      if (mode === 'loan') return { data: calcLoan(P, r, t, m), error: null };
      if (mode === 'ear') return { data: calcEffectiveRate(r, m), error: null };
      return {
        data: calcBond(P, Number(couponRate), t, r, m, bondSolve === 'ytm' ? Number(marketPrice) : undefined),
        error: null,
      };
    } catch (err) {
      return { data: null, error: err instanceof Error ? err.message : 'Invalid input.' };
    }
  }, [mode, principal, rate, years, freq, contrib, cashFlows, annuityDue, couponRate, bondSolve, marketPrice]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              mode === m.id
                ? 'bg-[#007AFF] text-white'
                : 'bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] text-[#6E6E73] dark:text-[#A1A1A6]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] p-5 sm:p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {mode !== 'npv' && mode !== 'ear' && (
            <label className="space-y-1">
              <span className="text-xs text-[#6E6E73]">
                {mode === 'pv' ? 'Future value' : mode === 'annuity' ? 'Payment per period' : mode === 'bond' ? 'Face value' : 'Principal'}
              </span>
              <input
                type="number"
                step="any"
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                className="w-full h-10 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
              />
            </label>
          )}

          {!(mode === 'bond' && bondSolve === 'ytm') && (
            <label className="space-y-1">
              <span className="text-xs text-[#6E6E73]">
                {mode === 'npv' ? 'Discount rate (% / period)' : mode === 'bond' ? 'Yield to maturity (%)' : 'Annual rate (%)'}
              </span>
              <input
                type="number"
                step="any"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="w-full h-10 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
              />
            </label>
          )}

          {mode !== 'npv' && mode !== 'ear' && (
            <label className="space-y-1">
              <span className="text-xs text-[#6E6E73]">{mode === 'bond' ? 'Years to maturity' : 'Time (years)'}</span>
              <input
                type="number"
                step="any"
                value={years}
                onChange={(e) => setYears(e.target.value)}
                className="w-full h-10 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
              />
            </label>
          )}

          {mode !== 'simple' && mode !== 'npv' && (
            <label className="space-y-1">
              <span className="text-xs text-[#6E6E73]">
                {mode === 'bond' ? 'Coupons / year' : mode === 'loan' || mode === 'annuity' ? 'Payments / year' : 'Compounding / year'}
              </span>
              <select
                value={freq}
                onChange={(e) => setFreq(e.target.value)}
                className="w-full h-10 px-3 text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E]"
              >
                <option value="1">Annual (1)</option>
                <option value="2">Semi-annual (2)</option>
                <option value="4">Quarterly (4)</option>
                <option value="12">Monthly (12)</option>
                <option value="52">Weekly (52)</option>
                <option value="365">Daily (365)</option>
              </select>
            </label>
          )}

          {mode === 'compound' && (
            <label className="space-y-1">
              <span className="text-xs text-[#6E6E73]">Contribution / period</span>
              <input
                type="number"
                step="any"
                value={contrib}
                onChange={(e) => setContrib(e.target.value)}
                className="w-full h-10 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
              />
            </label>
          )}

          {mode === 'annuity' && (
            <label className="flex items-center gap-2 self-end h-10 text-xs font-medium">
              <input type="checkbox" checked={annuityDue} onChange={(e) => setAnnuityDue(e.target.checked)} />
              Annuity due (payment at start of period)
            </label>
          )}

          {mode === 'bond' && (
            <>
              <label className="space-y-1">
                <span className="text-xs text-[#6E6E73]">Coupon rate (%)</span>
                <input
                  type="number"
                  step="any"
                  value={couponRate}
                  onChange={(e) => setCouponRate(e.target.value)}
                  className="w-full h-10 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#6E6E73]">Solve for</span>
                <select
                  value={bondSolve}
                  onChange={(e) => setBondSolve(e.target.value as 'price' | 'ytm')}
                  className="w-full h-10 px-3 text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E]"
                >
                  <option value="price">Fair bond price</option>
                  <option value="ytm">Yield to maturity (from price)</option>
                </select>
              </label>
              {bondSolve === 'ytm' && (
                <label className="space-y-1">
                  <span className="text-xs text-[#6E6E73]">Market price</span>
                  <input
                    type="number"
                    step="any"
                    value={marketPrice}
                    onChange={(e) => setMarketPrice(e.target.value)}
                    className="w-full h-10 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                  />
                </label>
              )}
            </>
          )}

          {mode === 'npv' && (
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs text-[#6E6E73]">Cash flows (t = 0, 1, 2, … comma separated)</span>
              <input
                type="text"
                value={cashFlows}
                onChange={(e) => setCashFlows(e.target.value)}
                className="w-full h-10 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
              />
            </label>
          )}
        </div>

        {result.error && (
          <div className="flex items-center gap-2 text-sm text-[#D70015]"><AlertCircle className="w-4 h-4" />{result.error}</div>
        )}

        {result.data && (
          <div className="pt-5 border-t border-[#E5E5EA] dark:border-[#38383A] space-y-5">
            <div>
              <div className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">{result.data.primaryLabel}</div>
              <div className="text-3xl font-mono font-semibold num-tabular mt-0.5">{result.data.primaryValue}</div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {result.data.metrics.map((m) => (
                <div key={m.label}>
                  <div className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">{m.label}</div>
                  <div className="font-mono text-base font-semibold num-tabular">{m.value}</div>
                </div>
              ))}
            </div>

            {result.data.series && result.data.series.length > 1 && (
              <div className="space-y-1.5">
                <div className="text-xs text-[#6E6E73]">
                  {mode === 'loan' ? 'Remaining loan balance trajectory' : 'Growth trajectory (principal vs interest)'}
                </div>
                <svg viewBox="0 0 600 180" className="w-full h-44 rounded-xl bg-[#FAFAFC] dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A]">
                  {(() => {
                    const s = result.data.series!;
                    const maxV = Math.max(1, ...s.map((pt) => pt.balance));
                    const pad = { l: 20, r: 20, t: 16, b: 26 };
                    const cw = 600 - pad.l - pad.r;
                    const ch = 180 - pad.t - pad.b;
                    const bw = cw / s.length;
                    return (
                      <>
                        {s.map((pt, i) => {
                          const totalH = (pt.balance / maxV) * ch;
                          const prinH = mode === 'compound' ? (pt.principal / maxV) * ch : totalH;
                          return (
                            <g key={pt.label}>
                              <rect
                                x={pad.l + i * bw + 2}
                                y={pad.t + ch - totalH}
                                width={Math.max(4, bw - 4)}
                                height={totalH}
                                rx={3}
                                fill="#007AFF"
                                fillOpacity={mode === 'compound' ? 0.35 : 0.8}
                              />
                              {mode === 'compound' && (
                                <rect
                                  x={pad.l + i * bw + 2}
                                  y={pad.t + ch - prinH}
                                  width={Math.max(4, bw - 4)}
                                  height={prinH}
                                  rx={3}
                                  fill="#007AFF"
                                  fillOpacity={0.9}
                                />
                              )}
                            </g>
                          );
                        })}
                        <text x={pad.l} y={170} fontSize={10} fill="#86868B">{s[0].label}</text>
                        <text x={600 - pad.r} y={170} fontSize={10} textAnchor="end" fill="#86868B">{s[s.length - 1].label}</text>
                      </>
                    );
                  })()}
                </svg>
              </div>
            )}

            <div className="space-y-1 text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
              <div className="font-semibold">Assumptions &amp; conventions</div>
              <ul className="list-disc pl-5 space-y-0.5">
                {result.data.assumptions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
