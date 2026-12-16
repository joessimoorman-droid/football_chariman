// League unlocking on screen: the chairman profile sheet with its nations,
// the choice of a nation to unlock, and what the end of a season opened.

import { useState } from 'react';
import { ACHIEVEMENTS } from '../game/achievements';
import { NATION_IDS, NATIONS } from '../game/nations';
import { earnedCount, firstStart, hardOpen, lockedNations, nationState, picksLeft, type NationState } from '../game/profile';
import type { GameState, NationId } from '../game/types';
import { AchievementsPanel } from './Achievements';
import { Card, Sheet } from './common';
import { Flag } from './Flag';
import { dismissPickPrompt, reset, unlock, usePickPrompt, useProfile } from './profileStore';
import { Stars } from './Stars';

const STATE_TEXT: Record<NationState, string> = {
  locked: 'Locked',
  open: 'Open',
  reached: 'Top tier reached',
  normal: 'Title on Normal · Hard mode open',
  hard: 'Title on Hard',
};

/** The medal beside a nation: bronze for the top tier, silver for the Normal title, gold for the Hard title. */
export function NationMark({ state }: { state: NationState }) {
  if (state === 'locked') return <span className="nation-mark locked" aria-hidden="true">🔒</span>;
  if (state === 'open') return null;
  return <span className={`nation-mark medal ${state}`} aria-hidden="true" />;
}

/** Locked nations to choose from. Tapping one asks before the pick is spent. */
export function NationPicker({ onDone }: { onDone?: () => void }) {
  const profile = useProfile();
  const [asking, setAsking] = useState<NationId | null>(null);
  const locked = lockedNations(profile) as NationId[];
  if (asking) {
    return (
      <div className="stack">
        <div className="unlock-ask">
          <Flag nation={asking} width={56} />
          <div>
            <strong>Unlock {NATIONS[asking].name}?</strong> <Stars nation={asking} />
            <div className="muted small">This uses your pick. New careers can then start in the {NATIONS[asking].tiers[4].name}.</div>
          </div>
        </div>
        <div className="popup-actions">
          <button className="btn ghost" onClick={() => setAsking(null)}>
            Back
          </button>
          <button
            className="btn primary"
            onClick={() => {
              unlock(asking);
              setAsking(null);
              onDone?.();
            }}
          >
            Unlock {NATIONS[asking].name}
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="grid-2">
      {locked.map((n) => (
        <button key={n} className="choice" onClick={() => setAsking(n)}>
          <Flag nation={n} width={44} />
          <span className="choice-text">
            {NATIONS[n].name}
            <Stars nation={n} />
          </span>
        </button>
      ))}
    </div>
  );
}

/** Pops up in a career when reaching the top tier has just earned a pick. It can wait: the pick stays on the profile. */
export function UnlockPopup() {
  const profile = useProfile();
  const prompt = usePickPrompt();
  if (!prompt || picksLeft(profile) <= 0) return null;
  return (
    <Sheet title="Choose a nation to unlock" onClose={dismissPickPrompt} className="popup">
      <p>You reached the top tier. That opens one more nation for new careers. This career carries on as it is.</p>
      <NationPicker onDone={dismissPickPrompt} />
      <button className="btn ghost" onClick={dismissPickPrompt}>
        Choose later
      </button>
    </Sheet>
  );
}

/** Every nation with how far the chairman has come there. */
function NationsCard() {
  const profile = useProfile();
  const [choosing, setChoosing] = useState(false);
  const picks = picksLeft(profile);
  const first = firstStart(profile);
  const open = first ? 0 : NATION_IDS.filter((n) => profile.nations.includes(n)).length;
  return (
    <Card
      title={
        <span className="ach-group">
          Nations
          <span className="muted">
            {open}/{NATION_IDS.length} open
          </span>
        </span>
      }
    >
      {first ? (
        <p className="ach-how">Your first career can start in any nation. Reach the top tier with a club to unlock another one.</p>
      ) : (
        <p className="ach-how">Reach the top tier in a nation to unlock another one. Win its title on Normal to open Hard mode there.</p>
      )}
      <p className="ach-how">Stars show how hard a nation is. More stars mean stronger leagues and a weaker first squad.</p>
      {picks > 0 && (
        <div className="notice unlock-notice">
          <span>
            You have {picks === 1 ? 'a nation' : `${picks} nations`} to unlock.
          </span>
          <button className="btn small" onClick={() => setChoosing(true)}>
            Choose
          </button>
        </div>
      )}
      <ul className="nation-list">
        {NATION_IDS.map((n) => {
          const state = first ? 'open' : nationState(profile, n);
          return (
            <li key={n} className={state}>
              <Flag nation={n} width={28} />
              <span className="nation-name">
                {NATIONS[n].name}
                <Stars nation={n} />
              </span>
              <span className="nation-state">{first ? 'Open for your first career' : STATE_TEXT[state]}</span>
              <NationMark state={state} />
            </li>
          );
        })}
      </ul>
      {choosing && (
        <Sheet title="Choose a nation to unlock" onClose={() => setChoosing(false)} className="popup">
          <NationPicker onDone={() => setChoosing(false)} />
        </Sheet>
      )}
    </Card>
  );
}

function ResetProfile() {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button className="btn ghost small" onClick={() => setAsking(true)}>
        Reset chairman profile
      </button>
    );
  }
  return (
    <div className="notice bad stack-tight">
      <strong>Start the chairman profile again?</strong>
      <span>Every nation locks again, and the achievements and titles are cleared. Your careers stay on this device, but they no longer count toward the profile.</span>
      <div className="row-actions">
        <button
          className="btn small danger"
          onClick={() => {
            reset();
            setAsking(false);
          }}
        >
          Reset
        </button>
        <button className="btn small ghost" onClick={() => setAsking(false)}>
          Keep it
        </button>
      </div>
    </div>
  );
}

