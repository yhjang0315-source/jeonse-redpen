'use client';

import { useState } from 'react';
import type { AddressHit } from '@/lib/types';

export interface AddressInput {
  address: AddressHit;
  dong: string;
  unit: string;
  deposit: number; // 원
  contractName: string;
}

export function AddressStep({ onDone }: { onDone: (v: AddressInput) => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<AddressHit[]>([]);
  const [picked, setPicked] = useState<AddressHit | null>(null);
  const [dong, setDong] = useState('');
  const [unit, setUnit] = useState('');
  const [depositMan, setDepositMan] = useState('');
  const [contractName, setContractName] = useState('');
  const [msg, setMsg] = useState('');

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const res = await fetch(`/api/address?q=${encodeURIComponent(q)}`);
    const body = await res.json();
    if (!res.ok) return setMsg(body.error);
    setHits(body);
    setPicked(null);
    if (!body.length) setMsg('검색 결과가 없어요. 도로명과 건물번호(예: 화곡로 12)로 다시 찾아보세요.');
  }

  const deposit = Number(depositMan.replace(/\D/g, '')) * 10_000;

  return (
    <div>
      <form onSubmit={search}>
        <label className="field" htmlFor="q">
          계약할 집 주소
        </label>
        <div className="row">
          <input id="q" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="예: 화곡로 12" />
          <button className="btn" type="submit" disabled={!q.trim()} style={{ marginTop: 6 }}>
            주소 찾기
          </button>
        </div>
      </form>
      {msg && <p className="notice error">{msg}</p>}
      {hits.length > 0 && (
        <fieldset className="choices">
          <legend className="sr-only">주소 선택</legend>
          {hits.map((h) => (
            <label key={h.roadAddr}>
              <input type="radio" name="addr" checked={picked === h} onChange={() => setPicked(h)} />
              <span>
                {h.roadAddr}
                <small>{h.jibunAddr}</small>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="row">
        <label className="field" style={{ flex: 1 }}>
          동 (여러 동인 단지만)
          <input className="input" value={dong} onChange={(e) => setDong(e.target.value)} placeholder="예: 101" />
        </label>
        <label className="field" style={{ flex: 1 }}>
          호수
          <input className="input" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="예: 302" />
        </label>
      </div>
      <label className="field">
        보증금 (만원)
        <input
          className="input"
          inputMode="numeric"
          value={depositMan}
          onChange={(e) => setDepositMan(e.target.value.replace(/\D/g, ''))}
          placeholder="예: 18000 (1억 8천만 원)"
        />
      </label>
      <label className="field">
        계약 상대 이름 (선택)
        <input
          className="input"
          value={contractName}
          onChange={(e) => setContractName(e.target.value)}
          placeholder="입력하면 등기부 소유자와 비교해 드려요"
        />
      </label>
      <div className="btn-row">
        <button
          className="btn"
          type="button"
          disabled={!picked || deposit <= 0}
          onClick={() => picked && onDone({ address: picked, dong, unit, deposit, contractName })}
        >
          건축물대장·시세 불러오기
        </button>
      </div>
    </div>
  );
}
