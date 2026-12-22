import { describe, expect, it } from 'vitest';
import { assess } from './assess';
import type { AssessInput, BuildingInfo, RegistryFacts } from '../types';

const EOK = 100_000_000;
const today = new Date('2026-12-21T00:00:00+09:00');

const building: BuildingInfo = {
  usage: '다세대주택',
  isViolation: false,
  isOfficetel: false,
  isMultiFamily: false,
  areaM2: 59,
};

function registry(mortgages: number[], extra: Partial<RegistryFacts> = {}): RegistryFacts {
  return {
    owners: [{ masked: '소유자A', acquiredAt: '2020-01-01' }],
    restrictions: [],
    mortgages: mortgages.map((m, i) => ({
      maxClaim: m,
      line: `을구 ${i + 1} 근저당권설정 채권최고액 금${m.toLocaleString()}원`,
    })),
    leases: [],
    ...extra,
  };
}

function input(over: Partial<AssessInput> = {}): AssessInput {
  return {
    deposit: 1.2 * EOK,
    registry: registry([1.2 * EOK]),
    ownerMatch: true,
    building,
    price: { value: 4 * EOK, basis: 'trade', note: '최근 12개월 실거래 3건 중앙값' },
    today,
    ...over,
  };
}

const find = (sigs: ReturnType<typeof assess>, id: string) => sigs.find((s) => s.id === id);

describe('debtRatio', () => {
  it('60% is green', () => {
    expect(find(assess(input()), 'debtRatio')?.level).toBe('green');
  });

  it('exactly 70% is yellow', () => {
    const r = assess(input({ registry: registry([1.6 * EOK]) }));
    expect(find(r, 'debtRatio')?.level).toBe('yellow');
  });

  it('82% is red with registry line and price in evidence', () => {
    const r = assess(input({ deposit: 0.88 * EOK, registry: registry([2.4 * EOK]) }));
    const s = find(r, 'debtRatio')!;
    expect(s.level).toBe('red');
    expect(s.evidence.some((e) => e.includes('을구'))).toBe(true);
    expect(s.evidence.some((e) => e.includes('4억'))).toBe(true);
  });

  it('sums multiple mortgages', () => {
    const r = assess(input({ registry: registry([1 * EOK, 1 * EOK]) }));
    // (2억 + 1.2억) / 4억 = 80%
    expect(find(r, 'debtRatio')?.level).toBe('red');
  });

  it('no price → no debtRatio, noPrice yellow', () => {
    const r = assess(input({ price: null }));
    expect(find(r, 'debtRatio')).toBeUndefined();
    expect(find(r, 'noPrice')?.level).toBe('yellow');
  });

  it('official basis is labelled', () => {
    const r = assess(input({ price: { value: 4 * EOK, basis: 'official', note: '공시가격 × 1.26' } }));
    expect(find(r, 'debtRatio')!.evidence.some((e) => e.includes('기준: 공시가격 추정'))).toBe(true);
  });
});

it('never gives a green ratio when the area is unknown', () => {
  const price = { value: 10 * EOK, basis: 'trade' as const, note: '전체 면적', areaUnknown: true };
  const r = find(assess(input({ price })), 'debtRatio')!;
  expect(r.level).toBe('yellow');
  expect(r.plain).toContain('면적');
});

