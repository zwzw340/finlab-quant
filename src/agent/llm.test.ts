import { describe, expect, it } from 'vitest';
import { endpointOf, intentMessages, normalizeIntent, parseJsonLoose } from './llm';

describe('模型设置与解析', () => {
  it('拼接 chat/completions 地址', () => {
    expect(endpointOf('https://api.deepseek.com/v1')).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(endpointOf('https://api.openai.com/v1/')).toBe('https://api.openai.com/v1/chat/completions');
    expect(endpointOf('https://x.com/chat/completions')).toBe('https://x.com/chat/completions');
  });

  it('容忍代码块与前后说明', () => {
    expect(parseJsonLoose('```json\n{"action":"analyze"}\n```')).toEqual({ action: 'analyze' });
    expect(parseJsonLoose('结果如下：{"a":1} 完毕')).toEqual({ a: 1 });
  });

  it('校验并夹紧模型返回', () => {
    const out = normalizeIntent({
      action: 'backtest',
      category: '波动与风险',
      factorId: 'f085',
      keywords: ['低波', 42, '波动'],
      topN: 999,
      rebalanceDays: 0,
    });
    expect(out).toEqual({
      action: 'backtest',
      category: '波动与风险',
      factorId: 'F085',
      keywords: ['低波', '波动'],
      topN: 400,
      rebalanceDays: 1,
    });
  });

  it('丢弃非法字段', () => {
    expect(normalizeIntent({ action: 'hack', category: '不存在', factorId: 'X1', topN: 'a' })).toEqual({});
  });

  it('提示词包含需求与类别约束', () => {
    const msgs = intentMessages('回测低波动 Top20');
    expect(msgs[1].content).toContain('回测低波动 Top20');
    expect(msgs[0].content).toContain('波动与风险');
    expect(msgs[0].content).toContain('只输出 JSON');
  });
});
