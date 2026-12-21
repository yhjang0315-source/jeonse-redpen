import { describe, expect, it } from 'vitest';
import { parseTrades } from './trades';

const xml = `<?xml version="1.0" encoding="UTF-8"?><response><header><resultCode>000</resultCode></header><body><items>
<item><dealAmount>    32,000</dealAmount><dealYear>2026</dealYear><dealMonth>11</dealMonth><dealDay>3</dealDay><excluUseAr>59.82</excluUseAr><umdNm>화곡동</umdNm></item>
<item><dealAmount>45,500</dealAmount><dealYear>2026</dealYear><dealMonth>11</dealMonth><dealDay>9</dealDay><excluUseAr>84.9</excluUseAr><umdNm>등촌동</umdNm></item>
<item><dealAmount>51,000</dealAmount><dealYear>2026</dealYear><dealMonth>10</dealMonth><dealDay>1</dealDay><totalFloorAr>120.5</totalFloorAr><umdNm>화곡동</umdNm></item>
</items></body></response>`;

describe('parseTrades', () => {
  it('gateway error body (HTTP 200) throws instead of returning no trades', () => {
    const err = '<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>';
    expect(() => parseTrades(err, '화곡동')).toThrow();
    expect(() => parseTrades('<response><header><resultCode>03</resultCode></header></response>', '화곡동')).toThrow();
  });

  it('keeps same 법정동 only, 만원 → 원, picks area field', () => {
    expect(parseTrades(xml, '서울특별시 강서구 화곡동 123-4')).toEqual([
      { areaM2: 59.82, price: 320_000_000, ymd: '2026-11-03' },
      { areaM2: 120.5, price: 510_000_000, ymd: '2026-10-01' },
    ]);
  });
});
