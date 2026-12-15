import { useState } from 'react';
import { formatMoney, formatWage, playerClub } from '../../game/engine';
import { seasonTicketHolders } from '../../game/finance';
import {
  fullCapacity, MAX_STAND_LEVEL, projectLabel, projectOptions, standCapacity, stadiumCapacity, stadiumUpkeepFor, startProject,
  wouldCloseGround, type ProjectOption,
} from '../../game/stadium';
import { Bar, Card, Sheet, Stat } from '../common';
import type { ScreenProps } from '../GameShell';

const GROUPS: { title: string; kinds: ProjectOption['kind'][] }[] = [
  { title: 'Stands', kinds: ['capacity', 'seats', 'roof'] },
  { title: 'Matchday', kinds: ['pitch', 'kiosks', 'shop', 'vip'] },
  { title: 'Football', kinds: ['training', 'academy'] },
];

export function StadiumCard({ g, update }: ScreenProps) {
  const club = playerClub(g);
  const st = g.stadium;
  const [confirm, setConfirm] = useState<ProjectOption | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const options = projectOptions(g);
  const busyStand = (i: number) => st.projects.find((p) => p.stand === i);

  const build = (o: ProjectOption) => {
    const err = startProject(g, o);
    setMsg(err ?? `Work has started: ${o.label.toLowerCase()}. Ready in ${o.weeks} weeks.`);
    setConfirm(null);
    update();
  };

  return (
    <>
      <Card title={st.name}>
        <div className="grid-3">
          <Stat label="capacity now" value={stadiumCapacity(st).toLocaleString()} sub={stadiumCapacity(st) < fullCapacity(st) ? `${fullCapacity(st).toLocaleString()} when done` : undefined} />
          <Stat label="season tickets" value={seasonTicketHolders(club).toLocaleString()} />
          <Stat label="fanbase" value={club.fanbase.toLocaleString()} />
        </div>
        <div className="stands">
          {st.stands.map((s, i) => {
            const p = busyStand(i);
            return (
              <div key={s.name} className={`stand ${p ? 'busy' : ''}`}>
                <div className="stand-name">{s.name}</div>
                <div className="stand-cap">{standCapacity(s).toLocaleString()}</div>
                <div className="stand-tags">
                  Level {s.level}/{MAX_STAND_LEVEL} · {s.seated ? 'seated' : 'standing'}
                  {s.roof ? ' · roof' : ''}
                </div>
                {p && <div className="stand-tags">🚧 {p.weeksLeft} wk left</div>}
              </div>
            );
          })}
        </div>
        <div className="kv">
          <span>Pitch</span>
          <b>{'●'.repeat(st.pitch)}{'○'.repeat(5 - st.pitch)}</b>
        </div>
        <div className="kv">
          <span>Kiosks · shop · VIP boxes</span>
          <b>
            {st.kiosks}/3 · {st.shop}/3 · {st.vip}/3
          </b>
        </div>
        <div className="kv">
          <span>Training ground · academy</span>
          <b>
            {club.trainingGround}/10 · {club.academy}/10
          </b>
        </div>
        <div className="kv">
          <span>Upkeep</span>
          <b>{formatWage(g, stadiumUpkeepFor(st))}</b>
        </div>
      </Card>

      {st.projects.length > 0 && (
        <Card title="Building work">
          {st.projects.map((p) => (
            <div key={p.id} className="meter-row">
              <span>
                {projectLabel(g, p)} · {p.weeksLeft} wk left
              </span>
              <Bar value={p.totalWeeks - p.weeksLeft} max={p.totalWeeks} color="var(--kit1)" />
            </div>
          ))}
          <p className="muted small">A stand with builders in only holds a third of its fans until the work is done.</p>
        </Card>
      )}

      {msg && <div className="talk-msg">{msg}</div>}

      {GROUPS.map((grp) => {
        const list = options.filter((o) => grp.kinds.includes(o.kind));
        if (!list.length) return null;
        return (
          <Card key={grp.title} title={`Build: ${grp.title.toLowerCase()}`}>
            {list.map((o) => {
              const afford = club.finances.balance >= o.cost;
              return (
                <div key={`${o.kind}-${o.stand ?? ''}`} className="staff-row">
                  <div className="staff-main">
                    <div className="staff-name">{o.label}</div>
                    <div className="staff-sub">{o.detail}</div>
                    <div className="staff-sub">
                      <b>{formatMoney(g, o.cost)}</b> · {o.weeks} weeks{o.blocked ? ` · ${o.blocked}` : ''}
                    </div>
                  </div>
                  <button className="btn small primary" disabled={!!o.blocked || !afford} onClick={() => (wouldCloseGround(g, o) ? setConfirm(o) : build(o))}>
                    {afford ? 'Build' : 'Too expensive'}
                  </button>
                </div>
              );
            })}
          </Card>
        );
      })}

      {confirm && (
        <Sheet title="Close the whole ground?" onClose={() => setConfirm(null)}>
          <p>Every stand would have builders in. Until one is finished, home matches are played at the opponent's ground and you only get half the usual takings.</p>
          <button className="btn danger big" onClick={() => build(confirm)}>
            Build anyway
          </button>
        </Sheet>
      )}
    </>
  );
}
