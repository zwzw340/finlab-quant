// 本地 OpenAI 兼容 mock，用于验证 BYOK 链路。
// 用法：node scripts/mock_llm.mjs [port]
import { createServer } from 'node:http';

const port = Number(process.argv[2] ?? 4190);

const INTENT = {
  action: 'analyze',
  category: '波动与风险',
  factorId: 'F085',
  keywords: ['低波', '波动率'],
  topN: 20,
  rebalanceDays: 5,
};

const COMMENTARY =
  '总波动率因子本期 Rank IC 为 0.0600、单调性 0.80，方向与低波溢价一致；但多空收益未计交易成本与融券费用，仍需组合回测确认。';

createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    res.writeHead(204).end();
    return;
  }
  if (req.method !== 'POST' || !req.url.includes('/chat/completions')) {
    res.writeHead(404).end(JSON.stringify({ error: 'not found' }));
    return;
  }

  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', () => {
    let body = {};
    try {
      body = JSON.parse(raw);
    } catch {
      /* ignore */
    }
    const system = String(body?.messages?.[0]?.content ?? '');
    const isIntent = system.includes('意图解析器');
    const content = isIntent ? JSON.stringify(INTENT) : COMMENTARY;
    setTimeout(() => {
      res.writeHead(200).end(
        JSON.stringify({
          id: 'mock',
          model: body?.model ?? 'mock',
          choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
        }),
      );
    }, 120);
  });
}).listen(port, '127.0.0.1', () => {
  console.log(`mock llm on http://127.0.0.1:${port}/v1`);
});
