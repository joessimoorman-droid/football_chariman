import { useState } from 'react';
import { answerEvent, effectLabel } from '../../game/events';
import { formatMoney } from '../../game/engine';
import type { GameState } from '../../game/types';
import { Card } from '../common';

type Result = NonNullable<ReturnType<typeof answerEvent>>;

/** A club event waiting for an answer, then what came of it. */
export function EventCard({ g, update, onDone }: { g: GameState; update: () => void; onDone?: () => void }) {
  const [result, setResult] = useState<Result | null>(null);
  const pending = g.events?.pending;

  if (result) {
    return (
      <Card className={`event-card done ${result.tone}`}>
        <div className="event-kicker">What happened</div>
        <div className="event-title">{result.title}</div>
        <p className="event-body">{result.text}</p>
        <button
          className="btn small"
          onClick={() => {
            setResult(null);
            onDone?.();
          }}
        >
          OK
        </button>
      </Card>
    );
  }
  if (!pending) return null;
  const balance = g.clubs[g.playerClubId].finances.balance;
  return (
    <Card className="event-card">
      <div className="event-kicker">Your decision</div>
      <div className="event-title">{pending.title}</div>
      <p className="event-body">{pending.body}</p>
      <div className="event-choices">
        {pending.choices.map((c, i) => (
          <button
            key={i}
            className="btn event-choice"
            onClick={() => {
              const r = answerEvent(g, i);
              update();
              if (r) setResult(r);
            }}
          >
            <span className="event-choice-label">{c.label}</span>
            <span className="event-choice-hint">
              {c.hint}
              {c.cost && balance - c.cost < 0 ? ` (leaves you ${formatMoney(g, balance - c.cost)})` : ''}
            </span>
          </button>
        ))}
      </div>
    </Card>
  );
}

/** Short-lived boosts from events, shown under board and fans. */
export function ActiveEffects({ g }: { g: GameState }) {
  const effects = g.events?.effects ?? [];
  if (!effects.length) return null;
  return (
    <div className="event-effects">
      {effects.map((e, i) => (
        <span key={i} className={`tag ${e.mult >= 1 ? 'good' : 'bad'}`}>
          {effectLabel(e)}
        </span>
      ))}
    </div>
  );
}
