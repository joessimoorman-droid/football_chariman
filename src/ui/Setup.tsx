import { useMemo, useState } from 'react';
import { DIFFICULTY, FACILITY_SLIDERS, SETUP } from '../game/config';
import { clubName, townName } from '../game/names';
import { fullNameOf, generateName } from '../game/personNames';
import { NATIONS, NATION_IDS } from '../game/nations';
import { Rng } from '../game/rng';
import type { Badge as BadgeT, Difficulty, NationId, SetupSliders } from '../game/types';
import {
  BADGE_ICONS, BADGE_SHAPES, fitToBudget, KIT_COLOURS, PRESETS, randomSliders, SLIDER_LABELS, sliderMaxFor, sliderTotal, type NewGameOptions,
} from '../game/worldgen';
import { Badge, textOn } from './common';
import { Flag } from './Flag';

const STEPS = ['Nation', 'Club', 'Chairman', 'Resources'];

const SLIDER_HINTS: Record<keyof SetupSliders, string> = {
  cash: 'Money in the bank on day one',
  squad: 'How good your first squad is',
  stadium: 'Capacity, so more ticket money',
  training: 'Players improve faster',
  academy: 'Better youngsters every summer',
  fanbase: 'More fans buying tickets and shirts',
  sponsors: 'Bigger sponsor deals',
};

