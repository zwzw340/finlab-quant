// 在页面里执行一段 JS 并打印结果：node scripts/run_js.mjs <url> <jsFile> [waitMs]
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const EDGE = process.env.EDGE_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const url = process.argv[2];
const code = readFileSync(process.argv[3], 'utf8');
const waitMs = Number(process.argv[4] ?? 5000);
const port = 9345;
const profile = `${process.env.TEMP ?? '.'}/edge-js-${Date.now()}`;

const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1440,1100', url], { stdio: 'ignore' });
try {
  await sleep(3000);
  const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
  const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1')) ?? list[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  const send = (method, params = {}) => new Promise((res) => { pending.set(++id, res); ws.send(JSON.stringify({ id, method, params })); });
  await send('Runtime.enable');
  await sleep(waitMs);
  const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) console.log('EXCEPTION', JSON.stringify(r.result.exceptionDetails).slice(0, 800));
  else console.log(JSON.stringify(r.result?.result?.value ?? null));
} finally {
  try { proc.kill(); } catch { /* ignore */ }
}
