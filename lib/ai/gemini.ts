import { GoogleGenAI } from '@google/genai';

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
// 모델이 자주 503(high demand)·504를 낸다. 바쁠 때는 다른 모델과 번갈아, 점점 길게 쉬며 다시 묻는다.
const MODELS = [...new Set([MODEL, 'gemini-3.1-flash-lite', 'gemini-3.5-flash'])];
const MAX_TRIES = 6;
const TIMEOUT_MS = 20_000;
const FILE_TIMEOUT_MS = 35_000; // 이미지 PDF를 통째로 보낼 때는 더 오래 걸린다.
const MAX_ANSWER_TOKENS = 8192; // 생각하는 데 쓰는 토큰도 포함된다.
const BUDGET_MS = 55_000; // 라우트 maxDuration(60초) 안에서 끝낸다.

function client() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
  return new GoogleGenAI({ apiKey });
}

// 500·503·504·429·시간 초과·네트워크 오류만 다시 시도할 가치가 있다. 400 같은 요청 오류는 그대로 낸다.
function isBusy(e: unknown): boolean {
  const status = (e as { status?: number })?.status;
  if (status === 500 || status === 503 || status === 504 || status === 429) return true;
  return /"code":\s*(500|503|504|429)|INTERNAL|UNAVAILABLE|DEADLINE_EXCEEDED|RESOURCE_EXHAUSTED|timed? ?out|aborted|fetch failed/i.test(
    String((e as Error)?.message),
  );
}

async function generate(
  request: (model: string) => Promise<{ text?: string }>,
  timeoutMs = TIMEOUT_MS,
): Promise<string> {
  let last: unknown;
  const start = Date.now();
  for (let i = 0; i < MAX_TRIES; i++) {
    if (i > 0) {
      const wait = 1000 * i;
      if (Date.now() - start + wait + timeoutMs > BUDGET_MS) break;
      await new Promise((r) => setTimeout(r, wait));
    }
    try {
      return (await request(MODELS[i % MODELS.length])).text ?? '';
    } catch (e) {
      // 대체 모델이 이 키에 없으면(404) 그 모델만 건너뛴다.
      const skip = i > 0 && (e as { status?: number })?.status === 404;
      if (!isBusy(e) && !skip) throw e;
      last = e;
    }
  }
  throw last;
}

export async function askJson<T>(
  prompt: string,
  schema: object,
  file?: { mime: string; data: Uint8Array },
): Promise<T> {
  const parts: object[] = [{ text: prompt }];
  if (file) parts.push({ inlineData: { mimeType: file.mime, data: Buffer.from(file.data).toString('base64') } });
  const ai = client();
  const timeout = file ? FILE_TIMEOUT_MS : TIMEOUT_MS;
  const text = await generate(
    (model) =>
      ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          responseJsonSchema: schema,
          httpOptions: { timeout },
        },
      }),
    timeout,
  );
  return JSON.parse(text || 'null') as T;
}

export async function askText(system: string, messages: { role: 'user' | 'model'; text: string }[]): Promise<string> {
  const ai = client();
  return generate((model) =>
    ai.models.generateContent({
      model,
      contents: messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
      config: { systemInstruction: system, maxOutputTokens: MAX_ANSWER_TOKENS, httpOptions: { timeout: TIMEOUT_MS } },
    }),
  );
}
