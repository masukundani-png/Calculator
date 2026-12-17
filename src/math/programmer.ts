export type WordSize = 64 | 32 | 16 | 8;
export type ProgBase = 16 | 10 | 8 | 2;
export type ProgOp = '+' | '-' | '*' | '/' | 'MOD' | 'AND' | 'OR' | 'XOR' | 'NAND' | 'NOR' | 'LSH' | 'RSH' | 'ROL' | 'ROR';

export function maskBits(value: bigint, bits: WordSize): bigint {
  const mask = (1n << BigInt(bits)) - 1n;
  return value & mask;
}

export function toSigned(value: bigint, bits: WordSize): bigint {
  const m = maskBits(value, bits);
  const signBit = 1n << BigInt(bits - 1);
  return m >= signBit ? m - (1n << BigInt(bits)) : m;
}

export function fromNumberInput(raw: string, base: ProgBase, bits: WordSize): bigint | null {
  const clean = raw.replace(/[\s,_]/g, '').toUpperCase();
  if (!clean) return 0n;
  const neg = clean.startsWith('-');
  const digits = neg ? clean.slice(1) : clean;
  if (!digits) return 0n;
  const validMap: Record<ProgBase, RegExp> = {
    2: /^[01]+$/,
    8: /^[0-7]+$/,
    10: /^[0-9]+$/,
    16: /^[0-9A-F]+$/,
  };
  if (!validMap[base].test(digits)) return null;
  let val = 0n;
  const b = BigInt(base);
  for (const ch of digits) {
    val = val * b + BigInt(parseInt(ch, base));
  }
  return maskBits(neg ? -val : val, bits);
}

function groupFromRight(str: string, size: number, sep: string): string {
  const out: string[] = [];
  for (let i = str.length; i > 0; i -= size) {
    out.unshift(str.slice(Math.max(0, i - size), i));
  }
  return out.join(sep);
}

export function formatBase(value: bigint, base: ProgBase, bits: WordSize, signed: boolean): string {
  const u = maskBits(value, bits);
  if (base === 10) {
    const v = signed ? toSigned(u, bits) : u;
    const neg = v < 0n;
    const abs = (neg ? -v : v).toString(10);
    return `${neg ? '-' : ''}${groupFromRight(abs, 3, ',')}`;
  }
  if (base === 16) return groupFromRight(u.toString(16).toUpperCase(), 4, ' ');
  if (base === 8) return groupFromRight(u.toString(8), 3, ' ');
  return groupFromRight(u.toString(2).padStart(Math.min(bits, 8), '0'), 4, ' ');
}

export function applyProgOp(aRaw: bigint, bRaw: bigint, op: ProgOp, bits: WordSize, signed: boolean): bigint {
  const aU = maskBits(aRaw, bits);
  const bU = maskBits(bRaw, bits);
  const aS = signed ? toSigned(aU, bits) : aU;
  const bS = signed ? toSigned(bU, bits) : bU;
  const bN = BigInt(bits);
  const shift = bU % bN;

  switch (op) {
    case '+':
      return maskBits(aS + bS, bits);
    case '-':
      return maskBits(aS - bS, bits);
    case '*':
      return maskBits(aS * bS, bits);
    case '/':
      return bS === 0n ? 0n : maskBits(aS / bS, bits);
    case 'MOD':
      return bS === 0n ? 0n : maskBits(aS % bS, bits);
    case 'AND':
      return maskBits(aU & bU, bits);
    case 'OR':
      return maskBits(aU | bU, bits);
    case 'XOR':
      return maskBits(aU ^ bU, bits);
    case 'NAND':
      return maskBits(~(aU & bU), bits);
    case 'NOR':
      return maskBits(~(aU | bU), bits);
    case 'LSH':
      return maskBits(aU << shift, bits);
    case 'RSH':
      return maskBits(signed ? aS >> shift : aU >> shift, bits);
    case 'ROL':
      return maskBits((aU << shift) | (aU >> (bN - shift)), bits);
    case 'ROR':
      return maskBits((aU >> shift) | (aU << (bN - shift)), bits);
  }
}
