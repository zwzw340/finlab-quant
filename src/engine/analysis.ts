import { evaluateAst, parseExpression, type Node } from './expr';
import type { Panel } from './panel';
import type { Series } from './series';

export interface AnalysisOptions {
  horizon?: number;
  groups?: number;
  startDate?: number;
  minStocks?: number;
}

export interface GroupStat {
  label: string;
  meanRet: number;
  totalRet: number;
  cum: number[];
}

export interface LatestValue {
  code: string;
  name: string;
  value: number;
  rank: number;
}

export interface AnalysisMetrics {
  periods: number;
  coverage: number;
  icMean: number;
  icStd: number;
  icir: number;
  tStat: number;
  pValue: number;
  rankIcMean: number;
  rankIcStd: number;
  rankIcir: number;
  monotonicity: number;
  lsTotal: number;
  groupSpread: number;
}

export interface FactorAnalysisResult {
  factorId: string;
  expr: string;
  direction: 1 | -1;
  horizon: number;
  groupCount: number;
  startDate: number;
  endDate: number;
  dates: number[];
  ic: number[];
  rankIc: number[];
  groupReturns: number[][];
  groupCum: number[][];
  groupMean: number[];
  lsCum: number[];
  metrics: AnalysisMetrics;
  latest: LatestValue[];
  elapsedMs: number;
}

// ---------------------------------------------------------------------------
function mean(a: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s / a.length;
}

function std(a: ArrayLike<number>): number {
  const m = mean(a);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - m) ** 2;
  return Math.sqrt(s / a.length);
}

function pearson(x: number[], y: number[]): number {
  const n = x.length;
  if (n < 3) return Number.NaN;
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  if (!(sxx > 0) || !(syy > 0)) return Number.NaN;
  return sxy / Math.sqrt(sxx * syy);
}

/** 秩（平均并列秩），用于 Spearman */
function ranks(v: number[]): number[] {
  const idx = v.map((_, i) => i).sort((a, b) => v[a] - v[b]);
  const r = new Array<number>(v.length);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && v[idx[j + 1]] === v[idx[i]]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k]] = avg;
    i = j + 1;
  }
  return r;
}

function spearman(x: number[], y: number[]): number {
  return pearson(ranks(x), ranks(y));
}

function erf(x: number): number {
  const sign = Math.sign(x);
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

const normCdf = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));

function twoSidedP(t: number): number {
  if (!Number.isFinite(t)) return Number.NaN;
  return 2 * (1 - normCdf(Math.abs(t)));
}

