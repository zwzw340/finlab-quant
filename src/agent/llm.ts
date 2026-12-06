/**
 * BYOK：使用者在浏览器里填入 OpenAI 兼容接口，直接调用模型。
 * Key 只存在本机 localStorage（可选不保存），请求直连服务商，不经过任何中间服务器。
 */
import type { Intent } from './nlu';

export interface LlmConfig {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  model: string;
  commentary: boolean;
  persist: boolean;
}

const STORE_KEY = 'finlab.agent.llm.v1';

export const DEFAULT_LLM: LlmConfig = {
  enabled: false,
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
  commentary: true,
  persist: true,
};

export function loadLlmConfig(): LlmConfig {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return { ...DEFAULT_LLM };
    const parsed = JSON.parse(raw) as Partial<LlmConfig>;
    return { ...DEFAULT_LLM, ...parsed };
  } catch {
    return { ...DEFAULT_LLM };
  }
}

export function saveLlmConfig(config: LlmConfig): void {
  try {
    if (!config.persist) {
      localStorage.removeItem(STORE_KEY);
      return;
    }
    localStorage.setItem(STORE_KEY, JSON.stringify(config));
  } catch {
    /* ignore quota */
  }
}

export function clearLlmConfig(): void {
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {
    /* ignore */
  }
}

export function endpointOf(baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  if (!base) throw new Error('Base URL 为空');
  return base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export async function chat(
  config: LlmConfig,
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number; json?: boolean; timeoutMs?: number } = {},
): Promise<string> {
  if (!config.apiKey.trim()) throw new Error('未填写 API Key');
  const url = endpointOf(config.baseUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.model.trim(),
        messages,
        temperature: opts.temperature ?? 0.2,
        max_tokens: opts.maxTokens ?? 600,
        ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`模型接口返回 ${res.status}：${text.slice(0, 240) || res.statusText}`);
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error('模型返回为空');
    return content;
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw new Error('模型请求超时（30s）');
    if (e instanceof TypeError) {
      throw new Error('网络请求失败：请检查 Base URL，或该服务商未允许浏览器直连（CORS）');
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export function parseJsonLoose(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('模型输出不是合法 JSON');
  }
}

/**
 * 清洗模型文本：去掉 HTML 标签、控制字符，以及 sandbox/file/data/blob 链接。
 * 模型偶尔会返回“下载报告”这类本地文件链接，浏览器可能把它当成下载入口。
 */
export function sanitizeModelText(input: string, limit = 4000): string {
  let text = input
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u0001-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    // 去掉 markdown 图片与链接外壳，只保留文字
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    // 保留链接文字，去掉危险协议
    .replace(/\[([^\]]*)\]\(\s*(?:sandbox|file|data|blob):[^)]*\)/gi, '$1')
    .replace(/(?:sandbox|file|data|blob):\/\/[^\s)"'<>]+/gi, '')
    .replace(/(?:sandbox|file|data|blob):[^\s)"'<>]+/gi, '')
    // 去掉 HTML 标签，避免任何可交互元素
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
  if (text.length > limit) text = `${text.slice(0, limit)}…`;
  return text;
}

const ACTIONS = ['find', 'analyze', 'backtest', 'explain', 'compare'] as const;
const CATEGORIES = [
  '规模与价值',
  '动量与反转',
  '质量与盈利',
  '投资与成长',
  '波动与风险',
  '流动性与交易',
  '技术价量',
  '分析师预期',
  '情绪与另类',
  '宏观与跨资产',
  '高频微观结构',
];

/** 校验并夹紧模型返回的字段，非法字段直接丢弃 */
export function normalizeIntent(raw: unknown): Partial<Intent> {
  if (!raw || typeof raw !== 'object') return {};
  const o = raw as Record<string, unknown>;
  const out: Partial<Intent> = {};
  if (typeof o.action === 'string' && (ACTIONS as readonly string[]).includes(o.action)) {
    out.action = o.action as Intent['action'];
  }
  if (typeof o.category === 'string' && CATEGORIES.includes(o.category)) {
    out.category = o.category;
  }
  if (typeof o.factorId === 'string' && /^F\d{3}$/i.test(o.factorId)) {
    out.factorId = o.factorId.toUpperCase();
  }
  if (Array.isArray(o.keywords)) {
    const kws = o.keywords
      .filter((x): x is string => typeof x === 'string')
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 8);
    if (kws.length) out.keywords = kws;
  }
  if (typeof o.topN === 'number' && Number.isFinite(o.topN)) {
    out.topN = Math.max(1, Math.min(400, Math.round(o.topN)));
  }
  if (typeof o.rebalanceDays === 'number' && Number.isFinite(o.rebalanceDays)) {
    out.rebalanceDays = Math.max(1, Math.min(250, Math.round(o.rebalanceDays)));
  }
  return out;
}

