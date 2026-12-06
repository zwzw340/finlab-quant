import { useEffect, useState } from 'react';
import type { Factor, Implementation, Library, LibraryMeta, Strategy } from './types';

const base = import.meta.env.BASE_URL.replace(/\/$/, '');

let libraryCache: Library | null = null;
let libraryPending: Promise<Library> | null = null;
let metaCache: LibraryMeta | null = null;

async function fetchJson<T>(path: string): Promise<T> {
  const url = `${base}${path}`;
  let res: Response;
  try {
    res = await fetch(url);
  } catch (e) {
    throw new Error(`加载 ${url} 失败：${e instanceof Error ? e.message : String(e)}`);
  }
  if (!res.ok) throw new Error(`加载失败：${path}（HTTP ${res.status}）`);
  return (await res.json()) as T;
}

export function loadLibrary(): Promise<Library> {
  if (libraryCache) return Promise.resolve(libraryCache);
  if (!libraryPending) {
    libraryPending = (async () => {
      const [factors, strategies, meta] = await Promise.all([
        fetchJson<Factor[]>('/content/factors.json'),
        fetchJson<Strategy[]>('/content/strategies.json'),
        fetchJson<LibraryMeta>('/content/meta.json'),
      ]);
      const lib: Library = {
        factors,
        strategies,
        meta,
        factorMap: new Map(factors.map((f) => [f.id, f])),
        strategyMap: new Map(strategies.map((s) => [s.id, s])),
      };
      libraryCache = lib;
      return lib;
    })().catch((e) => {
      libraryPending = null;
      throw e;
    });
  }
  return libraryPending;
}

export function useLibrary(): { lib: Library | null; error: string | null } {
  const [lib, setLib] = useState<Library | null>(libraryCache);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (lib) return;
    let alive = true;
    loadLibrary()
      .then((l) => alive && setLib(l))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [lib]);
  return { lib, error };
}

export function useMeta(): { meta: LibraryMeta | null; error: string | null } {
  const [meta, setMeta] = useState<LibraryMeta | null>(metaCache);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (meta) return;
    let alive = true;
    fetchJson<LibraryMeta>('/content/meta.json')
      .then((m) => {
        metaCache = m;
        if (alive) setMeta(m);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [meta]);
  return { meta, error };
}

export const IMPL_LABEL: Record<Implementation, string> = {
  executable: '可运行',
  derived: '需扩展',
  knowledge: '知识条目',
};

export const IMPL_HINT: Record<Implementation, string> = {
  executable: '当前面板可直接计算并回测',
  derived: '需要近似实现或额外数据（如融券）',
  knowledge: '缺少数据源，仅提供定义与实现方案',
};

export function matches(text: string, query: string): boolean {
  if (!query) return true;
  return text.toLowerCase().includes(query.toLowerCase());
}

export function factorHaystack(f: Factor): string {
  return [f.id, f.name, f.cat, f.meaning, f.formula, f.data, f.source, f.dataSrc, f.limit, f.output]
    .join(' ')
    .toLowerCase();
}

export function strategyHaystack(s: Strategy): string {
  return [s.id, s.name, s.cat, s.logic, s.rules, s.market, s.source, s.impl, s.limit, s.factors]
    .join(' ')
    .toLowerCase();
}
