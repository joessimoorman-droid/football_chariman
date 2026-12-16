import type { KitPattern } from './types';

export const KIT_PATTERNS: { id: KitPattern; label: string; tertiary: boolean }[] = [
  { id: 'plain', label: 'Plain', tertiary: false },
  { id: 'sleeves', label: 'Sleeves', tertiary: false },
  { id: 'stripes', label: 'Stripes', tertiary: false },
  { id: 'pinstripes', label: 'Pinstripes', tertiary: false },
  { id: 'hoops', label: 'Hoops', tertiary: false },
  { id: 'halves', label: 'Halves', tertiary: false },
  { id: 'quarters', label: 'Quarters', tertiary: false },
  { id: 'sash', label: 'Sash', tertiary: true },
  { id: 'band', label: 'Chest band', tertiary: true },
  { id: 'chevron', label: 'Chevron', tertiary: false },
  { id: 'tricolour', label: 'Three colours', tertiary: true },
];

/** Whether a kit design uses the third colour. */
export function usesTertiary(pattern: KitPattern | undefined): boolean {
  return KIT_PATTERNS.find((p) => p.id === pattern)?.tertiary ?? false;
}
