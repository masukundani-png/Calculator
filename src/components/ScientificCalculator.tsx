import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Copy,
  Delete,
  Plus,
  Redo2,
  Search,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  countUnclosedParens,
  evaluateExpression,
  expressionToLatex,
  MathEngineError,
  RESERVED_NAMES,
  type EvalResult,
} from '../math/decimalEngine.ts';
import { CONSTANTS } from '../math/constants.ts';
import { MathTex } from './MathTex.tsx';
import { ProgrammerCalculator } from './ProgrammerCalculator.tsx';
import { ConverterView } from './ConverterView.tsx';
import { copyToClipboard } from '../utils/clipboard.ts';
import type {
  ActiveContextSnapshot,
  AngleMode,
  CalcSubMode,
  NotationMode,
  VariableEntry,
} from '../types.ts';

interface ScientificCalculatorProps {
  angleMode: AngleMode;
  onAngleModeChange: (m: AngleMode) => void;
  precision: number;
  notation: NotationMode;
  onNotationChange: (n: NotationMode) => void;
  incomingExpression: { text: string; seq: number } | null;
  variables: VariableEntry[];
  onSetVariable: (name: string, value: string) => void;
  onDeleteVariable: (name: string) => void;
  onRecordHistory: (entry: { expression: string; result: string; calculationType: string }) => void;
  onSaveExpression: (title: string, expression: string, category: string) => void;
  onContextChange: (ctx: ActiveContextSnapshot) => void;
  onAskAi: (prompt: string) => void;
  onPlotExpression: (expr: string) => void;
  aiEnabled: boolean;
}

interface KeyDef {
  id: string;
  label: string;
  secondLabel?: string;
  hypLabel?: string;
  secondHypLabel?: string;
  insert: string;
  secondInsert?: string;
  hypInsert?: string;
  secondHypInsert?: string;
  kind?: 'sci' | 'mod' | 'nav';
  action?: 'toggle2nd' | 'toggleHyp' | 'cursorLeft' | 'cursorRight' | 'reciprocal' | 'square' | 'cube' | 'power' | 'nthroot' | 'ans';
  aria: string;
}

const SCI_KEYS: KeyDef[] = [
  { id: '2nd', label: '2nd', insert: '', kind: 'mod', action: 'toggle2nd', aria: 'Toggle second functions' },
  { id: 'hyp', label: 'hyp', insert: '', kind: 'mod', action: 'toggleHyp', aria: 'Toggle hyperbolic functions' },
  { id: 'lp', label: '(', insert: '(', aria: 'Open parenthesis' },
  { id: 'rp', label: ')', insert: ')', aria: 'Close parenthesis' },
  { id: 'pct', label: '%', secondLabel: 'mod', insert: '%', secondInsert: ' mod ', aria: 'Percent or modulus' },

  { id: 'sin', label: 'sin', secondLabel: 'sin⁻¹', hypLabel: 'sinh', secondHypLabel: 'sinh⁻¹', insert: 'sin(', secondInsert: 'asin(', hypInsert: 'sinh(', secondHypInsert: 'asinh(', aria: 'Sine' },
  { id: 'cos', label: 'cos', secondLabel: 'cos⁻¹', hypLabel: 'cosh', secondHypLabel: 'cosh⁻¹', insert: 'cos(', secondInsert: 'acos(', hypInsert: 'cosh(', secondHypInsert: 'acosh(', aria: 'Cosine' },
  { id: 'tan', label: 'tan', secondLabel: 'tan⁻¹', hypLabel: 'tanh', secondHypLabel: 'tanh⁻¹', insert: 'tan(', secondInsert: 'atan(', hypInsert: 'tanh(', secondHypInsert: 'atanh(', aria: 'Tangent' },
  { id: 'ln', label: 'ln', secondLabel: 'eˣ', insert: 'ln(', secondInsert: 'exp(', aria: 'Natural logarithm' },
  { id: 'log', label: 'log', secondLabel: '10ˣ', insert: 'log(', secondInsert: '10^(', aria: 'Base-10 logarithm' },

  { id: 'sq', label: 'x²', secondLabel: 'x³', insert: '^2', secondInsert: '^3', action: 'square', aria: 'Square or cube' },
  { id: 'sqrt', label: '√x', secondLabel: '³√x', insert: 'sqrt(', secondInsert: 'cbrt(', aria: 'Square root or cube root' },
  { id: 'pow', label: 'xʸ', secondLabel: 'ʸ√x', insert: '^', secondInsert: 'root(', aria: 'Power or arbitrary root' },
  { id: 'inv', label: '1/x', secondLabel: '2ˣ', insert: '1/(', secondInsert: '2^(', action: 'reciprocal', aria: 'Reciprocal or power of two' },
  { id: 'abs', label: '|x|', secondLabel: 'log₂', insert: 'abs(', secondInsert: 'log2(', aria: 'Absolute value or base-2 log' },

  { id: 'fact', label: 'n!', secondLabel: '⌊x⌋', insert: '!', secondInsert: 'floor(', aria: 'Factorial or floor' },
  { id: 'ncr', label: 'nCr', secondLabel: 'nPr', insert: 'nCr(', secondInsert: 'nPr(', aria: 'Combinations or permutations' },
  { id: 'ee', label: 'EE', secondLabel: '⌈x⌉', insert: 'e', secondInsert: 'ceil(', aria: 'Scientific exponent or ceiling' },
  { id: 'pi', label: 'π', secondLabel: 'φ', insert: 'π', secondInsert: 'φ', aria: 'Pi or golden ratio' },
  { id: 'euler', label: 'e', secondLabel: 'i', insert: 'e', secondInsert: 'i', aria: "Euler's number or imaginary unit" },

  { id: 'left', label: '←', insert: '', kind: 'nav', action: 'cursorLeft', aria: 'Move cursor left' },
  { id: 'right', label: '→', insert: '', kind: 'nav', action: 'cursorRight', aria: 'Move cursor right' },
  { id: 'comma', label: ',', secondLabel: '∞', insert: ', ', secondInsert: '∞', aria: 'Comma or infinity' },
  { id: 'degSym', label: '°', secondLabel: 'round', insert: '°', secondInsert: 'round(', aria: 'Degree symbol or round' },
  { id: 'ans', label: 'Ans', insert: 'Ans', action: 'ans', aria: 'Insert previous answer' },
];

