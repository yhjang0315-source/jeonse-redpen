// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SignalCard } from './SignalCard';
import { ResultView } from './ResultView';
import type { Signal } from '@/lib/types';

afterEach(cleanup);

const signal: Signal = {
  id: 'debtRatio',
  level: 'red',
  title: '빚+보증금이 시세의 82%',
  plain: '집이 경매로 넘어가면 보증금 일부를 못 돌려받을 수 있어요.',
  evidence: ['을구 1 근저당권설정 채권최고액 금240,000,000원'],
  todo: '전세보증보험 가입이 되는지 먼저 확인하세요.',
};

describe('SignalCard', () => {
  it('renders plain, evidence and todo', () => {
    render(<SignalCard signal={signal} />);
    expect(screen.getByText(signal.plain)).toBeTruthy();
    expect(screen.getByText(signal.evidence[0])).toBeTruthy();
    expect(screen.getByText(signal.todo)).toBeTruthy();
  });

  it('offers glossary for terms in the card and shows the meaning on click', () => {
    render(<SignalCard signal={signal} />);
    fireEvent.click(screen.getByRole('button', { name: '근저당 뜻 보기' }));
    expect(screen.getByText(/돈을 빌려준 은행/)).toBeTruthy();
  });

  it('labels level for screen readers', () => {
    render(<SignalCard signal={signal} />);
    expect(screen.getByText('위험')).toBeTruthy();
  });
});

describe('ResultView', () => {
  it('shows counts and the legal disclaimer', () => {
    render(<ResultView signals={[signal, { ...signal, id: 'noPrice', level: 'yellow' }]} />);
    expect(screen.getByText('참고용 정보이며 법률 조언이 아닙니다.')).toBeTruthy();
    expect(screen.getByText('위험 1')).toBeTruthy();
    expect(screen.getByText('주의 1')).toBeTruthy();
  });
});
