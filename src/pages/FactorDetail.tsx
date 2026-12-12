import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, Database, FlaskConical, Layers, Lock, Play, Trash2 } from 'lucide-react';
import { IMPL_HINT, IMPL_LABEL, useFullLibrary } from '@/content/library';
import { removeUserFactor } from '@/content/userContent';
import { directionOf } from '@/factors/definitions';
import { EmptyState, ErrorBox, Field, ImplBadge, LevelBadge, Loading } from '@/components/ui';

const AnalysisPanel = lazy(() => import('@/features/analysis/FactorAnalysisPanel'));

export default function FactorDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { lib, error } = useFullLibrary();
  const [copied, setCopied] = useState(false);
  const [showAnalysis, setShowAnalysis] = useState(params.get('analyze') === '1');
  const analysisRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showAnalysis) return;
    const t = setTimeout(() => {
      analysisRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => clearTimeout(t);
  }, [showAnalysis]);

  if (error) return <ErrorBox message={error} />;
  if (!lib) return <Loading label="加载因子" />;
  const f = id ? lib.factorMap.get(id) : undefined;
  if (!f) return <EmptyState title="未找到该因子" desc="可能编号有误，请返回因子库。" />;

  const def = lib.defs[f.id];
  const dir = directionOf(f.direction);
  const isCustom = lib.userFactorIds.has(f.id);

  const remove = () => {
    if (!isCustom) return;
    if (!window.confirm(`删除自定义因子 ${f.id} ${f.name}？依赖它的自定义策略会一并删除。`)) return;
    removeUserFactor(f.id);
    navigate('/factors');
  };

  const related = f.relatedStrategies
    .map((sid) => lib.strategyMap.get(sid))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(f.formula);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="space-y-5">
      <Link to="/factors" className="inline-flex items-center gap-1.5 text-[11.5px] text-muted transition hover:text-teal">
        <ArrowLeft className="h-3.5 w-3.5" /> 返回因子库
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="mono text-[11px] font-semibold text-muted-2">{f.id}</span>
            <span className="rounded px-1.5 py-0.5 text-[10.5px]" style={{ color: f.catColor, background: f.catBg }}>
              {f.cat}
            </span>
            <ImplBadge impl={f.implementation} />
            {isCustom && (
              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">自定义</span>
            )}
          </div>
          <h1 className="mt-1.5 text-[26px] font-extrabold tracking-tight">{f.name}</h1>
          <p className="mt-1 text-[12.5px] text-muted">{f.meaning}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-line bg-white px-3 py-1.5 text-[11px] text-muted">
            方向：{f.direction}
          </span>
          {isCustom && (
            <button
              type="button"
              onClick={remove}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-[11.5px] text-rose-600 transition hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> 删除
            </button>
          )}
          <button
            type="button"
            onClick={copy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-1.5 text-[11.5px] text-ink-2 transition hover:border-teal-2/50 hover:text-teal"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? '已复制' : '复制公式'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <section className="card p-6">
            <h2 className="text-[13px] font-bold">公式</h2>
            <pre className="mono mt-3 overflow-x-auto rounded-xl border border-line bg-paper px-4 py-3.5 text-[12px] leading-6 text-ink">
              {f.formula}
            </pre>
            <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="输出">{f.output}</Field>
              <Field label="最少历史">{f.minHist}</Field>
            </dl>
          </section>

          <section className="card p-6">
            <h2 className="text-[13px] font-bold">数据与频率</h2>
            <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <Field label="所需数据">{f.data}</Field>
              <Field label="适用对象">{f.scope}</Field>
              <Field label="输入频率">{f.freqIn}</Field>
              <Field label="计算频率">{f.freqCalc}</Field>
              <Field label="参数">{f.param}</Field>
              <Field label="标准化">{f.standard}</Field>
            </dl>
          </section>

          <section className="card p-6">
            <h2 className="flex items-center gap-2 text-[13px] font-bold">
              <FlaskConical className="h-4 w-4 text-teal" /> 研究口径
            </h2>
            <p className="mt-1 text-[11px] text-muted-2">复现一条因子时，真正决定结果的是这些细节。</p>
            <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <Field label="计算口径">{f.basis}</Field>
              <Field label="缺失处理">{f.missing}</Field>
              <Field label="异常值">{f.outlier}</Field>
              <Field label="中性化">{f.neutral}</Field>
              <Field label="滞后处理">{f.lag}</Field>
              <Field label="方向">{f.direction}</Field>
            </dl>
          </section>

          <section className="card p-6">
            <h2 className="text-[13px] font-bold">来源与限制</h2>
            <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <Field label="文献来源">{f.source}</Field>
              <Field label="候选数据源">{f.dataSrc}</Field>
            </dl>
            <div className="mt-4 rounded-xl border border-amber-200/70 bg-amber-50/60 px-4 py-3 text-[11.5px] leading-6 text-amber-900">
              <span className="font-semibold">使用限制：</span>
              {f.limit}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[12.5px] font-bold">可计算性</h2>
              <ImplBadge impl={f.implementation} />
            </div>
            <p className="mt-2 text-[11px] leading-5 text-muted">{IMPL_HINT[f.implementation]}</p>

            <div className="mt-3">
              <div className="text-[10.5px] font-medium text-muted-2">所需数据</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {f.requires.map((r) => (
                  <span key={r} className="rounded bg-paper px-2 py-1 text-[10.5px] text-ink-2">
                    {r}
                  </span>
                ))}
              </div>
            </div>

            {f.implementation === 'executable' ? (
              <div className="mt-4 space-y-2">
                {def ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowAnalysis(true)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal px-3 py-2.5 text-[12px] font-semibold text-white transition hover:bg-teal/90"
                    >
                      <Play className="h-3.5 w-3.5" /> 运行因子分析
                    </button>
                    <p className="text-center text-[10.5px] text-muted-2">
                      400 只样本 · 2021-07 起 · 5 日调仓 · 5 组
                    </p>
                    <Link
                      to={`/backtest?factor=${f.id}&run=1`}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-[11.5px] font-medium text-ink-2 transition hover:border-teal-2/50 hover:text-teal"
                    >
                      用该因子构建组合回测
                    </Link>
                  </>
                ) : (
                  <div className="rounded-lg border border-line bg-paper px-3 py-2.5 text-[10.5px] leading-5 text-muted-2">
                    该因子的表达式将在 P3 第二批接入，当前仅展示定义与口径。
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 rounded-lg border border-line bg-paper px-3 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
                  <Lock className="h-3.5 w-3.5" /> 当前数据集暂不可计算
                </div>
                <p className="mt-1 text-[10.5px] leading-4 text-muted-2">
                  缺少所需数据源，条目保留完整定义与实现口径。
                </p>
              </div>
            )}
          </section>

          <section className="card p-5">
            <h2 className="flex items-center gap-2 text-[12.5px] font-bold">
              <Layers className="h-4 w-4 text-teal" /> 相关策略
              <span className="mono ml-auto text-[10px] text-muted-2">{related.length}</span>
            </h2>
            {related.length === 0 ? (
              <p className="mt-2 text-[11px] text-muted-2">暂未关联策略。</p>
            ) : (
              <ul className="mt-2 divide-y divide-line-2">
                {related.slice(0, 8).map((s) => (
                  <li key={s.id}>
                    <Link
                      to={`/strategies/${s.id}`}
                      className="flex items-center gap-2 py-2 text-[11.5px] transition hover:text-teal"
                    >
                      <span className="mono w-10 shrink-0 text-[10px] text-muted-2">{s.id}</span>
                      <span className="truncate">{s.name}</span>
                      <LevelBadge level={s.level} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-line bg-white/60 p-4 text-[10.5px] leading-5 text-muted-2">
            <div className="flex items-center gap-1.5 font-semibold text-ink-2">
              <Database className="h-3.5 w-3.5 text-teal" /> 数据可用性
            </div>
            <p className="mt-1">
              “{IMPL_LABEL[f.implementation]}”表示该条目在 400 只样本面板上的实现状态，不影响其作为研究参考的完整性。
            </p>
          </section>
        </aside>
      </div>

      {showAnalysis && def && (
        <div ref={analysisRef} className="scroll-mt-20">
          <Suspense fallback={<Loading label="加载分析模块" />}>
            <AnalysisPanel
              factorId={f.id}
              factorName={f.name}
              expr={def.expr}
              direction={dir}
            />
          </Suspense>
        </div>
      )}
    </div>
  );
}
