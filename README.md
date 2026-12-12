# FinLab Quant Studio

> 线上地址：**https://zwzw340.github.io/finlab-quant/**

以智能体为入口的**股票量化研究工作台**，包含因子库（181 条）、策略库（96 条）、因子分析与回测系统。
纯前端、无后端，部署在 GitHub Pages，用于课程设计展示。

> 数据说明：回测面板来自 CSMAR `TRD_Dalyr`（2020-2025），仅保留 A 股主板/创业板/科创板，
> 排除 B 股与北交所；样本为 2021-06-30 总市值前 300 + 行业分层随机 100，回测自 2021-07 起。
> 面板数据为**真实行情**，但样本经过筛选，结论不外推全市场，也不构成投资建议。

## 运行说明

环境：Node.js 20+、pnpm 11+；只有重建数据时需要 Python 3.10+。

```bash
pnpm install
pnpm dev        # 本地开发，打开 http://127.0.0.1:5173
pnpm build      # 类型检查 + 生产构建，输出 dist/
pnpm test       # 37 个单元测试
```

数据面板与内容库已经随仓库提交，克隆后无需重建即可运行；如需从原始 CSV 重建：

```bash
python scripts/prepare_data.py --csv-dir <CSMAR CSV 目录> --out public/data --docs data
```

线上版本：https://zwzw340.github.io/finlab-quant/ ，推送 `main` 后由 GitHub Actions 自动构建发布。

## 当前进度


| 阶段 | 内容 | 状态 |
|---|---|---|
| P0 | 数据审查、清洗、400 只量化面板、数据字典、质量报告 | ✅ 已完成 |
| P1 | 应用外壳、设计系统、路由、首页 | ✅ 已完成 |
| P2 | 因子库 / 策略库（181 / 96 条）接入与详情 | ✅ 已完成 |
| P3 | 表达式引擎、因子分析（IC / 分层） | ✅ 已完成 |
| P4 | 回测引擎（组合构建、撮合、指标） | ✅ 已完成 |
| P5 | 智能体工作台（检索、编排、时间线、产物） | ✅ 已完成 |
| P6 | 页面联调、GitHub Pages 部署与文档 | ✅ 已上线 |

## 智能体工作台

- 默认本地规则编排，不依赖外部模型：断网可演示、结果可复现。
- **本地优先**：先检索本地 181 条因子；命中且可计算就直接用，模型只做解析/解读。
- **缺失时自研**：本地没有匹配、或命中的条目缺数据时，启用模型的情况下请模型设计一个候选表达式，
  经语法与覆盖校验后在本地数据上跑 IC，标注“模型生成 · 未入库”。
- **可选 BYOK**：在「模型设置」填入 OpenAI 兼容的 Base URL / API Key / 模型名，由模型负责意图解析、缺失时的候选因子设计与结果解读；
  检索、因子分析、回测仍全部在本地执行，数字不由模型生成。
- Key 只保存在本机 localStorage（可选不保存），请求由浏览器直连服务商；不支持 CORS 的服务商会被浏览器拦截。
- 意图解析：动作（检索 / 分析 / 回测 / 解释）、类别、Top-N、调仓周期、全市场提示。
- 工具链：`intent_parser` →（可选 `llm_intent`）→ `search_library` → `load_panel` → `analyze_factor` / `run_backtest` →（可选 `llm_commentary` / `llm_factor_gen`）。
- 检索：类别匹配 + 关键词加权 + 定向 boost（低波 → F085，动量 → F018）。
- 降级：知识条目返回真实数据需求与同类可执行替代，不提供假按钮。
- 三栏界面：会话 / 对话流（意图卡 + 步骤时间线 + 指标 + 产物卡）/ 产物面板；
  会话与产物保存在 localStorage，最多 12 条。
- 单测：意图解析 6 个、模型输出校验 12 个，共 37 个用例通过。

## 回测引擎

- 口径：T 日收盘信号、T+1 收盘成交；涨停不买、跌停不卖、停牌不成交；100 股整手；
  佣金万 2.5（最低 5 元）、卖出印花税 0.05%、滑点 5bps；基准为样本池市值加权。
- 组合：Top-N 等权，按调仓周期做增量调整（不做全额换仓）。
- 指标：总收益、年化、基准、超额、最大回撤、波动、夏普、索提诺、卡玛、胜率、换手、笔数。
- 预设 7 个可回测模板（S003/S004/S005/S006/S019/S054/S084），也可从 29 条因子自定义组合。
- 每次运行保存参数快照与降采样净值到 localStorage，运行历史页可查看与对比。
- 单测：`pnpm test`（37 个用例：表达式、回测、运行记录、意图解析、模型输出与生成因子校验）。

## 因子分析引擎

- 自研表达式引擎（`src/engine/expr.ts`）：变量 `CLOSE RET TURNOVER AMOUNT MV VOLUME MARKET`，
  时序 `DELAY RETURNS MEAN SUM STDDEV TS_MAX TS_MIN TS_RANK SKEW KURT COUNT EMA CORR COV`，
  截面 `RANK ZSCORE`，元素级 `ABS LOG SIGN SQRT EXP MAX MIN POW`。
- 已接入 **29 条**因子表达式（`src/factors/definitions.ts`），其余可计算条目显示“分析待接入”，
  知识条目显示所需数据，不提供假按钮。
- 分析输出：Rank IC 序列、IC / IC_IR / t 值 / p 值、5 组累计收益、多空净值、单调性、最新因子值。
- 口径：2021-07 起、每 5 个交易日调仓、5 组、剔除 ST 与停牌、不足 30 只的期数不计。
- 单测：`pnpm test`（解析器、时序/截面函数、统计工具）。

