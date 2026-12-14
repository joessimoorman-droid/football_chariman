import { useState } from 'react';
import { FORCED_SALE_AFTER_WEEKS, formatMoney, formatWage, playerClub } from '../../game/engine';
import { COST_GUIDE, COST_HELP, recentChange, recentWeeks, weeklyBudget, type Health } from '../../game/budget';
import { incomeOf, INCOME_KEYS, SPEND_KEYS, spendOf } from '../../game/finance';
import type { FinanceWeek } from '../../game/types';
import { loanLimit, loanRate, loanTerms, MAX_LOANS, payOffCost, payOffLoan, takeLoan } from '../../game/money';
import { EMBARGO_AFTER_WEEKS } from '../../game/transfers';
import { Card, Sheet, Stepper } from '../common';
import type { ScreenProps } from '../GameShell';

type Period = 'week' | 'season' | number;

/** Finished weeks plus the latest one, which is filed when the next week is played. */
function weeksWithLatest(g: ScreenProps['g']): FinanceWeek[] {
  const f = playerClub(g).finances;
  const filed = f.weeks ?? [];
  const latest = g.phase === 'season' && g.week > 0 && !filed.some((w) => w.season === g.season && w.week === g.week) ? [{ season: g.season, week: g.week, data: f.lastWeek }] : [];
  return [...filed, ...latest];
}

const HEALTH_LABEL: Record<Health, string> = { ok: 'OK', high: 'High', over: 'Too high' };

function seasonLabel(season: number): string {
  return `${season}/${String(season + 1).slice(2)}`;
}

/** A tiny bar chart of one category over the last weeks. */
function Spark({ values, kind }: { values: number[]; kind: 'in' | 'out' }) {
  const max = Math.max(1, ...values);
  if (values.every((v) => v === 0)) return <span className="spark" />;
  return (
    <span className="spark" aria-hidden>
      {values.map((v, i) => (
        <i key={i} className={kind} style={{ height: `${Math.max(v > 0 ? 8 : 0, (v / max) * 100)}%` }} />
      ))}
    </span>
  );
}

