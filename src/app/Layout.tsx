import {
  Database,
  FileText,
  FlaskConical,
  History,
  Home,
  Layers,
  PlayCircle,
  Sigma,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import clsx from 'clsx';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: string;
  end?: boolean;
}

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: '研究',
    items: [
      { to: '/', label: '首页', icon: Home, end: true },
      { to: '/agent', label: '智能体工作台', icon: Sparkles },
      { to: '/factors', label: '因子库', icon: Sigma, badge: '181' },
      { to: '/strategies', label: '策略库', icon: Layers, badge: '96' },
    ],
  },
  {
    group: '验证',
    items: [
      { to: '/backtest', label: '回测中心', icon: PlayCircle },
      { to: '/runs', label: '运行历史', icon: History },
    ],
  },
  {
    group: '关于',
    items: [{ to: '/design', label: '设计说明', icon: FileText }],
  },
];

const TITLES: Record<string, string> = {
  '/': '首页',
  '/agent': '智能体工作台',
  '/factors': '因子库',
  '/strategies': '策略库',
  '/backtest': '回测中心',
  '/runs': '运行历史',
  '/design': '设计说明',
};

export default function Layout() {
  const { pathname } = useLocation();
  const section = '/' + (pathname.split('/')[1] ?? '');
  const title = TITLES[section] ?? TITLES[pathname] ?? 'FinLab';

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-line bg-white/85 backdrop-blur lg:flex">
        <NavLink to="/" className="flex items-center gap-3 border-b border-line px-5 py-4">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-teal-2 to-teal text-[11px] font-extrabold text-white shadow-md">
            FL
          </div>
          <div className="leading-tight">
            <div className="text-[14px] font-bold tracking-tight">FinLab Quant</div>
            <div className="text-[10.5px] text-muted-2">股票智能量化研究平台</div>
          </div>
        </NavLink>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {NAV.map((g) => (
            <div key={g.group} className="mb-5">
              <div className="px-2 pb-1.5 text-[10px] font-semibold tracking-[0.16em] text-muted-2">{g.group}</div>
              <div className="space-y-0.5">
                {g.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) =>
                        clsx(
                          'group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] transition',
                          isActive
                            ? 'bg-teal-3/25 font-semibold text-teal'
                            : 'text-muted hover:bg-paper hover:text-ink',
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                      {item.badge && (
                        <span className="mono ml-auto rounded bg-line-2 px-1.5 py-0.5 text-[9.5px] text-muted-2">
                          {item.badge}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-line px-4 py-4">
          <div className="flex items-center gap-2 rounded-lg bg-paper px-2.5 py-2">
            <Database className="h-3.5 w-3.5 text-teal" />
            <div className="leading-tight">
              <div className="mono text-[10.5px] font-semibold">400 只 · 2020-2025</div>
              <div className="text-[10px] text-muted-2">CSMAR 日行情面板</div>
            </div>
          </div>
          <p className="mt-2.5 text-[10px] leading-4 text-muted-2">仅供研究与教学，不构成投资建议。</p>
        </div>
      </aside>

      <div className="lg:pl-60">
        <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur">
          <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-2 lg:hidden">
              <div className="grid h-7 w-7 place-items-center rounded-md bg-gradient-to-br from-teal-2 to-teal text-[9px] font-extrabold text-white">
                FL
              </div>
            </div>
            <div className="text-[13.5px] font-semibold">{title}</div>
            <div className="ml-auto flex items-center gap-2">
              <span className="hidden rounded-full border border-line bg-white px-2.5 py-1 text-[10.5px] text-muted sm:inline">
                P5 · 智能体
              </span>
              <span className="hidden rounded-full bg-teal-3/30 px-2.5 py-1 text-[10.5px] font-semibold text-teal sm:inline-block">
                400 只 · 2021-2025
              </span>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-2 lg:hidden">
            {NAV.flatMap((g) => g.items).map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  clsx(
                    'whitespace-nowrap rounded-full px-3 py-1.5 text-[11.5px]',
                    isActive ? 'bg-navy text-white' : 'bg-white text-muted',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-8">
          <Outlet />
        </main>

        <footer className="mx-auto max-w-6xl px-6 pb-10 text-[10.5px] leading-5 text-muted-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-4">
            <span className="inline-flex items-center gap-1.5">
              <FlaskConical className="h-3 w-3" /> FinLab Quant Studio · 课程设计
            </span>
            <span>数据：CSMAR TRD_Dalyr（2020-2025）</span>
            <span>内容：181 因子 / 96 策略</span>
            <span className="ml-auto">仅供研究与教学，不构成投资建议</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
