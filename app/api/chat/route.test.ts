import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/ai/gemini', () => ({ askText: vi.fn() }));

import { askText } from '@/lib/ai/gemini';
import { POST } from './route';

const ask = vi.mocked(askText);

const signals = [{ id: 'debtRatio', level: 'red', title: '빚+보증금이 시세의 82%', plain: 'p', evidence: [], todo: 't' }];

function req(messages: { role: 'user' | 'model'; text: string }[]) {
  return new Request('http://x/api/chat', {
    method: 'POST',
    body: JSON.stringify({ signals, facts: { deposit: 1 }, messages }),
  });
}

beforeEach(() => {
  ask.mockReset();
  ask.mockResolvedValue('답변');
});

describe('POST /api/chat', () => {
  it('sends system rules and signals, returns text', async () => {
    const body = await (await POST(req([{ role: 'user', text: '근저당이 뭐예요?' }]))).json();
    expect(body).toEqual({ text: '답변' });
    const [system] = ask.mock.calls[0];
    expect(system).toContain('안전하다고 단정하지');
    expect(system).toContain('빚+보증금이 시세의 82%');
  });

  it('keeps only the last 20 messages', async () => {
    const many = Array.from({ length: 25 }, (_, i) => ({ role: 'user' as const, text: `q${i}` }));
    await POST(req(many));
    const sent = ask.mock.calls[0][1];
    expect(sent).toHaveLength(20);
    expect(sent[0].text).toBe('q5');
  });

  it('too-long message → 400 without calling AI', async () => {
    expect((await POST(req([{ role: 'user', text: 'x'.repeat(501) }]))).status).toBe(400);
    expect(ask).not.toHaveBeenCalled();
  });

  it('long AI answers in history do not block the next question', async () => {
    const res = await POST(req([
      { role: 'user', text: '?' },
      { role: 'model', text: 'a'.repeat(1500) },
      { role: 'user', text: '다음 질문' },
    ]));
    expect(res.status).toBe(200);
  });

  it('cuts very long AI answers in history instead of blocking the chat', async () => {
    const res = await POST(req([
      { role: 'model', text: 'a'.repeat(5000) },
      { role: 'user', text: '다음 질문' },
    ]));
    expect(res.status).toBe(200);
    expect(ask.mock.calls[0][1][0].text).toHaveLength(4000);
  });

  it('malformed JSON → 400', async () => {
    const r = new Request('http://x/api/chat', { method: 'POST', body: '{oops' });
    expect((await POST(r)).status).toBe(400);
  });

  it('oversized context → 400', async () => {
    const r = new Request('http://x/api/chat', {
      method: 'POST',
      body: JSON.stringify({ signals, facts: { junk: 'x'.repeat(20000) }, messages: [{ role: 'user', text: '?' }] }),
    });
    expect((await POST(r)).status).toBe(400);
  });

  it('empty messages → 400', async () => {
    expect((await POST(req([]))).status).toBe(400);
  });

  it('AI failure → friendly message', async () => {
    ask.mockRejectedValue(new Error('429'));
    const body = await (await POST(req([{ role: 'user', text: '?' }]))).json();
    expect(body.text).toContain('잠시 후');
  });
});
