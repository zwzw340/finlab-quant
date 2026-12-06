/**
 * 轻量因子表达式引擎
 *
 * 变量：CLOSE RET TURNOVER AMOUNT MV VOLUME MARKET
 * 时序：DELAY RETURNS MEAN SUM STDDEV TS_MAX TS_MIN TS_RANK SKEW KURT COUNT EMA CORR COV
 * 截面：RANK ZSCORE
 * 元素：ABS LOG SIGN SQRT EXP MAX MIN POW
 *
 * 语义：所有矩阵按 [股票 × 交易日] 行优先存储；窗口内出现非有限值则结果 NaN，
 * 因此上市前的区间会自然形成预热期。
 */
import { createMatrix, rolling, type Matrix } from './matrix';
import type { Series } from './series';

export type Node =
  | { t: 'num'; v: number }
  | { t: 'var'; name: string }
  | { t: 'un'; op: string; a: Node }
  | { t: 'bin'; op: string; a: Node; b: Node }
  | { t: 'call'; name: string; args: Node[] };

interface Token {
  k: 'num' | 'id' | 'op' | 'lp' | 'rp' | 'comma' | 'eof';
  v: string;
  p: number;
}

const PREC: Record<string, number> = {
  '||': 1,
  '&&': 2,
  '==': 3,
  '!=': 3,
  '>': 4,
  '>=': 4,
  '<': 4,
  '<=': 4,
  '+': 5,
  '-': 5,
  '*': 6,
  '/': 6,
  '^': 7,
  '**': 7,
};

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const m = /^\d*\.?\d+(?:[eE][+-]?\d+)?/.exec(src.slice(i));
      if (!m) throw new Error(`数字格式错误：位置 ${i}`);
      out.push({ k: 'num', v: m[0], p: i });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))!;
      out.push({ k: 'id', v: m[0], p: i });
      i += m[0].length;
      continue;
    }
    if (c === '(') {
      out.push({ k: 'lp', v: c, p: i });
      i++;
      continue;
    }
    if (c === ')') {
      out.push({ k: 'rp', v: c, p: i });
      i++;
      continue;
    }
    if (c === ',') {
      out.push({ k: 'comma', v: c, p: i });
      i++;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (['>=', '<=', '==', '!=', '&&', '||', '**'].includes(two)) {
      out.push({ k: 'op', v: two, p: i });
      i += 2;
      continue;
    }
    if ('+-*/^><!'.includes(c)) {
      out.push({ k: 'op', v: c, p: i });
      i++;
      continue;
    }
    throw new Error(`无法识别的字符 “${c}”（位置 ${i}）`);
  }
  out.push({ k: 'eof', v: '', p: src.length });
  return out;
}

class Parser {
  private i = 0;
  constructor(private readonly toks: Token[]) {}

  parse(): Node {
    const e = this.expr(0);
    if (this.peek().k !== 'eof') throw new Error(`多余的内容：位置 ${this.peek().p}`);
    return e;
  }

  private peek(): Token {
    return this.toks[this.i];
  }

  private next(): Token {
    return this.toks[this.i++];
  }

  private expect(k: Token['k'], v?: string): Token {
    const t = this.next();
    if (t.k !== k || (v !== undefined && t.v !== v)) {
      throw new Error(`期望 ${v ?? k}，得到 “${t.v}”（位置 ${t.p}）`);
    }
    return t;
  }

  private expr(minPrec: number): Node {
    let left = this.unary();
    for (;;) {
      const t = this.peek();
      if (t.k !== 'op') break;
      const prec = PREC[t.v];
      if (prec === undefined || prec < minPrec) break;
      this.next();
      const rightAssoc = t.v === '^' || t.v === '**';
      const right = this.expr(rightAssoc ? prec : prec + 1);
      left = { t: 'bin', op: t.v, a: left, b: right };
    }
    return left;
  }

  private unary(): Node {
    const t = this.peek();
    if (t.k === 'op' && (t.v === '-' || t.v === '+' || t.v === '!')) {
      this.next();
      return { t: 'un', op: t.v, a: this.unary() };
    }
    return this.primary();
  }

  private primary(): Node {
    const t = this.next();
    if (t.k === 'num') return { t: 'num', v: Number(t.v) };
    if (t.k === 'id') {
      if (this.peek().k === 'lp') {
        this.next();
        const args: Node[] = [];
        if (this.peek().k !== 'rp') {
          args.push(this.expr(0));
          while (this.peek().k === 'comma') {
            this.next();
            args.push(this.expr(0));
          }
        }
        this.expect('rp');
        return { t: 'call', name: t.v.toUpperCase(), args };
      }
      return { t: 'var', name: t.v.toUpperCase() };
    }
    if (t.k === 'lp') {
      const e = this.expr(0);
      this.expect('rp');
      return e;
    }
    throw new Error(`意外的符号 “${t.v}”（位置 ${t.p}）`);
  }
}