## 页面

| 路由 | 内容 |
|---|---|
| `/` | 首页：数据快照、三条研究链路、模块入口、可计算性 |
| `/agent` | 智能体工作台：会话、意图卡、工具时间线、产物面板 |
| `/factors` | 因子库：181 条，搜索 / 类别 / 三态筛选 / 排序 / 分页 |
| `/factors/:id` | 因子详情：公式、口径、来源、限制、相关策略、因子分析 |
| `/strategies` | 策略库：96 条，类别 / 难度 / 三态筛选 |
| `/strategies/:id` | 策略详情：规则、参数、时点、成本、风险、核心因子 |
| `/backtest` | 回测中心：7 个模板、参数配置、四步结果 |
| `/runs` | 运行历史：参数快照、净值缩略、指标对比 |
| `/design` | 设计说明：四层架构、数据与内容管线、技术选型、限制 |

截图见 `docs/shots/`；详细文档：[架构说明](docs/architecture.md)、[演示脚本](docs/demo-script.md)、[验收清单](docs/验收清单.md)、[课程设计报告](docs/课程设计报告.md)（另有排版版 [DOCX](docs/FinLab_课程设计报告.docx) / [PDF](docs/FinLab_课程设计报告.pdf)）。

## 自建因子与策略

- 因子库右上角「新建因子」：填写名称、类别、方向、说明与 DSL 表达式，保存前会在本地面板上校验语法与覆盖（≥20 个交易日、每日 ≥30 只）；通过后生成 `UFxxx` 因子，可立即分析、回测，也会被智能体检索到。
- 策略库右上角「新建策略」：选择任意可计算因子（含自建因子），设置 Top-N 与调仓周期，生成 `USxxx` 策略，可在回测中心直接运行。
- 自建内容保存在当前浏览器 `localStorage`；删除自定义因子时，依赖它的自定义策略会一并删除。
- 自建条目在详情页有「自定义」标记，不会写入内置内容库。

## 数据管线

```bash
# 需要 Python 3 + pandas + numpy；CSMAR 目录可用 --csv-dir 或环境变量 CSMAR_DIR 指定
python scripts/prepare_data.py \
  --csv-dir /path/to/csmar_csv \
  --out public/data --docs data
```

产出：

| 文件 | 说明 |
|---|---|
| `public/data/panel.bin.gz` | 400 × 1455 量化面板（3.95 MB，格式见 [数据字典](docs/data-dictionary.md)） |
| `public/data/universe.json` | 样本股元信息（名称、行业、板块、市值、上市区间） |
| `public/data/calendar.json` | 交易日历 |
| `public/data/manifest.json` | 构建清单（哈希、口径、覆盖率） |
| `data/quality-report.md` | 数据质量报告 |
| `data/panel.bin` | 未压缩面板（已 gitignore，仅供调试） |

自检：

```bash
node scripts/check_panel.mjs public/data/panel.bin.gz
```

## 内容库

来自《公开金融因子与策略库》（181 因子 × 22 字段 / 96 策略 × 21 字段），
已通过 `scripts/import_library.mjs` 结构化，按数据可得性分三态：

| 类型 | 因子 | 策略 | 含义 |
|---|---:|---:|---|
| `executable` | 57 | 13 | 当前面板直接可计算 / 可回测 |
| `derived` | 3 | 3 | 需近似实现或额外数据（如融券） |
| `knowledge` | 121 | 80 | 缺财报 / 分析师 / 期权 / 高频数据，仅知识展示 |

## 部署到 GitHub Pages

1. 新建 GitHub 仓库（例如 `finlab-quant`），把本目录推到 `main`；
2. 仓库 **Settings → Pages → Source** 选择 **GitHub Actions**；
3. 推送后 `.github/workflows/deploy.yml` 自动执行：安装依赖 → 单测 → 构建（按仓库名计算 `VITE_BASE`）→ 上传 → 部署；
4. 访问 `https://<user>.github.io/<repo>/`。若仓库名是 `<user>.github.io`，`base` 自动为 `/`。

说明：

- 路由使用 **HashRouter**，刷新任意子路由不会 404；
- 数据面板与内容 JSON 都在 `public/` 下，随构建一起发布，不需要后端；
- 工作流里先跑 `pnpm test`，测试失败不会发布；
- 本地模拟子路径构建：

```bash
VITE_BASE=/finlab-quant/ pnpm build
```

## 开发

```bash
pnpm install
pnpm dev        # 本地开发
pnpm build      # 类型检查 + 构建
pnpm test       # 引擎单测
```

## 目录

```
scripts/          数据管线、内容导入、面板自检、截图辅助
src/agent/        意图解析、检索编排、会话存储
src/engine/       面板解码、序列、表达式、因子分析、回测、指标、运行记录
src/factors/      因子表达式定义
src/strategies/   可回测策略模板
src/pages/        首页、工作台、因子库/策略库、回测、运行历史、设计说明
src/components/   通用组件与图表
docs/             架构、数据字典、演示脚本、课程设计报告、截图
data/             质量报告等离线产物
public/data/      运行时加载的面板与元信息
public/content/   运行时加载的因子/策略 JSON
.github/          Pages 部署工作流
```

## 设计约定

- 视觉沿用《公开金融因子与策略库》的学术风：海军蓝 `#0b1f33` + 青绿 `#0f766e` + 金色 `#b8860b`。
- 涨跌配色遵循 A 股习惯：红涨绿跌。
- 因子/策略条目的 `implementation` 分为 `executable` / `derived` / `knowledge` 三态；
  无数据支撑的条目只做知识展示，不提供假按钮。
