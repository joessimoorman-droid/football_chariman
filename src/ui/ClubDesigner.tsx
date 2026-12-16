import { useState } from 'react';
import { CREST_SHAPES, CREST_SHAPE_BY_ID, EMBLEMS, EMBLEM_BY_ID } from '../game/emblems';
import type { Badge as BadgeT, BadgeLayer, Kit } from '../game/types';
import { BADGE_PATTERNS, KIT_COLOURS } from '../game/worldgen';
import { Badge, EmblemMark } from './common';
import { KIT_PATTERNS, usesTertiary } from '../game/kits';
import { Jersey } from './Jersey';

const MAX_LAYERS = 6;

function Swatches({ value, onPick, label, extra = [] }: { value: string | undefined; onPick: (c: string) => void; label: string; extra?: string[] }) {
  const colours = [...new Set([...extra, ...KIT_COLOURS])];
  return (
    <div className="swatches">
      {colours.map((c) => (
        <button key={c} className={`swatch ${value === c ? 'on' : ''}`} style={{ background: c }} onClick={() => onPick(c)} aria-label={`${label} ${c}`} />
      ))}
    </div>
  );
}

/** Home or away kit: a design, then its colours (the third only for designs that use one). */
export function KitEditor({ title, kit, onChange }: { title: string; kit: Kit; onChange: (k: Kit) => void }) {
  const three = usesTertiary(kit.pattern);
  return (
    <div className="field kit-editor">
      <span>{title}</span>
      <div className="row" style={{ alignItems: 'center', gap: 12 }}>
        <Jersey kit={kit} size={72} title={title} />
        <div className="row wrap" style={{ flex: 1 }}>
          {KIT_PATTERNS.map((p) => (
            <button
              key={p.id}
              className={`choice small ${(kit.pattern ?? 'plain') === p.id ? 'selected' : ''}`}
              onClick={() => onChange({ ...kit, pattern: p.id, tertiary: p.tertiary ? (kit.tertiary ?? kit.secondary) : kit.tertiary })}
              aria-label={p.label}
              title={p.label}
            >
              <Jersey kit={{ ...kit, pattern: p.id }} size={34} />
            </button>
          ))}
        </div>
      </div>
      <small className="muted">Main colour</small>
      <Swatches label="Main colour" value={kit.primary} onPick={(c) => onChange({ ...kit, primary: c })} />
      <small className="muted">Second colour</small>
      <Swatches label="Second colour" value={kit.secondary} onPick={(c) => onChange({ ...kit, secondary: c })} />
      {three && (
        <>
          <small className="muted">Third colour</small>
          <Swatches label="Third colour" value={kit.tertiary} onPick={(c) => onChange({ ...kit, tertiary: c })} />
        </>
      )}
    </div>
  );
}

