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
    case 'CZE':
      body = (
        <>
          {hz(['#fff', '#d7141a'])}
          <polygon points="0,0 15,10 0,20" fill="#11457e" />
        </>
      );
      break;
    case 'TUR':
      body = (
        <>
          <rect width={30} height={20} fill="#e30a17" />
          <circle cx={11} cy={10} r={5} fill="#fff" />
          <circle cx={12.25} cy={10} r={4} fill="#e30a17" />
          <polygon points="17.5,10 15.6,10.62 16.78,9 16.78,11 15.6,9.38" fill="#fff" transform="rotate(-18 16.4 10)" />
        </>
      );
      break;
    case 'NOR':
      body = (
        <>
          <rect width={30} height={20} fill="#ba0c2f" />
          <rect x={8.2} width={5.45} height={20} fill="#fff" />
          <rect y={7.5} width={30} height={5} fill="#fff" />
          <rect x={9.55} width={2.73} height={20} fill="#00205b" />
          <rect y={8.75} width={30} height={2.5} fill="#00205b" />
        </>
      );
      break;
    case 'GRE':
      body = (
        <>
          {hz(['#0d5eaf', '#fff', '#0d5eaf', '#fff', '#0d5eaf', '#fff', '#0d5eaf', '#fff', '#0d5eaf'])}
          <rect width={11.11} height={11.11} fill="#0d5eaf" />
          <rect x={4.44} width={2.22} height={11.11} fill="#fff" />
          <rect y={4.44} width={11.11} height={2.22} fill="#fff" />
        </>
      );
      break;
    case 'AUT':
      body = hz(['#c8102e', '#fff', '#c8102e']);
      break;
    case 'SCO':
      body = (
        <>
          <rect width={30} height={20} fill="#005eb8" />
          <line x1={0} y1={0} x2={30} y2={20} stroke="#fff" strokeWidth={3.4} />
          <line x1={30} y1={0} x2={0} y2={20} stroke="#fff" strokeWidth={3.4} />
        </>
      );
      break;
    case 'POL':
      body = hz(['#fff', '#dc143c']);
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
