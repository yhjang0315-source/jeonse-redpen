'use client';

import { useState } from 'react';
import type { RegistryFacts } from '@/lib/types';

export interface RegistryResult {
  registry: RegistryFacts;
  ownerMatch: boolean | null;
}

const MAX_BYTES = 4 * 1024 * 1024; // 서버(app/api/registry)와 같은 한도

type Status = { kind: 'idle' } | { kind: 'busy' } | { kind: 'error'; message: string } | { kind: 'consent'; file: File };

export function RegistryGuide({
  address,
  contractName,
  onDone,
}: {
  address: string;
  contractName: string;
  onDone: (r: RegistryResult) => void;
}) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [copied, setCopied] = useState(false);
  const [over, setOver] = useState(false);

  async function upload(file: File, imageConsent = false) {
    if (file.size > MAX_BYTES) {
      setStatus({ kind: 'error', message: '4MB 이하 PDF만 올릴 수 있어요.' });
      return;
    }
    setStatus({ kind: 'busy' });
    const fd = new FormData();
    fd.append('file', file);
    fd.append('contractName', contractName);
    if (imageConsent) fd.append('imageConsent', 'true');
    try {
      const body = await (await fetch('/api/registry', { method: 'POST', body: fd })).json();
      if (body.status === 'ok') onDone({ registry: body.registry, ownerMatch: body.ownerMatch });
      else if (body.status === 'needsImageConsent') setStatus({ kind: 'consent', file });
      else setStatus({ kind: 'error', message: body.message });
    } catch {
      setStatus({ kind: 'error', message: '업로드에 실패했어요. 인터넷 연결을 확인하고 다시 올려 주세요.' });
    }
  }

  function pick(files: FileList | null) {
    const f = files?.[0];
    if (f) upload(f);
  }

  return (
    <div>
      <div className="btn-row">
        <button
          className="btn btn-quiet"
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(address);
            setCopied(true);
          }}
        >
          {copied ? '주소 복사됨' : '주소 복사'}
        </button>
        <a className="btn btn-quiet" href="https://www.iros.go.kr" target="_blank" rel="noopener noreferrer">
          인터넷등기소 열기 (새 창)
        </a>
      </div>
      <ol className="guide">
        <li>
          인터넷등기소에서 <em>부동산 등기 열람</em>을 고르세요. 열람 수수료는 700원이에요.
        </li>
        <li>복사한 주소를 붙여넣어 검색하고, 계약할 동·호수를 고르세요.</li>
        <li>
          발급 옵션에서 <em>현재 유효사항</em>을 선택하세요.
        </li>
        <li>결제한 뒤 열람 화면에서 PDF로 저장하세요.</li>
      </ol>

      <label
        className="drop"
        data-over={over}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          pick(e.dataTransfer.files);
        }}
      >
        <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => pick(e.target.files)} />
        {status.kind === 'busy' ? '등기부를 읽고 있어요…' : '저장한 등기부 PDF를 여기에 끌어다 놓거나 눌러서 고르세요'}
      </label>
      <p className="step-hint">
        PDF는 4MB까지 올릴 수 있어요. 이 서비스는 파일을 저장하지 않아요. 이름과 주민번호는 가린 뒤 AI(Google Gemini)에 보내고, 주소와 금액은
        그대로 보내요. 보낸 내용은 Google의 서비스 개선에 쓰일 수 있어요.
      </p>

      {status.kind === 'error' && <p className="notice error">{status.message}</p>}
      {status.kind === 'consent' && (
        <div className="notice">
          <p>
            이 PDF에서는 이름을 자동으로 가릴 수 없어요. 이름과 주민번호 앞자리가 보이는 채로 AI(Google Gemini)에 보내도 될까요? 보낸 내용은
            Google의 서비스 개선에 쓰일 수 있어요.
          </p>
          <div className="btn-row">
            <button className="btn" type="button" onClick={() => upload(status.file, true)}>
              동의하고 분석하기
            </button>
            <button className="btn btn-quiet" type="button" onClick={() => setStatus({ kind: 'idle' })}>
              취소
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
