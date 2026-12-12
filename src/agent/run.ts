import type { Factor, Library, Strategy } from '@/content/types';
import { FACTOR_DEFS, directionOf, type FactorDef } from '@/factors/definitions';
import { analyzeFactor, parseFactor } from '@/engine/analysis';
import { evaluateAst } from '@/engine/expr';
import { computeFactorScore, runBacktest } from '@/engine/backtest';
import { getMarketData } from '@/engine/market';
import { parseIntent, type Intent } from './nlu';
import {
  chat,
  commentaryMessages,
  factorGenMessages,
  intentMessages,
  normalizeFactorSpec,
  normalizeIntent,
  parseJsonLoose,
  sanitizeModelText,
  type FactorSpec,
  type LlmConfig,
} from './llm';

export interface AgentStep {
  title: string;
  tool: string;
  ms: number;
  output: string;
}

export interface FactorHit {
  id: string;
  name: string;
  cat: string;
  catColor: string;
  catBg: string;
  implementation: Factor['implementation'];
  formula: string;
  requires: string[];
  score: number;
}

export interface MetricChip {
  label: string;
  value: string;
  tone?: 'up' | 'down';
}

export interface AgentTurn {
  intent: Intent;
  steps: AgentStep[];
  factors: FactorHit[];
  metrics?: MetricChip[];
  reply: string;
  actions: { label: string; to: string }[];
  artifact?: { factorId?: string; strategyId?: string };
  error?: string;
  /** 意图来自规则 / 模型 / 模型失败回退 */
  intentSource?: 'rules' | 'llm' | 'fallback';
  model?: string;
  modelError?: string;
  /** 模型基于指标生成的解读（与确定性结论分开显示） */
  commentary?: string;
  /** 本地库无可用条目时，模型生成并经校验的候选因子 */
  generated?: FactorSpec & { coverage: number };
}

const pct = (v: number, d = 2) => (Number.isFinite(v) ? `${(v * 100).toFixed(d)}%` : '—');
const num = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—');

const KEYWORD_BOOST: Record<string, string[]> = {
  F085: ['低波', '波动率'],
  F018: ['动量'],
  F021: ['反转'],
  F001: ['市值', '微盘', '小盘'],
  F012: ['52周', '高点'],
  F122: ['RSI'],
  F103: ['换手'],
  F138: ['量价'],
  F108: ['成交额'],
};

function relevance(f: Factor, intent: Intent): number {
  if (intent.factorId && f.id === intent.factorId) return 100;
  let s = 0;
  if (intent.category && f.cat === intent.category) s += 8;
  for (const k of intent.keywords) {
    const kk = k.toLowerCase();
    if (f.name.toLowerCase().includes(kk)) s += 7;
    if (f.cat.toLowerCase().includes(kk)) s += 4;
    if (f.meaning.toLowerCase().includes(kk)) s += 3;
    if (f.formula.toLowerCase().includes(kk)) s += 2;
    if (f.data.toLowerCase().includes(kk)) s += 1;
    if ((KEYWORD_BOOST[f.id] ?? []).some((b) => kk.includes(b.toLowerCase()))) s += 12;
  }
  if (s === 0 && intent.raw) {
    // 兜底：整句关键词散落匹配
    const terms = intent.raw.split(/[\s，,。;；]+/).filter((x) => x.length >= 2);
    for (const t of terms) {
      if (f.name.includes(t)) s += 3;
      if (f.meaning.includes(t)) s += 1;
    }
  }
  return s;
}

function toHit(f: Factor, score: number): FactorHit {
  return {
    id: f.id,
    name: f.name,
    cat: f.cat,
    catColor: f.catColor,
    catBg: f.catBg,
    implementation: f.implementation,
    formula: f.formula,
    requires: f.requires,
    score,
  };
}

