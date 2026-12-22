# 전세 빨간펜

전세 계약 전에 주소와 등기부등본만으로 보증금을 잃을 수 있는 신호를 찾고, 쉬운 말로 풀어 주는 AI 서비스입니다.

- 체험 URL: https://jeonse-redpen.vercel.app
- 출품: 세종사이버대학교 「일상을 바꿀 생성형 AI·AI 에이전트 활용 공모전」

## 무엇을 하나요

1. **주소 입력** → 행정안전부 도로명주소 API로 정확한 지번을 찾습니다.
2. **공공데이터 자동 조회** → 건축물대장(용도·면적), 최근 12개월 실거래가를 불러옵니다. 거래가 없으면 공시가격으로 추정합니다(`VWORLD_KEY`를 넣었을 때만. 현재 체험 URL에서는 꺼져 있음).
3. **등기부등본 업로드** → 인터넷등기소에서 직접 열람(700원)한 PDF를 올립니다. 서버에서 이름·주민번호를 가린 뒤 Gemini가 소유자, 압류·가압류, 근저당, 전세권·임차권 등기를 읽어냅니다.
4. **빨간펜 점검 결과** → 정해진 기준으로 위험·주의·통과를 판정하고, 항목마다 "쉬운 말 / 근거 / 할 일"과 용어 풀이를 보여 줍니다.
5. **질문 채팅** → 결과를 바탕으로 궁금한 점을 AI에게 이어서 물을 수 있습니다.

서류가 없어도 첫 화면의 "위험한 집 예시", "안전한 집 예시"로 전체 흐름을 볼 수 있습니다(가상 데이터).

## 처리 흐름

```
주소 ─► 도로명주소 API ─► 법정동코드·번지
                         ├─► 건축물대장 API ─► 용도·면적
                         ├─► 실거래가 API ──► 같은 동·비슷한 면적 중앙값 ─┐
                         └─► 공시가격 API ──► (거래 없을 때) × 1.26 ───────┤
등기부 PDF ─► 텍스트 추출 ─► 이름·주민번호 가림 ─► Gemini 구조화 추출 ─────┤
                                                                         ▼
                                             규칙 판정 (lib/rules/assess.ts)
                                                                         ▼
                                       결과 카드 + 용어 풀이 + Gemini 질문 채팅
```

AI는 위험 등급을 정하지 않습니다. 판정은 아래 기준의 코드가 하고, AI는 서류를 읽고 설명하는 일만 합니다.

| 신호 | 기준 |
|---|---|
| 빚+보증금 비율 | (근저당 채권최고액 + 등기된 전세권·임차권 보증금 + 내 보증금) ÷ 시세: 60% 이하 통과, 70% 이하 주의, 초과 위험. 면적을 모르거나 읽지 못한 금액이 있으면 통과 대신 주의 |
| 갑구 권리 제한 | 압류, 가압류, 가처분, 경매개시결정, 가등기, 신탁 → 위험 |
| 등기된 다른 세입자 | 임차권 등기 → 위험, 전세권 등기 → 주의 |
| 위반건축물 | 표시 있음 → 위험, 확인 불가 → 주의(정부24 확인 안내). 공공 API가 이 항목을 주지 않아 실제 주소는 항상 "확인 불가"이고, "위험"은 예시에서만 나옵니다 |
| 주택 아닌 용도 | 근린생활시설 등 → 주의 / 오피스텔 → 참고 안내 |
| 최근 소유권 이전 | 90일 이내 → 주의 |
| 소유자 일치 | 계약 상대 이름이 등기부와 다름 → 위험 / 공동 소유인데 못 찾음 → 주의 |
| 다가구주택 | 선순위 임차보증금 확인 필요 → 주의 |

## 파일 구성

**화면**

