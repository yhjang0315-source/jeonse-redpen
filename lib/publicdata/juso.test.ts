import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchAddress } from './juso';

const fixture = readFileSync(new URL('./__fixtures__/juso.json', import.meta.url), 'utf8');

afterEach(() => vi.unstubAllGlobals());

describe('searchAddress', () => {
  it('maps juso response to AddressHit with padded bun/ji', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(fixture));
    vi.stubGlobal('fetch', fetchMock);
    const [hit] = await searchAddress('예시로 12');
    expect(hit).toEqual({
      roadAddr: '서울특별시 강서구 예시로 12 (화곡동, 예시빌라)',
      jibunAddr: '서울특별시 강서구 화곡동 123-4 예시빌라',
      admCd: '1150010300',
      bun: '0123',
      ji: '0004',
      buildingName: '예시빌라',
    });
    expect(String(fetchMock.mock.calls[0][0])).toContain('keyword=');
  });

  it('empty query → [] without fetch', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(await searchAddress('  ')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('API error code → throws', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ results: { common: { errorCode: 'E0001', errorMessage: '승인되지 않은 KEY' }, juso: null } })),
      ),
    );
    await expect(searchAddress('예시로')).rejects.toThrow('승인되지 않은 KEY');
  });
});
