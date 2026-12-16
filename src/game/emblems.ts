import type { Badge, BadgeLayer, BadgeShape } from './types';

// Crest outlines and the designs drawn on them, as SVG paths in a 100 by 100
// box. Each design fills roughly 10-90 and is centred on 50,50, so a layer is
// placed by moving that centre and scaling around it.

function star(points: number, outer: number, inner: number, cx = 50, cy = 50, turn = -90): string {
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = ((turn + (i * 180) / points) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join(' L')} Z`;
}

function gear(teeth: number): string {
  const pts: string[] = [];
  for (let i = 0; i < teeth * 4; i++) {
    const r = i % 4 < 2 ? 40 : 31;
    const a = ((i * 90) / teeth - 90) * (Math.PI / 180);
    pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join(' L')} Z M50 36 A14 14 0 1 0 50.01 36 Z`;
}

export interface Emblem {
  id: string;
  label: string;
  /** fill-rule evenodd, so inner paths cut holes. */
  d: string;
  /** Simple shapes are listed first in the editor. */
  kind: 'shape' | 'figure';
}

export const EMBLEMS: Emblem[] = [
  // Shapes
  { id: 'star', label: 'Star', kind: 'shape', d: star(5, 42, 17) },
  { id: 'star6', label: 'Six-point star', kind: 'shape', d: star(6, 42, 22) },
  { id: 'circle', label: 'Circle', kind: 'shape', d: 'M50 10 A40 40 0 1 1 49.99 10 Z' },
  { id: 'ring', label: 'Ring', kind: 'shape', d: 'M50 10 A40 40 0 1 1 49.99 10 Z M50 22 A28 28 0 1 0 50.01 22 Z' },
  { id: 'halfcircle', label: 'Half circle', kind: 'shape', d: 'M10 66 A40 40 0 0 1 90 66 Z' },
  { id: 'square', label: 'Square', kind: 'shape', d: 'M14 14 H86 V86 H14 Z' },
  { id: 'triangle', label: 'Triangle', kind: 'shape', d: 'M50 10 L90 84 H10 Z' },
  { id: 'diamond', label: 'Diamond', kind: 'shape', d: 'M50 6 L84 50 L50 94 L16 50 Z' },
  { id: 'hexagon', label: 'Hexagon', kind: 'shape', d: 'M50 8 L86 29 V71 L50 92 L14 71 V29 Z' },
  { id: 'cross', label: 'Cross', kind: 'shape', d: 'M40 8 H60 V40 H92 V60 H60 V92 H40 V60 H8 V40 H40 Z' },
  { id: 'saltire', label: 'Saltire', kind: 'shape', d: 'M20 8 L50 38 L80 8 L92 20 L62 50 L92 80 L80 92 L50 62 L20 92 L8 80 L38 50 L8 20 Z' },
  { id: 'crescent', label: 'Crescent', kind: 'shape', d: 'M62 10 A40 40 0 1 0 62 90 A44 44 0 0 1 62 10 Z' },
  { id: 'heart', label: 'Heart', kind: 'shape', d: 'M50 88 C20 66 8 50 8 33 C8 18 20 10 31 10 C40 10 47 16 50 24 C53 16 60 10 69 10 C80 10 92 18 92 33 C92 50 80 66 50 88 Z' },
  { id: 'bolt', label: 'Lightning', kind: 'shape', d: 'M58 6 L22 54 H46 L38 94 L78 42 H54 Z' },
  { id: 'chevron', label: 'Chevron', kind: 'shape', d: 'M8 30 L50 62 L92 30 V52 L50 84 L8 52 Z' },
  { id: 'bar', label: 'Bar', kind: 'shape', d: 'M6 40 H94 V60 H6 Z' },
  { id: 'wave', label: 'Waves', kind: 'shape', d: 'M8 34 Q22 24 36 34 T64 34 T92 34 V46 Q78 36 64 46 T36 46 T8 46 Z M8 58 Q22 48 36 58 T64 58 T92 58 V70 Q78 60 64 70 T36 70 T8 70 Z' },
  { id: 'ball', label: 'Football', kind: 'shape', d: 'M50 10 A40 40 0 1 1 49.99 10 Z M50 36 L63 45 L58 61 H42 L37 45 Z M50 16 L58 22 L50 30 L42 22 Z M84 46 L78 60 L68 55 L72 42 Z M16 46 L28 42 L32 55 L22 60 Z M34 82 L40 70 H60 L66 82 Q50 90 34 82 Z' },
  { id: 'text', label: 'Letters', kind: 'shape', d: '' },
  // Figures
  { id: 'crown', label: 'Crown', kind: 'figure', d: 'M12 72 L8 28 L30 46 L50 18 L70 46 L92 28 L88 72 Z M12 78 H88 V88 H12 Z' },
  { id: 'castle', label: 'Castle', kind: 'figure', d: 'M14 90 V30 H24 V40 H32 V30 H42 V40 H58 V30 H68 V40 H76 V30 H86 V90 H60 V70 A10 10 0 0 0 40 70 V90 Z' },
  { id: 'tower', label: 'Tower', kind: 'figure', d: 'M26 90 L30 32 H24 V12 H34 V20 H44 V12 H56 V20 H66 V12 H76 V32 H70 L74 90 H58 V72 A8 8 0 0 0 42 72 V90 Z M46 38 H54 V52 H46 Z' },
  { id: 'knight', label: 'Knight', kind: 'figure', d: 'M24 90 V82 Q30 74 36 72 Q30 62 34 52 L22 56 Q14 52 16 46 L38 24 Q40 14 48 10 L52 18 Q74 22 80 50 Q84 70 76 82 V90 Z M50 32 A3 3 0 1 0 50.01 32 Z' },
  { id: 'lion', label: 'Lion', kind: 'figure', d: 'M30 92 L34 66 Q24 62 22 50 L14 42 L22 38 L20 28 L30 32 Q32 18 44 14 Q58 12 62 24 Q72 22 78 30 Q70 34 70 42 Q78 48 74 58 Q84 60 88 52 Q94 64 82 70 Q72 74 66 68 L68 92 H56 L54 74 H44 L42 92 Z M46 26 A3 3 0 1 0 46.01 26 Z' },
  { id: 'eagle', label: 'Eagle', kind: 'figure', d: 'M50 14 Q58 14 58 24 Q58 28 54 30 L56 40 Q70 26 92 22 Q86 34 80 38 Q88 40 92 44 Q78 48 70 50 Q74 54 76 58 Q64 58 58 56 L62 74 L70 84 H58 L50 76 L42 84 H30 L38 74 L42 56 Q36 58 24 58 Q26 54 30 50 Q22 48 8 44 Q12 40 20 38 Q14 34 8 22 Q30 26 44 40 L46 30 Q42 28 42 24 Q42 14 50 14 Z' },
  { id: 'bird', label: 'Bird', kind: 'figure', d: 'M18 56 Q30 34 56 36 L70 22 Q80 20 84 28 L74 32 Q78 44 70 56 Q62 70 44 72 L52 88 H42 L36 72 Q26 70 18 56 Z M76 26 A2 2 0 1 0 76.01 26 Z' },
  { id: 'ship', label: 'Ship', kind: 'figure', d: 'M10 66 H90 L80 84 H20 Z M48 10 V62 H22 Q34 40 48 10 Z M52 14 Q74 36 78 62 H52 Z' },
  { id: 'anchor', label: 'Anchor', kind: 'figure', d: 'M46 26 A8 8 0 1 1 54 26 V36 H66 V44 H54 V80 Q68 78 76 66 L70 62 L86 58 L84 74 L80 70 Q70 88 50 90 Q30 88 20 70 L16 74 L14 58 L30 62 L24 66 Q32 78 46 80 V44 H34 V36 H46 Z M50 16 A4 4 0 1 0 50.01 16 Z' },
  { id: 'cannon', label: 'Cannon', kind: 'figure', d: 'M10 40 L72 28 Q82 26 84 34 Q86 42 76 44 L42 52 Z M40 58 A16 16 0 1 1 39.99 58 Z M40 66 A8 8 0 1 0 40.01 66 Z M60 78 H92 V86 H54 Z' },
  { id: 'hammers', label: 'Hammers', kind: 'figure', d: 'M18 12 L36 30 L42 24 L54 36 L44 46 L32 34 L26 40 L8 22 Z M38 44 L46 52 L22 82 L14 74 Z M82 12 L64 30 L58 24 L46 36 L56 46 L68 34 L74 40 L92 22 Z M62 44 L54 52 L78 82 L86 74 Z' },
  { id: 'swords', label: 'Swords', kind: 'figure', d: 'M14 10 L20 10 L70 64 L64 70 Z M62 64 L76 78 L72 82 L58 68 Z M76 82 L84 90 L90 84 L82 76 Z M86 10 L80 10 L30 64 L36 70 Z M38 64 L24 78 L28 82 L42 68 Z M24 82 L16 90 L10 84 L18 76 Z' },
  { id: 'fleur', label: 'Fleur-de-lis', kind: 'figure', d: 'M50 8 Q62 24 56 46 H44 Q38 24 50 8 Z M42 46 Q20 50 18 34 Q30 30 42 42 Z M58 46 Q80 50 82 34 Q70 30 58 42 Z M30 52 H70 V60 H30 Z M44 60 H56 L58 86 Q50 82 42 86 Z M42 60 Q26 74 20 64 Q30 58 42 60 Z M58 60 Q74 74 80 64 Q70 58 58 60 Z' },
  { id: 'tree', label: 'Tree', kind: 'figure', d: 'M50 8 Q78 10 82 36 Q86 58 60 62 H54 V82 H66 V90 H34 V82 H46 V62 H40 Q14 58 18 36 Q22 10 50 8 Z' },
  { id: 'rose', label: 'Rose', kind: 'figure', d: 'M50 12 A13 13 0 1 1 49.99 12 Z M76 30 A13 13 0 1 1 75.99 30 Z M68 62 A13 13 0 1 1 67.99 62 Z M32 62 A13 13 0 1 1 31.99 62 Z M24 30 A13 13 0 1 1 23.99 30 Z M50 40 A10 10 0 1 0 50.01 40 Z' },
  { id: 'clover', label: 'Clover', kind: 'figure', d: 'M50 10 A15 15 0 1 1 49.99 10 Z M30 40 A15 15 0 1 1 29.99 40 Z M70 40 A15 15 0 1 1 69.99 40 Z M47 58 H53 L58 92 H50 Z' },
  { id: 'trident', label: 'Trident', kind: 'figure', d: 'M46 30 H54 V92 H46 Z M18 12 L26 12 L28 30 Q30 42 46 42 V50 Q22 50 20 32 Z M82 12 L74 12 L72 30 Q70 42 54 42 V50 Q78 50 80 32 Z M50 6 L58 18 H42 Z M14 6 L22 12 H16 Z M86 6 L78 12 H84 Z' },
  { id: 'bull', label: 'Bull', kind: 'figure', d: 'M8 20 Q14 40 32 40 Q34 34 40 32 H60 Q66 34 68 40 Q86 40 92 20 Q86 30 70 30 Q64 24 50 24 Q36 24 30 30 Q14 30 8 20 Z M32 42 Q30 70 42 84 Q50 92 58 84 Q70 70 68 42 Z' },
  { id: 'wolf', label: 'Wolf', kind: 'figure', d: 'M22 10 L38 32 H62 L78 10 L80 40 Q84 52 76 62 L54 88 H46 L24 62 Q16 52 20 40 Z M38 48 A4 4 0 1 0 38.01 48 Z M62 48 A4 4 0 1 0 62.01 48 Z' },
  { id: 'wheel', label: 'Gear', kind: 'figure', d: gear(10) },
  { id: 'sun', label: 'Sun', kind: 'figure', d: `${star(12, 42, 30)} M50 30 A20 20 0 1 0 50.01 30 Z` },
  { id: 'flame', label: 'Flame', kind: 'figure', d: 'M50 6 Q74 34 70 60 Q68 84 50 92 Q32 84 30 60 Q30 42 42 30 Q42 46 50 50 Q56 34 50 6 Z' },
  { id: 'bee', label: 'Bee', kind: 'figure', d: 'M50 26 A12 10 0 1 1 49.99 26 Z M30 40 H70 Q76 60 50 90 Q24 60 30 40 Z M8 26 Q20 12 40 30 Q20 42 8 26 Z M92 26 Q80 12 60 30 Q80 42 92 26 Z' },
];

