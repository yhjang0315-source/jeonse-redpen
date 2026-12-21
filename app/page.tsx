'use client';

import { useMemo, useState } from 'react';
import { AddressStep, type AddressInput } from '@/components/AddressStep';
import { ChatPanel } from '@/components/ChatPanel';
import { LookupCards, type Lookup } from '@/components/LookupCards';
import { RegistryGuide, type RegistryResult } from '@/components/RegistryGuide';
import { ResultView } from '@/components/ResultView';
import { DEMO_CASES } from '@/lib/demo/fixtures';
import { formatWon } from '@/lib/money';
import { assess } from '@/lib/rules/assess';

export default function Home() {
  const [input, setInput] = useState<AddressInput | null>(null);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [loading, setLoading] = useState(false);
  const [registry, setRegistry] = useState<RegistryResult | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [resetKey, setResetKey] = useState(0);

  async function runLookup(v: AddressInput) {
    setInput(v);
    setRegistry(null);
    setLookup(null);
    setLoading(true);
    const { admCd, bun, ji, jibunAddr } = v.address;
    const qs = new URLSearchParams({ admCd, bun, ji, jibunAddr, dong: v.dong, unit: v.unit });
    try {
      const res = await fetch(`/api/lookup?${qs}`, { signal: AbortSignal.timeout(65_000) });
      setLookup(res.ok ? await res.json() : { building: null, price: null, failures: ['building', 'price'] });
    } catch {
      setLookup({ building: null, price: null, failures: ['building', 'price'] });
    }
    setLoading(false);
  }

  function runDemo(id: 'risky' | 'safe') {
    const c = DEMO_CASES.find((d) => d.id === id)!;
    setIsDemo(true);
    setInput({ address: c.address, dong: '', unit: c.unit, deposit: c.deposit, contractName: '' });
    setLookup({ building: c.building, price: c.price, failures: [] });
    setRegistry({ registry: c.registry, ownerMatch: c.ownerMatch });
  }

  function reset() {
    setIsDemo(false);
    setInput(null);
    setLookup(null);
    setRegistry(null);
    setResetKey((k) => k + 1);
  }

  const signals = useMemo(
    () =>
      input && lookup && registry
        ? assess({
            deposit: input.deposit,
            registry: registry.registry,
            ownerMatch: registry.ownerMatch,
            building: lookup.building,
            price: lookup.price,
            today: new Date(),
          })
        : null,
    [input, lookup, registry],
  );

  return (
    <main className="page">
      <header className="masthead">
        <h1>
          전세 계약 전, <span className="underline-pen">서류에 빨간펜</span>
        </h1>
        <p>
          주소와 등기부등본만 있으면 보증금을 잃을 수 있는 신호를 찾아 쉬운 말로 풀어 드려요. 판정은 정해진 기준으로 하고, AI는
          서류를 읽고 설명하는 일만 해요.
        </p>
        <div className="demo-row">
          <span>서류 없이 먼저 보기:</span>
          <button className="btn btn-quiet" type="button" onClick={() => runDemo('risky')}>
            위험한 집 예시
          </button>
          <button className="btn btn-quiet" type="button" onClick={() => runDemo('safe')}>
            안전한 집 예시
          </button>
          {(input || isDemo) && (
            <button className="btn btn-quiet" type="button" onClick={reset}>
              처음부터
            </button>
          )}
        </div>
      </header>

      {!isDemo && (
        <section className="step" aria-labelledby="s1">
          <h2 id="s1" className="step-title">
            <span className="step-no">1</span>집과 계약 조건
          </h2>
          <AddressStep key={resetKey} onDone={runLookup} />
        </section>
      )}

      {(loading || lookup) && input && (
        <section className="step" aria-labelledby="s2">
          <h2 id="s2" className="step-title">
            <span className="step-no">2</span>공공데이터 자동 조회
          </h2>
          <p className="step-hint">
            {input.address.roadAddr} {input.dong && `${input.dong}동`} {input.unit && `${input.unit}호`}, 보증금 {formatWon(input.deposit)}
            {isDemo && ' (가상 예시)'}
          </p>
          {loading ? <p className="notice">건축물대장과 실거래가를 불러오고 있어요…</p> : lookup && <LookupCards lookup={lookup} />}
        </section>
      )}

      {lookup && input && !isDemo && !registry && (
        <section className="step" aria-labelledby="s3">
          <h2 id="s3" className="step-title">
            <span className="step-no">3</span>등기부등본 올리기
          </h2>
          <p className="step-hint">빚(근저당)과 소유자는 등기부에만 나와요. 직접 떼서 올려 주세요.</p>
          <RegistryGuide address={input.address.roadAddr} contractName={input.contractName} onDone={setRegistry} />
        </section>
      )}

      {signals && (
        <section className="step">
          <ResultView signals={signals}>
            <ChatPanel
              signals={signals}
              facts={{ deposit: input!.deposit, building: lookup!.building, price: lookup!.price, registry: registry!.registry }}
            />
          </ResultView>
        </section>
      )}
    </main>
  );
}
