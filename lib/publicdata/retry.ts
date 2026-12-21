// 공공데이터포털은 503(SERVICETIMEOUT)·빈 본문(HTTP 200)이 자주, 연달아 섞여 나온다. 잠깐 쉬고 다시 시도한다.
export async function withRetry<T>(attempt: () => Promise<T>, tries = 4, waitMs = 300): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    if (i > 0 && waitMs > 0) await new Promise((r) => setTimeout(r, waitMs * i));
    try {
      return await attempt();
    } catch (e) {
      last = e;
    }
  }
  throw last;
}
