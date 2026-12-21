import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findOwnerNames, hasTextLayer, maskPersonal, namesMatch } from './text';

const sample = readFileSync(new URL('./__fixtures__/sample.txt', import.meta.url), 'utf8');

describe('registry text', () => {
  it('finds owner name in 갑구', () => {
    expect(findOwnerNames(sample)).toEqual(['김가상']);
  });

  it('finds co-owners with 지분', () => {
    const t = '공유자 지분 2분의 1 이가상 900101-******* 공유자 지분 2분의 1 박가상 910202-*******';
    expect(findOwnerNames(t)).toEqual(['이가상', '박가상']);
  });

  it('masks names and resident numbers', () => {
    const masked = maskPersonal(sample, findOwnerNames(sample));
    expect(masked).not.toContain('김가상');
    expect(masked).not.toMatch(/800101-/);
    expect(masked).toContain('소유자A');
    expect(masked).toContain('채권최고액 금240,000,000원');
  });

  it('masks any person name right before a resident number', () => {
    const t = '가압류 채권자 최가상 750505-******* 근저당권자 가상은행';
    const m = maskPersonal(t, []);
    expect(m).not.toContain('최가상');
    expect(m).toContain('가상은행');
  });

  it('detects text layer', () => {
    expect(hasTextLayer(sample)).toBe(true);
    expect(hasTextLayer('   \n  ')).toBe(false);
  });

  it('compares contract name ignoring spaces', () => {
    expect(namesMatch(['김가상'], ' 김 가상 ')).toBe(true);
    expect(namesMatch(['김가상'], '김진짜')).toBe(false);
    expect(namesMatch(['김가상'], '')).toBeNull();
    expect(namesMatch([], '김가상')).toBeNull();
  });
});
