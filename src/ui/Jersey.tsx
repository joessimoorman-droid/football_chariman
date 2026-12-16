import { useId, type ReactNode } from 'react';
import type { Kit } from '../game/types';

const SHIRT = 'M31 8 L41 5 Q50 13 59 5 L69 8 L95 25 L85 44 L75 38 V95 H25 V38 L15 44 L5 25 Z';
const LEFT_SLEEVE = 'M31 8 L5 25 L15 44 L25 38 Z';
const RIGHT_SLEEVE = 'M69 8 L95 25 L85 44 L75 38 Z';

function marks(kit: Kit): ReactNode {
  const s = kit.secondary;
  const t = kit.tertiary ?? kit.secondary;
  switch (kit.pattern) {
    case 'sleeves':
      return (
        <>
          <path d={LEFT_SLEEVE} fill={s} />
          <path d={RIGHT_SLEEVE} fill={s} />
        </>
      );
    case 'stripes':
      return [29, 47, 65].map((x) => <rect key={x} x={x} y={0} width={9} height={100} fill={s} />);
    case 'pinstripes':
      return [30, 38, 46, 54, 62, 70].map((x) => <rect key={x} x={x} y={0} width={2} height={100} fill={s} />);
    case 'hoops':
      return [20, 40, 60, 80].map((y) => <rect key={y} x={0} y={y} width={100} height={10} fill={s} />);
    case 'halves':
      return <rect x={50} y={0} width={50} height={100} fill={s} />;
    case 'quarters':
      return (
        <>
          <rect x={50} y={0} width={50} height={50} fill={s} />
          <rect x={0} y={50} width={50} height={50} fill={s} />
        </>
      );
    case 'sash':
      return (
        <>
          <polygon points="20,8 34,8 84,96 70,96" fill={t} />
          <polygon points="23,8 31,8 81,96 73,96" fill={s} />
        </>
      );
    case 'band':
      return (
        <>
          <rect x={0} y={36} width={100} height={20} fill={t} />
          <rect x={0} y={38.5} width={100} height={15} fill={s} />
        </>
      );
    case 'chevron':
      return <polygon points="25,26 50,48 75,26 75,40 50,62 25,40" fill={s} />;
    case 'tricolour':
      return (
        <>
          <rect x={41.5} y={0} width={17} height={100} fill={s} />
          <rect x={58.5} y={0} width={42} height={100} fill={t} />
        </>
      );
    default:
      return null;
  }
}

/** A shirt in the kit's colours and design. */
export function Jersey({ kit, size = 48, title }: { kit: Kit; size?: number; title?: string }) {
  const clip = `shirt${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const trim = kit.tertiary && kit.pattern !== 'tricolour' ? kit.tertiary : kit.secondary;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} style={{ flexShrink: 0 }}>
      <defs>
        <clipPath id={clip}>
          <path d={SHIRT} />
        </clipPath>
      </defs>
      <path d={SHIRT} fill={kit.primary} />
      <g clipPath={`url(#${clip})`}>
        {marks(kit)}
        {/* Collar and cuffs */}
        <path d="M41 5 Q50 13 59 5 L61 6 Q50 18 39 6 Z" fill={trim} />
        <polygon points="5,25 15,44 18.5,42 8.5,23" fill={trim} />
        <polygon points="95,25 85,44 81.5,42 91.5,23" fill={trim} />
      </g>
      <path d={SHIRT} fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}
