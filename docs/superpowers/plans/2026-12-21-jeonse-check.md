# 전세 계약 위험 점검 AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 주소와 등기부 PDF로 전세 위험 신호를 규칙으로 판정하고 쉬운 말로 해설하는 웹앱을 12-24까지 배포한다.

**Architecture:** Next.js App Router 한 앱. 서버 라우트가 공공 API·Gemini를 호출하고(키는 서버에만), 판정은 `lib/rules/assess.ts` 순수 함수가 한다. AI는 등기부 추출·해설·채팅만 한다. DB 없음, 업로드 파일 저장 없음.

**Tech Stack:** Next.js 15(App Router) + TypeScript, Tailwind, Vitest, `unpdf`(PDF 텍스트), `@google/genai`(Gemini), Vercel(icn1).

**Spec:** `docs/2026-12-21-jeonse-check-design.md`

## Global Constraints

- 판정은 규칙만. AI 출력이 등급을 정하거나 바꾸지 않는다.
- 모든 신호 카드는 "쉬운 말 / 근거 / 할 일" 3줄. 근거에는 문서 원문 줄 또는 계산에 쓴 숫자와 출처.
- 모든 결과 화면 하단 고정 문구: `참고용 정보이며 법률 조언이 아닙니다.`
- 업로드 PDF는 요청 메모리에서만 처리. 디스크·로그·저장소에 원본 금지.
- Gemini에는 소유자 이름·주민번호를 가린 텍스트만 보낸다. 예외: 텍스트 없는 이미지 PDF는 사용자 동의 후 이미지 전송.
- 비율 기준: ≤60% green, 60% 초과~70% 이하 yellow, 70% 초과 red.
- 공시가격 대체 배수: `1.26`. 카드에 `기준: 공시가격 추정` 표시.
- 최근 소유권 이전: 오늘 기준 90일 이내 → yellow.
- 금액 내부 단위: 원(number). 보증금 입력 UI는 만원 단위.
- 환경변수: `GEMINI_API_KEY`, `GEMINI_MODEL`(기본 `gemini-2.5-flash`), `DATA_GO_KR_KEY`, `JUSO_API_KEY`, (필요 시) `VWORLD_KEY`.
- Vercel 함수 지역 `icn1`.
- 실제 등기부 샘플 PDF는 `samples/`(gitignore)에만 두고 커밋 금지.

## Review Focus

1. 텍스트 없는 이미지 PDF·등기부가 아닌 PDF 업로드 → 이미지면 동의 요청, 등기부 아니면 "등기부등본 PDF가 아닌 것 같아요" 안내 (Task 3 테스트).
2. 금액 표기 변형 `금240,000,000원` / `금 2억4천만원` / `금2억원` → 정확한 원 단위 숫자 (Task 2 테스트).
3. 공공 API 실패·타임아웃 → 해당 카드만 "조회 실패, 직접 확인", 나머지 흐름 계속 (Task 5 테스트).
4. 같은 면적대 실거래 없음 → 공시가격×1.26, 그것도 없으면 "시세 없음" yellow, 비율 신호 생략 안 함 (Task 1·5 테스트).
5. "말소사항 포함"으로 뗀 등기부 업로드 → "현재 유효사항으로 다시 떼 주세요" 안내 (Task 3 테스트).

---

### Task 1: 프로젝트 뼈대 + 판정 규칙

**Files:**
- Create: Next.js 프로젝트 루트(현재 폴더), `.gitignore`(`samples/`, `.env*` 포함), `vitest.config.ts`
- Create: `lib/types.ts`, `lib/rules/assess.ts`
- Test: `lib/rules/assess.test.ts`

