import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sample = readFileSync(new URL('../../../lib/registry/__fixtures__/sample.txt', import.meta.url), 'utf8');

vi.mock('@/lib/ai/gemini', () => ({ askJson: vi.fn() }));
vi.mock('@/lib/registry/text', async (orig) => ({
  ...(await orig<typeof import('@/lib/registry/text')>()),
  extractPdfText: vi.fn(),
}));

import { askJson } from '@/lib/ai/gemini';
import { extractPdfText } from '@/lib/registry/text';
import { POST } from './route';

const ask = vi.mocked(askJson);
const extract = vi.mocked(extractPdfText);

function req(fields: Record<string, string> = {}) {
  const fd = new FormData();
  fd.append('file', new File([new Uint8Array([37, 80, 68, 70])], 'reg.pdf', { type: 'application/pdf' }));
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return new Request('http://x/api/registry', { method: 'POST', body: fd });
}

beforeEach(() => {
  ask.mockReset();
  extract.mockReset();
  ask.mockResolvedValue({
    owners: [{ name: '소유자A', acquiredAt: '2026-10-02' }],
    restrictions: [{ kind: '가압류', line: '갑구 3 가압류' }],
    mortgages: [{ maxClaim: '금240,000,000원', line: '을구 1 근저당' }],
  });
});

describe('POST /api/registry', () => {
  it('parses text PDF, sends only masked text, matches owner', async () => {
    extract.mockResolvedValue(sample);
    const body = await (await POST(req({ contractName: '김가상' }))).json();
    expect(body.status).toBe('ok');
    expect(body.ownerMatch).toBe(true);
    expect(body.registry.mortgages[0].maxClaim).toBe(240_000_000);
    const prompt = ask.mock.calls[0][0];
    expect(prompt).not.toContain('김가상');
    expect(prompt).not.toMatch(/800101-/);
    expect(ask.mock.calls[0][2]).toBeUndefined();
  });

  it('image PDF without consent asks for consent and does not call AI', async () => {
    extract.mockResolvedValue('');
    const body = await (await POST(req())).json();
    expect(body.status).toBe('needsImageConsent');
    expect(ask).not.toHaveBeenCalled();
  });

  it('image PDF with consent sends the file', async () => {
    extract.mockResolvedValue('');
    const body = await (await POST(req({ imageConsent: 'true' }))).json();
    expect(body.status).toBe('ok');
    expect(ask.mock.calls[0][2]?.mime).toBe('application/pdf');
  });

  it('rejects non-registry PDF', async () => {
    extract.mockResolvedValue('건강검진 결과 통보서 '.repeat(30));
    const body = await (await POST(req())).json();
    expect(body).toEqual({ status: 'error', message: '등기부등본 PDF가 아닌 것 같아요.' });
  });

  it('asks for 현재 유효사항 when 말소사항 포함', async () => {
    extract.mockResolvedValue(sample.replace('현재 유효사항', '말소사항 포함'));
    const body = await (await POST(req())).json();
    expect(body.status).toBe('error');
    expect(body.message).toContain('현재 유효사항');
  });

  it('AI failure → friendly error', async () => {
    extract.mockResolvedValue(sample);
    ask.mockRejectedValue(new Error('429'));
    const body = await (await POST(req())).json();
    expect(body.status).toBe('error');
    expect(body.message).toContain('잠시 후');
  });
});
