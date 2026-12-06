/** 行优先矩阵：index = stock * nDays + day */
export interface Matrix {
  nS: number;
  nD: number;
  data: Float32Array;
}

export function createMatrix(nS: number, nD: number, fill = Number.NaN): Matrix {
  const data = new Float32Array(nS * nD);
  data.fill(fill);
  return { nS, nD, data };
}

export const at = (m: Matrix, i: number, j: number): number => m.data[i * m.nD + j];

export function setAt(m: Matrix, i: number, j: number, v: number): void {
  m.data[i * m.nD + j] = v;
}

export function isFiniteAt(m: Matrix, i: number, j: number): boolean {
  return Number.isFinite(m.data[i * m.nD + j]);
}

/** 元素级二元运算，任一操作数非有限则结果为 NaN */
export function binary(a: Matrix, b: Matrix, fn: (x: number, y: number) => number): Matrix {
  if (a.nS !== b.nS || a.nD !== b.nD) throw new Error('矩阵维度不一致');
  const out = createMatrix(a.nS, a.nD);
  for (let k = 0; k < a.data.length; k++) {
    const x = a.data[k];
    const y = b.data[k];
    out.data[k] = Number.isFinite(x) && Number.isFinite(y) ? fn(x, y) : Number.NaN;
  }
  return out;
}

export function unary(a: Matrix, fn: (x: number) => number): Matrix {
  const out = createMatrix(a.nS, a.nD);
  for (let k = 0; k < a.data.length; k++) {
    const x = a.data[k];
    out.data[k] = Number.isFinite(x) ? fn(x) : Number.NaN;
  }
  return out;
}

/** 对每个股票做长度为 n 的滚动窗口；窗口内任一值非有限则输出 NaN */
export function rolling(
  m: Matrix,
  n: number,
  reduce: (buf: Float32Array, off: number) => number,
): Matrix {
  const out = createMatrix(m.nS, m.nD);
  const buf = new Float32Array(n);
  for (let i = 0; i < m.nS; i++) {
    const base = i * m.nD;
    for (let j = n - 1; j < m.nD; j++) {
      let ok = true;
      for (let k = 0; k < n; k++) {
        const v = m.data[base + j - n + 1 + k];
        if (!Number.isFinite(v)) {
          ok = false;
          break;
        }
        buf[k] = v;
      }
      out.data[base + j] = ok ? reduce(buf, 0) : Number.NaN;
    }
  }
  return out;
}
