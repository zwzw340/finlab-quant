import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRuns, downsample, listRuns, saveRun, type RunRecord } from './runs';
import type { BacktestConfig, BacktestMetrics } from './backtest';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});

const config = { factorId: 'F085', strategyName: '低波动', topN: 20 } as unknown as BacktestConfig;
const metrics = { totalReturn: 0.1, sharpe: 0.5 } as unknown as BacktestMetrics;

function make(id: string): RunRecord {
  return {
    id,
    createdAt: Date.now(),
    strategyName: '低波动组合',
    factorId: 'F085',
    factorName: '总波动率',
    config,
    metrics,
    equitySample: [1, 1.1, 1.2],
    datesSample: [20210101, 20210102, 20210103],
  };
}

describe('运行记录', () => {
  beforeEach(() => clearRuns());

  it('保存后可读取，最新在前', () => {
    saveRun(make('a'));
    saveRun(make('b'));
    const runs = listRuns();
    expect(runs.map((r) => r.id)).toEqual(['b', 'a']);
  });

  it('最多保留 20 条', () => {
    for (let i = 0; i < 25; i++) saveRun(make(String(i)));
    expect(listRuns().length).toBe(20);
    expect(listRuns()[0].id).toBe('24');
  });

  it('清空后为空', () => {
    saveRun(make('a'));
    clearRuns();
    expect(listRuns()).toEqual([]);
  });

  it('降采样保持首尾', () => {
    const values = Array.from({ length: 1000 }, (_, i) => i);
    const s = downsample(values, 101);
    expect(s.length).toBe(101);
    expect(s[0]).toBe(0);
    expect(s[s.length - 1]).toBe(999);
  });
});
