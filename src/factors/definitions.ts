/**
 * 可执行因子定义：知识库 id → 表达式
 * 仅收录能用当前面板（收盘价、收益、换手、成交额、市值、成交量）计算的因子。
 */
export interface FactorDef {
  expr: string;
  note?: string;
}

export const FACTOR_DEFS: Record<string, FactorDef> = {
  // 规模与价格
  F001: { expr: 'LOG(MV)', note: '总市值取对数' },
  F012: { expr: 'CLOSE / TS_MAX(CLOSE, 252) - 1', note: '距 52 周高点' },
  // 动量与反转
  F018: { expr: 'DELAY(CLOSE, 21) / DELAY(CLOSE, 252) - 1', note: '12-1 动量' },
  F019: { expr: 'DELAY(CLOSE, 21) / DELAY(CLOSE, 126) - 1', note: '6-1 动量' },
  F020: { expr: 'DELAY(CLOSE, 21) / DELAY(CLOSE, 63) - 1', note: '3-1 动量' },
  F021: { expr: '-(CLOSE / DELAY(CLOSE, 21) - 1)', note: '1 个月反转' },
  F022: { expr: '-(CLOSE / DELAY(CLOSE, 5) - 1)', note: '1 周反转' },
  F026: { expr: 'CLOSE / DELAY(CLOSE, 252) - 1', note: '时序动量' },
  F028: { expr: 'COUNT(CLOSE >= TS_MAX(CLOSE, 252), 252) / 252', note: '新高天数占比' },
  F032: {
    expr: '(DELAY(CLOSE, 21) / DELAY(CLOSE, 252) - 1) / (MEAN(TURNOVER, 60) + 0.01)',
    note: '换手调整动量',
  },
  // 波动与风险
  F085: { expr: 'STDDEV(RET, 20) * SQRT(252)', note: '20 日年化波动' },
  F093: { expr: 'SKEW(RET, 20)', note: '已实现偏度' },
  F094: { expr: 'KURT(RET, 20)', note: '已实现峰度' },
  F096: { expr: 'STDDEV(RET, 20) / (STDDEV(RET, 60) + 0.0000001)', note: '波动率变化' },
  F099: { expr: 'CORR(RET, MARKET, 60)', note: '与市场相关性' },
  // 流动性与交易
  F103: { expr: 'MEAN(TURNOVER, 20)', note: '换手率 20 日均值' },
  F104: { expr: 'TURNOVER / (MEAN(TURNOVER, 20) + 0.0000001)', note: '异常换手' },
  F105: { expr: 'MEAN(ABS(RET) / (AMOUNT + 1), 20) * 1000000', note: 'Amihud 非流动性' },
  F107: { expr: 'COUNT(ABS(RET) < 0.000001, 60) / 60', note: '零收益天数占比' },
  F108: { expr: 'LOG(MEAN(AMOUNT, 20) + 1)', note: '成交额对数' },
  // 技术价量
  F119: { expr: 'CLOSE / MEAN(CLOSE, 20) - 1', note: 'BIAS20' },
  F120: { expr: 'MEAN(CLOSE, 5) / MEAN(CLOSE, 20) - 1', note: '均线交叉' },
  F122: {
    expr: '100 - 100 / (1 + MEAN(MAX(RET, 0), 14) / (MEAN(MAX(-RET, 0), 14) + 0.0000001))',
    note: 'RSI14',
  },
  F124: { expr: '(CLOSE - MEAN(CLOSE, 20)) / (2 * STDDEV(CLOSE, 20) + 0.0000001)', note: '布林带位置' },
  F130: { expr: 'CLOSE / DELAY(CLOSE, 12) - 1', note: 'ROC12' },
  F133: { expr: 'COUNT(RET > 0, 12) / 12 * 100', note: 'PSY12' },
  F135: { expr: '(CLOSE - MEAN(CLOSE, 6)) / MEAN(CLOSE, 6) * 100', note: 'BIAS6' },
  F137: {
    expr: '(CLOSE - TS_MIN(CLOSE, 20)) / (TS_MAX(CLOSE, 20) - TS_MIN(CLOSE, 20) + 0.0000001)',
    note: '唐奇安通道位置',
  },
  F138: { expr: 'CORR(CLOSE, LOG(VOLUME + 1), 20)', note: '量价相关性' },
};

/** 方向：知识库 direction 字段以“负”开头视为反向，其余为正向 */
export function directionOf(direction: string): 1 | -1 {
  return direction.trim().startsWith('负') ? -1 : 1;
}
