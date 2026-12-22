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
        { maxClaim: '', line: '' },
      ],
    });
    expect(r.mortgages).toEqual([
      { maxClaim: null, line: '을구 1 근저당권설정' },
      { maxClaim: null, line: '을구 2 근저당권설정' },
    ]);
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