export function parseExpression(src: string): Node {
  if (!src.trim()) throw new Error('表达式为空');
  return new Parser(tokenize(src)).parse();
}

// ---------------------------------------------------------------------------
const VARS: Record<string, (s: Series) => Matrix> = {
  CLOSE: (s) => s.close,
  PRICE: (s) => s.close,
  RET: (s) => s.ret,
  RETURN: (s) => s.ret,
  TURNOVER: (s) => s.turnover,
  AMOUNT: (s) => s.amount,
  MV: (s) => s.mv,
  VOLUME: (s) => s.volume,
  MARKET: (s) => s.market,
};

const numArg = (n: Node): number => {
  if (n.t !== 'num') throw new Error('窗口参数必须是数字常量');
  return n.v;
};

const intArg = (n: Node): number => {
  const v = numArg(n);
  if (!Number.isInteger(v) || v < 1) throw new Error(`窗口必须是正整数：${v}`);
  return v;
};

function elementwise(a: Matrix, b: Matrix, fn: (x: number, y: number) => number): Matrix {
  const out = createMatrix(a.nS, a.nD);
  for (let k = 0; k < a.data.length; k++) {
    const x = a.data[k];
    const y = b.data[k];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const v = fn(x, y);
    out.data[k] = Number.isFinite(v) ? v : Number.NaN;
  }
  return out;
}

function crossSection(m: Matrix, fn: (vals: number[], idx: number) => void): Matrix {
  const out = createMatrix(m.nS, m.nD);
  const vals: number[] = [];
  for (let j = 0; j < m.nD; j++) {
    vals.length = 0;
    for (let i = 0; i < m.nS; i++) {
      const v = m.data[i * m.nD + j];
      if (Number.isFinite(v)) vals.push(v);
    }
    if (vals.length < 2) continue;
    fn(vals, j);
  }
  return out;
}

function rollingPair(
  a: Matrix,
  b: Matrix,
  n: number,
  reduce: (x: Float32Array, y: Float32Array) => number,
): Matrix {
  if (a.nS !== b.nS || a.nD !== b.nD) throw new Error('矩阵维度不一致');
  const out = createMatrix(a.nS, a.nD);
  const x = new Float32Array(n);
  const y = new Float32Array(n);
  for (let i = 0; i < a.nS; i++) {
    const base = i * a.nD;
    for (let j = n - 1; j < a.nD; j++) {
      let ok = true;
      for (let k = 0; k < n; k++) {
        const xv = a.data[base + j - n + 1 + k];
        const yv = b.data[base + j - n + 1 + k];
        if (!Number.isFinite(xv) || !Number.isFinite(yv)) {
          ok = false;
          break;
        }
        x[k] = xv;
        y[k] = yv;
      }
      out.data[base + j] = ok ? reduce(x, y) : Number.NaN;
    }
  }
  return out;
}

export interface EvalContext {
  series: Series;
}

export function evaluateAst(node: Node, ctx: EvalContext): Matrix {
  const s = ctx.series;
  switch (node.t) {
    case 'num':
      return filled(s.nS, s.nD, node.v);
    case 'var': {
      const get = VARS[node.name];
      if (!get) throw new Error(`未知变量：${node.name}`);
      return get(s);
    }
    case 'un': {
      const a = evaluateAst(node.a, ctx);
      if (node.op === '!') return elementwise(a, a, (x) => (x === 0 ? 1 : 0));
      if (node.op === '-') return scalar(a, (x) => -x);
      return a;
    }
    case 'bin': {
      const a = evaluateAst(node.a, ctx);
      const b = evaluateAst(node.b, ctx);
      switch (node.op) {
        case '+':
          return elementwise(a, b, (x, y) => x + y);
        case '-':
          return elementwise(a, b, (x, y) => x - y);
        case '*':
          return elementwise(a, b, (x, y) => x * y);
        case '/':
          return elementwise(a, b, (x, y) => (y === 0 ? Number.NaN : x / y));
        case '^':
        case '**':
          return elementwise(a, b, (x, y) => Math.pow(x, y));
        case '>':
          return elementwise(a, b, (x, y) => (x > y ? 1 : 0));
        case '>=':
          return elementwise(a, b, (x, y) => (x >= y ? 1 : 0));
        case '<':
          return elementwise(a, b, (x, y) => (x < y ? 1 : 0));
        case '<=':
          return elementwise(a, b, (x, y) => (x <= y ? 1 : 0));
        case '==':
          return elementwise(a, b, (x, y) => (x === y ? 1 : 0));
        case '!=':
          return elementwise(a, b, (x, y) => (x !== y ? 1 : 0));
        case '&&':
          return elementwise(a, b, (x, y) => (x !== 0 && y !== 0 ? 1 : 0));
        case '||':
          return elementwise(a, b, (x, y) => (x !== 0 || y !== 0 ? 1 : 0));
        default:
          throw new Error(`未知运算符：${node.op}`);
      }
    }
    case 'call':
      return evalCall(node.name, node.args, ctx);
  }
}

