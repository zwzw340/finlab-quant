// 以移动端视口截图并收集 JS 异常：node scripts/shot_mobile.mjs <url> <out.png> [width] [height]
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const EDGE = process.env.EDGE_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const url = process.argv[2];
const out = process.argv[3];
const width = Number(process.argv[4] ?? 390);
const height = Number(process.argv[5] ?? 844);
const port = 9334;
const profile = `${process.env.TEMP ?? '.'}/edge-mobile-${Date.now()}`;

const proc = spawn(
  EDGE,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--window-size=900,1000',
    url,
  ],
  { stdio: 'ignore' },
);

const errors = [];
try {
  await sleep(2500);
  const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
  const page =
    list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1')) ??
    list.find((t) => t.type === 'page') ??
    list[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params?.exceptionDetails?.text ?? 'exception');
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      pending.set(++id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await send('Page.reload', { ignoreCache: false });
  await sleep(6000);

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
  console.log(`saved ${out} (${width}x${height})`);
  console.log(`js exceptions: ${errors.length}`);
  if (errors.length) console.log(errors.slice(0, 5).join('\n'));
} finally {
  try {
    proc.kill();
  } catch {
    /* ignore */
  }
}