function quantileSorted(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

// ---------------------------------------------------------------------------
export function analyzeFactor(
  panel: Panel,
  series: Series,
  opts: {
    factorId: string;
    direction: 1 | -1;
    ast: Node;
    expr: string;
    names: Map<string, string>;
  } & AnalysisOptions,
): FactorAnalysisResult {
  const t0 = performance.now();
  const horizon = opts.horizon ?? 5;
  const groupCount = opts.groups ?? 5;
  const minStocks = opts.minStocks ?? 30;
  const startDate = opts.startDate ?? 20210701;

  const raw = evaluateAst(opts.ast, { series });
  const { nS, nD } = raw;
  const score = new Float32Array(raw.data.length);
  for (let k = 0; k < raw.data.length; k++) {
    const v = raw.data[k];
    score[k] = Number.isFinite(v) ? v * opts.direction : Number.NaN;
  }

  let startIdx = 0;
  while (startIdx < nD && panel.dates[startIdx] < startDate) startIdx++;

  const dates: number[] = [];
  const ic: number[] = [];
  const rankIc: number[] = [];
  const groupReturns: number[][] = [];
  const ls: number[] = [];
  let coverageSum = 0;

  for (let j = startIdx; j + horizon < nD; j += horizon) {
    const sv: number[] = [];
    const fv: number[] = [];
    for (let i = 0; i < nS; i++) {
      const k = i * nD + j;
      if (!series.listed[k] || series.st[k]) continue;
      const s = score[k];
      if (!Number.isFinite(s)) continue;
      const p0 = series.close.data[k];
      const p1 = series.close.data[i * nD + j + horizon];
      if (!Number.isFinite(p0) || !Number.isFinite(p1) || p0 <= 0) continue;
      sv.push(s);
      fv.push(p1 / p0 - 1);
    }
    if (sv.length < minStocks) continue;

    const icv = pearson(sv, fv);
    const ricv = spearman(sv, fv);
    if (Number.isFinite(icv)) ic.push(icv);
    if (Number.isFinite(ricv)) rankIc.push(ricv);
    if (!Number.isFinite(icv) && !Number.isFinite(ricv)) continue;

    // 分组
    const order = sv.map((_, i) => i).sort((a, b) => sv[a] - sv[b]);
    const g = new Array<number>(groupCount).fill(0);
    const cnt = new Array<number>(groupCount).fill(0);
    const step = sv.length / groupCount;
    for (let r = 0; r < sv.length; r++) {
      const gi = Math.min(groupCount - 1, Math.floor(r / step));
      g[gi] += fv[order[r]];
      cnt[gi]++;
    }
    const gm = g.map((x, k) => (cnt[k] ? x / cnt[k] : Number.NaN));
    if (gm.some((x) => !Number.isFinite(x))) continue;

    groupReturns.push(gm);
    ls.push(gm[groupCount - 1] - gm[0]);
    dates.push(panel.dates[j]);
    coverageSum += sv.length;
  }

  const periods = groupReturns.length;
  const groupCum: number[][] = [];
  for (let g = 0; g < groupCount; g++) {
    const arr: number[] = [];
    let eq = 1;
    for (let p = 0; p < periods; p++) {
      eq *= 1 + groupReturns[p][g];
      arr.push(eq);
    }
    groupCum.push(arr);
  }
  const lsCum: number[] = [];
  let lsEq = 1;
  for (let p = 0; p < periods; p++) {
    lsEq *= 1 + ls[p];
    lsCum.push(lsEq);
  }

  const groupMean = Array.from({ length: groupCount }, (_, g) =>
    periods ? mean(groupReturns.map((r) => r[g])) : Number.NaN,
  );
  const monotonicity = periods
    ? spearman(
        Array.from({ length: groupCount }, (_, i) => i),
        groupMean,
      )
    : Number.NaN;

  const icMean = ic.length ? mean(ic) : Number.NaN;
  const icStd = ic.length > 1 ? std(ic) : Number.NaN;
  const tStat = ic.length > 1 && icStd > 0 ? (icMean / icStd) * Math.sqrt(ic.length) : Number.NaN;
  const rankIcMean = rankIc.length ? mean(rankIc) : Number.NaN;
  const rankIcStd = rankIc.length > 1 ? std(rankIc) : Number.NaN;

  // 最新一期因子值
  let lastDay = nD - 1;
  while (lastDay >= 0 && !Number.isFinite(score[lastDay])) lastDay--;
  const latestRaw: { i: number; v: number }[] = [];
  for (let i = 0; i < nS; i++) {
    const v = score[i * nD + lastDay];
    if (Number.isFinite(v)) latestRaw.push({ i, v });
  }
  latestRaw.sort((a, b) => b.v - a.v);
  const latest: LatestValue[] = latestRaw.slice(0, 10).map((x, k) => ({
    code: panel.codeStrings[x.i],
    name: opts.names.get(panel.codeStrings[x.i]) ?? panel.codeStrings[x.i],
    value: x.v,
    rank: k + 1,
  }));

  const metrics: AnalysisMetrics = {
    periods,
    coverage: periods ? coverageSum / periods : 0,
    icMean,
    icStd,
    icir: icStd > 0 ? icMean / icStd : Number.NaN,
    tStat,
    pValue: twoSidedP(tStat),
    rankIcMean,
    rankIcStd,
    rankIcir: rankIcStd > 0 ? rankIcMean / rankIcStd : Number.NaN,
    monotonicity,
    lsTotal: periods ? lsCum[periods - 1] - 1 : Number.NaN,
    groupSpread: groupMean[groupCount - 1] - groupMean[0],
  };

  return {
    factorId: opts.factorId,
    expr: opts.expr,
    direction: opts.direction,
    horizon,
    groupCount,
    startDate: dates[0] ?? startDate,
    endDate: dates[dates.length - 1] ?? panel.dates[nD - 1],
    dates,
    ic,
    rankIc,
    groupReturns,
    groupCum,
    groupMean,
    lsCum,
    metrics,
    latest,
    elapsedMs: performance.now() - t0,
  };
}

export function parseFactor(expr: string): Node {
  return parseExpression(expr);
}

/** 供图表 / 测试使用的分位数工具 */
export { pearson, spearman, quantileSorted };
