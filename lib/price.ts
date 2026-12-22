import type { PriceBasis } from './types';

export type TradeKind = 'apt' | 'rh' | 'sh' | 'offi';
export type Trade = { areaM2: number; price: number; ymd: string };

export const OFFICIAL_MULTIPLIER = 1.26;
const AREA_TOLERANCE = 0.1;

export function kindOf(usage: string): TradeKind | null {
  if (/오피스텔/.test(usage)) return 'offi';
  if (/아파트/.test(usage)) return 'apt';
  if (/다세대|연립/.test(usage)) return 'rh';
  if (/단독|다가구/.test(usage)) return 'sh';
  return null;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function pickMarketPrice(trades: Trade[], areaM2: number | null, official: number | null): PriceBasis | null {
  const similar = areaM2 === null ? trades : trades.filter((t) => Math.abs(t.areaM2 - areaM2) <= areaM2 * AREA_TOLERANCE);
  if (similar.length) {
    return {
      value: median(similar.map((t) => t.price)),
      basis: 'trade',
      note: `최근 12개월 같은 동 ${areaM2 === null ? '모든 면적' : '비슷한 면적'} 매매 ${similar.length}건 중앙값`,
      ...(areaM2 === null && { areaUnknown: true }),
    };
  }
  if (official) {
    return { value: Math.round(official * OFFICIAL_MULTIPLIER), basis: 'official', note: `공시가격 × ${OFFICIAL_MULTIPLIER}` };
  }
  return null;
}
