export type Level = 'red' | 'yellow' | 'green' | 'info';

export type SignalId =
  | 'debtRatio'
  | 'restriction'
  | 'violation'
  | 'nonResidential'
  | 'officetel'
  | 'recentTransfer'
  | 'ownerMatch'
  | 'noPrice'
  | 'multiFamily'
  | 'lease';

export interface Signal {
  id: SignalId;
  level: Level;
  title: string;
  plain: string;
  evidence: string[];
  todo: string;
}

export type RestrictionKind = '압류' | '가압류' | '가처분' | '경매개시결정' | '가등기' | '신탁';

export type LeaseKind = '전세권' | '임차권';

export interface RegistryFacts {
  owners: { masked: string; acquiredAt: string /* YYYY-MM-DD */ }[];
  restrictions: { kind: RestrictionKind; line: string }[];
  // 금액이 null이면 AI나 코드가 읽지 못한 것이다. 0원으로 치지 말고 사용자에게 알린다.
  mortgages: { maxClaim: number | null; line: string }[];
  leases: { kind: LeaseKind; deposit: number | null; line: string }[];
}

export interface BuildingInfo {
  usage: string;
  isViolation: boolean | null;
  isOfficetel: boolean;
  isMultiFamily: boolean;
  areaM2: number | null;
}

export interface PriceBasis {
  value: number;
  basis: 'trade' | 'official';
  note: string;
  areaUnknown?: boolean; // 면적을 몰라 모든 면적의 거래로 계산함
}

export interface AssessInput {
  deposit: number;
  registry: RegistryFacts;
  ownerMatch: boolean | null;
  building: BuildingInfo | null;
  price: PriceBasis | null;
  today: Date;
}

export interface AddressHit {
  roadAddr: string;
  jibunAddr: string;
  admCd: string; // 10자리 법정동코드
  bun: string; // 4자리 0채움
  ji: string; // 4자리 0채움
  buildingName: string;
}
