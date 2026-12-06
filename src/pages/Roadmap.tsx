import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, CircleDashed } from 'lucide-react';
import { PageHeader } from '@/components/ui';

export interface RoadmapProps {
  eyebrow: string;
  title: string;
  desc: ReactNode;
  phase: string;
  ready: string[];
  pending: string[];
  links?: { to: string; label: string }[];
  children?: ReactNode;
}

export default function Roadmap({ eyebrow, title, desc, phase, ready, pending, links, children }: RoadmapProps) {
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        desc={desc}
        right={
          <span className="rounded-full bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-600/20">
            {phase} 建设中
          </span>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="card p-6">
          <h2 className="flex items-center gap-2 text-[13px] font-bold">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" /> 已就绪
          </h2>
          <ul className="mt-3 space-y-2">
            {ready.map((x) => (
              <li key={x} className="flex gap-2 text-[12px] leading-6 text-ink-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-emerald-500" />
                {x}
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-6">
          <h2 className="flex items-center gap-2 text-[13px] font-bold">
            <CircleDashed className="h-4 w-4 text-amber-600" /> 待接入
          </h2>
          <ul className="mt-3 space-y-2">
            {pending.map((x) => (
              <li key={x} className="flex gap-2 text-[12px] leading-6 text-muted">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
                {x}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {children}

      {links && links.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {links.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-4 py-2.5 text-[11.5px] text-ink-2 transition hover:border-teal-2/50 hover:text-teal"
            >
              {l.label} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
