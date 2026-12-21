import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/publicdata/building', () => ({ getBuilding: vi.fn() }));
vi.mock('@/lib/publicdata/trades', () => ({ getTrades: vi.fn() }));
vi.mock('@/lib/publicdata/officialPrice', () => ({ getOfficialPrice: vi.fn() }));

import { getBuilding } from '@/lib/publicdata/building';
import { getTrades } from '@/lib/publicdata/trades';
import { getOfficialPrice } from '@/lib/publicdata/officialPrice';
import { GET } from './route';

const EOK = 100_000_000;
const url = 'http://x/api/lookup?admCd=1150010300&bun=0123&ji=0004&unit=302&jibunAddr=' +
  encodeURIComponent('서울특별시 강서구 화곡동 123-4');

beforeEach(() => {
  vi.mocked(getBuilding).mockResolvedValue({ usage: '다세대주택', isViolation: null, isOfficetel: false, isMultiFamily: false, areaM2: 59 });
  vi.mocked(getTrades).mockResolvedValue([{ areaM2: 59, price: 3 * EOK, ymd: '2026-11-01' }]);
  vi.mocked(getOfficialPrice).mockResolvedValue(2 * EOK);
});

describe('GET /api/lookup', () => {
  it('returns building and trade price', async () => {
    const body = await (await GET(new Request(url))).json();
    expect(body.building.usage).toBe('다세대주택');
    expect(body.price).toMatchObject({ value: 3 * EOK, basis: 'trade' });
    expect(body.failures).toEqual([]);
    expect(vi.mocked(getTrades).mock.calls[0][1]).toBe('rh');
  });

  it('building failure is reported, price still computed from official', async () => {
    vi.mocked(getBuilding).mockRejectedValue(new Error('timeout'));
    const body = await (await GET(new Request(url))).json();
    expect(body.building).toBeNull();
    expect(body.failures).toContain('building');
    expect(body.price).toMatchObject({ basis: 'official' });
  });

  it('price sources failing → price null and failure listed', async () => {
    vi.mocked(getTrades).mockRejectedValue(new Error('500'));
    vi.mocked(getOfficialPrice).mockRejectedValue(new Error('500'));
    const body = await (await GET(new Request(url))).json();
    expect(body.price).toBeNull();
    expect(body.failures).toContain('price');
    expect(body.building).not.toBeNull();
  });

  it('building failure + no official price → price failure recorded', async () => {
    vi.mocked(getBuilding).mockRejectedValue(new Error('timeout'));
    vi.mocked(getOfficialPrice).mockResolvedValue(null);
    const body = await (await GET(new Request(url))).json();
    expect(body.price).toBeNull();
    expect(body.failures).toEqual(['building', 'price']);
  });

  it('passes 동 to building lookup', async () => {
    await GET(new Request(url + '&dong=101'));
    expect(vi.mocked(getBuilding).mock.calls[0][4]).toBe('101');
  });

  it('missing params → 400', async () => {
    expect((await GET(new Request('http://x/api/lookup'))).status).toBe(400);
  });
});
