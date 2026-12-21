import { afterEach, describe, expect, it, vi } from 'vitest';
import { getBuilding } from './building';
import { getTrades } from './trades';

// 실제 호출에서 확인한 공공데이터포털 동작: 503·비JSON 응답이 자주 섞이고,
// 큰 단지는 전유공용면적 행이 1000개를 넘어 한 페이지에 안 담긴다.

const ok = (items: object[]) =>
  new Response(JSON.stringify({ response: { header: { resultCode: '00' }, body: { items: { item: items } } } }));
const title = [{ mainPurpsCdNm: '공동주택', etcPurps: '아파트', dongNm: '101동' }];
const unitRows = [{ dongNm: '101동', hoNm: '1001', exposPubuseGbCdNm: '전유', area: 84.97 }];

afterEach(() => vi.unstubAllGlobals());

describe('getBuilding against live behaviour', () => {
  it('asks the 전유 API for the unit only (hoNm filter)', async () => {
    const fetchMock = vi.fn(async (url: string) => (String(url).includes('getBrTitleInfo') ? ok(title) : ok(unitRows)));
    vi.stubGlobal('fetch', fetchMock);
    const b = await getBuilding('1171010100', '0019', '0000', '1001호', '101');
    expect(b?.areaM2).toBe(84.97);
    const exposUrl = fetchMock.mock.calls.map((c) => String(c[0])).find((u) => u.includes('getBrExposPubuseAreaInfo'));
    expect(exposUrl).toContain('hoNm=1001');
  });

  it('falls back to the unfiltered 전유 query when hoNm filter finds nothing', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.includes('getBrTitleInfo')) return ok(title);
      return u.includes('hoNm=') ? ok([]) : ok([{ ...unitRows[0], hoNm: '1001호' }]);
    });
    vi.stubGlobal('fetch', fetchMock);
    const b = await getBuilding('1171010100', '0019', '0000', '1001', '101');
    expect(b?.areaM2).toBe(84.97);
  });

  it('retries once after a 503 / non-JSON reply', async () => {
    let n = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => (++n === 1 ? new Response('<OpenAPI_ServiceResponse>SERVICETIMEOUT', { status: 503 }) : ok(title))),
    );
    const b = await getBuilding('1171010100', '0019', '0000');
    expect(b?.usage).toBe('공동주택(아파트)');
  });
});

describe('getTrades against live behaviour', () => {
  it('retries a month that failed once instead of failing the whole lookup', async () => {
    const good = `<response><header><resultCode>000</resultCode></header><body><items><item><dealAmount>10,000</dealAmount><dealYear>2026</dealYear><dealMonth>11</dealMonth><dealDay>1</dealDay><excluUseAr>84</excluUseAr><umdNm>잠실동</umdNm></item></items></body></response>`;
    let n = 0;
    vi.stubGlobal('fetch', vi.fn(async () => (++n === 1 ? new Response('busy', { status: 503 }) : new Response(good))));
    const t = await getTrades('1171010100', 'apt', '서울특별시 송파구 잠실동 19', 2);
    expect(t).toHaveLength(2);
  });
});

describe('withRetry', () => {
  it('survives two empty replies in a row (seen live: HTTP 200 with empty body)', async () => {
    let n = 0;
    vi.stubGlobal('fetch', vi.fn(async () => (++n <= 2 ? new Response('') : ok(title))));
    const b = await getBuilding('1171010100', '0019', '0000');
    expect(b?.usage).toBe('공동주택(아파트)');
  });
});

describe('building API paging (live: at most 100 rows per page, whatever numOfRows says)', () => {
  it('reads later pages until totalCount is covered', async () => {
    const page = (n: number, total: number, rows: object[]) =>
      new Response(
        JSON.stringify({ response: { header: { resultCode: '00' }, body: { totalCount: total, pageNo: n, items: { item: rows } } } }),
      );
    const filler = Array.from({ length: 100 }, (_, i) => ({ dongNm: '151동', hoNm: '1001', exposPubuseGbCdNm: '공용', area: i }));
    const fetchMock = vi.fn(async (url: string) => {
      const u = new URL(String(url));
      if (u.pathname.endsWith('getBrTitleInfo')) return ok(title);
      return u.searchParams.get('pageNo') === '2' ? page(2, 101, unitRows) : page(1, 101, filler);
    });
    vi.stubGlobal('fetch', fetchMock);
    const b = await getBuilding('1171010100', '0019', '0000', '1001', '101');
    expect(b?.areaM2).toBe(84.97);
  });
});

describe('전유 query narrowing (live: dongNm wants "101동", hoNm wants "1001")', () => {
  it('asks with both 동 and 호 first, so a big complex needs one call', async () => {
    const fetchMock = vi.fn(async (url: string) => (String(url).includes('getBrTitleInfo') ? ok(title) : ok(unitRows)));
    vi.stubGlobal('fetch', fetchMock);
    await getBuilding('1171010100', '0019', '0000', '1001호', '101');
    const expos = fetchMock.mock.calls.map((c) => new URL(String(c[0]))).filter((u) => u.pathname.endsWith('getBrExposPubuseAreaInfo'));
    expect(expos).toHaveLength(1);
    expect(expos[0].searchParams.get('dongNm')).toBe('101동');
    expect(expos[0].searchParams.get('hoNm')).toBe('1001');
  });
});

describe('전유 lookup is optional', () => {
  it('keeps the 표제부 result when the 전유 query keeps failing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (String(url).includes('getBrTitleInfo') ? ok(title) : new Response('', { status: 503 }))),
    );
    const b = await getBuilding('1171010100', '0019', '0000', '1001', '101');
    expect(b?.usage).toBe('공동주택(아파트)');
    expect(b?.areaM2).toBeNull();
  }, 20_000);
});

describe('review fixes: no pointless retries, bounded latency', () => {
  it('does not retry a resultCode error (key/quota errors never succeed on retry)', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ response: { header: { resultCode: '30', resultMsg: 'SERVICE KEY IS NOT REGISTERED' } } })),
    );
    vi.stubGlobal('fetch', fetchMock);
    await expect(getBuilding('1171010100', '0019', '0000')).rejects.toThrow('building 30');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not retry a trades resultCode error', async () => {
    const fetchMock = vi.fn(async () => new Response('<response><header><resultCode>22</resultCode></header></response>'));
    vi.stubGlobal('fetch', fetchMock);
    await expect(getTrades('1171010100', 'apt', '잠실동', 1)).rejects.toThrow('trades 22');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives up on the 전유 area after 15 s and still returns the 표제부 result', async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal(
        'fetch',
        vi.fn((url: string) => (String(url).includes('getBrTitleInfo') ? Promise.resolve(ok(title)) : new Promise<Response>(() => {}))),
      );
      const p = getBuilding('1171010100', '0019', '0000', '1001', '101');
      await vi.advanceTimersByTimeAsync(15_000);
      const b = await p;
      expect(b?.usage).toBe('공동주택(아파트)');
      expect(b?.areaM2).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('연립다세대 endpoint (live: old RTMSDataSvcRHTrade answers SERVICE_KEY_IS_NOT_REGISTERED)', () => {
  it('calls RTMSDataSvcRHTrade2', async () => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => new Response('<response><header><resultCode>000</resultCode></header></response>'));
    vi.stubGlobal('fetch', fetchMock);
    await getTrades('1150010300', 'rh', '화곡동', 1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/RTMSDataSvcRHTrade2/getRTMSDataSvcRHTrade2?');
  });
});
