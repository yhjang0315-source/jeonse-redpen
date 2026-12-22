import { parseWon } from '../money';
import type { LeaseKind, RegistryFacts, RestrictionKind } from '../types';
import { maskPersonal } from './text';

const KINDS: RestrictionKind[] = ['압류', '가압류', '가처분', '경매개시결정', '가등기', '신탁'];
const LEASE_KINDS: LeaseKind[] = ['전세권', '임차권'];

export const REGISTRY_PROMPT = `다음 문서가 부동산 등기사항전부증명서인지 확인하고, 맞다면 아래 항목을 JSON으로 뽑으세요. 없는 항목은 빈 배열. 추측하지 말고 문서에 있는 것만.
- isRegistry: 부동산 등기사항전부증명서이면 true
- includesCancelled: 제목에 "말소사항 포함"이 있으면 true
- owners: 갑구의 현재 소유자(또는 공유자)마다 { name: 실제 이름 대신 순서대로 "소유자A", "소유자B", causeDate: 등기원인 칸의 날짜(매매 등 계약일) YYYY-MM-DD, receiptNo: 접수 칸의 접수번호(예: "제12345호"), acquiredAt: 접수 칸에서 그 접수번호와 함께 적힌 접수일 YYYY-MM-DD(등기원인 날짜가 아님) }
- restrictions: 갑구의 압류, 가압류, 가처분, 경매개시결정, 가등기, 신탁 등기마다 { kind: 그중 하나, line: 해당 등기의 원문 한 줄 요약(순위번호 포함) }
- mortgages: 을구의 근저당권·저당권마다(전세권을 목적으로 한 전세권근저당권은 제외) { maxClaim: 채권최고액(저당권은 채권액) 원문 그대로(예: "금240,000,000원". 외화면 통화까지), line: 원문 한 줄 요약(순위번호 포함) }
- leases: 을구의 전세권, 임차권(주택임차권·상가건물임차권·임차권등기명령 포함)마다 { kind: "전세권" 또는 "임차권", deposit: 전세금 또는 임차보증금 원문 그대로, line: 원문 한 줄 요약(순위번호 포함) }
금액을 읽을 수 없으면 그 칸만 빈 문자열로 두고 항목은 빼지 마세요. line에는 사람 이름과 주민등록번호 대신 "개인"이라고 쓰세요(소유자A 같은 표시와 회사·은행 이름은 그대로).`;

export const REGISTRY_SCHEMA = {
  type: 'object',
  properties: {
    isRegistry: { type: 'boolean' },
    includesCancelled: { type: 'boolean' },
    owners: {
      type: 'array',
      // causeDate와 receiptNo는 쓰지 않는다. 따로 묻지 않으면 AI가 등기원인 날짜를 접수일로 답할 때가 있다.
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          causeDate: { type: 'string' },
          receiptNo: { type: 'string' },
          acquiredAt: { type: 'string' },
        },
        required: ['name', 'causeDate', 'receiptNo', 'acquiredAt'],
      },
    },
    restrictions: {
      type: 'array',
      items: { type: 'object', properties: { kind: { type: 'string', enum: KINDS }, line: { type: 'string' } }, required: ['kind', 'line'] },
    },
    mortgages: {
      type: 'array',
      items: { type: 'object', properties: { maxClaim: { type: 'string' }, line: { type: 'string' } }, required: ['maxClaim', 'line'] },
    },
    leases: {
      type: 'array',
      items: {
        type: 'object',
        properties: { kind: { type: 'string', enum: LEASE_KINDS }, deposit: { type: 'string' }, line: { type: 'string' } },
        required: ['kind', 'deposit', 'line'],
      },
    },
  },
  required: ['owners', 'restrictions', 'mortgages', 'leases'],
};

type Raw = {
  owners?: { name?: unknown; acquiredAt?: unknown }[];
  restrictions?: { kind?: unknown; line?: unknown }[];
  mortgages?: { maxClaim?: unknown; line?: unknown }[];
  leases?: { kind?: unknown; deposit?: unknown; line?: unknown }[];
};

const arr = <T>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : []);

// 외화("500,000불")나 잘못 읽힌 숫자("240.000.000")를 원으로 치면 빚이 실제보다 훨씬 작아진다.
// 원화 표기로만 된 것이 아니거나 100만 원이 안 되면 못 읽은 것으로 둔다.
const WON_RE =
  /^(?:(?:채권최고액|채권액|전세금|(?:임대차|임차|전세)?보증금):?)?(?:일?금|₩)?(?:\d{1,3}(?:,\d{3})+|\d+|(?:(?:\d{1,3}(?:,\d{3})+|\d+)[억천백만]+)+(?<=[억만]))원?[정整]?\.?$/;
const MIN_WON = 1_000_000;

function amount(v: unknown): number | null {
  const raw = String(v ?? '');
  const s = raw.replace(/\s/g, '').replace(/[,(/]*월?(?:차임|월세).*$/, '');
  // "2 240,000,000원"은 순위번호가 금액에 붙은 것이라 믿을 수 없다.
  const n = WON_RE.test(s) && !/\d\s+\d/.test(raw.replace(/차임[\s\S]*$/, '')) ? parseWon(s) : null;
  return n !== null && n >= MIN_WON ? n : null;
}

const cleanLine = (v: unknown) => maskPersonal(String(v ?? ''), []);

export function normalizeRegistry(raw: unknown): RegistryFacts {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Raw;
  return {
    owners: arr(r.owners)
      .filter((o) => typeof o.acquiredAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.acquiredAt))
      .map((o) => ({ masked: String(o.name ?? ''), acquiredAt: o.acquiredAt as string })),
    restrictions: arr(r.restrictions)
      .filter((x) => KINDS.includes(x.kind as RestrictionKind))
      .map((x) => ({ kind: x.kind as RestrictionKind, line: cleanLine(x.line) })),
    mortgages: arr(r.mortgages)
      .map((m) => ({ maxClaim: amount(m.maxClaim), line: cleanLine(m.line) })),
    leases: arr(r.leases)
      .filter((x) => LEASE_KINDS.includes(x.kind as LeaseKind))
      .map((x) => ({ kind: x.kind as LeaseKind, deposit: amount(x.deposit), line: cleanLine(x.line) })),
  };
}

export function checkRegistryText(text: string): 'ok' | 'notRegistry' | 'includesCancelled' {
  const t = text.replace(/\s/g, '');
  if (!t.includes('등기사항전부증명서')) return 'notRegistry';
  if (t.includes('말소사항포함')) return 'includesCancelled';
  return 'ok';
}
