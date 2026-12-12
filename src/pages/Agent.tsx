import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock3,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Loader2,
  MessageSquarePlus,
  Play,
  Send,
  Settings,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { useFullLibrary } from '@/content/library';
import { IMPL_LABEL } from '@/content/library';
import { FACTOR_DEFS } from '@/factors/definitions';
import { ImplBadge } from '@/components/ui';
import { runAgent, type AgentTurn } from '@/agent/run';
import {
  chat,
  clearLlmConfig,
  DEFAULT_LLM,
  loadLlmConfig,
  saveLlmConfig,
  type LlmConfig,
} from '@/agent/llm';
import {
  loadSessions,
  newSession,
  saveSessions,
  titleOf,
  type ChatMessage,
  type Session,
} from '@/agent/sessions';

const PROMPTS = [
  '给样本池做一个 60 日低波动因子，看看最近半年的 IC',
  '回测低波动 Top20，每月调仓',
  '帮我找一个北向资金因子',
  '解释一下 F003 的口径',
];

const SKILLS = ['/找因子', '/分析因子', '/建策略', '/跑回测', '/诊断', '/对比'];

const fmtTime = (t: number) => {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default function Agent() {
  const { lib } = useFullLibrary();
  const [params] = useSearchParams();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [artifact, setArtifact] = useState<string | null>(null);
  const [llm, setLlm] = useState<LlmConfig>(DEFAULT_LLM);
  const [draft, setDraft] = useState<LlmConfig>(DEFAULT_LLM);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [testState, setTestState] = useState<{ status: 'idle' | 'testing' | 'ok' | 'error'; msg?: string }>({
    status: 'idle',
  });
  const bottomRef = useRef<HTMLDivElement>(null);
  const autoSent = useRef(false);

  useEffect(() => {
    const cfg = loadLlmConfig();
    setLlm(cfg);
    setDraft(cfg);
  }, []);

  // 模型输出可能带“下载文件”链接；统一拦截危险协议与 download 属性
  useEffect(() => {
    const guard = (e: MouseEvent) => {
      const el = e.target as HTMLElement | null;
      const a = el?.closest?.('a');
      if (!a) return;
      const href = a.getAttribute('href') ?? '';
      if (a.hasAttribute('download') || /^(blob|data|file|sandbox):/i.test(href)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener('click', guard, true);
    return () => document.removeEventListener('click', guard, true);
  }, []);

  useEffect(() => {
    const q = params.get('q');
    if (q && lib && !autoSent.current) {
      autoSent.current = true;
      void send(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lib, params]);

  useEffect(() => {
    const list = loadSessions();
    setSessions(list);
    if (list[0]) {
      setActiveId(list[0].id);
      setMessages(list[0].messages);
      const last = [...list[0].messages].reverse().find((m) => m.turn?.artifact?.factorId);
      if (last?.turn?.artifact?.factorId) setArtifact(last.turn.artifact.factorId);
    }
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  const factors = useMemo(() => {
    if (!lib) return [];
    const ids = new Set<string>();
    for (const m of messages) {
      for (const f of m.turn?.factors ?? []) ids.add(f.id);
      if (m.turn?.artifact?.factorId) ids.add(m.turn.artifact.factorId);
    }
    return [...ids].map((id) => lib.factorMap.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [messages, lib]);

  const latestGenerated = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const g = messages[i].turn?.generated;
      if (g) return g;
    }
    return null;
  }, [messages]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy || !lib) return;
    setInput('');
    const userMsg: ChatMessage = { role: 'user', text: q, at: Date.now() };
    const withUser = [...messages, userMsg];
    setMessages(withUser);
    setBusy(true);
    try {
      const turn = await runAgent(q, lib, { llm, defs: lib.defs });
      const agentMsg: ChatMessage = { role: 'agent', turn, at: Date.now() };
      const next = [...withUser, agentMsg];
      setMessages(next);
      if (turn.artifact?.factorId) setArtifact(turn.artifact.factorId);
      const now = Date.now();
      let session = sessions.find((s) => s.id === activeId);
      if (!session) {
        session = newSession();
        setActiveId(session.id);
      }
      const updated: Session = {
        ...session,
        title: session.title === '新会话' ? titleOf(next) : session.title,
        updatedAt: now,
        messages: next,
      };
      const list = [...sessions.filter((s) => s.id !== updated.id), updated];
      setSessions(list);
      saveSessions(list);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const agentMsg: ChatMessage = {
        role: 'agent',
        at: Date.now(),
        turn: {
          intent: {
            raw: q,
            action: 'unknown',
            topN: 20,
            rebalanceDays: 20,
            keywords: [],
          },
          steps: [{ title: '执行失败', tool: 'agent', ms: 0, output: msg.slice(0, 160) }],
          factors: [],
          reply:
            `执行失败：${msg}\n` +
            '如果页面是直接用文件打开的，请改用 http 地址访问；数据文件缺失时请刷新页面重试。',
          actions: [],
        },
      };
      setMessages([...withUser, agentMsg]);
    } finally {
      setBusy(false);
    }
  };

  const startNew = () => {
    setActiveId(null);
    setMessages([]);
    setArtifact(null);
    setInput('');
  };

  const openSession = (s: Session) => {
    setActiveId(s.id);
    setMessages(s.messages);
    const last = [...s.messages].reverse().find((m) => m.turn?.artifact?.factorId);
    setArtifact(last?.turn?.artifact?.factorId ?? null);
  };

  const saveSettings = () => {
    if (draft.enabled && !draft.apiKey.trim()) {
      setTestState({ status: 'error', msg: '启用模型需要填写 API Key' });
      return;
    }
    const next: LlmConfig = { ...draft, enabled: draft.enabled && Boolean(draft.apiKey.trim()) };
    saveLlmConfig(next);
    setLlm(next);
    setSettingsOpen(false);
  };

  const testConnection = async () => {
    setTestState({ status: 'testing' });
    try {
      await chat(
        { ...draft, enabled: true },
        [{ role: 'user', content: '请只回复 OK' }],
        { maxTokens: 8, timeoutMs: 20000, temperature: 0 },
      );
      setTestState({ status: 'ok', msg: '连接成功，模型已返回' });
    } catch (e) {
      setTestState({ status: 'error', msg: e instanceof Error ? e.message : String(e) });
    }
  };

  const clearSettings = () => {
    clearLlmConfig();
    setLlm(DEFAULT_LLM);
    setDraft(DEFAULT_LLM);
    setTestState({ status: 'idle' });
  };

  const artifactFactor = artifact && lib ? lib.factorMap.get(artifact) : undefined;

  return (
    <div className="grid h-[calc(100vh-10rem)] min-h-[620px] grid-cols-1 gap-3 lg:grid-cols-[176px_minmax(0,1fr)] xl:grid-cols-[176px_minmax(0,1fr)_296px]">
      {/* 会话 */}
      <aside className="card hidden flex-col overflow-hidden lg:flex">
        <div className="border-b border-line p-2.5">
          <button
            type="button"
            onClick={startNew}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-teal px-2 py-2 text-[11.5px] font-semibold text-white transition hover:bg-teal/90"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" /> 新会话
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {sessions.length === 0 && <p className="px-1.5 py-2 text-[10.5px] text-muted-2">暂无历史会话。</p>}
          {sessions.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => openSession(s)}
              className={clsx(
                'mb-0.5 block w-full rounded-lg px-2 py-2 text-left transition',
                s.id === activeId ? 'bg-teal-3/20' : 'hover:bg-paper',
              )}
            >
              <div className="truncate text-[11.5px] font-medium">{s.title}</div>
              <div className="mono mt-0.5 text-[9.5px] text-muted-2">
                {fmtTime(s.updatedAt)} · {s.messages.length} 条
              </div>
            </button>
          ))}
        </div>
        <div className="border-t border-line p-2.5 text-[9.5px] leading-4 text-muted-2">
          会话保存在本机浏览器，最多 12 条。
        </div>
      </aside>

      {/* 对话 */}
      <section className="card flex min-h-0 flex-col overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-teal-3/25 text-teal">
            <Bot className="h-4 w-4" />
          </span>
          <div className="leading-tight">
            <div className="text-[12.5px] font-bold">智能体工作台</div>
            <div className="text-[9.5px] text-muted-2">
              {llm.enabled && llm.apiKey
                ? `模型：${llm.model || '未命名'} · 工具真实执行`
                : '本地规则编排 · 工具真实执行'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setDraft(llm);
              setTestState({ status: 'idle' });
              setSettingsOpen(true);
            }}
            className="ml-auto inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2 py-1 text-[10px] text-muted transition hover:border-teal-2/50 hover:text-teal"
            title="模型设置"
            aria-label="模型设置"
          >
            <Settings className="h-3 w-3" />
            {llm.enabled && llm.apiKey ? '模型' : '本地'}
          </button>
          <span className="mono rounded-full bg-paper px-2 py-0.5 text-[9.5px] text-muted-2">
            {messages.length} 条消息
          </span>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {messages.length === 0 && (
            <div className="mx-auto max-w-xl py-6">
              <div className="mono text-[10px] tracking-[0.18em] text-teal">AGENT · LOCAL MODE</div>
              <h2 className="mt-2 text-[20px] font-extrabold tracking-tight">
                把一句研究需求，拆成可执行步骤
              </h2>
              <p className="mt-2 text-[11.5px] leading-6 text-muted">
                检索 181 条因子与 96 条策略，调用真实的因子分析、回测引擎。默认用本地规则编排，断网也能演示；
                也可以在「模型」设置里填入 Key，用模型解析意图与解读结果。每一步的工具、耗时与输出都可见。
              </p>
              <div className="mt-5 grid gap-2">
                {PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={!lib}
                    onClick={() => void send(p)}
                    className="group flex items-center gap-3 rounded-xl border border-line bg-paper/50 px-3.5 py-2.5 text-left transition hover:border-teal-2/50 hover:bg-white disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-teal" />
                    <span className="text-[11.5px]">{p}</span>
                    <ArrowRight className="ml-auto h-3.5 w-3.5 text-muted-2 transition group-hover:translate-x-0.5 group-hover:text-teal" />
                  </button>
                ))}
              </div>
              {!lib && <p className="mt-3 text-[10.5px] text-muted-2">正在加载内容库…</p>}
            </div>
          )}

          <div className="space-y-4">
            {messages.map((m, i) =>
              m.role === 'user' ? (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-md bg-navy px-3.5 py-2.5 text-[12px] leading-6 text-white">
                    {m.text}
                  </div>
                </div>
              ) : (
                m.turn && (
                  <TurnView
                    key={i}
                    turn={m.turn}
                    onArtifact={(id) => setArtifact(id)}
                  />
                )
              ),
            )}

            {busy && (
              <div className="flex items-center gap-2 rounded-xl border border-line bg-paper/60 px-3.5 py-3">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-teal" />
                <span className="text-[11.5px] text-muted">正在检索内容库并运行工具…</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        <div className="border-t border-line px-3 py-2.5">
          <div className="mb-1.5 flex flex-wrap gap-1">
            {SKILLS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setInput((v) => (v ? `${v} ${s}` : s))}
                className="mono rounded-md border border-line bg-white px-1.5 py-0.5 text-[9.5px] text-muted transition hover:border-teal-2/50 hover:text-teal"
              >
                {s}
              </button>
            ))}
          </div>
          <div className="flex items-end gap-2 rounded-xl border border-line bg-white p-1.5 focus-within:border-teal-2/60 focus-within:ring-4 focus-within:ring-teal-2/10">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              rows={2}
              placeholder="描述你的研究需求，Enter 发送 / Shift+Enter 换行"
              className="max-h-32 min-h-[42px] flex-1 resize-none bg-transparent px-2 py-1.5 text-[12px] leading-5 outline-none"
            />
            <button
              type="button"
              disabled={busy || !lib || !input.trim()}
              onClick={() => void send(input)}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-teal text-white transition hover:bg-teal/90 disabled:bg-slate-300"
              aria-label="发送"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-[9.5px] text-muted-2">
            <Clock3 className="h-3 w-3" />
            {llm.enabled && llm.apiKey
              ? `模型 ${llm.model} · 工具本地执行 · 结果可复现`
              : '本地编排 · 不调用外部模型 · 结果可复现'}
          </div>
        </div>
      </section>

      {/* 产物 */}
      <aside className="card hidden flex-col overflow-hidden xl:flex">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <FileText className="h-4 w-4 text-teal" />
          <span className="text-[12px] font-bold">产物</span>
          <span className="mono ml-auto text-[9.5px] text-muted-2">{factors.length}</span>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          {!artifactFactor ? (
            latestGenerated ? (
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[9px] font-semibold text-amber-700">
                    模型生成 · 未入库
                  </span>
                </div>
                <h3 className="mt-1.5 text-[15px] font-bold">{latestGenerated.name}</h3>
                <pre className="mono mt-2 overflow-x-auto rounded-lg bg-paper px-2.5 py-2 text-[10px] leading-5 text-ink-2">
                  {latestGenerated.expr}
                </pre>
                <p className="mt-2 text-[10.5px] leading-5 text-muted">{latestGenerated.rationale}</p>
                <div className="mt-2 text-[10px] text-muted-2">
                  有效覆盖 {latestGenerated.coverage} 个交易日；数值由本地引擎计算，未写入因子库。
                </div>
                <Link
                  to="/factors"
                  className="mt-3 flex items-center justify-center rounded-lg border border-line bg-white px-2 py-2 text-[10.5px] text-ink-2 transition hover:border-teal-2/50 hover:text-teal"
                >
                  浏览可入库的本地因子
                </Link>
              </div>
            ) : (
              <div className="px-2 py-8 text-center">
                <div className="text-[11px] font-medium text-muted">还没有产物</div>
                <p className="mt-1 text-[10px] leading-5 text-muted-2">
                  在对话中检索或分析一个因子，它的公式、口径与操作入口会固定在这里。
                </p>
              </div>
            )
          ) : (
            <div>
              <div className="flex items-center gap-2">
                <span className="mono text-[11px] font-semibold text-muted-2">{artifactFactor.id}</span>
                <ImplBadge impl={artifactFactor.implementation} />
              </div>
              <h3 className="mt-1 text-[15px] font-bold">{artifactFactor.name}</h3>
              <div
                className="mt-1 inline-block rounded px-1.5 py-0.5 text-[10px]"
                style={{ color: artifactFactor.catColor, background: artifactFactor.catBg }}
              >
                {artifactFactor.cat}
              </div>
              <pre className="mono mt-3 overflow-x-auto rounded-lg bg-paper px-2.5 py-2 text-[10px] leading-5 text-ink-2">
                {artifactFactor.formula}
              </pre>
              <p className="mt-2 text-[10.5px] leading-5 text-muted">{artifactFactor.meaning}</p>
              <div className="mt-3">
                {artifactFactor.implementation === 'knowledge' ? (
                  <div className="rounded-lg bg-paper px-2.5 py-2 text-[10px] leading-5 text-muted">
                    数据口径：{artifactFactor.data}
                  </div>
                ) : (
                  <>
                    <div className="text-[9.5px] font-medium text-muted-2">所需数据</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {artifactFactor.requires.map((r) => (
                        <span key={r} className="rounded bg-paper px-1.5 py-0.5 text-[9.5px] text-ink-2">
                          {r}
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </div>
              <div className="mt-4 space-y-1.5">
                {artifactFactor.implementation === 'executable' && FACTOR_DEFS[artifactFactor.id] ? (
                  <>
                    <Link
                      to={`/factors/${artifactFactor.id}?analyze=1`}
                      className="flex items-center justify-center gap-1.5 rounded-lg bg-teal px-2 py-2 text-[11px] font-semibold text-white transition hover:bg-teal/90"
                    >
                      <Play className="h-3 w-3" /> 运行因子分析
                    </Link>
                    <Link
                      to={`/backtest?factor=${artifactFactor.id}&run=1`}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-2 py-2 text-[11px] text-ink-2 transition hover:border-teal-2/50 hover:text-teal"
                    >
                      用该因子回测
                    </Link>
                  </>
                ) : (
                  <div className="rounded-lg bg-paper px-2.5 py-2 text-[10px] leading-5 text-muted-2">
                    当前数据集不可计算，仅支持查看定义与实现口径。
                  </div>
                )}
                <Link
                  to={`/factors/${artifactFactor.id}`}
                  className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[10.5px] text-muted transition hover:text-teal"
                >
                  查看完整口径
                </Link>
              </div>
            </div>
          )}

          {factors.length > 1 && (
            <div className="mt-5 border-t border-line pt-3">
              <div className="text-[9.5px] font-medium text-muted-2">会话中出现的条目</div>
              <div className="mt-1.5 space-y-1">
                {factors.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setArtifact(f.id)}
                    className={clsx(
                      'flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[10.5px] transition',
                      f.id === artifact ? 'bg-teal-3/20' : 'hover:bg-paper',
                    )}
                  >
                    <span className="mono text-[9.5px] text-muted-2">{f.id}</span>
                    <span className="truncate">{f.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>

      {settingsOpen && (
        <SettingsModal
          draft={draft}
          onChange={setDraft}
          onClose={() => setSettingsOpen(false)}
          onSave={saveSettings}
          onClear={clearSettings}
          onTest={() => void testConnection()}
          testState={testState}
        />
      )}
    </div>
  );
}

function SettingsModal({
  draft,
  onChange,
  onClose,
  onSave,
  onClear,
  onTest,
  testState,
}: {
  draft: LlmConfig;
  onChange: (c: LlmConfig) => void;
  onClose: () => void;
  onSave: () => void;
  onClear: () => void;
  onTest: () => void;
  testState: { status: 'idle' | 'testing' | 'ok' | 'error'; msg?: string };
}) {
  const [showKey, setShowKey] = useState(false);
  const set = (patch: Partial<LlmConfig>) => onChange({ ...draft, ...patch });

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-navy/40 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="模型设置"
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-teal-3/25 text-teal">
            <Settings className="h-4 w-4" />
          </span>
          <div className="leading-tight">
            <div className="text-[13px] font-bold">模型设置</div>
            <div className="text-[9.5px] text-muted-2">OpenAI 兼容接口 · 浏览器直连</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-paper"
            aria-label="关闭"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="mt-4 flex items-center justify-between rounded-xl border border-line bg-paper/50 px-3 py-2.5">
          <span className="flex items-center gap-2 text-[11.5px] font-medium">
            <KeyRound className="h-3.5 w-3.5 text-teal" /> 启用模型解析与解读
          </span>
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) => set({ enabled: e.target.checked })}
            className="h-4 w-4 accent-teal"
          />
        </label>

        <div className="mt-3 grid gap-3">
          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">Base URL</span>
            <input
              value={draft.baseUrl}
              onChange={(e) => set({ baseUrl: e.target.value })}
              placeholder="https://api.deepseek.com/v1"
              spellCheck={false}
              className="mono mt-1 h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[11.5px] outline-none focus:border-teal-2"
            />
          </label>

          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">模型名称</span>
            <input
              value={draft.model}
              onChange={(e) => set({ model: e.target.value })}
              placeholder="deepseek-chat"
              spellCheck={false}
              className="mono mt-1 h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[11.5px] outline-none focus:border-teal-2"
            />
          </label>

          <label className="block">
            <span className="text-[10.5px] font-medium text-muted-2">API Key</span>
            <div className="relative mt-1">
              <input
                type={showKey ? 'text' : 'password'}
                value={draft.apiKey}
                onChange={(e) => set({ apiKey: e.target.value })}
                placeholder="sk-..."
                autoComplete="off"
                spellCheck={false}
                className="mono h-9 w-full rounded-lg border border-line bg-white px-2.5 pr-9 text-[11.5px] outline-none focus:border-teal-2"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-1.5 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded text-muted-2 hover:bg-paper"
                aria-label={showKey ? '隐藏 Key' : '显示 Key'}
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </label>

          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-2 text-[10.5px]">
              <input
                type="checkbox"
                checked={draft.commentary}
                onChange={(e) => set({ commentary: e.target.checked })}
                className="h-3.5 w-3.5 accent-teal"
              />
              用模型解读结果
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-2 text-[10.5px]">
              <input
                type="checkbox"
                checked={draft.persist}
                onChange={(e) => set({ persist: e.target.checked })}
                className="h-3.5 w-3.5 accent-teal"
              />
              保存到本机（含 Key）
            </label>
          </div>
        </div>

        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[9.5px] leading-5 text-amber-900">
          模型解析与解读是可选项：不填 Key 时使用本地规则，功能不受影响。Key 只保存在本机浏览器，
          请求直连服务商，不经过任何中间服务器；请使用受限 Key。若服务商未开启 CORS，浏览器会拦截请求。
        </div>

        {testState.status !== 'idle' && (
          <div
            className={`mt-2 rounded-lg px-3 py-2 text-[10px] ${
              testState.status === 'ok'
                ? 'bg-emerald-50 text-emerald-700'
                : testState.status === 'error'
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-paper text-muted'
            }`}
          >
            {testState.status === 'testing' ? '正在测试连接…' : testState.msg}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onTest}
            disabled={testState.status === 'testing' || !draft.apiKey.trim()}
            className="rounded-lg border border-line bg-white px-3 py-2 text-[11px] text-ink-2 transition hover:border-teal-2/50 hover:text-teal disabled:opacity-50"
          >
            测试连接
          </button>
          <button
            type="button"
            onClick={onClear}
            className="rounded-lg px-2 py-2 text-[10.5px] text-muted transition hover:text-rose-600"
          >
            清除配置
          </button>
          <div className="ml-auto flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-2 text-[11px] text-muted transition hover:bg-paper"
            >
              取消
            </button>
            <button
              type="button"
              onClick={onSave}
              className="rounded-lg bg-teal px-3 py-2 text-[11px] font-semibold text-white transition hover:bg-teal/90"
            >
              保存
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function TurnView({ turn, onArtifact }: { turn: AgentTurn; onArtifact: (id: string) => void }) {
  const total = turn.steps.reduce((s, x) => s + x.ms, 0);
  return (
    <div className="rounded-xl border border-line bg-white p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid h-6 w-6 place-items-center rounded-md bg-teal-3/25 text-teal">
          <Bot className="h-3.5 w-3.5" />
        </span>
        <span className="text-[11px] font-semibold">智能体</span>
        <span className="mono text-[9.5px] text-muted-2">
          处理完成 · {turn.steps.length} 个动作 · {Math.max(1, Math.round(total))} ms
        </span>
        <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">
          <CheckCircle2 className="h-2.5 w-2.5" /> 本地
        </span>
      </div>

      <div className="mt-2 flex flex-wrap gap-1">
        <Tag k="动作" v={ACTION_LABEL[turn.intent.action]} />
        <Tag k="类别" v={turn.intent.category ?? '未限定'} />
        <Tag k="口径" v={`Top${turn.intent.topN} · ${turn.intent.rebalanceDays} 日`} />
        {turn.intent.factorId && <Tag k="因子" v={turn.intent.factorId} />}
        <Tag
          k="意图"
          v={turn.intentSource === 'llm' ? `模型${turn.model ? ` · ${turn.model}` : ''}` : turn.intentSource === 'fallback' ? '模型失败 · 规则' : '规则'}
        />
        {turn.generated && <Tag k="来源" v="模型生成因子" />}
      </div>

      {turn.steps.length > 0 && (
        <div className="mt-3 rounded-lg border border-line bg-paper/50 px-3 py-2">
          {turn.steps.map((s, i) => (
            <div key={i} className="border-l border-line pl-3 pb-2 last:pb-0">
              <div className="relative flex flex-wrap items-center gap-x-2">
                <span className="absolute -left-[17px] top-1.5 h-1.5 w-1.5 rounded-full bg-teal-2" />
                <span className="text-[10.5px] font-medium">{s.title}</span>
                <span className="mono inline-flex items-center gap-1 text-[9px] text-teal">
                  <Wrench className="h-2.5 w-2.5" />
                  {s.tool}
                </span>
                <span className="mono ml-auto text-[9px] text-muted-2">{Math.max(1, Math.round(s.ms))} ms</span>
              </div>
              <div className="mt-0.5 text-[9.5px] leading-4 text-muted-2">{s.output}</div>
            </div>
          ))}
        </div>
      )}

      {turn.generated && (
        <div className="mt-3 rounded-xl border border-dashed border-teal-2/60 bg-teal-3/10 p-3">
          <div className="flex flex-wrap items-center gap-2 text-[9.5px] font-semibold text-teal">
            <Sparkles className="h-3 w-3" /> 模型生成因子 · 未入库 · 有效覆盖 {turn.generated.coverage} 个交易日
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[12px] font-bold">{turn.generated.name}</span>
            <span className="text-[9.5px] text-muted-2">
              方向：{turn.generated.direction === 1 ? '正向（高分预期高收益）' : '反向（已取负）'}
            </span>
          </div>
          <pre className="mono mt-1.5 overflow-x-auto rounded-lg bg-white/70 px-2.5 py-2 text-[10px] leading-5 text-ink-2">
            {turn.generated.expr}
          </pre>
          {turn.generated.rationale && (
            <p className="mt-1 text-[10px] leading-5 text-muted">{turn.generated.rationale}</p>
          )}
        </div>
      )}

      {turn.metrics && turn.metrics.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {turn.metrics.map((m) => (
            <div key={m.label} className="rounded-lg border border-line bg-paper/50 px-2.5 py-1.5">
              <div className="text-[9px] text-muted-2">{m.label}</div>
              <div
                className={clsx(
                  'mono mt-0.5 text-[12.5px] font-bold',
                  m.tone === 'up' ? 'text-up' : m.tone === 'down' ? 'text-down' : 'text-ink',
                )}
              >
                {m.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {turn.factors.length > 0 && (
        <div className="mt-3 space-y-1">
          {turn.factors.slice(0, 3).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onArtifact(f.id)}
              className="flex w-full items-center gap-2 rounded-lg border border-line px-2.5 py-1.5 text-left transition hover:border-teal-2/50 hover:bg-paper/60"
            >
              <span className="mono text-[9.5px] text-muted-2">{f.id}</span>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: f.catColor }} />
              <span className="text-[11px] font-medium">{f.name}</span>
              <span className="rounded px-1 py-0.5 text-[9px]" style={{ color: f.catColor, background: f.catBg }}>
                {f.cat}
              </span>
              <span className="mono ml-auto text-[9px] text-muted-2">{IMPL_LABEL[f.implementation]}</span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 whitespace-pre-line text-[11.5px] leading-6 text-ink-2">{turn.reply}</div>

      {turn.commentary && (
        <div className="mt-2.5 rounded-lg border-l-2 border-teal-2 bg-teal-3/10 px-3 py-2">
          <div className="flex items-center gap-1.5 text-[9.5px] font-semibold text-teal">
            <Sparkles className="h-3 w-3" /> 模型解读{turn.model ? ` · ${turn.model}` : ''}
          </div>
          <div className="mt-1 text-[11px] leading-5 text-ink-2">{turn.commentary}</div>
        </div>
      )}

      {turn.modelError && (
        <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[10px] leading-5 text-amber-800">
          模型调用异常：{turn.modelError}
        </div>
      )}

      {turn.actions.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {turn.actions.map((a) => (
            <Link
              key={a.to + a.label}
              to={a.to}
              className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[10.5px] text-ink-2 transition hover:border-teal-2/50 hover:text-teal"
            >
              {a.label} <ArrowRight className="h-3 w-3" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Tag({ k, v }: { k: string; v: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-paper px-2 py-0.5 text-[9.5px] text-muted">
      {k} <span className="font-semibold text-ink-2">{v}</span>
    </span>
  );
}

const ACTION_LABEL: Record<string, string> = {
  find: '检索',
  analyze: '因子分析',
  backtest: '回测',
  explain: '解释',
  compare: '对比',
  unknown: '未识别',
};