/** The chairman profile: nations, then achievements. The reset is offered only outside a career. */
export function ProfileSheet({ onClose, allowReset }: { onClose: () => void; allowReset?: boolean }) {
  return (
    <Sheet title="Chairman profile" onClose={onClose}>
      <NationsCard />
      <AchievementsPanel />
      {allowReset && <ResetProfile />}
    </Sheet>
  );
}

/** A button that shows the counts and opens the profile. */
export function ProfileButton({ className = 'btn ghost', allowReset }: { className?: string; allowReset?: boolean }) {
  const profile = useProfile();
  const [open, setOpen] = useState(false);
  const picks = picksLeft(profile);
  const nations = firstStart(profile) ? 0 : NATION_IDS.filter((n) => profile.nations.includes(n)).length;
  return (
    <>
      <button className={`${className} profile-btn`} onClick={() => setOpen(true)}>
        <span>Chairman profile</span>
        <small>
          {nations} of {NATION_IDS.length} nations · ★ {earnedCount(profile)} of {ACHIEVEMENTS.length}
          {picks > 0 ? ` · ${picks === 1 ? 'a nation' : `${picks} nations`} to unlock` : ''}
        </small>
      </button>
      {open && <ProfileSheet onClose={() => setOpen(false)} allowReset={allowReset} />}
    </>
  );
}

/** On the season-end screen: what this season opened, and what is still waiting to be chosen. */
export function SeasonUnlocks({ g }: { g: GameState }) {
  const profile = useProfile();
  const [choosing, setChoosing] = useState(false);
  const s = g.lastSeasonSummary;
  if (!s || s.playoffPending) return null;
  const nation = NATIONS[g.nation];
  const picks = picksLeft(profile);
  const lines: string[] = [];
  if (s.outcome === 'champions') {
    if (g.difficulty === 'Normal') lines.push(`Hard mode is open for new careers in ${nation.name}.`);
    else if (g.difficulty === 'Easy' && !hardOpen(profile, g.nation)) lines.push(`Hard mode in ${nation.name} opens when you win the ${nation.tiers[0].name} on Normal.`);
  }
  if (!picks && !lines.length) return null;
  return (
    <Card title="Unlocked">
      <div className="stack-tight">
        {picks > 0 && (
          <div className="unlock-notice">
            <span>
              Reaching the top tier opens {picks === 1 ? 'one more nation' : `${picks} more nations`} for new careers.
            </span>
            <button className="btn small" onClick={() => setChoosing(true)}>
              Choose
            </button>
          </div>
        )}
        {lines.map((l) => (
          <div key={l}>{l}</div>
        ))}
      </div>
      {choosing && (
        <Sheet title="Choose a nation to unlock" onClose={() => setChoosing(false)} className="popup">
          <NationPicker onDone={() => setChoosing(false)} />
        </Sheet>
      )}
    </Card>
  );
}
