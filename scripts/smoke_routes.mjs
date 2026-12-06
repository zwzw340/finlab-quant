// 路由冒烟测试：逐页导航，检查渲染节点与控制台异常。
// 用法：node scripts/smoke_routes.mjs <baseUrl>
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const EDGE = process.env.EDGE_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const base = (process.argv[2] ?? 'http://127.0.0.1:4181/').replace(/\/$/, '');
const routes = [
  ['首页', '/#/', '把一句话'],
  ['智能体', '/#/agent', '把一句研究需求'],
  ['因子库', '/#/factors', 'FACTOR LIBRARY'],
  ['因子详情', '/#/factors/F085', '总波动率'],
  ['策略库', '/#/strategies', 'STRATEGY LIBRARY'],
  ['策略详情', '/#/strategies/S006', '低波动策略'],
  ['回测中心', '/#/backtest', 'BACKTEST ENGINE'],
  ['运行历史', '/#/runs', 'RUN HISTORY'],
  ['设计说明', '/#/design', 'SYSTEM DESIGN'],
  ['404', '/#/no-such-page', '页面不存在'],
];
const port = 9335;
const profile = `${process.env.TEMP ?? '.'}/edge-smoke-${Date.now()}`;

const proc = spawn(
  EDGE,
  [
    '--headless=new',
    '--disable-gpu',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--window-size=1280,900',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const results = [];
try {
  await sleep(2500);
  const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
  const page = list.find((t) => t.type === 'page') ?? list[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let id = 0;
  const pending = new Map();
  let exceptions = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      exceptions.push(msg.params?.exceptionDetails?.exception?.description ?? 'exception');
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      pending.set(++id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send('Runtime.enable');
  await send('Page.enable');

  for (const [name, path, marker] of routes) {
    exceptions = [];
    await send('Page.navigate', { url: base + path });
    await sleep(name === '智能体' ? 4000 : 2500);
    const evalRes = await send('Runtime.evaluate', {
      expression: `(() => ({
        nodes: document.getElementById('root')?.children.length ?? 0,
        hash: location.hash,
        text: (document.querySelector('main')?.innerText || document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 100),
        hasMarker: (document.querySelector('main')?.innerText || '').includes(${JSON.stringify(marker)}),
        err: /加载失败|Something went wrong/.test(document.body.innerText || '')
      }))()`,
      returnByValue: true,
    });
    const v = evalRes.result?.result?.value ?? {};
    results.push({
      name,
      path,
      nodes: v.nodes,
      hash: v.hash,
      marker: v.hasMarker,
      errorText: v.err,
      exceptions: exceptions.length,
      text: v.text,
    });
    console.log(
      `${name.padEnd(6)} hash=${String(v.hash).padEnd(18)} marker=${v.hasMarker ? 'Y' : 'N'} errors=${exceptions.length} ${v.text.slice(0, 60)}`,
    );
  }
} finally {
  try {
    proc.kill();
  } catch {
    /* ignore */
  }
}

const failed = results.filter((r) => r.nodes === 0 || r.exceptions > 0 || !r.marker);
console.log(`\n${results.length - failed.length}/${results.length} routes OK`);
process.exit(failed.length ? 1 : 0);
