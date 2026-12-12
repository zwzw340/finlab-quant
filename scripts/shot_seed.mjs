// 预置 localStorage 后截图：node scripts/shot_seed.mjs <base> <out> <hash> <key> <jsonValue> [waitMs]
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const EDGE = process.env.EDGE_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const base = (process.argv[2] ?? 'http://127.0.0.1:5173/').replace(/\/$/, '');
const out = process.argv[3];
const hash = process.argv[4] ?? '#/factors';
const key = process.argv[5] ?? 'finlab.user.content.v1';
const valueArg = process.argv[6] ?? '{}';
const value = valueArg.startsWith('@') ? readFileSync(valueArg.slice(1), 'utf8') : valueArg;
const waitMs = Number(process.argv[7] ?? 15000);
const port = 9341;
const profile = `${process.env.TEMP ?? '.'}/edge-seed-${Date.now()}`;

const proc = spawn(
  EDGE,
  ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1440,1200', `${base}/`],
  { stdio: 'ignore' },
);

const errors = [];
try {
  await sleep(2500);
  const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
  const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1')) ?? list[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params?.exceptionDetails?.exception?.description ?? 'exception');
  };
  const send = (method, params = {}) => new Promise((res) => { pending.set(++id, res); ws.send(JSON.stringify({ id, method, params })); });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Runtime.evaluate', {
    expression: `localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(value)})`,
  });
  await send('Page.navigate', { url: `${base}/?seeded=${Date.now()}${hash}` });
  await sleep(waitMs);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
  console.log(`saved ${out}; exceptions: ${errors.length}`);
  if (errors.length) console.log(errors.slice(0, 3).join('\n'));
} finally {
  try { proc.kill(); } catch { /* ignore */ }
}
