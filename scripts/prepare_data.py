#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
FinLab Quant Studio — 数据管线（P0）

输入：CSMAR 日个股交易数据（TRD_Dalyr 七卷）、交易日历、上市公司基本信息
输出：
  public/data/panel.bin.gz     量化面板（列式二进制 + gzip）
  public/data/universe.json    400 只样本股元信息
  public/data/calendar.json    交易日历
  public/data/manifest.json    构建清单（哈希、口径、覆盖统计）
  data/quality-report.md       数据质量报告
  data/dataset-summary.json    全量清洗统计（供文档与页面复用）

口径（与《数据审查报告》一致）：
  1. 仅保留 A 股主板/创业板/科创板（Markettype 1/4/16/32），排除 B 股与北交所；
  2. 收盘价未复权，收益一律使用 Dretwd（考虑现金红利再投资）；
  3. Trdsta=10 为 2006 年前后上市的遗留状态码，视为正常交易；ST/*ST 仅打标不过滤；
  4. 停牌在源数据中表现为"缺行"，面板中编码为缺失哨兵；
  5. 样本：2021-06-30 总市值前 300 + 其余按行业轮转随机 100，seed 固定。
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import os
import struct
import time
from pathlib import Path

import numpy as np
import pandas as pd

BOARD_NAMES = {1: "沪主板", 4: "深主板", 16: "创业板", 32: "科创板"}
MAGIC = b"FLPQ"
VERSION = 1

RET_MISS = np.int16(-32768)
U16_MISS = np.uint16(65535)
FLAG_MISS = np.uint8(255)
FLAG_ST = np.uint8(1)
FLAG_SST = np.uint8(2)

DAILY_FILES = (
    ["TRD_Dalyr(2020.1.1-2020.12.31).csv"]
    + ["TRD_Dalyr.csv"]
    + [f"TRD_Dalyr{i}.csv" for i in range(1, 7)]
)

NUM_COLS = ["Clsprc", "Dnshrtrd", "Dnvaltrd", "Dsmvosd", "Dsmvtll", "Dretwd"]


def log(msg: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


# --------------------------------------------------------------------------
# 读取
# --------------------------------------------------------------------------
def load_daily(csv_dir: Path) -> tuple[pd.DataFrame, dict]:
    frames: list[pd.DataFrame] = []
    source_rows: dict[str, int] = {}
    for name in DAILY_FILES:
        p = csv_dir / name
        if not p.exists():
            raise FileNotFoundError(p)
        df = pd.read_csv(
            p,
            encoding="utf-8-sig",
            skiprows=[1, 2],
            usecols=["Stkcd", "Trddt", *NUM_COLS, "Markettype", "Trdsta"],
            dtype={"Stkcd": "string", "Trddt": "string"},
            low_memory=False,
        )
        source_rows[name] = int(len(df))
        df["code"] = df["Stkcd"].astype("int32")
        df["date"] = df["Trddt"].str.replace("-", "", regex=False).astype("int32")
        df["board"] = pd.to_numeric(df["Markettype"], errors="coerce").astype("int8")
        df["status"] = pd.to_numeric(df["Trdsta"], errors="coerce").astype("int8")
        for c in NUM_COLS:
            df[c] = pd.to_numeric(df[c], errors="coerce")
        frames.append(df[["code", "date", *NUM_COLS, "board", "status"]])
        log(f"读取 {name}: {len(df):,} 行")

    d = pd.concat(frames, ignore_index=True)
    del frames
    raw_rows = len(d)
    d = d[d["board"].isin(BOARD_NAMES)].copy()
    d = d.sort_values(["code", "date"], kind="mergesort").reset_index(drop=True)

    # 派生字段
    float_shares = d["Dsmvosd"] * 1000.0 / d["Clsprc"]          # 股
    d["turnover"] = (d["Dnshrtrd"] / float_shares * 100.0).replace([np.inf, -np.inf], np.nan)
    d["amount"] = d["Dnvaltrd"]                                  # 元
    d["mv"] = d["Dsmvtll"] * 1000.0                              # 元
    d["volume"] = d["Dnshrtrd"]                                  # 股

    stats = {
        "source_rows": raw_rows,
        "a_share_rows": int(len(d)),
        "dropped_b_bse_rows": int(raw_rows - len(d)),
        "stocks": int(d["code"].nunique()),
        "date_min": int(d["date"].min()),
        "date_max": int(d["date"].max()),
        "source_files": source_rows,
        "negative_or_zero_price": int((d["Clsprc"] <= 0).sum()),
        "zero_volume_rows": int((d["Dnshrtrd"] == 0).sum()),
        "null_counts": {c: int(d[c].isna().sum()) for c in NUM_COLS},
    }
    return d, stats


def load_calendar(csv_dir: Path) -> np.ndarray:
    cal = pd.read_csv(
        csv_dir / "TRD_Cale.csv", encoding="utf-8-sig", skiprows=[1, 2], dtype=str
    )
    mt = pd.to_numeric(cal["Markettype"], errors="coerce")
    day = cal["Clddt"].str.replace("-", "", regex=False).astype("int32")
    mask = mt.isin([1, 4, 16, 32]) & cal["State"].eq("O")
    return np.array(sorted(day[mask].unique()), dtype=np.int64)


def load_company_info(csv_dir: Path) -> tuple[pd.DataFrame, dict]:
    info = pd.read_csv(
        csv_dir / "STK_LISTEDCOINFOANL.csv",
        encoding="utf-8-sig",
        skiprows=[1, 2],
        dtype=str,
    )
    info["code"] = info["Symbol"].astype("int32")
    info["date"] = info["EndDate"].str.replace("-", "", regex=False).astype("int32")
    latest = info.sort_values("date").groupby("code").tail(1).set_index("code")
    snap_2021 = (
        info[info["date"] == 20211231].drop_duplicates("code").set_index("code")
    )
    meta = {
        "rows": int(len(info)),
        "stocks": int(info["code"].nunique()),
        "end_dates": int(info["date"].nunique()),
        "industries": int(info["IndustryName"].nunique()),
    }
    return latest, snap_2021, meta


# --------------------------------------------------------------------------
# 选样
# --------------------------------------------------------------------------
def stratified_pick(codes: np.ndarray, industries: dict[int, str], n: int, seed: int) -> list[int]:
    rng = np.random.default_rng(seed)
    groups: dict[str, list[int]] = {}
    for c in codes.tolist():
        groups.setdefault(industries.get(c, "未分类"), []).append(c)
    for v in groups.values():
        rng.shuffle(v)
    order = sorted(groups, key=lambda k: (-len(groups[k]), k))
    picked: list[int] = []
    while len(picked) < n and any(groups[k] for k in order):
        for k in order:
            if groups[k] and len(picked) < n:
                picked.append(groups[k].pop())
    return picked


def select_universe(
    d: pd.DataFrame,
    dates: np.ndarray,
    latest: pd.DataFrame,
    snap_2021: pd.DataFrame,
    top_n: int,
    random_n: int,
    seed: int,
) -> tuple[np.ndarray, pd.DataFrame]:
    sel_date = int(dates[dates <= 20210630].max())
    snap = d[d["date"] == sel_date].dropna(subset=["Dsmvtll"]).copy()
    snap = snap.sort_values("Dsmvtll", ascending=False)

    top = snap.head(top_n)
    rest = snap.iloc[top_n:]
    industries = {
        int(c): (snap_2021["IndustryName"].get(c) or latest["IndustryName"].get(c) or "未分类")
        for c in rest["code"]
    }
    random_codes = stratified_pick(rest["code"].to_numpy(), industries, random_n, seed)

    chosen = pd.concat([top, rest[rest["code"].isin(random_codes)]])
    chosen = chosen.drop_duplicates("code").copy()
    chosen["selected"] = np.where(chosen["code"].isin(top["code"]), "top", "random")
    return np.array(sorted(chosen["code"].tolist()), dtype=np.int32), chosen


# --------------------------------------------------------------------------
# 面板
# --------------------------------------------------------------------------
def build_panel(d: pd.DataFrame, codes: np.ndarray, dates: np.ndarray):
    sub = d[d["code"].isin(set(codes.tolist()))].copy()
    i = np.searchsorted(codes, sub["code"].to_numpy())
    j = np.searchsorted(dates, sub["date"].to_numpy())

    n_s, n_d = len(codes), len(dates)
    fields = {}
    for name in ("Dretwd", "turnover", "amount", "mv", "volume"):
        arr = np.full((n_s, n_d), np.nan, dtype=np.float64)
        arr[i, j] = sub[name].to_numpy()
        fields[name] = arr

    flags = np.full((n_s, n_d), FLAG_MISS, dtype=np.uint8)
    st = sub["status"].to_numpy()
    flags[i, j] = np.where(st == 3, FLAG_SST, np.where(st == 2, FLAG_ST, np.uint8(0)))
    return fields, flags


def quantize(fields: dict, flags: np.ndarray):
    ret = fields["Dretwd"]
    ret_q = np.where(np.isnan(ret), RET_MISS, np.clip(np.round(ret * 10000.0), -32767, 32767)).astype(np.int16)

    turn = fields["turnover"]
    turn_q = np.where(np.isnan(turn), U16_MISS, np.clip(np.round(turn * 100.0), 0, 65534)).astype(np.uint16)

    def log_q(a: np.ndarray) -> np.ndarray:
        v = np.log10(np.maximum(a, 1.0)) * 1000.0
        q = np.clip(np.round(v), 0, 65534)
        return np.where(np.isnan(a), U16_MISS, q).astype(np.uint16)

    return {
        "ret": ret_q,
        "turnover": turn_q,
        "amount": log_q(fields["amount"]),
        "mv": log_q(fields["mv"]),
        "volume": log_q(fields["volume"]),
        "flags": flags.astype(np.uint8),
    }


def encode_binary(codes: np.ndarray, dates: np.ndarray, q: dict) -> bytes:
    n_s, n_d = len(codes), len(dates)
    head = bytearray()
    head += MAGIC
    head += struct.pack("<HHHH", VERSION, n_s, n_d, 0)
    head += codes.astype("<u4").tobytes()
    head += dates.astype("<u4").tobytes()
    body = bytearray(head)
    for key in ("ret", "turnover", "amount", "mv", "volume"):
        body += q[key].astype("<i2" if key == "ret" else "<u2").tobytes()
    body += q["flags"].tobytes()
    return bytes(body)


def crc_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def fmt_date(d: int) -> str:
    return f"{d // 10000:04d}-{d // 100 % 100:02d}-{d % 100:02d}"


# --------------------------------------------------------------------------
# 报告
# --------------------------------------------------------------------------
def pct(a: np.ndarray) -> float:
    return float(np.nanmean(a) * 100.0)


def quality_markdown(ctx: dict) -> str:
    c = ctx
    lines = [
        "# 数据质量报告 · FinLab Quant Studio",
        "",
        f"生成时间：{c['built_at']}　｜　数据源：CSMAR `TRD_Dalyr`",
        "",
        "## 1. 源数据与过滤",
        "",
        "| 项 | 数值 |",
        "|---|---:|",
        f"| 源记录（7 个日行情文件） | {c['source_rows']:,} |",
        f"| 剔除 B 股 / 北交所后 | {c['a_share_rows']:,} |",
        f"| 证券数（2020-2025） | {c['stocks']:,} |",
        f"| 日期范围 | {fmt_date(c['date_min'])} ~ {fmt_date(c['date_max'])} |",
        f"| 交易日数 | {c['calendar_days']} |",
        f"| 负价 / 零价 | {c['negative_or_zero_price']} |",
        f"| 零成交量记录 | {c['zero_volume_rows']}（停牌为缺行） |",
        "",
        "## 2. 选样",
        "",
        f"- 基准日：{c['sel_date']}（回测起点 2021-07-01 前最后一个交易日）",
        f"- 规则：总市值前 {c['top_n']} + 其余按行业轮转随机 {c['random_n']}（seed={c['seed']}）",
        f"- 样本：**{c['panel_stocks']} 只**，行业 {c['panel_industries']} 个，板块分布 {c['panel_boards']}",
        "",
        "## 3. 面板",
        "",
        "| 项 | 数值 |",
        "|---|---:|",
        f"| 维度 | {c['panel_stocks']} 只 × {c['panel_days']} 天 |",
        f"| 单元数 | {c['panel_cells']:,} |",
        f"| 有行情单元 | {c['panel_present']:,}（{c['panel_coverage']:.2f}%） |",
        f"| 缺失单元 | {c['panel_missing']:,}（{c['panel_missing_pct']:.2f}%） |",
        f"| ST / *ST 单元 | {c['st_cells']:,}（{c['st_pct']:.2f}%） |",
        f"| 已退市样本 | {c['delisted']} 只（保留至最后交易日） |",
        f"| 单日收益范围 | {c['ret_min']:.2%} ~ {c['ret_max']:.2%} |",
        f"| 换手率中位数 | {c['turnover_median']:.2f}% |",
        f"| 总市值中位数 | {c['mv_median']:.1f} 亿元 |",
        "",
        "### 分年度覆盖率",
        "",
        "| 年份 | 交易日 | 覆盖率 |",
        "|---|---:|---:|",
    ]
    for year, v in c["per_year"].items():
        lines.append(f"| {year} | {v['days']} | {v['coverage'] * 100:.2f}% |")
    lines += [
        "",
        "## 4. 文件",
        "",
        "| 文件 | 大小 | SHA-256（前 16 位） |",
        "|---|---:|---|",
        f"| panel.bin.gz | {c['gz_bytes'] / 1048576:.2f} MB | `{c['gz_sha'][:16]}` |",
        f"| panel.bin（未压缩） | {c['raw_bytes'] / 1048576:.2f} MB | `{c['raw_sha'][:16]}` |",
        "",
        "## 5. 已知限制",
        "",
        "- 无 OHLC：仅支持收盘价决策与收盘/次日收盘成交；ATR、KDJ、影线、日内策略不可用。",
        "- 无财务报表：价值、质量、成长类因子不在可计算集合内（以 `knowledge` 条目展示）。",
        "- 无指数行情：基准由样本池总市值加权自建，不代表真实沪深 300。",
        "- 无分红明细：使用 Dretwd 全收益近似，假设分红再投资。",
        "- 样本为 2021-06-30 市值分层抽样，存在轻微选择偏差，不构成全市场结论。",
        "- 停牌日以缺行表示；回测中按最后收盘价估值、禁止成交。",
    ]
    return "\n".join(lines) + "\n"


# --------------------------------------------------------------------------
def main() -> None:
    root = Path(__file__).resolve().parents[1]
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--csv-dir",
        default=os.environ.get("CSMAR_DIR", "data/csmar_csv"),
        help="CSMAR CSV 目录；也可用环境变量 CSMAR_DIR 指定",
    )
    ap.add_argument("--out", default=str(root / "public" / "data"))
    ap.add_argument("--docs", default=str(root / "data"))
    ap.add_argument("--stocks-top", type=int, default=300)
    ap.add_argument("--stocks-random", type=int, default=100)
    ap.add_argument("--seed", type=int, default=20211206)
    ap.add_argument("--backtest-start", default="2021-07-01")
    args = ap.parse_args()

    t0 = time.time()
    csv_dir = Path(args.csv_dir)
    out_dir, docs_dir = Path(args.out), Path(args.docs)
    out_dir.mkdir(parents=True, exist_ok=True)
    docs_dir.mkdir(parents=True, exist_ok=True)

    log("读取日行情 ...")
    d, stats = load_daily(csv_dir)
    dates = load_calendar(csv_dir)
    latest, snap_2021, info_meta = load_company_info(csv_dir)
    log(f"A 股记录 {stats['a_share_rows']:,} / {stats['stocks']:,} 只 / {len(dates)} 个交易日")

    log("选样 ...")
    codes, chosen = select_universe(
        d, dates, latest, snap_2021, args.stocks_top, args.stocks_random, args.seed
    )
    log(f"样本 {len(codes)} 只（top {args.stocks_top} + random {args.stocks_random}）")

    log("构建面板 ...")
    fields, flags = build_panel(d, codes, dates)
    q = quantize(fields, flags)

    log("编码二进制 ...")
    raw = encode_binary(codes, dates, q)
    gz = gzip.compress(raw, compresslevel=9, mtime=0)
    (out_dir / "panel.bin.gz").write_bytes(gz)
    (docs_dir / "panel.bin").write_bytes(raw)

    # 元信息
    sub = d[d["code"].isin(set(codes.tolist()))]
    subset_rows = int(len(sub))
    assert subset_rows == int(np.isfinite(fields["Dretwd"]).sum()), "面板映射丢失记录"
    first_last = sub.groupby("code")["date"].agg(["min", "max"])
    close0 = (
        sub.dropna(subset=["Clsprc"]).groupby("code").first()["Clsprc"].to_dict()
    )
    mv_sel = chosen.set_index("code")["Dsmvtll"].to_dict()
    top_codes = set(chosen.loc[chosen["selected"] == "top", "code"])
    universe = []
    for code in codes.tolist():
        ind = snap_2021["IndustryName"].get(code) or latest["IndustryName"].get(code) or "未分类"
        row = latest.loc[code] if code in latest.index else None
        universe.append(
            {
                "code": f"{code:06d}",
                "name": (row["ShortName"] if row is not None else "") or f"{code:06d}",
                "industry": ind,
                "board": BOARD_NAMES.get(int(sub.loc[sub["code"] == code, "board"].iloc[0]), "其他"),
                "firstDate": int(first_last.loc[code, "min"]),
                "lastDate": int(first_last.loc[code, "max"]),
                "close0": round(float(close0.get(code, 0.0)), 4),
                "mv2021": round(float(mv_sel.get(code, 0.0)) / 1e5, 2),
                "selected": ("top" if code in top_codes else "random"),
            }
        )

    (out_dir / "universe.json").write_text(
        json.dumps(
            {
                "meta": {
                    "stocks": len(universe),
                    "selectionDate": int(dates[dates <= 20210630].max()),
                    "backtestStart": args.backtest_start,
                    "rule": f"top {args.stocks_top} by total MV + {args.stocks_random} stratified random (seed {args.seed})",
                },
                "stocks": universe,
            },
            ensure_ascii=False,
            indent=1,
        ),
        encoding="utf-8",
    )
    (out_dir / "calendar.json").write_text(
        json.dumps({"count": int(len(dates)), "dates": [int(x) for x in dates]}),
        encoding="utf-8",
    )

    present = int(np.isfinite(fields["Dretwd"]).sum())
    cells = int(q["ret"].size)
    st_cells = int(((q["flags"] == FLAG_ST) | (q["flags"] == FLAG_SST)).sum())
    ret_valid = fields["Dretwd"][np.isfinite(fields["Dretwd"])]
    turn_valid = fields["turnover"][np.isfinite(fields["turnover"])]
    mv_valid = fields["mv"][np.isfinite(fields["mv"])]
    delisted = int(
        sum(1 for u in universe if u["lastDate"] < int(dates.max()))
    )
    years = (dates // 10000).astype(int)
    per_year = {
        str(y): {
            "days": int((years == y).sum()),
            "coverage": round(float(np.isfinite(fields["Dretwd"][:, years == y]).mean()), 4),
        }
        for y in sorted(set(years.tolist()))
    }

    built_at = time.strftime("%Y-%m-%d %H:%M:%S")
    manifest = {
        "builtAt": built_at,
        "format": {"magic": "FLPQ", "version": VERSION, "fields": ["ret", "turnover", "amount", "mv", "volume", "flags"]},
        "source": {
            "dataset": "CSMAR TRD_Dalyr",
            "dir": csv_dir.name,
            "files": stats["source_files"],
            "rows": stats["source_rows"],
            "rowsAfterFilter": stats["a_share_rows"],
            "stocks": stats["stocks"],
        },
        "filters": {
            "boards": ["1 沪主板", "4 深主板", "16 创业板", "32 科创板"],
            "excluded": ["B 股 (2/8)", "北交所 (64)"],
            "backtestStart": args.backtest_start,
        },
        "selection": {
            "date": int(dates[dates <= 20210630].max()),
            "top": args.stocks_top,
            "random": args.stocks_random,
            "seed": args.seed,
        },
        "panel": {
            "stocks": int(len(codes)),
            "days": int(len(dates)),
            "cells": cells,
            "present": present,
            "subsetRows": subset_rows,
            "coverage": round(present / cells, 4),
            "perYear": per_year,
            "dateFrom": int(dates.min()),
            "dateTo": int(dates.max()),
            "rawBytes": len(raw),
            "gzBytes": len(gz),
            "rawSha256": crc_sha256(raw),
            "gzSha256": crc_sha256(gz),
        },
    }
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8"
    )

    report = quality_markdown(
        {
            **stats,
            "built_at": built_at,
            "calendar_days": int(len(dates)),
            "sel_date": int(dates[dates <= 20210630].max()),
            "top_n": args.stocks_top,
            "random_n": args.stocks_random,
            "seed": args.seed,
            "panel_stocks": int(len(codes)),
            "panel_days": int(len(dates)),
            "panel_cells": cells,
            "panel_present": present,
            "panel_coverage": present / cells * 100,
            "panel_missing": cells - present,
            "panel_missing_pct": (cells - present) / cells * 100,
            "panel_industries": len({u["industry"] for u in universe}),
            "panel_boards": {b: sum(1 for u in universe if u["board"] == b) for b in set(u["board"] for u in universe)},
            "st_cells": st_cells,
            "st_pct": st_cells / cells * 100,
            "delisted": delisted,
            "ret_min": float(np.nanmin(ret_valid)),
            "ret_max": float(np.nanmax(ret_valid)),
            "turnover_median": float(np.nanmedian(turn_valid)),
            "mv_median": float(np.nanmedian(mv_valid)) / 1e8,
            "per_year": per_year,
            "raw_bytes": len(raw),
            "gz_bytes": len(gz),
            "raw_sha": crc_sha256(raw),
            "gz_sha": crc_sha256(gz),
        }
    )
    (docs_dir / "quality-report.md").write_text(report, encoding="utf-8")
    (docs_dir / "dataset-summary.json").write_text(
        json.dumps({**stats, **info_meta, "panel": manifest["panel"]}, ensure_ascii=False, indent=1),
        encoding="utf-8",
    )

    log(f"完成：panel {len(codes)}×{len(dates)}，{len(gz)/1048576:.2f} MB gz，用时 {time.time()-t0:.1f}s")
    print(json.dumps(manifest["panel"], ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
