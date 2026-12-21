import { describe, expect, it } from 'vitest';
import { parseWon, formatWon } from './money';

describe('parseWon', () => {
  it('digits with commas', () => expect(parseWon('금240,000,000원')).toBe(240_000_000));
  it('억 and 천만', () => expect(parseWon('금 2억4천만원')).toBe(240_000_000));
  it('억 only', () => expect(parseWon('금2억원')).toBe(200_000_000));
  it('억 + 만 digits', () => expect(parseWon('금1억2,500만원')).toBe(125_000_000));
  it('백 inside 만', () => expect(parseWon('금 2억4천5백만원')).toBe(245_000_000));
  it('억 + 백만', () => expect(parseWon('금1억5백만원')).toBe(105_000_000));
  it('no number → null', () => expect(parseWon('없음')).toBeNull());
});

describe('formatWon', () => {
  it('억 and 만', () => expect(formatWon(240_000_000)).toBe('2억 4,000만 원'));
  it('whole 억', () => expect(formatWon(400_000_000)).toBe('4억 원'));
  it('under 1억', () => expect(formatWon(88_000_000)).toBe('8,800만 원'));
});
