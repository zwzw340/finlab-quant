/**
 * 组合回测引擎
 *
 * 口径：
 *  - 日频，T 日收盘给信号，T+1 收盘成交；
 *  - 涨停不买、跌停不卖（按板块 10% / 20%，ST 5%）；
 *  - 停牌不成交；100 股整手；佣金双边万 2.5（最低 5 元），卖出印花税 0.05%；
 *  - 滑点按 bps 直接作用于成交价；
 *  - 每个调仓日全额换仓到目标 Top-N 等权组合；
 *  - 基准为样本池市值加权收益。
 */
import { evaluateAst, parseExpression } from './expr';
import type { Matrix } from './matrix';
import type { Series } from './series';

export interface BacktestConfig {
  factorId: string;
  strategyName: string;
  expr: string;
  direction: 1 | -1;
  topN: number;
  rebalanceDays: number;
  startDate: number;
  endDate: number;
  initialCash: number;
  commissionRate: number;
  minCommission: number;
  stampDutyRate: number;
  slippageBps: number;
  maxWeight: number;
  excludeST: boolean;
  /** 上市不足该交易日数的股票不参与，默认 60 */
  minHistoryDays?: number;
}

export interface Trade {
  date: number;
  code: string;
  name: string;
  side: 'buy' | 'sell';
  price: number;
  shares: number;
  amount: number;
  fee: number;
}

export interface PositionRow {
  code: string;
  name: string;
  trades: number;
  pnl: number;
  returnPct: number;
}

export interface BacktestMetrics {
  totalReturn: number;
  annualReturn: number;
  benchmarkReturn: number;
  benchmarkAnnual: number;
  excessAnnual: number;
  maxDrawdown: number;
  volatility: number;
  sharpe: number;
  sortino: number;
  calmar: number;
  winRate: number;
  turnover: number;
  tradeCount: number;
  finalValue: number;
  avgPositions: number;
}

export interface BacktestResult {
  config: BacktestConfig;
  dates: number[];
  equity: number[];
  benchmark: number[];
  drawdown: number[];
  metrics: BacktestMetrics;
  trades: Trade[];
  positions: PositionRow[];
  elapsedMs: number;
}

const TRADING_DAYS = 242;

function isST(series: Series, i: number, j: number): boolean {
  return series.st[i * series.nD + j] === 1;
}

function priceLimit(code: string): number {
  if (code.startsWith('300') || code.startsWith('301') || code.startsWith('688')) return 0.2;
  if (code.startsWith('8') || code.startsWith('4') || code.startsWith('92')) return 0.3;
  return 0.1;
}

export function computeFactorScore(series: Series, expr: string, direction: 1 | -1): Matrix {
  const raw = evaluateAst(parseExpression(expr), { series });
  const out = new Float32Array(raw.data.length);
  for (let k = 0; k < raw.data.length; k++) {
    const v = raw.data[k];
    out[k] = Number.isFinite(v) ? v * direction : Number.NaN;
  }
  return { nS: raw.nS, nD: raw.nD, data: out };
}

export function maxDrawdown(equity: number[]): { mdd: number; series: number[] } {
  let peak = -Infinity;
  let mdd = 0;
  const dd: number[] = [];
  for (const v of equity) {
    peak = Math.max(peak, v);
    const d = peak > 0 ? v / peak - 1 : 0;
    dd.push(d);
    mdd = Math.min(mdd, d);
  }
  return { mdd: -mdd, series: dd };
}

function dailyReturns(equity: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < equity.length; i++) out.push(equity[i] / equity[i - 1] - 1);
  return out;
}

function mean(a: number[]): number {
  return a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
}

function std(a: number[]): number {
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length));
}

