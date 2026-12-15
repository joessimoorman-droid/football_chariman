import { useEffect, useRef, useState } from 'react';
import { ordinal, playerClub } from '../../game/engine';
import { anyClub } from '../../game/cups';
import { simStop, simWeek, stopText, type SimStop, type SimWeek } from '../../game/quicksim';
import type { GameState, MatchResult } from '../../game/types';
import { Sheet } from '../common';
import { ResultsList } from '../match/ResultsList';
import { DeadlinePrompt } from './Deadline';

/** Time each week stays on screen before the next one is played. */
const WEEK_MS = 750;

/**
 * Plays week after week on its own, showing each result as it comes in, and
 * stops as soon as something needs the chairman. Once that's dealt with, it can carry on.
 */
export function QuickSim({ g, update, onClose }: { g: GameState; update: () => void; onClose: () => void }) {
  const [rows, setRows] = useState<SimWeek[]>([]);
  const [stop, setStop] = useState<SimStop | null>(null);
  const [userStopped, setUserStopped] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [deadlineAsk, setDeadlineAsk] = useState(false);
  const running = !stop && !userStopped;
  // The chairman already dealt with what stopped the sim (answered the decision, read the news…).
  const handled = !!stop && stop.kind !== 'leagueOver' && !simStop(g);
  const resume = () => {
    setStop(null);
    setUserStopped(false);
  };
  const listEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!running) return;
    const t = setTimeout(
      () => {
        const s = simStop(g);
        if (s) {
          setStop(s);
          if (s.kind === 'deadlineDue') setDeadlineAsk(true);
          return;
        }
        const wasSeason = g.phase === 'season';
        const row = simWeek(g);
        // Pause once at the end of the league, so the season's outcome isn't skipped past.
        if (wasSeason && g.phase === 'seasonEnd') setStop({ kind: 'leagueOver' });
        update();
        setRows((r) => [...r, row]);
      },
      rows.length ? WEEK_MS : 150,
    );
    return () => clearTimeout(t);
  }, [running, rows.length, g, update]);

  useEffect(() => {
    listEnd.current?.scrollIntoView({ block: 'nearest' });
  }, [rows.length, stop]);

  const close = () => {
    setUserStopped(true);
    onClose();
  };

  return (
    <>
      <Sheet title={running ? 'Quick sim…' : 'Quick sim'} onClose={close} className="quick-sim">
        <div className="sim-rows">
          {rows.length === 0 && running && <p className="muted">Kicking off…</p>}
          {rows.map((r, i) => (
            <div key={i} className="sim-week">
              <button className="sim-head" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                <span className="sim-wk">Wk {r.week}</span>
                <span className="sim-games">
                  {r.cups.map((c, j) => (
                    <Line key={j} g={g} m={c.result} tag={cupTag(c.label)} />
                  ))}
                  {r.league ? <Line g={g} m={r.league} /> : !r.cups.length && <span className="muted">No match</span>}
                </span>
                <span className="sim-pos">{r.position ? ordinal(r.position) : '–'}</span>
              </button>
              {open === i && r.groupResults.length > 0 && <ResultsList g={g} results={r.groupResults} />}
            </div>
          ))}
          <div ref={listEnd} />
        </div>
        {running ? (
          <>
            <div className="sim-running" aria-live="polite">
              <span className="sim-dot" /> Playing week {g.week + 1}…
            </div>
            <button className="btn big" onClick={() => setUserStopped(true)}>
              ■ Stop
            </button>
          </>
        ) : (
          <>
            <div className={`notice ${stop && !handled ? '' : 'muted'}`}>
              <b>{handled ? 'Sorted. ' : stop ? 'Stopped: ' : 'Paused. '}</b>
              {handled ? 'Carry on with the quick sim?' : stop ? stopText(stop) : `${rows.length} week${rows.length === 1 ? '' : 's'} played.`}
            </div>
            {handled ? (
              <>
                <button className="btn primary big" onClick={resume}>
                  ▶ Continue quick sim
                </button>
                <button className="btn big" onClick={onClose}>
                  Cancel
                </button>
              </>
            ) : (
              <>
                {(!stop || stop.kind === 'leagueOver') && (
                  <button className="btn big" onClick={resume}>
                    ▶ Resume
                  </button>
                )}
                {stop?.kind === 'deadlineDue' && (
                  <button className="btn big" onClick={() => setDeadlineAsk(true)}>
                    Decide on deadline day
                  </button>
                )}
                <button className="btn primary big" onClick={onClose}>
                  Close
                </button>
              </>
            )}
          </>
        )}
      </Sheet>
      {deadlineAsk && (
        <DeadlinePrompt
          g={g}
          update={update}
          onClose={(choice) => {
            setDeadlineAsk(false);
            // Skipping carries straight on; taking part means playing the hours on the home screen.
            if (choice === 'skip') resume();
            else if (choice === 'take') onClose();
          }}
        />
      )}
    </>
  );
}

function cupTag(label: string): string {
  if (label.includes('playoff')) return 'PO';
  if (label.startsWith('Continental')) return 'CCC';
  return 'Cup';
}

function Line({ g, m, tag }: { g: GameState; m: MatchResult; tag?: string }) {
  const me = playerClub(g).id;
  const home = m.home === me;
  const opp = anyClub(g, home ? m.away : m.home);
  const us = home ? m.homeGoals : m.awayGoals;
  const them = home ? m.awayGoals : m.homeGoals;
  const res = us > them ? 'W' : us < them ? 'L' : 'D';
  return (
    <span className="sim-line">
      <span className={`form ${res}`}>{res}</span>
      {tag && <span className="tag">{tag}</span>} {us}-{them} {home ? 'v' : '@'} {opp.shortName}
    </span>
  );
}
