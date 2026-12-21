import type { Level, Signal } from '@/lib/types';
import { LEVEL_LABEL, SignalCard } from './SignalCard';

const SUMMARY: Level[] = ['red', 'yellow', 'green'];

export function ResultView({ signals, children }: { signals: Signal[]; children?: React.ReactNode }) {
  const count = (l: Level) => signals.filter((s) => s.level === l).length;
  return (
    <section aria-labelledby="result-title">
      <h2 id="result-title" className="step-title">
        점검 결과
      </h2>
      <p className="tally">
        {SUMMARY.map((l) => (
          <span key={l} className={`tally-item tally-${l}`}>{`${LEVEL_LABEL[l]} ${count(l)}`}</span>
        ))}
      </p>
      <div className="marks">
        {signals.map((s) => (
          <SignalCard key={s.id} signal={s} />
        ))}
      </div>
      {children}
      <p className="disclaimer">참고용 정보이며 법률 조언이 아닙니다.</p>
    </section>
  );
}
