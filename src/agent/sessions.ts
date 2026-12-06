import type { AgentTurn } from './run';

export interface ChatMessage {
  role: 'user' | 'agent';
  text?: string;
  turn?: AgentTurn;
  at: number;
}

export interface Session {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

const KEY = 'finlab.agent.sessions.v1';
const LIMIT = 12;

export function loadSessions(): Session[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as Session[];
    return Array.isArray(arr) ? arr.sort((a, b) => b.updatedAt - a.updatedAt) : [];
  } catch {
    return [];
  }
}

export function saveSessions(sessions: Session[]): void {
  try {
    const trimmed = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, LIMIT);
    localStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch {
    /* ignore quota */
  }
}

export function newSession(): Session {
  const now = Date.now();
  return { id: crypto.randomUUID(), title: '新会话', createdAt: now, updatedAt: now, messages: [] };
}

export function titleOf(messages: ChatMessage[]): string {
  const first = messages.find((m) => m.role === 'user');
  return first?.text ? first.text.slice(0, 22) : '新会话';
}
