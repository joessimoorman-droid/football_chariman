import { useEffect, type ReactNode } from 'react';
import { anyClub, anyPlayer, countryName, isForeign, nationOf, seasonLabel } from '../../game/cups';
import { clubNames, ordinal, squadOf } from '../../game/engine';
import { computeTable } from '../../game/league';
import { NATIONS } from '../../game/nations';
import { initials } from '../../game/players';
import { band } from '../../game/scouting';
import type { GameState, Player } from '../../game/types';
import { Avatar, Badge, Card, Sheet } from '../common';
import { Flag } from '../Flag';
import { MarketPlayer } from '../screens/TransfersScreen';
import { PlayerTable, type Column } from '../table/PlayerTable';
import { ageCol, bandCache, BandPill, nameCol, ovrCol, posCol } from '../table/columns';
import { backPage, closePages, openPlayer, usePages } from './pages';
import { ClubLink, PlayerHistory } from './PlayerHistory';
import { awayKitOf } from '../../game/worldgen';
import { Jersey } from '../Jersey';

const GREY_KIT = { primary: '#64748b', secondary: '#e2e8f0' };

/** Shows the club or player page on top of the stack. Rendered once by the game shell. */
export function PagesHost({ g, update }: { g: GameState; update: () => void }) {
  const pages = usePages();
  // Leaving the game closes any open page.
  useEffect(() => closePages, []);
  const top = pages.at(-1);
  if (!top) return null;
  const back = pages.length > 1;
  const title = (text: ReactNode) => (
    <span className="page-title">
      {back && (
        <button className="icon-btn page-back" onClick={backPage} aria-label="Back">
          ‹
        </button>
      )}
      <span className="page-title-text">{text}</span>
    </span>
  );

  if (top.kind === 'club') {
    const club = anyClub(g, top.id);
    if (!club) return <Gone title={title('Club')} text="This club is no longer in the game." />;
    return (
      <Sheet key={pages.length} title={title(club.name)} onClose={closePages} className="page-sheet">
        <ClubPage g={g} id={top.id} />
      </Sheet>
    );
  }

  const p = anyPlayer(g, top.id);
  if (!p) return <Gone title={title('Player')} text="This player has retired or left the game." />;
  // Players you could sign open the transfer card, with their history on it.
  if (g.players[p.id] === p && p.clubId !== g.playerClubId) return <MarketPlayer key={pages.length} g={g} p={p} update={update} onClose={backPage} />;
  return (
    <Sheet key={pages.length} title={title(`${p.firstName} ${p.lastName}`)} onClose={closePages} className="page-sheet">
      <PlayerPage g={g} p={p} />
    </Sheet>
  );
}

function Gone({ title, text }: { title: ReactNode; text: string }) {
  return (
    <Sheet title={title} onClose={closePages} className="page-sheet">
      <div className="muted">{text}</div>
    </Sheet>
  );
}

function statCols(): Column[] {
  return [
    { id: 'apps', label: 'Apps', title: 'Appearances this season', sort: (p) => p.seasonApps, render: (p) => p.seasonApps },
    { id: 'gls', label: 'Gls', title: 'Goals this season', sort: (p) => p.seasonGoals, render: (p) => p.seasonGoals },
    {
      id: 'avg',
      label: 'Avg',
      title: 'Average match rating this season',
      sort: (p) => (p.seasonApps ? p.seasonRatingSum / p.seasonApps : 0),
      render: (p) => (p.seasonApps ? (p.seasonRatingSum / p.seasonApps).toFixed(1) : '–'),
    },
  ];
}

