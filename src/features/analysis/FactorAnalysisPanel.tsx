import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import Chart from '@/components/Chart';
import { analyzeFactor, parseFactor, type FactorAnalysisResult } from '@/engine/analysis';
import { getMarketData } from '@/engine/market';

export interface FactorAnalysisPanelProps {
  factorId: string;
  factorName: string;
  expr: string;
  direction: 1 | -1;
}

type State =
  | { status: 'loading'; step: string }
  | { status: 'error'; message: string }
  | { status: 'done'; result: FactorAnalysisResult };

const fmtDate = (d: number) => `${String(d).slice(2, 4)}-${String(d).slice(4, 6)}`;

const fmtPct = (v: number, digits = 2) => (Number.isFinite(v) ? `${(v * 100).toFixed(digits)}%` : '—');
const fmt = (v: number, digits = 4) => (Number.isFinite(v) ? v.toFixed(digits) : '—');

export default function FactorAnalysisPanel(props: FactorAnalysisPanelProps) {
  const { factorId, factorName, expr, direction } = props;
  const [state, setState] = useState<State>({ status: 'loading', step: '准备数据' });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setState({ status: 'loading', step: '加载面板' });
        const { panel, series, names } = await getMarketData();
        if (!alive) return;
        setState({ status: 'loading', step: '计算因子值与 IC' });
        await new Promise((r) => setTimeout(r, 20));
        const result = analyzeFactor(panel, series, {
          factorId,
          direction,
          ast: parseFactor(expr),
          expr,
          names,
          horizon: 5,
        });
        if (alive) setState({ status: 'done', result });
      } catch (e) {
        if (alive) setState({ status: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      alive = false;
    };
  }, [factorId, expr, direction]);

  if (state.status === 'loading') {
    return (
      <section className="card flex items-center gap-3 p-6">
        <Loader2 className="h-4 w-4 animate-spin text-teal" />
        <div>
          <div className="text-[12.5px] font-semibold">正在运行因子分析</div>
          <div className="mt-0.5 text-[11px] text-muted-2">{state.step}…</div>
        </div>
      </section>
    );
  }

  if (state.status === 'error') {
    return (
      <section className="card border-rose-200 bg-rose-50/40 p-6">
        <div className="flex items-center gap-2 text-[12.5px] font-semibold text-rose-700">
          <AlertTriangle className="h-4 w-4" /> 分析失败
        </div>
        <p className="mt-1 text-[11.5px] text-rose-700/80">{state.message}</p>
      </section>
    );
  }

  const r = state.result;
  return (
    <AnalysisView
      result={r}
      factorName={factorName}
      expr={expr}
      direction={direction}
    />
  );
}

