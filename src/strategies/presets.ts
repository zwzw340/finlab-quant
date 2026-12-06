import { FACTOR_DEFS } from '@/factors/definitions';

export interface StrategyPreset {
  id: string;
  name: string;
  factorId: string;
  topN: number;
  rebalanceDays: number;
  note: string;
}

/** 知识库策略 → 可回测模板（仅收录有表达式实现的因子） */
export const STRATEGY_PRESETS: StrategyPreset[] = [
  { id: 'S006', name: '低波动组合', factorId: 'F085', topN: 20, rebalanceDays: 20, note: '20 日年化波动最低的 20 只，月度调仓' },
  { id: 'S003', name: '小市值组合', factorId: 'F001', topN: 20, rebalanceDays: 20, note: '总市值最小的 20 只，月度调仓' },
  { id: 'S004', name: '12-1 动量组合', factorId: 'F018', topN: 20, rebalanceDays: 20, note: '过去 12 个月（跳过最近 1 月）涨幅最高' },
  { id: 'S005', name: '短期反转组合', factorId: 'F021', topN: 20, rebalanceDays: 5, note: '过去 1 个月跌幅最大，周度调仓' },
  { id: 'S019', name: '52 周高点组合', factorId: 'F012', topN: 20, rebalanceDays: 20, note: '距 52 周高点最近的 20 只' },
  { id: 'S084', name: '微盘股组合', factorId: 'F001', topN: 10, rebalanceDays: 20, note: '市值最小的 10 只，集中度更高' },
  { id: 'S054', name: '等权全样本', factorId: 'F001', topN: 400, rebalanceDays: 60, note: '以市值为排序的全样本等权基准组合' },
];

export function presetFor(id: string | null): StrategyPreset | undefined {
  return STRATEGY_PRESETS.find((p) => p.id === id);
}

/** 可用于回测的因子（已接入表达式） */
export const BACKTESTABLE_FACTOR_IDS = Object.keys(FACTOR_DEFS);
