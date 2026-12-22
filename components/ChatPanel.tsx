'use client';

import { useState } from 'react';
import type { Signal } from '@/lib/types';

type Msg = { role: 'user' | 'model'; text: string };

const STARTERS = ['근저당이 있으면 무조건 위험해요?', '전세보증보험은 어디서 가입해요?', '계약서 특약에 뭘 넣어야 해요?'];

// AI 답변에 섞여 오는 마크다운 중 자주 나오는 굵게·목록·제목만 처리한다.
export function ChatText({ text }: { text: string }) {
  const clean = text.replace(/^(\s*)[*-] +/gm, '$1• ').replace(/^#{1,6} +/gm, '');
  return clean.split(/\*\*(\S(?:.*?\S)??)\*\*/).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));
}

export function ChatPanel({ signals, facts }: { signals: Signal[]; facts: object }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  async function send(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    const next: Msg[] = [...messages, { role: 'user', text: question }];
    setMessages(next);
    setText('');
    setBusy(true);
    try {
      const res = await fetch('/api/chat', { method: 'POST', body: JSON.stringify({ signals, facts, messages: next }) });
      const body = await res.json();
      setMessages([...next, { role: 'model', text: body.text ?? body.error }]);
    } catch {
      setMessages([...next, { role: 'model', text: '연결에 실패했어요. 인터넷 연결을 확인하고 다시 물어봐 주세요.' }]);
    }
    setBusy(false);
  }

  return (
    <section className="chat" aria-labelledby="chat-title">
      <h3 id="chat-title" className="chat-title">
        결과에 대해 물어보기
      </h3>
      <div className="chat-log" aria-live="polite">
        {messages.map((m, i) => (
          <p key={i} className={`bubble bubble-${m.role}`}>
            {m.role === 'model' ? <ChatText text={m.text} /> : m.text}
          </p>
        ))}
        {busy && <p className="bubble bubble-model">답변을 쓰고 있어요…</p>}
      </div>
      {messages.length === 0 && (
        <div className="terms">
          {STARTERS.map((s) => (
            <button key={s} type="button" className="term" onClick={() => send(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      <form
        className="row"
        style={{ marginTop: 10 }}
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <label className="sr-only" htmlFor="chat-input">
          질문
        </label>
        <input id="chat-input" className="input" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder="궁금한 점을 적어 주세요" />
        <button className="btn" type="submit" disabled={busy || !text.trim()} style={{ marginTop: 6 }}>
          묻기
        </button>
      </form>
    </section>
  );
}
