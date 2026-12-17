import { useEffect, useState } from 'react';
import { AlertCircle, Check, Copy, LineChart, Sparkles } from 'lucide-react';
import {
  runAlgebraOperation,
  solveLinearSystem,
  type AlgebraResult,
} from '../math/algebra.ts';
import { MathTex } from './MathTex.tsx';
import { copyToClipboard } from '../utils/clipboard.ts';
import type { ActiveContextSnapshot, AngleMode } from '../types.ts';

interface AlgebraViewProps {
  angleMode: AngleMode;
  precision: number;
  incomingExpression: { text: string; seq: number } | null;
  onRecordHistory: (entry: { expression: string; result: string; calculationType: string }) => void;
  onPlotExpression: (expr: string) => void;
  onSendToCalculator: (expr: string) => void;
  onContextChange: (ctx: ActiveContextSnapshot) => void;
  onAskAi: (prompt: string) => void;
  aiEnabled: boolean;
}

type AlgTab = 'solve' | 'simplify' | 'expand' | 'factor' | 'substitute' | 'system';

const TABS: Array<{ id: AlgTab; label: string; placeholder: string; example: string }> = [
  { id: 'solve', label: 'Solve', placeholder: 'x^2 - 5x + 6 = 0', example: 'x^2 - 5x + 6 = 0' },
  { id: 'factor', label: 'Factor', placeholder: 'x^3 - 6x^2 + 11x - 6', example: 'x^2 - 5x + 6' },
  { id: 'expand', label: 'Expand', placeholder: '(x - 2)*(x + 3)^2', example: '(2x - 1)*(x + 4)' },
  { id: 'simplify', label: 'Simplify', placeholder: '2*(x + 3) + 4*x - 5', example: '(3x + 6)/3 + 2x' },
  { id: 'substitute', label: 'Substitute', placeholder: '3x^2 - 2x + 7', example: '3x^2 - 2x + 7' },
  { id: 'system', label: 'Linear System', placeholder: '', example: '' },
];

