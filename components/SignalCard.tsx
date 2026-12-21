'use client';

import { useState } from 'react';
import { GLOSSARY, termsIn } from '@/lib/glossary';
import type { Level, Signal } from '@/lib/types';

export const LEVEL_LABEL: Record<Level, string> = { red: '위험', yellow: '주의', info: '참고', green: '통과' };

export function SignalCard({ signal }: { signal: Signal }) {
  const [open, setOpen] = useState<string | null>(null);
  const terms = termsIn([signal.title, signal.plain, signal.todo, ...signal.evidence].join(' '));

  return (
    <article className={`mark mark-${signal.level}`}>
      <header className="mark-head">
        <span className="mark-level">{LEVEL_LABEL[signal.level]}</span>
        <h3 className="mark-title">{signal.title}</h3>
      </header>
      <p className="mark-plain">{signal.plain}</p>
      {signal.evidence.length > 0 && (
        <ul className="mark-evidence" aria-label="근거">
          {signal.evidence.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <p className="mark-todo">
        <strong>할 일</strong> <span>{signal.todo}</span>
      </p>
      {terms.length > 0 && (
        <div className="terms">
          {terms.map((t) => (
            <button
              key={t}
              type="button"
              className="term"
              aria-expanded={open === t}
              aria-label={`${t} 뜻 보기`}
              onClick={() => setOpen(open === t ? null : t)}
            >
              {t}?
            </button>
          ))}
          {open && <p className="term-def">{GLOSSARY[open]}</p>}
        </div>
      )}
    </article>
  );
}
