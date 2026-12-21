import { GoogleGenAI } from '@google/genai';

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

function client() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
  return new GoogleGenAI({ apiKey });
}

export async function askJson<T>(
  prompt: string,
  schema: object,
  file?: { mime: string; data: Uint8Array },
): Promise<T> {
  const parts: object[] = [{ text: prompt }];
  if (file) parts.push({ inlineData: { mimeType: file.mime, data: Buffer.from(file.data).toString('base64') } });
  const res = await client().models.generateContent({
    model: MODEL,
    contents: [{ role: 'user', parts }],
    config: { responseMimeType: 'application/json', responseJsonSchema: schema },
  });
  return JSON.parse(res.text ?? 'null') as T;
}

export async function askText(
  system: string,
  messages: { role: 'user' | 'model'; text: string }[],
): Promise<string> {
  const res = await client().models.generateContent({
    model: MODEL,
    contents: messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
    config: { systemInstruction: system },
  });
  return res.text ?? '';
}
