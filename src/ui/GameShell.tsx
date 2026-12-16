import { useState } from 'react';
import { formatMoney, playerClub, playerGroup } from '../game/engine';
import type { GameState } from '../game/types';
import { progress, when } from '../cloud/format';
import type { CloudMeta, CloudStatus } from '../cloud/types';
import { furtherAlong } from '../cloud/sync';
import { Badge, Card, Sheet, textOn } from './common';
import { SettingsPanel, Tip } from './Settings';
import { downloadBackup } from './backup';
import { ClubScreen } from './screens/ClubScreen';
import { FinancesScreen } from './screens/FinancesScreen';
import { HomeScreen } from './screens/HomeScreen';
import { LeagueScreen } from './screens/LeagueScreen';
import { SquadScreen } from './screens/SquadScreen';
import { TransfersScreen } from './screens/TransfersScreen';
import { VictoryScreen } from './Victory';
import { CareerReport } from './CareerReport';
import { closeVictory } from '../game/cups';
import { AlertsPopup, DecisionPopup } from './sim/Popups';
import { DeadlineBar } from './sim/Deadline';
import { PagesHost } from './pages/ClubPages';
import { deadlineDayActive, hourLabel } from '../game/deadline';
import { offseasonOver, offWeek } from '../game/offseason';
import { ProfileBanner } from './Achievements';
import { ProfileSheet, UnlockPopup } from './Unlocks';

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

export function GameShell({
  g,
  update,
  onExit,
  saveError,
  retrySave,
  cloudStatus,
  onKeepThisDevice,
  onUseCloud,
}: ScreenProps & {
  onExit: () => void;
  saveError: string | null;
  retrySave: () => void;
  cloudStatus: CloudStatus;
  onKeepThisDevice: () => void;
  onUseCloud: () => void;
}) {
  const [showCloud, setShowCloud] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [busy, setBusy] = useState(false);
  const deadline = deadlineDayActive(g);
  const club = playerClub(g);
  const group = playerGroup(g);
  // Winning the Continental Champions Cup shows the victory screen once; then the career goes on.
  const celebrating = !g.career && !!g.victory && !g.victory.seen;
  const playing = !g.career && !celebrating;
  const kit1 = club.kit.primary;
  const kit2 = club.kit.secondary;
  const style = {
    ['--kit1' as string]: kit1,
    ['--kit2' as string]: kit2,
    ['--kit1-text' as string]: textOn(kit1),
    ['--kit2-text' as string]: textOn(kit2),
  };

  return (
    <div className={`shell ${deadline && playing && tab !== 'home' ? 'with-deadline' : ''}`} style={style}>
      <header className="topbar">
        <Badge badge={club.badge} kit={club.kit} size={40} />
        <div className="topbar-text">
          <div className="topbar-club">{club.name}</div>
          <div className="topbar-sub">
            {g.phase === 'seasonEnd'
              ? `Season ${g.season}/${String(g.season + 1).slice(2)} over · ${offseasonOver(g) ? 'pre-season next' : `off-season week ${offWeek(g) + 1}`}`
              : deadline
                ? `Deadline day ${hourLabel(deadline.hour)} · Week ${g.week + 1}`
                : `Week ${g.week + 1} · ${group.name}`}
          </div>
        </div>
        <div className={`topbar-money ${club.finances.balance < 0 ? 'neg' : ''}`}>{formatMoney(g, club.finances.balance)}</div>
        {cloudStatus.state !== 'off' && (
          <button className={`icon-btn cloud-dot ${cloudStatus.state}`} onClick={() => setShowCloud((v) => !v)} aria-label={cloudLabel(cloudStatus)} title={cloudLabel(cloudStatus)}>
            ☁<span className="cloud-mark">{cloudStatus.state === 'synced' ? '✓' : cloudStatus.state === 'uploading' ? '↑' : cloudStatus.state === 'idle' ? '' : '!'}</span>
          </button>
        )}
        <button className="icon-btn" onClick={() => setShowSettings(true)} aria-label="Settings" title="Settings">
          ⚙
        </button>
        <button className="icon-btn" onClick={onExit} aria-label="Save and exit to menu" title="Menu">
          ☰
        </button>
      </header>

      {playing && tab !== 'home' && <DeadlineBar g={g} update={update} goTo={setTab} />}

      <main className="content">
        {saveError && (
          <div className="notice bad save-error">
            <strong>Your progress is not being saved.</strong> The browser refused to store it ({saveError}). Keep this page open and tap Try again. If it keeps failing,
            download a backup from the menu before closing the page.
            <div className="row-actions">
              <button className="btn small" onClick={retrySave}>
                Try again
              </button>
              <button className="btn small ghost" onClick={() => downloadBackup(g)}>
                Download backup
              </button>
            </div>
          </div>
        )}
        {showCloud && cloudStatus.state !== 'conflict' && cloudStatus.state !== 'off' && (
          <div className={`notice ${cloudStatus.state === 'offline' ? 'bad' : ''}`} onClick={() => setShowCloud(false)}>
            {cloudLabel(cloudStatus)}
          </div>
        )}
        {cloudStatus.state === 'conflict' && <CloudConflict g={g} cloud={cloudStatus.cloud} onKeepThisDevice={onKeepThisDevice} onUseCloud={onUseCloud} />}
        {g.career && <CareerOver g={g} onExit={onExit} />}
        {celebrating && (
          <VictoryScreen
            g={g}
            onKeepPlaying={() => {
              closeVictory(g);
              setTab('home');
              update();
            }}
            onExit={() => {
              closeVictory(g);
              update();
              onExit();
            }}
          />
        )}
        {playing && <Tip key={tab} g={g} id={tab} update={update} />}
        {playing && tab === 'home' && <HomeScreen g={g} update={update} goTo={setTab} onBusy={setBusy} />}
        {playing && tab === 'squad' && <SquadScreen g={g} update={update} />}
        {playing && tab === 'transfers' && <TransfersScreen g={g} update={update} />}
        {playing && tab === 'league' && <LeagueScreen g={g} update={update} />}
        {playing && tab === 'club' && <ClubScreen g={g} update={update} />}
        {playing && tab === 'finances' && <FinancesScreen g={g} update={update} />}
      </main>

      {showSettings && (
        <Sheet title="Settings" onClose={() => setShowSettings(false)}>
          <SettingsPanel g={g} update={update} />
        </Sheet>
      )}
      {playing && !busy && <DecisionPopup g={g} update={update} />}
      {playing && !busy && <AlertsPopup g={g} update={update} goTo={setTab} />}
      {playing && <PagesHost g={g} update={update} />}
      {playing && !busy && <UnlockPopup />}
      <ProfileBanner onOpen={() => setShowProfile(true)} />
      {showProfile && <ProfileSheet onClose={() => setShowProfile(false)} />}

      <nav className="tabbar six" aria-label="Sections">
        <div className="side-brand" aria-hidden="true">
          <span className="side-logo">FC</span>
          <span>Football Chairman</span>
        </div>
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
            <span className="tab-icon">{t.icon}</span>
            <span className="tab-label">{t.label}</span>
            {t.id === 'transfers' && g.incomingBids.length > 0 && <span className="badge-dot">{g.incomingBids.length}</span>}
            {t.id === 'home' && tab !== 'home' && g.events?.pending && <span className="badge-dot">!</span>}
          </button>
        ))}
      </nav>
    </div>
  );
}