function Slider({ label, min, max, step, value, onChange }: { label: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  return (
    <label className="row" style={{ alignItems: 'center', gap: 8 }}>
      <small style={{ width: 64 }}>{label}</small>
      <input type="range" className="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ flex: 1 }} />
    </label>
  );
}

/** The crest: an outline shape, a background pattern and colours, and up to six layered designs. */
export function CrestEditor({ badge, kit, onChange }: { badge: BadgeT; kit: Kit; onChange: (b: BadgeT) => void }) {
  const layers = badge.layers ?? [];
  const [sel, setSel] = useState(0);
  const current = layers[sel] as BadgeLayer | undefined;
  const colours = [kit.primary, kit.secondary, ...(kit.tertiary ? [kit.tertiary] : []), '#ffffff', '#111111', '#ffd100'];
  const setLayers = (next: BadgeLayer[], select = sel) => {
    onChange({ ...badge, layers: next });
    setSel(Math.max(0, Math.min(select, next.length - 1)));
  };
  const update = (patch: Partial<BadgeLayer>) => setLayers(layers.map((l, i) => (i === sel ? { ...l, ...patch } : l)));
  const add = () => {
    const cy = CREST_SHAPE_BY_ID[badge.shape]?.cy ?? 50;
    setLayers([...layers, { emblem: 'star', colour: badge.rim ?? kit.secondary, x: 50, y: cy, size: 0.6 }], layers.length);
  };
  const move = (d: -1 | 1) => {
    const j = sel + d;
    if (j < 0 || j >= layers.length) return;
    const next = [...layers];
    [next[sel], next[j]] = [next[j], next[sel]];
    setLayers(next, j);
  };

  return (
    <div className="stack crest-editor">
      <div className="field">
        <span>Crest shape</span>
        <div className="row wrap">
          {CREST_SHAPES.map((s) => (
            <button key={s.id} className={`choice small ${badge.shape === s.id ? 'selected' : ''}`} onClick={() => onChange({ ...badge, shape: s.id })} aria-label={s.label} title={s.label}>
              <Badge badge={{ ...badge, shape: s.id }} kit={kit} size={36} />
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Crest background</span>
        <div className="row wrap">
          {BADGE_PATTERNS.map((pt) => (
            <button key={pt} className={`choice small ${(badge.pattern ?? 'plain') === pt ? 'selected' : ''}`} onClick={() => onChange({ ...badge, pattern: pt })} aria-label={`Pattern ${pt}`} title={pt}>
              <Badge badge={{ ...badge, pattern: pt }} kit={kit} size={36} />
            </button>
          ))}
        </div>
        <small className="muted">Crest colour</small>
        <Swatches label="Crest colour" extra={colours} value={badge.fill ?? kit.primary} onPick={(c) => onChange({ ...badge, fill: c })} />
        <small className="muted">Pattern and rim colour</small>
        <Swatches label="Pattern colour" extra={colours} value={badge.patternColour ?? kit.secondary} onPick={(c) => onChange({ ...badge, patternColour: c, rim: c })} />
      </div>

      <div className="field">
        <span>Crest designs</span>
        <div className="row wrap">
          {layers.map((l, i) => (
            <button key={i} className={`choice small ${i === sel ? 'selected' : ''}`} onClick={() => setSel(i)} aria-label={`Design ${i + 1}: ${EMBLEM_BY_ID[l.emblem]?.label ?? l.emblem}`}>
              <svg width={34} height={34} viewBox="0 0 100 100" aria-hidden="true">
                <rect width={100} height={100} rx={16} fill={badge.fill ?? kit.primary} />
                <EmblemMark layer={{ ...l, x: 50, y: 50, size: 1.2, rotate: 0 }} />
              </svg>
            </button>
          ))}
          {layers.length < MAX_LAYERS && (
            <button className="choice small" onClick={add} aria-label="Add a design">
              ＋
            </button>
          )}
        </div>
        {current && (
          <div className="stack card" style={{ gap: 8 }}>
            <div className="row wrap" style={{ gap: 6 }}>
              {EMBLEMS.map((e) => (
                <button key={e.id} className={`choice small ${current.emblem === e.id ? 'selected' : ''}`} onClick={() => update({ emblem: e.id, text: e.id === 'text' ? (current.text ?? 'FC') : current.text })} aria-label={e.label} title={e.label}>
                  <svg width={30} height={30} viewBox="0 0 100 100" aria-hidden="true">
                    <EmblemMark layer={{ emblem: e.id, text: 'Ab', colour: 'currentColor', x: 50, y: 50, size: 1.7 }} />
                  </svg>
                </button>
              ))}
            </div>
            {current.emblem === 'text' && (
              <input value={current.text ?? ''} maxLength={4} onChange={(e) => update({ text: e.target.value.toUpperCase() })} placeholder="Letters" aria-label="Letters" />
            )}
            <Swatches label="Design colour" extra={colours} value={current.colour} onPick={(c) => update({ colour: c })} />
            <Slider label="Size" min={0.2} max={1.8} step={0.05} value={current.size} onChange={(v) => update({ size: v })} />
            <Slider label="Across" min={5} max={95} step={1} value={current.x} onChange={(v) => update({ x: v })} />
            <Slider label="Up/down" min={5} max={95} step={1} value={current.y} onChange={(v) => update({ y: v })} />
            <Slider label="Turn" min={-180} max={180} step={5} value={current.rotate ?? 0} onChange={(v) => update({ rotate: v })} />
            <div className="row wrap">
              <button className="btn small" onClick={() => move(-1)} disabled={sel === 0}>
                Send back
              </button>
              <button className="btn small" onClick={() => move(1)} disabled={sel === layers.length - 1}>
                Bring forward
              </button>
              <button className="btn small" onClick={() => setLayers(layers.filter((_, i) => i !== sel), sel - 1)}>
                Remove
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