| 파일 | 하는 일 |
|---|---|
| [`app/page.tsx`](app/page.tsx) | 첫 화면과 전체 진행 순서 |
| [`components/AddressStep.tsx`](components/AddressStep.tsx) | 주소 검색과 선택 |
| [`components/LookupCards.tsx`](components/LookupCards.tsx) | 건축물대장·시세 조회 결과 |
| [`components/RegistryGuide.tsx`](components/RegistryGuide.tsx) | 등기부 발급 안내와 PDF 올리기 |
| [`components/ResultView.tsx`](components/ResultView.tsx), [`SignalCard.tsx`](components/SignalCard.tsx) | 점검 결과와 신호 카드 |
| [`components/ChatPanel.tsx`](components/ChatPanel.tsx) | 질문 채팅 |

**서버 API**

| 파일 | 하는 일 |
|---|---|
| [`app/api/address`](app/api/address/route.ts) | 주소 검색 |
| [`app/api/lookup`](app/api/lookup/route.ts) | 건축물대장·시세 조회 |
| [`app/api/registry`](app/api/registry/route.ts) | 등기부 PDF 분석 |
| [`app/api/chat`](app/api/chat/route.ts) | 질문 답변 |

**AI와 판정**

| 파일 | 하는 일 |
|---|---|
| [`lib/ai/gemini.ts`](lib/ai/gemini.ts) | Gemini 호출 |
| [`lib/registry/text.ts`](lib/registry/text.ts) | PDF 글자 추출, 이름·주민번호 가리기 |
| [`lib/registry/parse.ts`](lib/registry/parse.ts) | 등기부 추출 지시문과 결과 정리 |
| [`lib/rules/assess.ts`](lib/rules/assess.ts) | 위험·주의·통과 판정 규칙 |

**데이터**

| 파일 | 하는 일 |
|---|---|
| [`lib/publicdata/`](lib/publicdata) | 도로명주소, 건축물대장, 실거래가, 공시가격 API 연결 |
| [`lib/price.ts`](lib/price.ts), [`lib/money.ts`](lib/money.ts) | 시세 계산, 금액 읽기·표시 |
| [`lib/glossary.ts`](lib/glossary.ts) | 용어 풀이 |
| [`lib/demo/fixtures.ts`](lib/demo/fixtures.ts) | 첫 화면의 예시 두 개(가상 데이터) |

**그 밖에**

- `*.test.ts`, `*.test.tsx`: 자동 테스트. 검사하는 파일 옆에 있습니다.
- [`docs/`](docs): 개발 전에 쓴 설계 문서와 작업 계획. 지금 코드와 다른 부분이 있을 수 있습니다.
- [`.env.example`](.env.example): 필요한 API 키 목록(키 값은 비어 있음)
- `AGENTS.md`, `.claude/`: AI 코딩 도구 Claude Code용 설정

## 실행 방법

Node.js 24가 필요합니다.

```bash
npm install
cp .env.example .env.local   # 키 입력
npm run dev                  # http://localhost:3000
npm test                     # 단위 테스트
```

필요한 키는 `.env.example`에 있습니다. 공시가격(VWORLD_KEY)은 선택입니다. 키가 없어도 첫 화면의 예시 두 개는 볼 수 있습니다(질문 채팅은 `GEMINI_API_KEY` 필요).

## 개인정보

- 업로드한 PDF는 요청을 처리하는 동안 메모리에서만 쓰고 저장하지 않습니다.
- 텍스트가 있는 PDF는 이름·주민번호를 서버에서 가린 뒤 AI에 보냅니다. 주소와 금액은 가리지 않습니다.
- 사진처럼 저장된 PDF는 가릴 수 없어서, 사용자가 동의할 때만 원본을 AI에 보냅니다.
- AI에 보낸 내용은 Google의 서비스 개선에 쓰일 수 있습니다(Gemini API 무료 등급).

## 기술

Next.js 16 (App Router, TypeScript), Google Gemini API (`@google/genai`), unpdf, Vitest, Vercel(서울 리전).

## 데이터 출처

행정안전부 도로명주소 API, 국토교통부 건축물대장·실거래가 (공공데이터포털), 공동주택·개별주택 공시가격 (VWorld), Google Gemini.

## 한계

참고용 정보이며 법률 조언이 아닙니다. 전세보증보험 가입 가능 여부, 등기되지 않은 선순위 임차인, 집주인 세금 체납은 직접 확인해야 합니다.
