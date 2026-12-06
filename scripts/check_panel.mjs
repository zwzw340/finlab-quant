// 面板文件自检：node scripts/check_panel.mjs
// 只做结构校验与抽样打印，不依赖 TypeScript 运行时。
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const file = process.argv[2] ?? 'public/data/panel.bin.gz';
const raw = gunzipSync(readFileSync(file));
const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);

const magic = String.fromCharCode(...new Uint8Array(buf, 0, 4));
if (magic !== 'FLPQ') throw new Error(`bad magic: ${magic}`);
const dv = new DataView(buf, 4, 8);
const version = dv.getUint16(0, true);
const nStocks = dv.getUint16(2, true);
const nDays = dv.getUint16(4, true);
if (version !== 1) throw new Error(`bad version: ${version}`);

let off = 12;
const codes = new Uint32Array(buf, off, nStocks);
off += nStocks * 4;
const dates = new Uint32Array(buf, off, nDays);
off += nDays * 4;
const cells = nStocks * nDays;
const ret = new Int16Array(buf, off, cells);
off += cells * 2;
const turnover = new Uint16Array(buf, off, cells);
off += cells * 2;
const amount = new Uint16Array(buf, off, cells);
off += cells * 2;
const mv = new Uint16Array(buf, off, cells);
off += cells * 2;
const volume = new Uint16Array(buf, off, cells);
off += cells * 2;
const flags = new Uint8Array(buf, off, cells);
off += cells;

if (off !== buf.byteLength) throw new Error(`length mismatch: ${off} != ${buf.byteLength}`);

const valid = ret.reduce((n, q) => n + (q !== -32768 ? 1 : 0), 0);
const flagCount = {};
for (const f of flags) flagCount[f] = (flagCount[f] ?? 0) + 1;

const i = 0; // codes 升序，第一只
const j = dates.indexOf(20210104);
const c = i * nDays + j;
const q = (arr) => (arr[c] === 65535 ? NaN : 10 ** (arr[c] / 1000));

console.log('magic      ', magic, 'version', version);
console.log('dimensions ', `${nStocks} × ${nDays}`, 'cells', cells.toLocaleString());
console.log('dates      ', dates[0], '→', dates[dates.length - 1]);
console.log('coverage   ', `${((valid / cells) * 100).toFixed(2)}%`, 'valid', valid.toLocaleString());
console.log('flags      ', flagCount);
console.log(
  `sample     ${String(codes[i]).padStart(6, '0')} @2021-01-04  ret=${(ret[c] / 10000).toFixed(4)}  ` +
    `turnover=${(turnover[c] / 100).toFixed(2)}%  amount=${(q(amount) / 1e8).toFixed(2)}亿  ` +
    `mv=${(q(mv) / 1e8).toFixed(1)}亿  vol=${(q(volume) / 1e6).toFixed(2)}百万股`,
);
console.log('OK');
