import { searchAddress } from '@/lib/publicdata/juso';

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get('q') ?? '';
  try {
    return Response.json(await searchAddress(q));
  } catch (e) {
    console.error('address search failed:', String(e).slice(0, 300));
    return Response.json({ error: '주소 검색에 실패했어요. 잠시 후 다시 시도해 주세요.' }, { status: 502 });
  }
}
