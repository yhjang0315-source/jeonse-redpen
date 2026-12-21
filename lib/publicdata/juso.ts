import type { AddressHit } from '../types';

const URL_BASE = 'https://business.juso.go.kr/addrlink/addrLinkApi.do';

type JusoItem = { roadAddr: string; jibunAddr: string; admCd: string; lnbrMnnm: string; lnbrSlno: string; bdNm: string };

const pad4 = (s: string) => (s || '0').padStart(4, '0');

export async function searchAddress(q: string): Promise<AddressHit[]> {
  const keyword = q.trim();
  if (!keyword) return [];
  const params = new URLSearchParams({
    confmKey: process.env.JUSO_API_KEY ?? '',
    currentPage: '1',
    countPerPage: '10',
    keyword,
    resultType: 'json',
  });
  const res = await fetch(`${URL_BASE}?${params}`, { signal: AbortSignal.timeout(5000) });
  const { results } = (await res.json()) as { results: { common: { errorCode: string; errorMessage: string }; juso: JusoItem[] | null } };
  if (results.common.errorCode !== '0') throw new Error(results.common.errorMessage);
  return (results.juso ?? []).map((j) => ({
    roadAddr: j.roadAddr,
    jibunAddr: j.jibunAddr,
    admCd: j.admCd,
    bun: pad4(j.lnbrMnnm),
    ji: pad4(j.lnbrSlno),
    buildingName: j.bdNm,
  }));
}
