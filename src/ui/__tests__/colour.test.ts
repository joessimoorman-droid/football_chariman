import { describe, expect, it } from 'vitest';
import { hexToHsv, hsvToHex } from '../colour';

describe('colour wheel conversions', () => {
  it('round-trips colours through hue, saturation and brightness', () => {
    for (const hex of ['#da291c', '#6cabdd', '#ffffff', '#111111', '#00843d', '#7a1e2b', '#fdb913']) {
      const [h, s, v] = hexToHsv(hex);
      expect(hsvToHex(h, s, v)).toBe(hex);
    }
  });
  it('knows the pure colours', () => {
    expect(hsvToHex(0, 1, 1)).toBe('#ff0000');
    expect(hsvToHex(120, 1, 1)).toBe('#00ff00');
    expect(hsvToHex(240, 1, 0.5)).toBe('#000080');
    expect(hexToHsv('#ffffff')).toEqual([0, 0, 1]);
  });
});
