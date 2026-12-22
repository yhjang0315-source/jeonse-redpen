import { describe, expect, it } from 'vitest';
import { checkRegistryText, normalizeRegistry, REGISTRY_SCHEMA } from './parse';

describe('normalizeRegistry', () => {
  it('converts money strings and drops unknown kinds and bad dates', () => {
    const r = normalizeRegistry({
      owners: [
        { name: '소유자A', acquiredAt: '2026-10-02' },
        { name: '소유자B', acquiredAt: '모름' },
      ],
      restrictions: [
        { kind: '가압류', line: '갑구 3 가압류' },
        { kind: '전세권', line: '을구 2 전세권' },
      ],
      mortgages: [
        { maxClaim: '금240,000,000원', line: '을구 1 근저당' },
        { maxClaim: 120000000, line: '을구 2 근저당' },
        { maxClaim: '없음', line: '을구 3 이상한 값' },
      ],
    });
    expect(r.owners).toEqual([{ masked: '소유자A', acquiredAt: '2026-10-02' }]);
    expect(r.restrictions.map((x) => x.kind)).toEqual(['가압류']);
    expect(r.mortgages.map((m) => m.maxClaim)).toEqual([240_000_000, 120_000_000, null]);
  });

  it('keeps mortgages whose amount cannot be read or is in foreign currency', () => {
    const r = normalizeRegistry({
      mortgages: [
        { maxClaim: '', line: '을구 1 근저당권설정' },
        { maxClaim: '미화 500,000달러', line: '을구 2 근저당권설정' },
      ],
    });
    expect(r.mortgages).toEqual([
      { maxClaim: null, line: '을구 1 근저당권설정' },
      { maxClaim: null, line: '을구 2 근저당권설정' },
    ]);
  });

  it.each(['미화 금500,000불', '미합중국통화 금1,300,000불', '미화 1,300,000.00', 'CNY 5,000,000', '금240.000.000원', '2번 근저당 금240,000,000원', '금240,000,00원', '2 240,000,000원', '2억 4천', '2', ''])(
    'treats %s as unreadable instead of a small won amount',
    (maxClaim) => {
      expect(normalizeRegistry({ mortgages: [{ maxClaim, line: '' }] }).mortgages).toEqual([{ maxClaim: null, line: '' }]);
    },
  );

  it.each([
    ['금240,000,000원', 240_000_000],
    ['금 2억4천만원', 240_000_000],
    ['채권최고액 금1억2,500만원', 125_000_000],
    ['금12억원정', 1_200_000_000],
    ['임차보증금 금10,000,000원 차임 금500,000원', 10_000_000],
    ['임차보증금 금50,000,000원 월 차임 금500,000원', 50_000_000],
    ['임차보증금 금50,000,000원 (월차임 금300,000원)', 50_000_000],
    ['보증금 금10,000,000원 / 차임 500,000원', 10_000_000],
    ['채권최고액: 금240,000,000원', 240_000_000],
    ['임대차보증금 금50,000,000원', 50_000_000],
    ['전세보증금 금50,000,000원', 50_000_000],
    ['일금240,000,000원', 240_000_000],
    ['₩240,000,000', 240_000_000],
    ['금240,000,000 원整', 240_000_000],
    ['금240,000,000원.', 240_000_000],
    ['1억2천5백만원', 125_000_000],
  ])('reads %s', (maxClaim, won) => {
    expect(normalizeRegistry({ mortgages: [{ maxClaim, line: '' }] }).mortgages[0].maxClaim).toBe(won);
  });

  it('hides people named in evidence lines but keeps owners and banks', () => {
    const r = normalizeRegistry({
      mortgages: [{ maxClaim: '', line: '1 근저당권설정 채무자 소유자A 근저당권자 가상은행' }],
      leases: [{ kind: '전세권', deposit: '', line: '2 전세권설정 전세권자 한가상' }],
    });
    expect(r.mortgages[0].line).toBe('1 근저당권설정 채무자 소유자A 근저당권자 가상은행');
    expect(r.leases[0].line).toBe('2 전세권설정 전세권자 개인');
  });

  it('reads registered leases', () => {
    const r = normalizeRegistry({
      leases: [
        { kind: '전세권', deposit: '금100,000,000원', line: '을구 2 전세권설정' },
        { kind: '임차권', deposit: '', line: '을구 3 주택임차권' },
        { kind: '지상권', deposit: '', line: '을구 4 지상권설정' },
      ],
    });
    expect(r.leases).toEqual([
      { kind: '전세권', deposit: 100_000_000, line: '을구 2 전세권설정' },
      { kind: '임차권', deposit: null, line: '을구 3 주택임차권' },
    ]);
  });

  it('survives garbage', () => {
    expect(normalizeRegistry(null)).toEqual({ owners: [], restrictions: [], mortgages: [], leases: [] });
  });
});

describe('REGISTRY_SCHEMA', () => {
  it('requires leases so the model cannot skip them silently', () => {
    expect(REGISTRY_SCHEMA.required).toContain('leases');
  });

  it('asks for the cause date separately so it is not returned as the receipt date', () => {
    const owner = REGISTRY_SCHEMA.properties.owners.items;
    expect(owner.required).toEqual(['name', 'causeDate', 'receiptNo', 'acquiredAt']);
    expect(Object.keys(owner.properties)).toEqual(owner.required);
  });
});

describe('checkRegistryText', () => {
  it('ok for current-valid registry', () => {
    expect(checkRegistryText('등기사항전부증명서(현재 유효사항) 갑구 을구')).toBe('ok');
  });
  it('notRegistry for other documents', () => {
    expect(checkRegistryText('건강검진 결과 통보서')).toBe('notRegistry');
  });
  it('includesCancelled for 말소사항 포함', () => {
    expect(checkRegistryText('등기사항전부증명서(말소사항 포함) 갑구')).toBe('includesCancelled');
  });
});
