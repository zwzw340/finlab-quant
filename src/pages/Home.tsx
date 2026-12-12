import {
  ArrowRight,
  BarChart3,
  Database,
  FileText,
  Github,
  Layers,
  PlayCircle,
  Sigma,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useFullLibrary } from '@/content/library';

const CHAINS = [
  {
    k: '因子研究',
    d: '先验证信号本身，再把信号做成组合',
    steps: ['因子构建', '有效性分析', '因子选股', '回测复验'],
    to: '/factors',
    icon: Sigma,
  },
  {
    k: '策略研究',
    d: '从需求到代码，再到可复现的回测记录',
    steps: ['需求描述', '策略生成', '参数配置', '运行回测'],
    to: '/strategies',
    icon: Layers,
  },
  {
    k: '证据留存',
    d: '每次运行都留参数快照，支持横向对比',
    steps: ['运行记录', '指标快照', '多记录对比', '版本回退'],
    to: '/runs',
    icon: BarChart3,
  },
];

export default function Home() {
  const { lib } = useFullLibrary();
  const meta = lib?.meta;
  const f = meta?.counts.factors ?? 181;
  const s = meta?.counts.strategies ?? 96;
  const exF = meta?.implementation.factors.executable ?? 57;
  const exS = meta?.implementation.strategies.executable ?? 13;

  return (
    <div className="space-y-6">
      {/* hero */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#081a2d] via-[#0d2b47] to-[#0d4a4a] p-7 text-white sm:p-10">
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.045) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            maskImage: 'linear-gradient(to bottom, rgba(0,0,0,.8), transparent 90%)',
          }}
        />
        <div className="relative z-10 max-w-3xl">
          <div className="mono flex items-center gap-2 text-[10.5px] tracking-[0.2em] text-teal-3">
            <span className="h-px w-6 bg-teal-3" />
            FINLAB QUANT STUDIO
          </div>
          <h1 className="mt-4 text-[30px] font-extrabold leading-tight tracking-tight sm:text-[40px]">
            把一句话，
            <br className="sm:hidden" />
            变成可回测的股票策略
          </h1>
          <p className="mt-3 max-w-2xl text-[13px] leading-7 text-slate-300">
            智能体负责把研究意图拆成可执行步骤，因子库与策略库沉淀 181 条因子、96 条策略，
            回测系统给出净值、指标与逐笔交易。每个结论都能追溯到数据与参数。
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link
              to="/factors"
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-2 px-4 py-2.5 text-[12.5px] font-semibold text-[#042f2e] shadow-lg shadow-teal-2/25 transition hover:bg-teal-3"
            >
              浏览因子库 <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/agent"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-[12.5px] font-medium text-slate-100 transition hover:bg-white/10"
            >
              <Sparkles className="h-3.5 w-3.5" /> 打开智能体工作台
            </Link>
            <Link
              to="/design"
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-[12.5px] text-slate-300 transition hover:text-white"
            >
              <FileText className="h-3.5 w-3.5" /> 系统设计
            </Link>
            <a
              href="https://github.com/zwzw340/finlab-quant"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.03] px-4 py-2.5 text-[12.5px] text-slate-300 transition hover:border-white/30 hover:bg-white/10 hover:text-white"
              title="GitHub 仓库"
            >
              <Github className="h-3.5 w-3.5" /> GitHub 仓库
            </a>
          </div>

          <div className="mt-8 grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              [f, '因子'],
              [s, '策略'],
              [exF, '可直接计算'],
              [400, '样本股票'],
            ].map(([v, k]) => (
              <div key={k as string} className="rounded-xl border border-white/10 bg-white/[0.06] px-3.5 py-3">
                <div className="mono text-[22px] font-bold leading-none tracking-tight">{v}</div>
                <div className="mt-1 text-[10.5px] text-slate-400">{k}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* chains */}
      <section className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {CHAINS.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.k}
              to={c.to}
              className="card group p-5 transition hover:-translate-y-0.5 hover:shadow-card-hover"
            >
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-teal-3/25 text-teal">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="text-[13px] font-bold">{c.k}</span>
                <ArrowRight className="ml-auto h-4 w-4 text-muted-2 transition group-hover:translate-x-0.5 group-hover:text-teal" />
              </div>
              <p className="mt-2 text-[11.5px] leading-5 text-muted">{c.d}</p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {c.steps.map((s2, i) => (
                  <span key={s2} className="flex items-center gap-1.5">
                    <span className="rounded bg-paper px-1.5 py-1 text-[10px] text-ink-2">{s2}</span>
                    {i < c.steps.length - 1 && <span className="text-[9px] text-muted-2">›</span>}
                  </span>
                ))}
              </div>
            </Link>
          );
        })}
      </section>

      {/* modules + coverage */}
      <section className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="card p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-bold">平台模块</h2>
            <span className="mono text-[10px] text-muted-2">MODULES</span>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {[
              {
                to: '/agent',
                icon: Sparkles,
                title: '智能体工作台',
                desc: '自然语言 → 意图卡 → 工具调用 → 产物',
                tag: '可用',
              },
              {
                to: '/factors',
                icon: Sigma,
                title: '因子库',
                desc: '11 类因子，检索、详情、可计算性分层',
                tag: `${f} 条`,
              },
              {
                to: '/strategies',
                icon: Layers,
                title: '策略库',
                desc: '10 类策略，难度、频率、关联因子',
                tag: `${s} 条`,
              },
              {
                to: '/backtest',
                icon: PlayCircle,
                title: '回测中心',
                desc: '参数配置 → 四步读结果 → 交易时间线',
                tag: '可回测',
              },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <Link
                  key={m.to}
                  to={m.to}
                  className="group flex items-start gap-3 rounded-xl border border-line bg-paper/50 p-3.5 transition hover:border-teal-2/50 hover:bg-white"
                >
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-teal shadow-sm">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="text-[12.5px] font-semibold">{m.title}</span>
                      <span className="mono rounded bg-line-2 px-1.5 py-0.5 text-[9px] text-muted-2">{m.tag}</span>
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-5 text-muted-2">{m.desc}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-bold">可计算性</h2>
            <span className="mono text-[10px] text-muted-2">COVERAGE</span>
          </div>
          <p className="mt-1.5 text-[11px] leading-5 text-muted-2">
            没有财报与高频数据，就不假装能算。条目按数据可得性分三态。
          </p>

          <div className="mt-5 space-y-4">
            {[
              ['因子', exF, f, 'bg-emerald-500'],
              ['策略', exS, s, 'bg-teal-2'],
            ].map(([k, a, b, color]) => (
              <div key={k as string}>
                <div className="flex items-baseline justify-between text-[11.5px]">
                  <span className="font-medium">{k}</span>
                  <span className="mono text-muted">
                    {a} / {b}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line-2">
                  <div
                    className={`h-full rounded-full ${color}`}
                    style={{ width: `${(Number(a) / Number(b)) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 space-y-1.5 border-t border-line pt-4 text-[10.5px] text-muted">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> 可运行：直接计算 / 回测
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-500" /> 需扩展：近似或额外条件
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-slate-400" /> 知识条目：缺数据源
            </div>
          </div>
        </div>
      </section>

      {/* data note */}
      <section className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-line bg-white/60 px-5 py-4 text-[10.5px] text-muted-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-ink-2">
          <Database className="h-3.5 w-3.5 text-teal" /> 数据口径
        </span>
        <span>CSMAR TRD_Dalyr</span>
        <span>2020-01-02 ~ 2025-12-31（1,455 交易日）</span>
        <span>400 只 A 股 · 98.17% 覆盖</span>
        <span>排除 B 股与北交所</span>
        <span className="ml-auto">回测自 2021-07-01 起</span>
      </section>
    </div>
  );
}
