import clsx from 'clsx';
import { Search, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { IMPL_LABEL } from '@/content/library';
import type { Implementation } from '@/content/types';

const IMPL_STYLE: Record<Implementation, string> = {
  executable: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  derived: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  knowledge: 'bg-slate-50 text-slate-500 ring-slate-400/20',
};

export function ImplBadge({ impl, className }: { impl: Implementation; className?: string }) {
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset',
        IMPL_STYLE[impl],
        className,
      )}
    >
      {IMPL_LABEL[impl]}
    </span>
  );
}

const LEVEL_STYLE: Record<string, string> = {
  低: 'bg-emerald-50 text-emerald-700',
  中: 'bg-amber-50 text-amber-700',
  高: 'bg-rose-50 text-rose-700',
};

export function LevelBadge({ level }: { level: string }) {
  return (
    <span className={clsx('rounded px-1.5 py-0.5 text-[10px] font-semibold', LEVEL_STYLE[level] ?? 'bg-slate-100 text-slate-600')}>
      {level}难度
    </span>
  );
}

export function Chip({
  active,
  onClick,
  children,
  count,
}: {
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] transition',
        active
          ? 'border-navy bg-navy text-white shadow-sm'
          : 'border-line bg-white text-muted hover:border-slate-300 hover:text-ink',
      )}
    >
      {children}
      {typeof count === 'number' && (
        <span className={clsx('mono text-[10px]', active ? 'text-teal-3' : 'text-muted-2')}>{count}</span>
      )}
    </button>
  );
}

export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="relative flex-1 min-w-[220px]">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-2" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-xl border border-line bg-white pl-10 pr-9 text-[13px] outline-none transition focus:border-teal-2 focus:ring-4 focus:ring-teal-2/10"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md bg-line-2 text-muted hover:bg-line"
          aria-label="清空"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </label>
  );
}

export function Select({
  value,
  onChange,
  options,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  label?: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 rounded-xl border border-line bg-white px-3 text-[12.5px] text-ink-2 outline-none transition focus:border-teal-2 focus:ring-4 focus:ring-teal-2/10"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function PageHeader({
  eyebrow,
  title,
  desc,
  right,
}: {
  eyebrow?: string;
  title: string;
  desc?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <div className="mono text-[10.5px] font-semibold tracking-[0.18em] text-teal">{eyebrow}</div>}
        <h1 className="mt-1 text-[22px] font-bold tracking-tight">{title}</h1>
        {desc && <div className="mt-1 max-w-3xl text-[12.5px] leading-6 text-muted">{desc}</div>}
      </div>
      {right && <div className="flex items-center gap-2">{right}</div>}
    </div>
  );
}

export function EmptyState({ title, desc }: { title: string; desc?: string }) {
  return (
    <div className="card grid place-items-center px-6 py-16 text-center">
      <div className="text-[13px] font-semibold text-ink-2">{title}</div>
      {desc && <div className="mt-1 text-[12px] text-muted-2">{desc}</div>}
    </div>
  );
}

export function Loading({ label = '加载中' }: { label?: string }) {
  return (
    <div className="card grid place-items-center gap-3 px-6 py-16">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-line border-t-teal-2" />
      <div className="text-[11.5px] text-muted-2">{label}…</div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] font-medium tracking-wide text-muted-2">{label}</dt>
      <dd className="mt-1 text-[12.5px] leading-6 text-ink-2">{children}</dd>
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className="card border-rose-200 bg-rose-50/50 p-5 text-[12.5px] text-rose-700">{message}</div>
  );
}