**Interfaces:**
- Produces (`lib/types.ts`):
  ```ts
  type Level = 'red' | 'yellow' | 'green' | 'info';
  type SignalId = 'debtRatio' | 'restriction' | 'violation' | 'nonResidential' | 'officetel'
    | 'recentTransfer' | 'ownerMatch' | 'noPrice' | 'multiFamily';
  interface Signal { id: SignalId; level: Level; title: string; plain: string; evidence: string[]; todo: string }
  interface RegistryFacts {
    owners: { masked: string; acquiredAt: string /* YYYY-MM-DD */ }[];
    restrictions: { kind: '압류'|'가압류'|'가처분'|'경매개시결정'|'가등기'|'신탁'; line: string }[];
    mortgages: { maxClaim: number; line: string }[];
  }
  interface BuildingInfo { usage: string; isViolation: boolean | null; isOfficetel: boolean; isMultiFamily: boolean; areaM2: number | null }
  interface PriceBasis { value: number; basis: 'trade' | 'official'; note: string }
  interface AssessInput { deposit: number; registry: RegistryFacts; ownerMatch: boolean | null;
    building: BuildingInfo | null; price: PriceBasis | null; today: Date }
  ```
- Produces: `assess(input: AssessInput): Signal[]` (red → yellow → info → green 순 정렬)

- [ ] **Step 1: 뼈대 생성** — `npx create-next-app@latest . --ts --tailwind --app --eslint --no-src-dir --import-alias "@/*"`, `npm i -D vitest`, `git init`. `package.json`에 `"test": "vitest run"`.
- [ ] **Step 2: 실패 테스트 작성** (`assess.test.ts`), 각 케이스 assert:
  - 근저당 1.2억 + 보증금 1.2억, 시세 4억 → `debtRatio` green (60%)
  - 근저당 1.6억 + 보증금 1.2억, 시세 4억 → yellow (70% 정확히)
  - 근저당 2.4억 + 보증금 0.88억, 시세 4억 → red, `evidence`에 `"을구"` 원문 줄과 `"4억"` 포함
  - 근저당 2건 합산됨
  - `price: null` → `debtRatio` 없음, `noPrice` yellow 존재
  - `price.basis === 'official'` → `debtRatio.evidence` 중 하나가 `기준: 공시가격 추정` 포함
  - restrictions에 `가압류` 1건 → `restriction` red
  - `isViolation: true` → `violation` red; `null` → `violation` yellow, todo에 `정부24` 포함
  - `isOfficetel: true, usage: '업무시설'` → `officetel` info, `nonResidential` 없음
  - `usage: '제2종근린생활시설'` → `nonResidential` yellow
  - owners[0].acquiredAt 이 today-89일 → `recentTransfer` yellow; today-91일 → 없음
  - `ownerMatch: false` → `ownerMatch` red; `null` → yellow("계약서 이름과 비교하세요")
  - `isMultiFamily: true` → `multiFamily` yellow
  - 결과 정렬: 첫 원소 level red
- [ ] **Step 3: `npm test` → FAIL 확인**
- [ ] **Step 4: `assess` 구현.** 각 신호의 `plain`·`todo` 문구는 설계 문서 6장 예시 톤(해요체, 한 문장).
- [ ] **Step 5: `npm test` → PASS**
- [ ] **Step 6: Commit** `git commit -m "scaffold app and rule-based risk assessment"`

### Task 2: 등기부 텍스트 추출·소유자 비교·가리기

**Files:**
- Create: `lib/registry/text.ts`, `lib/money.ts`
- Test: `lib/registry/text.test.ts`, `lib/money.test.ts`, 합성 텍스트 픽스처 `lib/registry/__fixtures__/sample.txt`(가상 인물)

**Interfaces:**
- Produces:
  - `extractPdfText(buf: Uint8Array): Promise<string>` (`unpdf`의 `extractText`, 페이지 합침)
  - `hasTextLayer(text: string): boolean` (공백 제외 200자 이상)
  - `findOwnerNames(text: string): string[]` — 갑구 `소유자 <이름> <6자리>-` 패턴
  - `maskPersonal(text: string, names: string[]): string` — 이름 → `소유자A/B…`, `\d{6}-[\d*]{7}` → `******-*******`
  - `parseWon(s: string): number | null` (`lib/money.ts`)

- [ ] **Step 1: 실패 테스트** — `parseWon('금240,000,000원')===240000000`, `parseWon('금 2억4천만원')===240000000`, `parseWon('금2억원')===200000000`, `parseWon('없음')===null`; 픽스처에서 `findOwnerNames` → `['김가상']`; `maskPersonal` 결과에 `김가상`·`800101-1` 없음, `소유자A` 있음.
- [ ] **Step 2: `npm test` → FAIL**
- [ ] **Step 3: 구현**
- [ ] **Step 4: `npm test` → PASS**
- [ ] **Step 5: 실제 샘플 확인(사용자 PDF 도착 시)** — `samples/real.pdf`로 `hasTextLayer`·`findOwnerNames` 수동 확인, 패턴 차이 있으면 픽스처에 (가상 이름으로) 반영 후 테스트 추가.
- [ ] **Step 6: Commit**

