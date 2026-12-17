import Decimal from 'decimal.js';
import type { AngleMode, NotationMode } from '../types.ts';

export const CalcDecimal = Decimal.clone({
  precision: 50,
  rounding: Decimal.ROUND_HALF_UP,
  toExpNeg: -12,
  toExpPos: 20,
});

export type Dec = InstanceType<typeof CalcDecimal>;

const PI = CalcDecimal.acos(-1);
const E_CONST = CalcDecimal.exp(1);
const TAU = PI.mul(2);
const PHI = new CalcDecimal(1).plus(new CalcDecimal(5).sqrt()).div(2);
const DEG_TO_RAD = PI.div(180);
const GRAD_TO_RAD = PI.div(200);
const ZERO_TOL = new CalcDecimal('1e-34');

export const MAX_EXPR_LENGTH = 500;
const MAX_AST_NODES = 320;
const MAX_PAREN_DEPTH = 28;
const MAX_FACTORIAL = 1000;

export const ALLOWED_FUNCTIONS = new Set([
  'sin',
  'cos',
  'tan',
  'csc',
  'sec',
  'cot',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
  'asinh',
  'acosh',
  'atanh',
  'ln',
  'log',
  'log10',
  'log2',
  'exp',
  'sqrt',
  'cbrt',
  'abs',
  'floor',
  'ceil',
  'round',
  'sign',
  'mod',
  'ncr',
  'npr',
  'root',
  'nthroot',
  'pow',
  'min',
  'max',
  'gcd',
  'lcm',
  're',
  'im',
  'arg',
  'conj',
  'deg',
  'rad',
  'rand',
  'fact',
  'factorial',
]);

export const RESERVED_NAMES = new Set([
  ...ALLOWED_FUNCTIONS,
  'pi',
  'e',
  'tau',
  'phi',
  'i',
  'ans',
  'inf',
  'infinity',
]);

type TokenType = 'num' | 'ident' | 'op' | 'lparen' | 'rparen' | 'comma' | 'eof';

interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

export type ExprNode =
  | { kind: 'num'; raw: string }
  | { kind: 'ident'; name: string }
  | { kind: 'unary'; op: '+' | '-'; arg: ExprNode }
  | { kind: 'postfix'; op: '!' | '%' | '°'; arg: ExprNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '^' | 'mod'; left: ExprNode; right: ExprNode }
  | { kind: 'call'; name: string; args: ExprNode[] };

export class MathEngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MathEngineError';
  }
}

export function normalizeExpression(raw: string): string {
  return raw
    .replace(/\r?\n/g, ' ')
    .replace(/[×·∗]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁴/g, '^4')
    .replace(/π/g, 'pi')
    .replace(/τ/g, 'tau')
    .replace(/φ/g, 'phi')
    .replace(/∞/g, 'Infinity')
    .replace(/³√\s*\(/g, 'cbrt(')
    .replace(/³√\s*([0-9.a-zA-Z_]+)/g, 'cbrt($1)')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*([0-9.a-zA-Z_]+)/g, 'sqrt($1)')
    .replace(/sin⁻¹/g, 'asin')
    .replace(/cos⁻¹/g, 'acos')
    .replace(/tan⁻¹/g, 'atan')
    .replace(/sinh⁻¹/g, 'asinh')
    .replace(/cosh⁻¹/g, 'acosh')
    .replace(/tanh⁻¹/g, 'atanh')
    .replace(/log₂/g, 'log2')
    .replace(/\*\*/g, '^')
    .trim();
}

export function countUnclosedParens(expr: string): number {
  let depth = 0;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
  }
  return depth;
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if ((ch >= '0' && ch <= '9') || (ch === '.' && i + 1 < len && input[i + 1] >= '0' && input[i + 1] <= '9')) {
      const start = i;
      let hasDot = false;
      while (i < len) {
        const c = input[i];
        if (c >= '0' && c <= '9') {
          i++;
        } else if (c === '.' && !hasDot) {
          hasDot = true;
          i++;
        } else {
          break;
        }
      }
      // Scientific notation exponent e.g. 1.5e-3 or 2E+5
      if (i < len && (input[i] === 'e' || input[i] === 'E')) {
        let j = i + 1;
        if (j < len && (input[j] === '+' || input[j] === '-')) j++;
        if (j < len && input[j] >= '0' && input[j] <= '9') {
          i = j;
          while (i < len && input[i] >= '0' && input[i] <= '9') i++;
        }
      }
      tokens.push({ type: 'num', value: input.slice(start, i), pos: start });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      while (i < len && /[a-zA-Z0-9_]/.test(input[i])) i++;
      const word = input.slice(start, i);
      if (word.toLowerCase() === 'mod') {
        tokens.push({ type: 'op', value: 'mod', pos: start });
      } else {
        tokens.push({ type: 'ident', value: word, pos: start });
      }
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', value: ch, pos: i });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ch, pos: i });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ch, pos: i });
      i++;
      continue;
    }
    if (['+', '-', '*', '/', '^', '!', '%', '°'].includes(ch)) {
      tokens.push({ type: 'op', value: ch, pos: i });
      i++;
      continue;
    }

    throw new MathEngineError(`Unexpected character "${ch}" at position ${i + 1}.`);
  }

  tokens.push({ type: 'eof', value: '', pos: len });
  return tokens;
}

class Parser {
  private tokens: Token[];
  private pos = 0;
  private nodes = 0;
  private depth = 0;
  private autoClose: boolean;

  constructor(tokens: Token[], autoClose: boolean) {
    this.tokens = tokens;
    this.autoClose = autoClose;
  }

  private bumpNodes(): void {
    this.nodes++;
    if (this.nodes > MAX_AST_NODES) {
      throw new MathEngineError('Expression exceeds maximum complexity limit.');
    }
  }

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  private next(): Token {
    const t = this.tokens[this.pos];
    if (t.type !== 'eof') this.pos++;
    return t;
  }