export function Setup({ slot, onCancel, onStart }: { slot: number; onCancel: () => void; onStart: (o: NewGameOptions) => void }) {
  const rng = useMemo(() => new Rng(Date.now() & 0xffffffff), []);
  const [step, setStep] = useState(0);
  const [nation, setNation] = useState<NationId>('ENG');
  const [town, setTown] = useState('');
  const [name, setName] = useState('');
  const [primary, setPrimary] = useState(KIT_COLOURS[0]);
  const [secondary, setSecondary] = useState(KIT_COLOURS[9]);
  const [badge, setBadge] = useState<BadgeT>({ shape: 'shield', icon: '★' });
  const [chairman, setChairman] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('Normal');
  const [sliders, setSliders] = useState<SetupSliders>(fitToBudget(PRESETS.Balanced, 'Normal'));

  const budget = SETUP.budget[difficulty];
  const left = budget - sliderTotal(sliders);
  const kit = { primary, secondary };

  const randomClub = (n: NationId = nation) => {
    const t = townName(rng, n);
    setTown(t);
    setName(clubName(rng, n, t));
  };
  const randomChairman = () => {
    setChairman(fullNameOf(generateName(rng, nation)));
  };

  const pickNation = (n: NationId) => {
    setNation(n);
    randomClub(n);
    setChairman(fullNameOf(generateName(rng, n)));
  };

  const canNext = step === 0 ? true : step === 1 ? name.trim().length > 1 : step === 2 ? chairman.trim().length > 1 : left >= 0;

  const next = () => {
    if (step === 0 && !name) randomClub();
    if (step === 0 && !chairman) randomChairman();
    if (step < STEPS.length - 1) setStep(step + 1);
    else
      onStart({
        seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0,
        slot,
        nation,
        clubName: name.trim(),
        town: town || name.trim(),
        kit,
        badge,
        chairmanName: chairman.trim(),
        difficulty,
        sliders,
      });
  };

  const setSlider = (k: keyof SetupSliders, v: number) => {
    const others = sliderTotal(sliders) - sliders[k];
    const capped = Math.min(v, budget - others, sliderMaxFor(k, difficulty));
    setSliders({ ...sliders, [k]: Math.max(0, capped) });
  };

  return (
    <div className="setup" style={{ ['--kit1' as string]: primary, ['--kit2' as string]: secondary, ['--kit1-text' as string]: textOn(primary) }}>
      <div className="setup-head">
        <button className="btn ghost small" onClick={step === 0 ? onCancel : () => setStep(step - 1)}>
          ← {step === 0 ? 'Back' : STEPS[step - 1]}
        </button>
        <div className="steps">
          {STEPS.map((s, i) => (
            <span key={s} className={`step-dot ${i <= step ? 'on' : ''}`} />
          ))}
        </div>
      </div>

      {step === 0 && (
        <div className="stack">
          <h2>Choose your nation</h2>
          <p className="muted">You start in the fifth tier. Every nation has five tiers with its own promotion rules.</p>
          <div className="grid-2">
            {NATION_IDS.map((n) => (
              <button key={n} className={`choice ${nation === n ? 'selected' : ''}`} onClick={() => pickNation(n)}>
                <Flag nation={n} width={44} />
                <span>{NATIONS[n].name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="stack">
          <h2>Your club</h2>
          <div className="club-preview" style={{ background: primary, color: textOn(primary), borderColor: secondary }}>
            <Badge badge={badge} kit={kit} size={64} />
            <div>
              <div className="club-preview-name">{name || 'Your club'}</div>
              <div className="club-preview-sub">{NATIONS[nation].tiers[4].name}</div>
            </div>
          </div>
          <label className="field">
            <span>Club name</span>
            <div className="row">
              <input value={name} maxLength={28} onChange={(e) => { setName(e.target.value); setTown(''); }} placeholder="Club name" />
              <button className="btn small" onClick={() => randomClub()}>
                🎲 Random
              </button>
            </div>
          </label>
          <div className="field">
            <span>Main kit colour</span>
            <div className="swatches">
              {KIT_COLOURS.map((c) => (
                <button key={c} className={`swatch ${primary === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setPrimary(c)} aria-label={`Main colour ${c}`} />
              ))}
            </div>
          </div>
          <div className="field">
            <span>Second kit colour</span>
            <div className="swatches">
              {KIT_COLOURS.map((c) => (
                <button key={c} className={`swatch ${secondary === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setSecondary(c)} aria-label={`Second colour ${c}`} />
              ))}
            </div>
          </div>
          <div className="field">
            <span>Badge shape</span>
            <div className="row wrap">
              {BADGE_SHAPES.map((s) => (
                <button key={s} className={`choice small ${badge.shape === s ? 'selected' : ''}`} onClick={() => setBadge({ ...badge, shape: s })}>
                  <Badge badge={{ ...badge, shape: s }} kit={kit} size={36} />
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span>Badge icon</span>
            <div className="row wrap">
              {BADGE_ICONS.map((i) => (
                <button key={i} className={`choice small ${badge.icon === i ? 'selected' : ''}`} onClick={() => setBadge({ ...badge, icon: i })}>
                  <span style={{ fontSize: 22 }}>{i}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="stack">
          <h2>You, the chairman</h2>
          <p className="muted">You never pick the team. You hire the manager, find the players and run the money.</p>
          <label className="field">
            <span>Your name</span>
            <div className="row">
              <input value={chairman} maxLength={28} onChange={(e) => setChairman(e.target.value)} placeholder="Your name" />
              <button className="btn small" onClick={randomChairman}>
                🎲 Random
              </button>
            </div>
          </label>
        </div>
      )}

      {step === 3 && (
        <div className="stack">
          <h2>Club resources</h2>
          <div className="field">
            <span>Difficulty sets your points, facility levels, wages and how ambitious players are</span>
            <div className="segmented">
              {(['Easy', 'Normal', 'Hard'] as Difficulty[]).map((d) => (
                <button
                  key={d}
                  className={difficulty === d ? 'on' : ''}
                  onClick={() => {
                    setDifficulty(d);
                    setSliders(fitToBudget(sliders, d));
                  }}
                >
                  {d}
                  <small>{SETUP.budget[d]} pts</small>
                </button>
              ))}
            </div>
          </div>
          <div className="row wrap">
            {Object.keys(PRESETS).map((p) => (
              <button key={p} className="btn small" onClick={() => setSliders(fitToBudget(PRESETS[p], difficulty))}>
                {p}
              </button>
            ))}
            <button className="btn small" onClick={() => setSliders(randomSliders(rng, difficulty))}>
              🎲 Randomise
            </button>
          </div>
          <div className={`points-left ${left === 0 ? 'done' : ''}`}>{left} points left</div>
          {(Object.keys(SLIDER_LABELS) as (keyof SetupSliders)[]).map((k) => {
            const facility = (FACILITY_SLIDERS as readonly string[]).includes(k);
            const diff = DIFFICULTY[difficulty];
            // Facilities show their level: the difficulty's starting level is free, points buy more up to its cap.
            const base = facility ? diff.facilityStart : 0;
            const max = sliderMaxFor(k, difficulty);
            const pips = facility ? diff.facilityMax : SETUP.sliderMax;
            return (
              <div key={k} className="slider-row">
                <div className="slider-label">
                  <b>{SLIDER_LABELS[k]}{facility ? ` · level ${base + sliders[k]}` : ''}</b>
                  <span className="muted">
                    {SLIDER_HINTS[k]}
                    {facility && (max > 0 ? ` (level ${base} free, up to ${diff.facilityMax} on ${difficulty})` : ` (level ${base} on ${difficulty})`)}
                  </span>
                </div>
                <div className="slider-control">
                  <button className="step-btn" onClick={() => setSlider(k, sliders[k] - 1)} disabled={sliders[k] <= 0} aria-label={`Less ${SLIDER_LABELS[k]}`}>
                    −
                  </button>
                  <div className="pips">
                    {Array.from({ length: pips }, (_, i) => (
                      <span key={i} className={i < base + sliders[k] ? 'on' : ''} onClick={() => setSlider(k, Math.max(0, i + 1 - base))} />
                    ))}
                  </div>
                  <button className="step-btn" onClick={() => setSlider(k, sliders[k] + 1)} disabled={sliders[k] >= max || left <= 0} aria-label={`More ${SLIDER_LABELS[k]}`}>
                    +
                  </button>
                </div>
              </div>
            );
          })}
          <p className="fineprint">Training ground and academy matter from the first summer: they shape monthly player growth and the youth intake.</p>
        </div>
      )}

      <div className="setup-foot">
        <button className="btn primary big" disabled={!canNext} onClick={next}>
          {step === STEPS.length - 1 ? 'Start career' : 'Next'}
        </button>
      </div>
    </div>
  );
}
