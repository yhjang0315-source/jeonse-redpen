// 공공데이터포털은 503(SERVICETIMEOUT)·빈 본문(HTTP 200)이 자주, 연달아 섞여 나온다. 잠깐 쉬고 다시 시도한다.

// 키 미등록·한도 초과처럼 다시 해도 안 되는 오류. 재시도하지 않는다.
export class FinalError extends Error {}

export async function withRetry<T>(attempt: () => Promise<T>, tries = 3, waitMs = 300): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    // 동시에 실패한 요청들이 같은 순간에 다시 몰리지 않게 대기 시간을 흔든다.
    if (i > 0 && waitMs > 0) await new Promise((r) => setTimeout(r, waitMs * i * (0.5 + Math.random())));
    try {
      return await attempt();
    } catch (e) {
      if (e instanceof FinalError) throw e;
      last = e;
    }
  }
  throw last;
}

// 기다려도 소용없는 부가 정보는 제한 시간이 지나면 기본값으로 끝낸다.
export function withDeadline<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);
}