export function runBacktest(args: {
  series: Series;
  dates: Uint32Array;
  codes: string[];
  names: Map<string, string>;
  score: Matrix;
  config: BacktestConfig;
}): BacktestResult {
  const t0 = performance.now();
  const { series, dates, codes, score, config } = args;
  const nD = series.nD;
  const nS = series.nS;

  let startIdx = 0;
  while (startIdx < nD && dates[startIdx] < config.startDate) startIdx++;
  let endIdx = nD - 1;
  while (endIdx > startIdx && dates[endIdx] > config.endDate) endIdx--;

  const cashStart = config.initialCash;
  let cash = cashStart;
  const shares = new Float64Array(nS);
  const lastPrice = new Float64Array(nS);
  const bought = new Float64Array(nS);
  const sold = new Float64Array(nS);
  const tradeCount = new Int32Array(nS);
  const firstDay = series.first;
  const trades: Trade[] = [];

  const slip = config.slippageBps / 10000;
  const minHistory = config.minHistoryDays ?? 60;
  const equity: number[] = [];
  const datesOut: number[] = [];
  const bench: number[] = [];
  let benchEq = 1;
  let avgPositions = 0;
  let posSamples = 0;
  let tradedAmount = 0;

  const buyFee = (amount: number) => Math.max(amount * config.commissionRate, config.minCommission);
  const sellFee = (amount: number) =>
    Math.max(amount * config.commissionRate, config.minCommission) + amount * config.stampDutyRate;

  // 逐日推进；调仓信号日 j，成交日 j+1
  for (let j = startIdx; j <= endIdx; j++) {
    const date = dates[j];

    // 先按当日收盘价估值（成交前的持仓）
    if (j > startIdx) {
      let value = cash;
      let cnt = 0;
      for (let i = 0; i < nS; i++) {
        if (shares[i] <= 0) continue;
        const px = series.close.data[i * nD + j];
        if (Number.isFinite(px) && px > 0) lastPrice[i] = px;
        value += shares[i] * (lastPrice[i] || 0);
        cnt++;
      }
      equity.push(value);
      datesOut.push(date);
      const m = series.market.data[j];
      benchEq *= 1 + (Number.isFinite(m) ? m : 0);
      bench.push(benchEq);
      avgPositions += cnt;
      posSamples++;
    } else {
      equity.push(cashStart);
      datesOut.push(date);
      bench.push(1);
    }

    // 调仓日：在 j 日收盘计算目标，j+1 日收盘执行
    const isRebalance = (j - startIdx) % config.rebalanceDays === 0;
    if (!isRebalance || j + 1 > endIdx) continue;
    const e = j + 1;

    // 目标组合
    const candidates: { i: number; s: number }[] = [];
    for (let i = 0; i < nS; i++) {
      const k = i * nD + j;
      if (!series.listed[k]) continue;
      if (config.excludeST && isST(series, i, j)) continue;
      if (firstDay[i] >= 0 && j - firstDay[i] < minHistory) continue;
      const s = score.data[k];
      if (!Number.isFinite(s)) continue;
      if (!Number.isFinite(series.close.data[i * nD + e])) continue;
      if (!series.listed[i * nD + e]) continue;
      candidates.push({ i, s });
    }
    candidates.sort((a, b) => b.s - a.s);
    const target = new Set(candidates.slice(0, config.topN).map((x) => x.i));

    // 1) 卖出不在目标中的持仓（跌停/停牌除外）
    for (let i = 0; i < nS; i++) {
      if (shares[i] <= 0 || target.has(i)) continue;
      const k = i * nD + e;
      const px0 = series.close.data[k];
      if (!Number.isFinite(px0) || !series.listed[k]) continue;
      const r = series.ret.data[k];
      const code = codes[i];
      const limit = isST(series, i, e) ? 0.05 : priceLimit(code);
      if (Number.isFinite(r) && r <= -limit + 0.005) continue;
      const px = px0 * (1 - slip);
      const amount = shares[i] * px;
      const fee = sellFee(amount);
      cash += amount - fee;
      sold[i] += amount - fee;
      tradeCount[i]++;
      tradedAmount += amount;
      trades.push({ date: dates[e], code, name: args.names.get(code) ?? code, side: 'sell', price: px, shares: shares[i], amount, fee });
      shares[i] = 0;
    }

    const n = target.size;
    if (n === 0) continue;

    // 2) 按成交日价格计算组合总值与目标市值
    let totalValue = cash;
    for (let i = 0; i < nS; i++) {
      if (shares[i] <= 0) continue;
      const px = series.close.data[i * nD + e];
      totalValue += shares[i] * (Number.isFinite(px) ? px : lastPrice[i] || 0);
    }
    const per = Math.min(totalValue / n, totalValue * config.maxWeight);

    // 3) 目标内持仓做增量调整
    for (const i of target) {
      const k = i * nD + e;
      const px0 = series.close.data[k];
      if (!Number.isFinite(px0)) continue;
      const r = series.ret.data[k];
      const code = codes[i];
      const limit = isST(series, i, e) ? 0.05 : priceLimit(code);
      const desired = Math.floor(per / (px0 * (1 + slip)) / 100) * 100;
      const diff = desired - shares[i];

      if (diff >= 100) {
        if (Number.isFinite(r) && r >= limit - 0.005) continue; // 涨停不买
        const px = px0 * (1 + slip);
        let lots = Math.floor(diff / 100);
        while (lots > 0) {
          const amount = lots * 100 * px;
          const fee = buyFee(amount);
          if (amount + fee <= cash + 1e-6) {
            cash -= amount + fee;
            shares[i] += lots * 100;
            bought[i] += amount + fee;
            tradeCount[i]++;
            tradedAmount += amount;
            trades.push({ date: dates[e], code, name: args.names.get(code) ?? code, side: 'buy', price: px, shares: lots * 100, amount, fee });
            break;
          }
          lots--;
        }
      } else if (diff <= -100) {
        if (Number.isFinite(r) && r <= -limit + 0.005) continue; // 跌停不卖
        const qty = Math.min(-diff, shares[i]);
        const px = px0 * (1 - slip);
        const amount = qty * px;
        const fee = sellFee(amount);
        cash += amount - fee;
        sold[i] += amount - fee;
        shares[i] -= qty;
        tradeCount[i]++;
        tradedAmount += amount;
        trades.push({ date: dates[e], code, name: args.names.get(code) ?? code, side: 'sell', price: px, shares: qty, amount, fee });
      }
    }
  }

  const finalValue = equity[equity.length - 1] ?? cashStart;
  const totalReturn = finalValue / cashStart - 1;
  const years = Math.max(1 / 12, (equity.length - 1) / TRADING_DAYS);
  const annualReturn = Math.pow(1 + totalReturn, 1 / years) - 1;
  const benchReturn = bench[bench.length - 1] - 1;
  const benchAnnual = Math.pow(1 + benchReturn, 1 / years) - 1;
  const rets = dailyReturns(equity);
  const vol = std(rets) * Math.sqrt(TRADING_DAYS);
  const sharpe = vol > 0 ? (mean(rets) / std(rets)) * Math.sqrt(TRADING_DAYS) : Number.NaN;
  const downside = rets.filter((x) => x < 0);
  const dstd = downside.length ? std(downside) * Math.sqrt(TRADING_DAYS) : Number.NaN;
  const sortino = dstd > 0 ? annualReturn / dstd : Number.NaN;
  const { mdd, series: ddSeries } = maxDrawdown(equity);
  const calmar = mdd > 0 ? annualReturn / mdd : Number.NaN;
  const winRate = rets.length ? rets.filter((x) => x > 0).length / rets.length : Number.NaN;
  const avgEq = mean(equity);
  const turnover = avgEq > 0 ? tradedAmount / (2 * avgEq) / years : Number.NaN;

  const positions: PositionRow[] = [];
  for (let i = 0; i < nS; i++) {
    if (tradeCount[i] === 0) continue;
    const px = lastPrice[i] || 0;
    const pnl = sold[i] + shares[i] * px - bought[i];
    const cost = bought[i] || 1;
    positions.push({
      code: codes[i],
      name: args.names.get(codes[i]) ?? codes[i],
      trades: tradeCount[i],
      pnl,
      returnPct: pnl / cost,
    });
  }
  positions.sort((a, b) => b.pnl - a.pnl);

  const metrics: BacktestMetrics = {
    totalReturn,
    annualReturn,
    benchmarkReturn: benchReturn,
    benchmarkAnnual: benchAnnual,
    excessAnnual: annualReturn - benchAnnual,
    maxDrawdown: mdd,
    volatility: vol,
    sharpe,
    sortino,
    calmar,
    winRate,
    turnover,
    tradeCount: trades.length,
    finalValue,
    avgPositions: posSamples ? avgPositions / posSamples : 0,
  };

  return {
    config,
    dates: datesOut,
    equity,
    benchmark: bench,
    drawdown: ddSeries,
    metrics,
    trades,
    positions,
    elapsedMs: performance.now() - t0,
  };
}
