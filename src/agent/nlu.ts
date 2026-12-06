export type IntentAction = 'find' | 'analyze' | 'backtest' | 'explain' | 'compare' | 'unknown';

export interface Intent {
  raw: string;
  action: IntentAction;
  category?: string;
  factorId?: string;
  strategyId?: string;
  topN: number;
  rebalanceDays: number;
  keywords: string[];
  note?: string;
}

const CATEGORY_RULES: [RegExp, string][] = [
  [/低波|波动率|波动|风险/, '波动与风险'],
  [/动量|趋势/, '动量与反转'],
  [/反转/, '动量与反转'],
  [/市值|规模|小盘|微盘/, '规模与价值'],
  [/价值|估值|账面|股息|红利/, '规模与价值'],
  [/质量|盈利|ROE|毛利率|现金流/, '质量与盈利'],
  [/成长|增长|增速/, '投资与成长'],
  [/换手|流动性|成交额|非流动/, '流动性与交易'],
  [/均线|MACD|RSI|技术|布林|KDJ|唐奇安/, '技术价量'],
  [/分析师|一致预期|盈利预测|覆盖/, '分析师预期'],
  [/情绪|舆情|新闻|ESG|搜索/, '情绪与另类'],
  [/宏观|利率|汇率|商品|期限利差/, '宏观与跨资产'],
  [/高频|Tick|盘口|订单流/, '高频微观结构'],
];

const KEYWORDS = [
  '低波',
  '波动',
  '动量',
  '反转',
  '价值',
  '市值',
  '小盘',
  '微盘',
  '质量',
  '盈利',
  '成长',
  '换手',
  '流动性',
  '均线',
  'RSI',
  '技术',
  '布林',
  '唐奇安',
  '北向',
  '股息',
  '红利',
  '情绪',
  '舆情',
  '分析师',
  '宏观',
  '高频',
  '52周',
];

export function parseIntent(raw: string): Intent {
  const q = raw.trim();
  const factorId = /F\d{3}/.exec(q)?.[0]?.toUpperCase();
  const strategyId = /S\d{3}/.exec(q)?.[0]?.toUpperCase();

  let category: string | undefined;
  for (const [re, cat] of CATEGORY_RULES) {
    if (re.test(q)) {
      category = cat;
      break;
    }
  }

  const keywords = KEYWORDS.filter((k) => q.toLowerCase().includes(k.toLowerCase()));

  let action: IntentAction = 'find';
  if (/回测|跑一下|跑个|backtest/i.test(q)) action = 'backtest';
  else if (/分析|IC|ic|有效性|表现|怎么样|检验/.test(q)) action = 'analyze';
  else if (/解释|是什么|含义|定义|口径/.test(q)) action = 'explain';
  else if (/对比|比较|哪个好/.test(q)) action = 'compare';
  else if (/找|推荐|有哪些|有没有|筛选|挑/.test(q)) action = 'find';

  const topMatch = /(?:top|前|持有)\s*(\d+)/i.exec(q);
  const topN = topMatch ? Math.max(1, Math.min(400, Number(topMatch[1]))) : 20;

  let rebalanceDays = 20;
  if (/每\s*(\d+)\s*个?交易日/.test(q)) rebalanceDays = Number(/每\s*(\d+)\s*个?交易日/.exec(q)![1]);
  else if (/周度|每周|按周/.test(q)) rebalanceDays = 5;
  else if (/月度|每月|按月/.test(q)) rebalanceDays = 20;
  else if (/季度|每季/.test(q)) rebalanceDays = 60;

  const note = /全市场/.test(q) ? '当前面板为 400 只样本池，全市场口径暂不可用' : undefined;

  return {
    raw: q,
    action,
    category,
    factorId: factorId ? factorId.toUpperCase() : undefined,
    strategyId: strategyId ? strategyId.toUpperCase() : undefined,
    topN,
    rebalanceDays,
    keywords,
    note,
  };
}
