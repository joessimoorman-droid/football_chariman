import { useState } from 'react';
import { formatMoney, formatWage, playerClub } from '../../game/engine';
import { appointManager, buyoutFee, isCaretaker, managerMarket, managerWageDemand, relationText, sackPayout } from '../../game/managers';
import type { Manager } from '../../game/types';
import { Bar, Card, Sheet, Stars, Stepper } from '../common';
import type { ScreenProps } from '../GameShell';

export function ManagerCard({ g, update }: ScreenProps) {
  const club = playerClub(g);
  const m = g.managers[club.managerId];
  const [browsing, setBrowsing] = useState(false);
  const [target, setTarget] = useState<{ manager: Manager; clubName?: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <Card title="Manager">
      <div className="manager-name">{m.name}</div>
      <div className="chips">
        <span className="chip">Quality {Math.round(m.quality)}</span>
        <span className="chip">{m.style}</span>
        <span className="chip">{m.formation}</span>
        <span className="chip">Age {m.age}</span>
      </div>
      <div className="kv">
        <span>Wage</span>
        <b>{formatWage(g, m.wage)}</b>
      </div>
      <div className="kv">
        <span>Contract</span>
        <b>
          {m.contractYears} year{m.contractYears === 1 ? '' : 's'} left
        </b>
      </div>
      <div className="kv">
        <span>Ambition</span>
        <b>
          <Stars n={m.ambition} />
        </b>
      </div>
      <div className="meter-row">
        <span>Relationship: {relationText(g.managerRelation)}</span>
        <Bar value={g.managerRelation} />
      </div>
      <p className="muted small">
        The manager is happier when you sign who they ask for and when the board's target is met. An unhappy manager gets less out of the team and may walk out. Ambitious
        managers can be poached by bigger clubs.
      </p>
      {msg && <div className="talk-msg">{msg}</div>}
      <button className="btn primary big" onClick={() => setBrowsing(true)}>
        Find a new manager
      </button>

      {browsing && (
        <Sheet title="Manager market" onClose={() => setBrowsing(false)}>
          <p className="muted small">
            {isCaretaker(m)
              ? `${m.name} is only in charge for now, so replacing them costs nothing.`
              : `Replacing ${m.name} costs ${formatMoney(g, sackPayout(m))} to pay off their contract.`}{' '}
            Managers at other clubs also need a buyout fee.
          </p>
          {managerMarket(g).map((x) => (
            <div key={x.manager.id} className={`staff-row ${x.refuses ? 'dim' : ''}`}>
              <div className="staff-main">
                <div className="staff-name">
                  {x.manager.name} <span className="muted small">· {Math.round(x.manager.quality)}</span>
                </div>
                <div className="staff-sub">
                  {x.manager.style}, {x.manager.formation} · {x.clubName ? `at ${x.clubName}, buyout ${formatMoney(g, buyoutFee(x.manager))}` : 'free agent'}
                </div>
                <div className="staff-sub">{x.refuses ?? `Wants ${formatWage(g, managerWageDemand(g, x.manager))}`}</div>
              </div>
              <button className="btn small primary" disabled={!!x.refuses} onClick={() => setTarget(x)}>
                Talk
              </button>
            </div>
          ))}
        </Sheet>
      )}

      {target && (
        <AppointSheet
          g={g}
          target={target}
          onClose={() => setTarget(null)}
          onDone={(text) => {
            setMsg(text);
            setTarget(null);
            setBrowsing(false);
            update();
          }}
        />
      )}
    </Card>
  );
}

function AppointSheet({
  g, target, onClose, onDone,
}: {
  g: ScreenProps['g'];
  target: { manager: Manager; clubName?: string };
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const club = playerClub(g);
  const current = g.managers[club.managerId];
  const demand = managerWageDemand(g, target.manager);
  const [wage, setWage] = useState(demand);
  const [years, setYears] = useState(2);
  const [err, setErr] = useState<string | null>(null);
  const fee = target.clubName ? buyoutFee(target.manager) : 0;
  const payout = sackPayout(current);

  return (
    <Sheet title={`Appoint ${target.manager.name}`} onClose={onClose}>
      <div className="field">
        <span>Wage</span>
        <Stepper value={wage} onChange={setWage} format={(v) => formatWage(g, v)} />
      </div>
      <div className="field">
        <span>Contract length</span>
        <div className="segmented">
          {[1, 2, 3, 4].map((y) => (
            <button key={y} className={years === y ? 'on' : ''} onClick={() => setYears(y)}>
              {y} yr
            </button>
          ))}
        </div>
      </div>
      {fee > 0 && (
        <div className="kv">
          <span>Buyout to {target.clubName}</span>
          <b>{formatMoney(g, fee)}</b>
        </div>
      )}
      {payout > 0 && (
        <div className="kv">
          <span>Pay off {current.name}</span>
          <b>{formatMoney(g, payout)}</b>
        </div>
      )}
      <div className="kv">
        <span>Total now</span>
        <b>{formatMoney(g, fee + payout)}</b>
      </div>
      <p className="muted small">A longer contract keeps them longer, but costs more to end early.</p>
      {err && <div className="talk-msg bad">{err}</div>}
      <button
        className="btn primary big"
        onClick={() => {
          const e = appointManager(g, target.manager.id, wage, years);
          if (e) setErr(e);
          else onDone(`${target.manager.name} is your new manager.`);
        }}
      >
        Offer the job
      </button>
    </Sheet>
  );
}
