import { askJson } from '@/lib/ai/gemini';
import { checkRegistryText, normalizeRegistry, REGISTRY_PROMPT, REGISTRY_SCHEMA } from '@/lib/registry/parse';
import { extractPdfText, findOwnerNames, hasTextLayer, maskPersonal, namesMatch } from '@/lib/registry/text';

// Vercel 함수 요청 본문 한도(4.5MB)보다 작게.
const MAX_BYTES = 4 * 1024 * 1024;

const NOT_REGISTRY = '등기부등본 PDF가 아닌 것 같아요.';
const CANCELLED = '"말소사항 포함"으로 발급된 등기부예요. 인터넷등기소에서 "현재 유효사항"으로 다시 열람해 주세요.';

const error = (message: string) => Response.json({ status: 'error', message });

// Gemini가 바쁠 때 다른 모델로 다시 묻는 시간까지 기다린다.
export const maxDuration = 60;

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return error('PDF 파일을 올려 주세요.');
  if (file.size > MAX_BYTES) return error('4MB 이하 PDF만 올릴 수 있어요.');
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return error('PDF 파일만 올릴 수 있어요.');

  const data = new Uint8Array(await file.arrayBuffer());
  let text: string;
  try {
    text = await extractPdfText(data);
  } catch {
    return error('PDF를 열 수 없어요. 파일이 손상되지 않았는지 확인해 주세요.');
  }

  const consent = form.get('imageConsent') === 'true';
  let prompt = REGISTRY_PROMPT;
  let attachment: { mime: string; data: Uint8Array } | undefined;
  let ownerMatch: boolean | null = null;

  if (hasTextLayer(text)) {
    const check = checkRegistryText(text);
    if (check === 'notRegistry') return error(NOT_REGISTRY);
    if (check === 'includesCancelled') return error(CANCELLED);
    const names = findOwnerNames(text);
    // 소유자 이름을 못 찾으면 가릴 수 없으니, 동의 없이 보내지 않는다.
    if (names.length === 0 && !consent) return Response.json({ status: 'needsImageConsent' });
    ownerMatch = namesMatch(names, String(form.get('contractName') ?? ''));
    // 공유자 중 일부를 못 읽었을 수 있어서, 공동 소유면 "다르다"고 단정하지 않는다.
    // "공유자"만 찾으면 단독 소유 등기부의 요약 페이지 안내문에도 걸린다.
    if (ownerMatch === false && text.replace(/\s/g, '').includes('공유자지분')) ownerMatch = null;
    prompt += `\n\n---\n${maskPersonal(text, names)}`;
  } else {
    // 이미지 PDF는 가릴 수 없어서 사용자가 동의할 때만 원본을 보낸다.
    if (!consent) return Response.json({ status: 'needsImageConsent' });
    attachment = { mime: 'application/pdf', data };
  }

  let raw: { isRegistry?: boolean; includesCancelled?: boolean } | null;
  try {
    raw = await askJson(prompt, REGISTRY_SCHEMA, attachment);
  } catch (e) {
    console.error('registry AI failed:', String((e as Error).message).slice(0, 300));
    return error('AI 분석에 실패했어요. 잠시 후 다시 시도해 주세요.');
  }
  if (raw?.isRegistry === false) return error(NOT_REGISTRY);
  if (raw?.includesCancelled === true) return error(CANCELLED);

  const registry = normalizeRegistry(raw);
  if (registry.owners.length === 0) {
    return error('등기부에서 소유자 정보를 읽지 못했어요. 인터넷등기소에서 받은 원본 PDF인지 확인하고 다시 올려 주세요.');
  }
  return Response.json({ status: 'ok', registry, ownerMatch });
}