### Task 3: Gemini 등기부 해석 + `/api/registry`

**Files:**
- Create: `lib/ai/gemini.ts`, `lib/registry/parse.ts`, `app/api/registry/route.ts`
- Test: `lib/registry/parse.test.ts`

**Interfaces:**
- Consumes: Task 2 함수들, `RegistryFacts`
- Produces:
  - `askJson<T>(prompt: string, schema: object, file?: { mime: string; data: Uint8Array }): Promise<T>` (`lib/ai/gemini.ts`, `responseMimeType: 'application/json'` + `responseSchema`)
  - `normalizeRegistry(raw: unknown): RegistryFacts` — 금액 문자열은 `parseWon`, 알 수 없는 kind 버림
  - `checkRegistryText(text: string): 'ok' | 'notRegistry' | 'includesCancelled'` — `등기사항전부증명서` 없으면 notRegistry, `말소사항 포함` 있으면 includesCancelled
  - `POST /api/registry` (multipart: `file`, `contractName?`, `imageConsent?`) →
    `{ status: 'ok', registry: RegistryFacts, ownerMatch: boolean|null } | { status: 'needsImageConsent' } | { status: 'error', message: string }`

- [ ] **Step 1: 실패 테스트** — `normalizeRegistry`에 금액 문자열·잘못된 kind 섞인 객체 → 숫자 변환·필터 확인; `checkRegistryText` 세 경우; route 핸들러를 `askJson` 모킹으로: 이미지 PDF+동의 없음 → `needsImageConsent`, 등기부 아님 → message `등기부등본 PDF가 아닌 것 같아요`, includesCancelled → message에 `현재 유효사항` 포함, 모킹된 askJson 호출 인자에 원래 이름 미포함.
- [ ] **Step 2: FAIL 확인**
- [ ] **Step 3: 구현.** 프롬프트는 "갑구의 현재 소유자와 접수일, 갑구 권리제한, 을구 근저당 채권최고액을 원문 줄과 함께 JSON으로". `ownerMatch`는 서버에서 `contractName`과 `findOwnerNames` 비교(없으면 null).
- [ ] **Step 4: PASS 확인**
- [ ] **Step 5: 실제 샘플로 수동 호출**(`.env.local` 키 필요) → 추출 결과가 PDF와 맞는지 눈으로 확인.
- [ ] **Step 6: Commit**

### Task 4: 주소 검색 `/api/address`

**Files:**
- Create: `lib/publicdata/juso.ts`, `app/api/address/route.ts`
- Test: `lib/publicdata/juso.test.ts` (fetch 모킹, 녹화한 응답 JSON 픽스처)

**Interfaces:**
- Produces:
  ```ts
  interface AddressHit { roadAddr: string; jibunAddr: string; admCd: string /*10자리 법정동코드*/;
    bun: string; ji: string; buildingName: string }
  searchAddress(q: string): Promise<AddressHit[]>
  ```
  `GET /api/address?q=` → `AddressHit[]` (최대 10개)

- [ ] **Step 1: 실제 API 1회 호출해 응답 픽스처 저장** (juso.go.kr 검색 API, `resultType=json`)
- [ ] **Step 2: 실패 테스트** — 픽스처 → `admCd` 10자리, `bun`/`ji` 4자리 0채움(`'0012'`), 빈 검색어 → `[]` (fetch 호출 없음)
- [ ] **Step 3: FAIL → 구현 → PASS**
- [ ] **Step 4: Commit**

### Task 5: 건축물대장·시세 조회 `/api/lookup`

**Files:**
- Create: `lib/publicdata/building.ts`, `lib/publicdata/trades.ts`, `lib/publicdata/officialPrice.ts`, `lib/price.ts`, `app/api/lookup/route.ts`
- Test: `lib/price.test.ts`, `app/api/lookup/route.test.ts`