function Breakdown({ g, data, keys, kind, income, spark }: {
  g: ScreenProps['g'];
  data: Record<string, number>;
  keys: readonly string[];
  kind: 'in' | 'out';
  /** Income of the same period, to show each cost as a share of it. */
  income: number;
  spark?: FinanceWeek[];
}) {
  const sign = kind === 'in' ? 1 : -1;
  const known = new Set<string>(keys);
  const all = [...keys, ...Object.keys(data).filter((k) => !known.has(k))];
  const rows = all.map((k) => [k, Math.max(0, sign * (data[k] ?? 0))] as const).filter(([, v]) => v > 0);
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
              <span>
                {k}
                {kind === 'out' && income > 0 && <small className="muted"> · {Math.round((v / income) * 100)}% of income</small>}
              </span>
              <span className="bd-right">
                {spark && <Spark kind={kind} values={spark.map((w) => Math.max(0, sign * (w.data[k] ?? 0)))} />}
                <b>{formatMoney(g, v)}</b>
              </span>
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
  const lastNet = incomeOf(f.lastWeek) + spendOf(f.lastWeek);
  const seasonNet = incomeOf(f.season) + spendOf(f.season);
  const [period, setPeriod] = useState<Period>('season');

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
        <BudgetCard g={g} />
        <WhereCard g={g} period={period} setPeriod={setPeriod} />
        <TrendCard g={g} />
        <LoansCard g={g} update={update} />
        {f.history.length > 0 && (
          <Card title="Past seasons">
            <table className="league">
              <thead>
                <tr>
                  <th className="left">Season</th>
                  <th>In</th>
                  <th>Out</th>
                  <th>Result</th>
                  <th>Balance</th>
                </tr>
              </thead>
              <tbody>
                {[...f.history].reverse().map((h) => {
                  const net = h.income + h.spend;
                  return (
                    <tr
                      key={h.season}
                      className={`tappable-row${period === h.season ? ' selected-row' : ''}`}
                      onClick={() => {
                        setPeriod(h.season);
                        document.getElementById('where-money-went')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                    >
                      <td className="left">{seasonLabel(h.season)}</td>
                      <td>{formatMoney(g, h.income)}</td>
                      <td>{formatMoney(g, -h.spend)}</td>
                      <td className={net < 0 ? 'bad-text' : 'good-text'}>
                        {net >= 0 ? '+' : ''}
                        {formatMoney(g, net)}
                      </td>
                      <td>{formatMoney(g, h.balance)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="fineprint" style={{ marginTop: 8 }}>
              Tap a season to see where its money went. A season includes the summer break after it.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}

/** A normal week now: regular income against regular costs, with the costs that are out of line flagged. */
function BudgetCard({ g }: { g: ScreenProps['g'] }) {
  const b = weeklyBudget(g);
  const [showIncome, setShowIncome] = useState(false);
  const flagged = b.costs.filter((c) => c.health !== 'ok');
  const worst = [...flagged].sort((a, c) => (c.health === 'over' ? 1 : 0) - (a.health === 'over' ? 1 : 0) || c.share - a.share)[0];
  const wages = b.costs.find((c) => c.key === 'Player wages');
  const maxBar = Math.max(1, ...b.costs.map((c) => c.share), ...b.costs.map((c) => COST_GUIDE[c.key]?.over ?? 0));
  return (
    <Card title="Your normal week" className="wide-card budget-card">
      <div className={`budget-head ${b.health}`}>
        <div>
          <div className="small muted">Regular income</div>
          <b>{formatWage(g, b.incomeTotal)}</b>
        </div>
        <div>
          <div className="small muted">Regular costs</div>
          <b>{formatWage(g, b.costTotal)}</b>
        </div>
        <div>
          <div className="small muted">{b.net >= 0 ? 'Left over' : 'Short by'}</div>
          <b className={b.net < 0 ? 'bad-text' : 'good-text'}>{formatWage(g, Math.abs(b.net))}</b>
        </div>
      </div>
      <p className="small budget-verdict">
        {b.net < 0
          ? `Your regular costs are bigger than your regular income, so the club loses money every week before prize money, transfers and one-offs.`
          : b.health === 'high'
            ? `Regular income only just covers regular costs. One bad signing tips you into losses.`
            : `Regular income covers regular costs. Losses come from one-off spending: see where the money went below.`}
        {worst && ` The biggest problem is ${worst.key.toLowerCase()}: ${Math.round(worst.share * 100)}% of income, where up to ${Math.round((COST_GUIDE[worst.key]?.high ?? 0) * 100)}% is healthy.`}
      </p>
      <div className="breakdown">
        {b.costs.map((c) => {
          const guide = COST_GUIDE[c.key];
          return (
            <div key={c.key} className={`bd-row budget-row ${c.health}`}>
              <div className="bd-label">
                <span>
                  {c.key}
                  {c.health !== 'ok' && <span className={`tag ${c.health === 'over' ? 'bad' : 'warn'}`}>{HEALTH_LABEL[c.health]}</span>}
                </span>
                <span className="bd-right">
                  <small className="muted">{Math.round(c.share * 100)}%</small>
                  <b>{formatWage(g, c.perWeek)}</b>
                </span>
              </div>
              <div className="bd-track budget-track">
                <div className={c.health === 'ok' ? 'neutral' : c.health === 'high' ? 'warn' : 'out'} style={{ width: `${Math.min(100, (c.share / maxBar) * 100)}%` }} />
                {guide && guide.high > 0 && <span className="budget-mark" style={{ left: `${(guide.high / maxBar) * 100}%` }} title={`Healthy up to ${Math.round(guide.high * 100)}%`} />}
              </div>
              {c.health !== 'ok' && <div className="fineprint">{COST_HELP[c.key]}</div>}
              {c.key === 'Player wages' && wages && b.leagueWageBill > 0 && (
                <div className="fineprint">
                  The middle club in your league pays {formatWage(g, b.leagueWageBill)}
                  {wages.perWeek > b.leagueWageBill * 1.15 ? `, so you pay ${Math.round((wages.perWeek / b.leagueWageBill - 1) * 100)}% more.` : '.'}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {b.emptySponsorSlots > 0 && (
        <div className="notice small" style={{ marginTop: 10 }}>
          {b.emptySponsorSlots} of 5 sponsor slots are empty. Every deal adds to your regular income: pick one under Club → Sponsors.
        </div>
      )}
      <button className="btn small ghost" style={{ marginTop: 10 }} onClick={() => setShowIncome(!showIncome)}>
        {showIncome ? 'Hide' : 'Show'} where regular income comes from
      </button>
      {showIncome && (
        <div className="breakdown" style={{ marginTop: 8 }}>
          {b.income.map((l) => (
            <div key={l.key} className="kv">
              <span>
                {l.key}
                {l.estimate && <small className="muted"> (estimate)</small>}
              </span>
              <b>{formatWage(g, l.perWeek)}</b>
            </div>
          ))}
        </div>
      )}
      <p className="fineprint" style={{ marginTop: 8 }}>
        Matchday money is averaged over the season, since you play at home about every other week. Season tickets are paid up front and spread over the season here. The marker on each bar is the healthy limit.
      </p>
    </Card>
  );
}

/** Income and spending by category, for the latest week, this season or a past one. */
function WhereCard({ g, period, setPeriod }: { g: ScreenProps['g']; period: Period; setPeriod: (p: Period) => void }) {
  const f = playerClub(g).finances;
  const past = typeof period === 'number' ? f.history.find((h) => h.season === period) : undefined;
  const data = period === 'week' ? f.lastWeek : period === 'season' ? f.season : (past?.byKey ?? null);
  const spark = period === 'season' ? recentWeeks(weeksWithLatest(g), 12).filter((w) => w.season === g.season) : undefined;
  const income = data ? incomeOf(data) : 0;
  const spend = data ? -spendOf(data) : 0;
  return (
    <Card title={<span id="where-money-went">Where the money went</span>}>
      <select className="select" value={String(period)} onChange={(e) => setPeriod(e.target.value === 'week' || e.target.value === 'season' ? e.target.value : Number(e.target.value))}>
        <option value="week">Latest week</option>
        <option value="season">This season ({seasonLabel(g.season)})</option>
        {[...f.history].reverse().map((h) => (
          <option key={h.season} value={h.season}>
            {seasonLabel(h.season)}
          </option>
        ))}
      </select>
      {!data && past && (
        <p className="muted small" style={{ marginTop: 10 }}>
          This season was played before the game kept money by category, so only the totals are known: {formatMoney(g, past.income)} in, {formatMoney(g, -past.spend)} out. From now on every season is kept in full.
        </p>
      )}
      {data && (
        <>
          <div className={`where-net ${income - spend < 0 ? 'bad' : 'good'}`}>
            <span>{income - spend < 0 ? 'Lost' : 'Made'}</span>
            <b>{formatMoney(g, Math.abs(income - spend))}</b>
          </div>
          <h3 className="where-h">Money out</h3>
          <Breakdown g={g} data={data} keys={SPEND_KEYS} kind="out" income={income} spark={spark?.length ? spark : undefined} />
          <h3 className="where-h">Money in</h3>
          <Breakdown g={g} data={data} keys={INCOME_KEYS} kind="in" income={income} spark={spark?.length ? spark : undefined} />
          {spark && spark.length > 0 && <p className="fineprint" style={{ marginTop: 8 }}>The little bars show each category over the last {spark.length} week{spark.length === 1 ? '' : 's'}.</p>}
        </>
      )}
    </Card>
  );
}

/** Profit or loss in each of the last weeks, and which costs drove the latest ones. */
function TrendCard({ g }: { g: ScreenProps['g'] }) {
  const all = weeksWithLatest(g);
  const weeks = recentWeeks(all, 12);
  if (weeks.length === 0) {
    return (
      <Card title="Week by week">
        <p className="muted small">Each week shows up here once it is played, with what it made or lost.</p>
      </Card>
    );
  }
  const nets = weeks.map((w) => incomeOf(w.data) + spendOf(w.data));
  const max = Math.max(1, ...nets.map(Math.abs));
  const avg = nets.reduce((a, b) => a + b, 0) / nets.length;
  const lost = nets.filter((n) => n < 0).length;
  // Which spending categories grew lately, this season.
  const rising = SPEND_KEYS.map((k) => ({ k, ch: recentChange(all, g.season, k) }))
    .filter((x): x is { k: (typeof SPEND_KEYS)[number]; ch: number } => x.ch !== null && x.ch > 0.15)
    .sort((a, b) => b.ch - a.ch)
    .slice(0, 3);
  return (
    <Card title="Week by week">
      <div className="week-chart" role="img" aria-label="Profit or loss in each recent week">
        {weeks.map((w, i) => (
          <div key={`${w.season}-${w.week}`} className="wc-col" title={`${seasonLabel(w.season)} week ${w.week}: ${formatMoney(g, nets[i])}`}>
            <div className="wc-up">{nets[i] > 0 && <i className="in" style={{ height: `${(nets[i] / max) * 100}%` }} />}</div>
            <div className="wc-down">{nets[i] < 0 && <i className="out" style={{ height: `${(-nets[i] / max) * 100}%` }} />}</div>
            <small>{w.week}</small>
          </div>
        ))}
      </div>
      <div className="kv">
        <span>Average week</span>
        <b className={avg < 0 ? 'bad-text' : 'good-text'}>
          {avg >= 0 ? '+' : ''}
          {formatMoney(g, avg)}
        </b>
      </div>
      <div className="kv">
        <span>Weeks with a loss</span>
        <b>
          {lost} of {weeks.length}
        </b>
      </div>
      {rising.length > 0 && (
        <p className="small" style={{ marginTop: 6 }}>
          Spending more lately: {rising.map((r) => `${r.k.toLowerCase()} (+${Math.round(r.ch * 100)}%)`).join(', ')}, comparing the last 4 weeks with the season average.
        </p>
      )}
      <p className="fineprint" style={{ marginTop: 6 }}>Home weeks bring matchday money, so weeks often swing between profit and loss. The average is what counts.</p>
    </Card>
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
