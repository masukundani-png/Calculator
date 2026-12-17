import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, LineChart, Sparkles } from 'lucide-react';
import {
  chiSquareGoodnessOfFit,
  computeDescriptiveStats,
  correlationTest,
  evaluateDistribution,
  independentTTest,
  multipleLinearRegression,
  oneSampleTTest,
  pairedTTest,
  parseNumberList,
  simpleLinearRegression,
  type DistributionName,
  type HypothesisTestResult,
} from '../math/statistics.ts';
import { formatNum } from '../math/decimalEngine.ts';
import type { ActiveContextSnapshot, AngleMode } from '../types.ts';

interface StatisticsViewProps {
  precision: number;
  angleMode: AngleMode;
  onPlotExpression: (expr: string) => void;
  onContextChange: (ctx: ActiveContextSnapshot) => void;
  onAskAi: (prompt: string) => void;
  aiEnabled: boolean;
}

type StatsTab = 'descriptive' | 'distributions' | 'tests' | 'regression';

const DIST_META: Record<DistributionName, { label: string; params: Array<{ key: string; label: string; def: number }> }> = {
  normal: { label: 'Normal', params: [{ key: 'mean', label: 'Mean (μ)', def: 0 }, { key: 'sd', label: 'SD (σ)', def: 1 }] },
  standard_normal: { label: 'Standard Normal (Z)', params: [] },
  binomial: { label: 'Binomial', params: [{ key: 'n', label: 'Trials (n)', def: 10 }, { key: 'p', label: 'Prob (p)', def: 0.5 }] },
  poisson: { label: 'Poisson', params: [{ key: 'lambda', label: 'Rate (λ)', def: 4 }] },
  uniform: { label: 'Uniform', params: [{ key: 'a', label: 'Min (a)', def: 0 }, { key: 'b', label: 'Max (b)', def: 10 }] },
  exponential: { label: 'Exponential', params: [{ key: 'lambda', label: 'Rate (λ)', def: 0.5 }] },
  t: { label: "Student's t", params: [{ key: 'df', label: 'df', def: 12 }] },
  chi_square: { label: 'Chi-square (χ²)', params: [{ key: 'df', label: 'df', def: 5 }] },
  f: { label: 'F-distribution', params: [{ key: 'd1', label: 'df₁', def: 5 }, { key: 'd2', label: 'df₂', def: 12 }] },
};

