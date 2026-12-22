import { extractText, getDocumentProxy } from 'unpdf';

export async function extractPdfText(buf: Uint8Array): Promise<string> {
  // pdf.js가 받은 버퍼를 비워 버리므로 복사본을 넘긴다. 원본은 이미지 PDF를 AI에 보낼 때 다시 쓴다.
  const pdf = await getDocumentProxy(buf.slice());
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

export function hasTextLayer(text: string): boolean {
  return text.replace(/\s/g, '').length >= 10;
}

// PDF의 좁은 칸에서는 번호가 "-" 뒤에서 줄이 바뀌기도 한다.
const RRN = String.raw`\d{6}\s*-\s*[\d*]{7}`;

// 갑구의 "소유자 홍길동 800101-*******", "공유자 지분 2분의 1 홍길동 800101-*******".
// 공유자가 여럿이면 "공유자"는 한 번만 나오고 "지분 …"만 되풀이될 수 있다.
const OWNER_RE = new RegExp(
  String.raw`(?:(?:소유자|공유자)(?:\s+지분\s+\S+\s+\S+)?|지분\s+\S+\s+\S+)\s+([가-힣]{2,5})\s+${RRN}`,
  'g',
);

export function findOwnerNames(text: string): string[] {
  return [...text.matchAll(OWNER_RE)].map((m) => m[1]);
}

const ORG_RE = /^(?:주식|유한)회사|(?:은행|금고|조합|공사|공단|보험|캐피탈|카드|건설|회사|기금|농협|수협|신협|대부|신탁|특별시|광역시)$/;
// "임차권자 JOHN SMITH 850101-*******"처럼 한글 2~5자가 아닌 이름도 잡는다. 네 단어까지만 보고, 다른 항목이 나오면 멈춘다.
const NAME_WORD = String.raw`(?:(?![가-힣]{0,6}권자|채무자|채권자|소유자|공유자|수탁자|권리자|설정|이전|목록)[^\d\s]){1,20}`;
const HOLDER_RE = new RegExp(
  String.raw`((?:채무자|채권자|전세권자|임차권자|근저당권자)\s{1,20})(${NAME_WORD}(?:\s{1,20}${NAME_WORD}){0,3}?)(\s{1,20}${RRN})`,
  'g',
);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function maskPersonal(text: string, names: string[]): string {
  // 소유자 외에도 주민번호 바로 앞의 사람 이름(채권자 등)은 모두 가린다.
  const others = new Set<string>();
  const hide = (m: string, label: string, name: string, rrn: string) => {
    if (names.includes(name) || ORG_RE.test(name)) return m;
    const plain = name.replace(/\s*\(.*$/, '');
    // 한 글자 이름까지 찾아 지우면 "이 등기는" 같은 말이 망가진다.
    if (name !== '개인' && plain.length > 1) others.add(plain);
    return `${label}개인${rrn}`;
  };
  let out = text.replace(HOLDER_RE, hide);
  out = out.replace(new RegExp(`()([가-힣]{2,5})(\\s+${RRN})`, 'g'), hide);
  out = out.replace(new RegExp(RRN, 'g'), '******-*******');
  // 같은 사람이 요약 페이지 등에 주민번호 없이 다시 나온다.
  for (const n of others) {
    const spaced = n.split(/\s+/).map(escape).join('\\s+');
    out = out.replace(new RegExp(`(?<![가-힣A-Za-z])${spaced}(?![가-힣A-Za-z])`, 'g'), '개인');
  }
  // 채무자 등은 주민번호 없이 이름만 나온다. 소유자와 같으면 아래에서 소유자 표시로 바꾼다.
  out = out.replace(/((?:채무자|채권자|전세권자|임차권자|근저당권자)\s+)(?!주식회사|유한회사|소유자)([가-힣]{2,5})(?![가-힣])/g, (m, label: string, name: string) =>
    names.includes(name) || ORG_RE.test(name) ? m : `${label}개인`,
  );
  names.forEach((name, i) => {
    out = out.split(name).join(`소유자${String.fromCharCode(65 + i)}`);
  });
  return out;
}

export function namesMatch(owners: string[], contractName: string): boolean | null {
  const name = contractName.replace(/\s/g, '');
  if (!name || owners.length === 0) return null;
  return owners.includes(name);
}
