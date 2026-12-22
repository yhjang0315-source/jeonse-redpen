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

// 갑구의 "소유자 홍길동 800101-*******", "공유자 지분 2분의 1 홍길동 800101-*******".
// 공유자가 여럿이면 "공유자"는 한 번만 나오고 "지분 …"만 되풀이될 수 있다.
const OWNER_RE = /(?:(?:소유자|공유자)(?:\s+지분\s+\S+\s+\S+)?|지분\s+\S+\s+\S+)\s+([가-힣]{2,5})\s+\d{6}-[\d*]{7}/g;

export function findOwnerNames(text: string): string[] {
  return [...text.matchAll(OWNER_RE)].map((m) => m[1]);
}

const ORG_RE = /(?:은행|금고|조합|공사|공단|보험|캐피탈|카드|건설|회사)$/;

export function maskPersonal(text: string, names: string[]): string {
  // 소유자 외에도 주민번호 바로 앞의 사람 이름(채권자 등)은 모두 가린다.
  const others = new Set([...text.matchAll(/([가-힣]{2,5})\s+\d{6}-[\d*]{7}/g)].map((m) => m[1]).filter((n) => !names.includes(n)));
  let out = text.replace(/[가-힣]{2,5}(\s+\d{6}-[\d*]{7})/g, (m, rrn: string) =>
    names.some((n) => m.startsWith(n)) ? m : `개인${rrn}`,
  );
  out = out.replace(/\d{6}-[\d*]{7}/g, '******-*******');
  // 같은 사람이 요약 페이지 등에 주민번호 없이 다시 나온다.
  for (const n of others) out = out.replace(new RegExp(`(?<![가-힣])${n}(?![가-힣])`, 'g'), '개인');
  // 채무자 등은 주민번호 없이 이름만 나온다. 소유자와 같으면 아래에서 소유자 표시로 바꾼다.
  out = out.replace(/((?:채무자|채권자|전세권자|임차권자|근저당권자)\s+)(?!주식회사|유한회사)([가-힣]{2,5})(?![가-힣])/g, (m, label: string, name: string) =>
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
