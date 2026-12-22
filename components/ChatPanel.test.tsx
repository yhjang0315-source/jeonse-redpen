import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { ChatText } from './ChatPanel';

const html = (text: string) => renderToStaticMarkup(<ChatText text={text} />);

test('굵게 표시는 별표 없이 strong으로 보여준다', () => {
  expect(html('먼저 **근저당**을 보고 **보증금**을 보세요')).toBe(
    '먼저 <strong>근저당</strong>을 보고 <strong>보증금</strong>을 보세요',
  );
});

test('목록 별표와 제목 표시는 글머리로 바꾸거나 지운다', () => {
  expect(html('### 할 일\n* **확인**: 등기부\n  - 특약')).toBe('할 일\n• <strong>확인</strong>: 등기부\n  • 특약');
});

test('짝이 없는 별표와 HTML은 글자 그대로 둔다', () => {
  expect(html('2 ** 3 <b>')).toBe('2 ** 3 &lt;b&gt;');
});

test('한 글자 굵게가 이어져도 각각 굵게 표시한다', () => {
  expect(html('**갑**구와 **을**구')).toBe('<strong>갑</strong>구와 <strong>을</strong>구');
});