function AnalysisView({
  result,
  factorName,
  expr,
  direction,
}: {
  result: FactorAnalysisResult;
  factorName: string;
  expr: string;
  direction: 1 | -1;
}) {
  const m = result.metrics;
  const labels = result.dates.map(fmtDate);

  const groupOption = useMemo(
    () => ({
      grid: { left: 48, right: 16, top: 36, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        valueFormatter: (v: number) => `${(v * 100).toFixed(1)}%`,
      },
      legend: {
        top: 0,
        left: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { fontSize: 10, color: '#5b6b7f' },
      },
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
        axisLabel: { color: '#7b8a9c', fontSize: 10, formatter: (v: number) => `${(v * 100).toFixed(0)}%` },
        splitLine: { lineStyle: { color: '#edf1f6' } },
      },
      series: [
        ...result.groupCum.map((arr, g) => ({
          name: `G${g + 1}`,
          type: 'line',
          data: arr.map((v) => v - 1),
          showSymbol: false,
          smooth: true,
          lineStyle: { width: 1.6 },
          emphasis: { focus: 'series' },
        })),
        {
          name: '多空',
          type: 'line',
          data: result.lsCum.map((v) => v - 1),
          showSymbol: false,
          smooth: true,
          lineStyle: { width: 2, type: 'dashed', color: '#b8860b' },
          itemStyle: { color: '#b8860b' },
        },
      ],
      color: ['#cbd5e1', '#93c5fd', '#60a5fa', '#3b82f6', '#1d4ed8', '#b8860b'],
    }),
    [labels, result],
  );

  const icOption = useMemo(
    () => ({
      grid: { left: 48, right: 16, top: 24, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        valueFormatter: (v: number) => (Number.isFinite(v) ? v.toFixed(3) : '—'),
      },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisLabel: { color: '#7b8a9c', fontSize: 10, interval: Math.max(0, Math.floor(labels.length / 8)) },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: '#7b8a9c', fontSize: 10 },
        splitLine: { lineStyle: { color: '#edf1f6' } },
      },
      series: [
        {
          name: 'Rank IC',
          type: 'bar',
          data: result.rankIc.map((v) => ({
            value: v,
            itemStyle: { color: v >= 0 ? '#e5484d' : '#12a594' },
          })),
          barMaxWidth: 6,
          markLine: {
            symbol: 'none',
            silent: true,
            data: [{ yAxis: m.rankIcMean }],
            lineStyle: { color: '#0b1f33', type: 'dashed', width: 1 },
            label: {
              formatter: `均值 ${m.rankIcMean.toFixed(3)}`,
              fontSize: 9,
              color: '#0b1f33',
              position: 'insideEndTop',
            },
          },
        },
      ],
    }),
    [labels, result, m.rankIcMean],
  );

  return (
    <section className="space-y-4">
      <div className="card p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="mono text-[10.5px] font-semibold tracking-[0.18em] text-teal">FACTOR ANALYSIS</div>
            <h2 className="mt-1 text-[18px] font-bold">{factorName} · 因子分析</h2>
            <p className="mt-1 text-[11.5px] text-muted">
              {result.dates.length} 个调仓期 · 每 {result.horizon} 个交易日 · {result.groupCount} 组 ·
              区间 {result.startDate} ~ {result.endDate} · 本地计算
            </p>
          </div>
          <div className="rounded-lg border border-line bg-paper px-3 py-2 text-[10.5px] text-muted-2">
            方向：{direction === 1 ? '正向（高分预期高收益）' : '反向（低分预期高收益，已取负）'}
          </div>
        </div>
        <pre className="mono mt-3 overflow-x-auto rounded-lg bg-paper px-3 py-2 text-[11px] text-ink-2">{expr}</pre>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Metric label="Rank IC 均值" value={fmt(m.rankIcMean)} tone={m.rankIcMean >= 0 ? 'up' : 'down'} />
          <Metric label="IC 均值" value={fmt(m.icMean)} tone={m.icMean >= 0 ? 'up' : 'down'} />
          <Metric label="IC_IR" value={fmt(m.icir, 2)} tone={m.icir >= 0 ? 'up' : 'down'} />
          <Metric label="t 值 / p 值" value={`${fmt(m.tStat, 2)} / ${fmt(m.pValue, 3)}`} />
          <Metric label="单调性" value={fmt(m.monotonicity, 2)} />
          <Metric label="多空累计" value={fmtPct(m.lsTotal)} tone={m.lsTotal >= 0 ? 'up' : 'down'} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <div className="flex items-baseline justify-between">
            <h3 className="text-[12.5px] font-bold">分组累计收益</h3>
            <span className="text-[10px] text-muted-2">G1→G5 因子值递增</span>
          </div>
          <Chart option={groupOption} height={280} />
        </div>
        <div className="card p-5">
          <div className="flex items-baseline justify-between">
            <h3 className="text-[12.5px] font-bold">Rank IC 序列</h3>
            <span className="text-[10px] text-muted-2">红正绿负</span>
          </div>
          <Chart option={icOption} height={280} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h3 className="text-[12.5px] font-bold">最新一期因子值 · Top 10</h3>
            <span className="mono text-[10px] text-muted-2">n = {Math.round(m.coverage)}</span>
          </div>
          <table className="w-full text-[11.5px]">
            <thead>
              <tr className="border-b border-line text-left text-[10.5px] text-muted-2">
                <th className="px-5 py-2 font-medium">#</th>
                <th className="py-2 font-medium">代码</th>
                <th className="py-2 font-medium">名称</th>
                <th className="py-2 pr-5 text-right font-medium">因子值（已调方向）</th>
              </tr>
            </thead>
            <tbody>
              {result.latest.map((x) => (
                <tr key={x.code} className="border-b border-line-2 last:border-0">
                  <td className="mono px-5 py-2 text-muted-2">{x.rank}</td>
                  <td className="mono py-2 text-muted">{x.code}</td>
                  <td className="py-2">{x.name}</td>
                  <td className="mono py-2 pr-5 text-right">{x.value.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card p-5">
          <h3 className="text-[12.5px] font-bold">解读提示</h3>
          <ul className="mt-2 space-y-2 text-[10.5px] leading-5 text-muted">
            <li>· Rank IC 为因子值与未来 {result.horizon} 日收益的斯皮尔曼相关，绝对值 ≥0.02 可视为有预测力，≥0.05 较优。</li>
            <li>· IC_IR = IC 均值 / IC 标准差，绝对值一般 ≥0.5 才算稳定。</li>
            <li>· 单调性越接近 1，分组收益随因子值递增越明显。</li>
            <li>· 多空累计为 G{result.groupCount} − G1 的逐期复利，未计交易成本与融券费用。</li>
            <li>· 已剔除 ST/*ST 与停牌日，调仓日不足 {30} 只股票的期数不计入。</li>
          </ul>
        </div>
      </div>
    </section>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'up' | 'down' }) {
  return (
    <div className="rounded-xl border border-line bg-paper/50 px-3.5 py-3">
      <div className="text-[10px] text-muted-2">{label}</div>
      <div
        className={`mono mt-1 text-[16px] font-bold ${
          tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : 'text-ink'
        }`}
      >
        {value}
      </div>
    </div>
  );
}
