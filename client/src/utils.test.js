import { describe, expect, test } from 'vitest';
import {
  formatDisplayDate,
  formatGlucose,
  formatShortDate,
  fromMgdl,
  toMgdl,
  unitLabel,
} from './utils.js';

describe('unit helpers', () => {
  test('converts mg/dl to mmol/L and back', () => {
    expect(fromMgdl(180, 'mmol')).toBe(10);
    expect(fromMgdl(100, 'mgdl')).toBe(100);
    expect(toMgdl(5.5, 'mmol')).toBe(99);
    expect(toMgdl('120', 'mgdl')).toBe(120);
    expect(toMgdl('abc', 'mgdl')).toBeNull();
  });

  test('formats glucose with its unit', () => {
    expect(formatGlucose(120, 'mgdl')).toBe('120 mg/dl');
    expect(formatGlucose(120, 'mmol')).toBe('6.7 mmol/L');
    expect(formatGlucose(null, 'mgdl')).toBe('–');
    expect(unitLabel('mmol')).toBe('mmol/L');
  });

  test('formats dates', () => {
    expect(formatShortDate('2026-10-15')).toBe('15 Oct');
    expect(formatDisplayDate('2026-10-15')).toBe('15 Oct 2026');
  });
});
