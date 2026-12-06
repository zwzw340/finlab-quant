export type Implementation = 'executable' | 'derived' | 'knowledge';

export interface Factor {
  id: string;
  name: string;
  cat: string;
  scope: string;
  meaning: string;
  formula: string;
  data: string;
  freqIn: string;
  freqCalc: string;
  param: string;
  minHist: string;
  output: string;
  direction: string;
  basis: string;
  missing: string;
  outlier: string;
  standard: string;
  neutral: string;
  lag: string;
  source: string;
  dataSrc: string;
  limit: string;
  freqGroup: string;
  catColor: string;
  catBg: string;
  implementation: Implementation;
  requires: string[];
  relatedStrategies: string[];
}

export interface Strategy {
  id: string;
  name: string;
  cat: string;
  market: string;
  logic: string;
  rules: string;
  params: string;
  position: string;
  timing: string;
  cost: string;
  bench: string;
  data: string;
  source: string;
  risk: string;
  impl: string;
  limit: string;
  freq: string;
  direction: string;
  turnover: string;
  factors: string;
  level: '低' | '中' | '高';
  catColor: string;
  catBg: string;
  implementation: Implementation;
  template: string | null;
  templateFactor: string | null;
  requires: string[];
  relatedFactors: string[];
}

export interface Category {
  name: string;
  color: string;
  bg: string;
  count: number;
}

export interface LibraryMeta {
  source: { file: string; sha256: string; bytes: number; importedAt: string };
  counts: {
    factors: number;
    strategies: number;
    factorCats: number;
    strategyCats: number;
    sources: number;
    refs: number;
  };
  implementation: {
    factors: Record<Implementation, number>;
    strategies: Record<Implementation, number>;
  };
  categories: { factors: Category[]; strategies: Category[] };
  stats: {
    factors: number;
    strategies: number;
    factorCats: number;
    strategyCats: number;
    sources: number;
    refs: number;
    factorFields: number;
    strategyFields: number;
  };
}

export interface Library {
  factors: Factor[];
  strategies: Strategy[];
  meta: LibraryMeta;
  factorMap: Map<string, Factor>;
  strategyMap: Map<string, Strategy>;
}
