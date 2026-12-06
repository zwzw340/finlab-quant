import { useEffect, useState } from 'react';

export interface StockMeta {
  code: string;
  name: string;
  industry: string;
  board: string;
  mv2021: number;
  selected: string;
  close0: number;
  firstDate: number;
  lastDate: number;
}

export interface Universe {
  meta: { stocks: number; selectionDate: number; backtestStart: string; rule: string };
  stocks: StockMeta[];
}

const base = import.meta.env.BASE_URL.replace(/\/$/, '');
let cache: Universe | null = null;
let pending: Promise<Universe> | null = null;

export function loadUniverse(): Promise<Universe> {
  if (cache) return Promise.resolve(cache);
  if (!pending) {
    pending = (async () => {
      const url = `${base}/data/universe.json`;
      let res: Response;
      try {
        res = await fetch(url);
      } catch (e) {
        throw new Error(`加载 ${url} 失败：${e instanceof Error ? e.message : String(e)}`);
      }
      if (!res.ok) throw new Error(`universe 加载失败：HTTP ${res.status} ${url}`);
      const u = (await res.json()) as Universe;
      cache = u;
      return u;
    })().catch((e) => {
      pending = null;
      throw e;
    });
  }
  return pending;
}

export function useUniverse(): { universe: Universe | null; error: string | null } {
  const [universe, setUniverse] = useState<Universe | null>(cache);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (universe) return;
    let alive = true;
    loadUniverse()
      .then((u) => alive && setUniverse(u))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [universe]);
  return { universe, error };
}
