import { Database, FileJson, Layers3, MonitorSmartphone, ServerCog } from 'lucide-react';
import { PageHeader } from '@/components/ui';

const LAYERS = [
  {
    k: '应用层',
    d: '首页 · 智能体工作台 · 因子库 · 策略库 · 回测中心 · 运行历史',
    icon: MonitorSmartphone,
    tone: 'bg-navy text-white',
  },
  {
    k: '计算层',
    d: '表达式引擎 · 因子分析 · 组合构建 · 撮合与指标 · Web Worker',
    icon: ServerCog,
    tone: 'bg-teal-3/30 text-teal',
  },
  {
    k: '适配层',
    d: 'factor.adapter / strategy.adapter：知识条目 → 可执行定义的映射',
    icon: Layers3,
    tone: 'bg-amber-50 text-amber-700',
  },
  {
    k: '知识层',
    d: '181 因子 × 22 字段 · 96 策略 × 21 字段 · 类别 / 来源 / 互链',
    icon: FileJson,
    tone: 'bg-slate-100 text-slate-700',
  },
];

const PIPELINE = [
  ['CSMAR 7 个日行情 CSV', '7,185,756 行'],
  ['过滤 A 股主板/创业板/科创板', '6,841,866 行 · 5,388 只'],
  ['选样：市值前 300 + 分层随机 100', '400 只'],
  ['编码面板：int16 + log10 量化', '400 × 1,455 · 3.95 MB gz'],
  ['浏览器解码 → 因子 / 回测引擎', 'DecompressionStream'],
];

const STACK = [
  ['前端', 'React 18 + TypeScript + Vite'],
  ['样式', 'Tailwind CSS（海军蓝 / 青绿 / 金）'],
  ['路由', 'HashRouter（GitHub Pages 刷新不 404）'],
  ['图表', 'ECharts（按需，P3 接入）'],
  ['状态', 'Zustand + IndexedDB（运行记录，P4）'],
  ['数据', '列式二进制 + gzip，无后端'],
  ['内容', 'HTML → JSON 导入脚本，可重跑'],
  ['部署', 'GitHub Actions → Pages'],
];

export default function Design() {
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="SYSTEM DESIGN"
        title="设计说明"
        desc="系统的分层、数据管线、内容管线与取舍。课程设计的目标不是“能上线”，而是结构完整、链路闭环、每条结论可追溯。"
      />

      <section className="card p-6">
        <h2 className="text-[13px] font-bold">四层架构</h2>
        <p className="mt-1 text-[11.5px] text-muted-2">
          新增一个因子 = 加一条知识条目 + 一条表达式；新增一个策略 = 加一条条目 + 绑定模板。
        </p>
        <div className="mt-4 space-y-2">
          {LAYERS.map((l) => {
            const Icon = l.icon;
            return (
              <div key={l.k} className={`flex items-center gap-3 rounded-xl px-4 py-3 ${l.tone}`}>
                <Icon className="h-4 w-4 shrink-0" />
                <span className="w-16 shrink-0 text-[12px] font-bold">{l.k}</span>
                <span className="text-[11.5px] leading-5 opacity-90">{l.d}</span>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="card p-6">
          <h2 className="flex items-center gap-2 text-[13px] font-bold">
            <Database className="h-4 w-4 text-teal" /> 数据管线
          </h2>
          <ol className="mt-4 space-y-3">
            {PIPELINE.map(([k, d], i) => (
              <li key={k} className="flex gap-3">
                <span className="mono grid h-6 w-6 shrink-0 place-items-center rounded-full bg-paper text-[10px] font-bold text-teal">
                  {i + 1}
                </span>
                <div>
                  <div className="text-[11.5px] font-medium text-ink-2">{k}</div>
                  <div className="mono text-[10px] text-muted-2">{d}</div>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-4 rounded-lg bg-paper px-3 py-2 text-[10.5px] leading-5 text-muted-2">
            源数据不进入仓库；只提交处理后面板与 SHA-256 清单，保证可复现。
          </p>
        </section>

        <section className="card p-6">
          <h2 className="flex items-center gap-2 text-[13px] font-bold">
            <FileJson className="h-4 w-4 text-teal" /> 内容管线
          </h2>
          <ol className="mt-4 space-y-3">
            {[
              ['公开金融因子与策略库.html', '181 × 22 / 96 × 21'],
              ['提取内嵌 DATA JSON', 'JSON.parse + 数量断言'],
              ['补充三态可计算性', 'executable / derived / knowledge'],
              ['输出 factors / strategies / meta', '390 KB，运行时加载'],
              ['页面检索、详情、互链', '因子 ↔ 策略双向'],
            ].map(([k, d], i) => (
              <li key={k} className="flex gap-3">
                <span className="mono grid h-6 w-6 shrink-0 place-items-center rounded-full bg-paper text-[10px] font-bold text-teal">
                  {i + 1}
                </span>
                <div>
                  <div className="text-[11.5px] font-medium text-ink-2">{k}</div>
                  <div className="mono text-[10px] text-muted-2">{d}</div>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-4 rounded-lg bg-paper px-3 py-2 text-[10.5px] leading-5 text-muted-2">
            内容与代码解耦：以后补充因子只改源资料，重跑导入脚本即可。
          </p>
        </section>
      </div>

      <section className="card overflow-hidden">
        <div className="border-b border-line px-6 py-4">
          <h2 className="text-[13px] font-bold">三态可计算性</h2>
        </div>
        <table className="w-full text-[11.5px]">
          <thead>
            <tr className="border-b border-line text-left text-[10.5px] text-muted-2">
              <th className="px-6 py-2 font-medium">状态</th>
              <th className="py-2 font-medium">含义</th>
              <th className="py-2 font-medium">因子</th>
              <th className="py-2 pr-6 font-medium">策略</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['executable', '面板直接可算 / 可回测', '57', '13'],
              ['derived', '需近似或额外条件（如融券）', '3', '3'],
              ['knowledge', '缺数据，仅知识展示', '121', '80'],
            ].map(([k, d, f, s]) => (
              <tr key={k} className="border-b border-line-2 last:border-0">
                <td className="mono px-6 py-2.5 font-semibold text-teal">{k}</td>
                <td className="py-2.5 text-ink-2">{d}</td>
                <td className="mono py-2.5">{f}</td>
                <td className="mono py-2.5">{s}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="card p-6">
          <h2 className="text-[13px] font-bold">技术选型</h2>
          <dl className="mt-3 divide-y divide-line-2">
            {STACK.map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 py-2.5">
                <dt className="text-[11.5px] font-medium text-ink-2">{k}</dt>
                <dd className="text-right text-[10.5px] text-muted-2">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="card p-6">
          <h2 className="text-[13px] font-bold">已知限制</h2>
          <ul className="mt-3 space-y-2">
            {[
              '无 OHLC：只能收盘决策与收盘成交，ATR / KDJ / 影线类不可用。',
              '无财务报表：价值、质量、成长类因子不作为可计算条目。',
              '无指数行情：基准由样本池市值加权自建，非真实沪深 300。',
              '无分红明细：以 Dretwd 全收益近似。',
              '样本为 2021-06-30 分层抽样，存在轻微选择偏差。',
              '停牌为缺行：禁止成交，按最后收盘价估值。',
            ].map((x) => (
              <li key={x} className="flex gap-2 text-[11px] leading-5 text-muted">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
                {x}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
