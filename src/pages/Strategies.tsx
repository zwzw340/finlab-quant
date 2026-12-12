import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Plus, Sigma } from 'lucide-react';
import { matches, strategyHaystack, useFullLibrary } from '@/content/library';
import { CreateStrategyModal } from '@/components/EntityModals';
import type { Implementation, Strategy } from '@/content/types';
import { Chip, EmptyState, ErrorBox, ImplBadge, LevelBadge, Loading, PageHeader, SearchBox, Select } from '@/components/ui';

const PAGE = 36;
const LEVELS = ['全部', '低', '中', '高'] as const;

export default function Strategies() {
  const { lib, error } = useFullLibrary();
  const [showCreate, setShowCreate] = useState(false);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('全部');
  const [level, setLevel] = useState<(typeof LEVELS)[number]>('全部');
  const [impl, setImpl] = useState<'all' | Implementation>('all');
  const [sort, setSort] = useState('id');
  const [limit, setLimit] = useState(PAGE);

  const cats = lib?.meta.categories.strategies ?? [];

  const filtered = useMemo(() => {
    if (!lib) return [];
    const list = lib.strategies.filter((s) => {
      if (cat !== '全部' && s.cat !== cat) return false;
      if (level !== '全部' && s.level !== level) return false;
      if (impl !== 'all' && s.implementation !== impl) return false;
      return matches(strategyHaystack(s), q.trim());
    });
    return [...list].sort((a, b) => {
      const ca = lib.userStrategyIds.has(a.id) ? 0 : 1;
      const cb = lib.userStrategyIds.has(b.id) ? 0 : 1;
      if (ca !== cb) return ca - cb;
      if (sort === 'name') return a.name.localeCompare(b.name, 'zh');
      if (sort === 'level') return a.level.localeCompare(b.level) || a.id.localeCompare(b.id);
      return a.id.localeCompare(b.id);
    });
  }, [lib, q, cat, level, impl, sort]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="STRATEGY LIBRARY"
        title="策略库"
        desc={`${lib?.meta.counts.strategies ?? 96} 条策略，覆盖因子截面、事件驱动、趋势时序、套利中性、资产配置与 A 股特色。也可以基于任意可计算因子自建策略。`}
        right={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              data-testid="create-strategy"
              className="inline-flex items-center gap-1.5 rounded-full bg-teal px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-teal/90"
            >
              <Plus className="h-3.5 w-3.5" /> 新建策略
            </button>
            <span className="hidden rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 sm:inline">
              {lib ? lib.strategies.filter((s) => s.implementation === 'executable').length : 13} 可回测
            </span>
          </div>
        }
      />

      {error && <ErrorBox message={error} />}
      {!lib && !error && <Loading label="加载策略库" />}

      {lib && (
        <>
          <div className="flex flex-wrap gap-1.5">
            <Chip active={cat === '全部'} onClick={() => { setCat('全部'); setLimit(PAGE); }} count={lib.strategies.length}>
              全部
            </Chip>
            {cats.map((c) => (
              <Chip key={c.name} active={cat === c.name} onClick={() => { setCat(c.name); setLimit(PAGE); }} count={c.count}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: c.color }} />
                {c.name}
              </Chip>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SearchBox
              value={q}
              onChange={(v) => { setQ(v); setLimit(PAGE); }}
              placeholder="搜索名称、规则、市场、风险、来源……"
            />
            <Select
              label="难度"
              value={level}
              onChange={(v) => { setLevel(v as typeof level); setLimit(PAGE); }}
              options={LEVELS.map((l) => ({ value: l, label: l === '全部' ? '全部难度' : `${l}难度` }))}
            />
            <Select
              label="可回测性"
              value={impl}
              onChange={(v) => { setImpl(v as typeof impl); setLimit(PAGE); }}
              options={[
                { value: 'all', label: '全部状态' },
                { value: 'executable', label: '可回测' },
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
                { value: 'level', label: '按难度' },
              ]}
            />
            <span className="mono ml-auto text-[10.5px] text-muted-2">
              {filtered.length} / {lib.strategies.length}
            </span>
          </div>

          {filtered.length === 0 ? (
            <EmptyState title="没有匹配的策略" desc="试试减少筛选条件，或清空搜索词。" />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.slice(0, limit).map((s) => (
                  <StrategyCard key={s.id} s={s} />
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
        <CreateStrategyModal
          open={showCreate}
          cats={lib.meta.categories.strategies}
          factors={Object.entries(lib.defs).map(([id]) => ({ id, name: lib.factorMap.get(id)?.name ?? id }))}
          onClose={() => setShowCreate(false)}
        />
      )}
    </div>
  );
}

function StrategyCard({ s }: { s: Strategy }) {
  return (
    <Link
      to={`/strategies/${s.id}`}
      className="group relative flex flex-col overflow-hidden rounded-xl border border-line bg-white p-4 pl-5 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-card"
      style={{ borderLeft: `4px solid ${s.catColor}` }}
    >
      <div className="flex items-center gap-2">
        <span className="mono text-[10.5px] font-semibold text-muted-2">{s.id}</span>
        <span className="rounded px-1.5 py-0.5 text-[10px]" style={{ color: s.catColor, background: s.catBg }}>
          {s.cat}
        </span>
        <ImplBadge impl={s.implementation} className="ml-auto" />
      </div>

      <h3 className="mt-2 text-[14px] font-bold leading-snug tracking-tight group-hover:text-teal">{s.name}</h3>
      <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-muted">{s.logic}</p>

      <div className="mt-auto flex items-center gap-2 pt-3 text-[10.5px] text-muted-2">
        <LevelBadge level={s.level} />
        <span className="rounded bg-paper px-1.5 py-0.5">{s.freq}</span>
        <span className="inline-flex items-center gap-1">
          <Sigma className="h-3 w-3" /> {s.relatedFactors.length} 个因子
        </span>
        <ArrowUpRight className="ml-auto h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100" />
      </div>
    </Link>
  );
}
