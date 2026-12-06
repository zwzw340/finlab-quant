#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""生成课程设计报告 DOCX（排版版）。"""
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
SHOTS = DOCS / "shots"
OUT = DOCS / "FinLab_课程设计报告.docx"

NAVY = (11, 31, 51)
TEAL = (15, 118, 110)
GRAY = (91, 107, 127)


def set_font(run, name="宋体", size=10.5, bold=False, color=None, italic=False):
    run.font.name = name
    run._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), name)
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    if color:
        run.font.color.rgb = RGBColor(*color)


def shade(cell, color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:fill"), color)
    tcPr.append(shd)


def para(doc, text, size=10.5, bold=False, color=None, align=None, space_after=4, indent=True):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.5
    if indent:
        p.paragraph_format.first_line_indent = Pt(21)
    if align:
        p.alignment = align
    r = p.add_run(text)
    set_font(r, "宋体", size, bold, color)
    return p


def bullet(doc, text, size=10.5):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.4
    r = p.add_run(text)
    set_font(r, "宋体", size)
    return p


def h1(doc, text):
    p = doc.add_heading(level=1)
    r = p.add_run(text)
    set_font(r, "黑体", 16, True, NAVY)
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.keep_with_next = True


def h2(doc, text):
    p = doc.add_heading(level=2)
    r = p.add_run(text)
    set_font(r, "黑体", 12.5, True, TEAL)
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True


def table(doc, headers, rows, widths=None, font_size=9):
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(0)
    spacer.paragraph_format.line_spacing = Pt(6)
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    tblPr = t._tbl.tblPr
    layout = OxmlElement("w:tblLayout")
    layout.set(qn("w:type"), "fixed")
    tblPr.append(layout)

    # 表头重复
    trPr = t.rows[0]._tr.get_or_add_trPr()
    tblHeader = OxmlElement("w:tblHeader")
    tblHeader.set(qn("w:val"), "true")
    trPr.append(tblHeader)

    for i, h in enumerate(headers):
        cell = t.rows[0].cells[i]
        cell.text = ""
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run(h)
        set_font(r, "黑体", font_size + 0.5, True, (255, 255, 255))
        shade(cell, "0B1F33")
    for row in rows:
        cells = t.add_row().cells
        for i, v in enumerate(row):
            cells[i].text = ""
            p = cells[i].paragraphs[0]
            p.paragraph_format.line_spacing = 1.15
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(2)
            r = p.add_run(str(v))
            set_font(r, "宋体", font_size)
    if widths:
        for i, w in enumerate(widths):
            t.columns[i].width = Cm(w)
            for row in t.rows:
                row.cells[i].width = Cm(w)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return t


def code_block(doc, text):
    t = doc.add_table(rows=1, cols=1)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = t.rows[0].cells[0]
    shade(cell, "F5F7FB")
    cell.text = ""
    lines = text.strip("\n").split("\n")
    p = cell.paragraphs[0]
    for i, line in enumerate(lines):
        if i:
            p.add_run().add_break()
        r = p.add_run(line)
        set_font(r, "Consolas", 8.5, color=(30, 58, 86))
    doc.add_paragraph().paragraph_format.space_after = Pt(2)


def figure(doc, path, caption, width=15.2):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(2)
    run = p.add_run()
    run.add_picture(str(path), width=Cm(width))
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap.paragraph_format.space_after = Pt(8)
    r = cap.add_run(caption)
    set_font(r, "宋体", 9, color=GRAY, italic=False)


def add_page_number(section):
    p = section.footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("- ")
    set_font(run, "宋体", 9, color=GRAY)
    run2 = p.add_run()
    fld1 = OxmlElement("w:fldChar")
    fld1.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = "PAGE"
    fld2 = OxmlElement("w:fldChar")
    fld2.set(qn("w:fldCharType"), "end")
    run2._r.append(fld1)
    run2._r.append(instr)
    run2._r.append(fld2)
    set_font(run2, "宋体", 9, color=GRAY)
    run3 = p.add_run(" -")
    set_font(run3, "宋体", 9, color=GRAY)


def build():
    doc = Document()
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.left_margin = sec.right_margin = Cm(2.4)
    sec.top_margin = Cm(2.5)
    sec.bottom_margin = Cm(2.3)
    add_page_number(sec)

    normal = doc.styles["Normal"]
    normal.font.name = "宋体"
    normal._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), "宋体")
    normal.font.size = Pt(10.5)

    # ---------------- 封面 ----------------
    for _ in range(4):
        doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("课 程 设 计 报 告")
    set_font(r, "黑体", 18, True, TEAL)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(24)
    r = p.add_run("FinLab Quant Studio")
    set_font(r, "Arial", 30, True, NAVY)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("股票智能量化研究平台")
    set_font(r, "黑体", 20, True, NAVY)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(10)
    r = p.add_run("智能体 · 因子库 · 策略库 · 回测系统")
    set_font(r, "宋体", 11, color=GRAY)

    for _ in range(6):
        doc.add_paragraph()
    info = doc.add_table(rows=4, cols=2)
    info.alignment = WD_TABLE_ALIGNMENT.CENTER
    labels = ["课程名称", "学生姓名", "学　　号", "完成日期"]
    values = ["", "", "", "2026 年 12 月"]
    for i, (k, v) in enumerate(zip(labels, values)):
        c0, c1 = info.rows[i].cells
        c0.width, c1.width = Cm(4), Cm(6)
        p0 = c0.paragraphs[0]
        p0.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        r0 = p0.add_run(k + "：")
        set_font(r0, "宋体", 11)
        p1 = c1.paragraphs[0]
        r1 = p1.add_run(v)
        set_font(r1, "宋体", 11)
        for c in (c0, c1):
            c.paragraphs[0].paragraph_format.space_after = Pt(8)

    doc.add_page_break()

    # ---------------- 摘要 ----------------
    h1(doc, "摘要")
    para(
        doc,
        "本项目实现了一个纯前端的股票量化研究平台，以“智能体”为入口，把自然语言研究需求转化为可执行的因子分析与策略回测。"
        "系统包含 181 条因子、96 条策略的结构化知识库，29 条可直接计算的因子表达式，7 个可回测策略模板，"
        "以及一套按 A 股交易规则实现的日频回测引擎。数据来自 CSMAR 日个股交易数据，覆盖 2020—2025 年，"
        "经清洗后生成 400 只股票、1455 个交易日的量化面板。系统部署于 GitHub Pages，无需后端与账号，所有计算在浏览器内完成。",
    )
    p = doc.add_paragraph()
    r = p.add_run("关键词：")
    set_font(r, "黑体", 10.5, True)
    r = p.add_run("量化投资；因子分析；回测；智能体；React；GitHub Pages")
    set_font(r, "宋体", 10.5)
    doc.add_page_break()

    # ---------------- 1 ----------------
    h1(doc, "1  选题背景与目标")
    h2(doc, "1.1  背景")
    para(
        doc,
        "量化研究通常被描述为“想法 → 因子 → 策略 → 回测”的链路，但真实工作中这条链路被三件事切断："
        "一是数据门槛，财务、行情与另类数据分散在不同供应商，字段口径不统一；"
        "二是工具门槛，因子检验、组合构建与撮合回测分散在脚本、表格与商业终端；"
        "三是复现门槛，参数、版本与运行结果没有留痕，换一个人就跑不出同样的数。",
    )
    para(
        doc,
        "PandaAI 的 QUBE 用“对话式工作台 + 策略库/因子库 + 回测”把这条链路收进一个界面。本项目参考其产品结构，"
        "但把范围收缩到课程设计可交付的规模：只做 A 股、只做日频、只做多头组合，用真实数据与真实计算保证可信度。",
    )
    h2(doc, "1.2  目标")
    table(
        doc,
        ["目标", "验收方式"],
        [
            ["完整的研究闭环", "首页 → 因子库 → 因子分析 → 回测 → 运行历史 → 智能体，全部可点通"],
            ["内容完整", "181 因子 / 96 策略全部可检索、可打开、字段完整、互链正确"],
            ["计算真实", "因子值、IC、净值、指标均由成交与行情推出，不是写死的数字"],
            ["可复现", "固定数据与参数，重复运行结果一致"],
            ["可部署", "GitHub Pages 线上可访问，刷新子路由不 404"],
            ["边界诚实", "缺数据的条目明确标注需要什么，不提供假按钮"],
        ],
        widths=[4, 12],
    )
    h2(doc, "1.3  范围边界")
    para(
        doc,
        "不做期货与期权、不做分钟级与高频、不做实盘交易、不做用户系统；模型为可选 BYOK，不作为默认依赖。"
        "这些取舍与“纯静态 + 可复现 + 课程周期”一致，其余能力列入后续扩展。",
    )

    # ---------------- 2 ----------------
    h1(doc, "2  需求分析")
    h2(doc, "2.1  功能需求")
    table(
        doc,
        ["编号", "模块", "需求"],
        [
            ["F1", "智能体", "自然语言输入，解析意图，检索因子/策略，调用分析或回测，展示过程与结论"],
            ["F2", "因子库", "181 条因子检索、类别筛选、三态筛选、排序、详情、相关策略互链"],
            ["F3", "策略库", "96 条策略检索、难度/类别筛选、详情、核心因子互链、跳转回测"],
            ["F4", "因子分析", "表达式求值、Rank IC、IC_IR、分组收益、多空净值、单调性、最新因子值"],
            ["F5", "回测", "选择模板或因子，配置 Top-N/调仓周期，执行撮合，输出指标、净值、持仓、交易"],
            ["F6", "运行历史", "保存参数快照与指标，列表展示、净值缩略、清空"],
            ["F7", "设计说明", "架构、数据管线、三态、限制的站内文档"],
        ],
        widths=[1.6, 3.2, 11.2],
    )
    h2(doc, "2.2  非功能需求")
    table(
        doc,
        ["项", "要求"],
        [
            ["部署", "GitHub Pages，纯静态，无服务端"],
            ["首屏", "JS ≤ 350 KB（gzip），数据按需加载"],
            ["可复现", "同一数据与参数，结果确定"],
            ["可演示", "断网可用（除首次加载静态资源）"],
            ["可维护", "数据、内容、计算、页面分层，脚本可重跑"],
            ["诚实性", "不可计算的条目明确说明缺什么"],
        ],
        widths=[4, 12],
    )

    # ---------------- 3 ----------------
    h1(doc, "3  数据与预处理")
    h2(doc, "3.1  数据来源")
    para(
        doc,
        "数据来自 CSMAR TRD_Dalyr 日个股交易数据，共 7 个文件：2020 年单独文件 972,100 行，2021—2025 年六卷 6,213,656 行。"
        "字段包括收盘价、成交量、成交额、流通市值、总市值、考虑现金红利再投资的收益率、市场类型与交易状态；"
        "辅助表包括上市公司基本信息（5,850 只、26 个年度快照）、交易日历与停复牌。",
    )
    table(
        doc,
        ["文件", "行数", "区间"],
        [
            ["2020 年单独文件", "972,100", "2020-01-02 ~ 2020-12-31"],
            ["2021—2025 六卷", "6,213,656", "2021-01-04 ~ 2025-12-31"],
        ],
        widths=[6, 4, 6],
    )
    h2(doc, "3.2  数据审查发现")
    table(
        doc,
        ["检查", "结果", "处理"],
        [
            ["主键重复 / 空值 / 负价", "0 / 0 / 0", "直接使用"],
            ["覆盖率", "缺失仅 0.18% 股票-日", "停牌按缺行处理"],
            ["涨跌停吻合", "10% / 20% / 30% 边界准确", "用收益阈值近似判定"],
            ["收盘价复权", "未复权，11,780 天差异 >1%", "用 Dretwd 累乘重建"],
            ["股本变动", "2,480 次跳变 >20%", "市值连续，可用于规模因子"],
            ["IPO 首日", "515 只首日收益 >100%", "强制 60 日历史门槛"],
            ["Trdsta=10", "18 只、全程 1,212 天", "2006 年遗留状态码，视为正常"],
            ["退市股", "保留至最后交易日", "降低幸存者偏差"],
        ],
        widths=[4.5, 6.5, 5],
    )
    h2(doc, "3.3  预处理流程")
    para(
        doc,
        "合并 7 个文件 → 按 (代码, 日期) 排序 → 过滤板块 → 派生字段 → 选样 400 只 → "
        "编码二进制 → gzip → 浏览器解码。",
        indent=False,
    )
    bullet(doc, "只保留 1/4/16/32 板块，排除 B 股与北交所；")
    bullet(doc, "用 Dretwd 累乘得到复权价，首日价格用 close0 标定；")
    bullet(doc, "停牌日收益记 0、价格沿用，上市前/退市后为 NaN；")
    bullet(doc, "选样：2021-06-30 总市值前 300 + 其余按行业轮转随机 100（seed 20211206）。")

    h2(doc, "3.4  面板格式与质量")
    table(
        doc,
        ["指标", "数值"],
        [
            ["维度", "400 只 × 1,455 天 = 582,000 单元"],
            ["覆盖率", "98.17%（2021 年后 ≥98.7%）"],
            ["文件", "panel.bin.gz，3.95 MB"],
            ["编码", "ret int16、turnover uint16、amount/mv/volume 对数 uint16、flags uint8"],
            ["校验", "Node 自检 + 浏览器解码 + 与源数据抽样比对"],
        ],
        widths=[4, 12],
    )
    para(
        doc,
        "采用二进制而非 JSON 的原因：若用 JSON，582,000 × 6 个字段约 40 MB；量化编码后 6.1 MB，gzip 3.95 MB，"
        "可在 2—3 秒内加载。",
    )

    # ---------------- 4 ----------------
    h1(doc, "4  系统设计")
    h2(doc, "4.1  总体架构")
    para(
        doc,
        "系统分为四层：应用层负责交互与展示；计算层负责面板解码、复权序列、表达式求值、因子分析与回测；"
        "适配层把知识条目映射为可执行定义；知识层保存 181 条因子与 96 条策略的完整字段。",
    )
    table(
        doc,
        ["层", "职责"],
        [
            ["应用层", "首页、智能体工作台、因子库、策略库、回测中心、运行历史、设计说明"],
            ["计算层", "面板解码、复权序列、表达式引擎、因子分析、组合回测、指标与运行记录"],
            ["适配层", "三态判定：executable / derived / knowledge，决定页面与智能体可提供什么操作"],
            ["知识层", "181 因子 × 22 字段、96 策略 × 21 字段、分类、来源与互链"],
        ],
        widths=[3, 13],
    )
    para(
        doc,
        "适配层是系统的关键：知识库里的条目并不都能算，适配层用 implementation 三态把它们分成"
        "“可执行 / 需扩展 / 知识条目”，页面与智能体都据此决定提供什么操作。",
    )
    h2(doc, "4.2  模块划分")
    code_block(
        doc,
        """
src/agent/      意图解析、检索编排、会话
src/engine/     panel / series / expr / analysis / backtest / runs / market
src/factors/    29 条因子表达式
src/strategies/ 7 个回测模板
src/pages/      9 个路由页面
public/data/    panel.bin.gz、universe、calendar、manifest
public/content/ factors.json、strategies.json、meta.json
        """,
    )
    h2(doc, "4.3  数据模型")
    table(
        doc,
        ["实体", "关键字段"],
        [
            ["Factor", "id、name、cat、formula、data、direction、basis、standard、lag、source、limit、implementation"],
            ["Strategy", "id、name、cat、market、logic、rules、params、timing、cost、bench、risk、level、relatedFactors"],
            ["RunRecord", "id、createdAt、strategyName、config、metrics、equitySample、datesSample"],
            ["Session", "id、title、messages（user / agent turn）"],
        ],
        widths=[3, 13],
    )
    h2(doc, "4.4  核心流程")
    bullet(doc, "因子分析：表达式求值 → 逐调仓日取截面 → 计算前瞻收益 → Pearson IC / Spearman Rank IC → 分组 → 汇总指标。")
    bullet(doc, "回测：因子打分 → Top-N 目标组合 → T+1 收盘成交 → 每日估值 → 指标与归因。")
    bullet(doc, "智能体：意图解析 → 检索 → 选择目标 → 可计算则调用分析/回测，否则降级 → 结论与动作。")

    # ---------------- 5 ----------------
    h1(doc, "5  关键实现")
    h2(doc, "5.1  表达式引擎")
    para(
        doc,
        "用 Pratt 解析器把字符串转成 AST，再在矩阵上求值。支持四则、比较、逻辑与函数调用；"
        "矩阵按“股票 × 交易日”行优先存储，时序函数按行滚动，截面函数按列排序。",
    )
    code_block(
        doc,
        """
F085: STDDEV(RET, 20) * SQRT(252)
F018: DELAY(CLOSE, 21) / DELAY(CLOSE, 252) - 1
F122: 100 - 100 / (1 + MEAN(MAX(RET,0),14) / (MEAN(MAX(-RET,0),14) + 1e-7))
        """,
    )
    para(
        doc,
        "设计要点：窗口内任一值非有限则结果 NaN，上市前区间自然成为预热期；单位统一为收益小数、换手百分数、市值元。",
    )
    h2(doc, "5.2  因子分析")
    bullet(doc, "调仓周期 5 日，5 分组，2021-07 起；")
    bullet(doc, "剔除 ST 与停牌，单期不足 30 只不计；")
    bullet(doc, "因子方向归一：知识库 direction 以“负”开头则取负，保证“高分=预期高收益”；")
    bullet(doc, "输出 Rank IC 序列、IC 均值、IC_IR、t 值、p 值、单调性、多空累计。")

    h2(doc, "5.3  回测撮合")
    table(
        doc,
        ["规则", "实现"],
        [
            ["T+1", "信号日 j 计算目标，j+1 收盘成交"],
            ["涨跌停", "按板块取 10%/20%，ST 5%；用当日收益阈值判定"],
            ["停牌", "listed=0 不成交，估值沿用最后价格"],
            ["整手", "100 股向下取整"],
            ["费用", "佣金万 2.5（最低 5 元）、卖出印花税 0.05%、滑点 5bps"],
            ["增量调仓", "目标内只调整差额，降低换手"],
        ],
        widths=[3.5, 12.5],
    )
    para(
        doc,
        "指标包括总收益、年化、基准年化、超额年化、最大回撤、年化波动、夏普、索提诺、卡玛、日胜率、"
        "年化换手与交易笔数。",
    )
    h2(doc, "5.4  智能体编排")
    para(
        doc,
        "默认使用“规则意图解析 + 工具编排”，同时支持 BYOK（自带 API Key）接入 OpenAI 兼容模型。"
        "启用模型后，由模型把自然语言解析为受约束的 JSON（动作、类别、因子编号、Top-N、调仓周期），"
        "校验失败或网络失败时自动回退规则；检索、因子分析与回测仍全部在本地执行。",
    )
    para(
        doc,
        "结果解读是可选项：把已经算出的指标作为输入，让模型写 2-3 句解读，数字不由模型生成。"
        "Key 只保存在本机浏览器（可选不保存），请求由浏览器直连服务商，不经过中间服务器；"
        "服务商未开启 CORS 时界面会报错并回退规则。每一步的工具名、耗时与输出摘要都会进入时间线。",
    )
    para(
        doc,
        "本地优先：先检索本地 181 条因子，命中且可计算就直接使用；只有本地无匹配、或匹配条目缺数据时，"
        "才请模型设计候选表达式。候选表达式必须通过本地解析与覆盖校验（至少 20 个交易日、每日至少 30 只），"
        "之后在真实数据上跑 IC，结果标注“模型生成 · 未入库”，数字仍由本地引擎计算。",
    )
    h2(doc, "5.5  工程与部署")
    bullet(doc, "Vite + React 18 + TypeScript + Tailwind；")
    bullet(doc, "首屏约 304 KB JS / 98 KB gzip；ECharts 独立 chunk（174 KB gzip）按需加载；")
    bullet(doc, "HashRouter 避免 Pages 子路由 404；")
    bullet(doc, "GitHub Actions：安装 → 单测 → 构建（自动计算 VITE_BASE）→ 上传 → 部署；")
    bullet(doc, "数据与内容放 public/，随构建发布；原始 1 GB CSV 不进入仓库。")

    # ---------------- 6 ----------------
    h1(doc, "6  界面设计")
    para(
        doc,
        "视觉沿用《公开金融因子与策略库》的学术风：海军蓝 #0b1f33、青绿 #0f766e、金色 #b8860b，"
        "浅色底、卡片化布局、左侧色条表示因子/策略类别；涨跌配色遵循 A 股习惯（红涨绿跌）。",
    )
    figure(doc, SHOTS / "home.png", "图 6-1  首页：数据快照、三条研究链路与可计算性")
    figure(doc, SHOTS / "factors.png", "图 6-2  因子库：类别胶囊、三态筛选与卡片墙")
    figure(doc, SHOTS / "factor-detail.png", "图 6-3  因子详情：公式、口径、来源与相关策略")
    para(
        doc,
        "回测页按“核心指标 → 净值曲线 → 持仓贡献 → 交易时间线”四步组织；智能体页为三栏布局，"
        "左侧会话、中间对话与工具时间线、右侧产物面板。窄屏折叠为单栏，导航变为横向滚动。",
    )

    # ---------------- 7 ----------------
    h1(doc, "7  测试与验证")
    h2(doc, "7.1  单元测试")
    para(doc, "共 37 个用例，全部通过。")
    table(
        doc,
        ["文件", "数量", "覆盖"],
        [
            ["expr.test.ts", "10", "优先级、右结合、时序/截面函数、NaN 传播、统计工具"],
            ["backtest.test.ts", "5", "手工对拍买入持有、涨停不买、费用影响、最大回撤、长度一致"],
            ["runs.test.ts", "4", "保存/排序/上限/清空、降采样"],
            ["nlu.test.ts", "6", "动作、类别、Top-N、调仓周期、编号、全市场提示"],
            ["llm.test.ts", "12", "接口地址拼接、JSON 容错、意图字段校验、生成因子校验"],
        ],
        widths=[4, 2, 10],
    )
    para(
        doc,
        "其中回测的手工对拍：单标的 10 天，初始 100 万元，第 1 日 10.5 元买入 95,200 股、余 400 元，"
        "第 9 日 18 元，最终权益 1,714,000 元，与引擎输出一致。",
    )
    h2(doc, "7.2  端到端验证")
    table(
        doc,
        ["链路", "结果"],
        [
            ["因子分析 F085", "Rank IC 0.0600、IC_IR 0.09、单调性 0.80、多空 14.05%（218 期）"],
            ["回测 S006", "总收益 32.87%、年化 6.50%、超额 4.75%、回撤 15.09%、夏普 0.55、1,625 笔"],
            ["智能体分析", "指标与因子页一致"],
            ["智能体回测", "指标与回测页一致"],
            ["知识条目降级", "北向因子给出所需数据与替代，不提供运行按钮"],
            ["BYOK（本地 mock）", "模型解析意图与模型解读步骤出现，指标仍为本地计算"],
            ["本地缺失 → 模型生成", "生成表达式并校验覆盖 1,396 个交易日，在本地跑出 IC，标注未入库"],
        ],
        widths=[4.5, 11.5],
    )
    figure(doc, SHOTS / "analysis-F085.png", "图 7-1  总波动率因子分析结果")
    figure(doc, SHOTS / "backtest-S006.png", "图 7-2  低波动组合回测结果")
    figure(doc, SHOTS / "agent.png", "图 7-3  智能体：意图卡、工具时间线与产物面板")
    figure(doc, SHOTS / "agent-byok.png", "图 7-4  BYOK：模型解析意图、模型解读与本地指标并存")
    figure(doc, SHOTS / "agent-generated.png", "图 7-5  本地无匹配：模型生成表达式并在本地检验")

    h2(doc, "7.3  构建与部署验证")
    bullet(doc, "tsc --noEmit 通过；")
    bullet(doc, "生产构建通过，首屏 gzip 约 98 KB；10 条路由冒烟 10/10、0 个 JS 异常；")
    bullet(doc, "子路径构建（VITE_BASE=/finlab-quant/）本地验证资源与数据请求正确；")
    bullet(doc, "多个路由通过无头浏览器截图验证，移动端 390×844 视口无 JS 异常。")

    # ---------------- 8 ----------------
    h1(doc, "8  局限与改进")
    table(
        doc,
        ["局限", "影响", "改进方向"],
        [
            ["无 OHLC", "无法做 ATR、KDJ、日内", "接入高开低收或分钟数据"],
            ["无财务报表", "价值/质量/成长因子不可算", "接入资产负债表、利润表、现金流"],
            ["无指数行情", "基准为自建", "接入沪深 300/中证 500"],
            ["涨跌停近似", "极端日可能误判", "接入涨跌停价与停牌标记"],
            ["样本 400 只", "结论不外推", "扩到全市场并分片加载"],
            ["无冲击成本模型", "高换手策略偏乐观", "加入成交量约束与冲击成本"],
            ["模型为可选，规则覆盖有限", "复杂语义可能识别偏差", "强化提示词与 JSON 校验，始终保留规则回退"],
        ],
        widths=[4.5, 6.5, 5],
    )

    # ---------------- 9 ----------------
    h1(doc, "9  总结")
    para(
        doc,
        "本项目完成了从数据清洗、内容结构化、表达式引擎、因子分析、回测撮合到智能体编排的完整链路，"
        "并在 GitHub Pages 上以纯静态方式交付。与“做一个好看的量化网站”相比，本项目的重点在于：",
    )
    bullet(doc, "真实：因子值、IC、净值、交易都从数据算出来；")
    bullet(doc, "诚实：缺什么数据就说缺什么，不提供假按钮；")
    bullet(doc, "可复现：固定数据、固定参数、固定 seed，结果可重复；")
    bullet(doc, "可扩展：新增因子只需一条表达式，新增策略只需一个模板。")
    para(
        doc,
        "课程设计的目标不是上线运营，而是把“研究闭环”讲清楚、跑通、可验证。这一点已经达到。",
    )

    # ---------------- 附录 ----------------
    doc.add_page_break()
    h1(doc, "附录 A  运行方式")
    code_block(
        doc,
        """
pnpm install
pnpm dev       # 开发
pnpm test      # 37 个单测
pnpm build     # 生产构建
        """,
    )
    para(doc, "数据重建（需要 Python + pandas + numpy）：", indent=False)
    code_block(
        doc,
        """
python scripts/prepare_data.py --csv-dir /path/to/csmar_csv
node scripts/check_panel.mjs public/data/panel.bin.gz
        """,
    )

    h1(doc, "附录 B  指标口径")
    table(
        doc,
        ["指标", "口径"],
        [
            ["总收益", "期末权益 / 期初资金 - 1"],
            ["年化", "(1+总收益)^(242/交易日数) - 1"],
            ["最大回撤", "净值相对历史高点的最大跌幅"],
            ["夏普", "日收益均值/标准差 × √242"],
            ["索提诺", "年化收益 / 下行波动"],
            ["卡玛", "年化收益 / 最大回撤"],
            ["换手", "成交额 / (2×平均权益) / 年数"],
            ["Rank IC", "因子值与前瞻收益的 Spearman 相关"],
        ],
        widths=[4, 12],
    )

    h1(doc, "附录 C  截图清单")
    para(
        doc,
        "首页、因子库、因子详情、因子分析、策略库、回测结果、运行历史、智能体（分析/回测/降级）、设计说明、"
        "移动端首页与因子库截图均存放于 docs/shots/ 目录。",
    )

    doc.save(OUT)
    print(OUT)


if __name__ == "__main__":
    build()
