import { describe, expect, it } from 'vitest';
import { termsIn } from './glossary';

describe('termsIn', () => {
  it('does not report 압류 when it only appears inside 가압류', () => {
    expect(termsIn('갑구 3 가압류 기록')).toEqual(['갑구', '가압류']);
  });
  it('reports both when both appear on their own', () => {
    expect(termsIn('가압류와 압류')).toEqual(expect.arrayContaining(['가압류', '압류']));
  });
});
