import { useState } from 'react';
import { formatMoney, playerClub, playerGroup } from '../game/engine';
import type { GameState } from '../game/types';
import { Badge, textOn } from './common';
import { ClubScreen } from './screens/ClubScreen';
import { FinancesScreen } from './screens/FinancesScreen';
import { HomeScreen } from './screens/HomeScreen';
import { LeagueScreen } from './screens/LeagueScreen';
import { SquadScreen } from './screens/SquadScreen';
import { TransfersScreen } from './screens/TransfersScreen';

export type Tab = 'home' | 'squad' | 'transfers' | 'league' | 'club' | 'finances';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: '⌂' },
  { id: 'squad', label: 'Squad', icon: '👥' },
  { id: 'transfers', label: 'Transfers', icon: '🔁' },
  { id: 'league', label: 'League', icon: '🏆' },
  { id: 'club', label: 'Club', icon: '🏟' },
  { id: 'finances', label: 'Finances', icon: '💰' },
];

export interface ScreenProps {
  g: GameState;
  update: () => void;
}

export function GameShell({ g, update, onExit }: ScreenProps & { onExit: () => void }) {
  const [tab, setTab] = useState<Tab>('home');
  const club = playerClub(g);
  const group = playerGroup(g);
  const kit1 = club.kit.primary;
  const kit2 = club.kit.secondary;
  const style = {
    ['--kit1' as string]: kit1,
    ['--kit2' as string]: kit2,
    ['--kit1-text' as string]: textOn(kit1),
    ['--kit2-text' as string]: textOn(kit2),
  };

  return (
    <div className="shell" style={style}>
      <header className="topbar">
        <Badge badge={club.badge} kit={club.kit} size={40} />
        <div className="topbar-text">
          <div className="topbar-club">{club.name}</div>
          <div className="topbar-sub">
            {g.phase === 'seasonEnd' ? `Season ${g.season}/${String(g.season + 1).slice(2)} over` : `Week ${g.week + 1} · ${group.name}`}
          </div>
        </div>
        <div className={`topbar-money ${club.finances.balance < 0 ? 'neg' : ''}`}>{formatMoney(g, club.finances.balance)}</div>
        <button className="icon-btn" onClick={onExit} aria-label="Save and exit to menu" title="Menu">
          ☰
        </button>
      </header>

      <main className="content">
        {tab === 'home' && <HomeScreen g={g} update={update} goTo={setTab} />}
        {tab === 'squad' && <SquadScreen g={g} update={update} />}
        {tab === 'transfers' && <TransfersScreen g={g} update={update} />}
        {tab === 'league' && <LeagueScreen g={g} update={update} />}
        {tab === 'club' && <ClubScreen g={g} update={update} />}
        {tab === 'finances' && <FinancesScreen g={g} update={update} />}
      </main>

      <nav className="tabbar six">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            <span className="tab-icon">{t.icon}</span>
            <span className="tab-label">{t.label}</span>
            {t.id === 'transfers' && g.incomingBids.length > 0 && <span className="badge-dot">{g.incomingBids.length}</span>}
          </button>
        ))}
      </nav>
    </div>
  );
}
