import type { Currency, GameState, MoneyStyle, WagePeriod } from '../game/types';
import { formatMoney, formatWage } from '../game/engine';
import { TIPS, tipsOn } from './tips';

export function Tip({ g, id, update }: { g: GameState; id: string; update: () => void }) {
  const tip = TIPS[id];
  if (!tip || !tipsOn(g) || g.settings.seenTips?.includes(id)) return null;
  return (
    <div className="tip" role="note">
      <b>💡 {tip.title}</b>
      {tip.body}
      <div className="row-actions">
        <button
          className="btn small"
          onClick={() => {
            g.settings.seenTips = [...(g.settings.seenTips ?? []), id];
            update();
          }}
        >
          Got it
        </button>
        <button
          className="btn small ghost"
          onClick={() => {
            g.settings.tips = false;
            update();
          }}
        >
          Turn tips off
        </button>
      </div>
    </div>
  );
}

/** Currency, money and wage display, and tips. Saved with the career. */
export function SettingsPanel({ g, update }: { g: GameState; update: () => void }) {
  const set = (fn: () => void) => {
    fn();
    update();
  };
  const style = g.settings.moneyStyle ?? 'short';
  const sample = 1_250_000;
  return (
    <div className="stack settings-panel">
      <div className="field">
        <span>Currency</span>
        <div className="segmented">
          {(['€', '£', '$'] as Currency[]).map((c) => (
            <button key={c} className={g.settings.currency === c ? 'on' : ''} onClick={() => set(() => (g.settings.currency = c))}>
              {c}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Amounts</span>
        <div className="segmented">
          {(
            [
              ['short', 'Short'],
              ['full', 'Full'],
            ] as [MoneyStyle, string][]
          ).map(([id, label]) => (
            <button key={id} className={style === id ? 'on' : ''} onClick={() => set(() => (g.settings.moneyStyle = id))}>
              {label}
              <small>{formatMoney({ ...g, settings: { ...g.settings, moneyStyle: id } }, sample)}</small>
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Show wages per</span>
        <div className="segmented">
          {(['week', 'month', 'year'] as WagePeriod[]).map((w) => (
            <button key={w} className={g.settings.wagePeriod === w ? 'on' : ''} onClick={() => set(() => (g.settings.wagePeriod = w))}>
              {w}
            </button>
          ))}
        </div>
        <span className="muted small">A {formatMoney(g, 2_000)} weekly wage shows as {formatWage(g, 2_000)}. Contract talks use the same period.</span>
      </div>
      <div className="field">
        <span>Tips</span>
        <div className="segmented">
          <button className={tipsOn(g) ? 'on' : ''} onClick={() => set(() => (g.settings.tips = true))}>
            On
          </button>
          <button className={!tipsOn(g) ? 'on' : ''} onClick={() => set(() => (g.settings.tips = false))}>
            Off
          </button>
        </div>
        {tipsOn(g) && (g.settings.seenTips?.length ?? 0) > 0 && (
          <button className="btn small ghost" onClick={() => set(() => (g.settings.seenTips = []))}>
            Show all tips again
          </button>
        )}
      </div>
      <p className="fineprint">Settings only change how things are shown. They are saved with this career.</p>
    </div>
  );
}
