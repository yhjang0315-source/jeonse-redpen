import type { Trade, TradeKind } from '../price';
import { FinalError, withRetry } from './retry';

// 국토교통부 실거래가 (공공데이터포털). 엔드포인트는 첫 실제 호출 때 확인.
const ENDPOINT: Record<TradeKind, string> = {
  apt: 'RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade',
  rh: 'RTMSDataSvcRHTrade2/getRTMSDataSvcRHTrade2',
  sh: 'RTMSDataSvcSHTrade/getRTMSDataSvcSHTrade',
  offi: 'RTMSDataSvcOffiTrade/getRTMSDataSvcOffiTrade',
};

function items(xml: string): Record<string, string>[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, body]) =>
    Object.fromEntries([...body.matchAll(/<(\w+)>([^<]*)<\/\1>/g)].map(([, k, v]) => [k, v.trim()])),
  );
}

export function parseTrades(xml: string, jibunAddr: string): Trade[] {
  // 공공데이터포털은 키 오류·한도 초과도 HTTP 200으로 준다.
  const code = xml.match(/<resultCode>([^<]*)<\/resultCode>/)?.[1];
  if (code === undefined) throw new Error('trades error body');
  if (code !== '000' && code !== '00') throw new FinalError(`trades ${code}`);
  return items(xml)
    .filter((it) => it.umdNm && jibunAddr.includes(it.umdNm))
    .map((it) => ({
      areaM2: Number(it.excluUseAr ?? it.totalFloorAr ?? 0),
      price: Number(it.dealAmount.replace(/[,\s]/g, '')) * 10_000,
      ymd: `${it.dealYear}-${it.dealMonth.padStart(2, '0')}-${it.dealDay.padStart(2, '0')}`,
    }))
    .filter((t) => t.price > 0);
}

function recentMonths(n: number, today = new Date()): string[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
}

export async function getTrades(admCd: string, kind: TradeKind, jibunAddr: string, months = 12): Promise<Trade[]> {
  const lists = await Promise.all(
    recentMonths(months).map(async (ymd) => {
      const params = new URLSearchParams({
        LAWD_CD: admCd.slice(0, 5),
        DEAL_YMD: ymd,
        numOfRows: '1000',
        pageNo: '1',
      });
      const url = `https://apis.data.go.kr/1613000/${ENDPOINT[kind]}?serviceKey=${process.env.DATA_GO_KR_KEY}&${params}`;
      return withRetry(async () => {
        const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
        if (!res.ok) throw new Error(`trades ${res.status}`);
        return parseTrades(await res.text(), jibunAddr);
      });
    }),
  );
  return lists.flat();
}