function filled(nS: number, nD: number, v: number): Matrix {
  const m = createMatrix(nS, nD);
  m.data.fill(v);
  return m;
}

function scalar(m: Matrix, fn: (x: number) => number): Matrix {
  const out = createMatrix(m.nS, m.nD);
  for (let k = 0; k < m.data.length; k++) {
    const v = m.data[k];
    if (!Number.isFinite(v)) continue;
    const r = fn(v);
    out.data[k] = Number.isFinite(r) ? r : Number.NaN;
  }
  return out;
}

function evalCall(name: string, args: Node[], ctx: EvalContext): Matrix {
  const s = ctx.series;

  // 先处理窗口参数，避免把常量也求值成矩阵
  const windowFns = new Set([
    'DELAY',
    'RETURNS',
    'MEAN',
    'SUM',
    'STDDEV',
    'TS_MAX',
    'TS_MIN',
    'TS_RANK',
    'SKEW',
    'KURT',
    'COUNT',
    'EMA',
    'CORR',
    'COV',
  ]);
  if (windowFns.has(name)) {
    if (args.length < 2) throw new Error(`${name} 需要至少两个参数`);
    const n = intArg(args[args.length - 1]);
    const mats = args.slice(0, -1).map((a) => evaluateAst(a, ctx));
    return applyWindow(name, mats, n, s);
  }

  const mats = args.map((a) => evaluateAst(a, ctx));
  switch (name) {
    case 'ABS':
      return scalar(mats[0], Math.abs);
    case 'LOG':
      return scalar(mats[0], Math.log);
    case 'LOG10':
      return scalar(mats[0], Math.log10);
    case 'EXP':
      return scalar(mats[0], Math.exp);
    case 'SQRT':
      return scalar(mats[0], Math.sqrt);
    case 'SIGN':
      return scalar(mats[0], Math.sign);
    case 'FLOOR':
      return scalar(mats[0], Math.floor);
    case 'CEIL':
      return scalar(mats[0], Math.ceil);
    case 'MAX':
      return elementwise(mats[0], mats[1], Math.max);
    case 'MIN':
      return elementwise(mats[0], mats[1], Math.min);
    case 'POW':
      return elementwise(mats[0], mats[1], Math.pow);
    case 'RANK': {
      const src = mats[0];
      const out = createMatrix(src.nS, src.nD);
      for (let j = 0; j < src.nD; j++) {
        const idx: number[] = [];
        const vals: number[] = [];
        for (let i = 0; i < src.nS; i++) {
          const v = src.data[i * src.nD + j];
          if (Number.isFinite(v)) {
            idx.push(i);
            vals.push(v);
          }
        }
        if (idx.length < 2) continue;
        const order = idx.map((_, k) => k).sort((a, b) => vals[a] - vals[b]);
        const denom = idx.length - 1;
        order.forEach((k, rank) => {
          out.data[idx[k] * src.nD + j] = rank / denom;
        });
      }
      return out;
    }
    case 'ZSCORE': {
      const src = mats[0];
      const out = createMatrix(src.nS, src.nD);
      for (let j = 0; j < src.nD; j++) {
        let n = 0;
        let sum = 0;
        for (let i = 0; i < src.nS; i++) {
          const v = src.data[i * src.nD + j];
          if (Number.isFinite(v)) {
            n++;
            sum += v;
          }
        }
        if (n < 2) continue;
        const mean = sum / n;
        let ss = 0;
        for (let i = 0; i < src.nS; i++) {
          const v = src.data[i * src.nD + j];
          if (Number.isFinite(v)) ss += (v - mean) ** 2;
        }
        const sd = Math.sqrt(ss / n);
        if (!(sd > 0)) continue;
        for (let i = 0; i < src.nS; i++) {
          const v = src.data[i * src.nD + j];
          if (Number.isFinite(v)) out.data[i * src.nD + j] = (v - mean) / sd;
        }
      }
      return out;
    }
    default:
      throw new Error(`未知函数：${name}`);
  }
}