  parse(): ExprNode {
    if (this.peek().type === 'eof') {
      throw new MathEngineError('Expression is empty.');
    }
    const expr = this.parseAddSub();
    if (this.peek().type !== 'eof') {
      const tok = this.peek();
      throw new MathEngineError(`Unexpected "${tok.value}" near position ${tok.pos + 1}.`);
    }
    return expr;
  }

  private parseAddSub(): ExprNode {
    let left = this.parseMulDiv();
    while (this.peek().type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.next().value as '+' | '-';
      const right = this.parseMulDiv();
      this.bumpNodes();
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private canStartImplicitMul(tok: Token): boolean {
    return tok.type === 'lparen' || tok.type === 'ident' || tok.type === 'num';
  }

  private parseMulDiv(): ExprNode {
    let left = this.parseUnary();
    while (true) {
      const tok = this.peek();
      if (tok.type === 'op' && (tok.value === '*' || tok.value === '/' || tok.value === 'mod')) {
        const op = this.next().value as '*' | '/' | 'mod';
        const right = this.parseUnary();
        this.bumpNodes();
        left = { kind: 'binary', op, left, right };
      } else if (this.canStartImplicitMul(tok)) {
        const right = this.parseUnary();
        this.bumpNodes();
        left = { kind: 'binary', op: '*', left, right };
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): ExprNode {
    const tok = this.peek();
    if (tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      this.next();
      const arg = this.parseUnary();
      this.bumpNodes();
      return { kind: 'unary', op: tok.value, arg };
    }
    return this.parsePower();
  }

  private parsePower(): ExprNode {
    let left = this.parsePostfix();
    if (this.peek().type === 'op' && this.peek().value === '^') {
      this.next();
      const right = this.parseUnary(); // Right-associative: 2^3^2 = 2^9, 2^-3 = 0.125
      this.bumpNodes();
      left = { kind: 'binary', op: '^', left, right };
    }
    return left;
  }

  private parsePostfix(): ExprNode {
    let node = this.parsePrimary();
    while (
      this.peek().type === 'op' &&
      (this.peek().value === '!' || this.peek().value === '%' || this.peek().value === '°')
    ) {
      const op = this.next().value as '!' | '%' | '°';
      this.bumpNodes();
      node = { kind: 'postfix', op, arg: node };
    }
    return node;
  }

  private parsePrimary(): ExprNode {
    const tok = this.peek();
    if (tok.type === 'num') {
      this.next();
      this.bumpNodes();
      return { kind: 'num', raw: tok.value };
    }

    if (tok.type === 'ident') {
      this.next();
      const lower = tok.value.toLowerCase();
      if (this.peek().type === 'lparen') {
        if (!ALLOWED_FUNCTIONS.has(lower)) {
          throw new MathEngineError(`Unknown function "${tok.value}".`);
        }
        this.next(); // consume '('
        this.depth++;
        if (this.depth > MAX_PAREN_DEPTH) {
          throw new MathEngineError('Parentheses nesting limit exceeded.');
        }
        const args: ExprNode[] = [];
        if (this.peek().type !== 'rparen' && this.peek().type !== 'eof') {
          args.push(this.parseAddSub());
          while (this.peek().type === 'comma') {
            this.next();
            args.push(this.parseAddSub());
          }
        }
        if (this.peek().type === 'rparen') {
          this.next();
        } else if (!this.autoClose) {
          throw new MathEngineError(`Missing closing parenthesis for "${tok.value}(".`);
        }
        this.depth--;
        this.bumpNodes();
        return { kind: 'call', name: lower, args };
      }
      if (ALLOWED_FUNCTIONS.has(lower) && lower !== 'e' && lower !== 'i') {
        throw new MathEngineError(`Function "${tok.value}" requires parentheses, e.g. ${tok.value}(x).`);
      }
      this.bumpNodes();
      return { kind: 'ident', name: tok.value };
    }

    if (tok.type === 'lparen') {
      this.next();
      this.depth++;
      if (this.depth > MAX_PAREN_DEPTH) {
        throw new MathEngineError('Parentheses nesting limit exceeded.');
      }
      const inner = this.parseAddSub();
      if (this.peek().type === 'rparen') {
        this.next();
      } else if (!this.autoClose) {
        throw new MathEngineError('Unmatched opening parenthesis "(".');
      }
      this.depth--;
      return inner;
    }

    throw new MathEngineError(
      tok.type === 'eof' ? 'Incomplete expression.' : `Unexpected "${tok.value}" near position ${tok.pos + 1}.`,
    );
  }
}

export function parseExpression(raw: string, autoClose = true): ExprNode {
  if (raw.length > MAX_EXPR_LENGTH) {
    throw new MathEngineError(`Expression is too long (maximum ${MAX_EXPR_LENGTH} characters).`);
  }
  const normalized = normalizeExpression(raw);
  if (!normalized) {
    throw new MathEngineError('Expression is empty.');
  }
  const tokens = tokenize(normalized);
  const parser = new Parser(tokens, autoClose);
  return parser.parse();
}

export interface EvalContext {
  angleMode: AngleMode;
  ans?: Dec;
  variables?: Record<string, Dec>;
}

interface CVal {
  re: Dec;
  im: Dec;
}

function cReal(re: Dec): CVal {
  return { re, im: new CalcDecimal(0) };
}

function isReal(v: CVal): boolean {
  return v.im.abs().lte(ZERO_TOL);
}

function cleanDec(d: Dec): Dec {
  if (!d.isFinite()) return d;
  if (d.abs().lte(ZERO_TOL)) return new CalcDecimal(0);
  return d;
}

function cleanC(v: CVal): CVal {
  return { re: cleanDec(v.re), im: cleanDec(v.im) };
}

function cAdd(a: CVal, b: CVal): CVal {
  return { re: a.re.plus(b.re), im: a.im.plus(b.im) };
}

function cSub(a: CVal, b: CVal): CVal {
  return { re: a.re.minus(b.re), im: a.im.minus(b.im) };
}

function cMul(a: CVal, b: CVal): CVal {
  return {
    re: a.re.mul(b.re).minus(a.im.mul(b.im)),
    im: a.re.mul(b.im).plus(a.im.mul(b.re)),
  };
}

function cDiv(a: CVal, b: CVal): CVal {
  const denom = b.re.mul(b.re).plus(b.im.mul(b.im));
  if (denom.isZero()) {
    throw new MathEngineError('Division by zero.');
  }
  return {
    re: a.re.mul(b.re).plus(a.im.mul(b.im)).div(denom),
    im: a.im.mul(b.re).minus(a.re.mul(b.im)).div(denom),
  };
}

function cAbs(a: CVal): Dec {
  if (isReal(a)) return a.re.abs();
  return CalcDecimal.hypot(a.re, a.im);
}

function cArg(a: CVal): Dec {
  const re = a.re.isZero() ? new CalcDecimal(0) : a.re;
  const im = a.im.isZero() ? new CalcDecimal(0) : a.im;
  return CalcDecimal.atan2(im, re);
}

function cExp(z: CVal): CVal {
  const ea = z.re.exp();
  return { re: ea.mul(z.im.cos()), im: ea.mul(z.im.sin()) };
}

function cLn(z: CVal): CVal {
  const r = cAbs(z);
  if (r.isZero()) throw new MathEngineError('Logarithm of zero is undefined.');
  return { re: r.ln(), im: cArg(z) };
}

function cPow(base: CVal, exp: CVal): CVal {
  if (isReal(base) && isReal(exp)) {
    if (base.re.isZero()) {
      if (exp.re.isZero()) return cReal(new CalcDecimal(1));
      if (exp.re.isNeg()) throw new MathEngineError('Division by zero (zero to negative power).');
      return cReal(new CalcDecimal(0));
    }
    if (base.re.isPos() || exp.re.isInteger()) {
      return cReal(base.re.pow(exp.re));
    }
  }
  if (cAbs(base).isZero()) {
    if (exp.re.gt(0)) return cReal(new CalcDecimal(0));
    throw new MathEngineError('Undefined zero exponentiation.');
  }
  return cExp(cMul(exp, cLn(base)));
}

function factorialDec(n: Dec): Dec {
  if (!n.isInteger() || n.isNeg()) {
    throw new MathEngineError('Factorial requires a non-negative integer.');
  }
  if (n.gt(MAX_FACTORIAL)) {
    throw new MathEngineError(`Factorial limit exceeded (maximum ${MAX_FACTORIAL}!).`);
  }
  const k = n.toNumber();
  let acc = new CalcDecimal(1);
  for (let i = 2; i <= k; i++) {
    acc = acc.mul(i);
  }
  return acc;
}

function gcdInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

function toRad(v: Dec, mode: AngleMode): Dec {
  if (mode === 'DEG') return v.mul(DEG_TO_RAD);
  if (mode === 'GRAD') return v.mul(GRAD_TO_RAD);
  return v;
}

function fromRad(v: Dec, mode: AngleMode): Dec {
  if (mode === 'DEG') return v.div(DEG_TO_RAD);
  if (mode === 'GRAD') return v.div(GRAD_TO_RAD);
  return v;
}

function expectReal(v: CVal, fnName: string): Dec {
  if (!isReal(v)) {
    throw new MathEngineError(`${fnName} requires a real argument.`);
  }
  return v.re;
}

function expectArity(name: string, args: CVal[], min: number, max = min): void {
  if (args.length < min || args.length > max) {
    throw new MathEngineError(
      min === max
        ? `${name} expects ${min} argument${min === 1 ? '' : 's'}.`
        : `${name} expects between ${min} and ${max} arguments.`,
    );
  }
}

function evalNodeComplex(node: ExprNode, ctx: EvalContext): CVal {
  switch (node.kind) {
    case 'num':
      return cReal(new CalcDecimal(node.raw));
    case 'ident': {
      const lower = node.name.toLowerCase();
      if (lower === 'pi') return cReal(PI);
      if (lower === 'e') return cReal(E_CONST);
      if (lower === 'tau') return cReal(TAU);
      if (lower === 'phi') return cReal(PHI);
      if (lower === 'i') return { re: new CalcDecimal(0), im: new CalcDecimal(1) };
      if (lower === 'infinity' || lower === 'inf') return cReal(new CalcDecimal(Infinity));
      if (lower === 'ans') return cReal(ctx.ans ?? new CalcDecimal(0));
      if (ctx.variables) {
        if (Object.prototype.hasOwnProperty.call(ctx.variables, node.name)) {
          return cReal(ctx.variables[node.name]);
        }
        const ciKey = Object.keys(ctx.variables).find((k) => k.toLowerCase() === lower);
        if (ciKey) return cReal(ctx.variables[ciKey]);
      }
      throw new MathEngineError(`Undefined variable "${node.name}".`);
    }
    case 'unary': {
      const v = evalNodeComplex(node.arg, ctx);
      if (node.op !== '-') return v;
      return {
        re: v.re.isZero() ? new CalcDecimal(0) : v.re.neg(),
        im: v.im.isZero() ? new CalcDecimal(0) : v.im.neg(),
      };
    }
    case 'postfix': {
      const v = evalNodeComplex(node.arg, ctx);
      if (node.op === '!') {
        return cReal(factorialDec(expectReal(v, 'Factorial')));
      }
      if (node.op === '%') {
        return { re: v.re.div(100), im: v.im.div(100) };
      }
      if (node.op === '°') {
        const r = expectReal(v, 'Degree symbol');
        if (ctx.angleMode === 'DEG') return cReal(r);
        if (ctx.angleMode === 'RAD') return cReal(r.mul(DEG_TO_RAD));
        return cReal(r.mul(10).div(9));
      }
      throw new MathEngineError('Unsupported postfix operator.');
    }
    case 'binary': {
      const l = evalNodeComplex(node.left, ctx);
      const r = evalNodeComplex(node.right, ctx);
      switch (node.op) {
        case '+':
          return cAdd(l, r);
        case '-':
          return cSub(l, r);
        case '*':
          return cMul(l, r);
        case '/':
          return cDiv(l, r);
        case '^':
          return cPow(l, r);
        case 'mod': {
          const a = expectReal(l, 'mod');
          const b = expectReal(r, 'mod');
          if (b.isZero()) throw new MathEngineError('Modulus by zero.');
          return cReal(a.mod(b));
        }
      }
      break;
    }
    case 'call': {
      const args = node.args.map((a) => evalNodeComplex(a, ctx));
      const fn = node.name;
      switch (fn) {
        case 'sin': {
          expectArity(fn, args, 1);
          const x = toRad(expectReal(args[0], fn), ctx.angleMode);
          return cReal(cleanDec(x.sin()));
        }
        case 'cos': {
          expectArity(fn, args, 1);
          const x = toRad(expectReal(args[0], fn), ctx.angleMode);
          return cReal(cleanDec(x.cos()));
        }
        case 'tan': {
          expectArity(fn, args, 1);
          const x = toRad(expectReal(args[0], fn), ctx.angleMode);
          const c = cleanDec(x.cos());
          if (c.isZero()) throw new MathEngineError('Tangent is undefined at this angle.');
          return cReal(cleanDec(x.sin().div(c)));
        }
        case 'csc': {
          expectArity(fn, args, 1);
          const s = cleanDec(toRad(expectReal(args[0], fn), ctx.angleMode).sin());
          if (s.isZero()) throw new MathEngineError('Cosecant is undefined at this angle.');
          return cReal(new CalcDecimal(1).div(s));
        }
        case 'sec': {
          expectArity(fn, args, 1);
          const c = cleanDec(toRad(expectReal(args[0], fn), ctx.angleMode).cos());
          if (c.isZero()) throw new MathEngineError('Secant is undefined at this angle.');
          return cReal(new CalcDecimal(1).div(c));
        }
        case 'cot': {
          expectArity(fn, args, 1);
          const x = toRad(expectReal(args[0], fn), ctx.angleMode);
          const s = cleanDec(x.sin());
          if (s.isZero()) throw new MathEngineError('Cotangent is undefined at this angle.');
          return cReal(cleanDec(x.cos().div(s)));
        }
        case 'asin': {
          expectArity(fn, args, 1);
          const x = expectReal(args[0], fn);
          if (x.lt(-1) || x.gt(1)) throw new MathEngineError('asin domain is [-1, 1].');
          return cReal(fromRad(x.asin(), ctx.angleMode));
        }
        case 'acos': {
          expectArity(fn, args, 1);
          const x = expectReal(args[0], fn);
          if (x.lt(-1) || x.gt(1)) throw new MathEngineError('acos domain is [-1, 1].');
          return cReal(fromRad(x.acos(), ctx.angleMode));
        }
        case 'atan': {
          expectArity(fn, args, 1);
          return cReal(fromRad(expectReal(args[0], fn).atan(), ctx.angleMode));
        }
        case 'sinh': {
          expectArity(fn, args, 1);
          return cReal(expectReal(args[0], fn).sinh());
        }
        case 'cosh': {
          expectArity(fn, args, 1);
          return cReal(expectReal(args[0], fn).cosh());
        }
        case 'tanh': {
          expectArity(fn, args, 1);
          return cReal(expectReal(args[0], fn).tanh());
        }
        case 'asinh': {
          expectArity(fn, args, 1);
          return cReal(expectReal(args[0], fn).asinh());
        }
        case 'acosh': {
          expectArity(fn, args, 1);
          const x = expectReal(args[0], fn);
          if (x.lt(1)) throw new MathEngineError('acosh domain is [1, ∞).');
          return cReal(x.acosh());
        }
        case 'atanh': {
          expectArity(fn, args, 1);
          const x = expectReal(args[0], fn);
          if (x.lte(-1) || x.gte(1)) throw new MathEngineError('atanh domain is (-1, 1).');
          return cReal(x.atanh());
        }
        case 'ln': {
          expectArity(fn, args, 1);
          if (isReal(args[0])) {
            if (args[0].re.lte(0)) throw new MathEngineError('ln requires a strictly positive real number.');
            return cReal(args[0].re.ln());
          }
          return cLn(args[0]);
        }
        case 'log':
        case 'log10': {
          expectArity(fn, args, 1, 2);
          const x = expectReal(args[0], fn);
          if (x.lte(0)) throw new MathEngineError('log requires a strictly positive number.');
          if (args.length === 2) {
            const base = expectReal(args[1], fn);
            if (base.lte(0) || base.eq(1)) throw new MathEngineError('Logarithm base must be > 0 and ≠ 1.');
            return cReal(x.ln().div(base.ln()));
          }
          return cReal(x.log(10));
        }
        case 'log2': {
          expectArity(fn, args, 1);
          const x = expectReal(args[0], fn);
          if (x.lte(0)) throw new MathEngineError('log2 requires a strictly positive number.');
          return cReal(x.log(2));
        }
        case 'exp': {
          expectArity(fn, args, 1);
          return isReal(args[0]) ? cReal(args[0].re.exp()) : cExp(args[0]);
        }
        case 'sqrt': {
          expectArity(fn, args, 1);
          if (isReal(args[0])) {
            if (args[0].re.gte(0)) return cReal(args[0].re.sqrt());
            return { re: new CalcDecimal(0), im: args[0].re.neg().sqrt() };
          }
          return cPow(args[0], cReal(new CalcDecimal('0.5')));
        }
        case 'cbrt': {
          expectArity(fn, args, 1);
          if (isReal(args[0])) return cReal(args[0].re.cbrt());
          return cPow(args[0], cReal(new CalcDecimal(1).div(3)));
        }
        case 'root':
        case 'nthroot': {
          expectArity(fn, args, 2);
          const x = expectReal(args[0], fn);
          const n = expectReal(args[1], fn);
          if (n.isZero()) throw new MathEngineError('Root degree cannot be zero.');
          if (x.isNeg() && n.isInteger() && n.mod(2).abs().eq(1)) {
            return cReal(x.abs().pow(new CalcDecimal(1).div(n)).neg());
          }
          if (x.isNeg()) return cPow(args[0], cReal(new CalcDecimal(1).div(n)));
          return cReal(x.pow(new CalcDecimal(1).div(n)));
        }
        case 'pow': {
          expectArity(fn, args, 2);
          return cPow(args[0], args[1]);
        }
        case 'abs': {
          expectArity(fn, args, 1);
          return cReal(cAbs(args[0]));
        }
        case 'floor': {
          expectArity(fn, args, 1);
          return cReal(expectReal(args[0], fn).floor());
        }
        case 'ceil': {
          expectArity(fn, args, 1);
          return cReal(expectReal(args[0], fn).ceil());
        }
        case 'round': {
          expectArity(fn, args, 1, 2);
          const x = expectReal(args[0], fn);
          if (args.length === 2) {
            const dp = Math.max(0, Math.min(30, expectReal(args[1], fn).toNumber()));
            return cReal(x.toDecimalPlaces(dp));
          }
          return cReal(x.round());
        }
        case 'sign': {
          expectArity(fn, args, 1);
          const x = expectReal(args[0], fn);
          return cReal(new CalcDecimal(x.isZero() ? 0 : x.isPos() ? 1 : -1));
        }
        case 'mod': {
          expectArity(fn, args, 2);
          const a = expectReal(args[0], fn);
          const b = expectReal(args[1], fn);
          if (b.isZero()) throw new MathEngineError('Modulus by zero.');
          return cReal(a.mod(b));
        }
        case 'ncr': {
          expectArity(fn, args, 2);
          const n = expectReal(args[0], fn);
          const r = expectReal(args[1], fn);
          if (!n.isInteger() || !r.isInteger() || n.isNeg() || r.isNeg()) {
            throw new MathEngineError('nCr requires non-negative integers.');
          }
          if (r.gt(n)) return cReal(new CalcDecimal(0));
          return cReal(factorialDec(n).div(factorialDec(r).mul(factorialDec(n.minus(r)))));
        }
        case 'npr': {
          expectArity(fn, args, 2);
          const n = expectReal(args[0], fn);
          const r = expectReal(args[1], fn);
          if (!n.isInteger() || !r.isInteger() || n.isNeg() || r.isNeg()) {
            throw new MathEngineError('nPr requires non-negative integers.');
          }
          if (r.gt(n)) return cReal(new CalcDecimal(0));
          return cReal(factorialDec(n).div(factorialDec(n.minus(r))));
        }
        case 'min': {
          expectArity(fn, args, 1, 100);
          return cReal(CalcDecimal.min(...args.map((a) => expectReal(a, fn))));
        }
        case 'max': {
          expectArity(fn, args, 1, 100);
          return cReal(CalcDecimal.max(...args.map((a) => expectReal(a, fn))));
        }
        case 'gcd': {
          expectArity(fn, args, 2);
          const a = expectReal(args[0], fn);
          const b = expectReal(args[1], fn);
          if (!a.isInteger() || !b.isInteger()) throw new MathEngineError('gcd requires integers.');
          return cReal(new CalcDecimal(gcdInt(BigInt(a.toFixed(0)), BigInt(b.toFixed(0))).toString()));
        }
        case 'lcm': {
          expectArity(fn, args, 2);
          const a = expectReal(args[0], fn);
          const b = expectReal(args[1], fn);
          if (!a.isInteger() || !b.isInteger()) throw new MathEngineError('lcm requires integers.');
          const ba = BigInt(a.toFixed(0));
          const bb = BigInt(b.toFixed(0));
          const g = gcdInt(ba, bb);
          return cReal(new CalcDecimal(g === 0n ? '0' : ((ba < 0n ? -ba : ba) / g * (bb < 0n ? -bb : bb)).toString()));
        }
        case 're': {
          expectArity(fn, args, 1);
          return cReal(args[0].re);
        }
        case 'im': {
          expectArity(fn, args, 1);
          return cReal(args[0].im);
        }
        case 'arg': {
          expectArity(fn, args, 1);
          return cReal(fromRad(cArg(args[0]), ctx.angleMode));
        }
        case 'conj': {
          expectArity(fn, args, 1);
          return { re: args[0].re, im: args[0].im.neg() };
        }
        case 'deg': {
          expectArity(fn, args, 1);
          return cReal(expectReal(args[0], fn).div(DEG_TO_RAD));
        }
        case 'rad': {
          expectArity(fn, args, 1);
          return cReal(expectReal(args[0], fn).mul(DEG_TO_RAD));
        }
        case 'rand': {
          expectArity(fn, args, 0);
          return cReal(new CalcDecimal(Math.random()));
        }
        case 'fact':
        case 'factorial': {
          expectArity(fn, args, 1);
          return cReal(factorialDec(expectReal(args[0], fn)));
        }
        default:
          throw new MathEngineError(`Unsupported function "${fn}".`);
      }
    }
  }
  throw new MathEngineError('Unable to evaluate expression.');
}

const SI_PREFIXES: Record<number, string> = {
  [-18]: 'a',
  [-15]: 'f',
  [-12]: 'p',
  [-9]: 'n',
  [-6]: 'μ',
  [-3]: 'm',
  [3]: 'k',
  [6]: 'M',
  [9]: 'G',
  [12]: 'T',
  [15]: 'P',
  [18]: 'E',
};

function trimTrailingZeros(s: string): string {
  if (!s.includes('.')) return s;
  return s.replace(/\.?0+$/, '');
}

export function formatDecimal(
  raw: Dec,
  options: { precision?: number; notation?: NotationMode } = {},
): { text: string; plain: string; latex: string; siPrefix?: string } {
  const precision = Math.max(2, Math.min(20, options.precision ?? 10));
  const notation = options.notation ?? 'NORM';
  const d = cleanDec(raw);

  if (d.isNaN()) return { text: 'Undefined', plain: 'NaN', latex: '\\text{Undefined}' };
  if (!d.isFinite()) {
    const sign = d.isNeg() ? '-' : '';
    return { text: `${sign}∞`, plain: `${sign}Infinity`, latex: `${sign}\\infty` };
  }
  if (d.isZero()) return { text: '0', plain: '0', latex: '0' };

  const abs = d.abs();
  const useSci =
    notation === 'SCI' ||
    (notation === 'NORM' && (abs.gte(new CalcDecimal(10).pow(Math.max(precision, 10))) || abs.lt('1e-6')));

  if (notation === 'ENG') {
    const exp = d.e;
    const engExp = Math.floor(exp / 3) * 3;
    const mantissa = trimTrailingZeros(d.div(new CalcDecimal(10).pow(engExp)).toPrecision(precision));
    const siPrefix = SI_PREFIXES[engExp];
    if (engExp === 0) {
      return { text: mantissa, plain: mantissa, latex: mantissa };
    }
    return {
      text: `${mantissa} × 10^${engExp}`,
      plain: `${mantissa}e${engExp}`,
      latex: `${mantissa} \\times 10^{${engExp}}`,
      siPrefix,
    };
  }

  if (useSci) {
    const exp = d.e;
    const mantissa = trimTrailingZeros(d.div(new CalcDecimal(10).pow(exp)).toPrecision(precision));
    return {
      text: `${mantissa} × 10^${exp}`,
      plain: `${mantissa}e${exp}`,
      latex: `${mantissa} \\times 10^{${exp}}`,
    };
  }

  const rounded = d.toSignificantDigits(precision);
  const plain = trimTrailingZeros(rounded.toFixed(Math.max(0, precision - Math.min(0, rounded.e) + 1)));
  return { text: plain, plain, latex: plain };
}

function approxRational(val: Dec, maxDen = 10000, tol = new CalcDecimal('1e-12')): [number, number] | null {
  if (!val.isFinite()) return null;
  const sign = val.isNeg() ? -1 : 1;
  const x = val.abs();
  if (x.gt(1e7)) return null;

  let h1 = 1;
  let h0 = 0;
  let k1 = 0;
  let k0 = 1;
  let b = x;

  for (let i = 0; i < 32; i++) {
    const a = b.floor();
    const aNum = a.toNumber();
    const h2 = aNum * h1 + h0;
    const k2 = aNum * k1 + k0;
    if (k2 > maxDen) break;
    h0 = h1;
    h1 = h2;
    k0 = k1;
    k1 = k2;
    const approx = new CalcDecimal(h1).div(k1);
    if (approx.minus(x).abs().lte(tol.mul(CalcDecimal.max(1, x)))) {
      if (k1 === 1) return null; // integer already exact
      return [sign * h1, k1];
    }
    const frac = b.minus(a);
    if (frac.isZero()) break;
    b = new CalcDecimal(1).div(frac);
  }
  return null;
}

export function toExactForm(val: Dec): { text: string; latex: string } | null {
  const d = cleanDec(val);
  if (!d.isFinite() || d.isZero() || d.isInteger()) return null;

  // Check pure rational
  const rat = approxRational(d, 10000, new CalcDecimal('1e-15'));
  if (rat) {
    const [p, q] = rat;
    return {
      text: `${p}/${q}`,
      latex: p < 0 ? `-\\frac{${-p}}{${q}}` : `\\frac{${p}}{${q}}`,
    };
  }

  // Check rational multiple of pi
  const piRatio = d.div(PI);
  const piInt = piRatio.round();
  if (piRatio.minus(piInt).abs().lte('1e-15') && !piInt.isZero() && piInt.abs().lte(100)) {
    const n = piInt.toNumber();
    const prefix = n === 1 ? '' : n === -1 ? '-' : `${n}`;
    return { text: `${prefix}π`, latex: `${prefix}\\pi` };
  }
  const piRat = approxRational(piRatio, 240, new CalcDecimal('1e-15'));
  if (piRat) {
    const [p, q] = piRat;
    const absP = Math.abs(p);
    const num = absP === 1 ? 'π' : `${absP}π`;
    const numTex = absP === 1 ? '\\pi' : `${absP}\\pi`;
    return {
      text: `${p < 0 ? '-' : ''}${num}/${q}`,
      latex: `${p < 0 ? '-' : ''}\\frac{${numTex}}{${q}}`,
    };
  }

  // Check rational multiple of sqrt(k) for square-free k
  const radicals = [2, 3, 5, 6, 7, 10, 11, 13, 14, 15];
  for (const k of radicals) {
    const ratio = d.div(new CalcDecimal(k).sqrt());
    const intR = ratio.round();
    if (ratio.minus(intR).abs().lte('1e-15') && !intR.isZero() && intR.abs().lte(24)) {
      const n = intR.toNumber();
      const prefix = n === 1 ? '' : n === -1 ? '-' : `${n}`;
      return { text: `${prefix}√${k}`, latex: `${prefix}\\sqrt{${k}}` };
    }
    const rRat = approxRational(ratio, 24, new CalcDecimal('1e-15'));
    if (rRat) {
      const [p, q] = rRat;
      const absP = Math.abs(p);
      const num = absP === 1 ? `√${k}` : `${absP}√${k}`;
      const numTex = absP === 1 ? `\\sqrt{${k}}` : `${absP}\\sqrt{${k}}`;
      return {
        text: `${p < 0 ? '-' : ''}${num}/${q}`,
        latex: `${p < 0 ? '-' : ''}\\frac{${numTex}}{${q}}`,
      };
    }
  }

  return null;
}

export interface EvalResult {
  formatted: string;
  plain: string;
  latex: string;
  exactText?: string;
  exactLatex?: string;
  siPrefix?: string;
  isComplex: boolean;
  isExact: boolean;
  decimal?: Dec;
  complex?: { re: Dec; im: Dec };
  assignedVar?: { name: string; value: string };
}

export function extractAssignment(raw: string): { name: string; rhs: string } | null {
  const match = raw.trim().match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.+)$/);
  if (!match) return null;
  const [, name, rhs] = match;
  if (RESERVED_NAMES.has(name.toLowerCase())) {
    throw new MathEngineError(`"${name}" is reserved and cannot be used as a variable name.`);
  }
  return { name, rhs };
}

export function evaluateExpression(
  raw: string,
  options: {
    angleMode: AngleMode;
    precision?: number;
    notation?: NotationMode;
    ans?: string | Dec;
    variables?: Record<string, string | Dec>;
    autoClose?: boolean;
  },
): EvalResult {
  const assignment = extractAssignment(raw);
  const exprStr = assignment ? assignment.rhs : raw;
  const ast = parseExpression(exprStr, options.autoClose ?? true);

  const decVars: Record<string, Dec> = {};
  if (options.variables) {
    for (const [k, v] of Object.entries(options.variables)) {
      decVars[k] = typeof v === 'string' ? new CalcDecimal(v) : v;
    }
  }
  const ansDec =
    options.ans === undefined
      ? new CalcDecimal(0)
      : typeof options.ans === 'string'
        ? new CalcDecimal(options.ans || '0')
        : options.ans;

  const val = cleanC(evalNodeComplex(ast, { angleMode: options.angleMode, ans: ansDec, variables: decVars }));
  const precision = options.precision ?? 10;
  const notation = options.notation ?? 'NORM';

  if (!isReal(val)) {
    const reFmt = formatDecimal(val.re, { precision, notation });
    const imAbsFmt = formatDecimal(val.im.abs(), { precision, notation });
    const imSign = val.im.isNeg() ? '-' : '+';
    const imCoeff = imAbsFmt.plain === '1' ? '' : imAbsFmt.text;
    const imCoeffTex = imAbsFmt.plain === '1' ? '' : imAbsFmt.latex;
    const formatted = val.re.isZero()
      ? `${val.im.isNeg() ? '-' : ''}${imCoeff}i`
      : `${reFmt.text} ${imSign} ${imCoeff}i`;
    const latex = val.re.isZero()
      ? `${val.im.isNeg() ? '-' : ''}${imCoeffTex}i`
      : `${reFmt.latex} ${imSign} ${imCoeffTex}i`;
    return {
      formatted,
      plain: formatted.replace(/ × 10\^/g, 'e'),
      latex,
      isComplex: true,
      isExact: false,
      complex: val,
    };
  }

  const fmt = formatDecimal(val.re, { precision, notation });
  const exact = toExactForm(val.re);
  const isExact = Boolean(exact) || val.re.isInteger();
  return {
    formatted: fmt.text,
    plain: fmt.plain,
    latex: fmt.latex,
    exactText: exact?.text,
    exactLatex: exact?.latex,
    siPrefix: fmt.siPrefix,
    isComplex: false,
    isExact,
    decimal: val.re,
    assignedVar: assignment ? { name: assignment.name, value: val.re.toString() } : undefined,
  };
}

export function compileRealFunction(
  raw: string,
  angleMode: AngleMode,
  variables: Record<string, number> = {},
): (x: number) => number {
  const ast = parseExpression(raw, true);
  const angleScale = angleMode === 'DEG' ? Math.PI / 180 : angleMode === 'GRAD' ? Math.PI / 200 : 1;

  const evalNum = (node: ExprNode, x: number): number => {
    switch (node.kind) {
      case 'num':
        return Number(node.raw);
      case 'ident': {
        const lower = node.name.toLowerCase();
        if (lower === 'x') return x;
        if (lower === 'pi') return Math.PI;
        if (lower === 'e') return Math.E;
        if (lower === 'tau') return Math.PI * 2;
        if (lower === 'phi') return (1 + Math.sqrt(5)) / 2;
        if (lower === 'infinity' || lower === 'inf') return Infinity;
        if (Object.prototype.hasOwnProperty.call(variables, node.name)) return variables[node.name];
        return NaN;
      }
      case 'unary': {
        const v = evalNum(node.arg, x);
        return node.op === '-' ? -v : v;
      }
      case 'postfix': {
        const v = evalNum(node.arg, x);
        if (node.op === '%') return v / 100;
        if (node.op === '°') return angleMode === 'RAD' ? (v * Math.PI) / 180 : v;
        if (node.op === '!') {
          if (!Number.isInteger(v) || v < 0 || v > 170) return NaN;
          let acc = 1;
          for (let i = 2; i <= v; i++) acc *= i;
          return acc;
        }
        return NaN;
      }
      case 'binary': {
        const l = evalNum(node.left, x);
        const r = evalNum(node.right, x);
        switch (node.op) {
          case '+':
            return l + r;
          case '-':
            return l - r;
          case '*':
            return l * r;
          case '/':
            return r === 0 ? NaN : l / r;
          case '^':
            return Math.pow(l, r);
          case 'mod':
            return r === 0 ? NaN : l % r;
        }
        return NaN;
      }
      case 'call': {
        const a = node.args.map((arg) => evalNum(arg, x));
        switch (node.name) {
          case 'sin':
            return Math.sin(a[0] * angleScale);
          case 'cos':
            return Math.cos(a[0] * angleScale);
          case 'tan':
            return Math.tan(a[0] * angleScale);
          case 'csc':
            return 1 / Math.sin(a[0] * angleScale);
          case 'sec':
            return 1 / Math.cos(a[0] * angleScale);
          case 'cot':
            return 1 / Math.tan(a[0] * angleScale);
          case 'asin':
            return Math.asin(a[0]) / angleScale;
          case 'acos':
            return Math.acos(a[0]) / angleScale;
          case 'atan':
            return Math.atan(a[0]) / angleScale;
          case 'sinh':
            return Math.sinh(a[0]);
          case 'cosh':
            return Math.cosh(a[0]);
          case 'tanh':
            return Math.tanh(a[0]);
          case 'asinh':
            return Math.asinh(a[0]);
          case 'acosh':
            return Math.acosh(a[0]);
          case 'atanh':
            return Math.atanh(a[0]);
          case 'ln':
            return Math.log(a[0]);
          case 'log':
          case 'log10':
            return a.length === 2 ? Math.log(a[0]) / Math.log(a[1]) : Math.log10(a[0]);
          case 'log2':
            return Math.log2(a[0]);
          case 'exp':
            return Math.exp(a[0]);
          case 'sqrt':
            return Math.sqrt(a[0]);
          case 'cbrt':
            return Math.cbrt(a[0]);
          case 'root':
          case 'nthroot':
            return a[0] < 0 && a[1] % 2 === 1 ? -Math.pow(-a[0], 1 / a[1]) : Math.pow(a[0], 1 / a[1]);
          case 'pow':
            return Math.pow(a[0], a[1]);
          case 'abs':
            return Math.abs(a[0]);
          case 'floor':
            return Math.floor(a[0]);
          case 'ceil':
            return Math.ceil(a[0]);
          case 'round':
            return Math.round(a[0]);
          case 'sign':
            return Math.sign(a[0]);
          case 'min':
            return Math.min(...a);
          case 'max':
            return Math.max(...a);
          case 'mod':
            return a[0] % a[1];
          case 'deg':
            return (a[0] * 180) / Math.PI;
          case 'rad':
            return (a[0] * Math.PI) / 180;
          default:
            return NaN;
        }
      }
    }
  };

  return (x: number) => {
    try {
      const y = evalNum(ast, x);
      return Number.isFinite(y) ? y : NaN;
    } catch {
      return NaN;
    }
  };
}

function nodeToLatex(node: ExprNode, parentPrec = 0): string {
  switch (node.kind) {
    case 'num': {
      const m = node.raw.match(/^([0-9.]+)[eE]([+-]?[0-9]+)$/);
      if (m) return `${m[1]} \\times 10^{${m[2]}}`;
      return node.raw;
    }
    case 'ident': {
      const lower = node.name.toLowerCase();
      if (lower === 'pi') return '\\pi';
      if (lower === 'tau') return '\\tau';
      if (lower === 'phi') return '\\varphi';
      if (lower === 'infinity' || lower === 'inf') return '\\infty';
      if (lower === 'ans') return '\\mathrm{Ans}';
      return node.name;
    }
    case 'unary': {
      const inner = nodeToLatex(node.arg, 3);
      return `${node.op}${inner}`;
    }
    case 'postfix': {
      const inner = nodeToLatex(node.arg, 5);
      if (node.op === '%') return `${inner}\\%`;
      if (node.op === '°') return `${inner}^{\\circ}`;
      return `${inner}!`;
    }
    case 'binary': {
      if (node.op === '/') {
        return `\\frac{${nodeToLatex(node.left, 0)}}{${nodeToLatex(node.right, 0)}}`;
      }
      if (node.op === '^') {
        const base =
          node.left.kind === 'binary' || node.left.kind === 'unary'
            ? `\\left(${nodeToLatex(node.left, 0)}\\right)`
            : nodeToLatex(node.left, 5);
        return `{${base}}^{${nodeToLatex(node.right, 0)}}`;
      }
      const prec = node.op === '+' || node.op === '-' ? 1 : 2;
      const opTex =
        node.op === '*' ? ' \\times ' : node.op === 'mod' ? ' \\bmod ' : ` ${node.op} `;
      const s = `${nodeToLatex(node.left, prec)}${opTex}${nodeToLatex(
        node.right,
        prec + (node.op === '-' ? 1 : 0),
      )}`;
      return prec < parentPrec ? `\\left(${s}\\right)` : s;
    }
    case 'call': {
      const argsTex = node.args.map((a) => nodeToLatex(a, 0));
      if (node.name === 'sqrt') return `\\sqrt{${argsTex[0] ?? ''}}`;
      if (node.name === 'cbrt') return `\\sqrt[3]{${argsTex[0] ?? ''}}`;
      if (node.name === 'root' || node.name === 'nthroot') {
        return `\\sqrt[${argsTex[1] ?? ''}]{${argsTex[0] ?? ''}}`;
      }
      if (node.name === 'abs') return `\\left|${argsTex[0] ?? ''}\\right|`;
      if (node.name === 'floor') return `\\lfloor ${argsTex[0] ?? ''} \\rfloor`;
      if (node.name === 'ceil') return `\\lceil ${argsTex[0] ?? ''} \\rceil`;
      if (node.name === 'ncr') return `\\binom{${argsTex[0] ?? ''}}{${argsTex[1] ?? ''}}`;
      if (node.name === 'log2') return `\\log_2\\left(${argsTex[0] ?? ''}\\right)`;
      const invMap: Record<string, string> = {
        asin: '\\sin^{-1}',
        acos: '\\cos^{-1}',
        atan: '\\tan^{-1}',
        asinh: '\\sinh^{-1}',
        acosh: '\\cosh^{-1}',
        atanh: '\\tanh^{-1}',
      };
      const fnTex = invMap[node.name] ?? `\\operatorname{${node.name}}`;
      return `${fnTex}\\left(${argsTex.join(', ')}\\right)`;
    }
  }
}

export function expressionToLatex(raw: string): string | null {
  try {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > MAX_EXPR_LENGTH) return null;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0 && trimmed.indexOf('=', eqIdx + 1) === -1) {
      const lhs = parseExpression(trimmed.slice(0, eqIdx), true);
      const rhs = parseExpression(trimmed.slice(eqIdx + 1), true);
      return `${nodeToLatex(lhs)} = ${nodeToLatex(rhs)}`;
    }
    const ast = parseExpression(trimmed, true);
    return nodeToLatex(ast);
  } catch {
    return null;
  }
}

export function formatNum(n: number, precision = 6): string {
  if (!Number.isFinite(n)) return Number.isNaN(n) ? 'Undefined' : n < 0 ? '-∞' : '∞';
  if (Math.abs(n) < 1e-12) return '0';
  return formatDecimal(new CalcDecimal(n), { precision }).text;
}
