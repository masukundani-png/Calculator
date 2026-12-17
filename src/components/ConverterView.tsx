import { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Copy } from 'lucide-react';
import { convertUnitValue, UNIT_CATEGORIES } from '../math/units.ts';
import { copyToClipboard } from '../utils/clipboard.ts';

interface ConverterViewProps {
  precision: number;
  onSendToCalculator: (value: string) => void;
}

export function ConverterView({ precision, onSendToCalculator }: ConverterViewProps) {
  const [catId, setCatId] = useState(UNIT_CATEGORIES[0].id);
  const category = useMemo(
    () => UNIT_CATEGORIES.find((c) => c.id === catId) ?? UNIT_CATEGORIES[0],
    [catId],
  );
  const [fromId, setFromId] = useState(category.defaultFrom);
  const [toId, setToId] = useState(category.defaultTo);
  const [inputVal, setInputVal] = useState('1');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fromUnit = category.units.find((u) => u.id === fromId) ?? category.units[0];
  const toUnit = category.units.find((u) => u.id === toId) ?? category.units[1] ?? category.units[0];

  const outputVal = useMemo(
    () => convertUnitValue(inputVal, fromUnit, toUnit, precision),
    [inputVal, fromUnit, toUnit, precision],
  );

  const unitFactor = useMemo(
    () => convertUnitValue('1', fromUnit, toUnit, 8),
    [fromUnit, toUnit],
  );

  const handleCategoryChange = (id: string) => {
    const next = UNIT_CATEGORIES.find((c) => c.id === id) ?? UNIT_CATEGORIES[0];
    setCatId(id);
    setFromId(next.defaultFrom);
    setToId(next.defaultTo);
  };

  const handleSwap = () => {
    setFromId(toUnit.id);
    setToId(fromUnit.id);
    if (outputVal) setInputVal(outputVal);
  };

  const handleCopy = async (id: string, text: string) => {
    if (!text) return;
    if (await copyToClipboard(text)) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1200);
    }
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-[#E5E5EA] dark:border-[#38383A] flex items-center gap-1.5 overflow-x-auto">
        {UNIT_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => handleCategoryChange(cat.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              cat.id === catId
                ? 'bg-[#007AFF] text-white'
                : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 items-end">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">From</label>
            <input
              type="text"
              inputMode="decimal"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              className="w-full h-12 px-3.5 font-mono text-xl rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#242426] num-tabular"
            />
            <select
              value={fromUnit.id}
              onChange={(e) => setFromId(e.target.value)}
              className="w-full h-10 px-3 text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E]"
            >
              {category.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label} ({u.symbol})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            aria-label="Swap units"
            className="h-11 w-11 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] hover:bg-[#E5E5EA] dark:hover:bg-[#3A3A3C] flex items-center justify-center self-center md:mb-6 mx-auto"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">To</label>
            <div className="w-full h-12 px-3.5 font-mono text-xl rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-[#F5F5F7] dark:bg-[#2C2C2E] flex items-center justify-between gap-2 num-tabular">
              <span className="truncate font-semibold">{outputVal || '—'}</span>
              <button
                type="button"
                onClick={() => handleCopy('main', outputVal)}
                aria-label="Copy converted value"
                className="p-1 text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]"
              >
                {copiedId === 'main' ? <Check className="w-4 h-4 text-[#248A3D]" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <select
              value={toUnit.id}
              onChange={(e) => setToId(e.target.value)}
              className="w-full h-10 px-3 text-sm rounded-xl border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E]"
            >
              {category.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label} ({u.symbol})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
          <span className="font-mono num-tabular">
            1 {fromUnit.symbol} = {unitFactor} {toUnit.symbol}
          </span>
          {outputVal && (
            <button
              type="button"
              onClick={() => onSendToCalculator(outputVal)}
              className="font-medium text-[#007AFF] dark:text-[#0A84FF] hover:underline"
            >
              Use in Calculator
            </button>
          )}
        </div>

        <div className="border-t border-[#E5E5EA] dark:border-[#38383A] pt-4">
          <h3 className="text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1A6] mb-2">
            All equivalents
          </h3>
          <div className="divide-y divide-[#E5E5EA]/70 dark:divide-[#38383A]/70">
            {category.units.map((u) => {
              const val = convertUnitValue(inputVal, fromUnit, u, Math.min(precision, 10));
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setToId(u.id)}
                  className="w-full flex items-center justify-between gap-4 py-2 text-left hover:bg-[#F5F5F7] dark:hover:bg-[#2C2C2E]/60 px-2 rounded-lg transition-colors"
                >
                  <span className="text-sm text-[#1D1D1F] dark:text-[#F5F5F7]">{u.label}</span>
                  <span className="font-mono text-sm num-tabular text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {val || '—'}{' '}
                    <span className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">{u.symbol}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
