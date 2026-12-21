// 공동주택·개별주택 공시가격 (VWorld). 키가 없으면 null을 돌려 비율 계산을 실거래가에만 맡긴다.
const BASE = 'https://api.vworld.kr/ned/data';

type Row = { pblntfPc?: string; housePc?: string; dongNm?: string; hoNm?: string; stdrYear?: string };

const digits = (v: unknown) => String(v ?? '').replace(/\D/g, '');

async function rows(op: string, pnu: string): Promise<Row[]> {
  const params = new URLSearchParams({ key: process.env.VWORLD_KEY ?? '', pnu, format: 'json', numOfRows: '1000', pageNo: '1' });
  const res = await fetch(`${BASE}/${op}?${params}`, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`official ${res.status}`);
  const body = await res.json();
  const list = Object.values(body ?? {})[0] as { field?: Row[] } | undefined;
  return list?.field ?? [];
}

export function pickOfficial(apart: Row[], house: Row[], unit?: string, dong?: string): number | null {
  const ho = digits(unit);
  const d = digits(dong);
  const latest = (rs: Row[]) => [...rs].sort((a, b) => Number(b.stdrYear ?? 0) - Number(a.stdrYear ?? 0))[0];
  const mine = ho ? apart.filter((r) => digits(r.hoNm) === ho && (!d || digits(r.dongNm) === d)) : [];
  const row = latest(mine) ?? latest(house);
  const price = Number(row?.pblntfPc ?? row?.housePc ?? 0);
  return price > 0 ? price : null;
}

export async function getOfficialPrice(
  admCd: string,
  bun: string,
  ji: string,
  unit?: string,
  dong?: string,
): Promise<number | null> {
  if (!process.env.VWORLD_KEY) return null;
  const pnu = `${admCd}1${bun}${ji}`;
  const [apart, house] = await Promise.all([
    rows('getApartHousingPriceAttr', pnu).catch(() => []),
    rows('getIndvdHousingPriceAttr', pnu).catch(() => []),
  ]);
  return pickOfficial(apart, house, unit, dong);
}
