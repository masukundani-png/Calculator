import { useState } from 'react';
import { Check, Copy, Delete } from 'lucide-react';
import {
  applyProgOp,
  formatBase,
  maskBits,
  type ProgBase,
  type ProgOp,
  type WordSize,
} from '../math/programmer.ts';
import { copyToClipboard } from '../utils/clipboard.ts';

const BASES: Array<{ base: ProgBase; label: string }> = [
  { base: 16, label: 'HEX' },
  { base: 10, label: 'DEC' },
  { base: 8, label: 'OCT' },
  { base: 2, label: 'BIN' },
];

const WORD_SIZES: Array<{ bits: WordSize; label: string }> = [
  { bits: 64, label: 'QWORD' },
  { bits: 32, label: 'DWORD' },
  { bits: 16, label: 'WORD' },
  { bits: 8, label: 'BYTE' },
];

export function ProgrammerCalculator() {
  const [value, setValue] = useState<bigint>(255n);
  const [acc, setAcc] = useState<bigint | null>(null);
  const [pendingOp, setPendingOp] = useState<ProgOp | null>(null);
  const [fresh, setFresh] = useState(true);
  const [base, setBase] = useState<ProgBase>(10);
  const [bits, setBits] = useState<WordSize>(32);
  const [signed, setSigned] = useState(true);
  const [view, setView] = useState<'keypad' | 'bits'>('keypad');
  const [copiedBase, setCopiedBase] = useState<ProgBase | null>(null);

  const appendDigit = (digit: number) => {
    if (digit >= base) return;
    setValue((prev) => {
      const next = fresh ? BigInt(digit) : prev * BigInt(base) + BigInt(digit);
      return maskBits(next, bits);
    });
    setFresh(false);
  };

  const handleOp = (op: ProgOp) => {
    if (acc !== null && pendingOp && !fresh) {
      const res = applyProgOp(acc, value, pendingOp, bits, signed);
      setAcc(res);
      setValue(res);
    } else {
      setAcc(value);
    }
    setPendingOp(op);
    setFresh(true);
  };

  const handleEquals = () => {
    if (acc === null || !pendingOp) return;
    const res = applyProgOp(acc, value, pendingOp, bits, signed);
    setValue(res);
    setAcc(null);
    setPendingOp(null);
    setFresh(true);
  };

  const handleNot = () => {
    setValue((v) => maskBits(~v, bits));
    setFresh(true);
  };

  const handleNeg = () => {
    setValue((v) => maskBits(-v, bits));
  };

  const handleBackspace = () => {
    if (fresh) return;
    setValue((v) => maskBits(v / BigInt(base), bits));
  };

  const handleClear = () => {
    setValue(0n);
    setAcc(null);
    setPendingOp(null);
    setFresh(true);
  };

  const toggleBit = (index: number) => {
    setValue((v) => maskBits(v ^ (1n << BigInt(index)), bits));
    setFresh(false);
  };

  const handleCopy = async (b: ProgBase) => {
    const text = formatBase(value, b, bits, signed).replace(/[\s,]/g, '');
    if (await copyToClipboard(text)) {
      setCopiedBase(b);
      setTimeout(() => setCopiedBase(null), 1200);
    }
  };

  const hexDigits = ['A', 'B', 'C', 'D', 'E', 'F'];
  const bitwiseOps: ProgOp[] = ['AND', 'OR', 'XOR', 'NAND', 'NOR', 'LSH', 'RSH', 'ROL', 'ROR', 'MOD'];

  return (
    <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-[#E5E5EA] dark:border-[#38383A] overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-[#E5E5EA] dark:border-[#38383A] bg-[#FAFAFC] dark:bg-[#18181A] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg bg-[#E5E5EA]/70 dark:bg-[#2C2C2E] p-0.5">
            {WORD_SIZES.map((w) => (
              <button
                key={w.bits}
                type="button"
                onClick={() => {
                  setBits(w.bits);
                  setValue((v) => maskBits(v, w.bits));
                }}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap ${
                  bits === w.bits
                    ? 'bg-white dark:bg-[#1C1C1E] text-[#007AFF] dark:text-[#0A84FF]'
                    : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSigned((s) => !s)}
              className="px-3 py-1 text-xs font-medium rounded-lg border border-[#E5E5EA] dark:border-[#38383A] bg-white dark:bg-[#1C1C1E]"
            >
              {signed ? 'Signed' : 'Unsigned'}
            </button>
            <div className="inline-flex rounded-lg bg-[#E5E5EA]/70 dark:bg-[#2C2C2E] p-0.5">
              {(['keypad', 'bits'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md ${
                    view === v
                      ? 'bg-white dark:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7]'
                      : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                  }`}
                >
                  {v === 'keypad' ? 'Keypad' : 'Bit toggle'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="text-right font-mono num-tabular">
          <div className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] h-5">
            {acc !== null && pendingOp ? `${formatBase(acc, base, bits, signed)} ${pendingOp}` : ''}
          </div>
          <div className="text-3xl font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] break-all">
            {formatBase(value, base, bits, signed)}
          </div>
        </div>

        <div className="divide-y divide-[#E5E5EA]/70 dark:divide-[#38383A]/70 border-t border-[#E5E5EA]/70 dark:border-[#38383A]/70 pt-2">
          {BASES.map((b) => (
            <div key={b.base} className="flex items-center justify-between gap-3 py-1.5">
              <button
                type="button"
                onClick={() => setBase(b.base)}
                className={`flex items-center gap-3 min-w-0 text-left flex-1 ${
                  base === b.base
                    ? 'text-[#007AFF] dark:text-[#0A84FF] font-semibold'
                    : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                }`}
              >
                <span className="font-mono text-xs w-9 shrink-0">{b.label}</span>
                <span className="font-mono text-xs sm:text-sm truncate num-tabular">
                  {formatBase(value, b.base, bits, signed)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleCopy(b.base)}
                aria-label={`Copy ${b.label}`}
                className="p-1 text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]"
              >
                {copiedBase === b.base ? (
                  <Check className="w-3.5 h-3.5 text-[#248A3D]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          ))}
        </div>
      </div>

      {view === 'bits' ? (
        <div className="p-5 sm:p-6">
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-3">
            {Array.from({ length: bits / 4 }, (_, nibbleIdx) => {
              const highBit = bits - 1 - nibbleIdx * 4;
              return (
                <div key={highBit} className="space-y-1">
                  <div className="flex justify-between gap-1">
                    {[3, 2, 1, 0].map((offset) => {
                      const bitPos = highBit - (3 - offset);
                      const isOn = ((value >> BigInt(bitPos)) & 1n) === 1n;
                      return (
                        <button
                          key={bitPos}
                          type="button"
                          onClick={() => toggleBit(bitPos)}
                          aria-label={`Toggle bit ${bitPos}`}
                          className={`flex-1 h-9 rounded-md font-mono text-sm font-semibold transition-colors ${
                            isOn
                              ? 'bg-[#007AFF] text-white'
                              : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#6E6E73] dark:text-[#A1A1A6]'
                          }`}
                        >
                          {isOn ? '1' : '0'}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex justify-between text-[10px] font-mono text-[#6E6E73] dark:text-[#A1A1A6] px-0.5">
                    <span>{highBit}</span>
                    <span>{highBit - 3}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="p-4 sm:p-6 space-y-3">
          <div className="grid grid-cols-5 gap-2">
            {bitwiseOps.map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => handleOp(op)}
                className={`h-10 rounded-xl font-mono text-xs font-medium ${
                  pendingOp === op
                    ? 'bg-[#007AFF] text-white'
                    : 'bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#E5E5EA] dark:hover:bg-[#3A3A3C]'
                }`}
              >
                {op === 'LSH' ? '<<' : op === 'RSH' ? '>>' : op}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-6 gap-2">
            {hexDigits.map((ch, idx) => {
              const d = 10 + idx;
              return (
                <button
                  key={ch}
                  type="button"
                  disabled={d >= base}
                  onClick={() => appendDigit(d)}
                  className="h-11 rounded-xl font-mono text-sm font-semibold bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] disabled:opacity-30 hover:bg-[#E5E5EA] dark:hover:bg-[#3A3A3C]"
                >
                  {ch}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-4 gap-2">
            <button type="button" onClick={handleClear} className="h-12 rounded-xl text-sm font-semibold bg-[#FF3B30]/10 text-[#D70015] dark:text-[#FF453A]">
              AC
            </button>
            <button type="button" onClick={handleNot} className="h-12 rounded-xl font-mono text-sm font-medium bg-[#E5E5EA] dark:bg-[#3A3A3C]">
              NOT
            </button>
            <button type="button" onClick={handleBackspace} aria-label="Backspace" className="h-12 rounded-xl bg-[#E5E5EA] dark:bg-[#3A3A3C] flex items-center justify-center">
              <Delete className="w-4 h-4" />
            </button>
            <button type="button" onClick={() => handleOp('/')} className="h-12 rounded-xl text-lg bg-[#007AFF]/12 text-[#007AFF] dark:text-[#0A84FF]">
              ÷
            </button>

            {[7, 8, 9].map((d) => (
              <button key={d} type="button" disabled={d >= base} onClick={() => appendDigit(d)} className="h-12 rounded-xl font-mono text-lg font-medium bg-white dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A] disabled:opacity-30">
                {d}
              </button>
            ))}
            <button type="button" onClick={() => handleOp('*')} className="h-12 rounded-xl text-lg bg-[#007AFF]/12 text-[#007AFF] dark:text-[#0A84FF]">
              ×
            </button>

            {[4, 5, 6].map((d) => (
              <button key={d} type="button" disabled={d >= base} onClick={() => appendDigit(d)} className="h-12 rounded-xl font-mono text-lg font-medium bg-white dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A] disabled:opacity-30">
                {d}
              </button>
            ))}
            <button type="button" onClick={() => handleOp('-')} className="h-12 rounded-xl text-lg bg-[#007AFF]/12 text-[#007AFF] dark:text-[#0A84FF]">
              −
            </button>

            {[1, 2, 3].map((d) => (
              <button key={d} type="button" disabled={d >= base} onClick={() => appendDigit(d)} className="h-12 rounded-xl font-mono text-lg font-medium bg-white dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A] disabled:opacity-30">
                {d}
              </button>
            ))}
            <button type="button" onClick={() => handleOp('+')} className="h-12 rounded-xl text-lg bg-[#007AFF]/12 text-[#007AFF] dark:text-[#0A84FF]">
              +
            </button>

            <button type="button" onClick={handleNeg} className="h-12 rounded-xl text-sm font-medium bg-white dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A]">
              +/−
            </button>
            <button type="button" onClick={() => appendDigit(0)} className="h-12 col-span-2 rounded-xl font-mono text-lg font-medium bg-white dark:bg-[#242426] border border-[#E5E5EA] dark:border-[#38383A]">
              0
            </button>
            <button type="button" onClick={handleEquals} className="h-12 rounded-xl text-xl font-semibold bg-[#007AFF] hover:bg-[#0066D6] text-white">
              =
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
