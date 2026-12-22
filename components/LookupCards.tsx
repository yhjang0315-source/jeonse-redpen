import { formatWon } from '@/lib/money';
import type { BuildingInfo, PriceBasis } from '@/lib/types';

export interface Lookup {
  building: BuildingInfo | null;
  price: PriceBasis | null;
  failures: ('building' | 'price')[];
}

const violationText = (v: boolean | null) => (v === null ? '자동 조회 불가 (정부24에서 확인)' : v ? '있음' : '없음');

export function LookupCards({ lookup }: { lookup: Lookup }) {
  const { building, price, failures } = lookup;
  return (
    <div className="excerpt">
      <dl>
        <dt>건물 용도</dt>
        <dd>{building ? building.usage : failures.includes('building') ? '조회 실패, 직접 확인' : '정보 없음'}</dd>
        <dt>전용면적</dt>
        <dd>{building?.areaM2 ? `${building.areaM2.toFixed(1)}㎡` : '정보 없음'}</dd>
        <dt>위반건축물</dt>
        <dd>{building ? violationText(building.isViolation) : '조회 실패, 직접 확인'}</dd>
        <dt>시세</dt>
        <dd>
          {price ? `${formatWon(price.value)} (${price.note})` : failures.includes('price') ? '조회 실패, 직접 확인' : '거래 기록 없음'}
        </dd>
      </dl>
      <p className="source">출처: 국토교통부 건축물대장·실거래가 (공공데이터포털){price?.basis === 'official' && ', 공시가격 (VWorld)'}</p>
    </div>
  );
}
