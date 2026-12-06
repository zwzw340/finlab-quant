import { describe, expect, it } from 'vitest';
import { parseIntent } from './nlu';

describe('意图解析', () => {
  it('低波动 + IC → 分析', () => {
    const i = parseIntent('给样本池做一个 60 日低波动因子，看看最近半年的 IC');
    expect(i.action).toBe('analyze');
    expect(i.category).toBe('波动与风险');
    expect(i.keywords).toContain('低波');
  });

  it('回测 + TopN + 月度', () => {
    const i = parseIntent('回测低波动 Top20，每月调仓');
    expect(i.action).toBe('backtest');
    expect(i.topN).toBe(20);
    expect(i.rebalanceDays).toBe(20);
  });

  it('每 5 个交易日', () => {
    expect(parseIntent('每 5 个交易日调仓').rebalanceDays).toBe(5);
  });

  it('解释指定因子', () => {
    const i = parseIntent('解释一下 F003 的口径');
    expect(i.action).toBe('explain');
    expect(i.factorId).toBe('F003');
  });

  it('检索北向资金', () => {
    const i = parseIntent('帮我找一个北向资金因子');
    expect(i.action).toBe('find');
    expect(i.keywords.some((k) => '北向资金'.includes(k))).toBe(true);
  });

  it('全市场提示', () => {
    expect(parseIntent('在全市场找低波因子').note).toContain('400 只样本池');
  });
});
