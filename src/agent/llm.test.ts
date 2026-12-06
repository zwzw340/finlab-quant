import { describe, expect, it } from 'vitest';
import {
  endpointOf,
  intentMessages,
  normalizeFactorSpec,
  normalizeIntent,
  parseJsonLoose,
  sanitizeModelText,
} from './llm';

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

describe('模型生成因子校验', () => {
  it('接受合法定义', () => {
    expect(
      normalizeFactorSpec({
        name: '尾盘换手异动',
        expr: 'MEAN(TURNOVER, 5) / (MEAN(TURNOVER, 60) + 0.01)',
        direction: 'positive',
        rationale: '短期换手抬升',
      }),
    ).toEqual({
      name: '尾盘换手异动',
      expr: 'MEAN(TURNOVER, 5) / (MEAN(TURNOVER, 60) + 0.01)',
      direction: 1,
      rationale: '短期换手抬升',
    });
  });

  it('接受 negative 与数字方向', () => {
    expect(normalizeFactorSpec({ name: 'a', expr: 'RANK(CLOSE)', direction: 'negative' })?.direction).toBe(-1);
    expect(normalizeFactorSpec({ name: 'a', expr: 'RANK(CLOSE)', direction: -1 })?.direction).toBe(-1);
  });

  it('拒绝赋值、代码块与超长表达式', () => {
    expect(normalizeFactorSpec({ name: 'a', expr: 'X = 1', direction: 'positive' })).toBeNull();
    expect(normalizeFactorSpec({ name: 'a', expr: 'CLOSE; RET', direction: 'positive' })).toBeNull();
    expect(normalizeFactorSpec({ name: 'a', expr: `CLOSE + ${'1 + '.repeat(80)}1`, direction: 'positive' })).toBeNull();
  });

  it('拒缺少方向或名称', () => {
    expect(normalizeFactorSpec({ name: '', expr: 'CLOSE', direction: 'positive' })).toBeNull();
    expect(normalizeFactorSpec({ name: 'a', expr: 'CLOSE' })).toBeNull();
  });
});

describe('模型文本清洗', () => {
  it('去掉本地文件链接并保留文字', () => {
    expect(sanitizeModelText('[下载报告](sandbox:/mnt/data/report.md)')).toBe('下载报告');
    expect(sanitizeModelText('结果见 sandbox:/mnt/data/a.csv 文件')).not.toContain('sandbox:');
  });

  it('去掉 HTML 标签与危险协议', () => {
    expect(sanitizeModelText('<a href="file:///etc/passwd" download>点我</a>')).toBe('点我');
    expect(sanitizeModelText('data:text/html;base64,PHNjcmlwdD4=')).toBe('');
    expect(sanitizeModelText('blob:https://x/123-456')).toBe('');
  });

  it('控制字符与超长截断', () => {
    expect(sanitizeModelText('a\u0000b\u0007c')).toBe('abc');
    expect(sanitizeModelText('x'.repeat(30), 10)).toBe(`${'x'.repeat(10)}…`);
  });
});
