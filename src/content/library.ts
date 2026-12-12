import { useEffect, useMemo, useState } from 'react';
import type { Factor, Implementation, Library, LibraryMeta, Strategy } from './types';
import { FACTOR_DEFS, type FactorDef } from '@/factors/definitions';
import { STRATEGY_PRESETS, type StrategyPreset } from '@/strategies/presets';
import { useUserContent, type UserContent } from './userContent';

const base = import.meta.env.BASE_URL.replace(/\/$/, '');

let libraryCache: Library | null = null;
let libraryPending: Promise<Library> | null = null;
let metaCache: LibraryMeta | null = null;

async function fetchJson<T>(path: string): Promise<T> {
  const url = `${base}${path}`;
  let res: Response;
  try {
    res = await fetch(url);
  } catch (e) {
    throw new Error(`加载 ${url} 失败：${e instanceof Error ? e.message : String(e)}`);
  }
  if (!res.ok) throw new Error(`加载失败：${path}（HTTP ${res.status}）`);
  return (await res.json()) as T;
}

export function loadLibrary(): Promise<Library> {
  if (libraryCache) return Promise.resolve(libraryCache);
  if (!libraryPending) {
    libraryPending = (async () => {
      const [factors, strategies, meta] = await Promise.all([
        fetchJson<Factor[]>('/content/factors.json'),
        fetchJson<Strategy[]>('/content/strategies.json'),
        fetchJson<LibraryMeta>('/content/meta.json'),
      ]);
      const lib: Library = {
        factors,
        strategies,
        meta,
        factorMap: new Map(factors.map((f) => [f.id, f])),
        strategyMap: new Map(strategies.map((s) => [s.id, s])),
      };
      libraryCache = lib;
      return lib;
    })().catch((e) => {
      libraryPending = null;
      throw e;
    });
  }
  return libraryPending;
}

export function useLibrary(): { lib: Library | null; error: string | null } {
  const [lib, setLib] = useState<Library | null>(libraryCache);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (lib) return;
    let alive = true;
    loadLibrary()
      .then((l) => alive && setLib(l))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [lib]);
  return { lib, error };
}

