import { describe, expect, it } from 'vitest';
import { activeFilterCount, EMPTY_FILTERS, inRange, matchesName, matchesPosition, parseAmount } from '../filters';

describe('parseAmount', () => {
  it('reads plain numbers and money shorthand', () => {
    expect(parseAmount('70')).toBe(70);
    expect(parseAmount('50k')).toBe(50_000);
    expect(parseAmount('1.5m')).toBe(1_500_000);
    expect(parseAmount('2,000,000')).toBe(2_000_000);
    expect(parseAmount('€300K')).toBe(300_000);
    expect(parseAmount(' ')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });
});

describe('inRange', () => {
  it('treats empty ends as open', () => {
    expect(inRange(17, { min: '16', max: '19' })).toBe(true);
    expect(inRange(20, { min: '16', max: '19' })).toBe(false);
    expect(inRange(72, { min: '70', max: '' })).toBe(true);
    expect(inRange(40_000, { min: '', max: '50k' })).toBe(true);
    expect(inRange(60_000, { min: '', max: '50k' })).toBe(false);
    expect(inRange(5, undefined)).toBe(true);
  });
});

describe('positions and names', () => {
  it('matches a single position or a whole line', () => {
    expect(matchesPosition(['CM', 'CDM'], 'CDM')).toBe(true);
    expect(matchesPosition(['CM'], 'ST')).toBe(false);
    expect(matchesPosition(['LB'], 'line:DEF')).toBe(true);
    expect(matchesPosition(['ST'], 'line:DEF')).toBe(false);
    expect(matchesPosition(['ST'], '')).toBe(true);
  });
  it('searches names case-insensitively', () => {
    expect(matchesName('Jan de Vries', 'VRIES')).toBe(true);
    expect(matchesName('Jan de Vries', 'smith')).toBe(false);
  });
});

it('counts only filters that do something', () => {
  expect(activeFilterCount(EMPTY_FILTERS)).toBe(0);
  expect(activeFilterCount({ name: 'x', position: 'CM', ranges: { age: { min: '16', max: '19' }, pot: { min: '', max: '' } } })).toBe(3);
});
