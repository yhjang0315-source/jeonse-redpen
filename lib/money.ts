// 등기부 금액 표기("금240,000,000원", "금 2억4천만원")를 원 단위 숫자로.
export function parseWon(input: string): number | null {
  const s = input.replace(/[,\s]/g, '');
  if (!/\d/.test(s)) return null;
  if (!/[억만]/.test(s)) return Number(s.match(/\d+/)![0]);

  const eok = s.match(/(\d+)억/);
  const rest = eok ? s.slice(s.indexOf('억') + 1) : s;
  const man = rest.match(/(?:(\d+)천)?(?:(\d+)백)?(\d+)?만/);
  const manValue = man ? Number(man[1] ?? 0) * 1000 + Number(man[2] ?? 0) * 100 + Number(man[3] ?? 0) : 0;
  return (eok ? Number(eok[1]) : 0) * 100_000_000 + manValue * 10_000;
}

export function formatWon(n: number): string {
  const eok = Math.floor(n / 100_000_000);
  const man = Math.round((n % 100_000_000) / 10_000);
  const parts = [];
  if (eok) parts.push(`${eok}억`);
  if (man) parts.push(`${man.toLocaleString('en-US')}만`);
  return `${parts.join(' ') || '0'} 원`;
}