**Interfaces:**
- Consumes: `AddressHit`, `BuildingInfo`, `PriceBasis`
- Produces:
  - `getBuilding(a: AddressHit, unit?: string): Promise<BuildingInfo>` — 건축HUB 표제부/전유부. 위반건축물 필드가 API에 없으면 `isViolation: null`.
  - `getTrades(a: AddressHit, kind: 'apt'|'rh'|'sh'|'offi', months: 12): Promise<{ areaM2: number; price: number; ymd: string }[]>` — 국토부 실거래가(LAWD_CD=admCd 앞 5자리, DEAL_YMD 월별), 같은 법정동만
  - `getOfficialPrice(a: AddressHit, unit?: string): Promise<number | null>`
  - `pickMarketPrice(trades, areaM2: number|null, official: number|null): PriceBasis | null` — 면적 ±10% 거래의 중앙값 → 없으면 `official*1.26` → 없으면 null
  - `GET /api/lookup?admCd&bun&ji&unit` → `{ building: BuildingInfo|null; price: PriceBasis|null; failures: ('building'|'price')[] }`
- 용도→kind: 아파트 apt, 연립·다세대 rh, 단독·다가구 sh, 오피스텔 offi

- [ ] **Step 1: 실제 API 각 1회 호출해 픽스처 저장, 위반건축물·공시가격 필드 위치 확인.** 공시가격이 VWorld 키를 요구하면 사용자에게 VWORLD_KEY 발급 요청.
- [ ] **Step 2: 실패 테스트** — `pickMarketPrice`: 84㎡ 대상에 80/86/120㎡ 거래 → 80·86만 중앙값; 해당 거래 없고 official 3억 → 3.78억 `basis:'official'`; 둘 다 없으면 null. route: building fetch가 throw → `failures` 에 `'building'`, `price`는 계속 계산; 5초 타임아웃 적용.
- [ ] **Step 3: FAIL → 구현 → PASS**
- [ ] **Step 4: Commit**

### Task 6: 예시 모드

**Files:**
- Create: `lib/demo/fixtures.ts`
- Test: `lib/demo/fixtures.test.ts`

**Interfaces:**
- Produces: `DEMO_CASES: { id: 'risky'|'safe'; label: string; address: AddressHit; building: BuildingInfo; price: PriceBasis; registry: RegistryFacts; deposit: number }[]` — 가상 주소(`가상시 예시구 …`), 가상 소유자
- [ ] **Step 1: 실패 테스트** — `assess(risky)`에 red ≥2(`debtRatio`, `restriction`), `assess(safe)`에 red 0
- [ ] **Step 2: FAIL → 구현 → PASS → Commit**

### Task 7: 화면 (입력 → 조회 → 등기부 안내 → 결과)

**Files:**
- Create: `app/page.tsx`, `components/AddressStep.tsx`, `components/LookupCards.tsx`, `components/RegistryGuide.tsx`, `components/ResultView.tsx`, `components/SignalCard.tsx`, `lib/glossary.ts`
- Test: `components/SignalCard.test.tsx` (`@testing-library/react`, jsdom)

**Interfaces:**
- Consumes: 모든 API 라우트, `assess`, `DEMO_CASES`
- Produces: `GLOSSARY: Record<string, string>` (근저당, 채권최고액, 갑구, 을구, 가압류, 압류, 가처분, 가등기, 신탁, 위반건축물, 공시가격, 현재 유효사항 최소 포함)
- `assess`는 클라이언트에서 실행(순수 함수, 서버 왕복 없음)

- [ ] **Step 1: 실패 테스트** — SignalCard: `plain`·`evidence`·`todo` 모두 렌더, 본문에 `근저당` 있으면 풀이 버튼 렌더; ResultView: 하단 `참고용 정보이며 법률 조언이 아닙니다.` 존재.
- [ ] **Step 2: FAIL → 구현 → PASS**
- [ ] **Step 2-1: AddressStep 입력** — 주소 검색, 호수(자유 입력), 보증금(만원, 필수, 숫자만), 계약 상대 이름(선택). 보증금 비어 있으면 다음 단계 버튼 비활성.
- [ ] **Step 3: RegistryGuide** — 주소 복사 버튼, `인터넷등기소 열기`(`https://www.iros.go.kr`, 새 창), 단계 ① 열람(700원)·현재 유효사항 선택 ② 주소 검색·호수 선택 ③ 결제 ④ PDF 저장, 드래그 업로드, `needsImageConsent` 시 동의 체크박스. 상단 `예시로 해보기(위험/안전)`.
- [ ] **Step 4: `npm run dev`로 예시 모드 끝까지 클릭 확인, 1920×1080에서 스크린샷**
- [ ] **Step 5: Commit**