export function ScientificCalculator({
  angleMode,
  onAngleModeChange,
  precision,
  notation,
  onNotationChange,
  incomingExpression,
  variables,
  onSetVariable,
  onDeleteVariable,
  onRecordHistory,
  onSaveExpression,
  onContextChange,
  onAskAi,
  onPlotExpression,
  aiEnabled,
}: ScientificCalculatorProps) {
  const [subMode, setSubMode] = useState<CalcSubMode>('scientific');
  const [expression, setExpression] = useState('');
  const [lastSubmitted, setLastSubmitted] = useState('');
  const [committedResult, setCommittedResult] = useState<EvalResult | null>(null);
  const [ans, setAns] = useState('0');
  const [memory, setMemory] = useState<string>('0');
  const [hasMemory, setHasMemory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSecond, setIsSecond] = useState(false);
  const [isHyp, setIsHyp] = useState(false);
  const [preferExact, setPreferExact] = useState(true);
  const [copied, setCopied] = useState(false);
  const [justEvaluated, setJustEvaluated] = useState(false);
  const [showSciMobile, setShowSciMobile] = useState(true);

  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  const [drawerTab, setDrawerTab] = useState<'none' | 'variables' | 'constants' | 'save'>('none');
  const [newVarName, setNewVarName] = useState('');
  const [newVarVal, setNewVarVal] = useState('');
  const [varError, setVarError] = useState<string | null>(null);
  const [constQuery, setConstQuery] = useState('');
  const [saveTitle, setSaveTitle] = useState('');
  const [saveCategory, setSaveCategory] = useState('General');
  const [savedToast, setSavedToast] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const varMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const v of variables) map[v.name] = v.value;
    return map;
  }, [variables]);

  const pushExpression = useCallback((next: string, resetEvaluated = true) => {
    setExpression((prev) => {
      if (prev === next) return prev;
      setUndoStack((u) => [...u.slice(-39), prev]);
      setRedoStack([]);
      return next;
    });
    setError(null);
    if (resetEvaluated) setJustEvaluated(false);
  }, []);

  useEffect(() => {
    if (!incomingExpression) return;
    setSubMode('scientific');
    pushExpression(incomingExpression.text);
    setCommittedResult(null);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(incomingExpression.text.length, incomingExpression.text.length);
      }
    });
  }, [incomingExpression, pushExpression]);

  const livePreview = useMemo<EvalResult | null>(() => {
    const trimmed = expression.trim();
    if (!trimmed) return null;
    try {
      return evaluateExpression(trimmed, { angleMode, precision, notation, ans, variables: varMap, autoClose: true });
    } catch {
      return null;
    }
  }, [expression, angleMode, precision, notation, ans, varMap]);

  const displayLatex = useMemo(() => {
    const src = expression.trim() || lastSubmitted;
    return src ? expressionToLatex(src) : null;
  }, [expression, lastSubmitted]);

  const unclosedCount = useMemo(() => countUnclosedParens(expression), [expression]);

  const activeResult = justEvaluated ? committedResult : livePreview;

  const formattedPrimaryResult = useMemo(() => {
    if (!activeResult) return '0';
    if (preferExact && activeResult.exactText && notation === 'NORM') {
      return activeResult.exactText;
    }
    return activeResult.formatted;
  }, [activeResult, preferExact, notation]);

  const formattedSecondaryResult = useMemo(() => {
    if (!activeResult) return null;
    if (activeResult.exactText && notation === 'NORM') {
      return preferExact ? `≈ ${activeResult.formatted}` : `Exact: ${activeResult.exactText}`;
    }
    if (activeResult.siPrefix) {
      return `SI prefix: ${activeResult.siPrefix}`;
    }
    return null;
  }, [activeResult, preferExact, notation]);

  useEffect(() => {
    onContextChange({
      module: 'calculator',
      expression: expression.trim() || lastSubmitted || undefined,
      result: activeResult ? formattedPrimaryResult : undefined,
      details: activeResult
        ? `${activeResult.isExact ? 'Exact' : 'Approximate'}${activeResult.exactText ? ` (exact: ${activeResult.exactText}, decimal: ${activeResult.formatted})` : ''}`
        : undefined,
      angleMode,
      precision,
    });
  }, [expression, lastSubmitted, activeResult, formattedPrimaryResult, angleMode, precision, onContextChange]);

  const insertAtCursor = useCallback(
    (snippet: string, isOperatorContinuation = false) => {
      const el = textareaRef.current;
      if (justEvaluated && !expression.trim() && isOperatorContinuation && ans !== '0') {
        const next = `Ans${snippet}`;
        pushExpression(next);
        requestAnimationFrame(() => {
          el?.focus();
          el?.setSelectionRange(next.length, next.length);
        });
        return;
      }
      if (justEvaluated && isOperatorContinuation && committedResult) {
        const next = `Ans${snippet}`;
        pushExpression(next);
        requestAnimationFrame(() => {
          el?.focus();
          el?.setSelectionRange(next.length, next.length);
        });
        return;
      }
      if (justEvaluated && !isOperatorContinuation && /^[0-9.πe(]/.test(snippet)) {
        pushExpression(snippet);
        requestAnimationFrame(() => {
          el?.focus();
          el?.setSelectionRange(snippet.length, snippet.length);
        });
        return;
      }

      const start = el ? el.selectionStart ?? expression.length : expression.length;
      const end = el ? el.selectionEnd ?? expression.length : expression.length;
      const selected = expression.slice(start, end);

      let inserted = snippet;
      let cursorOffset = snippet.length;
      if (selected && snippet === '(') {
        inserted = `(${selected})`;
        cursorOffset = inserted.length;
      } else if (selected && snippet.endsWith('(')) {
        inserted = `${snippet}${selected})`;
        cursorOffset = inserted.length;
      }

      const next = expression.slice(0, start) + inserted + expression.slice(end);
      pushExpression(next);
      requestAnimationFrame(() => {
        if (el) {
          el.focus();
          el.setSelectionRange(start + cursorOffset, start + cursorOffset);
        }
      });
    },
    [ans, committedResult, expression, justEvaluated, pushExpression],
  );

  const handleEvaluate = useCallback(() => {
    const trimmed = expression.trim();
    if (!trimmed) return;
    try {
      const res = evaluateExpression(trimmed, {
        angleMode,
        precision,
        notation,
        ans,
        variables: varMap,
        autoClose: true,
      });
      if (res.assignedVar) {
        onSetVariable(res.assignedVar.name, res.assignedVar.value);
      }
      if (res.decimal && res.decimal.isFinite()) {
        setAns(res.decimal.toString());
      }
      setCommittedResult(res);
      setLastSubmitted(trimmed);
      setJustEvaluated(true);
      setError(null);
      const displayOut = res.exactText && preferExact && notation === 'NORM' ? `${res.exactText} (${res.formatted})` : res.formatted;
      onRecordHistory({
        expression: trimmed,
        result: displayOut,
        calculationType: res.isComplex ? 'complex' : 'scientific',
      });
    } catch (err) {
      setError(err instanceof MathEngineError ? err.message : 'Unable to evaluate expression.');
    }
  }, [angleMode, ans, expression, notation, onRecordHistory, onSetVariable, precision, preferExact, varMap]);

  const handleBackspace = useCallback(() => {
    const el = textareaRef.current;
    const start = el ? el.selectionStart ?? expression.length : expression.length;
    const end = el ? el.selectionEnd ?? expression.length : expression.length;
    if (start !== end) {
      const next = expression.slice(0, start) + expression.slice(end);
      pushExpression(next);
      requestAnimationFrame(() => el?.setSelectionRange(start, start));
      return;
    }
    if (start === 0) return;
    // Remove full function call token like sin( when immediately before cursor
    const before = expression.slice(0, start);
    const fnMatch = before.match(/(asinh|acosh|atanh|sinh|cosh|tanh|asin|acos|atan|sqrt|cbrt|root|log2|floor|ceil|round|sin|cos|tan|log|exp|abs|nCr|nPr|ln|mod)\($/i);
    const delLen = fnMatch ? fnMatch[0].length : before.endsWith('Ans') ? 3 : 1;
    const next = expression.slice(0, start - delLen) + expression.slice(end);
    pushExpression(next);
    requestAnimationFrame(() => el?.setSelectionRange(start - delLen, start - delLen));
  }, [expression, pushExpression]);

  const handleClearEntry = useCallback(() => {
    pushExpression('');
    setCommittedResult(null);
    setError(null);
    textareaRef.current?.focus();
  }, [pushExpression]);

  const handleAllClear = useCallback(() => {
    setExpression('');
    setLastSubmitted('');
    setCommittedResult(null);
    setAns('0');
    setError(null);
    setJustEvaluated(false);
    setUndoStack([]);
    setRedoStack([]);
    textareaRef.current?.focus();
  }, []);

  const handleToggleSign = useCallback(() => {
    const trimmed = expression.trim();
    if (!trimmed) {
      pushExpression('-');
      return;
    }
    if (trimmed.startsWith('-(') && trimmed.endsWith(')')) {
      pushExpression(trimmed.slice(2, -1));
    } else if (/^-[0-9.]+$/.test(trimmed)) {
      pushExpression(trimmed.slice(1));
    } else {
      pushExpression(`-(${trimmed})`);
    }
  }, [expression, pushExpression]);

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const prev = u[u.length - 1];
      setRedoStack((r) => [...r, expression]);
      setExpression(prev);
      setError(null);
      return u.slice(0, -1);
    });
  }, [expression]);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setUndoStack((u) => [...u, expression]);
      setExpression(next);
      setError(null);
      return r.slice(0, -1);
    });
  }, [expression]);

  const handleMemory = (op: 'MC' | 'MR' | 'M+' | 'M-' | 'MS') => {
    if (op === 'MC') {
      setMemory('0');
      setHasMemory(false);
      return;
    }
    if (op === 'MR') {
      insertAtCursor(memory);
      return;
    }
    const current = activeResult?.decimal;
    if (!current || !current.isFinite()) return;
    if (op === 'MS') {
      setMemory(current.toString());
      setHasMemory(true);
    } else if (op === 'M+') {
      const next = current.plus(memory || '0');
      setMemory(next.toString());
      setHasMemory(!next.isZero());
    } else if (op === 'M-') {
      const next = current.constructor ? current.neg().plus(memory || '0') : current;
      setMemory(next.toString());
      setHasMemory(!next.isZero());
    }
  };

  const handleCopyResult = async () => {
    if (!activeResult) return;
    const text = preferExact && activeResult.exactText && notation === 'NORM' ? activeResult.exactText : activeResult.plain;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const handleKeyPress = (k: KeyDef) => {
    if (k.action === 'toggle2nd') {
      setIsSecond((v) => !v);
      return;
    }
    if (k.action === 'toggleHyp') {
      setIsHyp((v) => !v);
      return;
    }
    if (k.action === 'cursorLeft' || k.action === 'cursorRight') {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      const pos = el.selectionStart ?? expression.length;
      const next = k.action === 'cursorLeft' ? Math.max(0, pos - 1) : Math.min(expression.length, pos + 1);
      el.setSelectionRange(next, next);
      return;
    }
    let snippet = k.insert;
    if (isSecond && isHyp && k.secondHypInsert !== undefined) snippet = k.secondHypInsert;
    else if (isHyp && k.hypInsert !== undefined) snippet = k.hypInsert;
    else if (isSecond && k.secondInsert !== undefined) snippet = k.secondInsert;

    const isOpCont = snippet === '^' || snippet === '^2' || snippet === '^3' || snippet === '!' || snippet === '%' || snippet === ' mod ';
    insertAtCursor(snippet, isOpCont);
    if (isSecond) setIsSecond(false);
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleEvaluate();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (e.shiftKey) handleAllClear();
      else handleClearEntry();
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) handleRedo();
      else handleUndo();
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      handleRedo();
    } else if (e.key === 'F9') {
      e.preventDefault();
      handleToggleSign();
    }
  };

  const handleAddVariable = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newVarName.trim();
    if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,19}$/.test(name)) {
      setVarError('Use letters, digits, or underscores starting with a letter.');
      return;
    }
    if (RESERVED_NAMES.has(name.toLowerCase())) {
      setVarError(`"${name}" is a reserved function or constant.`);
      return;
    }
    try {
      const ev = evaluateExpression(newVarVal.trim() || ans, { angleMode, precision, ans, variables: varMap });
      if (!ev.decimal || !ev.decimal.isFinite()) {
        setVarError('Variable value must be a finite real number.');
        return;
      }
      onSetVariable(name, ev.decimal.toString());
      setNewVarName('');
      setNewVarVal('');
      setVarError(null);
    } catch (err) {
      setVarError(err instanceof Error ? err.message : 'Invalid value.');
    }
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const expr = expression.trim() || lastSubmitted;
    if (!expr || !saveTitle.trim()) return;
    onSaveExpression(saveTitle.trim(), expr, saveCategory);
    setSaveTitle('');
    setSavedToast(true);
    setDrawerTab('none');
    setTimeout(() => setSavedToast(false), 1800);
  };

  const filteredConstants = useMemo(() => {
    const q = constQuery.trim().toLowerCase();
    if (!q) return CONSTANTS;
    return CONSTANTS.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q),
    );
  }, [constQuery]);

  return (
    <div className="space-y-4">
      {/* Sub-mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-xl bg-[#E5E5EA]/70 dark:bg-[#2C2C2E]">
          {(
            [
              { id: 'scientific', label: 'Scientific' },
              { id: 'programmer', label: 'Programmer' },
              { id: 'converter', label: 'Unit Converter' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubMode(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                subMode === tab.id
                  ? 'bg-white dark:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                  : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {subMode === 'scientific' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerTab((t) => (t === 'variables' ? 'none' : 'variables'))}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                drawerTab === 'variables'
                  ? 'border-[#007AFF] text-[#007AFF] bg-[#007AFF]/5 dark:border-[#0A84FF] dark:text-[#0A84FF]'
                  : 'border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]'
              }`}
            >
              Variables{variables.length > 0 ? ` (${variables.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab((t) => (t === 'constants' ? 'none' : 'constants'))}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                drawerTab === 'constants'
                  ? 'border-[#007AFF] text-[#007AFF] bg-[#007AFF]/5 dark:border-[#0A84FF] dark:text-[#0A84FF]'
                  : 'border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]'
              }`}
            >
              Constants
            </button>
          </div>
        )}
      </div>

      {subMode === 'programmer' && <ProgrammerCalculator />}
      {subMode === 'converter' && (
        <ConverterView
          precision={precision}
          onSendToCalculator={(val) => {
            setSubMode('scientific');
            pushExpression(val);
          }}
        />
      )}

      {subMode === 'scientific' && (
        <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden">
          {/* Display Surface */}
          <div className="p-5 sm:p-6 border-b border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#18181A]">
            {/* Mode selectors row */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex rounded-lg bg-[#E5E5EA]/70 dark:bg-[#2C2C2E] p-0.5">
                  {(['DEG', 'RAD', 'GRAD'] as AngleMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onAngleModeChange(m)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                        angleMode === m
                          ? 'bg-white dark:bg-[#1C1C1E] text-[#007AFF] dark:text-[#0A84FF]'
                          : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                <div className="inline-flex rounded-lg bg-[#E5E5EA]/70 dark:bg-[#2C2C2E] p-0.5">
                  {(['NORM', 'SCI', 'ENG'] as NotationMode[]).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onNotationChange(n)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                        notation === n
                          ? 'bg-white dark:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7]'
                          : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setPreferExact((v) => !v)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                    preferExact
                      ? 'border-[#007AFF]/40 text-[#007AFF] dark:border-[#0A84FF]/40 dark:text-[#0A84FF] bg-[#007AFF]/5'
                      : 'border-[#E5E5EA] dark:border-[#38383A] text-[#6E6E73] dark:text-[#A1A1A6]'
                  }`}
                  title="Toggle exact fraction/radical output vs decimal"
                >
                  {preferExact ? 'Exact' : 'Decimal'}
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs text-[#6E6E73] dark:text-[#A1A1A6] num-tabular">
                <span>Precision {precision}</span>
                {ans !== '0' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => insertAtCursor('Ans')}
                      className="font-mono hover:text-[#007AFF] dark:hover:text-[#0A84FF] truncate max-w-[140px]"
                    >
                      Ans = {ans.length > 12 ? `${ans.slice(0, 12)}…` : ans}
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* LaTeX natural math notation preview */}
            <div className="min-h-[28px] flex items-center justify-end text-sm text-[#6E6E73] dark:text-[#A1A1A6] overflow-x-auto mb-1">
              {displayLatex ? (
                <MathTex latex={displayLatex} />
              ) : (
                <span className="text-xs">Try (25 × sin(45)) + log(100) or x = 12.5</span>
              )}
            </div>

            {/* Multi-line editable expression input */}
            <div className="relative">
              <textarea
                ref={textareaRef}
                value={expression}
                onChange={(e) => pushExpression(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                rows={expression.includes('\n') || expression.length > 52 ? 2 : 1}
                spellCheck={false}
                autoComplete="off"
                aria-label="Mathematical expression"
                placeholder="0"
                className="w-full resize-none bg-transparent text-right font-mono text-xl sm:text-2xl text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B]/60 focus:outline-none leading-snug num-tabular"
              />
              {unclosedCount > 0 && (
                <div className="text-right text-[11px] font-mono text-[#6E6E73] dark:text-[#A1A1A6]">
                  Auto-closing {')'.repeat(unclosedCount)} on evaluate
                </div>
              )}
            </div>

            {/* Result & Action Row */}
            <div className="mt-4 pt-3 border-t border-[#E5E5EA]/70 dark:border-[#38383A]/70 flex flex-wrap items-end justify-between gap-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleCopyResult}
                  disabled={!activeResult}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-[#6E6E73] dark:text-[#A1A1A6] hover:bg-[#E5E5EA]/60 dark:hover:bg-[#2C2C2E] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] disabled:opacity-40 transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#248A3D] dark:text-[#30D158]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSaveTitle('');
                    setDrawerTab((t) => (t === 'save' ? 'none' : 'save'));
                  }}
                  disabled={!expression.trim() && !lastSubmitted}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-[#6E6E73] dark:text-[#A1A1A6] hover:bg-[#E5E5EA]/60 dark:hover:bg-[#2C2C2E] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] disabled:opacity-40 transition-colors"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  {savedToast ? 'Saved' : 'Save'}
                </button>
                {(expression.includes('x') || expression.includes('X')) && !expression.includes('=') && (
                  <button
                    type="button"
                    onClick={() => onPlotExpression(expression.trim())}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-[#007AFF] dark:text-[#0A84FF] hover:bg-[#007AFF]/10 transition-colors"
                  >
                    Plot f(x)
                  </button>
                )}
                {aiEnabled && (
                  <button
                    type="button"
                    onClick={() =>
                      onAskAi(
                        expression.trim() || lastSubmitted
                          ? `Explain step by step how to evaluate: ${expression.trim() || lastSubmitted}`
                          : 'Give me a useful scientific calculator practice problem.',
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-[#007AFF] dark:text-[#0A84FF] hover:bg-[#007AFF]/10 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Explain
                  </button>
                )}
              </div>

              <div className="text-right min-w-0 max-w-full">
                {error ? (
                  <div className="inline-flex items-center gap-1.5 text-sm font-medium text-[#D70015] dark:text-[#FF453A]">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                ) : (
                  <>
                    <div
                      className={`font-mono num-tabular tracking-tight break-all transition-colors ${
                        justEvaluated
                          ? 'text-3xl sm:text-4xl font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]'
                          : activeResult
                            ? 'text-2xl sm:text-3xl font-medium text-[#6E6E73] dark:text-[#A1A1A6]'
                            : 'text-3xl font-semibold text-[#86868B]/50'
                      }`}
                    >
                      {activeResult?.assignedVar ? `${activeResult.assignedVar.name} = ` : ''}
                      {preferExact && activeResult?.exactLatex && notation === 'NORM' ? (
                        <MathTex latex={activeResult.exactLatex} />
                      ) : (
                        formattedPrimaryResult
                      )}
                    </div>
                    {formattedSecondaryResult && (
                      <div className="text-xs font-mono text-[#6E6E73] dark:text-[#A1A1A6] mt-0.5 num-tabular">
                        {formattedSecondaryResult}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Inline Drawer: Save / Variables / Constants */}
          {drawerTab === 'save' && (
            <form
              onSubmit={handleSaveSubmit}
              className="px-5 py-4 border-b border-[#E5E5EA] dark:border-[#38383A] bg-[#F5F5F7]/70 dark:bg-[#232326] flex flex-wrap items-end gap-3"
            >
              <div className="flex-1 min-w-[180px]">
                <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={saveTitle}
                  onChange={(e) => setSaveTitle(e.target.value)}
                  placeholder="e.g. Projectile range"
                  className="w-full h-9 px-3 text-sm rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7]"
                />
              </div>
              <div className="w-36">
                <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                  Category
                </label>
                <select
                  value={saveCategory}
                  onChange={(e) => setSaveCategory(e.target.value)}
                  className="w-full h-9 px-2.5 text-sm rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7]"
                >
                  <option>General</option>
                  <option>Physics</option>
                  <option>Engineering</option>
                  <option>Calculus</option>
                  <option>Finance</option>
                  <option>Statistics</option>
                </select>
              </div>
              <button
                type="submit"
                className="h-9 px-4 text-xs font-semibold rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white transition-colors"
              >
                Save formula
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('none')}
                className="h-9 px-3 text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A1A6] dark:hover:text-[#F5F5F7]"
              >
                Cancel
              </button>
            </form>
          )}

          {drawerTab === 'variables' && (
            <div className="px-5 py-4 border-b border-[#E5E5EA] dark:border-[#38383A] bg-[#F5F5F7]/70 dark:bg-[#232326] space-y-3">
              <form onSubmit={handleAddVariable} className="flex flex-wrap items-end gap-2">
                <div className="w-28">
                  <label className="block text-xs text-[#6E6E73] dark:text-[#A1A1A6] mb-1">Name</label>
                  <input
                    type="text"
                    value={newVarName}
                    onChange={(e) => setNewVarName(e.target.value)}
                    placeholder="r"
                    className="w-full h-9 px-3 text-sm font-mono rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E]"
                  />
                </div>
                <div className="flex-1 min-w-[160px]">
                  <label className="block text-xs text-[#6E6E73] dark:text-[#A1A1A6] mb-1">Value or expression</label>
                  <input
                    type="text"
                    value={newVarVal}
                    onChange={(e) => setNewVarVal(e.target.value)}
                    placeholder={`Default: Ans (${ans})`}
                    className="w-full h-9 px-3 text-sm font-mono rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E]"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 h-9 px-3.5 text-xs font-semibold rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Store
                </button>
              </form>
              {varError && <p className="text-xs text-[#D70015] dark:text-[#FF453A]">{varError}</p>}
              {variables.length === 0 ? (
                <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                  No variables stored yet. You can also assign directly in the input, e.g. <span className="font-mono">r = 5</span>.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {variables.map((v) => (
                    <div
                      key={v.name}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A]"
                    >
                      <button
                        type="button"
                        onClick={() => insertAtCursor(v.name)}
                        className="flex items-center gap-2 min-w-0 text-left hover:text-[#007AFF] dark:hover:text-[#0A84FF]"
                      >
                        <span className="font-mono text-xs font-semibold">{v.name}</span>
                        <span className="font-mono text-xs text-[#6E6E73] dark:text-[#A1A1A6] truncate num-tabular">
                          = {v.value}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteVariable(v.name)}
                        aria-label={`Delete variable ${v.name}`}
                        className="p-1 text-[#6E6E73] hover:text-[#D70015] dark:hover:text-[#FF453A]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {drawerTab === 'constants' && (
            <div className="px-5 py-4 border-b border-[#E5E5EA] dark:border-[#38383A] bg-[#F5F5F7]/70 dark:bg-[#232326] space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#6E6E73] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={constQuery}
                  onChange={(e) => setConstQuery(e.target.value)}
                  placeholder="Search physical and mathematical constants..."
                  className="w-full h-9 pl-9 pr-3 text-sm rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-52 overflow-y-auto pr-1">
                {filteredConstants.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      insertAtCursor(c.token);
                      setDrawerTab('none');
                    }}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] hover:border-[#007AFF] dark:hover:border-[#0A84FF] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                        <span className="font-mono font-semibold mr-1.5">{c.symbol}</span>
                        {c.name}
                      </div>
                      <div className="text-[11px] font-mono text-[#6E6E73] dark:text-[#A1A1A6] truncate num-tabular">
                        {c.value.slice(0, 14)}{c.value.length > 14 ? '…' : ''} {c.unit}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Memory & Undo Strip */}
          <div className="px-4 sm:px-6 py-2.5 border-b border-[#E5E5EA] dark:border-[#38383A] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {(['MC', 'MR', 'M+', 'M-', 'MS'] as const).map((op) => (
                <button
                  key={op}
                  type="button"
                  disabled={(op === 'MC' || op === 'MR') && !hasMemory}
                  onClick={() => handleMemory(op)}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E] disabled:opacity-35 transition-colors"
                >
                  {op}
                </button>
              ))}
              {hasMemory && (
                <span className="ml-2 text-xs font-mono text-[#6E6E73] dark:text-[#A1A1A6] truncate max-w-[120px] num-tabular">
                  M = {memory.length > 10 ? `${memory.slice(0, 10)}…` : memory}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowSciMobile((v) => !v)}
                className="md:hidden px-2.5 py-1.5 text-xs font-medium text-[#007AFF] dark:text-[#0A84FF]"
              >
                {showSciMobile ? 'Hide functions' : 'Functions'}
              </button>
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                aria-label="Undo"
                className="p-2 rounded-lg text-[#6E6E73] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E] disabled:opacity-35"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                aria-label="Redo"
                className="p-2 rounded-lg text-[#6E6E73] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E] disabled:opacity-35"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Keypad */}
          <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)] gap-3 sm:gap-4">
            {/* Scientific Keys (5x5) */}
            <div className={`${showSciMobile ? 'grid' : 'hidden md:grid'} grid-cols-5 gap-2`}>
              {SCI_KEYS.map((k) => {
                const isActiveMod =
                  (k.action === 'toggle2nd' && isSecond) || (k.action === 'toggleHyp' && isHyp);
                const mainLabel =
                  isSecond && isHyp && k.secondHypLabel
                    ? k.secondHypLabel
                    : isHyp && k.hypLabel
                      ? k.hypLabel
                      : isSecond && k.secondLabel
                        ? k.secondLabel
                        : k.label;
                const hintLabel = !isSecond && !isHyp ? k.secondLabel : undefined;

                return (
                  <button
                    key={k.id}
                    type="button"
                    aria-label={k.aria}
                    aria-pressed={k.kind === 'mod' ? isActiveMod : undefined}
                    onClick={() => handleKeyPress(k)}
                    className={`relative min-h-[48px] sm:min-h-[52px] rounded-xl text-[13px] font-medium transition-transform duration-100 active:scale-[0.97] select-none flex items-center justify-center ${
                      isActiveMod
                        ? 'bg-[#007AFF] dark:bg-[#0A84FF] text-white'
                        : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#E5E5EA] dark:hover:bg-[#3A3A3C]'
                    }`}
                  >
                    {hintLabel && (
                      <span className="hidden sm:block absolute top-1 right-1.5 text-[9px] font-normal text-[#6E6E73] dark:text-[#A1A1A6] leading-none">
                        {hintLabel}
                      </span>
                    )}
                    <span className="font-mono whitespace-nowrap">{mainLabel}</span>
                  </button>
                );
              })}
            </div>

            {/* Numeric & Operator Pad (4x5) */}
            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={handleAllClear}
                aria-label="All clear"
                className="min-h-[48px] sm:min-h-[52px] rounded-xl text-sm font-semibold bg-[#FF3B30]/10 text-[#D70015] dark:bg-[#FF453A]/15 dark:text-[#FF453A] hover:bg-[#FF3B30]/18 active:scale-[0.97] transition-transform"
              >
                AC
              </button>
              <button
                type="button"
                onClick={handleClearEntry}
                aria-label="Clear entry"
                className="min-h-[48px] sm:min-h-[52px] rounded-xl text-sm font-semibold bg-[#E5E5EA] dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#D1D1D6] dark:hover:bg-[#48484A] active:scale-[0.97] transition-transform"
              >
                CE
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                aria-label="Delete last character"
                className="min-h-[48px] sm:min-h-[52px] rounded-xl bg-[#E5E5EA] dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#D1D1D6] dark:hover:bg-[#48484A] active:scale-[0.97] transition-transform flex items-center justify-center"
              >
                <Delete className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor(' ÷ ', true)}
                aria-label="Divide"
                className="min-h-[48px] sm:min-h-[52px] rounded-xl text-lg font-medium bg-[#007AFF]/12 dark:bg-[#0A84FF]/18 text-[#007AFF] dark:text-[#0A84FF] hover:bg-[#007AFF]/20 active:scale-[0.97] transition-transform"
              >
                ÷
              </button>

              {['7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => insertAtCursor(d)}
                  className="min-h-[48px] sm:min-h-[52px] rounded-xl font-mono text-lg font-medium bg-white dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-[#2C2C2E] active:scale-[0.97] transition-transform"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => insertAtCursor(' × ', true)}
                aria-label="Multiply"
                className="min-h-[48px] sm:min-h-[52px] rounded-xl text-lg font-medium bg-[#007AFF]/12 dark:bg-[#0A84FF]/18 text-[#007AFF] dark:text-[#0A84FF] hover:bg-[#007AFF]/20 active:scale-[0.97] transition-transform"
              >
                ×
              </button>

              {['4', '5', '6'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => insertAtCursor(d)}
                  className="min-h-[48px] sm:min-h-[52px] rounded-xl font-mono text-lg font-medium bg-white dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-[#2C2C2E] active:scale-[0.97] transition-transform"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => insertAtCursor(' − ', true)}
                aria-label="Subtract"
                className="min-h-[48px] sm:min-h-[52px] rounded-xl text-lg font-medium bg-[#007AFF]/12 dark:bg-[#0A84FF]/18 text-[#007AFF] dark:text-[#0A84FF] hover:bg-[#007AFF]/20 active:scale-[0.97] transition-transform"
              >
                −
              </button>

              {['1', '2', '3'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => insertAtCursor(d)}
                  className="min-h-[48px] sm:min-h-[52px] rounded-xl font-mono text-lg font-medium bg-white dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-[#2C2C2E] active:scale-[0.97] transition-transform"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => insertAtCursor(' + ', true)}
                aria-label="Add"
                className="min-h-[48px] sm:min-h-[52px] rounded-xl text-lg font-medium bg-[#007AFF]/12 dark:bg-[#0A84FF]/18 text-[#007AFF] dark:text-[#0A84FF] hover:bg-[#007AFF]/20 active:scale-[0.97] transition-transform"
              >
                +
              </button>

              <button
                type="button"
                onClick={handleToggleSign}
                aria-label="Toggle positive or negative"
                className="min-h-[48px] sm:min-h-[52px] rounded-xl text-sm font-medium bg-white dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-[#2C2C2E] active:scale-[0.97] transition-transform"
              >
                +/−
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('0')}
                className="min-h-[48px] sm:min-h-[52px] rounded-xl font-mono text-lg font-medium bg-white dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-[#2C2C2E] active:scale-[0.97] transition-transform"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('.')}
                aria-label="Decimal point"
                className="min-h-[48px] sm:min-h-[52px] rounded-xl font-mono text-lg font-medium bg-white dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-[#2C2C2E] active:scale-[0.97] transition-transform"
              >
                .
              </button>
              <button
                type="button"
                onClick={handleEvaluate}
                aria-label="Equals"
                className="min-h-[48px] sm:min-h-[52px] rounded-xl text-xl font-semibold bg-[#007AFF] hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] text-white active:scale-[0.97] transition-transform"
              >
                =
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
