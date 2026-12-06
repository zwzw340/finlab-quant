import type { BacktestConfig, BacktestMetrics } from './backtest';

export interface RunRecord {
  id: string;
  createdAt: number;
  strategyName: string;
  factorId: string;
  factorName: string;
  config: BacktestConfig;
  metrics: BacktestMetrics;
  /** 降采样后的净值，用于列表缩略图 */
  equitySample: number[];
  datesSample: number[];
}

const KEY = 'finlab.runs.v1';
const LIMIT = 20;

export function listRuns(): RunRecord[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as RunRecord[];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveRun(record: RunRecord): RunRecord[] {
  const all = [record, ...listRuns()].slice(0, LIMIT);
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* 存储满时忽略 */
  }
  return all;
}

export function clearRuns(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function downsample(values: number[], target = 120): number[] {
  if (values.length <= target) return values.slice();
  const out: number[] = [];
  const step = (values.length - 1) / (target - 1);
  for (let i = 0; i < target; i++) out.push(values[Math.round(i * step)]);
  return out;
}

export const fmtPct = (v: number | undefined, digits = 2) =>
  v === undefined || !Number.isFinite(v) ? '—' : `${(v * 100).toFixed(digits)}%`;

export const fmtNum = (v: number | undefined, digits = 2) =>
  v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(digits);

export const fmtMoney = (v: number | undefined) =>
  v === undefined || !Number.isFinite(v) ? '—' : `${(v / 10000).toFixed(0)} 万`;