describe('unreadable amounts and registered leases', () => {
  const unread = { maxClaim: null, line: '을구 9 근저당권설정' };

  it('never gives a green ratio when a mortgage amount is unreadable', () => {
    const s = find(assess(input({ registry: registry([], { mortgages: [unread] }) })), 'debtRatio')!;
    expect(s.level).toBe('yellow');
    expect(s.title).toContain('이상');
    expect(s.plain).toContain('금액을 읽지 못한');
    expect(s.evidence).toContain('을구 9 근저당권설정');
  });

  it('stays red when the known debt alone is already over the limit', () => {
    const r = registry([]);
    const s = find(assess(input({ registry: { ...r, mortgages: [{ maxClaim: 2.4 * EOK, line: '을구 1' }, unread] } })), 'debtRatio')!;
    expect(s.level).toBe('red');
    expect(s.title).toContain('이상');
  });

  it('says so when there is no price either', () => {
    const s = find(assess(input({ price: null, registry: registry([], { mortgages: [unread] }) })), 'noPrice')!;
    expect(s.evidence.join(' ')).toContain('을구 9 근저당권설정');
    expect(s.plain).toContain('금액을 읽지 못한');
  });

  it('임차권 → red and its deposit counts as debt', () => {
    const leases = [{ kind: '임차권' as const, deposit: 1.2 * EOK, line: '을구 3 주택임차권' }];
    const r = assess(input({ registry: registry([1.2 * EOK], { leases }) }));
    expect(find(r, 'lease')?.level).toBe('red');
    // (1.2억 + 1.2억 + 1.2억) / 4억 = 90%
    expect(find(r, 'debtRatio')?.title).toContain('90%');
    expect(find(r, 'debtRatio')?.evidence).toContain('을구 3 주택임차권');
    expect(find(r, 'debtRatio')?.evidence.join(' ')).toContain('지워지면');
  });

  it('전세권 → yellow, unreadable deposit blocks green', () => {
    const leases = [{ kind: '전세권' as const, deposit: null, line: '을구 2 전세권설정' }];
    const r = assess(input({ registry: registry([], { leases }) }));
    expect(find(r, 'lease')?.level).toBe('yellow');
    expect(find(r, 'debtRatio')?.level).toBe('yellow');
    // 못 읽은 금액은 비율에 안 들어갔으니, 지워져도 비율은 그대로다.
    expect(find(r, 'debtRatio')?.evidence.join(' ')).not.toContain('지워지면');
  });

  it('no leases → no lease signal', () => {
    expect(find(assess(input()), 'lease')).toBeUndefined();
  });
});

describe('other signals', () => {
  it('가압류 → restriction red', () => {
    const r = assess(
      input({ registry: registry([], { restrictions: [{ kind: '가압류', line: '갑구 3 가압류' }] }) }),
    );
    expect(find(r, 'restriction')?.level).toBe('red');
  });

  it('violation true → red, null → yellow pointing to 정부24', () => {
    expect(find(assess(input({ building: { ...building, isViolation: true } })), 'violation')?.level).toBe('red');
    const unknown = find(assess(input({ building: { ...building, isViolation: null } })), 'violation')!;
    expect(unknown.level).toBe('yellow');
    expect(unknown.todo).toContain('정부24');
  });

  it('officetel → info, not nonResidential', () => {
    const r = assess(input({ building: { ...building, usage: '업무시설', isOfficetel: true } }));
    expect(find(r, 'officetel')?.level).toBe('info');
    expect(find(r, 'nonResidential')).toBeUndefined();
  });

  it('building null → yellow violation asking to check 정부24', () => {
    const s = find(assess(input({ building: null })), 'violation')!;
    expect(s.level).toBe('yellow');
    expect(s.todo).toContain('정부24');
  });

  it('근린생활시설 → nonResidential yellow', () => {
    const r = assess(input({ building: { ...building, usage: '제2종근린생활시설' } }));
    expect(find(r, 'nonResidential')?.level).toBe('yellow');
  });

  it('transfer 89 days ago → yellow, 91 days ago → none', () => {
    const at = (days: number) =>
      new Date(today.getTime() - days * 86_400_000).toISOString().slice(0, 10);
    const r89 = assess(input({ registry: registry([], { owners: [{ masked: '소유자A', acquiredAt: at(89) }] }) }));
    const r91 = assess(input({ registry: registry([], { owners: [{ masked: '소유자A', acquiredAt: at(91) }] }) }));
    expect(find(r89, 'recentTransfer')?.level).toBe('yellow');
    expect(find(r91, 'recentTransfer')).toBeUndefined();
  });

  it('ownerMatch false → red, null → yellow asking to compare', () => {
    expect(find(assess(input({ ownerMatch: false })), 'ownerMatch')?.level).toBe('red');
    const n = find(assess(input({ ownerMatch: null })), 'ownerMatch')!;
    expect(n.level).toBe('yellow');
    expect(n.todo).toContain('계약서');
  });

  it('multiFamily → yellow', () => {
    const r = assess(input({ building: { ...building, isMultiFamily: true } }));
    expect(find(r, 'multiFamily')?.level).toBe('yellow');
  });

  it('red signals come first', () => {
    const r = assess(input({ ownerMatch: false }));
    expect(r[0].level).toBe('red');
  });

  it('every signal has plain, evidence and todo', () => {
    for (const s of assess(input({ ownerMatch: null, price: null }))) {
      expect(s.plain.length).toBeGreaterThan(0);
      expect(s.todo.length).toBeGreaterThan(0);
      expect(Array.isArray(s.evidence)).toBe(true);
    }
  });
});
