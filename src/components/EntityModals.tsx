import { useState } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import { addUserFactor, addUserStrategy, validateFactorExpr } from '@/content/userContent';

const inputCls =
  'mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-[12px] outline-none focus:border-teal-2';

function Shell({
  title,
  desc,
  onClose,
  children,
}: {
  title: string;
  desc: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4" onClick={onClose}>
      <div
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-bold">{title}</h2>
            <p className="mt-0.5 text-[10.5px] text-muted">{desc}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-muted-2 hover:bg-paper hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function CreateFactorModal({
  open,
  cats,
  onClose,
}: {
  open: boolean;
  cats: { name: string }[];
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [cat, setCat] = useState(cats.find((c) => c.name === '波动与风险')?.name ?? cats[0]?.name ?? '自定义');
  const [direction, setDirection] = useState<'positive' | 'negative'>('positive');
  const [meaning, setMeaning] = useState('');
  const [expr, setExpr] = useState('STDDEV(RET, 20) * SQRT(252)');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError('请填写因子名称');
    if (!meaning.trim()) return setError('请填写一句话说明');
    setSaving(true);
    try {
      await validateFactorExpr(expr);
      addUserFactor({
        name: name.trim(),
        cat,
        direction,
        expr: expr.trim(),
        meaning: meaning.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Shell title="新建因子" desc="表达式会在本地面板上校验覆盖后保存到当前浏览器，可立即分析/回测。" onClose={onClose}>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">因子名称</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="例如：20 日低波" className={inputCls} />
          </label>
          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">类别</span>
            <select value={cat} onChange={(e) => setCat(e.target.value)} className={inputCls}>
              {cats.map((c) => (
                <option key={c.name} value={c.name}>{c.name}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">方向</span>
            <select value={direction} onChange={(e) => setDirection(e.target.value as typeof direction)} className={inputCls}>
              <option value="positive">正向（值越高预期收益越高）</option>
              <option value="negative">反向（值越低预期收益越高）</option>
            </select>
          </label>
          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">说明</span>
            <input value={meaning} onChange={(e) => setMeaning(e.target.value)} maxLength={120} placeholder="一句话说明经济含义" className={inputCls} />
          </label>
        </div>

        <label className="block">
          <span className="text-[10.5px] font-medium text-muted-2">表达式（DSL）</span>
          <textarea
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            rows={3}
            spellCheck={false}
            className="mono mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[11.5px] leading-6 outline-none focus:border-teal-2"
          />
        </label>
        <p className="rounded-lg bg-paper px-3 py-2 text-[10px] leading-5 text-muted-2">
          变量：CLOSE RET TURNOVER AMOUNT MV VOLUME MARKET；函数：DELAY RETURNS MEAN SUM STDDEV TS_MAX TS_MIN
          TS_RANK SKEW KURT COUNT EMA CORR COV RANK ZSCORE ABS LOG SIGN SQRT EXP MAX MIN POW。
          窗口 5–252，表达式 ≤240 字符。
        </p>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[10.5px] leading-5 text-rose-700">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-xl border border-line bg-white px-4 py-2 text-[11.5px] text-ink-2">
            取消
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal px-4 py-2 text-[11.5px] font-semibold text-white transition hover:bg-teal/90 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            {saving ? '校验中…' : '保存并加入因子库'}
          </button>
        </div>
      </form>
    </Shell>
  );
}

export function CreateStrategyModal({
  open,
  cats,
  factors,
  onClose,
}: {
  open: boolean;
  cats: { name: string }[];
  factors: { id: string; name: string }[];
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [cat, setCat] = useState(cats[0]?.name ?? '自定义');
  const [level, setLevel] = useState<'低' | '中' | '高'>('中');
  const [factorId, setFactorId] = useState(factors[0]?.id ?? '');
  const [topN, setTopN] = useState(20);
  const [rebalanceDays, setRebalanceDays] = useState(20);
  const [logic, setLogic] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError('请填写策略名称');
    if (!logic.trim()) return setError('请填写一句话策略逻辑');
    if (!factorId) return setError('请选择核心因子');
    addUserStrategy({
      name: name.trim(),
      cat,
      level,
      logic: logic.trim(),
      factorId,
      topN,
      rebalanceDays,
    });
    onClose();
  };

  return (
    <Shell title="新建策略" desc="选择核心因子与持仓/调仓参数，保存后可在回测中心直接运行。" onClose={onClose}>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">策略名称</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="例如：低波 20 只月度" className={inputCls} />
          </label>
          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">类别</span>
            <select value={cat} onChange={(e) => setCat(e.target.value)} className={inputCls}>
              {cats.map((c) => (
                <option key={c.name} value={c.name}>{c.name}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">核心因子</span>
            <select value={factorId} onChange={(e) => setFactorId(e.target.value)} className={inputCls}>
              {factors.map((f) => (
                <option key={f.id} value={f.id}>{f.id} · {f.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">难度</span>
            <select value={level} onChange={(e) => setLevel(e.target.value as typeof level)} className={inputCls}>
              <option value="低">低</option>
              <option value="中">中</option>
              <option value="高">高</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">持仓数量 Top-N</span>
            <select value={topN} onChange={(e) => setTopN(Number(e.target.value))} className={inputCls}>
              {[5, 10, 20, 30, 50, 400].map((n) => (
                <option key={n} value={n}>{n === 400 ? '全样本等权' : `${n} 只`}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">调仓周期</span>
            <select value={rebalanceDays} onChange={(e) => setRebalanceDays(Number(e.target.value))} className={inputCls}>
              {[5, 10, 20, 60].map((n) => (
                <option key={n} value={n}>每 {n} 个交易日</option>
              ))}
            </select>
          </label>
        </div>

        <label className="block">
          <span className="text-[10.5px] font-medium text-muted-2">策略逻辑</span>
          <textarea
            value={logic}
            onChange={(e) => setLogic(e.target.value)}
            rows={3}
            placeholder="例如：按核心因子排序买入前 20 只，等权持有，每 20 个交易日调仓"
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[11.5px] leading-6 outline-none focus:border-teal-2"
          />
        </label>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[10.5px] leading-5 text-rose-700">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-xl border border-line bg-white px-4 py-2 text-[11.5px] text-ink-2">
            取消
          </button>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-teal px-4 py-2 text-[11.5px] font-semibold text-white transition hover:bg-teal/90">
            <Plus className="h-3.5 w-3.5" /> 保存并加入策略库
          </button>
        </div>
      </form>
    </Shell>
  );
}
