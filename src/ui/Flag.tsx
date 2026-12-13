import type { NationId } from '../game/types';

// Simple flat flags drawn as SVG, so no image assets are needed.
export function Flag({ nation, width = 48 }: { nation: NationId | string; width?: number }) {
  const h = (width * 2) / 3;
  const vbox = '0 0 30 20';
  const v = (c: string[]) => c.map((col, i) => <rect key={i} x={(30 / c.length) * i} y={0} width={30 / c.length + 0.2} height={20} fill={col} />);
  const hz = (c: string[]) => c.map((col, i) => <rect key={i} x={0} y={(20 / c.length) * i} width={30} height={20 / c.length + 0.2} fill={col} />);
  let body;
  switch (nation) {
    case 'ENG':
      body = (
        <>
          <rect width={30} height={20} fill="#fff" />
          <rect x={13} width={4} height={20} fill="#ce1124" />
          <rect y={8} width={30} height={4} fill="#ce1124" />
        </>
      );
      break;
    case 'ESP':
      body = (
        <>
          <rect width={30} height={20} fill="#aa151b" />
          <rect y={5} width={30} height={10} fill="#f1bf00" />
        </>
      );
      break;
    case 'GER':
      body = hz(['#000', '#dd0000', '#ffce00']);
      break;
    case 'ITA':
      body = v(['#009246', '#fff', '#ce2b37']);
      break;
    case 'FRA':
      body = v(['#0055a4', '#fff', '#ef4135']);
      break;
    case 'NED':
      body = hz(['#ae1c28', '#fff', '#21468b']);
      break;
    case 'POR':
      body = (
        <>
          <rect width={30} height={20} fill="#da291c" />
          <rect width={12} height={20} fill="#046a38" />
          <circle cx={12} cy={10} r={3.2} fill="#ffe900" />
        </>
      );
      break;
    case 'BEL':
      body = v(['#000', '#fdda24', '#ef3340']);
      break;
    default:
      body = (
        <>
          <rect width={30} height={20} fill="#64748b" />
          <circle cx={15} cy={10} r={6} fill="none" stroke="#fff" strokeWidth={1.5} />
        </>
      );
  }
  return (
    <svg width={width} height={h} viewBox={vbox} className="flag" aria-hidden="true">
      {body}
    </svg>
  );
}
