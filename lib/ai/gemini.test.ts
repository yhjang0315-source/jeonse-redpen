import { beforeEach, describe, expect, it, vi } from 'vitest';

// 실제 호출에서 본 동작: 모델이 자주 503 "high demand"를 내고, 몇 초 뒤나 다른 모델은 된다.
const generateContent = vi.fn();
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

import { askJson, askText } from './gemini';

const busy = () => Object.assign(new Error('{"error":{"code":503,"status":"UNAVAILABLE"}}'), { status: 503 });

beforeEach(() => {
  generateContent.mockReset();
  process.env.GEMINI_API_KEY = 'test';
});

describe('gemini fallback', () => {
  it('askJson retries a 503 on another model', async () => {
    generateContent.mockRejectedValueOnce(busy()).mockResolvedValueOnce({ text: '{"ok":true}' });
    await expect(askJson('p', {})).resolves.toEqual({ ok: true });
    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(generateContent.mock.calls[1][0].model).not.toBe(generateContent.mock.calls[0][0].model);
  });

  it('askText retries a 429 too', async () => {
    const limited = Object.assign(new Error('{"error":{"code":429}}'), { status: 429 });
    generateContent.mockRejectedValueOnce(limited).mockResolvedValueOnce({ text: '답' });
    await expect(askText('s', [{ role: 'user', text: 'q' }])).resolves.toBe('답');
  });

  it('does not retry a request error such as 400', async () => {
    generateContent.mockRejectedValue(Object.assign(new Error('{"error":{"code":400}}'), { status: 400 }));
    await expect(askJson('p', {})).rejects.toThrow('400');
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it('treats 504 DEADLINE_EXCEEDED as busy', async () => {
    const late = Object.assign(new Error('{"error":{"code":504,"status":"DEADLINE_EXCEEDED"}}'), { status: 504 });
    generateContent.mockRejectedValueOnce(late).mockResolvedValueOnce({ text: '{"ok":1}' });
    await expect(askJson('p', {})).resolves.toEqual({ ok: 1 });
  });

  it('keeps trying through a long busy spell, then gives up', async () => {
    vi.useFakeTimers();
    try {
      generateContent.mockRejectedValue(busy());
      const p = askJson('p', {}).catch((e: Error) => e);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(String(await p)).toContain('503');
      expect(generateContent.mock.calls.length).toBeGreaterThanOrEqual(5);
      expect(generateContent.mock.calls.length).toBeLessThanOrEqual(6);
    } finally {
      vi.useRealTimers();
    }
  });

  it('sets a per-call timeout', async () => {
    generateContent.mockResolvedValueOnce({ text: 'null' });
    await askJson('p', {});
    expect(generateContent.mock.calls[0][0].config.httpOptions.timeout).toBeGreaterThan(0);
  });
});