function CareerOver({ g, onExit }: { g: GameState; onExit: () => void }) {
  const c = g.career!;
  const club = playerClub(g);
  return (
    <div className="stack career">
      <Card>
        <Badge badge={club.badge} kit={club.kit} size={72} />
        <h2>Your time at {club.name} is over</h2>
        <p className="muted">
          {g.chairmanName} stepped down after {c.seasons} season{c.seasons === 1 ? '' : 's'} ({c.startSeason}–{c.endSeason}).
        </p>
      </Card>
      <div className="desk-grid">
        <CareerReport g={g} />
      </div>
      <button className="btn primary big" onClick={onExit}>
        Back to the menu
      </button>
    </div>
  );
}

function cloudLabel(s: CloudStatus): string {
  switch (s.state) {
    case 'synced':
      return 'Saved to the cloud.';
    case 'uploading':
      return 'Saving to the cloud…';
    case 'idle':
      return 'Cloud saves are on. This career is uploaded after each week.';
    case 'offline':
      return `Not saved to the cloud yet: ${s.message} Your progress is still saved on this device, and the game tries again after the next week.`;
    case 'conflict':
      return 'This career was also played on another device.';
    default:
      return '';
  }
}

function CloudConflict({
  g,
  cloud,
  onKeepThisDevice,
  onUseCloud,
}: {
  g: GameState;
  cloud: CloudMeta;
  onKeepThisDevice: () => void;
  onUseCloud: () => void;
}) {
  const better = furtherAlong(g, cloud);
  return (
    <div className="notice bad stack-tight">
      <strong>This career was also played on {cloud.device === 'another device' ? 'another device' : `your ${cloud.device}`}.</strong>
      <span>Choose which version to keep. The other one is replaced.</span>
      <span>
        <b>This device:</b> {progress(g.season, g.week)}, saved {when(g.savedAt)}
        {better === 'local' ? ' (further on)' : ''}
      </span>
      <span>
        <b>Cloud:</b> {progress(cloud.season, cloud.week)}, saved {when(cloud.savedAt)}
        {better === 'cloud' ? ' (further on)' : ''}
      </span>
      <div className="row-actions">
        <button className={`btn small ${better === 'local' ? '' : 'ghost'}`} onClick={onKeepThisDevice}>
          Keep this device's
        </button>
        <button className={`btn small ${better === 'cloud' ? '' : 'ghost'}`} onClick={onUseCloud}>
          Use the cloud one
        </button>
      </div>
    </div>
  );
}
