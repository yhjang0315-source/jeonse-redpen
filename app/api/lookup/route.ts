import { kindOf, pickMarketPrice, type Trade } from '@/lib/price';
import { getBuilding } from '@/lib/publicdata/building';
import { getOfficialPrice } from '@/lib/publicdata/officialPrice';
import { getTrades } from '@/lib/publicdata/trades';
import type { BuildingInfo } from '@/lib/types';

export async function GET(request: Request) {
  const p = new URL(request.url).searchParams;
  const admCd = p.get('admCd') ?? '';
  const bun = p.get('bun') ?? '';
  const ji = p.get('ji') ?? '';
  const jibunAddr = p.get('jibunAddr') ?? '';
  const unit = p.get('unit') ?? undefined;
  if (!/^\d{10}$/.test(admCd) || !/^\d{4}$/.test(bun) || !/^\d{4}$/.test(ji)) {
    return Response.json({ error: '주소 정보가 올바르지 않아요.' }, { status: 400 });
  }

  const failures: ('building' | 'price')[] = [];

  let building: BuildingInfo | null = null;
  try {
    building = await getBuilding(admCd, bun, ji, unit);
  } catch {
    failures.push('building');
  }

  const kind = building ? kindOf(building.usage) : null;
  const [trades, official] = await Promise.all([
    kind ? getTrades(admCd, kind, jibunAddr).catch(() => null) : Promise.resolve([] as Trade[]),
    getOfficialPrice(admCd, bun, ji, unit).catch(() => null),
  ]);
  const price = pickMarketPrice(trades ?? [], building?.areaM2 ?? null, official);
  if (!price && trades === null) failures.push('price');

  return Response.json({ building, price, failures });
}
