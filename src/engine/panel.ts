/**
 * FinLab 面板解码器
 *
 * 对应 scripts/prepare_data.py 输出的 panel.bin(.gz)，格式见 docs/data-dictionary.md。
 * 所有多字节整数均为小端序。
 */

export const PANEL_MAGIC = 'FLPQ';
export const PANEL_VERSION = 1;

export const RET_MISS = -32768;
export const U16_MISS = 65535;
export const FLAG_MISS = 255;

export type TradeStatus = 'normal' | 'ST' | '*ST' | 'missing';

export interface Panel {
  nStocks: number;
  nDays: number;
  codes: Uint32Array;
  dates: Uint32Array;
  codeStrings: string[];
  stockIndex: Map<string, number>;
  dateIndex: Map<number, number>;
  /** 日收益率，单位 bp（0.01%），缺失 -32768 */
  retBp: Int16Array;
  /** 换手率，单位 bp，缺失 65535 */
  turnoverBp: Uint16Array;
  /** log10(成交额/元) × 1000 */
  amountQ: Uint16Array;
  /** log10(总市值/元) × 1000 */
  mvQ: Uint16Array;
  /** log10(成交量/股) × 1000 */
  volumeQ: Uint16Array;
  flags: Uint8Array;
}

function need(cond: boolean, msg: string): asserts cond {
  if (!cond) throw new Error(`[panel] ${msg}`);
}

/** 保证 TypedArray 的对齐要求：必要时复制一段。 */
function view<T extends Int16Array | Uint16Array | Uint32Array | Uint8Array>(
  Ctor: new (buf: ArrayBuffer, off: number, len: number) => T,
  buffer: ArrayBuffer,
  offset: number,
  length: number,
  bytesPer: number,
): T {
  if (offset % bytesPer === 0) return new Ctor(buffer, offset, length);
  return new Ctor(buffer.slice(offset, offset + length * bytesPer), 0, length);
}

export function decodePanel(buffer: ArrayBuffer): Panel {
  need(buffer.byteLength >= 12, '文件过短');
  const magic = new Uint8Array(buffer, 0, 4);
  need(
    String.fromCharCode(...magic) === PANEL_MAGIC,
    `magic 不匹配：${String.fromCharCode(...magic)}`,
  );
  const head = new DataView(buffer, 4, 8);
  const version = head.getUint16(0, true);
  need(version === PANEL_VERSION, `版本不支持：${version}`);
  const nStocks = head.getUint16(2, true);
  const nDays = head.getUint16(4, true);

  const cells = nStocks * nDays;
  let off = 12;
  const codes = view(Uint32Array, buffer, off, nStocks, 4);
  off += nStocks * 4;
  const dates = view(Uint32Array, buffer, off, nDays, 4);
  off += nDays * 4;

  const retBp = view(Int16Array, buffer, off, cells, 2);
  off += cells * 2;
  const turnoverBp = view(Uint16Array, buffer, off, cells, 2);
  off += cells * 2;
  const amountQ = view(Uint16Array, buffer, off, cells, 2);
  off += cells * 2;
  const mvQ = view(Uint16Array, buffer, off, cells, 2);
  off += cells * 2;
  const volumeQ = view(Uint16Array, buffer, off, cells, 2);
  off += cells * 2;
  const flags = view(Uint8Array, buffer, off, cells, 1);
  off += cells;

  need(off === buffer.byteLength, `长度不匹配：解析 ${off}，实际 ${buffer.byteLength}`);

  const codeStrings = Array.from(codes, (c) => String(c).padStart(6, '0'));
  const stockIndex = new Map(codeStrings.map((c, i) => [c, i]));
  const dateIndex = new Map<number, number>();
  for (let j = 0; j < nDays; j++) dateIndex.set(dates[j], j);

  return {
    nStocks,
    nDays,
    codes,
    dates,
    codeStrings,
    stockIndex,
    dateIndex,
    retBp,
    turnoverBp,
    amountQ,
    mvQ,
    volumeQ,
    flags,
  };
}

/** 浏览器端：fetch gz → DecompressionStream → decode */
let cachedPanel: Panel | null = null;

