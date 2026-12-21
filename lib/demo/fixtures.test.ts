import { describe, expect, it } from 'vitest';
import { assess } from '../rules/assess';
import { DEMO_CASES } from './fixtures';

const today = new Date('2026-12-21T00:00:00+09:00');
const run = (id: 'risky' | 'safe') => {
  const c = DEMO_CASES.find((d) => d.id === id)!;
  return assess({ deposit: c.deposit, registry: c.registry, ownerMatch: c.ownerMatch, building: c.building, price: c.price, today });
};

describe('DEMO_CASES', () => {
  it('risky case has debtRatio and restriction red', () => {
    const red = run('risky').filter((s) => s.level === 'red').map((s) => s.id);
    expect(red).toEqual(expect.arrayContaining(['debtRatio', 'restriction']));
  });

  it('safe case has no red', () => {
    expect(run('safe').filter((s) => s.level === 'red')).toEqual([]);
  });

  it('uses fictional addresses only', () => {
    for (const c of DEMO_CASES) expect(c.address.roadAddr).toContain('가상');
  });
});