export function useMeta(): { meta: LibraryMeta | null; error: string | null } {
  const [meta, setMeta] = useState<LibraryMeta | null>(metaCache);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (meta) return;
    let alive = true;
    fetchJson<LibraryMeta>('/content/meta.json')
      .then((m) => {
        metaCache = m;
        if (alive) setMeta(m);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [meta]);
  return { meta, error };
}

export const IMPL_LABEL: Record<Implementation, string> = {
  executable: '可运行',
  derived: '需扩展',
  knowledge: '知识条目',
};

export const IMPL_HINT: Record<Implementation, string> = {
  executable: '当前面板可直接计算并回测',
  derived: '需要近似实现或额外数据（如融券）',
  knowledge: '缺少数据源，仅提供定义与实现方案',
};

export function matches(text: string, query: string): boolean {
  if (!query) return true;
  return text.toLowerCase().includes(query.toLowerCase());
}

export function factorHaystack(f: Factor): string {
  return [f.id, f.name, f.cat, f.meaning, f.formula, f.data, f.source, f.dataSrc, f.limit, f.output]
    .join(' ')
    .toLowerCase();
}

export function strategyHaystack(s: Strategy): string {
  return [s.id, s.name, s.cat, s.logic, s.rules, s.market, s.source, s.impl, s.limit, s.factors]
    .join(' ')
    .toLowerCase();
}

// ---------------------------------------------------------------------------
// 用户自建因子 / 策略：与内置库合并成完整库

export interface FullLibrary extends Library {
  defs: Record<string, FactorDef>;
  presets: StrategyPreset[];
  userFactorIds: Set<string>;
  userStrategyIds: Set<string>;
}

const fallbackColor = { color: '#0f766e', bg: '#e6f4f1' };

function customFactor(
  uf: UserContent['factors'][number],
  user: UserContent,
  color: string,
  bg: string,
): Factor {
  const dir = uf.direction === 'negative' ? '负（低值预期高收益）' : '正（高值预期高收益）';
  return {
    id: uf.id,
    name: uf.name,
    cat: uf.cat,
    scope: '自定义',
    meaning: uf.meaning,
    formula: uf.expr,
    data: '日行情（收盘价、收益、换手、成交额、市值、成交量）',
    freqIn: '日频',
    freqCalc: '日频',
    param: '—',
    minHist: '≥20 个交易日',
    output: '个股截面值',
    direction: dir,
    basis: '用户自定义表达式',
    missing: '缺失不参与截面',
    outlier: '按研究设计',
    standard: '截面 Z-score 或 Rank',
    neutral: '可选',
    lag: 'T 日收盘计算，T+1 可交易',
    source: '用户自定义',
    dataSrc: '本地量价面板',
    limit: '仅用于研究，不构成投资建议',
    freqGroup: '自定义',
    catColor: color,
    catBg: bg,
    implementation: 'executable',
    requires: ['日行情'],
    relatedStrategies: user.strategies.filter((s) => s.factorId === uf.id).map((s) => s.id),
  };
}

function customStrategy(us: UserContent['strategies'][number], color: string, bg: string): Strategy {
  return {
    id: us.id,
    name: us.name,
    cat: us.cat,
    market: 'A 股',
    logic: us.logic,
    rules: us.logic,
    params: `Top ${us.topN}；每 ${us.rebalanceDays} 个交易日调仓`,
    position: `等权持有 ${us.topN} 只`,
    timing: 'T 日收盘信号，T+1 收盘成交',
    cost: '佣金万 2.5（最低 5 元），卖出印花税 0.05%，滑点 5bp',
    bench: '样本池等权',
    data: '日行情',
    source: '用户自定义',
    risk: '自定义策略未经样本外检验，可能过拟合',
    impl: '本地表达式 + 回测引擎',
    limit: '仅用于研究，不构成投资建议',
    freq: '日频',
    direction: '截面',
    turnover: `约 ${us.rebalanceDays} 日一次`,
    factors: us.factorId,
    level: us.level,
    catColor: color,
    catBg: bg,
    implementation: 'executable',
    template: 'cross_section',
    templateFactor: us.factorId,
    requires: ['日行情'],
    relatedFactors: [us.factorId],
  };
}

export function mergeLibrary(lib: Library, user: UserContent): FullLibrary {
  const factorColor = (cat: string) => lib.meta.categories.factors.find((c) => c.name === cat) ?? fallbackColor;
  const strategyColor = (cat: string) => lib.meta.categories.strategies.find((c) => c.name === cat) ?? fallbackColor;

  const userFactors = user.factors.map((uf) => {
    const c = factorColor(uf.cat);
    return customFactor(uf, user, c.color, c.bg);
  });
  const userStrategies = user.strategies.map((us) => {
    const c = strategyColor(us.cat);
    return customStrategy(us, c.color, c.bg);
  });

  const defs: Record<string, FactorDef> = { ...FACTOR_DEFS };
  for (const uf of user.factors) defs[uf.id] = { expr: uf.expr, note: uf.meaning };

  const presets: StrategyPreset[] = [
    ...STRATEGY_PRESETS,
    ...user.strategies.map((us) => ({
      id: us.id,
      name: us.name,
      factorId: us.factorId,
      topN: us.topN,
      rebalanceDays: us.rebalanceDays,
      note: us.logic,
    })),
  ];

  let factorCats = lib.meta.categories.factors.map((c) => ({ ...c }));
  let strategyCats = lib.meta.categories.strategies.map((c) => ({ ...c }));
  for (const uf of user.factors) {
    const c = factorColor(uf.cat);
    const idx = factorCats.findIndex((x) => x.name === uf.cat);
    if (idx >= 0) factorCats[idx] = { ...factorCats[idx], count: factorCats[idx].count + 1 };
    else factorCats.push({ name: uf.cat, color: c.color, bg: c.bg, count: 1 });
  }
  for (const us of user.strategies) {
    const c = strategyColor(us.cat);
    const idx = strategyCats.findIndex((x) => x.name === us.cat);
    if (idx >= 0) strategyCats[idx] = { ...strategyCats[idx], count: strategyCats[idx].count + 1 };
    else strategyCats.push({ name: us.cat, color: c.color, bg: c.bg, count: 1 });
  }

  const factors = [...lib.factors, ...userFactors];
  const strategies = [...lib.strategies, ...userStrategies];
  return {
    factors,
    strategies,
    meta: {
      ...lib.meta,
      counts: {
        ...lib.meta.counts,
        factors: lib.meta.counts.factors + userFactors.length,
        strategies: lib.meta.counts.strategies + userStrategies.length,
      },
      implementation: {
        factors: {
          ...lib.meta.implementation.factors,
          executable: lib.meta.implementation.factors.executable + userFactors.length,
        },
        strategies: {
          ...lib.meta.implementation.strategies,
          executable: lib.meta.implementation.strategies.executable + userStrategies.length,
        },
      },
      categories: { factors: factorCats, strategies: strategyCats },
    },
    factorMap: new Map(factors.map((f) => [f.id, f])),
    strategyMap: new Map(strategies.map((s) => [s.id, s])),
    defs,
    presets,
    userFactorIds: new Set(user.factors.map((f) => f.id)),
    userStrategyIds: new Set(user.strategies.map((s) => s.id)),
  };
}

export function useFullLibrary(): { lib: FullLibrary | null; error: string | null } {
  const { lib, error } = useLibrary();
  const user = useUserContent();
  const full = useMemo(() => (lib ? mergeLibrary(lib, user) : null), [lib, user]);
  return { lib: full, error };
}