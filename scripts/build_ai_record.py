# -*- coding: utf-8 -*-
"""生成 AI 交互记录附件（关键迭代 + 完整 24 轮对话）。"""
import json
import os
import re
from datetime import datetime, timezone, timedelta
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT = r"D:\deepseek_work\finlab-quant"
TURNS = os.path.join(ROOT, "docs", "_turns.json")
OUT = os.path.join(ROOT, "docs", "AI交互记录_FinLab.docx")
TZ = timezone(timedelta(hours=8))

KEY = {
    2: "★1 方案收敛：从对标 QUBE 收缩为课程框架",
    3: "★2 数据审查：确认只有量价数据，划定因子边界",
    4: "★3 数据约束：400 只、排除北交所/B 股、2021-07 起",
    6: "★4 因子引擎：发现矩阵默认 0 未填 NaN",
    7: "★5 回测：修复年化与价格基准",
    8: "★6 智能体：真实工具链与时间线",
    14: "★7 BYOK：模型只解析与解读，数字本地算",
    15: "★8 本地优先，缺失时模型生成候选因子",
    17: "★9 稳定性：Vite watcher 崩溃与失败可诊断",
    19: "★10 部署：GitHub Pages 上线与线上验收",
}

doc = Document()
sec = doc.sections[0]
sec.page_width = Cm(21)
sec.page_height = Cm(29.7)
sec.left_margin = Cm(2.2)
sec.right_margin = Cm(2.2)
sec.top_margin = Cm(2.0)
sec.bottom_margin = Cm(2.0)

style = doc.styles['Normal']
style.font.name = '微软雅黑'
style.font.size = Pt(9.5)
style.element.rPr.rFonts.set(qn('w:eastAsia'), '微软雅黑')
style.paragraph_format.space_after = Pt(3)
style.paragraph_format.line_spacing = 1.3


def font(run, size=None, bold=None, color=None):
    if size:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if color:
        run.font.color.rgb = RGBColor(*color)
    rpr = run._element.get_or_add_rPr()
    rf = rpr.find(qn('w:rFonts'))
    if rf is None:
        rf = OxmlElement('w:rFonts')
        rpr.append(rf)
    rf.set(qn('w:eastAsia'), '微软雅黑')


def para(text='', size=9.5, bold=False, color=None, space_after=3):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    r = p.add_run(text)
    font(r, size, bold, color)
    return p


def clean_md(text):
    s = text or ''
    s = re.sub(r'`{1,3}', '', s)
    s = re.sub(r'\*\*(.+?)\*\*', r'\1', s)
    s = re.sub(r'^\s*#{1,6}\s*', '', s, flags=re.M)
    s = re.sub(r'^\s*>\s?', '', s, flags=re.M)
    s = re.sub(r'^\s*-{3,}\s*$', '', s, flags=re.M)
    out = []
    for ln in s.split('\n'):
        if re.match(r'^\s*\|.*\|\s*$', ln):
            cells = [c.strip() for c in ln.strip().strip('|').split('|')]
            if cells and all(re.fullmatch(r':?-{2,}:?', c) for c in cells):
                continue
            ln = ' ｜ '.join(c for c in cells if c)
        out.append(ln)
    return '\n'.join(out)


def lines(text, size=9.5, color=None):
    for ln in clean_md(text).split('\n'):
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(0.5)
        p.paragraph_format.line_spacing = 1.2
        r = p.add_run(ln if ln else '')
        font(r, size, None, color)