function applyWindow(name: string, mats: Matrix[], n: number, s: Series): Matrix {
  const x = mats[0];
  switch (name) {
    case 'DELAY': {
      const out = createMatrix(x.nS, x.nD);
      for (let i = 0; i < x.nS; i++) {
        const base = i * x.nD;
        for (let j = n; j < x.nD; j++) out.data[base + j] = x.data[base + j - n];
      }
      return out;
    }
    case 'RETURNS': {
      const delayed = applyWindow('DELAY', [x], n, s);
      return elementwise(x, delayed, (a, b) => (b === 0 ? Number.NaN : a / b - 1));
    }
    case 'MEAN':
      return rolling(x, n, mean);
    case 'SUM':
      return rolling(x, n, sum);
    case 'STDDEV':
      return rolling(x, n, std);
    case 'TS_MAX':
      return rolling(x, n, max);
    case 'TS_MIN':
      return rolling(x, n, min);
    case 'TS_RANK':
      return rolling(x, n, (buf) => {
        const last = buf[n - 1];
        let c = 0;
        for (let k = 0; k < n; k++) if (buf[k] <= last) c++;
        return c / n;
      });
    case 'COUNT':
      return rolling(x, n, sum);
    case 'SKEW':
      return rolling(x, n, skew);
    case 'KURT':
      return rolling(x, n, kurt);
    case 'EMA': {
      const alpha = 2 / (n + 1);
      const out = createMatrix(x.nS, x.nD);
      for (let i = 0; i < x.nS; i++) {
        const base = i * x.nD;
        let prev = Number.NaN;
        for (let j = 0; j < x.nD; j++) {
          const v = x.data[base + j];
          if (!Number.isFinite(v)) continue;
          prev = Number.isFinite(prev) ? alpha * v + (1 - alpha) * prev : v;
          out.data[base + j] = prev;
        }
      }
      return out;
    }
    case 'CORR': {
      const y = mats[1];
      return rollingPair(x, y, n, (a, b) => corr(a, b));
    }
    case 'COV': {
      const y = mats[1];
      return rollingPair(x, y, n, (a, b) => cov(a, b));
    }
    default:
      throw new Error(`未知窗口函数：${name}`);
  }
}

// ---- reductions ----
function sum(buf: Float32Array): number {
  let t = 0;
  for (let i = 0; i < buf.length; i++) t += buf[i];
  return t;
}
function mean(buf: Float32Array): number {
  return sum(buf) / buf.length;
}
function std(buf: Float32Array): number {
  const m = mean(buf);
  let ss = 0;
  for (let i = 0; i < buf.length; i++) ss += (buf[i] - m) ** 2;
  return Math.sqrt(ss / buf.length);
}
function max(buf: Float32Array): number {
  let m = -Infinity;
  for (let i = 0; i < buf.length; i++) m = Math.max(m, buf[i]);
  return m;
}
function min(buf: Float32Array): number {
  let m = Infinity;
  for (let i = 0; i < buf.length; i++) m = Math.min(m, buf[i]);
  return m;
}
function moment(buf: Float32Array, k: number): number {
  const m = mean(buf);
  let s2 = 0;
  let sk = 0;
  for (let i = 0; i < buf.length; i++) {
    const d = buf[i] - m;
    s2 += d * d;
    sk += d ** k;
  }
  const sd = Math.sqrt(s2 / buf.length);
  if (sd === 0) return Number.NaN;
  return sk / buf.length / sd ** k;
}
function skew(buf: Float32Array): number {
  return moment(buf, 3);
}
function kurt(buf: Float32Array): number {
  return moment(buf, 4) - 3;
}
function cov(a: Float32Array, b: Float32Array): number {
  const ma = mean(a);
  const mb = mean(b);
  let t = 0;
  for (let i = 0; i < a.length; i++) t += (a[i] - ma) * (b[i] - mb);
  return t / a.length;
}
function corr(a: Float32Array, b: Float32Array): number {
  const c = cov(a, b);
  const sa = std(a);
  const sb = std(b);
  if (!(sa > 0) || !(sb > 0)) return Number.NaN;
  return c / (sa * sb);
}
