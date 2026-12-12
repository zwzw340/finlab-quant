import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Play, Sigma, Trash2, TriangleAlert } from 'lucide-react';
import { IMPL_HINT, useFullLibrary } from '@/content/library';
import { removeUserStrategy } from '@/content/userContent';
import { EmptyState, ErrorBox, Field, ImplBadge, LevelBadge, Loading } from '@/components/ui';

const TEMPLATE_LABEL: Record<string, string> = {
  cross_section: '截面选股',
  timing: '时序择时',
  rotation: '行业 / 风格轮动',
  equal_weight: '等权组合',
  multi_factor: '多因子合成',
  long_short: '多空对冲',
};

export default function StrategyDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { lib, error } = useFullLibrary();

  if (error) return <ErrorBox message={error} />;
  if (!lib) return <Loading label="加载策略" />;
  const s = id ? lib.strategyMap.get(id) : undefined;
  if (!s) return <EmptyState title="未找到该策略" desc="可能编号有误，请返回策略库。" />;

  const preset = lib.presets.find((p) => p.id === s.id);
  const isCustom = lib.userStrategyIds.has(s.id);
  const remove = () => {
    if (!window.confirm(`删除自定义策略 ${s.id} ${s.name}？`)) return;
    removeUserStrategy(s.id);
    navigate('/strategies');
  };

  const factors = s.relatedFactors
    .map((fid) => lib.factorMap.get(fid))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  return (
    <div className="space-y-5">
      <Link to="/strategies" className="inline-flex items-center gap-1.5 text-[11.5px] text-muted transition hover:text-teal">
        <ArrowLeft className="h-3.5 w-3.5" /> 返回策略库
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mono text-[11px] font-semibold text-muted-2">{s.id}</span>
            <span className="rounded px-1.5 py-0.5 text-[10.5px]" style={{ color: s.catColor, background: s.catBg }}>
              {s.cat}
            </span>
            <LevelBadge level={s.level} />
            <ImplBadge impl={s.implementation} />
            {isCustom && (
              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">自定义</span>
            )}
          </div>
          <h1 className="mt-1.5 text-[26px] font-extrabold tracking-tight">{s.name}</h1>
          <p className="mt-1 max-w-3xl text-[12.5px] leading-6 text-muted">{s.logic}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="rounded-full border border-line bg-white px-3 py-1.5 text-muted">{s.freq}</span>
          <span className="rounded-full border border-line bg-white px-3 py-1.5 text-muted">方向：{s.direction}</span>
          <span className="rounded-full border border-line bg-white px-3 py-1.5 text-muted">换手：{s.turnover}</span>
          {isCustom && (
            <button
              type="button"
              onClick={remove}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3 py-1.5 text-rose-600 transition hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> 删除
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <section className="card p-6">
            <h2 className="text-[13px] font-bold">信号与规则</h2>
            <div className="mt-3 rounded-xl border border-line bg-paper px-4 py-3.5 text-[12px] leading-7 text-ink-2">
              {s.rules}
            </div>
            <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <Field label="参数">{s.params}</Field>
              <Field label="持仓与调仓">{s.position}</Field>
              <Field label="成交时点">{s.timing}</Field>
              <Field label="费用与异常">{s.cost}</Field>
              <Field label="比较基准">{s.bench}</Field>
              <Field label="所需数据">{s.data}</Field>
            </dl>
          </section>

          <section className="card p-6">
            <h2 className="text-[13px] font-bold">市场与实现</h2>
            <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <Field label="市场 / 标的">{s.market}</Field>
              <Field label="公开实现">{s.impl}</Field>
              <Field label="文献来源">{s.source}</Field>
              <Field label="频率">{s.freq}</Field>
            </dl>
          </section>

          <section className="card p-6">
            <h2 className="flex items-center gap-2 text-[13px] font-bold">
              <TriangleAlert className="h-4 w-4 text-amber-600" /> 风险与限制
            </h2>
            <dl className="mt-4 grid gap-x-6 gap-y-4">
              <Field label="主要风险">{s.risk}</Field>
            </dl>
            <div className="mt-3 rounded-xl border border-amber-200/70 bg-amber-50/60 px-4 py-3 text-[11.5px] leading-6 text-amber-900">
              <span className="font-semibold">使用限制：</span>
              {s.limit}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[12.5px] font-bold">可回测性</h2>
              <ImplBadge impl={s.implementation} />
            </div>
            <p className="mt-2 text-[11px] leading-5 text-muted">{IMPL_HINT[s.implementation]}</p>

            {s.template && (
              <div className="mt-3 flex items-center justify-between rounded-lg bg-paper px-3 py-2">
                <span className="text-[10.5px] text-muted-2">实现模板</span>
                <span className="text-[11px] font-semibold text-ink-2">
                  {TEMPLATE_LABEL[s.template] ?? s.template}
                </span>
              </div>
            )}

            <div className="mt-3">
              <div className="text-[10.5px] font-medium text-muted-2">所需条件</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {s.requires.map((r) => (
                  <span key={r} className="rounded bg-paper px-2 py-1 text-[10.5px] text-ink-2">
                    {r}
                  </span>
                ))}
              </div>
            </div>

            {s.implementation === 'executable' ? (
              <div className="mt-4 space-y-2">
                {preset ? (
                  <>
                    <Link
                      to={`/backtest?strategy=${s.id}&run=1`}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal px-3 py-2.5 text-[12px] font-semibold text-white transition hover:bg-teal/90"
                    >
                      <Play className="h-3.5 w-3.5" /> 运行回测
                    </Link>
                    <p className="text-center text-[10.5px] text-muted-2">
                      Top {preset.topN} · 每 {preset.rebalanceDays} 日调仓 · 1000 万
                    </p>
                  </>
                ) : (
                  <div className="rounded-lg border border-line bg-paper px-3 py-2.5 text-[10.5px] leading-5 text-muted-2">
                    该策略的模板将在 P4 第二批接入（时序 / 轮动类需要单独的择时引擎）。
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 rounded-lg border border-line bg-paper px-3 py-2.5 text-[10.5px] leading-5 text-muted-2">
                当前条件不足以完整回测，详情页保留规则与所需数据，供后续扩展。
              </div>
            )}
          </section>

          <section className="card p-5">
            <h2 className="flex items-center gap-2 text-[12.5px] font-bold">
              <Sigma className="h-4 w-4 text-teal" /> 核心因子
              <span className="mono ml-auto text-[10px] text-muted-2">{factors.length}</span>
            </h2>
            {factors.length === 0 ? (
              <p className="mt-2 text-[11px] text-muted-2">该策略未关联具体因子（事件或组合类）。</p>
            ) : (
              <ul className="mt-2 divide-y divide-line-2">
                {factors.map((f) => (
                  <li key={f.id}>
                    <Link
                      to={`/factors/${f.id}`}
                      className="flex items-center gap-2 py-2 text-[11.5px] transition hover:text-teal"
                    >
                      <span className="mono w-10 shrink-0 text-[10px] text-muted-2">{f.id}</span>
                      <span className="truncate">{f.name}</span>
                      <ImplBadge impl={f.implementation} className="ml-auto" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Link
            to="/backtest"
            className="flex items-center justify-between rounded-xl border border-line bg-white p-4 text-[11.5px] text-ink-2 transition hover:border-teal-2/50 hover:text-teal"
          >
            回测中心：参数与四步读结果
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </aside>
      </div>
    </div>
  );
}
