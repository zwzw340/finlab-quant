import { useSyncExternalStore } from 'react';
import { evaluateAst, parseExpression } from '@/engine/expr';
import { getMarketData } from '@/engine/market';

export type UserFactorDirection = 'positive' | 'negative';

export interface UserFactor {
  kind: 'factor';
  id: string;
  name: string;
  cat: string;
  direction: UserFactorDirection;
  expr: string;
  meaning: string;
  createdAt: number;
}

export interface UserStrategy {
  kind: 'strategy';
  id: string;
  name: string;
  cat: string;
  level: '低' | '中' | '高';
  logic: string;
  factorId: string;
  topN: number;
  rebalanceDays: number;
  createdAt: number;
}

export interface UserContent {
  factors: UserFactor[];
  strategies: UserStrategy[];
}

const KEY = 'finlab.user.content.v1';
const EMPTY: UserContent = { factors: [], strategies: [] };

function read(): UserContent {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<UserContent>;
    return {
      factors: Array.isArray(parsed.factors) ? parsed.factors : [],
      strategies: Array.isArray(parsed.strategies) ? parsed.strategies : [],
    };
  } catch {
    return EMPTY;
  }
}

let state: UserContent = typeof localStorage === 'undefined' ? EMPTY : read();
const listeners = new Set<() => void>();

function commit(next: UserContent) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* 存储已满时仍保留内存态 */
  }
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getUserContent(): UserContent {
  return state;
}

export function useUserContent(): UserContent {
  return useSyncExternalStore(subscribe, getUserContent, getUserContent);
}

function nextId(prefix: string, ids: string[]): string {
  let max = 0;
  for (const id of ids) {
    const m = id.match(/(\d+)$/);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}${String(max + 1).padStart(3, '0')}`;
}

export function addUserFactor(input: Omit<UserFactor, 'kind' | 'id' | 'createdAt'>): UserFactor {
  const item: UserFactor = {
    ...input,
    kind: 'factor',
    id: nextId('UF', state.factors.map((f) => f.id)),
    createdAt: Date.now(),
  };
  commit({ ...state, factors: [...state.factors, item] });
  return item;
}

export function addUserStrategy(input: Omit<UserStrategy, 'kind' | 'id' | 'createdAt'>): UserStrategy {
  const item: UserStrategy = {
    ...input,
    kind: 'strategy',
    id: nextId('US', state.strategies.map((s) => s.id)),
    createdAt: Date.now(),
  };
  commit({ ...state, strategies: [...state.strategies, item] });
  return item;
}

/** 删除因子时，依赖它的自定义策略一并删除；返回被删除的策略数 */
export function removeUserFactor(id: string): number {
  const dependent = state.strategies.filter((s) => s.factorId === id).length;
  commit({
    factors: state.factors.filter((f) => f.id !== id),
    strategies: state.strategies.filter((s) => s.factorId !== id),
  });
  return dependent;
}

export function removeUserStrategy(id: string): void {
  commit({ ...state, strategies: state.strategies.filter((s) => s.id !== id) });
}

/** 校验自定义因子表达式，并返回有效覆盖的交易日数 */
export async function validateFactorExpr(expr: string): Promise<number> {
  const text = expr.trim();
  if (text.length < 5) throw new Error('表达式太短');
  if (text.length > 240) throw new Error('表达式不能超过 240 个字符');
  if (/[;{}]/.test(text)) throw new Error('表达式不能包含 ; { }');
  const withoutComparisons = text.replace(/<=|>=|==|!=/g, '');
  if (withoutComparisons.includes('=')) throw new Error('表达式不能包含赋值');

  let ast;
  try {
    ast = parseExpression(text);
  } catch (e) {
    throw new Error(`表达式语法错误：${e instanceof Error ? e.message : String(e)}`);
  }

  const { series } = await getMarketData();
  let matrix;
  try {
    matrix = evaluateAst(ast, { series });
  } catch (e) {
    throw new Error(`表达式无法计算：${e instanceof Error ? e.message : String(e)}`);
  }
  let days = 0;
  for (let j = 0; j < matrix.nD; j++) {
    let c = 0;
    for (let i = 0; i < matrix.nS; i++) {
      if (Number.isFinite(matrix.data[i * matrix.nD + j])) c++;
    }
    if (c >= 30) days++;
  }
  if (days < 20) throw new Error(`有效覆盖不足：只有 ${days} 个交易日覆盖 ≥30 只股票`);
  return days;
}