### Task 8: 질문 채팅 (일정 밀리면 생략)

**Files:**
- Create: `app/api/chat/route.ts`, `components/ChatPanel.tsx`
- Test: `app/api/chat/route.test.ts`

**Interfaces:**
- `POST /api/chat` `{ signals: Signal[]; facts: { registry: RegistryFacts; building; price; deposit }; messages: {role:'user'|'model'; text:string}[] }` → `{ text: string }`
- 시스템 지시: 판정 등급을 바꾸거나 "안전하다" 단정 금지, 모르면 "전문가(공인중개사·법률구조공단) 확인" 권유, 해요체.
- [ ] **Step 1: 실패 테스트** — Gemini 모킹: 보낸 프롬프트에 시스템 지시와 signals JSON 포함, 메시지 20개 초과 시 최근 20개만.
- [ ] **Step 2: FAIL → 구현 → PASS → Commit**

### Task 9: 배포 + README

**Files:**
- Create: `vercel.json`(`{"regions":["icn1"]}`), `README.md`

- [ ] **Step 1: Vercel 배포, 환경변수 등록, 실제 모드로 주소 1개 끝까지 확인**(공공 API가 icn1에서 응답하는지)
- [ ] **Step 2: README** — 서비스 한 줄 소개, 체험 URL, 실행 방법(`npm i`, `.env.local` 변수 목록, `npm run dev`), 사용 API 목록, 처리 흐름 그림(텍스트), 한계("참고용, 법률 조언 아님")
- [ ] **Step 3: `npm test`·`npm run build` 통과 확인 → Commit → GitHub 푸시(사용자 확인 후)**
- [ ] **Step 4: README·소개자료에 데이터 출처 표기** — 행정안전부 도로명주소, 국토교통부 건축물대장·실거래가·공시가격(공공데이터포털), Google Gemini.

## 공모전 제출 체크리스트 (코드 외, 12-25~26)

공고 기준 대조. 하나라도 빠지면 심사 제외될 수 있음.

- [ ] 참가신청서/작품소개서 **지정 양식** — 공지(articleNo=139448) 첨부파일에서 받기. 첨부가 없으면 sjcusw@sjcu.ac.kr 에 문의(사용자).
- [ ] 개인정보 수집·이용 동의서, 저작물·초상권 동의서 — 지정 양식, 본인 서명.
- [ ] 소개자료 PPT/PDF **5~10쪽** — 문제(뉴스 근거) / 해결 / 시연 화면 / AI 활용 방식(문서 읽기·해설·대화) / 기존 서비스와 차이 / 한계·향후 계획(앱 내 등기부 발급).
- [ ] 시연 영상 **MP4, 5분 이내, 1920×1080 이상, 실제 동작 화면** — 예시 모드만 보여주면 "실제 동작" 아닌 것으로 볼 수 있으니 **실제 주소·실제 등기부 모드를 반드시 포함**. 화면의 실제 소유자 이름·주민번호 일부(등기소 화면, PDF 미리보기)는 모자이크.
- [ ] 구현 결과물 — GitHub 링크 + README + 체험 URL. 저장소에 `.env*`, `samples/` 없는지 확인.
- [ ] ZIP 1개, 파일명 `AI공모전_작품명_참가자명.zip`. 영상 때문에 용량 크면 Google Drive 링크.
- [ ] 이메일 제목 `[AI 공모전] 작품명_참가자명`, 받는 곳 sjcusw@sjcu.ac.kr — 발송은 사용자가 직접.
- [ ] 심사 기간 동안 체험 URL 유지. Gemini 무료 한도 초과 대비로 예시 모드의 판정·해설은 Gemini 호출 없이 동작(채팅만 Gemini 사용, 한도 초과 시 "잠시 후 다시" 안내).
