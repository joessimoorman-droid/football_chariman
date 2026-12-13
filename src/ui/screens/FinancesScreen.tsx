import { useState } from 'react';
import { FORCED_SALE_AFTER_WEEKS, formatMoney, formatWage, playerClub } from '../../game/engine';
import { INCOME_KEYS, SPEND_KEYS } from '../../game/finance';
import { loanLimit, loanRate, loanTerms, MAX_LOANS, payOffCost, payOffLoan, takeLoan } from '../../game/money';
import { EMBARGO_AFTER_WEEKS } from '../../game/transfers';
import { Card, Sheet, Stepper } from '../common';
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

export function FinancesScreen({ g, update }: ScreenProps) {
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
      {f.balance < 0 && <OverdraftNotice g={g} />}
      <div className="desk-grid finance-grid">
        <LoansCard g={g} update={update} />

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
      </div>
      <p className="fineprint">Loans, sponsors you negotiate, transfer fees and staff hiring arrive in later updates.</p>
    </div>
  );
}

function OverdraftNotice({ g }: { g: ScreenProps['g'] }) {
  const w = g.overdraftWeeks;
  const toEmbargo = EMBARGO_AFTER_WEEKS - w;
  const toSale = FORCED_SALE_AFTER_WEEKS - (w % FORCED_SALE_AFTER_WEEKS);
  return (
    <div className="notice bad">
      <b>In the red for {w} week{w === 1 ? '' : 's'}.</b> You pay interest every week.{' '}
      {toEmbargo > 0
        ? `In ${toEmbargo} more week${toEmbargo === 1 ? '' : 's'} the league bans you from buying players.`
        : `You can't buy players until the balance is positive.`}{' '}
      {`If it lasts ${toSale} more week${toSale === 1 ? '' : 's'}, the board sells your most valuable player.`}
    </div>
  );
}

function LoansCard({ g, update }: ScreenProps) {
  const limit = loanLimit(g);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(Math.round(limit / 2));
  const [years, setYears] = useState(3);
  const [msg, setMsg] = useState<string | null>(null);
  const terms = loanTerms(g, amount, years);
  const total = g.loans.reduce((s, l) => s + l.weeklyPayment, 0);

  return (
    <Card title="Bank loans">
      {g.loans.length === 0 && <div className="muted small">No loans. The bank will lend you up to {formatMoney(g, limit)} at {loanRate(g)}% a year.</div>}
      {g.loans.map((l) => (
        <div key={l.id} className="staff-row">
          <div className="staff-main">
            <div className="staff-name">{formatMoney(g, l.principal)} at {l.ratePct}%</div>
            <div className="staff-sub">
              {formatWage(g, l.weeklyPayment)} · {l.weeksLeft} weeks left · pay off now for {formatMoney(g, payOffCost(l))}
            </div>
          </div>
          <button
            className="btn small ghost"
            onClick={() => {
              setMsg(payOffLoan(g, l.id) ?? 'Loan paid off.');
              update();
            }}
          >
            Pay off
          </button>
        </div>
      ))}
      {total > 0 && (
        <div className="kv">
          <span>Repayments</span>
          <b>{formatWage(g, total)}</b>
        </div>
      )}
      {msg && <div className="talk-msg">{msg}</div>}
      {g.loans.length < MAX_LOANS && limit > 0 && (
        <button
          className="btn primary big"
          onClick={() => {
            setAmount(Math.max(1000, Math.round(limit / 2)));
            setOpen(true);
          }}
        >
          Borrow money
        </button>
      )}
      {open && (
        <Sheet title="Borrow from the bank" onClose={() => setOpen(false)}>
          <p className="muted small">
            The bank lends against your reputation and your ground. Better board trust means a lower rate. Up to {MAX_LOANS} loans at once.
          </p>
          <div className="field">
            <span>Amount (up to {formatMoney(g, limit)})</span>
            <Stepper value={amount} onChange={(v) => setAmount(Math.min(limit, Math.max(1000, v)))} format={(v) => formatMoney(g, v)} />
          </div>
          <div className="field">
            <span>Pay back over</span>
            <div className="segmented">
              {[1, 3, 5, 10].map((y) => (
                <button key={y} className={years === y ? 'on' : ''} onClick={() => setYears(y)}>
                  {y} yr
                </button>
              ))}
            </div>
          </div>
          <div className="kv">
            <span>Interest rate</span>
            <b>{terms.ratePct}% a year</b>
          </div>
          <div className="kv">
            <span>Repayment</span>
            <b>{formatWage(g, terms.weeklyPayment)}</b>
          </div>
          <div className="kv">
            <span>Total paid back</span>
            <b>{formatMoney(g, terms.weeklyPayment * terms.weeksLeft)}</b>
          </div>
          <button
            className="btn primary big"
            onClick={() => {
              const e = takeLoan(g, amount, years);
              setMsg(e ?? `${formatMoney(g, amount)} is in the bank.`);
              setOpen(false);
              update();
            }}
          >
            Take the loan
          </button>
        </Sheet>
      )}
    </Card>
  );
}
