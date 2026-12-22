import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extractPdfText, findOwnerNames, hasTextLayer, maskPersonal, namesMatch } from './text';

const sample = readFileSync(new URL('./__fixtures__/sample.txt', import.meta.url), 'utf8');

describe('registry text', () => {
  it('finds owner name in 갑구', () => {
    expect(findOwnerNames(sample)).toEqual(['김가상']);
  });

  it('finds co-owners with 지분', () => {
    const t = '공유자 지분 2분의 1 이가상 900101-******* 공유자 지분 2분의 1 박가상 910202-*******';
    expect(findOwnerNames(t)).toEqual(['이가상', '박가상']);
  });

  it('finds every co-owner when 공유자 is written only once', () => {
    const t = '공유자 지분 2분의 1 이가상 900101-******* 가상시 예시로 1 지분 2분의 1 박가상 910202-******* 가상시 예시로 2';
    expect(findOwnerNames(t)).toEqual(['이가상', '박가상']);
  });

  it('masks a debtor who is not the owner and has no resident number', () => {
    const m = maskPersonal('채권최고액 금240,000,000원 채무자 정가상 가상시 예시로 3 근저당권자 가상은행', ['김가상']);
    expect(m).not.toContain('정가상');
    expect(m).toContain('채무자 개인');
    expect(m).toContain('가상은행');
  });

  it('masks a name everywhere once it appears with a resident number', () => {
    const m = maskPersonal('전세권자 한가상 700101-******* 주요 등기사항 요약 전세권설정 한가상', []);
    expect(m).not.toContain('한가상');
  });

  it('masks right holders without a resident number, but keeps companies', () => {
    const m = maskPersonal('임차권자 한가상 가상시 근저당권자 주식회사가상은행', []);
    expect(m).not.toContain('한가상');
    expect(m).toContain('주식회사가상은행');
  });

  it('keeps the owner label when the debtor is the owner', () => {
    expect(maskPersonal('채무자 김가상 가상시', ['김가상'])).toBe('채무자 소유자A 가상시');
  });

  it('leaves the PDF bytes usable after reading the text', async () => {
    const pdf = new TextEncoder().encode(
      '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 9 9]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF',
    );
    const size = pdf.byteLength;
    await extractPdfText(pdf);
    expect(pdf.byteLength).toBe(size);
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

describe('maskPersonal for right holders', () => {
  it.each([
    ['임차권자 JOHN SMITH 850101-*******', '임차권자 개인 ******-*******'],
    ['전세권자 왕 가상 850101-*******', '전세권자 개인 ******-*******'],
    ['전세권자 한가상 850101-\n*******', '전세권자 개인 ******-*******'],
  ])('%s', (text, want) => {
    expect(maskPersonal(text, [])).toBe(want);
  });

  it('hides a long name everywhere it is repeated', () => {
    expect(maskPersonal('임차권자 스미스존가상 850101-******* 요약 스미스존가상', [])).not.toContain('스미스존');
  });

  it('keeps the owner label and bank names next to a corporate number', () => {
    expect(maskPersonal('채무자 김가상 근저당권자 주식회사가상은행 110111-1234567', ['김가상'])).toBe(
      '채무자 소유자A 근저당권자 주식회사가상은행 ******-*******',
    );
  });

  it.each([
    ['채무자 정가상 가상시 예시동 가상아파트 지상권자 박가상 700101-*******', '채무자 개인 가상시 예시동 가상아파트 지상권자 개인 ******-*******'],
    ['채무자 정가상 수탁자 가상신탁 110111-1234567', '채무자 개인 수탁자 가상신탁 ******-*******'],
    ['채무자 정가상 서울특별시 강남구 근저당권설정 이영희 850101-*******', '채무자 개인 서울특별시 강남구 근저당권설정 개인 ******-*******'],
    ['근저당권자 주식회사 가상대부 110111-1234567', '근저당권자 주식회사 가상대부 ******-*******'],
  ])('keeps what sits between a name and the next number: %s', (text, want) => {
    expect(maskPersonal(text, [])).toBe(want);
  });

  it('hides a repeated name whose spacing differs', () => {
    expect(maskPersonal('임차권자 WANG\nLI (왕리) 850101-******* 요약 WANG LI', [])).not.toContain('WANG');
    expect(maskPersonal('전세권자 왕\n가상 850101-******* 요약 왕 가상', [])).not.toContain('가상');
  });

  it('does not cut a short name out of other words', () => {
    expect(maskPersonal('임차권자 LI 800101-******* LIMITED LI', [])).toBe('임차권자 개인 ******-******* LIMITED 개인');
    expect(maskPersonal('임차권자 이 800101-******* 이 등기는', [])).toBe('임차권자 개인 ******-******* 이 등기는');
  });

  it('stays fast on a long run of spaces', () => {
    const start = performance.now();
    maskPersonal(`채무자 ${' '.repeat(50_000)}x`, []);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

it('finds the owner when the resident number is broken across lines', () => {
  expect(findOwnerNames('소유자 이전주 700101-******* 3 소유권이전 소유자 김가상 800101-\n*******')).toEqual(['이전주', '김가상']);
});
