import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Loader2, Play, RotateCcw } from 'lucide-react';
import { useFullLibrary } from '@/content/library';
import { PageHeader } from '@/components/ui';
import { FACTOR_DEFS, directionOf } from '@/factors/definitions';
import { STRATEGY_PRESETS } from '@/strategies/presets';
import { getMarketData } from '@/engine/market';
import { computeFactorScore, runBacktest, type BacktestResult } from '@/engine/backtest';
import { downsample, fmtMoney, fmtNum, fmtPct, saveRun } from '@/engine/runs';

const Chart = lazy(() => import('@/components/Chart'));

const fmtDate = (d: number) => `${String(d).slice(0, 4)}-${String(d).slice(4, 6)}-${String(d).slice(6, 8)}`;
const shortDate = (d: number) => `${String(d).slice(2, 4)}-${String(d).slice(4, 6)}`;

type Status =
  | { kind: 'idle' }
  | { kind: 'loading'; step: string }
  | { kind: 'error'; message: string }
  | { kind: 'done'; result: BacktestResult };

export default function Backtest() {
  const { lib } = useFullLibrary();
  const [params] = useSearchParams();
  const initialPreset = params.get('strategy') ?? 'S006';
  const [presetId, setPresetId] = useState(initialPreset);
  const [customFactor, setCustomFactor] = useState(params.get('factor') ?? '');
  const [topN, setTopN] = useState(20);
  const [rebalance, setRebalance] = useState(20);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const startedRef = useRef(false);

  const presets = lib?.presets ?? STRATEGY_PRESETS;
  const defs = lib?.defs ?? FACTOR_DEFS;
  const preset = presets.find((p) => p.id === presetId);
  const factorId = customFactor || preset?.factorId || 'F085';
  const factor = lib?.factorMap.get(factorId);
  const def = defs[factorId];

  useEffect(() => {
    if (preset) {
      setTopN(preset.topN);
      setRebalance(preset.rebalanceDays);
    }
  }, [presetId, preset?.topN, preset?.rebalanceDays]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async () => {
    if (!factor || !def) return;
    setStatus({ kind: 'loading', step: '加载面板' });
    try {
      const { panel, series, names } = await getMarketData();
      setStatus({ kind: 'loading', step: '计算因子值' });
      await new Promise((r) => setTimeout(r, 20));
      const score = computeFactorScore(series, def.expr, directionOf(factor.direction));
      setStatus({ kind: 'loading', step: '撮合与绩效计算' });
      const config = {
        factorId,
        strategyName: customFactor ? `${factor.name} 组合` : preset?.name ?? factor.name,
        expr: def.expr,
        direction: directionOf(factor.direction),
        topN,
        rebalanceDays: rebalance,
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
      };
      const result = runBacktest({ series, dates: panel.dates, codes: panel.codeStrings, names, score, config });
      setStatus({ kind: 'done', result });
      saveRun({
        id: `${Date.now()}-${factorId}`,
        createdAt: Date.now(),
        strategyName: config.strategyName,
        factorId,
        factorName: factor.name,
        config,
        metrics: result.metrics,
        equitySample: downsample(result.equity),
        datesSample: downsample(result.dates.map((d) => Number(d))),
      });
    } catch (e) {
      setStatus({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };

  useEffect(() => {
    if (params.get('run') === '1' && lib && !startedRef.current) {
      startedRef.current = true;
      void run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lib, params]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="BACKTEST ENGINE"
        title="回测中心"
        desc="T 日收盘给信号，T+1 收盘成交；涨停不买、跌停不卖、停牌不成交。结果按“核心指标 → 净值曲线 → 持仓贡献 → 交易时间线”四步阅读。"
        right={
          <span className="rounded-full bg-teal-3/30 px-3 py-1.5 text-[11px] font-semibold text-teal">
            1000 万 · 2021-07 起
          </span>
        }
      />

      <section className="card p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">策略模板</span>
            <select
              value={presetId}
              onChange={(e) => {
                setPresetId(e.target.value);
                setCustomFactor('');
              }}
              className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-[12px] outline-none focus:border-teal-2"
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} · {p.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">或自定义因子</span>
            <select
              value={customFactor}
              onChange={(e) => setCustomFactor(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-[12px] outline-none focus:border-teal-2"
            >
              <option value="">跟随模板（{preset?.factorId}）</option>
              {Object.keys(defs).map((fid) => (
                <option key={fid} value={fid}>
                  {fid} · {lib?.factorMap.get(fid)?.name ?? fid}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">持仓数量 Top-N</span>
            <select
              value={topN}
              onChange={(e) => setTopN(Number(e.target.value))}
              className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-[12px] outline-none focus:border-teal-2"
            >
              {[5, 10, 20, 30, 50, 400].map((n) => (
                <option key={n} value={n}>
                  {n === 400 ? '全样本等权' : `${n} 只`}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">调仓周期</span>
            <select
              value={rebalance}
              onChange={(e) => setRebalance(Number(e.target.value))}
              className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-[12px] outline-none focus:border-teal-2"
            >
              {[5, 10, 20, 60].map((n) => (
                <option key={n} value={n}>
                  每 {n} 个交易日
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void run()}
            disabled={status.kind === 'loading' || !def}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal px-4 py-2.5 text-[12px] font-semibold text-white transition hover:bg-teal/90 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {status.kind === 'loading' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            运行回测
          </button>
          <span className="text-[10.5px] text-muted-2">
            {preset?.note} · 佣金万 2.5（最低 5 元）· 卖出印花税 0.05% · 滑点 5bps · 剔除 ST
          </span>
        </div>
      </section>

      {status.kind === 'loading' && (
        <section className="card flex items-center gap-3 p-6">
          <Loader2 className="h-4 w-4 animate-spin text-teal" />
          <div>
            <div className="text-[12.5px] font-semibold">回测运行中</div>
            <div className="mt-0.5 text-[11px] text-muted-2">{status.step}…</div>
          </div>
        </section>
      )}

      {status.kind === 'error' && (
        <section className="card border-rose-200 bg-rose-50/40 p-6">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-rose-700">
            <AlertTriangle className="h-4 w-4" /> 回测失败
          </div>
          <p className="mt-1 text-[11.5px] text-rose-700/80">{status.message}</p>
        </section>
      )}

      {status.kind === 'done' && <ResultView result={status.result} />}

      {status.kind === 'idle' && (
        <section className="card p-6 text-[12px] leading-6 text-muted">
          <div className="text-[13px] font-bold text-ink">还没运行</div>
          <p className="mt-1">
            选一个策略模板或自定义因子，点「运行回测」。默认从 2021-07-01 跑到 2025-12-31，初始资金 1000 万。
          </p>
          <p className="mt-3 text-[11px] text-muted-2">
            想看因子本身的预测力，去{' '}
            <Link to="/factors/F085?analyze=1" className="text-teal hover:underline">
              因子分析
            </Link>
            。
          </p>
        </section>
      )}
    </div>
  );
}

function ResultView({ result }: { result: BacktestResult }) {
  const m = result.metrics;
  const labels = result.dates.map(shortDate);
  const equityOption = useMemo(() => {
    const start = result.config.initialCash;
    return {
      grid: { left: 52, right: 16, top: 32, bottom: 24 },
      tooltip: {
        trigger: 'axis',
        valueFormatter: (v: number) => `${((v - 1) * 100).toFixed(1)}%`,
      },
      legend: { top: 0, left: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 10, color: '#5b6b7f' } },
      xAxis: {
        type: 'category',
        data: labels,
        boundaryGap: false,
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisLabel: { color: '#7b8a9c', fontSize: 10, interval: Math.max(0, Math.floor(labels.length / 8)) },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: '#7b8a9c', fontSize: 10, formatter: (v: number) => `${((v - 1) * 100).toFixed(0)}%` },
        splitLine: { lineStyle: { color: '#edf1f6' } },
      },
      series: [
        {
          name: '策略',
          type: 'line',
          data: result.equity.map((v) => v / start),
          showSymbol: false,
          smooth: true,
          lineStyle: { width: 2, color: '#0f766e' },
          itemStyle: { color: '#0f766e' },
        },
        {
          name: '基准',
          type: 'line',
          data: result.benchmark,
          showSymbol: false,
          smooth: true,
          lineStyle: { width: 1.4, type: 'dashed', color: '#94a3b8' },
          itemStyle: { color: '#94a3b8' },
        },
      ],
    };
  }, [result, labels]);

  const ddOption = useMemo(
    () => ({
      grid: { left: 52, right: 16, top: 8, bottom: 20 },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${(v * 100).toFixed(1)}%` },
      xAxis: {
        type: 'category',
        data: labels,
        boundaryGap: false,
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisLabel: { show: false },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: '#7b8a9c', fontSize: 9, formatter: (v: number) => `${(v * 100).toFixed(0)}%` },
        splitLine: { lineStyle: { color: '#edf1f6' } },
      },
      series: [
        {
          name: '回撤',
          type: 'line',
          data: result.drawdown,
          showSymbol: false,
          lineStyle: { width: 1, color: '#64748b' },
          areaStyle: { color: 'rgba(100,116,139,.18)' },
        },
      ],
    }),
    [result, labels],
  );

  const metrics: [string, string, 'up' | 'down' | undefined][] = [
    ['总收益', fmtPct(m.totalReturn), m.totalReturn >= 0 ? 'up' : 'down'],
    ['年化收益', fmtPct(m.annualReturn), m.annualReturn >= 0 ? 'up' : 'down'],
    ['基准年化', fmtPct(m.benchmarkAnnual), undefined],
    ['超额年化', fmtPct(m.excessAnnual), m.excessAnnual >= 0 ? 'up' : 'down'],
    ['最大回撤', fmtPct(m.maxDrawdown), undefined],
    ['夏普比率', fmtNum(m.sharpe), undefined],
    ['索提诺', fmtNum(m.sortino), undefined],
    ['卡玛比率', fmtNum(m.calmar), undefined],
    ['年化波动', fmtPct(m.volatility), undefined],
    ['日胜率', fmtPct(m.winRate), undefined],
    ['年化换手', fmtPct(m.turnover, 1), undefined],
    ['交易笔数', String(m.tradeCount), undefined],
  ];

  return (
    <div className="space-y-4">
      <section className="card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="text-[13px] font-bold">{result.config.strategyName}</div>
            <div className="mt-0.5 text-[10.5px] text-muted-2">
              {fmtDate(result.dates[0])} ~ {fmtDate(result.dates[result.dates.length - 1])} · Top {result.config.topN} ·
              每 {result.config.rebalanceDays} 日调仓 · 初始 {fmtMoney(result.config.initialCash)} · 最终{' '}
              {fmtMoney(result.metrics.finalValue)}
            </div>
          </div>
          <div className="mono text-[10px] text-muted-2">因子 {result.config.factorId} · 本地计算</div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {metrics.map(([label, value, tone]) => (
            <div key={label} className="rounded-xl border border-line bg-paper/50 px-3 py-2.5">
              <div className="text-[10px] text-muted-2">{label}</div>
              <div
                className={`mono mt-0.5 text-[15px] font-bold ${
                  tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : 'text-ink'
                }`}
              >
                {value}
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4">
        <section className="card p-5">
          <div className="flex items-baseline justify-between">
            <h3 className="text-[12.5px] font-bold">净值曲线</h3>
            <span className="text-[10px] text-muted-2">策略 vs 基准 · 初始净值 1</span>
          </div>
          <Suspense fallback={<div className="h-[300px]" />}>
            <Chart option={equityOption} height={300} />
          </Suspense>
        </section>
        <section className="card p-5">
          <div className="flex items-baseline justify-between">
            <h3 className="text-[12.5px] font-bold">回撤</h3>
            <span className="text-[10px] text-muted-2">最大回撤 {fmtPct(m.maxDrawdown)}</span>
          </div>
          <Suspense fallback={<div className="h-[140px]" />}>
            <Chart option={ddOption} height={140} />
          </Suspense>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h3 className="text-[12.5px] font-bold">持仓贡献</h3>
            <span className="mono text-[10px] text-muted-2">Top {Math.min(10, result.positions.length)}</span>
          </div>
          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-b border-line text-left text-[10px] text-muted-2">
                <th className="px-5 py-2 font-medium">代码</th>
                <th className="py-2 font-medium">名称</th>
                <th className="py-2 text-right font-medium">笔数</th>
                <th className="py-2 pr-5 text-right font-medium">盈亏</th>
              </tr>
            </thead>
            <tbody>
              {result.positions.slice(0, 10).map((p) => (
                <tr key={p.code} className="border-b border-line-2 last:border-0">
                  <td className="mono px-5 py-2 text-muted">{p.code}</td>
                  <td className="py-2">{p.name}</td>
                  <td className="mono py-2 text-right text-muted-2">{p.trades}</td>
                  <td className={`mono py-2 pr-5 text-right ${p.pnl >= 0 ? 'text-up' : 'text-down'}`}>
                    {fmtMoney(p.pnl)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h3 className="text-[12.5px] font-bold">交易时间线</h3>
            <span className="mono text-[10px] text-muted-2">最近 40 笔 / 共 {result.trades.length}</span>
          </div>
          <div className="max-h-[360px] overflow-y-auto">
            <table className="w-full text-[11px]">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-line text-left text-[10px] text-muted-2">
                  <th className="px-5 py-2 font-medium">日期</th>
                  <th className="py-2 font-medium">标的</th>
                  <th className="py-2 font-medium">方向</th>
                  <th className="py-2 text-right font-medium">价格</th>
                  <th className="py-2 pr-5 text-right font-medium">费用</th>
                </tr>
              </thead>
              <tbody>
                {result.trades
                  .slice(-40)
                  .reverse()
                  .map((t, k) => (
                    <tr key={`${t.date}-${t.code}-${t.side}-${k}`} className="border-b border-line-2 last:border-0">
                      <td className="mono px-5 py-1.5 text-muted-2">{fmtDate(t.date).slice(2)}</td>
                      <td className="py-1.5">
                        <span className="mono text-muted">{t.code}</span> {t.name}
                      </td>
                      <td className={`py-1.5 ${t.side === 'buy' ? 'text-up' : 'text-down'}`}>
                        {t.side === 'buy' ? '买' : '卖'}
                      </td>
                      <td className="mono py-1.5 text-right">{t.price.toFixed(2)}</td>
                      <td className="mono py-1.5 pr-5 text-right text-muted-2">{t.fee.toFixed(0)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white/60 px-5 py-3 text-[10.5px] text-muted-2">
        <RotateCcw className="h-3.5 w-3.5" />
        口径：T+1 收盘成交、涨停不买、跌停不卖、停牌不成交、100 股整手、佣金万 2.5（最低 5 元）、卖出印花税
        0.05%、滑点 5bps、基准为样本池市值加权。历史回测不代表未来收益。
      </section>
    </div>
  );
}
