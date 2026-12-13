import { formatMoney, playerClub } from '../../game/engine';
import { INCOME_KEYS, SPEND_KEYS } from '../../game/finance';
import { Card } from '../common';
import type { ScreenProps } from '../GameShell';

function Breakdown({ g, data, keys, kind }: { g: ScreenProps['g']; data: Record<string, number>; keys: readonly string[]; kind: 'in' | 'out' }) {
  const rows = keys.map((k) => [k, Math.abs(data[k] ?? 0)] as const).filter(([, v]) => v > 0);
  const max = Math.max(1, ...rows.map(([, v]) => v));
  const total = rows.reduce((s, [, v]) => s + v, 0);
  if (rows.length === 0) return <div className="muted small">Nothing yet.</div>;
  return (
    <div className="breakdown">
      {rows
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => (
          <div key={k} className="bd-row">
            <div className="bd-label">
              <span>{k}</span>
              <b>{formatMoney(g, v)}</b>
            </div>
            <div className="bd-track">
              <div className={kind} style={{ width: `${(v / max) * 100}%` }} />
            </div>
          </div>
        ))}
      <div className="bd-total">
        <span>Total</span>
        <b>{formatMoney(g, total)}</b>
      </div>
    </div>
  );
}

export function FinancesScreen({ g }: ScreenProps) {
  const club = playerClub(g);
  const f = club.finances;
  const sum = (d: Record<string, number>) => Object.values(d).reduce((a, b) => a + b, 0);
  const lastNet = sum(f.lastWeek);
  const seasonNet = sum(f.season);

  return (
    <div className="stack">
      <Card className="balance-card" style={{ background: 'var(--kit1)', color: 'var(--kit1-text)' }}>
        <div className="muted-inv small">Bank balance</div>
        <div className="balance">{formatMoney(g, f.balance)}</div>
        <div className="small">
          Last week {lastNet >= 0 ? '+' : ''}
          {formatMoney(g, lastNet)} · This season {seasonNet >= 0 ? '+' : ''}
          {formatMoney(g, seasonNet)}
        </div>
      </Card>
      {f.balance < 0 && (
        <div className="notice bad">You are in the overdraft and paying interest every week. Raise income or cut costs before the board steps in.</div>
      )}

      <Card title="Money in this season">
        <Breakdown g={g} data={f.season} keys={INCOME_KEYS} kind="in" />
      </Card>
      <Card title="Money out this season">
        <Breakdown g={g} data={f.season} keys={SPEND_KEYS} kind="out" />
      </Card>
      <Card title="Last week">
        <Breakdown g={g} data={Object.fromEntries(Object.entries(f.lastWeek).filter(([, v]) => v > 0))} keys={INCOME_KEYS} kind="in" />
        <div style={{ height: 12 }} />
        <Breakdown g={g} data={Object.fromEntries(Object.entries(f.lastWeek).filter(([, v]) => v < 0))} keys={SPEND_KEYS} kind="out" />
      </Card>

      {f.history.length > 0 && (
        <Card title="Past seasons">
          <table className="league">
            <thead>
              <tr>
                <th className="left">Season</th>
                <th>In</th>
                <th>Out</th>
                <th>Balance</th>
              </tr>
            </thead>
            <tbody>
              {[...f.history].reverse().map((h) => (
                <tr key={h.season}>
                  <td className="left">
                    {h.season}/{String(h.season + 1).slice(2)}
                  </td>
                  <td>{formatMoney(g, h.income)}</td>
                  <td>{formatMoney(g, h.spend)}</td>
                  <td>{formatMoney(g, h.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <p className="fineprint">Loans, sponsors you negotiate, transfer fees and staff hiring arrive in later updates.</p>
    </div>
  );
}
