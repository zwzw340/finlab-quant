// 预置 BYOK 配置并截图智能体链路：node scripts/shot_byok.mjs <baseUrl> <out.png> [query]
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const EDGE = process.env.EDGE_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const base = (process.argv[2] ?? 'http://127.0.0.1:4181/').replace(/\/$/, '');
const out = process.argv[3];
const query = process.argv[4] ?? '给样本池做一个 60 日低波动因子，看看最近半年的 IC';
const llmBase = process.env.MOCK_LLM ?? 'http://127.0.0.1:4190/v1';
const port = 9336;
const profile = `${process.env.TEMP ?? '.'}/edge-byok-${Date.now()}`;

const proc = spawn(
  EDGE,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--window-size=1440,1200',
    `${base}/`,
  ],
  { stdio: 'ignore' },
);

const errors = [];
try {
  await sleep(2500);
  const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
  const page = list.find((t) => t.type === 'page' && t.url.includes('127.0.0.1')) ?? list[0];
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
      errors.push(msg.params?.exceptionDetails?.exception?.description ?? 'exception');
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      pending.set(++id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send('Runtime.enable');
  await send('Page.enable');

  const config = {
    enabled: true,
    baseUrl: llmBase,
    apiKey: 'mock-key',
    model: 'mock-model',
    commentary: true,
    persist: true,
  };
  await send('Runtime.evaluate', {
    expression: `localStorage.setItem('finlab.agent.llm.v1', ${JSON.stringify(JSON.stringify(config))})`,
  });

  await send('Page.navigate', { url: `${base}/#/agent?q=${encodeURIComponent(query)}` });
  await sleep(12000);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
  console.log(`saved ${out}; js exceptions: ${errors.length}`);
  if (errors.length) console.log(errors.slice(0, 3).join('\n'));
} finally {
  try {
    proc.kill();
  } catch {
    /* ignore */
  }
}
