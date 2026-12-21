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
  const unit = p.get('unit') || undefined;
  const dong = p.get('dong') || undefined;
  if (!/^\d{10}$/.test(admCd) || !/^\d{4}$/.test(bun) || !/^\d{4}$/.test(ji)) {
    return Response.json({ error: '주소 정보가 올바르지 않아요.' }, { status: 400 });
  }

  const failures: ('building' | 'price')[] = [];

  let building: BuildingInfo | null = null;
  try {
    building = await getBuilding(admCd, bun, ji, unit, dong);
  } catch (e) {
    console.error('lookup building failed:', (e as Error).message);
    failures.push('building');
  }

  const kind = building ? kindOf(building.usage) : null;
  let sourceFailed = failures.includes('building');
  const [trades, official] = await Promise.all([
    kind
      ? getTrades(admCd, kind, jibunAddr).catch((e) => {
          console.error('lookup trades failed:', (e as Error).message);
          sourceFailed = true;
          return [] as Trade[];
        })
      : Promise.resolve([] as Trade[]),
    getOfficialPrice(admCd, bun, ji, unit, dong).catch((e) => {
      console.error('lookup official price failed:', (e as Error).message);
      sourceFailed = true;
      return null;
    }),
  ]);
  const price = pickMarketPrice(trades, building?.areaM2 ?? null, official);
  if (!price && sourceFailed) failures.push('price');

  return Response.json({ building, price, failures });
}
