import { describe, expect, it } from 'vitest';
import { kindOf, pickMarketPrice } from './price';

const EOK = 100_000_000;
const t = (areaM2: number, price: number) => ({ areaM2, price, ymd: '2026-11-01' });

describe('pickMarketPrice', () => {
  it('median of trades within ±10% area', () => {
    const p = pickMarketPrice([t(80, 3 * EOK), t(86, 3.4 * EOK), t(84, 3.2 * EOK), t(120, 6 * EOK)], 84, null);
    expect(p).toMatchObject({ value: 3.2 * EOK, basis: 'trade' });
    expect(p!.note).toContain('3건');
  });

  it('even count → mean of middle two', () => {
    expect(pickMarketPrice([t(84, 3 * EOK), t(84, 4 * EOK)], 84, null)!.value).toBe(3.5 * EOK);
  });

  it('no matching area → official × 1.26', () => {
    const p = pickMarketPrice([t(120, 6 * EOK)], 84, 3 * EOK);
    expect(p).toMatchObject({ value: 3.78 * EOK, basis: 'official' });
  });

  it('unknown area uses all trades', () => {
    const p = pickMarketPrice([t(50, 2 * EOK)], null, null)!;
    expect(p.value).toBe(2 * EOK);
    expect(p.areaUnknown).toBe(true);
    expect(p.note).not.toContain('비슷한 면적');
  });

  it('nothing → null', () => {
    expect(pickMarketPrice([], 84, null)).toBeNull();
  });
});

describe('kindOf', () => {
  it.each([
    ['아파트', 'apt'],
    ['오피스텔', 'offi'],
    ['업무시설(오피스텔)', 'offi'],
    ['다세대주택', 'rh'],
    ['연립주택', 'rh'],
    ['다가구주택', 'sh'],
    ['단독주택', 'sh'],
    ['제2종근린생활시설', null],
  ])('%s → %s', (usage, kind) => expect(kindOf(usage)).toBe(kind));
});