export const EMBLEM_BY_ID: Record<string, Emblem> = Object.fromEntries(EMBLEMS.map((e) => [e.id, e]));

/** Old crests drew a typed glyph; these are the designs that stand in for them in look-alike data. */
export const GLYPH_EMBLEM: Record<string, string> = {
  '★': 'star', '♜': 'tower', '⚑': 'triangle', '✦': 'star6', '♞': 'knight', '⚓': 'anchor', '☀': 'sun', '♛': 'crown',
  '⬢': 'hexagon', '✚': 'cross', '⚡': 'bolt', '❖': 'diamond', '⚒': 'hammers', '⚔': 'swords', '⚜': 'fleur', '♣': 'clover',
  '♥': 'heart', '☾': 'crescent', '♆': 'trident', '⚙': 'wheel', '❀': 'rose',
};

export interface CrestShape {
  id: BadgeShape;
  label: string;
  d: string;
  /** Visual centre, where a single design sits. */
  cy: number;
}

export const CREST_SHAPES: CrestShape[] = [
  { id: 'shield', label: 'Shield', cy: 47, d: 'M10 10 H90 V48 C90 74 70 88 50 96 C30 88 10 74 10 48 Z' },
  { id: 'heater', label: 'Heater', cy: 44, d: 'M8 8 H92 V36 Q92 74 50 96 Q8 74 8 36 Z' },
  { id: 'french', label: 'French', cy: 48, d: 'M8 6 H92 V72 Q92 82 80 82 H62 Q54 82 50 96 Q46 82 38 82 H20 Q8 82 8 72 Z' },
  { id: 'ogee', label: 'Pointed', cy: 50, d: 'M50 4 Q60 14 90 12 V52 Q90 80 50 96 Q10 80 10 52 V12 Q40 14 50 4 Z' },
  { id: 'circle', label: 'Round', cy: 50, d: 'M50 6 A44 44 0 1 1 49.99 6 Z' },
  { id: 'roundel', label: 'Roundel', cy: 50, d: 'M50 4 A46 46 0 1 1 49.99 4 Z' },
  { id: 'oval', label: 'Oval', cy: 50, d: 'M50 4 A36 46 0 1 1 49.99 4 Z' },
  { id: 'diamond', label: 'Diamond', cy: 50, d: 'M50 4 L96 50 L50 96 L4 50 Z' },
  { id: 'square', label: 'Square', cy: 50, d: 'M22 8 H78 Q92 8 92 22 V78 Q92 92 78 92 H22 Q8 92 8 78 V22 Q8 8 22 8 Z' },
  { id: 'hexagon', label: 'Hexagon', cy: 50, d: 'M50 4 L90 27 V73 L50 96 L10 73 V27 Z' },
  { id: 'pennant', label: 'Pennant', cy: 40, d: 'M8 8 H92 V58 L50 96 L8 58 Z' },
];

export const CREST_SHAPE_BY_ID: Record<string, CrestShape> = Object.fromEntries(CREST_SHAPES.map((s) => [s.id, s]));

/** The designs a crest shows: its own layers, or the old single icon drawn as a centred design. */
export function crestLayers(badge: Badge, colour: string): BadgeLayer[] {
  if (badge.layers?.length) return badge.layers;
  const cy = CREST_SHAPE_BY_ID[badge.shape]?.cy ?? 50;
  const patterned = !!badge.pattern && badge.pattern !== 'plain';
  const emblem = GLYPH_EMBLEM[badge.icon];
  return [emblem ? { emblem, colour, x: 50, y: cy, size: patterned ? 0.62 : 1 } : { emblem: 'text', text: badge.icon, colour, x: 50, y: cy, size: patterned ? 0.62 : 1 }];
}

