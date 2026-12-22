import type { AddressHit, BuildingInfo, PriceBasis, RegistryFacts } from '../types';

export interface DemoCase {
  id: 'risky' | 'safe';
  label: string;
  address: AddressHit;
  unit: string;
  deposit: number;
  ownerMatch: boolean | null;
  building: BuildingInfo;
  price: PriceBasis;
  registry: RegistryFacts;
}

// 시연용 가상 데이터. 실제 주소·인물과 관계없음.
export const DEMO_CASES: DemoCase[] = [
  {
    id: 'risky',
    label: '위험한 집 예시',
    address: {
      roadAddr: '가상시 예시구 예시로 12 (예시동, 가상빌라)',
      jibunAddr: '가상시 예시구 예시동 123-4 가상빌라',
      admCd: '0000000000',
      bun: '0123',
      ji: '0004',
      buildingName: '가상빌라',
    },
    unit: '302',
    deposit: 180_000_000,
    ownerMatch: null,
    building: { usage: '다세대주택', isViolation: true, isOfficetel: false, isMultiFamily: false, areaM2: 49.5 },
    price: { value: 300_000_000, basis: 'trade', note: '최근 12개월 같은 동 비슷한 면적 매매 4건 중앙값' },
    registry: {
      owners: [{ masked: '소유자A', acquiredAt: '2026-10-02' }],
      restrictions: [{ kind: '가압류', line: '갑구 3 가압류 2026년11월3일 청구금액 금30,000,000원 채권자 주식회사가상캐피탈' }],
      mortgages: [{ maxClaim: 156_000_000, line: '을구 1 근저당권설정 2026년10월2일 채권최고액 금156,000,000원 근저당권자 가상은행' }],
      leases: [],
    },
  },
  {
    id: 'safe',
    label: '비교적 안전한 집 예시',
    address: {
      roadAddr: '가상시 예시구 평온로 45 (평온동, 가상아파트)',
      jibunAddr: '가상시 예시구 평온동 45 가상아파트',
      admCd: '0000000000',
      bun: '0045',
      ji: '0000',
      buildingName: '가상아파트',
    },
    unit: '1104',
    deposit: 250_000_000,
    ownerMatch: true,
    building: { usage: '아파트', isViolation: false, isOfficetel: false, isMultiFamily: false, areaM2: 59.9 },
    price: { value: 520_000_000, basis: 'trade', note: '최근 12개월 같은 동 비슷한 면적 매매 7건 중앙값' },
    registry: {
      owners: [{ masked: '소유자A', acquiredAt: '2018-04-20' }],
      restrictions: [],
      mortgages: [{ maxClaim: 60_000_000, line: '을구 2 근저당권설정 2018년4월20일 채권최고액 금60,000,000원 근저당권자 가상은행' }],
      leases: [],
    },
  },
];
