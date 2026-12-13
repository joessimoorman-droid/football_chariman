import { useState } from 'react';
import { addMoney } from '../../game/finance';
import { formatMoney, formatWage, playerClub } from '../../game/engine';
import { regionName } from '../../game/scouting';
import { fireStaff, hireStaff, MAX_SCOUTS, maxStarsFor, ROLE_EFFECT, STAFF_PAYOFF_WEEKS, STAFF_ROLES } from '../../game/staff';
import type { Staff } from '../../game/types';
import { Card, Sheet, Stars } from '../common';
import type { ScreenProps } from '../GameShell';

export function StaffCard({ g, update }: ScreenProps) {
  const [hiring, setHiring] = useState(false);
  const [confirm, setConfirm] = useState<Staff | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const club = playerClub(g);
  const total = g.staff.reduce((s, x) => s + x.wage, 0);

  return (
    <Card title="Staff">
      {STAFF_ROLES.map((role) => {
        const people = g.staff.filter((s) => s.role === role);
        if (people.length === 0)
          return (
            <div key={role} className="staff-row">
              <div className="staff-main">
                <div className="staff-name muted">No {role}</div>
                <div className="staff-sub">{ROLE_EFFECT[role]}</div>
              </div>
            </div>
          );
        return people.map((s) => {
          const a = g.scouting.assignments.find((x) => x.scoutId === s.id);
          return (
            <div key={s.id} className="staff-row">
              <div className="staff-main">
                <div className="staff-name">
                  {s.role}: {s.name}
                </div>
                <div className="staff-sub">
                  <Stars n={s.stars} /> · {formatWage(g, s.wage)}
                  {s.role === 'Scout' && ` · ${a ? regionName(a.region) : 'unassigned'}`}
                </div>
              </div>
              <button className="btn small ghost" onClick={() => setConfirm(s)}>
                Let go
              </button>
            </div>
          );
        });
      })}
      <div className="kv">
        <span>Staff wage bill</span>
        <b>{formatWage(g, total)}</b>
      </div>
      {msg && <div className="talk-msg">{msg}</div>}
      <button className="btn primary big" onClick={() => setHiring(true)}>
        Hire staff
      </button>

      {confirm && (
        <Sheet title={`Let ${confirm.name} go?`} onClose={() => setConfirm(null)}>
          <p>
            You'll pay {STAFF_PAYOFF_WEEKS} weeks of wages: <b>{formatMoney(g, confirm.wage * STAFF_PAYOFF_WEEKS)}</b>.
          </p>
          <button
            className="btn danger big"
            onClick={() => {
              const payoff = fireStaff(g, confirm.id);
              addMoney(club, 'Staff wages', -payoff);
              setMsg(`${confirm.name} has left the club.`);
              setConfirm(null);
              update();
            }}
          >
            Let them go
          </button>
        </Sheet>
      )}

      {hiring && (
        <Sheet title="Hire staff" onClose={() => setHiring(false)}>
          <p className="muted small">
            With your reputation, staff up to {maxStarsFor(club.reputation)}★ will talk to you. Up to {MAX_SCOUTS} scouts; one of every other role. New names appear every 8 weeks.
          </p>
          {STAFF_ROLES.map((role) => {
            const options = g.staffMarket.filter((s) => s.role === role);
            if (!options.length) return null;
            return (
              <Card key={role} title={role}>
                <div className="muted small">{ROLE_EFFECT[role]}</div>
                {options.map((s) => (
                  <div key={s.id} className="staff-row">
                    <div className="staff-main">
                      <div className="staff-name">{s.name}</div>
                      <div className="staff-sub">
                        <Stars n={s.stars} /> · {formatWage(g, s.wage)}
                      </div>
                    </div>
                    <button
                      className="btn small primary"
                      onClick={() => {
                        const err = hireStaff(g, s.id);
                        setMsg(err ?? `${s.name} joins as ${s.role}.${s.role === 'Scout' ? ' Assign them a region in Transfers.' : ''}`);
                        if (!err) setHiring(false);
                        update();
                      }}
                    >
                      Hire
                    </button>
                  </div>
                ))}
              </Card>
            );
          })}
        </Sheet>
      )}
    </Card>
  );
}
