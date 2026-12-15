import { useState } from 'react';
import { clearAlerts } from '../../game/alerts';
import type { GameAlert, GameState } from '../../game/types';
import { Sheet } from '../common';
import type { Tab } from '../GameShell';
import { EventCard } from '../screens/EventCard';

const ICON: Record<GameAlert['kind'], string> = {
  windowOpen: '🔓',
  windowClosed: '🔒',
  bid: '💶',
  youth: '🌱',
  sponsor: '🤝',
  deadline: '⏰',
  manager: '📋',
  finance: '🏦',
  contract: '✍️',
};

const TAB_FOR: Partial<Record<GameAlert['kind'], Tab>> = {
  windowOpen: 'transfers',
  bid: 'transfers',
  youth: 'squad',
  sponsor: 'club',
  manager: 'club',
  finance: 'finances',
  contract: 'squad',
};

const TAB_LABEL: Record<Tab, string> = {
  home: 'Home',
  squad: 'Squad',
  transfers: 'Transfers',
  league: 'League',
  club: 'Club',
  finances: 'Finances',
};

/** Everything that happened since the chairman last looked, in one pop-up. */
export function AlertsPopup({ g, update, goTo }: { g: GameState; update: () => void; goTo: (t: Tab) => void }) {
  const alerts = g.alerts ?? [];
  if (!alerts.length) return null;
  const close = (tab?: Tab) => {
    clearAlerts(g);
    update();
    if (tab) goTo(tab);
  };
  const tabs = [...new Set(alerts.map((a) => TAB_FOR[a.kind]).filter((t): t is Tab => !!t))];
  return (
    <Sheet title={alerts.length === 1 ? 'News just in' : `${alerts.length} things happened`} onClose={() => close()} className="popup">
      {alerts.map((a) => (
        <div key={a.id} className={`alert-item ${a.tone}`}>
          <span className="alert-icon" aria-hidden="true">
            {ICON[a.kind]}
          </span>
          <div>
            <div className="alert-title">{a.title}</div>
            <div className="alert-body">{a.body}</div>
          </div>
        </div>
      ))}
      <div className="popup-actions">
        {tabs.map((t) => (
          <button key={t} className="btn" onClick={() => close(t)}>
            Go to {TAB_LABEL[t]}
          </button>
        ))}
        <button className="btn primary" onClick={() => close()}>
          OK
        </button>
      </div>
    </Sheet>
  );
}

/** A club decision pops up the moment it arrives. Closing it leaves it on the home screen. */
export function DecisionPopup({ g, update }: { g: GameState; update: () => void }) {
  const pendingId = g.events?.pending?.id ?? null;
  const [openId, setOpenId] = useState<number | null>(null);
  const [seen, setSeen] = useState<number | null>(null);
  // A new decision opens the pop-up; it stays open after the answer to show what happened.
  if (pendingId !== null && pendingId !== seen) {
    setSeen(pendingId);
    setOpenId(pendingId);
  }
  if (openId === null) return null;
  return (
    <Sheet title="A decision for the chairman" onClose={() => setOpenId(null)} className="popup">
      <EventCard g={g} update={update} onDone={() => setOpenId(null)} />
    </Sheet>
  );
}
