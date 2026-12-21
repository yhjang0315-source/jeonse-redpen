import type { BuildingInfo } from '../types';
import { FinalError, withDeadline, withRetry } from './retry';

// 국토교통부 건축HUB 건축물대장정보 (공공데이터포털). 필드명은 첫 실제 호출 때 확인.
const BASE = 'https://apis.data.go.kr/1613000/BldRgstHubService';

type Item = Record<string, string | number>;

const PAGE = 100; // 건축HUB는 numOfRows를 크게 줘도 한 페이지에 100행까지만 준다.
const MAX_PAGES = 10;

async function fetchPage(
  op: string,
  admCd: string,
  bun: string,
  ji: string,
  extra: Record<string, string>,
  pageNo: number,
): Promise<{ rows: Item[]; total: number }> {
  const params = new URLSearchParams({
    sigunguCd: admCd.slice(0, 5),
    bjdongCd: admCd.slice(5, 10),
    platGbCd: '0',
    bun,
    ji,
    numOfRows: String(PAGE),
    pageNo: String(pageNo),
    _type: 'json',
    ...extra,
  });
  return withRetry(async () => {
    const res = await fetch(`${BASE}/${op}?serviceKey=${process.env.DATA_GO_KR_KEY}&${params}`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw new Error(`building ${res.status}`);
    const body = await res.json();
    assertBuildingOk(body);
    const item = body?.response?.body?.items?.item;
    const rows: Item[] = Array.isArray(item) ? item : item ? [item] : [];
    return { rows, total: Number(body?.response?.body?.totalCount ?? rows.length) };
  });
}

// shortcut: 최대 1000행(10페이지)까지만 읽는다. 전유 행은 호수 필터로 줄여서 묻는다.
async function fetchItems(
  op: string,
  admCd: string,
  bun: string,
  ji: string,
  extra: Record<string, string> = {},
): Promise<Item[]> {
  const first = await fetchPage(op, admCd, bun, ji, extra, 1);
  const pages = Math.min(Math.ceil(first.total / PAGE), MAX_PAGES);
  const rest = await Promise.all(
    Array.from({ length: Math.max(pages - 1, 0) }, (_, i) => fetchPage(op, admCd, bun, ji, extra, i + 2)),
  );
  return [first, ...rest].flatMap((p) => p.rows);
}

// 큰 단지는 전유공용면적 행이 수만 개라 동·호로 걸러 묻는다. 표기가 달라 못 찾으면 조건을 하나씩 풀어 다시 묻는다.
async function fetchUnitRows(admCd: string, bun: string, ji: string, unit: string, dong?: string): Promise<Item[]> {
  const ho = digits(unit);
  const d = digits(dong);
  const filters: Record<string, string>[] = [];
  if (ho && d) filters.push({ hoNm: ho, dongNm: `${d}동` });
  if (ho) filters.push({ hoNm: ho });
  filters.push({});
  for (const f of filters) {
    const rows = await fetchItems('getBrExposPubuseAreaInfo', admCd, bun, ji, f);
    if (rows.length) return rows;
  }
  return [];
}

// 공공데이터포털은 키 오류·한도 초과도 HTTP 200으로 준다.
export function assertBuildingOk(body: { response?: { header?: { resultCode?: string; resultMsg?: string } } }) {
  const code = body?.response?.header?.resultCode;
  if (code === undefined) throw new Error('building: no result code');
  if (code !== '00') throw new FinalError(`building ${code}: ${body?.response?.header?.resultMsg ?? 'unknown'}`);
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
          digits(u.hoNm) === ho && (!d || digits(u.dongNm) === d) && String(u.exposPubuseGbCdNm ?? '').includes('전유'),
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
    // 전유면적은 시세 비교에만 쓰므로, 못 가져와도 표제부 결과는 살린다.
    unit
      ? withDeadline(
          fetchUnitRows(admCd, bun, ji, unit, dong).catch((): Item[] => []),
          15_000,
          [] as Item[],
        )
      : Promise.resolve([]),
  ]);
  return toBuildingInfo(title, units, unit, dong);
}
