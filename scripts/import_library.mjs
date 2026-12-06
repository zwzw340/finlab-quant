// 将《公开金融因子与策略库.html》中的 DATA 抽成结构化 JSON。
// 用法：node scripts/import_library.mjs <html> [outDir]
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const htmlPath = process.argv[2] ?? process.env.LIBRARY_HTML;
const outDir = process.argv[3] ?? 'src/content/generated';

if (!htmlPath) {
  console.error('用法：node scripts/import_library.mjs <公开金融因子与策略库.html> [outDir]');
  console.error('也可用环境变量 LIBRARY_HTML 指定文件路径。');
  process.exit(1);
}

const html = readFileSync(htmlPath, 'utf8');
const start = html.indexOf('const DATA =');
const end = html.indexOf('const FACTORS', start);
if (start < 0 || end < 0) throw new Error('未找到 DATA 定义');
let raw = html.slice(start + 'const DATA ='.length, end).trim();
raw = raw.slice(0, raw.lastIndexOf('}') + 1);
const DATA = JSON.parse(raw);

const factors = DATA.factors;
const strategies = DATA.strategies;
if (factors.length !== 181) throw new Error(`因子数量异常：${factors.length}`);
if (strategies.length !== 96) throw new Error(`策略数量异常：${strategies.length}`);

// ---------------------------------------------------------------- 可计算性
// executable：当前面板可直接计算；derived：需要近似或组合；knowledge：缺数据，仅知识展示。
const EXECUTABLE_FACTORS = new Set([
  // 规模与价格
  'F001', 'F012', 'F013',
  // 动量与反转
  'F018', 'F019', 'F020', 'F021', 'F022', 'F025', 'F026', 'F027',
  'F028', 'F029', 'F030', 'F031', 'F032', 'F033', 'F034', 'F036',
  // 波动与风险
  'F085', 'F086', 'F087', 'F088', 'F090', 'F091', 'F092', 'F093', 'F094',
  'F095', 'F096', 'F097', 'F098', 'F099', 'F100', 'F102',
  // 流动性与交易
  'F103', 'F104', 'F105', 'F107', 'F108', 'F109', 'F110', 'F111', 'F118',
  // 技术价量（仅收盘价口径）
  'F119', 'F120', 'F121', 'F122', 'F124', 'F128', 'F130', 'F131',
  'F133', 'F134', 'F135', 'F137', 'F138',
]);
const DERIVED_FACTORS = new Set(['F089', 'F101', 'F129']);

const CAT_REQUIRES = {
  规模与价值: ['资产负债表', '利润表'],
  动量与反转: ['日行情'],
  质量与盈利: ['利润表', '资产负债表', '现金流量表'],
  投资与成长: ['财务报表（同比）'],
  波动与风险: ['日行情', '市场指数'],
  流动性与交易: ['日行情', '逐笔/盘口'],
  技术价量: ['日行情（OHLC）'],
  分析师预期: ['分析师一致预期', '盈余公告'],
  情绪与另类: ['舆情/搜索/ESG 等另类数据'],
  宏观与跨资产: ['宏观利率/汇率/商品', '指数行情'],
  高频微观结构: ['分钟/Tick 行情'],
};

function factorImplementation(f) {
  if (EXECUTABLE_FACTORS.has(f.id)) return 'executable';
  if (DERIVED_FACTORS.has(f.id)) return 'derived';
  return 'knowledge';
}

// ---------------------------------------------------------------- 策略模板
const STRATEGY_TEMPLATES = {
  S003: { template: 'cross_section', factor: 'F001' },
  S004: { template: 'cross_section', factor: 'F018' },
  S005: { template: 'cross_section', factor: 'F021' },
  S006: { template: 'cross_section', factor: 'F085' },
  S019: { template: 'cross_section', factor: 'F012' },
  S020: { template: 'cross_section', factor: 'F029' },
  S033: { template: 'timing', factor: 'F120' },
  S034: { template: 'timing', factor: 'F137' },
  S037: { template: 'rotation', factor: 'F018' },
  S038: { template: 'rotation', factor: 'F027' },
  S054: { template: 'equal_weight' },
  S084: { template: 'cross_section', factor: 'F001' },
  S086: { template: 'rotation', factor: 'F027' },
  S013: { template: 'multi_factor', factors: ['F085'] },
  S007: { template: 'long_short', factor: 'F087' },
  S051: { template: 'long_short', factor: 'F085' },
};

const CAT_STRATEGY_REQUIRES = {
  '因子/截面': ['财报数据（部分因子）'],
  '事件驱动': ['公告/事件数据'],
  '趋势/时序': ['日行情'],
  '套利/中性': ['融券或股指期货'],
  '资产配置': ['多资产行情'],
  '期权/波动率': ['期权行情'],
  '期货/宏观': ['期货行情', '宏观数据'],
  '日内/高频': ['分钟/Tick 行情'],
  'A股特色': ['A股特色数据（北向/龙虎榜/两融等）'],
  '另类/行为': ['另类数据'],
};

