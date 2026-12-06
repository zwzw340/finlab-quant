import { describe, expect, it } from 'vitest';
import { evaluateAst, parseExpression } from './expr';
import { createMatrix } from './matrix';
import { pearson, spearman } from './analysis';
import type { Series } from './series';

function seriesFromClose(rows: number[][]): Series {
  const nS = rows.length;
  const nD = rows[0].length;
  const close = createMatrix(nS, nD);
  const ret = createMatrix(nS, nD);
  for (let i = 0; i < nS; i++) {
    for (let j = 0; j < nD; j++) {
      close.data[i * nD + j] = rows[i][j];
      ret.data[i * nD + j] = j === 0 ? 0 : rows[i][j] / rows[i][j - 1] - 1;
    }
  }
  return {
    nS,
    nD,
    close,
    ret,
    turnover: createMatrix(nS, nD, 0),
    amount: createMatrix(nS, nD, 1),
    mv: createMatrix(nS, nD, 1),
    volume: createMatrix(nS, nD, 1),
    market: createMatrix(nS, nD, 0),
    st: new Uint8Array(nS * nD),
    listed: new Uint8Array(nS * nD).fill(1),
    first: new Int32Array(nS).fill(0),
    last: new Int32Array(nS).fill(nD - 1),
  };
}

const at = (m: { nD: number; data: Float32Array }, i: number, j: number) => m.data[i * m.nD + j];

function evalExpr(expr: string, s: Series) {
  return evaluateAst(parseExpression(expr), { series: s });
}

describe('表达式解析', () => {
  it('运算符优先级', () => {
    expect(at(evalExpr('1 + 2 * 3', seriesFromClose([[1]])), 0, 0)).toBe(7);
    expect(at(evalExpr('(1 + 2) * 3', seriesFromClose([[1]])), 0, 0)).toBe(9);
  });

  it('幂运算右结合', () => {
    expect(at(evalExpr('2 ^ 3 ^ 2', seriesFromClose([[1]])), 0, 0)).toBe(512);
  });

  it('非法表达式抛出可读错误', () => {
    expect(() => parseExpression('MEAN(CLOSE,)')).toThrow();
    expect(() => parseExpression('CLOSE +')).toThrow();
    expect(() => evalExpr('FOO(CLOSE)', seriesFromClose([[1]]))).toThrow();
  });
});

describe('时序函数', () => {
  const s = seriesFromClose([
    [10, 20, 30, 40],
    [5, 15, 25, 35],
  ]);

  it('MEAN / STDDEV / DELAY / RETURNS', () => {
    const mean = evalExpr('MEAN(CLOSE, 2)', s);
    expect(at(mean, 0, 0)).toBeNaN();
    expect(at(mean, 0, 1)).toBeCloseTo(15);
    expect(at(mean, 0, 2)).toBeCloseTo(25);

    const sd = evalExpr('STDDEV(CLOSE, 2)', s);
    expect(at(sd, 0, 1)).toBeCloseTo(5);

    const delay = evalExpr('DELAY(CLOSE, 1)', s);
    expect(at(delay, 0, 0)).toBeNaN();
    expect(at(delay, 0, 1)).toBe(10);

    const r = evalExpr('RETURNS(CLOSE, 1)', s);
    expect(at(r, 0, 1)).toBeCloseTo(1);
    expect(at(r, 0, 2)).toBeCloseTo(0.5);
  });

  it('TS_MAX / TS_MIN / COUNT / TS_RANK', () => {
    expect(at(evalExpr('TS_MAX(CLOSE, 2)', s), 0, 2)).toBe(30);
    expect(at(evalExpr('TS_MIN(CLOSE, 2)', s), 0, 2)).toBe(20);
    expect(at(evalExpr('COUNT(CLOSE > 15, 2)', s), 0, 1)).toBe(1);
    expect(at(evalExpr('TS_RANK(CLOSE, 3)', s), 0, 2)).toBeCloseTo(1);
  });

  it('窗口不足时输出 NaN', () => {
    const sd = evalExpr('STDDEV(CLOSE, 3)', s);
    expect(at(sd, 0, 1)).toBeNaN();
    expect(at(sd, 0, 2)).toBeCloseTo(Math.sqrt(200 / 3));
  });
});

describe('截面函数', () => {
  it('RANK 按日排序', () => {
    const s = seriesFromClose([
      [10, 10],
      [20, 5],
      [30, 30],
    ]);
    const r = evalExpr('RANK(CLOSE)', s);
    expect(at(r, 0, 0)).toBe(0);
    expect(at(r, 1, 0)).toBe(0.5);
    expect(at(r, 2, 0)).toBe(1);
    expect(at(r, 0, 1)).toBeCloseTo(0.5);
  });

  it('ZSCORE 均值近似 0', () => {
    const s = seriesFromClose([
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
    const z = evalExpr('ZSCORE(CLOSE)', s);
    const sum = at(z, 0, 0) + at(z, 1, 0) + at(z, 2, 0);
    expect(sum).toBeCloseTo(0);
  });
});

describe('统计工具', () => {
  it('pearson / spearman', () => {
    expect(pearson([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
    expect(spearman([1, 2, 3], [10, 20, 30])).toBeCloseTo(1);
    expect(spearman([3, 2, 1], [1, 2, 3])).toBeCloseTo(-1);
  });

  it('处理并列秩', () => {
    expect(spearman([1, 2, 2, 3], [1, 2, 3, 4])).toBeGreaterThan(0.9);
  });
});
