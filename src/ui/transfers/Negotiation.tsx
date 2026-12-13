import { useMemo, useState } from 'react';
import { formatMoney, formatWage } from '../../game/engine';
import { Rng } from '../../game/rng';
import { clubLabel } from '../../game/scouting';
import {
  offerContract, offerFee, renewContract, signPlayer, startContractTalk, startFeeTalk, type ContractTalk, type FeeTalk,
} from '../../game/transfers';
import type { GameState, Player } from '../../game/types';
import { Sheet, Stepper } from '../common';

/**
 * Two steps: agree a fee with the selling club (skipped for free agents and
 * renewals), then agree a contract with the player's agent.
 */
export function Negotiation({ g, p, renewal = false, onClose, onDone }: { g: GameState; p: Player; renewal?: boolean; onClose: () => void; onDone: () => void }) {
  const [fee, setFee] = useState<FeeTalk>(() => (renewal ? { ...startFeeTalk(g, p), status: 'agreed', agreedFee: 0, asking: 0 } : startFeeTalk(g, p)));
  const [feeOffer, setFeeOffer] = useState(() => Math.round(fee.asking * 0.8));
  const [sellOn, setSellOn] = useState(0);
  const [talk, setTalk] = useState<ContractTalk>(() => startContractTalk(g, p, renewal));
  const [wage, setWage] = useState(() => Math.round(talk.demandWage * 0.9));
  const [signing, setSigning] = useState(() => Math.round(talk.demandSigning * 0.7));
  const [years, setYears] = useState(talk.years);
  const [clause, setClause] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rng = useMemo(() => new Rng(g.rngState ^ p.id), [g.rngState, p.id]);
  const clauseValue = Math.max(50_000, Math.round((fee.asking || talk.demandWage * 100) * 2.5));
  const money = (n: number) => formatMoney(g, n);

  const feeStage = fee.status !== 'agreed';

  const submitFee = () => {
    const next = offerFee(g, fee, feeOffer, sellOn);
    setFee(next);
    if (next.counter) setFeeOffer(next.counter);
  };

  const submitContract = () => {
    const next = offerContract(g, talk, { wage, signingFee: signing, years, releaseClause: clause ? clauseValue : undefined });
    setTalk(next);
  };

  const complete = () => {
    const c = { wage, signingFee: signing, years, releaseClause: clause ? clauseValue : undefined };
    const err = renewal ? renewContract(g, p.id, c) : signPlayer(g, rng, p.id, fee.agreedFee ?? 0, fee.sellOnPct, c);
    if (err) setError(err);
    else onDone();
  };

  return (
    <Sheet title={renewal ? `New contract: ${p.lastName}` : `Sign ${p.firstName} ${p.lastName}`} onClose={onClose}>
      {feeStage && (
        <div className="stack">
          <h3>1. Fee with {clubLabel(g, p)}</h3>
          <div className="kv">
            <span>Asking price</span>
            <b>{money(fee.asking)}</b>
          </div>
          {p.releaseClause && (
            <div className="kv">
              <span>Release clause</span>
              <b>{money(p.releaseClause)}</b>
            </div>
          )}
          <div className="muted small">Round {Math.min(3, fee.round + 1)} of 3</div>
          {fee.status === 'open' && (
            <>
              <Stepper value={feeOffer} onChange={setFeeOffer} format={money} />
              <div className="field">
                <span>Sell-on clause for them (lowers their price)</span>
                <div className="segmented">
                  {[0, 10, 20].map((v) => (
                    <button key={v} className={sellOn === v ? 'on' : ''} onClick={() => setSellOn(v)}>
                      {v}%
                    </button>
                  ))}
                </div>
              </div>
              <button className="btn primary big" onClick={submitFee}>
                Offer {money(feeOffer)}
              </button>
            </>
          )}
          {fee.message && <div className={`talk-msg ${fee.status === 'collapsed' ? 'bad' : ''}`}>{fee.message}{fee.counter && fee.status === 'open' ? ` They'd take ${money(fee.counter)}.` : ''}</div>}
          {fee.status === 'collapsed' && (
            <button className="btn big" onClick={onClose}>
              Close
            </button>
          )}
        </div>
      )}

      {!feeStage && (
        <div className="stack">
          {!renewal && (
            <div className="talk-msg good">
              Fee agreed: {money(fee.agreedFee ?? 0)}
              {fee.sellOnPct ? ` plus a ${fee.sellOnPct}% sell-on` : ''}.
            </div>
          )}
          <h3>{renewal ? 'Contract offer' : '2. Contract with the agent'}</h3>
          <div className="kv">
            <span>Agent wants</span>
            <b>
              {formatWage(g, talk.demandWage)}, {money(talk.demandSigning)} to sign, {talk.years} year{talk.years > 1 ? 's' : ''}
            </b>
          </div>
          {renewal && (
            <div className="kv">
              <span>Current wage</span>
              <b>{formatWage(g, p.wage)}</b>
            </div>
          )}
          <div className="muted small">Round {Math.min(3, talk.round + 1)} of 3. Wages are per week in negotiations.</div>
          {talk.status === 'open' && (
            <>
              <div className="field">
                <span>Weekly wage</span>
                <Stepper value={wage} onChange={setWage} format={(v) => formatMoney(g, v)} />
              </div>
              <div className="field">
                <span>Signing fee</span>
                <Stepper value={signing} onChange={setSigning} format={money} />
              </div>
              <div className="field">
                <span>Contract length</span>
                <div className="segmented">
                  {[1, 2, 3, 4, 5].map((y) => (
                    <button key={y} className={years === y ? 'on' : ''} onClick={() => setYears(y)}>
                      {y} yr
                    </button>
                  ))}
                </div>
              </div>
              <label className="row">
                <input type="checkbox" checked={clause} onChange={(e) => setClause(e.target.checked)} style={{ width: 24, height: 24 }} />
                <span>
                  Release clause of {money(clauseValue)} <span className="muted small">(the player likes it, but a club can then buy them for that)</span>
                </span>
              </label>
              <button className="btn primary big" onClick={submitContract}>
                Make offer
              </button>
            </>
          )}
          {talk.message && <div className={`talk-msg ${talk.status === 'agreed' ? 'good' : talk.status === 'walked' ? 'bad' : ''}`}>{talk.message}</div>}
          {talk.status === 'agreed' && (
            <button className="btn primary big" onClick={complete}>
              {renewal ? 'Sign the new contract' : `Complete signing (${money((fee.agreedFee ?? 0) + signing)})`}
            </button>
          )}
          {talk.status === 'walked' && (
            <button className="btn big" onClick={onClose}>
              Close
            </button>
          )}
          {error && <div className="notice bad">{error}</div>}
        </div>
      )}
    </Sheet>
  );
}
