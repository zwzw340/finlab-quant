# -*- coding: utf-8 -*-
"""生成《人工智能基础与应用》实验报告（基于学校模板样式）。"""
import os
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from PIL import Image

ROOT = r"D:\deepseek_work\finlab-quant"
SHOTS = os.path.join(ROOT, "docs", "shots")
TEMPLATE = r"D:\common_tool\wx_document\xwechat_files\wxid_du9wwqig889r22_23c8\msg\file\2026-12\《人工智能基础与应用》_实验报告样例.docx"
OUT = os.path.join(ROOT, "docs", "《人工智能基础与应用》_实验报告_FinLab.docx")

doc = Document(TEMPLATE)


def cover_value(idx, value, size=None):
    p = doc.paragraphs[idx]
    underlined = [r for r in p.runs if r.underline]
    if not underlined:
        p.add_run(value)
        return
    for r in underlined:
        r.text = ''
    underlined[0].text = value
    if size:
        underlined[0].font.size = Pt(size)


cover_value(9, "FinLab 量化研究平台", 14)
cover_value(13, "https://zwzw340.github.io/finlab-quant/", 9)

# 删除模板里的大纲与提交说明，保留封面
for p in list(doc.paragraphs[14:]):
    p._element.getparent().remove(p._element)


def set_font(run, size=None, bold=None, color=None, name="微软雅黑"):
    if size:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if color:
        run.font.color.rgb = RGBColor(*color)
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn('w:rFonts'))
    if rfonts is None:
        rfonts = OxmlElement('w:rFonts')
        rpr.append(rfonts)
    rfonts.set(qn('w:eastAsia'), name)


def h1(text, page_break=False):
    p = doc.add_paragraph(text, style='ReportHeading1')
    if page_break:
        p.paragraph_format.page_break_before = True
    for r in p.runs:
        set_font(r, 15, True, (11, 31, 51))
    return p


def h2(text):
    p = doc.add_paragraph(text, style='ReportHeading2')
    for r in p.runs:
        set_font(r, 12.5, True, (15, 118, 110))
    return p


def body(text, bold_prefix=None, size=10.5):
    p = doc.add_paragraph(style='ReportBody')
    p.paragraph_format.first_line_indent = Cm(0.74)
    p.paragraph_format.line_spacing = 1.35
    p.paragraph_format.space_after = Pt(4)
    if bold_prefix:
        r = p.add_run(bold_prefix)
        set_font(r, size, True, (11, 31, 51))
    r = p.add_run(text)
    set_font(r, size)
    return p


def bullet(text, size=10.5):
    p = doc.add_paragraph(style='ReportList')
    p.paragraph_format.line_spacing = 1.3
    r = p.add_run('• ' + text)
    set_font(r, size)
    return p


def code(text, size=9):
    p = doc.add_paragraph(style='ReportBody')
    p.paragraph_format.first_line_indent = Cm(0)
    p.paragraph_format.line_spacing = 1.15
    r = p.add_run(text)
    set_font(r, size, name="Consolas")
    return p


