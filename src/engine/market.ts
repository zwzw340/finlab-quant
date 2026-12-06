import { loadUniverse } from '@/content/universe';
import { getPanel, type Panel } from './panel';
import { buildSeries, type Series } from './series';

export interface MarketData {
  panel: Panel;
  series: Series;
  names: Map<string, string>;
}

let cache: MarketData | null = null;
let pending: Promise<MarketData> | null = null;

/**
 * 统一的数据入口：面板 + 样本元信息 + 以真实价格标定的复权序列。
 * close0 让复权价从首日收盘价起步，回测成交价、费用与股数都具备真实量级。
 */
export function getMarketData(): Promise<MarketData> {
  if (cache) return Promise.resolve(cache);
  if (!pending) {
    pending = (async () => {
      const [panel, universe] = await Promise.all([getPanel(), loadUniverse()]);
      const byName = new Map(universe.stocks.map((s) => [s.code, s]));
      const close0 = new Float64Array(panel.nStocks);
      const names = new Map<string, string>();
      for (let i = 0; i < panel.nStocks; i++) {
        const code = panel.codeStrings[i];
        const meta = byName.get(code);
        close0[i] = meta?.close0 && meta.close0 > 0 ? meta.close0 : 1;
        names.set(code, meta?.name ?? code);
      }
      const series = buildSeries(panel, close0);
      cache = { panel, series, names };
      return cache;
    })().catch((e) => {
      pending = null;
      throw new Error(
        `数据面板加载失败（${e instanceof Error ? e.message : String(e)}）。` +
          '请确认页面通过 http 打开，且 public/data 下的文件可访问。',
      );
    });
  }
  return pending;
}
