import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layers, Plus } from 'lucide-react';
import { factorHaystack, matches, useFullLibrary } from '@/content/library';
import { CreateFactorModal } from '@/components/EntityModals';
import type { Factor, Implementation } from '@/content/types';
import { Chip, EmptyState, ErrorBox, ImplBadge, Loading, PageHeader, SearchBox, Select } from '@/components/ui';

const PAGE = 36;

export default function Factors() {
  const { lib, error } = useFullLibrary();
  const [showCreate, setShowCreate] = useState(false);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('全部');
  const [impl, setImpl] = useState<'all' | Implementation>('all');
  const [sort, setSort] = useState('id');
  const [limit, setLimit] = useState(PAGE);

  const cats = lib?.meta.categories.factors ?? [];

  const filtered = useMemo(() => {
    if (!lib) return [];
    let list = lib.factors.filter((f) => {
      if (cat !== '全部' && f.cat !== cat) return false;
      if (impl !== 'all' && f.implementation !== impl) return false;
      return matches(factorHaystack(f), q.trim());
    });
    list = [...list].sort((a, b) => {
      const ca = lib.userFactorIds.has(a.id) ? 0 : 1;
      const cb = lib.userFactorIds.has(b.id) ? 0 : 1;
      if (ca !== cb) return ca - cb;
      if (sort === 'name') return a.name.localeCompare(b.name, 'zh');
      if (sort === 'cat') return a.cat.localeCompare(b.cat, 'zh') || a.id.localeCompare(b.id);
      return a.id.localeCompare(b.id);
    });
    return list;
  }, [lib, q, cat, impl, sort]);

  const reset = () => {
    setQ('');
    setCat('全部');
    setImpl('all');
    setSort('id');
    setLimit(PAGE);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="FACTOR LIBRARY"
        title="因子库"
        desc={`${lib?.meta.counts.factors ?? 181} 条因子，覆盖规模价值、动量反转、质量盈利、波动风险等类别。每条记录保留公式、数据口径、缺失/异常处理与来源；也可以自己写表达式建因子。`}
        right={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              data-testid="create-factor"
              className="inline-flex items-center gap-1.5 rounded-full bg-teal px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-teal/90"
            >
              <Plus className="h-3.5 w-3.5" /> 新建因子
            </button>
            <span className="hidden rounded-full bg-teal-3/30 px-3 py-1.5 text-[11px] font-semibold text-teal sm:inline">
              {lib ? Object.keys(lib.defs).length : 57} 已接入分析
            </span>
          </div>
        }
      />

      {error && <ErrorBox message={error} />}
      {!lib && !error && <Loading label="加载因子库" />}

      {lib && (
        <>
          <div className="flex flex-wrap gap-1.5">
            <Chip active={cat === '全部'} onClick={() => { setCat('全部'); setLimit(PAGE); }} count={lib.factors.length}>
              全部
            </Chip>
            {cats.map((c) => (
              <Chip
                key={c.name}
                active={cat === c.name}
                onClick={() => { setCat(c.name); setLimit(PAGE); }}
                count={c.count}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: c.color }} />
                {c.name}
              </Chip>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SearchBox
              value={q}
              onChange={(v) => { setQ(v); setLimit(PAGE); }}
              placeholder="搜索名称、公式、口径、来源、限制……"
            />
            <Select
              label="可计算性"
              value={impl}
              onChange={(v) => { setImpl(v as typeof impl); setLimit(PAGE); }}
              options={[
                { value: 'all', label: '全部状态' },
                { value: 'executable', label: '可运行' },
                { value: 'derived', label: '需扩展' },
                { value: 'knowledge', label: '知识条目' },
              ]}
            />
            <Select
              label="排序"
              value={sort}
              onChange={setSort}
              options={[
                { value: 'id', label: '按编号' },
                { value: 'name', label: '按名称' },
                { value: 'cat', label: '按类别' },
              ]}
            />
            <button
              type="button"
              onClick={reset}
              className="h-10 rounded-xl px-3 text-[11.5px] text-muted transition hover:bg-white hover:text-ink"
            >
              重置
            </button>
            <span className="mono ml-auto text-[10.5px] text-muted-2">
              {filtered.length} / {lib.factors.length}
            </span>
          </div>

          {filtered.length === 0 ? (
            <EmptyState title="没有匹配的因子" desc="试试减少筛选条件，或清空搜索词。" />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.slice(0, limit).map((f) => (
                  <FactorCard key={f.id} f={f} canAnalyze={Boolean(lib.defs[f.id])} />
                ))}
              </div>
              {limit < filtered.length && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setLimit((n) => n + PAGE)}
                    className="rounded-xl border border-line bg-white px-5 py-2.5 text-[12px] font-medium text-ink-2 shadow-sm transition hover:border-teal-2/50 hover:text-teal"
                  >
                    加载更多（剩余 {filtered.length - limit} 条）
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {lib && (
        <CreateFactorModal
          open={showCreate}
          cats={lib.meta.categories.factors}
          onClose={() => setShowCreate(false)}
        />
      )}
    </div>
  );
}

function FactorCard({ f, canAnalyze }: { f: Factor; canAnalyze: boolean }) {
  return (
    <Link
      to={`/factors/${f.id}`}
      className="group relative flex flex-col overflow-hidden rounded-xl border border-line bg-white p-4 pl-5 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-card"
      style={{ borderLeft: `4px solid ${f.catColor}` }}
    >
      <div className="flex items-center gap-2">
        <span className="mono text-[10.5px] font-semibold text-muted-2">{f.id}</span>
        <span
          className="rounded px-1.5 py-0.5 text-[10px] font-medium"
          style={{ color: f.catColor, background: f.catBg }}
        >
          {f.cat}
        </span>
        <ImplBadge impl={f.implementation} className="ml-auto" />
      </div>

      <h3 className="mt-2 text-[14px] font-bold leading-snug tracking-tight group-hover:text-teal">
        {f.name}
      </h3>
      <p className="mono mt-1.5 line-clamp-2 text-[10.5px] leading-5 text-muted" title={f.formula}>
        {f.formula}
      </p>

      <div className="mt-auto flex items-center gap-3 pt-3 text-[10.5px] text-muted-2">
        <span className="rounded bg-paper px-1.5 py-0.5">{f.freqGroup}</span>
        <span className="inline-flex items-center gap-1">
          <Layers className="h-3 w-3" /> {f.relatedStrategies.length} 个策略
        </span>
        {canAnalyze ? (
          <span className="ml-auto inline-flex items-center gap-1 text-teal">
            <span className="h-1.5 w-1.5 rounded-full bg-teal-2" /> 分析已接入
          </span>
        ) : (
          <span className="ml-auto text-muted-2">{f.implementation === 'executable' ? '分析待接入' : ''}</span>
        )}
      </div>
    </Link>
  );
}