const DERIVED_STRATEGIES = new Set(['S007', 'S013', 'S051']);
const DERIVED_REQUIRES = {
  S007: ['日行情', '融券/股指期货'],
  S013: ['日行情', '财报数据（部分因子）'],
  S051: ['日行情', '融券'],
};

function strategyImplementation(s) {
  if (DERIVED_STRATEGIES.has(s.id)) return 'derived';
  if (STRATEGY_TEMPLATES[s.id]) return 'executable';
  return 'knowledge';
}

const catMeta = new Map();
for (const c of DATA.factorCats) catMeta.set(c.name, { color: c.color, bg: c.bg });
const stratCatMeta = new Map();
for (const c of DATA.strategyCats) stratCatMeta.set(c.name, { color: c.color, bg: c.bg });

const factorToStrategies = DATA.factorToStrategies ?? {};
const strategyToFactors = {};
for (const s of strategies) {
  const ids = [...new Set((s.factors || '').match(/F\d{3}/g) || [])];
  strategyToFactors[s.id] = ids;
}

const outFactors = factors.map((f) => {
  const impl = factorImplementation(f);
  const requires =
    impl === 'executable'
      ? ['日行情', '总市值']
      : [...new Set([...(CAT_REQUIRES[f.cat] ?? []), ...(impl === 'derived' ? ['日行情'] : [])])];
  return {
    ...f,
    catColor: catMeta.get(f.cat)?.color ?? '#94a3b8',
    catBg: catMeta.get(f.cat)?.bg ?? '#f1f5f9',
    implementation: impl,
    requires,
    relatedStrategies: factorToStrategies[f.id] ?? [],
  };
});

const outStrategies = strategies.map((s) => {
  const impl = strategyImplementation(s);
  const tpl = STRATEGY_TEMPLATES[s.id] ?? null;
  const requires =
    impl === 'executable'
      ? ['日行情', '总市值']
      : impl === 'derived'
        ? [...(DERIVED_REQUIRES[s.id] ?? ['日行情'])]
        : [...new Set(CAT_STRATEGY_REQUIRES[s.cat] ?? [])];
  return {
    ...s,
    catColor: stratCatMeta.get(s.cat)?.color ?? '#94a3b8',
    catBg: stratCatMeta.get(s.cat)?.bg ?? '#f1f5f9',
    implementation: impl,
    template: tpl?.template ?? null,
    templateFactor: tpl?.factor ?? null,
    requires,
    relatedFactors: strategyToFactors[s.id] ?? [],
  };
});

const countBy = (arr, key) =>
  arr.reduce((acc, x) => ((acc[x[key]] = (acc[x[key]] ?? 0) + 1), acc), {});

const sha256 = createHash('sha256').update(html).digest('hex');
const meta = {
  source: {
    file: '公开金融因子与策略库.html',
    sha256,
    bytes: statSync(htmlPath).size,
    importedAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
  },
  counts: {
    factors: outFactors.length,
    strategies: outStrategies.length,
    factorCats: DATA.factorCats.length,
    strategyCats: DATA.strategyCats.length,
    sources: DATA.stats.sources,
    refs: DATA.stats.refs,
  },
  implementation: {
    factors: countBy(outFactors, 'implementation'),
    strategies: countBy(outStrategies, 'implementation'),
  },
  categories: {
    factors: DATA.factorCats,
    strategies: DATA.strategyCats,
  },
  stats: DATA.stats,
};

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'factors.json'), JSON.stringify(outFactors, null, 1), 'utf8');
writeFileSync(join(outDir, 'strategies.json'), JSON.stringify(outStrategies, null, 1), 'utf8');
writeFileSync(join(outDir, 'meta.json'), JSON.stringify(meta, null, 1), 'utf8');

// 一致性校验
const fids = new Set(outFactors.map((f) => f.id));
for (const s of outStrategies) {
  for (const fid of s.relatedFactors) {
    if (!fids.has(fid)) throw new Error(`策略 ${s.id} 引用了不存在的因子 ${fid}`);
  }
}
for (const f of outFactors) {
  for (const sid of f.relatedStrategies) {
    if (!outStrategies.some((s) => s.id === sid)) throw new Error(`因子 ${f.id} 引用了不存在的策略 ${sid}`);
  }
}

console.log(
  `已导入：因子 ${outFactors.length}（${JSON.stringify(meta.implementation.factors)}），` +
    `策略 ${outStrategies.length}（${JSON.stringify(meta.implementation.strategies)}）→ ${outDir}`,
);
