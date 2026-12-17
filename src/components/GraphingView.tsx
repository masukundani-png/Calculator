import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { compileRealFunction, formatNum } from '../math/decimalEngine.ts';
import { computeDerivative, computeIntegral } from '../math/calculus.ts';
import {
  analyzeGraphFunction,
  findIntersections,
  niceTickStep,
  type KeyPoint,
} from '../math/graphAnalysis.ts';
import type { ActiveContextSnapshot, AngleMode, GraphBounds, GraphFunction } from '../types.ts';

interface GraphingViewProps {
  functions: GraphFunction[];
  onFunctionsChange: (fns: GraphFunction[]) => void;
  angleMode: AngleMode;
  onAngleModeChange: (m: AngleMode) => void;
  isDark: boolean;
  incomingOptions: { showDerivative?: boolean; integral?: [number, number]; seq: number } | null;
  onContextChange: (ctx: ActiveContextSnapshot) => void;
  onAskAi: (prompt: string) => void;
  aiEnabled: boolean;
}

const STROKE_COLORS = ['#007AFF', '#248A3D', '#D97706', '#D70015', '#5856D6', '#00838F'];
const SWATCH_CLASSES = [
  'bg-[#007AFF]',
  'bg-[#248A3D]',
  'bg-[#D97706]',
  'bg-[#D70015]',
  'bg-[#5856D6]',
  'bg-[#00838F]',
];

const DEFAULT_BOUNDS: GraphBounds = { xMin: -6, xMax: 10, yMin: -6, yMax: 10 };