def h1(text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(5)
    r = p.add_run(text)
    font(r, 13, True, (11, 31, 51))


def h2(text, color=(15, 118, 110)):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(3)
    r = p.add_run(text)
    font(r, 10.5, True, color)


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
        font(r, 8.8, True, (11, 31, 51))
    for row in rows:
        cells = t.add_row().cells
        for i, v in enumerate(row):
            cells[i].width = Cm(widths[i])
            p = cells[i].paragraphs[0]
            p.paragraph_format.space_after = Pt(1)
            r = p.add_run(str(v))
            font(r, 8.5)
    doc.add_paragraph().paragraph_format.space_after = Pt(0)


with open(TURNS, encoding='utf-8') as f:
    turns = json.load(f)

total_tools = sum(t.get('toolCount', 0) for t in turns)
user_turns = sum(1 for t in turns if t.get('user'))

# ---------------- 封面信息 ----------------
p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_before = Pt(30)
r = p.add_run('AI 交互记录')
font(r, 24, True, (11, 31, 51))
p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run('FinLab 量化研究平台 · 完整人机协作过程')
font(r, 12, False, (80, 90, 100))

table(
    ['项目', '内容'],
    [
        ['课程', '《人工智能基础与应用》'],
        ['作品', 'FinLab Quant Studio 股票智能量化研究平台'],
        ['线上地址', 'https://zwzw340.github.io/finlab-quant/'],
        ['源码仓库', 'https://github.com/zwzw340/finlab-quant'],
        ['AI 工具', 'DeepSeek Harness 编码智能体（DeepSeek 模型）'],
        ['会话时间', '2026-12-06 19:59 – 22:35（Asia/Shanghai）'],
        ['交互规模', f'{len(turns)} 轮、{total_tools} 次工具调用、37 个单元测试'],
        ['说明', 'Token 等敏感信息已脱敏；★ 为影响项目走向的关键迭代节点'],
    ],
    [3.2, 13.0],
)

# ---------------- 关键迭代 ----------------
h1('一、关键迭代节点')
para('完整对话共 24 轮。下表标出 10 个关键节点，说明“发现的问题—向 AI 提出的要求—AI 输出—我的判断—结果”。')
table(
    ['节点', '问题 / 需求', 'AI 输出', '判断与效果'],
    [
        ['★1', 'QUBE 方案过大，不适合期末作业', '收缩为四层架构、6 个页面的股票研究框架', '采纳并冻结范围，避免做成半成品'],
        ['★2', '不确定 CSMAR 数据能做什么', '审查 7 个 CSV，确认只有量价数据', '放弃财务/指数因子，只做可计算部分'],
        ['★3', '样本与回测区间未定', '400 只、排除北交所/B 股、2021-07 起', '口径统一，覆盖率 98.17%'],
        ['★4', 'IC 结果异常', '定位矩阵默认 0 未填 NaN，修复', '分析结果恢复合理'],
        ['★5', '回测年化失真', '年化改为（净值长度-1）/242，价格用 close0 还原', '与手工对拍一致'],
        ['★6', '智能体是否真跑', '规则编排 + 工具时间线 + 真实分析/回测', '可演示、数字可追溯'],
        ['★7', '模型接入后如何不编数', 'BYOK 只解析与解读，指标注入，失败回退', '模型失败不影响本地计算'],
        ['★8', '本地库没有的因子怎么办', '优先本地；缺失时生成表达式并做语法/覆盖校验', '可扩展，结果标注未入库'],
        ['★9', '开发服务器反复崩溃', 'watch.ignored + 失败 URL + 重试重置', '页面稳定，错误可定位'],
        ['★10', '如何部署与验收', 'GitHub Actions + Pages + 线上 10/10 冒烟', '已上线，指标与本地一致'],
    ],
    [1.5, 4.6, 5.6, 5.3],
)

h1('二、完整交互记录')
para('以下按时间顺序保留 24 轮的原始用户输入、AI 工具动作摘要与 AI 回复。为避免过度冗长，工具调用仅列关键项；Token 已替换为“[已脱敏]”。',
     size=9, color=(100, 110, 120))

for t in turns:
    dt = datetime.fromtimestamp(t['time'] / 1000, TZ).strftime('%Y-%m-%d %H:%M')
    n = t['turn']
    if n in KEY:
        h2(f"第 {n} 轮 · {dt}    {KEY[n]}", (176, 106, 18))
    else:
        h2(f"第 {n} 轮 · {dt}")

    para('用户：', size=9, bold=True, color=(11, 31, 51), space_after=1)
    if t.get('user'):
        lines(t['user'], 9)
    else:
        para('（自动继续轮：无新用户输入，系统按既定目标继续）', size=8.5, color=(120, 120, 120))

    tools = t.get('toolSummary') or []
    if tools:
        para(f"AI 工具动作（共 {t.get('toolCount', 0)} 次）：" + '；'.join(tools), size=8.2, color=(100, 110, 120), space_after=2)

    para('AI 回复：', size=9, bold=True, color=(11, 31, 51), space_after=1)
    if t.get('assistant'):
        lines('\n\n'.join(t['assistant']), 9)
    else:
        para('（本轮没有文字回复，操作结果见下一轮）', size=8.5, color=(120, 120, 120))

# ---------------- 结尾 ----------------
h1('三、附件与说明')
for s in [
    '本文件为《人工智能基础与应用》实验报告的补充材料，对应报告“补充材料：AI 协作与迭代改进”。',
    '完整原始会话（含每一轮用户输入与 AI 回复）另存为 docs/AI交互记录_完整对话.md，可直接检索。',
    '所有代码、数据、测试、线上地址与运行说明见仓库 README 与 docs/ 目录。',
    'Token 已在记录中脱敏；涉及账号安全的内容不纳入提交材料。',
]:
    p = doc.add_paragraph(style='List Bullet')
    r = p.add_run(s)
    font(r, 9)

doc.save(OUT)
print(OUT)