export async function getPanel(baseUrl = import.meta.env.BASE_URL): Promise<Panel> {
  if (cachedPanel) return cachedPanel;
  cachedPanel = await loadPanel(baseUrl);
  return cachedPanel;
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export async function loadPanel(baseUrl = import.meta.env.BASE_URL): Promise<Panel> {
  const dev = import.meta.env.DEV;
  // 开发服务器以 base64 JSON 返回面板（见 vite.config.ts 的 panelDevPlugin），
  // 避免下载管理器把 .gz 当文件拦截；生产环境仍加载 panel.bin.gz。
  const url = `${baseUrl.replace(/\/$/, '')}/data/panel${dev ? '' : '.bin.gz'}`;
  if (dev) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`面板加载失败：HTTP ${res.status} ${url}`);
    const payload = (await res.json()) as { gzip?: string };
    if (!payload.gzip) throw new Error(`面板数据不完整：${url}`);
    return decodePanel(await gunzip(base64ToArrayBuffer(payload.gzip)));
  }
  let res: Response;
  try {
    res = await fetch(url);
  } catch (e) {
    throw new Error(`面板请求失败：${url}（${e instanceof Error ? e.message : String(e)}）`);
  }
  if (!res.ok) throw new Error(`面板加载失败：HTTP ${res.status} ${url}`);
  const buf = await res.arrayBuffer();
  let raw: ArrayBuffer;
  // 个别静态服务器会给 .gz 加 Content-Encoding 并让浏览器透明解压，需要兼容两种形态。
  const alreadyDecoded = /gzip/i.test(res.headers.get('content-encoding') ?? '');
  if (alreadyDecoded) {
    raw = buf;
  } else {
    try {
      raw = await gunzip(buf);
    } catch {
      raw = buf;
    }
  }
  return decodePanel(raw);
}

async function gunzip(buf: ArrayBuffer): Promise<ArrayBuffer> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前浏览器不支持 DecompressionStream，请使用 Chrome 103+ / Edge / Firefox 113+');
  }
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

const cell = (p: Panel, i: number, j: number) => i * p.nDays + j;

export function present(p: Panel, i: number, j: number): boolean {
  return p.flags[cell(p, i, j)] !== FLAG_MISS;
}

/** 日收益率（小数），缺失返回 NaN */
export function ret(p: Panel, i: number, j: number): number {
  const q = p.retBp[cell(p, i, j)];
  return q === RET_MISS ? NaN : q / 10000;
}

/** 换手率（%），缺失返回 NaN */
export function turnoverPct(p: Panel, i: number, j: number): number {
  const q = p.turnoverBp[cell(p, i, j)];
  return q === U16_MISS ? NaN : q / 100;
}

const logDecode = (q: number): number => (q === U16_MISS ? NaN : Math.pow(10, q / 1000));

/** 成交额（元） */
export function amountYuan(p: Panel, i: number, j: number): number {
  return logDecode(p.amountQ[cell(p, i, j)]);
}

/** 总市值（元） */
export function mvYuan(p: Panel, i: number, j: number): number {
  return logDecode(p.mvQ[cell(p, i, j)]);
}

/** 成交量（股） */
export function volumeShares(p: Panel, i: number, j: number): number {
  return logDecode(p.volumeQ[cell(p, i, j)]);
}

export function statusOf(p: Panel, i: number, j: number): TradeStatus {
  const f = p.flags[cell(p, i, j)];
  if (f === FLAG_MISS) return 'missing';
  if (f === 1) return 'ST';
  if (f === 2) return '*ST';
  return 'normal';
}

/**
 * 复权收盘价序列：close0 × Π(1 + ret)。
 * 缺失日视为停牌（ret=0），价格沿用前值。
 */
export function adjCloseSeries(p: Panel, i: number, close0: number): Float64Array {
  const out = new Float64Array(p.nDays);
  let v = close0;
  for (let j = 0; j < p.nDays; j++) {
    const r = ret(p, i, j);
    if (!Number.isNaN(r)) v *= 1 + r;
    out[j] = v;
  }
  return out;
}