export function GraphingView({
  functions,
  onFunctionsChange,
  angleMode,
  onAngleModeChange,
  isDark,
  incomingOptions,
  onContextChange,
  onAskAi,
  aiEnabled,
}: GraphingViewProps) {
  const [bounds, setBounds] = useState<GraphBounds>(DEFAULT_BOUNDS);
  const [selectedId, setSelectedId] = useState<string>(functions[0]?.id ?? 'f1');
  const [showDerivative, setShowDerivative] = useState(false);
  const [shadeIntegral, setShadeIntegral] = useState(false);
  const [intA, setIntA] = useState('1');
  const [intB, setIntB] = useState('3');
  const [sideTab, setSideTab] = useState<'points' | 'table' | 'bounds'>('points');
  const [hoverScreen, setHoverScreen] = useState<{ x: number; y: number } | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 520 });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; startBounds: GraphBounds }>({
    active: false,
    startX: 0,
    startY: 0,
    startBounds: DEFAULT_BOUNDS,
  });

  useEffect(() => {
    if (!incomingOptions) return;
    if (incomingOptions.showDerivative !== undefined) setShowDerivative(incomingOptions.showDerivative);
    if (incomingOptions.integral) {
      setShadeIntegral(true);
      setIntA(String(incomingOptions.integral[0]));
      setIntB(String(incomingOptions.integral[1]));
    }
    if (functions[0]) setSelectedId(functions[0].id);
  }, [incomingOptions, functions]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const compiled = useMemo(() => {
    return functions.map((fn) => {
      if (!fn.expression.trim()) return { fn, evalFn: null as ((x: number) => number) | null, error: null as string | null };
      try {
        return { fn, evalFn: compileRealFunction(fn.expression, angleMode), error: null };
      } catch (err) {
        return { fn, evalFn: null, error: err instanceof Error ? err.message : 'Invalid expression' };
      }
    });
  }, [functions, angleMode]);

  const activeFn = useMemo(
    () => functions.find((f) => f.id === selectedId) ?? functions.find((f) => f.visible && f.expression.trim()) ?? functions[0],
    [functions, selectedId],
  );

  const derivativeInfo = useMemo(() => {
    if (!showDerivative || !activeFn?.expression.trim()) return null;
    try {
      const d = computeDerivative({ expression: activeFn.expression, order: 1, angleMode: 'RAD' });
      const evalFn = d.symbolicRaw ? compileRealFunction(d.symbolicRaw, angleMode) : null;
      return { text: d.symbolic, evalFn };
    } catch {
      return null;
    }
  }, [showDerivative, activeFn, angleMode]);

  const integralInfo = useMemo(() => {
    if (!shadeIntegral || !activeFn?.expression.trim()) return null;
    const a = Number(intA);
    const b = Number(intB);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    try {
      const r = computeIntegral({ expression: activeFn.expression, lower: a, upper: b, angleMode, precision: 6 });
      return { a, b, value: r.value ?? '', exact: r.exact };
    } catch {
      return null;
    }
  }, [shadeIntegral, activeFn, intA, intB, angleMode]);

  const analysis = useMemo(() => {
    if (!activeFn?.expression.trim()) return { points: [] as KeyPoint[], table: [] as Array<{ x: number; y: number | null }> };
    try {
      const base = analyzeGraphFunction(activeFn.expression, bounds, angleMode);
      const visible = functions.filter((f) => f.visible && f.expression.trim());
      if (visible.length >= 2) {
        const inter = findIntersections(visible[0].expression, visible[1].expression, bounds, angleMode);
        return { points: [...base.points, ...inter], table: base.table };
      }
      return base;
    } catch {
      return { points: [], table: [] };
    }
  }, [activeFn, bounds, angleMode, functions]);

  useEffect(() => {
    const visibleExprs = functions.filter((f) => f.visible && f.expression.trim()).map((f) => f.expression);
    onContextChange({
      module: 'graphing',
      expression: visibleExprs.join('; ') || undefined,
      details: analysis.points.length > 0 ? `Key points: ${analysis.points.slice(0, 6).map((p) => p.label).join(', ')}` : undefined,
      angleMode,
      precision: 6,
    });
  }, [functions, analysis.points, angleMode, onContextChange]);

  // Render Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { width, height } = canvasSize;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const { xMin, xMax, yMin, yMax } = bounds;
    const xSpan = xMax - xMin;
    const ySpan = yMax - yMin;
    const toSx = (x: number) => ((x - xMin) / xSpan) * width;
    const toSy = (y: number) => height - ((y - yMin) / ySpan) * height;

    // Background
    ctx.fillStyle = isDark ? '#18181A' : '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Grid
    const xStep = niceTickStep(xSpan, Math.max(5, Math.floor(width / 90)));
    const yStep = niceTickStep(ySpan, Math.max(4, Math.floor(height / 70)));

    ctx.strokeStyle = isDark ? '#2C2C2E' : '#EFEFF4';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.ceil(xMin / xStep) * xStep; x <= xMax; x += xStep) {
      const sx = Math.round(toSx(x)) + 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
    }
    for (let y = Math.ceil(yMin / yStep) * yStep; y <= yMax; y += yStep) {
      const sy = Math.round(toSy(y)) + 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
    }
    ctx.stroke();

    // Axes
    const axX = toSx(0);
    const axY = toSy(0);
    ctx.strokeStyle = isDark ? '#636366' : '#AEAEB2';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    if (axX >= 0 && axX <= width) {
      ctx.moveTo(axX, 0);
      ctx.lineTo(axX, height);
    }
    if (axY >= 0 && axY <= height) {
      ctx.moveTo(0, axY);
      ctx.lineTo(width, axY);
    }
    ctx.stroke();

    // Tick labels
    ctx.fillStyle = isDark ? '#A1A1A6' : '#6E6E73';
    ctx.font = '11px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const xLabelY = Math.min(height - 18, Math.max(6, axY + 6));
    for (let x = Math.ceil(xMin / xStep) * xStep; x <= xMax; x += xStep) {
      if (Math.abs(x) < xStep * 1e-6) continue;
      ctx.fillText(formatNum(x, 4), toSx(x), xLabelY);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const yLabelX = Math.max(36, Math.min(width - 6, axX - 6));
    for (let y = Math.ceil(yMin / yStep) * yStep; y <= yMax; y += yStep) {
      if (Math.abs(y) < yStep * 1e-6) continue;
      ctx.fillText(formatNum(y, 4), yLabelX, toSy(y));
    }

    // Integral shaded area
    if (shadeIntegral && integralInfo && activeFn) {
      const comp = compiled.find((c) => c.fn.id === activeFn.id);
      if (comp?.evalFn) {
        const a = Math.max(xMin, Math.min(integralInfo.a, integralInfo.b));
        const b = Math.min(xMax, Math.max(integralInfo.a, integralInfo.b));
        if (b > a) {
          const steps = 200;
          ctx.fillStyle = isDark ? 'rgba(10, 132, 255, 0.22)' : 'rgba(0, 122, 255, 0.16)';
          ctx.beginPath();
          ctx.moveTo(toSx(a), toSy(0));
          for (let i = 0; i <= steps; i++) {
            const x = a + ((b - a) * i) / steps;
            const y = comp.evalFn(x);
            if (Number.isFinite(y)) {
              const clampedSy = Math.max(-height, Math.min(height * 2, toSy(y)));
              ctx.lineTo(toSx(x), clampedSy);
            }
          }
          ctx.lineTo(toSx(b), toSy(0));
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    const drawCurve = (evalFn: (x: number) => number, color: string, lineWidth: number, dashed = false) => {
      const samples = Math.min(1800, Math.max(600, width * 2));
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.setLineDash(dashed ? [6, 5] : []);
      ctx.beginPath();
      let penDown = false;
      let prevSy = 0;
      for (let i = 0; i <= samples; i++) {
        const x = xMin + (xSpan * i) / samples;
        const y = evalFn(x);
        if (!Number.isFinite(y)) {
          penDown = false;
          continue;
        }
        const sy = toSy(y);
        if (Math.abs(sy) > height * 4) {
          penDown = false;
          continue;
        }
        if (penDown && Math.abs(sy - prevSy) > height * 0.85) {
          penDown = false;
        }
        const sx = (i / samples) * width;
        if (!penDown) {
          ctx.moveTo(sx, sy);
          penDown = true;
        } else {
          ctx.lineTo(sx, sy);
        }
        prevSy = sy;
      }
      ctx.stroke();
      ctx.setLineDash([]);
    };

    // Plot functions
    for (const item of compiled) {
      if (!item.fn.visible || !item.evalFn) continue;
      const color = STROKE_COLORS[item.fn.colorIndex % STROKE_COLORS.length];
      drawCurve(item.evalFn, color, item.fn.id === activeFn?.id ? 2.4 : 1.8);
    }

    // Plot derivative
    if (derivativeInfo?.evalFn) {
      drawCurve(derivativeInfo.evalFn, isDark ? '#FF9F0A' : '#FF9500', 1.6, true);
    }

    // Key point markers
    for (const pt of analysis.points) {
      const sx = toSx(pt.x);
      const sy = toSy(pt.y);
      if (sx < -6 || sx > width + 6 || sy < -6 || sy > height + 6) continue;
      ctx.beginPath();
      ctx.arc(sx, sy, 4, 0, Math.PI * 2);
      ctx.fillStyle = pt.kind === 'intersection' ? '#5856D6' : pt.kind === 'root' ? '#007AFF' : '#248A3D';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = isDark ? '#18181A' : '#FFFFFF';
      ctx.stroke();
    }

    // Crosshair
    if (hoverScreen && !dragRef.current.active) {
      const { x: hx } = hoverScreen;
      const mathX = xMin + (hx / width) * xSpan;
      ctx.strokeStyle = isDark ? 'rgba(245,245,247,0.22)' : 'rgba(29,29,31,0.18)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(hx, 0);
      ctx.lineTo(hx, height);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const item of compiled) {
        if (!item.fn.visible || !item.evalFn) continue;
        const y = item.evalFn(mathX);
        if (!Number.isFinite(y)) continue;
        const sy = toSy(y);
        if (sy < 0 || sy > height) continue;
        ctx.beginPath();
        ctx.arc(hx, sy, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = STROKE_COLORS[item.fn.colorIndex % STROKE_COLORS.length];
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = isDark ? '#18181A' : '#FFFFFF';
        ctx.stroke();
      }
    }
  }, [bounds, canvasSize, compiled, isDark, activeFn, derivativeInfo, shadeIntegral, integralInfo, analysis.points, hoverScreen]);

  const zoom = (factor: number, centerX = (bounds.xMin + bounds.xMax) / 2, centerY = (bounds.yMin + bounds.yMax) / 2) => {
    const newXSpan = Math.max(1e-4, Math.min(1e7, (bounds.xMax - bounds.xMin) * factor));
    const newYSpan = Math.max(1e-4, Math.min(1e7, (bounds.yMax - bounds.yMin) * factor));
    const rx = (centerX - bounds.xMin) / (bounds.xMax - bounds.xMin);
    const ry = (centerY - bounds.yMin) / (bounds.yMax - bounds.yMin);
    setBounds({
      xMin: centerX - rx * newXSpan,
      xMax: centerX + (1 - rx) * newXSpan,
      yMin: centerY - ry * newYSpan,
      yMax: centerY + (1 - ry) * newYSpan,
    });
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = bounds.xMin + ((e.clientX - rect.left) / rect.width) * (bounds.xMax - bounds.xMin);
    const my = bounds.yMax - ((e.clientY - rect.top) / rect.height) * (bounds.yMax - bounds.yMin);
    zoom(e.deltaY > 0 ? 1.16 : 0.86, mx, my);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { active: true, startX: e.clientX, startY: e.clientY, startBounds: bounds };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setHoverScreen({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    if (!dragRef.current.active) return;
    const dx = ((e.clientX - dragRef.current.startX) / rect.width) * (dragRef.current.startBounds.xMax - dragRef.current.startBounds.xMin);
    const dy = ((e.clientY - dragRef.current.startY) / rect.height) * (dragRef.current.startBounds.yMax - dragRef.current.startBounds.yMin);
    setBounds({
      xMin: dragRef.current.startBounds.xMin - dx,
      xMax: dragRef.current.startBounds.xMax - dx,
      yMin: dragRef.current.startBounds.yMin + dy,
      yMax: dragRef.current.startBounds.yMax + dy,
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const hoverMathX = hoverScreen
    ? bounds.xMin + (hoverScreen.x / canvasSize.width) * (bounds.xMax - bounds.xMin)
    : null;

  const updateFn = (id: string, patch: Partial<GraphFunction>) => {
    onFunctionsChange(functions.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const addFn = () => {
    if (functions.length >= 6) return;
    const id = `f${Date.now()}`;
    onFunctionsChange([
      ...functions,
      { id, expression: '', colorIndex: functions.length % STROKE_COLORS.length, visible: true },
    ]);
    setSelectedId(id);
  };

  const removeFn = (id: string) => {
    if (functions.length <= 1) {
      updateFn(id, { expression: '' });
      return;
    }
    const next = functions.filter((f) => f.id !== id);
    onFunctionsChange(next);
    if (selectedId === id && next[0]) setSelectedId(next[0].id);
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] overflow-hidden grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)] min-h-[580px]">
      {/* Left Controls */}
      <div className="border-b lg:border-b-0 lg:border-r border-[#E5E5EA] dark:border-[#38383A] flex flex-col">
        <div className="p-4 border-b border-[#E5E5EA] dark:border-[#38383A] flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Functions</h2>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-[#E5E5EA]/70 dark:bg-[#2C2C2E] p-0.5">
              {(['RAD', 'DEG'] as AngleMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onAngleModeChange(m)}
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-md ${
                    angleMode === m ? 'bg-white dark:bg-[#1C1C1E] text-[#007AFF]' : 'text-[#6E6E73]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={addFn}
              disabled={functions.length >= 6}
              aria-label="Add function"
              className="p-1.5 rounded-lg bg-[#007AFF]/10 text-[#007AFF] hover:bg-[#007AFF]/20 disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="divide-y divide-[#E5E5EA]/70 dark:divide-[#38383A]/70">
          {compiled.map(({ fn, error }, idx) => (
            <div
              key={fn.id}
              onClick={() => setSelectedId(fn.id)}
              className={`px-3.5 py-2.5 space-y-1 transition-colors cursor-pointer ${
                fn.id === activeFn?.id ? 'bg-[#007AFF]/5 dark:bg-[#0A84FF]/10' : ''
              }`}
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateFn(fn.id, { visible: !fn.visible });
                  }}
                  aria-label={`Toggle f${idx + 1} visibility`}
                  className="flex items-center gap-1.5 shrink-0 text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]"
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${SWATCH_CLASSES[fn.colorIndex % SWATCH_CLASSES.length]} ${fn.visible ? '' : 'opacity-30'}`} />
                  {fn.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                <span className="font-mono text-xs text-[#6E6E73] shrink-0">f{idx + 1}(x)=</span>
                <input
                  type="text"
                  value={fn.expression}
                  onChange={(e) => updateFn(fn.id, { expression: e.target.value })}
                  placeholder="sin(x)"
                  className="flex-1 min-w-0 bg-transparent font-mono text-sm text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeFn(fn.id);
                  }}
                  aria-label={`Remove f${idx + 1}`}
                  className="p-1 text-[#6E6E73] hover:text-[#D70015]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              {error && <div className="text-[11px] text-[#D70015] dark:text-[#FF453A] pl-6">{error}</div>}
            </div>
          ))}
        </div>

        {/* Calculus Overlays */}
        <div className="p-3.5 border-t border-b border-[#E5E5EA] dark:border-[#38383A] space-y-2.5 text-xs bg-[#FAFAFC] dark:bg-[#18181A]">
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">Overlay derivative f&apos;(x)</span>
            <input
              type="checkbox"
              checked={showDerivative}
              onChange={(e) => setShowDerivative(e.target.checked)}
            />
          </label>
          {derivativeInfo && (
            <div className="font-mono text-[11px] text-[#D97706] truncate">f&apos;(x) = {derivativeInfo.text}</div>
          )}

          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">Shade definite integral</span>
            <input
              type="checkbox"
              checked={shadeIntegral}
              onChange={(e) => setShadeIntegral(e.target.checked)}
            />
          </label>
          {shadeIntegral && (
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="any"
                value={intA}
                onChange={(e) => setIntA(e.target.value)}
                aria-label="Integral lower bound"
                className="w-20 h-8 px-2 font-mono text-xs rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E]"
              />
              <span className="text-[#6E6E73]">to</span>
              <input
                type="number"
                step="any"
                value={intB}
                onChange={(e) => setIntB(e.target.value)}
                aria-label="Integral upper bound"
                className="w-20 h-8 px-2 font-mono text-xs rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E]"
              />
              {integralInfo && (
                <span className="font-mono text-[11px] text-[#007AFF] truncate num-tabular">
                  = {integralInfo.exact ?? integralInfo.value}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Points / Table / Bounds Tabs */}
        <div className="p-2 border-b border-[#E5E5EA] dark:border-[#38383A] grid grid-cols-3 gap-1">
          {(
            [
              { id: 'points', label: 'Key Points' },
              { id: 'table', label: 'Table' },
              { id: 'bounds', label: 'Axes' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSideTab(t.id)}
              className={`py-1 text-xs font-medium rounded-lg ${
                sideTab === t.id
                  ? 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7]'
                  : 'text-[#6E6E73] dark:text-[#A1A1A6]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 text-xs space-y-1.5 max-h-64 lg:max-h-none">
          {sideTab === 'points' &&
            (analysis.points.length === 0 ? (
              <p className="text-[#6E6E73]">No roots or extrema detected in current view.</p>
            ) : (
              analysis.points.map((pt, i) => (
                <div key={i} className="flex items-center justify-between py-1 border-b border-[#E5E5EA]/50 dark:border-[#38383A]/50 last:border-0 font-mono num-tabular">
                  <span>{pt.label}</span>
                </div>
              ))
            ))}

          {sideTab === 'table' && (
            <table className="w-full font-mono text-xs num-tabular">
              <thead>
                <tr className="text-left text-[#6E6E73] border-b border-[#E5E5EA] dark:border-[#38383A]">
                  <th className="py-1 font-medium">x</th>
                  <th className="py-1 font-medium text-right">f(x)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5EA]/50 dark:divide-[#38383A]/50">
                {analysis.table.map((row, i) => (
                  <tr key={i}>
                    <td className="py-1">{formatNum(row.x, 4)}</td>
                    <td className="py-1 text-right">{row.y !== null ? formatNum(row.y, 5) : 'undef'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {sideTab === 'bounds' && (
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { key: 'xMin', label: 'X min' },
                  { key: 'xMax', label: 'X max' },
                  { key: 'yMin', label: 'Y min' },
                  { key: 'yMax', label: 'Y max' },
                ] as const
              ).map((b) => (
                <label key={b.key} className="space-y-1">
                  <span className="text-[#6E6E73]">{b.label}</span>
                  <input
                    type="number"
                    step="any"
                    value={Number(bounds[b.key].toFixed(3))}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) setBounds((prev) => ({ ...prev, [b.key]: v }));
                    }}
                    className="w-full h-8 px-2 font-mono rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426]"
                  />
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Canvas Stage */}
      <div ref={containerRef} className="relative min-h-[420px] lg:min-h-[580px] select-none overflow-hidden">
        <canvas
          ref={canvasRef}
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            dragRef.current.active = false;
            setHoverScreen(null);
          }}
          className="w-full h-full block cursor-crosshair touch-none"
        />

        {/* HUD Controls */}
        <div className="absolute top-3 right-3 flex items-center gap-1 p-1 rounded-xl bg-white/90 dark:bg-[#1C1C1E]/90 border border-[#E5E5EA] dark:border-[#38383A]">
          <button
            type="button"
            onClick={() => zoom(0.72)}
            aria-label="Zoom in"
            className="p-2 rounded-lg hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => zoom(1.38)}
            aria-label="Zoom out"
            className="p-2 rounded-lg hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setBounds(DEFAULT_BOUNDS)}
            aria-label="Reset view"
            className="p-2 rounded-lg hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          {aiEnabled && activeFn?.expression.trim() && (
            <button
              type="button"
              onClick={() =>
                onAskAi(
                  `Interpret the graph of f(x) = ${activeFn.expression}. Mention its key features (roots, intercepts, extrema, and end behavior).`,
                )
              }
              aria-label="Interpret graph with AI"
              className="p-2 rounded-lg text-[#007AFF] hover:bg-[#007AFF]/10"
            >
              <Sparkles className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Trace Readout */}
        {hoverMathX !== null && (
          <div className="absolute bottom-3 left-3 px-3 py-2 rounded-xl bg-white/92 dark:bg-[#1C1C1E]/92 border border-[#E5E5EA] dark:border-[#38383A] font-mono text-xs num-tabular space-y-0.5 pointer-events-none">
            <div className="text-[#6E6E73] dark:text-[#A1A1A6]">x = {formatNum(hoverMathX, 4)}</div>
            {compiled.map(({ fn, evalFn }, idx) => {
              if (!fn.visible || !evalFn) return null;
              const y = evalFn(hoverMathX);
              return (
                <div key={fn.id} className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${SWATCH_CLASSES[fn.colorIndex % SWATCH_CLASSES.length]}`} />
                  <span>f{idx + 1}(x) = {Number.isFinite(y) ? formatNum(y, 5) : 'undef'}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