function ClubPage({ g, id }: { g: GameState; id: number }) {
  const club = anyClub(g, id);
  const foreign = isForeign(g, id);
  const cc = g.continental;
  const group = foreign ? undefined : g.groups.find((x) => x.clubIds.includes(id));
  const table = group ? computeTable(group, clubNames(g)) : [];
  const pos = table.findIndex((r) => r.clubId === id) + 1;
  const started = table.some((r) => r.played > 0);
  const manager = foreign ? cc?.foreignManagers[club.managerId] : g.managers[club.managerId];
  const squad: Player[] = foreign ? Object.values(cc?.foreignPlayers ?? {}).filter((p) => p.clubId === id) : squadOf(g, id);
  const bands = bandCache(g);
  const nation = nationOf(g, id);
  const tags = (p: Player) => (
    <>
      {p.loan && p.loan.clubId === id && <span className="ttag">loan</span>}
      {g.scouting.shortlist.includes(p.id) && <span className="tstar" title="On your shortlist">★</span>}
    </>
  );

  return (
    <>
      <div className="club-page-head">
        <Badge badge={club.badge} kit={club.kit} size={64} />
        <Jersey kit={club.kit} size={44} title="Home kit" />
        <Jersey kit={awayKitOf(club)} size={44} title="Away kit" />
        <div className="stack-tight">
          <div className="muted small">
            {club.town}
            {foreign && (
              <>
                {' · '}
                <Flag nation={nation} width={16} /> {countryName(nation)}
              </>
            )}
          </div>
          <div className="chips">
            {group && <span className="chip">Tier {group.tier}: {group.name}</span>}
            {group && <span className="chip">{started ? `${ordinal(pos)} of ${table.length}` : 'Season not started'}</span>}
            {club.isPlayer && <span className="chip">Your club</span>}
          </div>
        </div>
      </div>

      <Card>
        {manager && (
          <div className="kv">
            <span>Manager</span>
            <b>
              {manager.name} · {manager.style}, {manager.formation}
            </b>
          </div>
        )}
        <div className="kv">
          <span>Stadium</span>
          <b>{club.stadiumCapacity.toLocaleString()} seats</b>
        </div>
        <div className="kv">
          <span>Fans</span>
          <b>{club.fanbase.toLocaleString()}</b>
        </div>
        <div className="kv">
          <span>Reputation</span>
          <b>{Math.round(club.reputation)}/100</b>
        </div>
      </Card>

      <h3>Squad</h3>
      {squad.length ? (
        <>
          <PlayerTable
            id="club-page-squad"
            players={squad}
            columns={[nameCol(tags), posCol, ageCol, ovrCol(bands), ...statCols()]}
            defaultSort={{ id: 'ovr', desc: true }}
            onRowClick={(p) => openPlayer(p.id)}
            nameFilter={false}
            positionFilter={false}
          />
          <div className="muted small">
            {club.isPlayer ? 'Tap a player for his career so far.' : 'Ratings are your scouts’ estimates. Tap a player for his career and to shortlist or make an offer.'}
          </div>
        </>
      ) : (
        <div className="muted small">{foreign ? 'Their squad is only known while they are in the Continental Champions Cup.' : 'No players.'}</div>
      )}

      {club.history.length > 0 && (
        <>
          <h3>Seasons</h3>
          <div className="table-wrap">
            <table className="league history-table">
              <thead>
                <tr>
                  <th className="left">Season</th>
                  <th className="left">League</th>
                  <th>Finish</th>
                </tr>
              </thead>
              <tbody>
                {[...club.history].reverse().map((h) => (
                  <tr key={h.season}>
                    <td className="left">{seasonLabel(h.season)}</td>
                    <td className="left">
                      Tier {h.tier}: {h.group}
                    </td>
                    <td>{ordinal(h.position)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

function PlayerPage({ g, p }: { g: GameState; p: Player }) {
  const own = g.players[p.id] === p;
  const club = p.clubId > 0 ? anyClub(g, p.clubId) : undefined;
  const b = own ? band(g, p) : null;
  const nat = p.nationality === 'RoW' ? 'Rest of world' : (NATIONS[p.nationality as keyof typeof NATIONS]?.name ?? countryName(p.nationality));
  return (
    <>
      <div className="player-head">
        <Avatar text={initials(p)} kit={club?.kit ?? GREY_KIT} size={64} />
        <div>
          <div className="chips">
            <span className="chip">{p.positions.join(' · ')}</span>
            <span className="chip">Age {p.age}</span>
            <span className="chip">
              <Flag nation={p.nationality} width={18} /> {nat}
            </span>
          </div>
          <div className="chips">
            {club ? (
              <ClubLink g={g} id={club.id} className="chip">
                {club.name}
              </ClubLink>
            ) : (
              <span className="chip">{p.abroadClub ?? 'Free agent'}</span>
            )}
            {p.loan && (
              <span className="chip">
                On loan at{' '}
                {p.loan.clubId > 0 ? (
                  <ClubLink g={g} id={p.loan.clubId}>
                    {p.loan.clubName}
                  </ClubLink>
                ) : (
                  p.loan.clubName
                )}
              </span>
            )}
          </div>
        </div>
        {b && <BandPill lo={b.lo} hi={b.hi} />}
      </div>
      <h3>Career</h3>
      {own ? <PlayerHistory g={g} p={p} /> : <div className="muted small">Players from abroad have no history on record.</div>}
    </>
  );
}
