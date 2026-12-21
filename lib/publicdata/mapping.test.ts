import { describe, expect, it } from 'vitest';
import { assertBuildingOk, toBuildingInfo } from './building';
import { pickOfficial } from './officialPrice';

describe('toBuildingInfo', () => {
  it('officetel with unit area summed from 전유 rows only', () => {
    const b = toBuildingInfo(
      [{ mainPurpsCdNm: '업무시설', etcPurps: '오피스텔' }],
      [
        { hoNm: '302호', exposPubuseGbCdNm: '전유', area: 24.5 },
        { hoNm: '302호', exposPubuseGbCdNm: '공용', area: 10 },
        { hoNm: '303호', exposPubuseGbCdNm: '전유', area: 30 },
      ],
      '302',
    );
    expect(b).toEqual({ usage: '업무시설(오피스텔)', isViolation: null, isOfficetel: true, isMultiFamily: false, areaM2: 24.5 });
  });

  it('다가구 without unit → area null', () => {
    const b = toBuildingInfo([{ mainPurpsCdNm: '단독주택', etcPurps: '다가구주택' }], [], undefined)!;
    expect(b.isMultiFamily).toBe(true);
    expect(b.areaM2).toBeNull();
  });

  it('no title rows → null', () => {
    expect(toBuildingInfo([], [], '302')).toBeNull();
  });
});

describe('building multi-dong', () => {
  it('filters by 동 and takes one 전유 row', () => {
    const b = toBuildingInfo(
      [
        { dongNm: '상가동', mainPurpsCdNm: '제1종근린생활시설' },
        { dongNm: '101동', mainPurpsCdNm: '공동주택', etcPurps: '아파트' },
      ],
      [
        { dongNm: '101동', hoNm: '302호', exposPubuseGbCdNm: '전유', area: 84.9 },
        { dongNm: '102동', hoNm: '302호', exposPubuseGbCdNm: '전유', area: 59.9 },
      ],
      '302',
      '101',
    )!;
    expect(b.usage).toBe('공동주택(아파트)');
    expect(b.areaM2).toBe(84.9);
  });

  it('error resultCode throws', () => {
    expect(() => assertBuildingOk({ response: { header: { resultCode: '30', resultMsg: 'SERVICE KEY IS NOT REGISTERED' } } })).toThrow();
    expect(() => assertBuildingOk({ response: { header: { resultCode: '00' } } })).not.toThrow();
  });
});

describe('pickOfficial', () => {
  it('filters by 동', () => {
    const apart = [
      { dongNm: '101', hoNm: '302', pblntfPc: '300000000', stdrYear: '2026' },
      { dongNm: '102', hoNm: '302', pblntfPc: '200000000', stdrYear: '2026' },
    ];
    expect(pickOfficial(apart, [], '302', '102동')).toBe(200_000_000);
  });

  it('matching unit, latest year', () => {
    const apart = [
      { hoNm: '302', pblntfPc: '200000000', stdrYear: '2025' },
      { hoNm: '302', pblntfPc: '210000000', stdrYear: '2026' },
      { hoNm: '303', pblntfPc: '999000000', stdrYear: '2026' },
    ];
    expect(pickOfficial(apart, [], '302호')).toBe(210_000_000);
  });

  it('falls back to 개별주택 price', () => {
    expect(pickOfficial([], [{ housePc: '500000000', stdrYear: '2026' }], undefined)).toBe(500_000_000);
  });

  it('nothing → null', () => {
    expect(pickOfficial([], [], '302')).toBeNull();
  });
});
