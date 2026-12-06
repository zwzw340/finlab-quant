// 用 CDP 打开页面、等待运行完成，再优雅关闭浏览器，确保 localStorage 落盘。
// 用法：node scripts/warm_profile.mjs <profileDir> <url> [waitMs]
import { spawn } from 'node:child_process';

const EDGE = process.env.EDGE_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const profile = process.argv[2];
const url = process.argv[3];
const waitMs = Number(process.argv[4] ?? 20000);
const port = 9333;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const proc = spawn(
  EDGE,
  ['--headless=new', '--disable-gpu', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'],
  { stdio: 'ignore' },
);

try {
  await sleep(2000);
  const version = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json());
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const send = (method, params = {}) => ws.send(JSON.stringify({ id: ++id, method, params }));
  send('Target.createTarget', { url });
  await sleep(waitMs);
  send('Browser.close');
  await sleep(1500);
} finally {
  try {
    proc.kill();
  } catch {
    /* ignore */
  }
}
console.log('done');
