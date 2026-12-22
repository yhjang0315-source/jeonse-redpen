import { askText } from '@/lib/ai/gemini';

const MAX_MESSAGES = 20;
const MAX_TEXT = 500;
const MAX_MODEL_TEXT = 4000;
const MAX_CONTEXT = 12_000;

type Msg = { role: 'user' | 'model'; text: string };

const SYSTEM = `당신은 전세 계약을 앞둔 사회초년생을 돕는 상담 도우미입니다. 해요체로 짧고 쉽게 답하세요.
규칙:
- 아래 점검 결과의 등급(위험/주의/통과)을 바꾸거나 뒤집지 마세요. 등급은 정해진 기준으로 계산된 것입니다.
- 어떤 집도 안전하다고 단정하지 마세요.
- 법률 판단이 필요하거나 모르는 내용은 공인중개사, 대한법률구조공단(국번 없이 132), 주택도시보증공사(HUG) 상담을 권하세요.
- 점검 결과와 서류 사실에 없는 내용을 지어내지 마세요.`;

// Gemini가 바쁠 때 다른 모델로 다시 묻는 시간까지 기다린다.
export const maxDuration = 60;

export async function POST(request: Request) {
  let body: { signals?: unknown; facts?: unknown; messages?: Msg[] };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: '요청 형식이 올바르지 않아요.' }, { status: 400 });
  }
  const { signals, facts } = body;
  const messages = (Array.isArray(body.messages) ? body.messages.slice(-MAX_MESSAGES) : []).map((m) =>
    m?.role === 'model' && typeof m.text === 'string' ? { ...m, text: m.text.slice(0, MAX_MODEL_TEXT) } : m,
  );
  if (messages.length === 0) {
    return Response.json({ error: '질문을 입력해 주세요.' }, { status: 400 });
  }
  const tooLong = (m: Msg) =>
    typeof m?.text !== 'string' || (m.role === 'user' ? m.text.length > MAX_TEXT : m.role !== 'model');
  if (messages.some(tooLong)) {
    return Response.json({ error: `질문은 ${MAX_TEXT}자 이내로 적어 주세요.` }, { status: 400 });
  }
  const context = `[점검 결과]\n${JSON.stringify(signals)}\n\n[서류 사실]\n${JSON.stringify(facts)}`;
  if (context.length > MAX_CONTEXT) {
    return Response.json({ error: '점검 결과가 너무 커서 질문을 처리할 수 없어요.' }, { status: 400 });
  }
  const system = `${SYSTEM}\n\n${context}`;
  try {
    const text = await askText(system, messages);
    return Response.json({ text });
  } catch {
    return Response.json({ text: '지금은 답변을 만들 수 없어요. 잠시 후 다시 물어봐 주세요.' });
  }
}
