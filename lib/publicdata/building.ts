import type { BuildingInfo } from '../types';

// 국토교통부 건축HUB 건축물대장정보 (공공데이터포털). 필드명은 첫 실제 호출 때 확인.
const BASE = 'https://apis.data.go.kr/1613000/BldRgstHubService';

type Item = Record<string, string | number>;

async function fetchItems(op: string, admCd: string, bun: string, ji: string): Promise<Item[]> {
  const params = new URLSearchParams({
    sigunguCd: admCd.slice(0, 5),
    bjdongCd: admCd.slice(5, 10),
    platGbCd: '0',
    bun,
    ji,
    numOfRows: '1000',
    pageNo: '1',
    _type: 'json',
  });
  const res = await fetch(`${BASE}/${op}?serviceKey=${process.env.DATA_GO_KR_KEY}&${params}`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`building ${res.status}`);
  const body = await res.json();
  assertBuildingOk(body);
  const item = body?.response?.body?.items?.item;
  return Array.isArray(item) ? item : item ? [item] : [];
}

// 공공데이터포털은 키 오류·한도 초과도 HTTP 200으로 준다.
export function assertBuildingOk(body: { response?: { header?: { resultCode?: string; resultMsg?: string } } }) {
  const code = body?.response?.header?.resultCode;
  if (code !== '00') throw new Error(`building ${code}: ${body?.response?.header?.resultMsg ?? 'unknown'}`);
}

const digits = (v: unknown) => String(v ?? '').replace(/\D/g, '');

export function toBuildingInfo(title: Item[], units: Item[], unit?: string, dong?: string): BuildingInfo | null {
  const d = digits(dong);
  const main = (d ? title.find((t) => digits(t.dongNm) === d) : undefined) ?? title[0];
  if (!main) return null;
  const usage = String(main.mainPurpsCdNm ?? '') + (main.etcPurps ? `(${main.etcPurps})` : '');
  const ho = digits(unit);
  const mine = ho
    ? units.find(
        (u) =>
          digits(u.hoNm) === ho &&
          (!d || digits(u.dongNm) === d) &&
          String(u.exposPubuseGbCdNm ?? '').includes('전유'),
      )
    : undefined;
  const area = Number(mine?.area ?? 0);
  return {
    usage,
    // 건축HUB 표제부에는 위반건축물 표시가 없어 정부24 확인으로 안내한다.
    isViolation: null,
    isOfficetel: /오피스텔/.test(usage),
    isMultiFamily: /다가구/.test(usage),
    areaM2: area > 0 ? area : null,
  };
}

export async function getBuilding(
  admCd: string,
  bun: string,
  ji: string,
  unit?: string,
  dong?: string,
): Promise<BuildingInfo | null> {
  const [title, units] = await Promise.all([
    fetchItems('getBrTitleInfo', admCd, bun, ji),
    unit ? fetchItems('getBrExposPubuseAreaInfo', admCd, bun, ji) : Promise.resolve([]),
  ]);
  return toBuildingInfo(title, units, unit, dong);
}
