import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { History, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import Sparkline from '@/components/Sparkline';
import { clearRuns, fmtMoney, fmtNum, fmtPct, listRuns, type RunRecord } from '@/engine/runs';

const fmtTime = (t: number) => {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default function Runs() {
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    setRuns(listRuns());
  }, []);

  const clear = () => {
    clearRuns();
    setRuns([]);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="RUN HISTORY"
        title="运行历史"
        desc="每次回测都保存参数快照与指标，用于复现与横向对比。记录只存在当前浏览器（localStorage），最多保留 20 条。"
        right={
          runs.length > 0 ? (
            <button
              type="button"
              onClick={clear}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-[11px] text-muted transition hover:border-rose-200 hover:text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" /> 清空记录
            </button>
          ) : undefined
        }
      />

      {runs.length === 0 ? (
        <div className="card grid place-items-center px-6 py-20 text-center">
          <History className="h-8 w-8 text-muted-2" />
          <div className="mt-3 text-[13px] font-semibold">还没有运行记录</div>
          <p className="mt-1 text-[11.5px] text-muted">去回测中心跑一次，记录会自动出现在这里。</p>
          <Link
            to="/backtest?strategy=S006&run=1"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal px-4 py-2.5 text-[12px] font-semibold text-white transition hover:bg-teal/90"
          >
            运行低波动组合
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="记录数" value={`${runs.length}`} />
            <Stat label="最近策略" value={runs[0].strategyName} small />
            <Stat label="最近总收益" value={fmtPct(runs[0].metrics.totalReturn)} tone={runs[0].metrics.totalReturn >= 0} />
            <Stat label="最近最大回撤" value={fmtPct(runs[0].metrics.maxDrawdown)} />
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-[11.5px]">
                <thead>
                  <tr className="border-b border-line text-left text-[10px] text-muted-2">
                    <th className="px-5 py-2.5 font-medium">时间</th>
                    <th className="py-2.5 font-medium">策略</th>
                    <th className="py-2.5 font-medium">因子</th>
                    <th className="py-2.5 text-right font-medium">总收益</th>
                    <th className="py-2.5 text-right font-medium">年化</th>
                    <th className="py-2.5 text-right font-medium">夏普</th>
                    <th className="py-2.5 text-right font-medium">最大回撤</th>
                    <th className="py-2.5 text-right font-medium">笔数</th>
                    <th className="py-2.5 text-center font-medium">净值</th>
                    <th className="px-5 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r) => (
                    <tr
                      key={r.id}
                      className="cursor-pointer border-b border-line-2 transition last:border-0 hover:bg-paper/60"
                      onClick={() => setOpen(open === r.id ? null : r.id)}
                    >
                      <td className="mono px-5 py-2.5 text-muted-2">{fmtTime(r.createdAt)}</td>
                      <td className="py-2.5 font-medium">{r.strategyName}</td>
                      <td className="mono py-2.5 text-muted-2">{r.factorId}</td>
                      <td className={`mono py-2.5 text-right ${r.metrics.totalReturn >= 0 ? 'text-up' : 'text-down'}`}>
                        {fmtPct(r.metrics.totalReturn)}
                      </td>
                      <td className="mono py-2.5 text-right">{fmtPct(r.metrics.annualReturn)}</td>
                      <td className="mono py-2.5 text-right">{fmtNum(r.metrics.sharpe)}</td>
                      <td className="mono py-2.5 text-right text-muted">{fmtPct(r.metrics.maxDrawdown)}</td>
                      <td className="mono py-2.5 text-right text-muted-2">{r.metrics.tradeCount}</td>
                      <td className="py-1.5 text-center">
                        <div className="inline-block">
                          <Sparkline values={r.equitySample} width={96} height={26} />
                        </div>
                      </td>
                      <td className="px-5 py-2.5 text-right text-[10px] text-teal">{open === r.id ? '收起' : '详情'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {open && (
            <Detail run={runs.find((r) => r.id === open)!} />
          )}
        </>
      )}

      <p className="text-[10px] leading-5 text-muted-2">
        说明：运行记录保存在浏览器本地，清空缓存会丢失；不同设备的记录不互通。参数快照包含区间、Top-N、调仓周期、
        初始资金与全部成本参数。
      </p>
    </div>
  );
}

function Detail({ run }: { run: RunRecord }) {
  const c = run.config;
  const m = run.metrics;
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-[13px] font-bold">{run.strategyName} · 参数快照</div>
        <div className="mono text-[10px] text-muted-2">{run.id}</div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2.5 text-[11px] sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['区间', `${c.startDate} ~ ${c.endDate}`],
          ['Top-N', `${c.topN} 只`],
          ['调仓', `每 ${c.rebalanceDays} 日`],
          ['初始资金', fmtMoney(c.initialCash)],
          ['最终权益', fmtMoney(m.finalValue)],
          ['基准年化', fmtPct(m.benchmarkAnnual)],
          ['超额年化', fmtPct(m.excessAnnual)],
          ['索提诺', fmtNum(m.sortino)],
          ['卡玛', fmtNum(m.calmar)],
          ['波动率', fmtPct(m.volatility)],
          ['日胜率', fmtPct(m.winRate)],
          ['换手', fmtPct(m.turnover, 1)],
          ['佣金', `${(c.commissionRate * 10000).toFixed(1)} bp`],
          ['印花税', `${(c.stampDutyRate * 100).toFixed(2)}%`],
          ['滑点', `${c.slippageBps} bps`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg border border-line bg-paper/50 px-3 py-2">
            <div className="text-[9.5px] text-muted-2">{k}</div>
            <div className="mono mt-0.5 text-[11px] font-semibold">{v}</div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          to="/backtest"
          className="rounded-lg border border-line bg-white px-3 py-1.5 text-[10.5px] text-ink-2 transition hover:border-teal-2/50 hover:text-teal"
        >
          去回测中心用相同参数复现
        </Link>
      </div>
    </section>
  );
}

function Stat({
  label,
  value,
  small,
  tone,
}: {
  label: string;
  value: string;
  small?: boolean;
  tone?: boolean;
}) {
  return (
    <div className="card px-4 py-3">
      <div className="text-[10px] text-muted-2">{label}</div>
      <div
        className={`mono mt-1 font-bold ${small ? 'text-[12.5px]' : 'text-[18px]'} ${
          tone === undefined ? 'text-ink' : tone ? 'text-up' : 'text-down'
        }`}
      >
        {value}
      </div>
    </div>
  );
}
