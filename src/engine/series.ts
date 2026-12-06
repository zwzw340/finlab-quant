import { FLAG_MISS, type Panel } from './panel';
import { createMatrix, type Matrix } from './matrix';

export interface Series {
  nS: number;
  nD: number;
  /** 复权价格（以 1 为基准），停牌日沿用前值，上市前 / 退市后为 NaN */
  close: Matrix;
  /** 日收益，停牌记 0，上市前 / 退市后为 NaN */
  ret: Matrix;
  turnover: Matrix;
  amount: Matrix;
  mv: Matrix;
  volume: Matrix;
  /** 全市场市值加权收益（按日广播到每只股票） */
  market: Matrix;
  /** 1 = ST / *ST */
  st: Uint8Array;
  /** 1 = 当日有行情 */
  listed: Uint8Array;
  first: Int32Array;
  last: Int32Array;
}

const cache = new WeakMap<Panel, Series>();

export function getSeries(panel: Panel, close0?: Float64Array): Series {
  const hit = cache.get(panel);
  if (hit) return hit;
  const s = buildSeries(panel, close0);
  cache.set(panel, s);
  return s;
}

export function buildSeries(p: Panel, close0?: Float64Array): Series {
  const { nStocks: nS, nDays: nD } = p;
  const close = createMatrix(nS, nD);
  const retM = createMatrix(nS, nD);
  const turnover = createMatrix(nS, nD);
  const amount = createMatrix(nS, nD);
  const mv = createMatrix(nS, nD);
  const volume = createMatrix(nS, nD);
  const market = createMatrix(nS, nD);
  const st = new Uint8Array(nS * nD);
  const listed = new Uint8Array(nS * nD);
  const first = new Int32Array(nS).fill(-1);
  const last = new Int32Array(nS).fill(-1);

  const decodeLog = (q: number) => (q === 65535 ? Number.NaN : Math.pow(10, q / 1000));

  for (let i = 0; i < nS; i++) {
    const base = i * nD;
    let f = -1;
    let l = -1;
    for (let j = 0; j < nD; j++) {
      if (p.flags[base + j] !== FLAG_MISS) {
        if (f < 0) f = j;
        l = j;
      }
    }
    first[i] = f;
    last[i] = l;
    if (f < 0) continue;

    let px = close0 && close0[i] > 0 ? close0[i] : 1;
    let prevMv = Number.NaN;
    for (let j = 0; j < nD; j++) {
      const k = base + j;
      if (j < f || j > l) continue;
      const flag = p.flags[k];
      const present = flag !== FLAG_MISS;
      let r = 0;
      if (present) {
        listed[k] = 1;
        const q = p.retBp[k];
        r = q === -32768 ? 0 : q / 10000;
        const tq = p.turnoverBp[k];
        turnover.data[k] = tq === 65535 ? 0 : tq / 100;
        amount.data[k] = decodeLog(p.amountQ[k]);
        volume.data[k] = decodeLog(p.volumeQ[k]);
        const m = decodeLog(p.mvQ[k]);
        if (Number.isFinite(m)) prevMv = m;
        mv.data[k] = Number.isFinite(m) ? m : prevMv;
        if (flag === 1 || flag === 2) st[k] = 1;
      } else {
        turnover.data[k] = 0;
        amount.data[k] = 0;
        volume.data[k] = 0;
        mv.data[k] = prevMv;
      }
      px *= 1 + r;
      close.data[k] = px;
      retM.data[k] = r;
    }
  }

  // 市值加权市场收益（用前一日市值做权重）
  for (let j = 1; j < nD; j++) {
    let num = 0;
    let den = 0;
    for (let i = 0; i < nS; i++) {
      const k = i * nD + j;
      const r = retM.data[k];
      const w = mv.data[i * nD + j - 1];
      if (Number.isFinite(r) && Number.isFinite(w) && w > 0) {
        num += r * w;
        den += w;
      }
    }
    const m = den > 0 ? num / den : Number.NaN;
    for (let i = 0; i < nS; i++) market.data[i * nD + j] = m;
  }

  return { nS, nD, close, ret: retM, turnover, amount, mv, volume, market, st, listed, first, last };
}
