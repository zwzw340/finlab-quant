import { describe, expect, it } from 'vitest';
import { createMatrix } from './matrix';
import type { Series } from './series';
import { maxDrawdown, runBacktest, type BacktestConfig } from './backtest';

function mkSeries(close: number[]): { series: Series; dates: Uint32Array; codes: string[] } {
  const n = close.length;
  const nS = 1;
  const nD = n;
  const c = createMatrix(nS, nD);
  const r = createMatrix(nS, nD);
  for (let j = 0; j < n; j++) {
    c.data[j] = close[j];
    r.data[j] = j === 0 ? 0 : close[j] / close[j - 1] - 1;
  }
  const series: Series = {
    nS,
    nD,
    close: c,
    ret: r,
    turnover: createMatrix(nS, nD, 0),
    amount: createMatrix(nS, nD, 1),
    mv: createMatrix(nS, nD, 1),
    volume: createMatrix(nS, nD, 1),
    market: createMatrix(nS, nD, 0),
    st: new Uint8Array(nS * nD),
    listed: new Uint8Array(nS * nD).fill(1),
    first: new Int32Array(nS).fill(0),
    last: new Int32Array(nS).fill(n - 1),
  };
  const dates = new Uint32Array(Array.from({ length: n }, (_, i) => 20210101 + i));
  return { series, dates, codes: ['000001'] };
}

const baseConfig: BacktestConfig = {
  factorId: 'TEST',
  strategyName: 'test',
  expr: 'CLOSE',
  direction: 1,
  topN: 1,
  rebalanceDays: 5,
  startDate: 20210101,
  endDate: 20210110,
  initialCash: 1_000_000,
  commissionRate: 0,
  minCommission: 0,
  stampDutyRate: 0,
  slippageBps: 0,
  maxWeight: 1,
  excludeST: false,
  minHistoryDays: 0,
};

function run(close: number[], patch: Partial<BacktestConfig> = {}) {
  const { series, dates, codes } = mkSeries(close);
  const score = createMatrix(1, close.length, 1);
  const config = { ...baseConfig, ...patch };
  return runBacktest({
    series,
    dates,
    codes,
    names: new Map([['000001', '测试股份']]),
    score,
    config,
  });
}

describe('回测引擎', () => {
  it('买入持有收益与手工计算一致', () => {
    const close = [10, 10.5, 11, 12, 13, 14, 15, 16, 17, 18];
    const r = run(close);
    // 第 1 日以 10.5 买入 95,200 股，剩余现金 400；第 9 日 18 元
    expect(r.metrics.finalValue).toBeCloseTo(400 + 95_200 * 18, 0);
    expect(r.metrics.totalReturn).toBeCloseTo(0.714, 3);
    expect(r.trades.filter((t) => t.side === 'buy').length).toBe(1);
  });

  it('涨停不买，组合保持现金', () => {
    const close = Array.from({ length: 10 }, (_, i) => 10 * 1.1 ** i); // 每日 +10%
    const r = run(close);
    expect(r.metrics.tradeCount).toBe(0);
    expect(r.metrics.finalValue).toBeCloseTo(1_000_000, 0);
  });

  it('费用使最终净值下降', () => {
    const close = [10, 10.5, 11, 12, 13, 14, 15, 16, 17, 18];
    const noFee = run(close);
    const withFee = run(close, { commissionRate: 0.00025, minCommission: 5, stampDutyRate: 0.0005 });
    expect(withFee.metrics.finalValue).toBeLessThan(noFee.metrics.finalValue);
    expect(withFee.trades.every((t) => t.fee >= 5)).toBe(true);
  });

  it('最大回撤计算', () => {
    const { mdd, series } = maxDrawdown([1, 1.2, 0.9, 1.1, 0.8]);
    expect(mdd).toBeCloseTo(1 - 0.8 / 1.2, 6);
    expect(series[series.length - 1]).toBeCloseTo(0.8 / 1.2 - 1, 6);
  });

  it('输出长度与日期一致', () => {
    const close = Array.from({ length: 10 }, (_, i) => 10 + i);
    const r = run(close);
    expect(r.equity.length).toBe(r.dates.length);
    expect(r.benchmark.length).toBe(r.dates.length);
    expect(r.drawdown.length).toBe(r.equity.length);
  });
});
