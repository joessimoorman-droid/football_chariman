import { useRef, useState, type PointerEvent } from 'react';
import { hexToHsv, hsvToHex } from './colour';

const SIZE = 200;

/** A hue and saturation wheel, a brightness slider and a hex box. */
export function ColourWheel({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [h, s, v] = hexToHsv(value);
  // Hue and saturation are kept while brightness is 0, where the hex alone loses them.
  const [held, setHeld] = useState<[number, number]>([h, s]);
  const hue = v === 0 ? held[0] : h;
  const sat = v === 0 ? held[1] : s;
  const [text, setText] = useState(value);
  // A colour picked elsewhere (a quick pick) shows in the code box too.
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setText(value);
  }
  const ref = useRef<HTMLDivElement>(null);

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const box = ref.current!.getBoundingClientRect();
    const x = e.clientX - box.left - box.width / 2;
    const y = e.clientY - box.top - box.height / 2;
    const nh = ((Math.atan2(y, x) * 180) / Math.PI + 90 + 360) % 360;
    const ns = Math.min(1, Math.hypot(x, y) / (box.width / 2));
    setHeld([nh, ns]);
    const hex = hsvToHex(nh, ns, v || 1);
    setText(hex);
    onChange(hex);
  };

  const angle = ((hue - 90) * Math.PI) / 180;
  const mx = 50 + Math.cos(angle) * sat * 50;
  const my = 50 + Math.sin(angle) * sat * 50;

  return (
    <div className="colour-wheel stack" style={{ gap: 10, alignItems: 'center' }}>
      <div
        ref={ref}
        role="slider"
        aria-label="Colour wheel"
        aria-valuetext={value}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pick(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons) pick(e);
        }}
        style={{
          width: SIZE,
          height: SIZE,
          borderRadius: '50%',
          position: 'relative',
          touchAction: 'none',
          cursor: 'crosshair',
          background: 'radial-gradient(circle closest-side, #fff, rgba(255,255,255,0)), conic-gradient(red, yellow, lime, cyan, blue, magenta, red)',
          boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.15)',
        }}
      >
        <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: '#000', opacity: 1 - v, pointerEvents: 'none' }} />
        <div
          style={{
            position: 'absolute',
            left: `${mx}%`,
            top: `${my}%`,
            width: 20,
            height: 20,
            marginLeft: -10,
            marginTop: -10,
            borderRadius: '50%',
            background: value,
            border: '3px solid #fff',
            boxShadow: '0 0 0 1px rgba(0,0,0,0.5)',
            pointerEvents: 'none',
          }}
        />
      </div>
      <label className="row" style={{ alignItems: 'center', gap: 8, width: SIZE + 40 }}>
        <small style={{ width: 70 }}>Brightness</small>
        <input
          type="range"
          className="range"
          min={0}
          max={100}
          value={Math.round(v * 100)}
          aria-label="Brightness"
          onChange={(e) => {
            const hex = hsvToHex(hue, sat, Number(e.target.value) / 100);
            setText(hex);
            onChange(hex);
          }}
          style={{ flex: 1, background: `linear-gradient(to right, #000, ${hsvToHex(hue, sat, 1)})` }}
        />
      </label>
      <label className="row" style={{ alignItems: 'center', gap: 8 }}>
        <small>Code</small>
        <input
          value={text}
          maxLength={7}
          aria-label="Colour code"
          style={{ width: 100, fontFamily: 'monospace' }}
          onChange={(e) => {
            const t = e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`;
            setText(t);
            if (/^#[0-9a-f]{6}$/i.test(t)) onChange(t.toLowerCase());
          }}
        />
      </label>
    </div>
  );
}

/**
 * A colour choice: the current colour and a few quick picks (the kit's own
 * colours, white and black), with the wheel opening for any other colour.
 */
export function ColourPicker({ label, value, onPick, quick = [] }: { label: string; value: string | undefined; onPick: (c: string) => void; quick?: string[] }) {
  const [open, setOpen] = useState(false);
  const current = value ?? '#ffffff';
  const chips = [...new Set([...quick, '#ffffff', '#111111'].map((c) => c.toLowerCase()))].filter((c) => c !== current.toLowerCase()).slice(0, 6);
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row" style={{ alignItems: 'center', gap: 8 }}>
        <small className="muted" style={{ flex: 1 }}>
          {label}
        </small>
        {chips.map((c) => (
          <button key={c} className="swatch" style={{ background: c, width: 30, height: 30, borderRadius: 8 }} onClick={() => onPick(c)} aria-label={`${label} ${c}`} />
        ))}
        <button
          className={`swatch ${open ? 'on' : ''}`}
          style={{ background: `conic-gradient(red, yellow, lime, cyan, blue, magenta, red)`, width: 30, height: 30, borderRadius: '50%' }}
          onClick={() => setOpen(!open)}
          aria-label={`${label}: open colour wheel`}
          aria-expanded={open}
        />
        <button className="swatch on" style={{ background: current, width: 38, height: 38, borderRadius: 10 }} onClick={() => setOpen(!open)} aria-label={`${label}: ${current}`} />
      </div>
      {open && <ColourWheel key={label} value={current} onChange={onPick} />}
    </div>
  );
}