export function intentMessages(query: string): ChatMessage[] {
  return [
    {
      role: 'system',
      content:
        '你是股票量化研究平台的意图解析器。把用户需求解析为 JSON，只输出 JSON，不要解释。\n' +
        '字段：\n' +
        'action: find | analyze | backtest | explain | compare\n' +
        `category: ${CATEGORIES.join(' | ')} | null\n` +
        'factorId: 形如 F085 的因子编号，或 null\n' +
        'keywords: 2-6 个中文关键词的数组\n' +
        'topN: 整数 1-400（默认 20）\n' +
        'rebalanceDays: 整数 1-250（默认 20）\n' +
        '要求：用户提到“回测”就选 backtest，提到 IC/有效性就选 analyze，问定义就选 explain，其余检索选 find。',
    },
    { role: 'user', content: `需求：${query}` },
  ];
}

export function commentaryMessages(payload: {
  task: string;
  factorId: string;
  factorName: string;
  metrics: { label: string; value: string }[];
  expr?: string;
}): ChatMessage[] {
  return [
    {
      role: 'system',
      content:
        '你是量化研究员。基于给定的指标写 2-3 句中文解读：先给结论，再指出一个风险或局限。' +
        '只能使用给定数字，不得编造任何数字，不得给出投资建议。不要使用 Markdown。',
    },
    { role: 'user', content: JSON.stringify(payload) },
  ];
}

// ---------------------------------------------------------------------------
// 本地库没有可用条目时，让模型设计一个可执行的因子表达式

export interface FactorSpec {
  name: string;
  expr: string;
  direction: 1 | -1;
  rationale: string;
}

const VARIABLES = 'CLOSE RET TURNOVER AMOUNT MV VOLUME MARKET';
const FUNCTIONS =
  'DELAY RETURNS MEAN SUM STDDEV TS_MAX TS_MIN TS_RANK SKEW KURT COUNT EMA CORR COV RANK ZSCORE ABS LOG SIGN SQRT EXP MAX MIN POW';

export function factorGenMessages(query: string): ChatMessage[] {
  return [
    {
      role: 'system',
      content:
        '你是量化因子设计器。本地因子库没有可直接计算的条目，请基于给定的日频字段设计一个 A 股选股因子。\n' +
        `可用变量：${VARIABLES}\n` +
        `可用函数：${FUNCTIONS}\n` +
        '限制：只能使用上述变量与函数；只能做日频截面因子；不得使用未来数据；窗口取 5-252；' +
        '表达式不超过 200 字符；不要写赋值、代码块或注释。\n' +
        '只输出 JSON：{"name":"因子名","expr":"表达式","direction":"positive|negative","rationale":"一句话说明"}\n' +
        'direction=positive 表示因子值越高预期未来收益越高。',
    },
    { role: 'user', content: `需求：${query}` },
  ];
}

/** 校验模型给出的因子定义；不合法返回 null */
export function normalizeFactorSpec(raw: unknown): FactorSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const name = typeof o.name === 'string' ? sanitizeModelText(o.name, 24) : '';
  const expr = typeof o.expr === 'string' ? o.expr.trim() : '';
  const rationale = typeof o.rationale === 'string' ? sanitizeModelText(o.rationale, 140) : '';
  let direction: 1 | -1 | null = null;
  if (o.direction === 'positive' || o.direction === 1) direction = 1;
  if (o.direction === 'negative' || o.direction === -1) direction = -1;

  if (!name || !expr || !direction) return null;
  if (expr.length < 5 || expr.length > 240) return null;
  if (/[;{}]/.test(expr)) return null;
  const withoutComparisons = expr.replace(/<=|>=|==|!=/g, '');
  if (withoutComparisons.includes('=')) return null;

  return { name, expr, direction, rationale };
}