function pickFactors(lib: Library, intent: Intent, limit = 3): FactorHit[] {
  if (intent.factorId) {
    const f = lib.factorMap.get(intent.factorId);
    if (f) return [toHit(f, 100)];
  }
  const ranked = lib.factors
    .map((f) => ({ f, s: relevance(f, intent) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.f.id.localeCompare(b.f.id))
    .slice(0, limit);
  return ranked.map((x) => toHit(x.f, x.s));
}

function bestExecutable(lib: Library, defs: Record<string, FactorDef>, cat?: string): Factor | undefined {
  const pool = lib.factors.filter((f) => defs[f.id] && (!cat || f.cat === cat));
  return pool.sort((a, b) => a.id.localeCompare(b.id))[0];
}

const analysisCache = new Map<string, { rankIc: number; icir: number; monotonicity: number; lsTotal: number; periods: number }>();
const backtestCache = new Map<string, { annual: number; total: number; mdd: number; sharpe: number; excess: number; trades: number }>();

export async function runAgent(
  query: string,
  lib: Library,
  options: { llm?: LlmConfig; defs?: Record<string, FactorDef> } = {},
): Promise<AgentTurn> {
  const defs = options.defs ?? FACTOR_DEFS;
  const steps: AgentStep[] = [];
  const t0 = performance.now();

  let intent = parseIntent(query);
  let intentSource: AgentTurn['intentSource'] = 'rules';
  let modelError: string | undefined;
  steps.push({
    title: '解析意图',
    tool: 'intent_parser',
    ms: performance.now() - t0,
    output: `动作=${intent.action}｜类别=${intent.category ?? '未限定'}｜Top${intent.topN}｜${intent.rebalanceDays} 日调仓`,
  });

  const llm = options.llm?.enabled && options.llm.apiKey.trim() ? options.llm : undefined;
  if (llm) {
    const t = performance.now();
    try {
      const raw = await chat(llm, intentMessages(query), {
        json: true,
        temperature: 0,
        maxTokens: 320,
        timeoutMs: 25000,
      });
      const parsed = normalizeIntent(parseJsonLoose(raw));
      const merged: Intent = {
        ...intent,
        ...parsed,
        raw: query,
        keywords: parsed.keywords ?? intent.keywords,
        topN: parsed.topN ?? intent.topN,
        rebalanceDays: parsed.rebalanceDays ?? intent.rebalanceDays,
      };
      if (merged.factorId && !lib.factorMap.has(merged.factorId)) delete merged.factorId;
      intent = merged;
      intentSource = 'llm';
      steps.push({
        title: '模型解析意图',
        tool: 'llm_intent',
        ms: performance.now() - t,
        output: `${llm.model} · 动作=${intent.action}｜类别=${intent.category ?? '未限定'}｜Top${intent.topN}｜${intent.rebalanceDays} 日`,
      });
    } catch (e) {
      intentSource = 'fallback';
      modelError = e instanceof Error ? e.message : String(e);
      steps.push({
        title: '模型解析失败，回退规则',
        tool: 'llm_intent',
        ms: performance.now() - t,
        output: modelError.slice(0, 160),
      });
    }
  }

  const addCommentary = async (payload: {
    task: string;
    factorId: string;
    factorName: string;
    metrics: { label: string; value: string }[];
    expr?: string;
  }): Promise<string | undefined> => {
    if (!llm || !llm.commentary) return undefined;
    const t = performance.now();
    try {
      const text = await chat(llm, commentaryMessages(payload), {
        temperature: 0.3,
        maxTokens: 260,
        timeoutMs: 25000,
      });
      const clean = sanitizeModelText(text, 400);
      steps.push({
        title: '模型解读结果',
        tool: 'llm_commentary',
        ms: performance.now() - t,
        output: clean.slice(0, 90),
      });
      return clean;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      modelError = modelError ? (modelError.includes(msg) ? modelError : `${modelError}；${msg}`) : msg;
      steps.push({
        title: '模型解读失败',
        tool: 'llm_commentary',
        ms: performance.now() - t,
        output: msg.slice(0, 160),
      });
      return undefined;
    }
  };

  const tSearch = performance.now();
  const hits = pickFactors(lib, intent, 4);
  steps.push({
    title: '检索因子库',
    tool: 'search_library',
    ms: performance.now() - tSearch,
    output: hits.length ? hits.map((h) => `${h.id} ${h.name}（相关度 ${h.score}）`).join('；') : '无命中',
  });

  let target: Factor | undefined = intent.factorId ? lib.factorMap.get(intent.factorId) : undefined;
  if (!target && hits.length) target = lib.factorMap.get(hits[0].id);
  if (!target && intent.strategyId) {
    const s: Strategy | undefined = lib.strategyMap.get(intent.strategyId);
    const fid = s?.relatedFactors.find((x) => defs[x]);
    if (fid) target = lib.factorMap.get(fid);
  }
  if (!target && intent.category) target = bestExecutable(lib, defs, intent.category);

  const actions: { label: string; to: string }[] = [];
  const artifact = target ? { factorId: target.id } : undefined;
  const hitList = intent.factorId
    ? hits
    : target
      ? hits.map((h) => (h.id === target.id ? { ...h, score: Math.max(h.score, 1) } : h))
      : hits;

  const loadMarket = async () => {
    const t = performance.now();
    try {
      const data = await getMarketData();
      steps.push({
        title: '加载数据面板',
        tool: 'load_panel',
        ms: performance.now() - t,
        output: `400 只 × ${data.panel.nDays} 日 · ${(data.panel.flags.length / 1e6).toFixed(2)}M 单元`,
      });
      return data;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      steps.push({
        title: '加载数据面板失败',
        tool: 'load_panel',
        ms: performance.now() - t,
        output: msg.slice(0, 200),
      });
      throw e;
    }
  };

  const dataFailTurn = (e: unknown): AgentTurn => {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      intent,
      steps,
      factors: hits,
      reply:
        `数据加载失败：${msg}\n` +
        '请确认页面是通过 http 打开的、本地服务仍在运行，然后刷新重试；如果用的是开发服务器，确认它没有退出。',
      actions: [],
      intentSource,
      model: llm?.model,
      modelError,
      error: 'data_load_failed',
    };
  };

  /** 本地库没有可用条目时，请模型设计表达式，校验后在本地执行 */
  const generateFallback = async (reason: string): Promise<AgentTurn | null> => {
    if (!llm) return null;

    let data: Awaited<ReturnType<typeof getMarketData>>;
    try {
      data = await loadMarket();
    } catch (e) {
      return dataFailTurn(e);
    }
    const { panel, series, names } = data;

    const tGen = performance.now();
    let spec: FactorSpec | null = null;
    try {
      const raw = await chat(llm, factorGenMessages(query), {
        json: true,
        temperature: 0.4,
        maxTokens: 420,
        timeoutMs: 30000,
      });
      spec = normalizeFactorSpec(parseJsonLoose(raw));
      steps.push({
        title: '模型生成候选因子',
        tool: 'llm_factor_gen',
        ms: performance.now() - tGen,
        output: spec ? `${spec.name}｜${spec.expr}` : '输出格式不合法',
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      modelError = modelError ? `${modelError}；${msg}` : msg;
      steps.push({
        title: '模型生成失败',
        tool: 'llm_factor_gen',
        ms: performance.now() - tGen,
        output: msg.slice(0, 160),
      });
      return null;
    }
    if (!spec) {
      modelError = modelError ?? '模型给出的因子定义不合法';
      return null;
    }

    const tVal = performance.now();
    let ast: ReturnType<typeof parseFactor> | null = null;
    let coverage = 0;
    try {
      ast = parseFactor(spec.expr);
      const m = evaluateAst(ast, { series });
      for (let j = 0; j < m.nD; j++) {
        let c = 0;
        for (let i = 0; i < m.nS; i++) {
          if (Number.isFinite(m.data[i * m.nD + j])) c++;
        }
        if (c >= 30) coverage++;
      }
      steps.push({
        title: '校验表达式',
        tool: 'validate_expr',
        ms: performance.now() - tVal,
        output: `${coverage} 个交易日覆盖 ≥30 只股票`,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      modelError = modelError ? `${modelError}；${msg}` : msg;
      steps.push({
        title: '表达式校验失败',
        tool: 'validate_expr',
        ms: performance.now() - tVal,
        output: msg.slice(0, 160),
      });
      return null;
    }
    if (!ast || coverage < 20) {
      modelError = modelError ?? '生成因子的有效覆盖不足（<20 个交易日）';
      return null;
    }

    const tAna = performance.now();
    const r = analyzeFactor(panel, series, {
      factorId: 'MODEL',
      direction: spec.direction,
      ast,
      expr: spec.expr,
      names,
      horizon: 5,
    });
    steps.push({
      title: '在本地数据上检验',
      tool: 'analyze_factor',
      ms: performance.now() - tAna,
      output: `${r.metrics.periods} 期 · RankIC ${num(r.metrics.rankIcMean, 3)} · 单调性 ${num(r.metrics.monotonicity, 2)}`,
    });

    const reply =
      `${reason}。模型基于可用字段设计了「${spec.name}」：\n${spec.expr}\n` +
      `在 2021-07 以来、5 日调仓、5 分组下：Rank IC ${num(r.metrics.rankIcMean, 4)}，` +
      `IC_IR ${num(r.metrics.icir)}，单调性 ${num(r.metrics.monotonicity, 2)}，` +
      `多空累计 ${pct(r.metrics.lsTotal)}（${r.metrics.periods} 期）。\n` +
      `该因子未入库，数值仍由本地引擎计算；如果要继续回测，可把表达式加入因子库后再用回测中心。`;

    return {
      intent,
      steps,
      factors: hits,
      metrics: [
        { label: 'Rank IC', value: num(r.metrics.rankIcMean, 4), tone: r.metrics.rankIcMean >= 0 ? 'up' : 'down' },
        { label: 'IC_IR', value: num(r.metrics.icir) },
        { label: '单调性', value: num(r.metrics.monotonicity, 2) },
        { label: '多空累计', value: pct(r.metrics.lsTotal), tone: r.metrics.lsTotal >= 0 ? 'up' : 'down' },
        { label: '期数', value: String(r.metrics.periods) },
        { label: '覆盖', value: `${coverage} 日` },
      ],
      reply,
      actions: [{ label: '浏览因子库', to: '/factors' }],
      generated: { ...spec, coverage },
      intentSource,
      model: llm?.model,
      modelError,
      artifact: undefined,
    };
  };

  if (!target) {
    const gen = await generateFallback('本地库里没有匹配的条目');
    if (gen) return gen;
    return {
      intent,
      steps,
      factors: hits,
      reply:
        '本地库没有匹配的条目，模型也没有给出可用表达式。可以换个说法，或直接给出因子编号（如 F085）。' +
        (llm ? '' : ' 在「模型」设置里填入 Key 后，可以让模型基于可用字段设计候选因子。'),
      actions: [],
      error: 'no_target',
      intentSource,
      model: llm?.model,
      modelError,
    };
  }

  const def = defs[target.id];
  const dir = directionOf(target.direction);

  // 解释：不依赖能否计算
  if (intent.action === 'explain') {
    const reply =
      `${target.id} ${target.name}：${target.meaning}。公式 ${target.formula}；` +
      `方向${target.direction}；最少需要 ${target.minHist} 历史；使用限制：${target.limit}`;
    actions.push({ label: '查看详情', to: `/factors/${target.id}` });
    return { intent, steps, factors: hitList, reply, actions, artifact, intentSource, model: llm?.model, modelError };
  }

  // 知识条目：先请模型生成替代，再降级
  if (!def) {
    const gen = await generateFallback(`本地条目 ${target.id} ${target.name} 缺少「${target.data}」`);
    if (gen) return gen;
    const alt = bestExecutable(lib, defs, target.cat);
    const reply =
      `${target.id} ${target.name} 需要「${target.data}」，当前 400 只面板没有这项数据，` +
      `所以不能给出 IC 或回测。它的公式是：${target.formula}。` +
      (alt ? `同类里 ${alt.id} ${alt.name} 可以直接计算，要先用它跑一版吗？` : '') +
      (llm ? '' : ' 在「模型」设置里填入 Key 后，可以让模型基于可用字段设计替代因子。');
    actions.push({ label: '查看条目', to: `/factors/${target.id}` });
    if (alt) actions.push({ label: `改用 ${alt.name} 分析`, to: `/factors/${alt.id}?analyze=1` });
    return { intent, steps, factors: hitList, reply, actions, artifact, intentSource, model: llm?.model, modelError };
  }

  let market: Awaited<ReturnType<typeof getMarketData>>;
  try {
    market = await loadMarket();
  } catch (e) {
    return dataFailTurn(e);
  }
  const { panel, series, names } = market;

  // 回测
  if (intent.action === 'backtest') {
    const key = `${target.id}:${intent.topN}:${intent.rebalanceDays}`;
    let m = backtestCache.get(key);
    if (!m) {
      const t = performance.now();
      const score = computeFactorScore(series, def.expr, dir);
      const r = runBacktest({
        series,
        dates: panel.dates,
        codes: panel.codeStrings,
        names,
        score,
        config: {
          factorId: target.id,
          strategyName: `${target.name} Top${intent.topN}`,
          expr: def.expr,
          direction: dir,
          topN: intent.topN,
          rebalanceDays: intent.rebalanceDays,
          startDate: 20210701,
          endDate: 20251231,
          initialCash: 10_000_000,
          commissionRate: 0.00025,
          minCommission: 5,
          stampDutyRate: 0.0005,
          slippageBps: 5,
          maxWeight: 1,
          excludeST: true,
          minHistoryDays: 60,
        },
      });
      const mm = r.metrics;
      m = { annual: mm.annualReturn, total: mm.totalReturn, mdd: mm.maxDrawdown, sharpe: mm.sharpe, excess: mm.excessAnnual, trades: mm.tradeCount };
      backtestCache.set(key, m);
      steps.push({
        title: '运行回测',
        tool: 'run_backtest',
        ms: performance.now() - t,
        output: `Top${intent.topN} / ${intent.rebalanceDays} 日 · ${mm.tradeCount} 笔`,
      });
    }
    const reply =
      `${target.id} ${target.name} · Top${intent.topN} · 每 ${intent.rebalanceDays} 日调仓：\n` +
      `总收益 ${pct(m.total)}，年化 ${pct(m.annual)}，超额年化 ${pct(m.excess)}，` +
      `最大回撤 ${pct(m.mdd)}，夏普 ${num(m.sharpe)}，交易 ${m.trades} 笔。` +
      (intent.note ? `\n注意：${intent.note}。` : '');
    actions.push({ label: '打开回测页', to: `/backtest?factor=${target.id}&run=1` });
    actions.push({ label: '查看因子', to: `/factors/${target.id}` });
    const commentary = await addCommentary({
      task: 'backtest',
      factorId: target.id,
      factorName: target.name,
      expr: def.expr,
      metrics: [
        { label: '总收益', value: pct(m.total) },
        { label: '年化', value: pct(m.annual) },
        { label: '超额年化', value: pct(m.excess) },
        { label: '最大回撤', value: pct(m.mdd) },
        { label: '夏普', value: num(m.sharpe) },
        { label: '交易笔数', value: String(m.trades) },
      ],
    });
    return {
      intent,
      steps,
      factors: hitList,
      metrics: [
        { label: '年化', value: pct(m.annual), tone: m.annual >= 0 ? 'up' : 'down' },
        { label: '总收益', value: pct(m.total), tone: m.total >= 0 ? 'up' : 'down' },
        { label: '超额年化', value: pct(m.excess), tone: m.excess >= 0 ? 'up' : 'down' },
        { label: '最大回撤', value: pct(m.mdd) },
        { label: '夏普', value: num(m.sharpe) },
        { label: '交易', value: `${m.trades} 笔` },
      ],
      reply,
      actions,
      artifact,
      intentSource,
      model: llm?.model,
      modelError,
      commentary,
    };
  }

  // 分析（默认）
  const key = `A:${target.id}`;
  let a = analysisCache.get(key);
  if (!a) {
    const t = performance.now();
    const r = analyzeFactor(panel, series, {
      factorId: target.id,
      direction: dir,
      ast: parseFactor(def.expr),
      expr: def.expr,
      names,
      horizon: 5,
    });
    a = {
      rankIc: r.metrics.rankIcMean,
      icir: r.metrics.icir,
      monotonicity: r.metrics.monotonicity,
      lsTotal: r.metrics.lsTotal,
      periods: r.metrics.periods,
    };
    analysisCache.set(key, a);
    steps.push({
      title: '运行因子分析',
      tool: 'analyze_factor',
      ms: performance.now() - t,
      output: `${a.periods} 期 · RankIC ${num(a.rankIc, 3)} · 单调性 ${num(a.monotonicity, 2)}`,
    });
  }

  const verdict =
    Math.abs(a.rankIc) >= 0.05 ? '预测力较强' : Math.abs(a.rankIc) >= 0.02 ? '有一定预测力' : '预测力偏弱';
  const windowMatch = /(\d+)\s*日/.exec(intent.raw);
  const windowNote =
    windowMatch && windowMatch[1] !== '20' && target.id === 'F085'
      ? `\n注意：库里的可执行版本是 20 日窗口，你提到的 ${windowMatch[1]} 日需要新增一条表达式；框架改一行即可接入。`
      : '';
  const reply =
    `${target.id} ${target.name} 在 2021-07 以来、5 日调仓、5 分组的检验里：` +
    `Rank IC 均值 ${num(a.rankIc, 4)}，IC_IR ${num(a.icir)}，单调性 ${num(a.monotonicity, 2)}，` +
    `多空累计 ${pct(a.lsTotal)}（${a.periods} 期）。方向${dir === 1 ? '正向' : '已按低值优先取负'}，结论是${verdict}。` +
    (Math.abs(a.rankIc) < 0.02 ? '\n建议换窗口、换调仓周期或叠加中性化后再看，不要直接上组合。' : '\n可以把它做成 Top-N 组合，再跑一次回测验证成本后的表现。') +
    windowNote;

  actions.push({ label: '打开因子详情', to: `/factors/${target.id}` });
  actions.push({ label: '转成组合回测', to: `/backtest?factor=${target.id}&run=1` });

  const commentary = await addCommentary({
    task: 'factor_analysis',
    factorId: target.id,
    factorName: target.name,
    expr: def.expr,
    metrics: [
      { label: 'Rank IC 均值', value: num(a.rankIc, 4) },
      { label: 'IC_IR', value: num(a.icir) },
      { label: '单调性', value: num(a.monotonicity, 2) },
      { label: '多空累计', value: pct(a.lsTotal) },
      { label: '期数', value: String(a.periods) },
      { label: '调仓频率', value: '5 日' },
    ],
  });

  return {
    intent,
    steps,
    factors: hitList,
    metrics: [
      { label: 'Rank IC', value: num(a.rankIc, 4), tone: a.rankIc >= 0 ? 'up' : 'down' },
      { label: 'IC_IR', value: num(a.icir) },
      { label: '单调性', value: num(a.monotonicity, 2) },
      { label: '多空累计', value: pct(a.lsTotal), tone: a.lsTotal >= 0 ? 'up' : 'down' },
      { label: '期数', value: `${a.periods}` },
      { label: '频率', value: '5 日' },
    ],
    reply,
    actions,
    artifact,
    intentSource,
    model: llm?.model,
    modelError,
    commentary,
  };
}
