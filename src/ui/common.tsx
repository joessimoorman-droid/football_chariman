import { useEffect, type CSSProperties, type ReactNode } from 'react';
import type { Badge as BadgeT, Kit } from '../game/types';

/** Black or white, whichever reads better on the colour. */
export function textOn(hex: string): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return L > 0.4 ? '#111111' : '#ffffff';
}

export function Badge({ badge, kit, size = 44 }: { badge: BadgeT; kit: Kit; size?: number }) {
  const s = 100;
  let shape: ReactNode;
  const common = { fill: kit.primary, stroke: kit.secondary, strokeWidth: 8 };
  switch (badge.shape) {
    case 'circle':
      shape = <circle cx={50} cy={50} r={44} {...common} />;
      break;
    case 'diamond':
      shape = <polygon points="50,4 96,50 50,96 4,50" {...common} strokeLinejoin="round" />;
      break;
    case 'square':
      shape = <rect x={8} y={8} width={84} height={84} rx={14} {...common} />;
      break;
    default:
      shape = <path d="M10 10 H90 V48 C90 74 70 88 50 96 C30 88 10 74 10 48 Z" {...common} strokeLinejoin="round" />;
  }
  return (
    <svg width={size} height={size} viewBox={`0 0 ${s} ${s}`} aria-hidden="true" style={{ flexShrink: 0 }}>
      {shape}
      <text x={50} y={badge.shape === 'shield' ? 58 : 62} textAnchor="middle" dominantBaseline="middle" fontSize={44} fill={kit.secondary} fontWeight={700}>
        {badge.icon}
      </text>
    </svg>
  );
}

export function Avatar({ text, kit, size = 40 }: { text: string; kit: Kit; size?: number }) {
  return (
    <div
      className="avatar"
      style={{ width: size, height: size, background: kit.primary, color: textOn(kit.primary), borderColor: kit.secondary, fontSize: size * 0.38 }}
    >
      {text}
    </div>
  );
}

export function Bar({ value, max = 100, color, height = 8 }: { value: number; max?: number; color?: string; height?: number }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const c = color ?? (pct > 66 ? 'var(--good)' : pct > 33 ? 'var(--warn)' : 'var(--bad)');
  return (
    <div className="bar" style={{ height }}>
      <div style={{ width: `${pct}%`, background: c }} />
    </div>
  );
}

export function Card({ children, title, style, onClick, className }: { children: ReactNode; title?: ReactNode; style?: CSSProperties; onClick?: () => void; className?: string }) {
  return (
    <div className={`card ${onClick ? 'tappable' : ''} ${className ?? ''}`} style={style} onClick={onClick} role={onClick ? 'button' : undefined}>
      {title && <div className="card-title">{title}</div>}
      {children}
    </div>
  );
}

// Body scroll lock shared by every open sheet. A count (rather than each sheet
// saving and restoring the previous overflow value) keeps the page scrollable
// once the last sheet closes, even when sheets overlap and close out of order,
// e.g. a player sheet and the negotiation sheet it opened unmounting together.
let openSheets = 0;
function lockBodyScroll() {
  openSheets += 1;
  document.body.style.overflow = 'hidden';
}
function unlockBodyScroll() {
  openSheets = Math.max(0, openSheets - 1);
  if (openSheets === 0) document.body.style.overflow = '';
}

export function Sheet({ children, onClose, title, className }: { children: ReactNode; onClose: () => void; title?: ReactNode; className?: string }) {
  useEffect(() => {
    lockBodyScroll();
    return unlockBodyScroll;
  }, []);
  return (
    <div className={`sheet-backdrop ${className ?? ''}`} onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div className="sheet-title">{title}</div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function RatingPill({ value }: { value: number }) {
  const r = Math.round(value);
  const cls = r >= 78 ? 'r-elite' : r >= 66 ? 'r-good' : r >= 56 ? 'r-ok' : r >= 46 ? 'r-mid' : r >= 38 ? 'r-weak' : 'r-low';
  return <span className={`rating-pill ${cls}`}>{r}</span>;
}

export function MatchRatingPill({ value }: { value: number }) {
  const cls = value >= 7.5 ? 'r-elite' : value >= 6.8 ? 'r-good' : value >= 6 ? 'r-mid' : 'r-low';
  return <span className={`rating-pill ${cls}`}>{value.toFixed(1)}</span>;
}

/** Step that feels natural for a money amount of this size. */
export function moneyStep(v: number): number {
  const a = Math.max(10, Math.abs(v));
  const mag = Math.pow(10, Math.floor(Math.log10(a)) - 1);
  return Math.max(10, mag * (a / mag >= 50 ? 5 : 2));
}

export function Stepper({ value, onChange, format, min = 0, step }: { value: number; onChange: (v: number) => void; format: (v: number) => string; min?: number; step?: number }) {
  const s = step ?? moneyStep(value);
  return (
    <div className="price-row">
      <button className="step-btn" onClick={() => onChange(Math.max(min, value - s))} aria-label="Less">
        −
      </button>
      <div className="price small-price">{format(value)}</div>
      <button className="step-btn" onClick={() => onChange(value + s)} aria-label="More">
        +
      </button>
    </div>
  );
}

export function Stars({ n }: { n: number }) {
  return (
    <span className="stars" aria-label={`${n} stars`}>
      {'★'.repeat(n)}
      <span className="stars-off">{'★'.repeat(Math.max(0, 5 - n))}</span>
    </span>
  );
}