export function AlgebraView({
  angleMode,
  precision,
  incomingExpression,
  onRecordHistory,
  onPlotExpression,
  onSendToCalculator,
  onContextChange,
  onAskAi,
  aiEnabled,
}: AlgebraViewProps) {
  const [tab, setTab] = useState<AlgTab>('solve');
  const [expr, setExpr] = useState('x^2 - 5x + 6 = 0');
  const [subVar, setSubVar] = useState('x');
  const [subVal, setSubVal] = useState('4');
  const [result, setResult] = useState<AlgebraResult | null>(() =>
    runAlgebraOperation({ operation: 'solve', expression: 'x^2 - 5x + 6 = 0', angleMode: 'RAD', precision: 8 }),
  );
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [sysSize, setSysSize] = useState<2 | 3>(2);
  const [mat, setMat] = useState<string[][]>([
    ['2', '3', '1'],
    ['4', '-1', '2'],
    ['1', '2', '-1'],
  ]);
  const [rhs, setRhs] = useState<string[]>(['8', '2', '3']);
  const [sysResult, setSysResult] = useState<ReturnType<typeof solveLinearSystem> | null>(null);

  useEffect(() => {
    if (!incomingExpression) return;
    setTab('solve');
    setExpr(incomingExpression.text);
  }, [incomingExpression]);

  useEffect(() => {
    onContextChange({
      module: 'algebra',
      expression: tab === 'system' ? `${sysSize}×${sysSize} linear system` : expr,
      result: tab === 'system' ? sysResult?.solution?.map((s) => `${s.variable}=${s.value}`).join(', ') : result?.output,
      angleMode,
      precision,
    });
  }, [tab, sysSize, expr, result, sysResult, angleMode, precision, onContextChange]);

  const handleRun = (overrideOp?: AlgTab, overrideExpr?: string) => {
    const activeTab = overrideOp ?? tab;
    const activeExpr = overrideExpr ?? expr;
    setError(null);
    if (activeTab === 'system') {
      try {
        const m = mat.slice(0, sysSize).map((row) => row.slice(0, sysSize).map((v) => Number(v || 0)));
        const b = rhs.slice(0, sysSize).map((v) => Number(v || 0));
        if (m.flat().some(Number.isNaN) || b.some(Number.isNaN)) {
          setError('Enter valid numbers for all matrix entries.');
          return;
        }
        const res = solveLinearSystem(m, b, precision);
        setSysResult(res);
        if (res.solution) {
          onRecordHistory({
            expression: `${sysSize}×${sysSize} linear system`,
            result: res.solution.map((s) => `${s.variable} = ${s.exact ?? s.value}`).join(', '),
            calculationType: 'algebra',
          });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to solve system.');
      }
      return;
    }

    try {
      const res = runAlgebraOperation({
        operation: activeTab,
        expression: activeExpr,
        variable: subVar,
        substituteValue: subVal,
        angleMode,
        precision,
      });
      setResult(res);
      onRecordHistory({
        expression: `${activeTab}(${activeExpr})`,
        result: res.output,
        calculationType: 'algebra',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process expression.');
      setResult(null);
    }
  };

  const activeMeta = TABS.find((t) => t.id === tab) ?? TABS[0];
  const varNames = ['x', 'y', 'z'];

  return (
    <div className="space-y-4">
      <div className="inline-flex flex-wrap items-center p-1 rounded-xl bg-[#E5E5EA]/70 dark:bg-[#2C2C2E] gap-0.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setError(null);
              if (t.example && t.id !== tab) {
                setExpr(t.example);
              }
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-white dark:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] p-5 sm:p-6 space-y-5">
        {tab === 'system' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Simultaneous Linear Equations</h2>
              <div className="inline-flex rounded-lg bg-[#E5E5EA]/70 dark:bg-[#2C2C2E] p-0.5">
                {([2, 3] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setSysSize(sz)}
                    className={`px-3 py-1 text-xs font-medium rounded-md ${
                      sysSize === sz ? 'bg-white dark:bg-[#1C1C1E] text-[#007AFF]' : 'text-[#6E6E73]'
                    }`}
                  >
                    {sz}×{sz}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 overflow-x-auto">
              {Array.from({ length: sysSize }, (_, r) => (
                <div key={r} className="flex items-center gap-2 min-w-max">
                  {Array.from({ length: sysSize }, (_, c) => (
                    <div key={c} className="flex items-center gap-1.5">
                      <input
                        type="number"
                        step="any"
                        value={mat[r][c]}
                        onChange={(e) => {
                          const next = mat.map((row) => [...row]);
                          next[r][c] = e.target.value;
                          setMat(next);
                        }}
                        className="w-20 h-10 px-2.5 text-center font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                      />
                      <span className="font-mono text-sm text-[#6E6E73] dark:text-[#A1A1A6]">
                        {varNames[c]}
                        {c < sysSize - 1 ? ' +' : ''}
                      </span>
                    </div>
                  ))}
                  <span className="font-mono text-sm px-1">=</span>
                  <input
                    type="number"
                    step="any"
                    value={rhs[r]}
                    onChange={(e) => {
                      const next = [...rhs];
                      next[r] = e.target.value;
                      setRhs(next);
                    }}
                    className="w-20 h-10 px-2.5 text-center font-mono text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleRun('system')}
              className="h-10 px-5 text-sm font-semibold rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white"
            >
              Solve system
            </button>

            {error && (
              <div className="flex items-center gap-2 text-sm text-[#D70015] dark:text-[#FF453A]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            {sysResult && (
              <div className="pt-4 border-t border-[#E5E5EA] dark:border-[#38383A] space-y-4">
                <div className="flex items-center justify-between text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                  <span>
                    {sysResult.status === 'unique'
                      ? 'Unique solution'
                      : sysResult.status === 'inconsistent'
                        ? 'No solution (inconsistent)'
                        : 'Infinitely many solutions (dependent)'}
                  </span>
                  <span className="font-mono num-tabular">det(A) = {sysResult.determinant}</span>
                </div>
                {sysResult.solution && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {sysResult.solution.map((s) => (
                      <div key={s.variable} className="p-3.5 rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E]">
                        <div className="text-xs font-mono text-[#6E6E73] dark:text-[#A1A1A6]">{s.variable}</div>
                        <div className="text-xl font-mono font-semibold num-tabular mt-0.5">
                          {s.exact ?? s.value}
                        </div>
                        {s.exact && (
                          <div className="text-xs font-mono text-[#6E6E73] dark:text-[#A1A1A6] num-tabular">
                            ≈ {s.value}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <ol className="list-decimal pl-5 space-y-1 text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                  {sysResult.steps.map((st, i) => (
                    <li key={i}>{st}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        ) : (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleRun();
              }}
              className="space-y-3"
            >
              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">
                {tab === 'solve' ? 'Equation (in x)' : 'Expression'}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={expr}
                  onChange={(e) => setExpr(e.target.value)}
                  placeholder={activeMeta.placeholder}
                  className="flex-1 h-11 px-4 font-mono text-base rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                />
                <button
                  type="submit"
                  className="h-11 px-6 text-sm font-semibold rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white whitespace-nowrap shrink-0"
                >
                  {activeMeta.label}
                </button>
              </div>

              {tab === 'substitute' && (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#6E6E73]">Variable</span>
                    <input
                      type="text"
                      value={subVar}
                      onChange={(e) => setSubVar(e.target.value)}
                      className="w-16 h-9 px-2.5 text-center font-mono text-sm rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                    />
                  </div>
                  <span className="font-mono">=</span>
                  <input
                    type="text"
                    value={subVal}
                    onChange={(e) => setSubVal(e.target.value)}
                    placeholder="Value"
                    className="w-36 h-9 px-3 font-mono text-sm rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                <span>Examples:</span>
                {tab === 'solve' &&
                  ['x^2 - 5x + 6 = 0', 'x^2 + 2x + 5 = 0', 'x^3 - 6x^2 + 11x - 6 = 0', 'cos(x) = x'].map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => {
                        setExpr(ex);
                        handleRun('solve', ex);
                      }}
                      className="font-mono hover:text-[#007AFF] dark:hover:text-[#0A84FF] underline underline-offset-2"
                    >
                      {ex}
                    </button>
                  ))}
                {tab === 'factor' &&
                  ['x^2 - 9', 'x^3 - 6x^2 + 11x - 6', '2x^2 + 5x - 3'].map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => {
                        setExpr(ex);
                        handleRun('factor', ex);
                      }}
                      className="font-mono hover:text-[#007AFF] underline underline-offset-2"
                    >
                      {ex}
                    </button>
                  ))}
                {tab === 'expand' &&
                  ['(x + 2)^3', '(2x - 1)*(x + 4)'].map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => {
                        setExpr(ex);
                        handleRun('expand', ex);
                      }}
                      className="font-mono hover:text-[#007AFF] underline underline-offset-2"
                    >
                      {ex}
                    </button>
                  ))}
              </div>
            </form>

            {error && (
              <div className="flex items-center gap-2 text-sm text-[#D70015] dark:text-[#FF453A]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            {result && (
              <div className="pt-5 border-t border-[#E5E5EA] dark:border-[#38383A] space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                      <span>{result.isSymbolic ? 'Symbolic / exact' : 'Numerical approximation'}</span>
                      {result.classification && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{result.classification}</span>
                        </>
                      )}
                    </div>
                    <div className="text-xl sm:text-2xl font-mono font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] num-tabular">
                      {result.latex ? <MathTex latex={result.latex} /> : result.output}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        if (await copyToClipboard(result.output)) {
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1200);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E5E5EA] dark:border-[#38383A] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-[#248A3D]" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    {result.plotExpression && (
                      <button
                        type="button"
                        onClick={() => onPlotExpression(result.plotExpression!)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E5E5EA] dark:border-[#38383A] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
                      >
                        <LineChart className="w-3.5 h-3.5" />
                        Plot
                      </button>
                    )}
                    {aiEnabled && (
                      <button
                        type="button"
                        onClick={() =>
                          onAskAi(`Explain the step-by-step ${result.operation} solution for ${result.input}. The engine output is: ${result.output}.`)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-[#007AFF] dark:text-[#0A84FF] hover:bg-[#007AFF]/10"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Explain
                      </button>
                    )}
                  </div>
                </div>

                {result.roots && result.roots.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {result.roots.map((r) => (
                      <div
                        key={r.label}
                        className="p-3.5 rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E] flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-mono text-[#6E6E73] dark:text-[#A1A1A6]">
                            {r.label} · {r.isComplex ? 'Complex' : 'Real'}
                          </div>
                          <div className="text-lg font-mono font-semibold num-tabular">
                            {r.exact ?? r.value}
                          </div>
                          {r.exact && (
                            <div className="text-xs font-mono text-[#6E6E73] dark:text-[#A1A1A6]">≈ {r.value}</div>
                          )}
                        </div>
                        {!r.isComplex && (
                          <button
                            type="button"
                            onClick={() => onSendToCalculator(r.value)}
                            className="text-xs font-medium text-[#007AFF] dark:text-[#0A84FF] hover:underline whitespace-nowrap"
                          >
                            Use
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {result.metadata && result.metadata.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-3 gap-x-6 pt-1">
                    {result.metadata.map((m) => (
                      <div key={m.label}>
                        <div className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">{m.label}</div>
                        <div className="text-sm font-mono font-medium num-tabular">{m.value}</div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1A6]">
                    Solution steps
                  </h3>
                  <ol className="list-decimal pl-5 space-y-1 text-sm text-[#1D1D1F] dark:text-[#E5E5EA]">
                    {result.steps.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ol>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