export function StatisticsView({
  precision,
  angleMode,
  onPlotExpression,
  onContextChange,
  onAskAi,
  aiEnabled,
}: StatisticsViewProps) {
  const [tab, setTab] = useState<StatsTab>('descriptive');
  const p = Math.min(precision, 6);

  // Descriptive
  const [rawData, setRawData] = useState('12, 15, 18, 22, 22, 24, 27, 29, 31, 35, 38');
  const [isSample, setIsSample] = useState(true);
  const [pctRank, setPctRank] = useState(90);

  const desc = useMemo(() => {
    const parsed = parseNumberList(rawData);
    if (parsed.values.length === 0) return { stats: null, invalid: parsed.invalid };
    return { stats: computeDescriptiveStats(parsed.values, isSample, pctRank), invalid: parsed.invalid };
  }, [rawData, isSample, pctRank]);

  // Distributions
  const [distName, setDistName] = useState<DistributionName>('normal');
  const [distParams, setDistParams] = useState<Record<string, number>>({ mean: 0, sd: 1, n: 10, p: 0.5, lambda: 4, a: 0, b: 10, df: 10, d1: 5, d2: 12 });
  const [distX, setDistX] = useState('1.96');
  const [distP, setDistP] = useState('0.95');

  const distOut = useMemo(() => {
    try {
      const xv = Number(distX);
      const pv = distP.trim() !== '' ? Number(distP) : undefined;
      if (!Number.isFinite(xv)) return { data: null, error: 'Enter a valid numeric x.' };
      return {
        data: evaluateDistribution(distName, xv, distParams, pv !== undefined && pv > 0 && pv < 1 ? pv : undefined),
        error: null,
      };
    } catch (err) {
      return { data: null, error: err instanceof Error ? err.message : 'Invalid parameters.' };
    }
  }, [distName, distParams, distX, distP]);

  // Hypothesis Tests
  const [testKind, setTestKind] = useState<'one_t' | 'ind_t' | 'paired_t' | 'chi2' | 'corr'>('one_t');
  const [sampleA, setSampleA] = useState('102, 98, 105, 101, 99, 108, 104, 100');
  const [sampleB, setSampleB] = useState('95, 97, 94, 99, 96, 98, 93, 97');
  const [mu0, setMu0] = useState('100');
  const [alpha, setAlpha] = useState('0.05');
  const [tail, setTail] = useState<'two' | 'left' | 'right'>('two');
  const [testResult, setTestResult] = useState<{ data: HypothesisTestResult | null; error: string | null }>({ data: null, error: null });

  // Regression
  const [regMode, setRegMode] = useState<'simple' | 'multiple'>('simple');
  const [regCsv, setRegCsv] = useState('1, 2.1\n2, 3.9\n3, 6.2\n4, 7.8\n5, 10.3\n6, 12.0');
  const [predictX, setPredictX] = useState('7');
  const [multiCsv, setMultiCsv] = useState('1, 2, 7.1\n2, 1, 6.9\n3, 3, 14.2\n4, 2, 15.8\n5, 4, 22.9\n6, 3, 24.1');

  const simpleReg = useMemo(() => {
    try {
      const pairs = regCsv
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => line.split(/[\s,;]+/).map(Number))
        .filter((arr) => arr.length >= 2 && Number.isFinite(arr[0]) && Number.isFinite(arr[1]))
        .map(([x, y]) => ({ x, y }));
      if (pairs.length < 2) return { data: null, error: 'Enter at least 2 x, y pairs (one per line).' };
      return { data: simpleLinearRegression(pairs), error: null };
    } catch (err) {
      return { data: null, error: err instanceof Error ? err.message : 'Regression failed.' };
    }
  }, [regCsv]);

  const multiReg = useMemo(() => {
    if (regMode !== 'multiple') return { data: null, error: null };
    try {
      const rows = multiCsv
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => l.split(/[\s,;]+/).map(Number));
      return { data: multipleLinearRegression(rows), error: null };
    } catch (err) {
      return { data: null, error: err instanceof Error ? err.message : 'Multiple regression failed.' };
    }
  }, [regMode, multiCsv]);

  useEffect(() => {
    onContextChange({
      module: 'statistics',
      expression:
        tab === 'descriptive' && desc.stats
          ? `n=${desc.stats.count}, mean=${formatNum(desc.stats.mean, 4)}, SD=${formatNum(desc.stats.stdDev, 4)}`
          : tab === 'distributions'
            ? `${DIST_META[distName].label}(x=${distX})`
            : tab === 'tests' && testResult.data
              ? `${testResult.data.testName}: ${testResult.data.statisticLabel}=${formatNum(testResult.data.statistic, 4)}, p=${formatNum(testResult.data.pValue, 5)}`
              : tab === 'regression' && simpleReg.data
                ? `y = ${formatNum(simpleReg.data.slope, 4)}x + ${formatNum(simpleReg.data.intercept, 4)}, R²=${formatNum(simpleReg.data.r2, 4)}`
                : undefined,
      angleMode,
      precision,
    });
  }, [tab, desc.stats, distName, distX, testResult.data, simpleReg.data, angleMode, precision, onContextChange]);

  const runTest = () => {
    try {
      const a = parseNumberList(sampleA).values;
      const b = parseNumberList(sampleB).values;
      const al = Number(alpha);
      if (!Number.isFinite(al) || al <= 0 || al >= 1) throw new Error('Alpha must be between 0 and 1.');
      let res: HypothesisTestResult;
      if (testKind === 'one_t') res = oneSampleTTest(a, Number(mu0), al, tail);
      else if (testKind === 'ind_t') res = independentTTest(a, b, al, false);
      else if (testKind === 'paired_t') res = pairedTTest(a, b, al);
      else if (testKind === 'chi2') res = chiSquareGoodnessOfFit(a, b, al);
      else res = correlationTest(a, b, al);
      setTestResult({ data: res, error: null });
    } catch (err) {
      setTestResult({ data: null, error: err instanceof Error ? err.message : 'Test failed.' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#E5E5EA]/70 dark:bg-[#2C2C2E] gap-0.5">
        {(
          [
            { id: 'descriptive', label: 'Descriptive' },
            { id: 'distributions', label: 'Distributions' },
            { id: 'tests', label: 'Statistical Tests' },
            { id: 'regression', label: 'Regression' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap ${
              tab === t.id
                ? 'bg-white dark:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                : 'text-[#6E6E73] dark:text-[#A1A1A6]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] p-5 sm:p-6 space-y-6">
        {tab === 'descriptive' && (
          <>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">
                  Dataset (comma, space, or newline separated)
                </label>
                <div className="flex items-center gap-3">
                  <div className="inline-flex rounded-lg bg-[#E5E5EA]/70 dark:bg-[#2C2C2E] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setIsSample(true)}
                      className={`px-2.5 py-1 rounded-md font-medium ${isSample ? 'bg-white dark:bg-[#1C1C1E] text-[#007AFF]' : 'text-[#6E6E73]'}`}
                    >
                      Sample (n−1)
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsSample(false)}
                      className={`px-2.5 py-1 rounded-md font-medium ${!isSample ? 'bg-white dark:bg-[#1C1C1E] text-[#007AFF]' : 'text-[#6E6E73]'}`}
                    >
                      Population (n)
                    </button>
                  </div>
                  <label className="flex items-center gap-1.5 text-xs text-[#6E6E73]">
                    P
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={pctRank}
                      onChange={(e) => setPctRank(Number(e.target.value))}
                      className="w-14 h-7 px-2 font-mono rounded-md border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                    />
                  </label>
                </div>
              </div>
              <textarea
                rows={3}
                value={rawData}
                onChange={(e) => setRawData(e.target.value)}
                className="w-full p-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
              />
              {desc.invalid.length > 0 && (
                <p className="text-xs text-[#D70015] dark:text-[#FF453A]">
                  Ignored non-numeric tokens: {desc.invalid.slice(0, 6).join(', ')}
                </p>
              )}
            </div>

            {desc.stats && (
              <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-6 pt-4 border-t border-[#E5E5EA] dark:border-[#38383A]">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-4 gap-x-5">
                  {[
                    ['Count (n)', String(desc.stats.count)],
                    ['Mean (x̄)', formatNum(desc.stats.mean, p)],
                    ['Median', formatNum(desc.stats.median, p)],
                    ['Mode', desc.stats.modes.length > 0 ? desc.stats.modes.map((m) => formatNum(m, p)).join(', ') : 'None'],
                    [isSample ? 'Std dev (s)' : 'Std dev (σ)', formatNum(desc.stats.stdDev, p)],
                    [isSample ? 'Variance (s²)' : 'Variance (σ²)', formatNum(desc.stats.variance, p)],
                    ['Std error', formatNum(desc.stats.sem, p)],
                    ['CV (%)', desc.stats.cv !== null ? `${formatNum(desc.stats.cv, 4)}%` : 'N/A'],
                    ['Min', formatNum(desc.stats.min, p)],
                    ['Q1 (25%)', formatNum(desc.stats.q1, p)],
                    ['Q3 (75%)', formatNum(desc.stats.q3, p)],
                    ['Max', formatNum(desc.stats.max, p)],
                    ['Range', formatNum(desc.stats.range, p)],
                    ['IQR', formatNum(desc.stats.iqr, p)],
                    [`P${desc.stats.percentileRank}`, formatNum(desc.stats.customPercentile, p)],
                    ['Sum (Σx)', formatNum(desc.stats.sum, p)],
                  ].map(([label, val]) => (
                    <div key={label}>
                      <div className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">{label}</div>
                      <div className="font-mono text-base font-semibold num-tabular">{val}</div>
                    </div>
                  ))}
                </div>

                {/* SVG Histogram */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#6E6E73]">
                    <span>Distribution histogram</span>
                    {aiEnabled && (
                      <button
                        type="button"
                        onClick={() =>
                          onAskAi(
                            `Interpret these descriptive statistics: n=${desc.stats!.count}, mean=${formatNum(desc.stats!.mean, 4)}, median=${formatNum(desc.stats!.median, 4)}, SD=${formatNum(desc.stats!.stdDev, 4)}, IQR=${formatNum(desc.stats!.iqr, 4)}.`,
                          )
                        }
                        className="inline-flex items-center gap-1 text-[#007AFF] hover:underline"
                      >
                        <Sparkles className="w-3 h-3" /> Interpret
                      </button>
                    )}
                  </div>
                  <svg viewBox="0 0 300 180" className="w-full h-44 rounded-xl bg-[#FAFAFC] dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A]">
                    {(() => {
                      const maxC = Math.max(1, ...desc.stats.bins.map((b) => b.count));
                      const padL = 24;
                      const padR = 12;
                      const padT = 16;
                      const padB = 26;
                      const cw = 300 - padL - padR;
                      const ch = 180 - padT - padB;
                      const bw = cw / desc.stats.bins.length;
                      const minV = desc.stats.bins[0].start;
                      const span = Math.max(1e-9, desc.stats.bins[desc.stats.bins.length - 1].end - minV);
                      const meanX = padL + ((desc.stats.mean - minV) / span) * cw;
                      return (
                        <>
                          {desc.stats.bins.map((b, i) => {
                            const h = (b.count / maxC) * ch;
                            return (
                              <rect
                                key={i}
                                x={padL + i * bw + 1.5}
                                y={padT + ch - h}
                                width={Math.max(2, bw - 3)}
                                height={h}
                                rx={3}
                                fill="#007AFF"
                                fillOpacity={0.78}
                              />
                            );
                          })}
                          <line x1={meanX} y1={padT} x2={meanX} y2={padT + ch} stroke="#D70015" strokeWidth={1.5} strokeDasharray="4 3" />
                          <text x={padL} y={170} fontSize={10} fill="#86868B">{formatNum(minV, 3)}</text>
                          <text x={300 - padR} y={170} fontSize={10} textAnchor="end" fill="#86868B">
                            {formatNum(minV + span, 3)}
                          </text>
                        </>
                      );
                    })()}
                  </svg>
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'distributions' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="text-xs text-[#6E6E73]">Distribution</span>
                <select
                  value={distName}
                  onChange={(e) => {
                    const next = e.target.value as DistributionName;
                    setDistName(next);
                    if (next === 'binomial' || next === 'poisson') setDistX('3');
                    else if (next === 'chi_square' || next === 'f' || next === 'exponential') setDistX('2');
                    else setDistX('0');
                  }}
                  className="w-full h-10 px-3 text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E]"
                >
                  {(Object.keys(DIST_META) as DistributionName[]).map((k) => (
                    <option key={k} value={k}>{DIST_META[k].label}</option>
                  ))}
                </select>
              </label>

              {DIST_META[distName].params.map((pm) => (
                <label key={pm.key} className="space-y-1">
                  <span className="text-xs text-[#6E6E73]">{pm.label}</span>
                  <input
                    type="number"
                    step="any"
                    value={distParams[pm.key] ?? pm.def}
                    onChange={(e) => setDistParams((prev) => ({ ...prev, [pm.key]: Number(e.target.value) }))}
                    className="w-full h-10 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                  />
                </label>
              ))}

              <label className="space-y-1">
                <span className="text-xs text-[#6E6E73]">Value x</span>
                <input
                  type="number"
                  step="any"
                  value={distX}
                  onChange={(e) => setDistX(e.target.value)}
                  className="w-full h-10 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                />
              </label>
              {distName !== 'binomial' && distName !== 'poisson' && (
                <label className="space-y-1">
                  <span className="text-xs text-[#6E6E73]">Quantile p (0–1)</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0.001}
                    max={0.999}
                    value={distP}
                    onChange={(e) => setDistP(e.target.value)}
                    className="w-full h-10 px-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                  />
                </label>
              )}
            </div>

            {distOut.error && (
              <div className="flex items-center gap-2 text-sm text-[#D70015]"><AlertCircle className="w-4 h-4" />{distOut.error}</div>
            )}

            {distOut.data && (
              <div className="space-y-5 pt-4 border-t border-[#E5E5EA] dark:border-[#38383A]">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                  {[
                    [distOut.data.discrete ? 'PMF P(X = x)' : 'PDF f(x)', formatNum(distOut.data.pdfOrPmf, 6)],
                    ['CDF P(X ≤ x)', formatNum(distOut.data.cdf, 6)],
                    ['Upper P(X > x)', formatNum(distOut.data.upperTail, 6)],
                    ['Mean (μ)', distOut.data.mean !== null ? formatNum(distOut.data.mean, 5) : 'Undefined'],
                    ['Variance (σ²)', distOut.data.variance !== null ? formatNum(distOut.data.variance, 5) : 'Undefined'],
                    ...(distOut.data.quantile !== undefined ? [[`Inverse CDF (${distP})`, formatNum(distOut.data.quantile, 5)]] : []),
                  ].map(([l, v]) => (
                    <div key={l}>
                      <div className="text-xs text-[#6E6E73]">{l}</div>
                      <div className="font-mono text-base font-semibold num-tabular">{v}</div>
                    </div>
                  ))}
                </div>

                <svg viewBox="0 0 600 200" className="w-full h-52 rounded-xl bg-[#FAFAFC] dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A]">
                  {(() => {
                    const pts = distOut.data.curve;
                    if (pts.length === 0) return null;
                    const minX = pts[0].x;
                    const maxX = pts[pts.length - 1].x;
                    const maxY = Math.max(1e-6, ...pts.map((pt) => pt.y)) * 1.1;
                    const pad = { l: 28, r: 20, t: 18, b: 28 };
                    const cw = 600 - pad.l - pad.r;
                    const ch = 200 - pad.t - pad.b;
                    const sx = (v: number) => pad.l + ((v - minX) / Math.max(1e-9, maxX - minX)) * cw;
                    const sy = (v: number) => pad.t + ch - (v / maxY) * ch;
                    const xVal = Number(distX);

                    if (distOut.data.discrete) {
                      const bw = Math.max(4, Math.min(28, cw / Math.max(1, pts.length + 2)));
                      return (
                        <>
                          {pts.map((pt) => (
                            <rect
                              key={pt.x}
                              x={sx(pt.x) - bw / 2}
                              y={sy(pt.y)}
                              width={bw}
                              height={Math.max(1, pad.t + ch - sy(pt.y))}
                              rx={2}
                              fill={pt.x <= xVal ? '#007AFF' : '#AEAEB2'}
                              fillOpacity={pt.x <= xVal ? 0.85 : 0.45}
                            />
                          ))}
                          <text x={pad.l} y={190} fontSize={10} fill="#86868B">{formatNum(minX, 3)}</text>
                          <text x={600 - pad.r} y={190} fontSize={10} textAnchor="end" fill="#86868B">{formatNum(maxX, 3)}</text>
                        </>
                      );
                    }

                    const lineD = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${sx(pt.x).toFixed(1)},${sy(pt.y).toFixed(1)}`).join(' ');
                    const shadedPts = pts.filter((pt) => pt.x <= xVal);
                    const areaD =
                      shadedPts.length > 1
                        ? `M${sx(shadedPts[0].x).toFixed(1)},${(pad.t + ch).toFixed(1)} ` +
                          shadedPts.map((pt) => `L${sx(pt.x).toFixed(1)},${sy(pt.y).toFixed(1)}`).join(' ') +
                          ` L${sx(shadedPts[shadedPts.length - 1].x).toFixed(1)},${(pad.t + ch).toFixed(1)} Z`
                        : '';
                    return (
                      <>
                        {areaD && <path d={areaD} fill="#007AFF" fillOpacity={0.22} />}
                        <path d={lineD} fill="none" stroke="#007AFF" strokeWidth={2.2} />
                        {xVal >= minX && xVal <= maxX && (
                          <line x1={sx(xVal)} y1={pad.t} x2={sx(xVal)} y2={pad.t + ch} stroke="#D70015" strokeWidth={1.5} strokeDasharray="4 3" />
                        )}
                        <text x={pad.l} y={190} fontSize={10} fill="#86868B">{formatNum(minX, 3)}</text>
                        <text x={600 - pad.r} y={190} fontSize={10} textAnchor="end" fill="#86868B">{formatNum(maxX, 3)}</text>
                      </>
                    );
                  })()}
                </svg>
              </div>
            )}
          </div>
        )}

        {tab === 'tests' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={testKind}
                onChange={(e) => setTestKind(e.target.value as typeof testKind)}
                className="h-10 px-3 text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E]"
              >
                <option value="one_t">One-sample t-test</option>
                <option value="ind_t">Independent samples t-test (Welch)</option>
                <option value="paired_t">Paired samples t-test</option>
                <option value="chi2">Chi-square goodness-of-fit</option>
                <option value="corr">Correlation significance (Pearson)</option>
              </select>
              <label className="flex items-center gap-1.5 text-xs text-[#6E6E73]">
                α =
                <input
                  type="number"
                  step="0.01"
                  value={alpha}
                  onChange={(e) => setAlpha(e.target.value)}
                  className="w-20 h-9 px-2.5 font-mono rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                />
              </label>
              {testKind === 'one_t' && (
                <>
                  <label className="flex items-center gap-1.5 text-xs text-[#6E6E73]">
                    μ₀ =
                    <input
                      type="number"
                      step="any"
                      value={mu0}
                      onChange={(e) => setMu0(e.target.value)}
                      className="w-24 h-9 px-2.5 font-mono rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                    />
                  </label>
                  <select
                    value={tail}
                    onChange={(e) => setTail(e.target.value as typeof tail)}
                    className="h-9 px-2.5 text-xs rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E]"
                  >
                    <option value="two">Two-sided</option>
                    <option value="left">Left-tailed (&lt;)</option>
                    <option value="right">Right-tailed (&gt;)</option>
                  </select>
                </>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs text-[#6E6E73]">
                  {testKind === 'chi2' ? 'Observed frequencies' : testKind === 'corr' ? 'Variable X' : 'Sample A'}
                </span>
                <textarea
                  rows={2}
                  value={sampleA}
                  onChange={(e) => setSampleA(e.target.value)}
                  className="w-full p-2.5 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                />
              </label>
              {testKind !== 'one_t' && (
                <label className="space-y-1">
                  <span className="text-xs text-[#6E6E73]">
                    {testKind === 'chi2' ? 'Expected frequencies' : testKind === 'corr' ? 'Variable Y' : 'Sample B'}
                  </span>
                  <textarea
                    rows={2}
                    value={sampleB}
                    onChange={(e) => setSampleB(e.target.value)}
                    className="w-full p-2.5 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                  />
                </label>
              )}
            </div>

            <button
              type="button"
              onClick={runTest}
              className="h-10 px-5 text-sm font-semibold rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white"
            >
              Run test
            </button>

            {testResult.error && (
              <div className="flex items-center gap-2 text-sm text-[#D70015]"><AlertCircle className="w-4 h-4" />{testResult.error}</div>
            )}

            {testResult.data && (
              <div className="pt-4 border-t border-[#E5E5EA] dark:border-[#38383A] space-y-4">
                <div className={`inline-flex items-center gap-2 text-sm font-semibold ${testResult.data.rejectNull ? 'text-[#248A3D] dark:text-[#30D158]' : 'text-[#6E6E73] dark:text-[#A1A1A6]'}`}>
                  <CheckCircle2 className="w-4 h-4" />
                  {testResult.data.summary}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <div className="text-xs text-[#6E6E73]">Test statistic ({testResult.data.statisticLabel})</div>
                    <div className="font-mono text-lg font-semibold num-tabular">{formatNum(testResult.data.statistic, 5)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-[#6E6E73]">p-value</div>
                    <div className="font-mono text-lg font-semibold num-tabular">{testResult.data.pValue < 0.0001 ? '< 0.0001' : testResult.data.pValue.toFixed(5)}</div>
                  </div>
                  {testResult.data.df !== undefined && (
                    <div>
                      <div className="text-xs text-[#6E6E73]">Degrees of freedom</div>
                      <div className="font-mono text-lg font-semibold num-tabular">{formatNum(testResult.data.df, 2)}</div>
                    </div>
                  )}
                  {testResult.data.confidenceInterval && (
                    <div>
                      <div className="text-xs text-[#6E6E73]">{Math.round((1 - testResult.data.alpha) * 100)}% CI</div>
                      <div className="font-mono text-sm font-semibold num-tabular">
                        [{formatNum(testResult.data.confidenceInterval[0], 4)}, {formatNum(testResult.data.confidenceInterval[1], 4)}]
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'regression' && (
          <div className="space-y-4">
            <div className="inline-flex rounded-lg bg-[#E5E5EA]/70 dark:bg-[#2C2C2E] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setRegMode('simple')}
                className={`px-3 py-1 rounded-md font-medium ${regMode === 'simple' ? 'bg-white dark:bg-[#1C1C1E] text-[#007AFF]' : 'text-[#6E6E73]'}`}
              >
                Simple linear
              </button>
              <button
                type="button"
                onClick={() => setRegMode('multiple')}
                className={`px-3 py-1 rounded-md font-medium ${regMode === 'multiple' ? 'bg-white dark:bg-[#1C1C1E] text-[#007AFF]' : 'text-[#6E6E73]'}`}
              >
                Multiple linear
              </button>
            </div>

            {regMode === 'simple' ? (
              <div className="space-y-4">
                <label className="block space-y-1">
                  <span className="text-xs text-[#6E6E73]">Pairs (x, y — one row per line)</span>
                  <textarea
                    rows={5}
                    value={regCsv}
                    onChange={(e) => setRegCsv(e.target.value)}
                    className="w-full p-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                  />
                </label>
                {simpleReg.data && (
                  <div className="pt-4 border-t border-[#E5E5EA] dark:border-[#38383A] grid grid-cols-1 xl:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-mono text-lg font-semibold">
                          ŷ = {formatNum(simpleReg.data.slope, 5)}x {simpleReg.data.intercept >= 0 ? '+' : '−'} {formatNum(Math.abs(simpleReg.data.intercept), 5)}
                        </div>
                        <button
                          type="button"
                          onClick={() => onPlotExpression(`${simpleReg.data!.slope}*x + ${simpleReg.data!.intercept}`)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E5E5EA] dark:border-[#38383A]"
                        >
                          <LineChart className="w-3.5 h-3.5" /> Plot
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                          ['r', formatNum(simpleReg.data.r, 5)],
                          ['R²', formatNum(simpleReg.data.r2, 5)],
                          ['Adj R²', formatNum(simpleReg.data.adjR2, 5)],
                          ['Residual SE', formatNum(simpleReg.data.rse, 5)],
                        ].map(([l, v]) => (
                          <div key={l}>
                            <div className="text-xs text-[#6E6E73]">{l}</div>
                            <div className="font-mono font-semibold num-tabular">{v}</div>
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-[#6E6E73]">Predict y at x =</span>
                        <input
                          type="number"
                          step="any"
                          value={predictX}
                          onChange={(e) => setPredictX(e.target.value)}
                          className="w-24 h-8 px-2 font-mono rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                        />
                        <span className="font-mono font-semibold text-[#007AFF]">
                          → ŷ = {Number.isFinite(Number(predictX)) ? formatNum(simpleReg.data.slope * Number(predictX) + simpleReg.data.intercept, 5) : '—'}
                        </span>
                      </div>
                    </div>

                    <svg viewBox="0 0 360 220" className="w-full h-52 rounded-xl bg-[#FAFAFC] dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A]">
                      {(() => {
                        const pts = simpleReg.data.points;
                        const xs = pts.map((pt) => pt.x);
                        const ys = pts.flatMap((pt) => [pt.y, pt.predicted]);
                        const minX = Math.min(...xs);
                        const maxX = Math.max(...xs);
                        const minY = Math.min(...ys);
                        const maxY = Math.max(...ys);
                        const pad = 28;
                        const sx = (v: number) => pad + ((v - minX) / Math.max(1e-9, maxX - minX)) * (360 - pad * 2);
                        const sy = (v: number) => 220 - pad - ((v - minY) / Math.max(1e-9, maxY - minY)) * (220 - pad * 2);
                        const y0 = simpleReg.data.slope * minX + simpleReg.data.intercept;
                        const y1 = simpleReg.data.slope * maxX + simpleReg.data.intercept;
                        return (
                          <>
                            <line x1={sx(minX)} y1={sy(y0)} x2={sx(maxX)} y2={sy(y1)} stroke="#007AFF" strokeWidth={2} />
                            {pts.map((pt, i) => (
                              <g key={i}>
                                <line x1={sx(pt.x)} y1={sy(pt.y)} x2={sx(pt.x)} y2={sy(pt.predicted)} stroke="#D70015" strokeOpacity={0.45} strokeDasharray="3 2" />
                                <circle cx={sx(pt.x)} cy={sy(pt.y)} r={4} className="fill-[#1D1D1F] dark:fill-[#F5F5F7]" />
                              </g>
                            ))}
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <label className="block space-y-1">
                  <span className="text-xs text-[#6E6E73]">Rows of x₁, x₂, …, y (last column is target y)</span>
                  <textarea
                    rows={5}
                    value={multiCsv}
                    onChange={(e) => setMultiCsv(e.target.value)}
                    className="w-full p-3 font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                  />
                </label>
                {multiReg.error && <p className="text-sm text-[#D70015]">{multiReg.error}</p>}
                {multiReg.data && (
                  <div className="pt-4 border-t border-[#E5E5EA] dark:border-[#38383A] space-y-3">
                    <div className="font-mono text-base font-semibold">
                      ŷ = {formatNum(multiReg.data.coefficients[0], 5)}
                      {multiReg.data.coefficients.slice(1).map((c, i) => ` ${c >= 0 ? '+' : '−'} ${formatNum(Math.abs(c), 5)}x${i + 1}`).join('')}
                    </div>
                    <div className="flex flex-wrap gap-6 text-sm font-mono num-tabular">
                      <span>R² = {formatNum(multiReg.data.r2, 5)}</span>
                      <span>Adj R² = {formatNum(multiReg.data.adjR2, 5)}</span>
                      <span>RSE = {formatNum(multiReg.data.rse, 5)}</span>
                      <span>n = {multiReg.data.n}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