def shade(cell, color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:fill'), color)
    tcPr.append(shd)


def table(headers, rows, widths):
    t = doc.add_table(rows=1, cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    tblPr = t._tbl.tblPr
    borders = OxmlElement('w:tblBorders')
    for edge in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'):
        el = OxmlElement(f'w:{edge}')
        el.set(qn('w:val'), 'single')
        el.set(qn('w:sz'), '4')
        el.set(qn('w:space'), '0')
        el.set(qn('w:color'), 'BFC9D4')
        borders.append(el)
    tblPr.append(borders)
    for i, h in enumerate(headers):
        c = t.rows[0].cells[i]
        c.width = Cm(widths[i])
        shade(c, 'E8F1EF')
        p = c.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(h)
        set_font(r, 9, True, (11, 31, 51))
    trPr = t.rows[0]._tr.get_or_add_trPr()
    th = OxmlElement('w:tblHeader')
    th.set(qn('w:val'), 'true')
    trPr.append(th)
    for row_data in rows:
        row = t.add_row()
        trPr = row._tr.get_or_add_trPr()
        cs = OxmlElement('w:cantSplit')
        trPr.append(cs)
        cells = row.cells
        for i, val in enumerate(row_data):
            cells[i].width = Cm(widths[i])
            p = cells[i].paragraphs[0]
            p.paragraph_format.space_after = Pt(1)
            r = p.add_run(str(val))
            set_font(r, 8.8)
    doc.add_paragraph().paragraph_format.space_after = Pt(0)
    return t


def figure(name, caption, width=14.2):
    path = os.path.join(SHOTS, name)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(2)
    p.add_run().add_picture(path, width=Cm(width))
    cap = doc.add_paragraph(style='ReportBody')
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap.paragraph_format.first_line_indent = Cm(0)
    r = cap.add_run(caption)
    set_font(r, 9, color=(110, 120, 130))


def crop(src, dst, box):
    Image.open(os.path.join(SHOTS, src)).crop(box).save(os.path.join(SHOTS, dst))


crop('live-home.png', 'report-home.png', (0, 0, 1440, 1000))
crop('live-analysis.png', 'report-analysis.png', (0, 560, 1440, 1620))
crop('live-backtest.png', 'report-backtest.png', (0, 0, 1440, 1000))
crop('agent-byok.png', 'report-agent.png', (0, 0, 1416, 960))

# ============================ 一、项目概述 ============================
h1("一、项目概述", page_break=True)

body(
    "项目名称为 FinLab Quant Studio（FinLab 量化研究平台），作品形式是一个纯前端的股票量化研究 Web 应用："
    "使用 React 18 + TypeScript + Tailwind 构建，数据与内容以静态文件随站点发布，部署在 GitHub Pages，"
    "不需要服务器与数据库。项目把“因子库、策略库、因子分析、回测、智能体工作台”放在同一个交互界面里，"
    "面向课程展示与个人量化研究入门。",
    "1. 项目名称与形式。",
)
body(
    "量化研究通常被拆成数据清洗、因子计算、IC 检验、组合回测、结果记录等多个工具，初学者很难在一节课里看到完整链路；"
    "PandaAI QUBE 这类平台把“研究意图—因子/策略—回测结果”整合在一起，但对课程作业而言过于庞大。"
    "因此本项目希望对标 QUBE 的组织方式，做一个规模可控、结构完整、所有结果可复现的股票研究框架："
    "用户输入一句自然语言需求，系统能检索本地因子库、调用真实分析引擎、给出指标与回测，并保存操作记录。",
    "2. 选题背景。",
)
body(
    "目标用户是金融、计算机相关专业的本科生与个人研究者，典型场景包括：课程设计演示、量化研究入门练习、"
    "因子/策略资料的检索与对比、以及作为后续接入更多数据源的基础框架。作品不涉及实盘交易，也不构成投资建议。",
    "3. 目标用户与使用场景。",
)
body(
    "选题原因是“AI + 金融”的交叉：金融研究强调口径、可复现与风险约束，AI 则擅长把自然语言需求转成可执行流程。"
    "本项目的价值不在于给出能赚钱的策略，而在于把研究链路做成一个透明、可检查、可复现的工程作品："
    "每个指标都能追溯到数据与公式，不可计算的条目会明确说明缺什么，而不是用假结果填充。",
    "4. 选题原因与作品价值。",
)
body(
    "线上地址：https://zwzw340.github.io/finlab-quant/；源码仓库：https://github.com/zwzw340/finlab-quant。"
    "仓库中包含完整源代码、数据构建脚本、运行说明与设计文档，可直接本地复现。",
    "5. 作品链接。",
)

# ============================ 二、目标与方案 ============================
h1("二、项目目标与方案设计")

h2("2.1 项目目标")
body(
    "项目目标分为四个层次：① 内容层，把公开因子/策略整理成可检索、可分类、可计算的三态条目；"
    "② 计算层，实现因子表达式、Rank IC、分组收益与组合回测；③ 交互层，用智能体把自然语言需求转成工具调用；"
    "④ 交付层，纯静态部署到 GitHub Pages，并保证线上与本地结果一致。"
)
body(
    "可验收的结果是：181 条因子、96 条策略可检索；57 条因子与 13 条策略可直接计算；"
    "因子分析给出 Rank IC、IC_IR、单调性、多空净值；回测给出收益、回撤、夏普、换手与交易明细；"
    "线上 10 条路由可访问且无 JS 异常。"
)

h2("2.2 核心功能")
table(
    ["模块", "主要功能", "关键实现"],
    [
        ["智能体工作台", "自然语言解析、检索、分析/回测、工具时间线、产物面板、会话保存", "规则意图 + 可选 BYOK 模型；工具真实执行"],
        ["因子库", "181 条因子检索、11 类筛选、三态（可执行/可派生/知识）、详情与相关策略", "内容 JSON 运行时加载，按需渲染"],
        ["策略库", "96 条策略检索、难度与类别筛选、核心因子互链、跳转回测", "模板与因子绑定"],
        ["因子分析", "表达式求值、Rank IC、IC_IR、5 分组、多空、单调性、最新值", "自研 Pratt 解析器 + 矩阵运算"],
        ["回测", "Top-N、调仓周期、T+1 成交、涨跌停/停牌、佣金印花税滑点、净值/持仓/交易", "逐日撮合，结果本地计算"],
        ["运行历史", "参数快照、指标、净值缩略图，可复现", "localStorage，最多 20 条"],
        ["设计说明", "架构、数据管线、三态与限制的站内文档", "静态页面"],
    ],
    [3.0, 7.0, 4.4],
)

h2("2.3 技术原理")
body(
    "数据来自 CSMAR 的 A 股日行情 TRD_Dalyr，共 7 个 CSV、约 718 万行。清洗后保留主板/创业板/科创板，"
    "排除北交所与 B 股，按 2021-06-30 分层抽样 400 只，回测区间从 2021-07 开始。"
    "为避免浏览器加载 CSV 过慢，预处理脚本把行情转成列式二进制面板：收益、换手、成交额、市值、成交量、"
    "交易状态分别用 int16/uint16/uint8 编码，gzip 后约 3.95 MB，覆盖率 98.17%。",
    "（1）数据面板。",
)
body(
    "表达式引擎采用 Pratt 解析器，支持四则运算、比较、三元表达式，以及 DELAY、RETURNS、MEAN、STDDEV、"
    "TS_MAX、TS_MIN、TS_RANK、SKEW、RANK、ZSCORE、CORR 等时序/截面函数。表达式在浏览器内对 400×1455 的矩阵求值，"
    "再进入因子分析。",
    "（2）表达式引擎。",
)
body(
    "对每个调仓日计算因子值与未来 5 日收益的 Spearman 相关（Rank IC），统计 IC 均值、IC_IR、IC 胜率与 t 值；"
    "按因子值分 5 组计算累计收益与多空组合，并用分组收益的单调性衡量方向稳定性。",
    "（3）因子分析。",
)
body(
    "T 日收盘给信号，T+1 收盘成交；涨停不买、跌停不卖、停牌不成交；佣金按双边万 2.5（最低 5 元），"
    "卖出印花税 0.05%，滑点 5bp；组合等权、每 N 个交易日调仓一次。输出总收益、年化、基准、超额、最大回撤、"
    "波动、夏普、索提诺、卡玛、日胜率、年化换手与交易笔数。",
    "（4）回测。",
)
body(
    "智能体先解析动作（检索/分析/回测/解释）、类别、Top-N 与调仓周期，再检索本地库；命中且可计算就直接调用分析与回测，"
    "否则给出所需数据与同类替代。启用 BYOK 后，模型只负责把需求解析成受约束 JSON、以及基于已算出指标写解读；"
    "本地无可用条目时，模型可以设计候选表达式，但必须通过本地语法与覆盖校验后，才在真实数据上计算。",
    "（5）智能体。",
)

h2("2.4 系统结构")
table(
    ["层次", "内容", "说明"],
    [
        ["数据层", "panel.bin.gz / universe.json / calendar.json / manifest.json", "预处理产物，随站点发布"],
        ["内容层", "factors.json / strategies.json / meta.json", "181 因子、96 策略，运行时加载"],
        ["计算层", "表达式、因子分析、回测、运行记录", "纯函数，页面与智能体共用"],
        ["应用层", "首页、因子库、策略库、回测、智能体、运行历史、设计说明", "HashRouter，10 条路由"],
    ],
    [2.6, 8.0, 3.8],
)

h2("2.5 界面与操作流程")
body(
    "视觉延续《公开金融因子与策略库》的学术风格：海军蓝、青绿与金色点缀，浅色卡片布局，涨跌颜色遵循 A 股习惯（红涨绿跌）。"
    "智能体页采用三栏布局：左侧会话、中间对话与工具时间线、右侧产物面板；窄屏折叠为单栏。"
)
body(
    "一条典型使用路径是：首页 → 因子库检索“低波” → 打开 F085 详情 → 一键运行因子分析 → 查看 IC 与分组曲线 → "
    "转成组合回测 → 在运行历史中对比参数。另一条路径是：智能体输入“给样本池做一个低波因子，看看最近半年 IC” → "
    "查看意图卡与工具步骤 → 打开产物卡 → 继续回测。",
    "操作流程。",
)

# ============================ 三、工具与过程 ============================
h1("三、制作工具与实施过程")

h2("3.1 使用工具")
table(
    ["类别", "工具/模型", "用途"],
    [
        ["AI 编程", "DeepSeek Harness 编码智能体（DeepSeek 模型）", "需求拆解、代码生成与重构、调试、脚本、文档初稿"],
        ["AI 模型", "OpenAI 兼容模型（BYOK，默认 base 为 DeepSeek）", "运行时意图解析、结果解读、缺失因子生成"],
        ["数据处理", "Python 3 + pandas + numpy", "CSMAR CSV 清洗、抽样、二进制面板、质量报告"],
        ["前端", "React 18、TypeScript、Vite 5、Tailwind 3、ECharts 5", "页面、交互、图表与构建"],
        ["工程", "Git、GitHub Actions、GitHub Pages", "版本管理、自动测试/构建/部署"],
        ["数据源", "CSMAR TRD_Dalyr（A 股日行情）", "回测与因子计算"],
    ],
    [2.6, 7.2, 4.6],
)

h2("3.2 实施过程")
body(
    "整个过程经历 24 轮人机协作，可以概括为八个阶段。"
)
steps = [
    "需求收敛：先参考 QUBE 提出一版大方案，随后根据课程作业定位收缩为“结构完整的股票研究框架”，去掉期货、期权、实盘和用户系统。",
    "数据审查：解析 7 个 CSV，确认只有量价数据，没有财务报表、指数行情与 OHLC；据此确定因子可计算范围与回测口径。",
    "样本确定：按你的约束，取 400 只分层抽样，排除北交所与 B 股，回测从 2021-07 开始，并在页面上明确标注样本偏差。",
    "面板构建：编写 prepare_data.py，输出列式面板、股票池、交易日历、manifest 与质量报告，浏览器端用 DecompressionStream 解压。",
    "内容库：把 181 条因子、96 条策略整理成 JSON，按“可执行/可派生/知识”三态标注；知识条目只给数据需求与替代，不放假按钮。",
    "计算引擎：实现表达式解析与矩阵求值、因子分析、回测撮合、运行记录，并补 37 个单元测试与手工对拍。",
    "智能体：从规则编排开始，加入 BYOK、模型生成候选因子、输出清洗与失败回退，保证模型失败不影响本地计算。",
    "部署与验收：初始化 Git 仓库，配置 GitHub Actions，推送到 GitHub Pages，线上做 10 条路由冒烟与核心指标复核。",
]
for s in steps:
    bullet(s)

h2("3.3 人机分工")
body(
    "本人负责：确定选题与边界、提供 CSMAR 数据、提出功能需求、运行页面并反馈问题、确认结果口径、提供 GitHub 账号并完成最终上传。"
    "AI 负责：需求拆解与方案草稿、全部代码与脚本的编写和修改、数据处理、测试、文档初稿、部署命令执行。"
)
body(
    "需要说明的是，AI 生成的代码并非一次通过：数据面板、回测年化、价格基准、开发服务器稳定性等问题，都是通过本人实际运行、"
    "对照结果后反馈，再由 AI 定位和修复的。报告与文档也由 AI 起草，本人核对事实与链接。"
)

h2("3.4 关键问题与修复")
table(
    ["问题", "原因", "修复与验证"],
    [
        ["因子矩阵出现莫名 0 值", "矩阵初始化时默认 0，未填充 NaN", "统一 fill(NaN)，IC 恢复合理"],
        ["回测年化明显失真", "用 YYYYMMDD 日期差当作天数", "改为（净值长度-1）/242"],
        ["复权价基准为 1，成交价不真实", "面板只存收益，未还原价格", "用 universe 的 close0 还原真实价格"],
        ["知识条目出现“运行”按钮", "三态未在 UI 层区分", "只有可执行条目显示运行入口"],
        ["开发服务器反复退出", "Vite 监听到编辑器临时目录报 EBUSY", "watch.ignored 忽略 tmpdir/tmp，并保留具体失败 URL"],
        ["模型回复带沙箱下载链接", "模型输出含 sandbox:/file:/data: 链接", "清洗模型文本 + 全局拦截 download 链接"],
    ],
    [4.2, 5.2, 5.0],
)

# ============================ 四、成果展示 ============================
h1("四、作品成果展示")
body(
    "作品已部署到 GitHub Pages，仓库为 public，源码、数据脚本、运行说明与设计文档齐全。"
    "线上地址与仓库地址见封面与项目概述，以下展示核心界面与运行结果。"
)

figure("report-home.png", "图 1  首页：数据快照、三条研究链路与可计算性说明")
figure("report-analysis.png", "图 2  因子分析 F085：Rank IC 0.0600、IC_IR 0.09、单调性 0.80、多空累计 14.05%")
figure("report-backtest.png", "图 3  回测 S006：总收益 32.87%、年化 6.50%、最大回撤 15.09%、1,625 笔交易")
figure("report-agent.png", "图 4  智能体 BYOK：模型解析意图与解读，指标仍由本地引擎计算")

h2("4.1 核心结果")
table(
    ["项目", "结果"],
    [
        ["数据面板", "400 只 × 1,455 个交易日，覆盖率 98.17%，gzip 3.95 MB"],
        ["内容库", "181 条因子、96 条策略；可直接计算 57 / 13"],
        ["因子分析 F085", "Rank IC 0.0600、IC_IR 0.09、单调性 0.80、多空 14.05%（218 期）"],
        ["回测 S006", "总收益 32.87%、年化 6.50%、超额 4.75%、回撤 15.09%、夏普 0.55、1,625 笔"],
        ["智能体", "规则/模型双解析；本地优先，缺失时模型生成表达式并在本地校验"],
        ["测试", "37 个单测通过；10 条路由冒烟 10/10、0 个 JS 异常"],
        ["部署", "GitHub Actions 自动构建，Pages 线上可访问"],
    ],
    [3.4, 10.8],
)

h2("4.2 线上验收")
table(
    ["检查项", "结果"],
    [
        ["首页与 9 条子路由", "全部 200，无 JS 异常"],
        ["数据与内容文件", "panel.bin.gz / factors.json / manifest.json 均 200"],
        ["因子分析", "与本地一致：0.0600 / 0.09 / 0.80 / 14.05%"],
        ["回测", "与本地一致：32.87% / 6.50% / 15.09%"],
        ["移动端", "390×844 视口无横向溢出，图表自适应"],
    ],
    [4.2, 10.0],
)

# ============================ 五、总结 ============================
h1("五、项目总结与学习体会")

h2("5.1 完成情况")
body(
    "项目完成了从数据清洗、内容结构化、表达式引擎、因子分析、回测撮合到智能体编排的完整链路，并成功部署到 GitHub Pages。"
    "四个层次的目标均已达到：内容可检索、计算可复现、交互有智能体、交付有线上地址；同时补齐了运行说明、架构文档与课程设计报告。"
)

h2("5.2 主要不足")
for s in [
    "只有量价数据，没有财务报表、指数行情与 OHLC，因此价值/质量/成长类因子和 ATR、KDJ 等指标无法计算；",
    "样本为 400 只分层抽样，存在选择偏差，结论不宜外推到全市场；",
    "涨跌停与停牌用日行情状态近似，极端日可能误判；回测未计冲击成本与融券费用；",
    "智能体的语义覆盖仍有限，模型生成因子需要人工检查经济含义；",
    "页面是研究演示，不包含实盘交易、账户与风控。",
]:
    bullet(s)

h2("5.3 对 AI 能力与局限的认识")
body(
    "AI 在“把需求变成工程”上非常高效：能在短时间内搭出数据管线、前端页面、表达式引擎和测试，"
    "也能在报错时快速定位到具体文件与行号。但它并不天然可靠：本次出现的矩阵默认 0、年化公式、复权价基准、"
    "开发服务器退出等问题，都是隐蔽的工程/数值错误，必须靠实际运行、单元测试和结果对拍才能发现。"
)
body(
    "另一个体会是“约束”比“能力”更重要。给模型明确的边界（只用哪些字段、输出什么 JSON、失败如何回退），"
    "它就能稳定地做局部工作；边界不清时，模型容易给出看起来合理但无法执行的方案。"
    "因此我把 AI 定位为加速器：方案、代码和文档可以交给它起草，但口径、验收和最终判断必须由人完成。"
)

h2("5.4 学习体会")
body(
    "这次作业最大的收获不是某个因子或某段代码，而是完整体验了一次“需求—数据—实现—验证—部署”的闭环。"
    "我学会了用可复现的方式描述结果：固定数据、固定参数、固定种子，页面上标注样本与限制；"
    "也学会了在 AI 协作中保留判断：不直接接受输出，而是用测试、对拍和线上验收去验证。"
    "这些方法比具体的技术栈更有长期价值。"
)

# ============================ 补充材料 ============================
h1("补充材料：AI 协作与迭代改进")
body(
    "下表列出 8 个关键迭代节点，完整交互过程（24 轮）见附件《AI交互记录_FinLab.docx》。"
    "每轮记录用户输入、AI 工具动作与 AI 回复，★ 为影响项目走向的关键节点。"
)
table(
    ["节点", "发现的问题 / 需求", "向 AI 提出的要求", "AI 输出与我的判断", "效果"],
    [
        ["★1", "QUBE 方案过大，不适合课程作业", "收缩为结构完整的股票研究框架", "给出四层架构与 6 个页面；采纳并冻结范围", "范围可控"],
        ["★2", "不确定 CSMAR 数据能否回测", "先审查数据再动代码", "确认只有量价、无财务/指数；据此设计因子边界", "避免做不可计算的因子"],
        ["★3", "样本与回测区间未定", "400 只、排除北交所/B 股、2021-07 起", "生成面板与质量报告；核对覆盖率 98.17%", "口径统一"],
        ["★4", "IC 结果异常", "检查矩阵初始化", "定位到默认 0 未填 NaN；修复后 IC 合理", "分析可信"],
        ["★5", "回测年化失真", "检查年化公式", "改为按净值长度/242；与手工对拍一致", "指标正确"],
        ["★6", "智能体能否真跑", "要真工具、真指标，不要假演示", "规则编排 + 工具时间线 + 真实分析/回测", "可演示"],
        ["★7", "模型接入后如何保证不编数", "只让模型解析与解读，数字本地算", "BYOK + 指标注入 + 失败回退", "可控"],
        ["★8", "本地库没有的因子怎么办", "先找本地，没有再生成本地可执行表达式", "生成 + 语法/覆盖校验 + 本地计算", "可扩展"],
    ],
    [1.2, 3.6, 3.6, 4.4, 1.4],
)

h2("版本演进")
for line in [
    "8a6b72c 之前的本地历史：数据管线、因子/策略库、分析引擎、回测、智能体工作台；",
    "2ee7aab BYOK：接入 OpenAI 兼容模型；",
    "b5876d2 本地库优先，缺失时模型生成候选因子；",
    "a947db0 清洗模型输出、拦截下载链接；",
    "5311f65 修复开发服务器 watcher 崩溃与数据加载提示；",
    "f17efb3 部署到 GitHub Pages，记录线上地址与验收结果。",
]:
    bullet(line)

# ============================ 附录 ============================
h1("附录：运行说明")
body("环境要求：Node.js 20+、pnpm 11+、Python 3.10+（仅数据重建需要）。")
code("pnpm install")
code("pnpm dev            # 本地开发 http://127.0.0.1:5173")
code("pnpm build          # 生产构建，输出 dist/")
code("pnpm test           # 37 个单元测试")
code("python scripts/prepare_data.py --csv-dir <CSMAR CSV 目录>   # 重建面板")
body(
    "部署：推送到 GitHub 的 main 分支后，.github/workflows/deploy.yml 会自动安装、测试、构建并发布到 Pages；"
    "VITE_BASE 由工作流根据仓库名自动计算。"
)
body("目录结构：src/engine（表达式/分析/回测）、src/factors（因子表达式）、src/strategies（策略模板）、"
     "src/agent（智能体）、src/pages（页面）、public/data（面板）、public/content（内容库）、scripts（数据与验收脚本）、docs（文档）。")

doc.save(OUT)
print(OUT)
