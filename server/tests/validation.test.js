const {
  validateDate,
  validateSlot,
  validateValue,
  validateDateInput,
  validateNotes,
} = require('../src/utils/validation');
const {
  monthToDateRange,
  previousMonthRange,
  rangeLabel,
  roundOne,
  isRealDate,
} = require('../src/utils/dates');

const TODAY = '2026-10-15';

describe('glucose value validation', () => {
  test('requires a value', () => {
    expect(validateValue(undefined)).toBe('Please enter a glucose value.');
    expect(validateValue('')).toBe('Please enter a glucose value.');
  });

  test('accepts whole numbers from 40 to 600', () => {
    expect(validateValue(40)).toBeNull();
    expect(validateValue(120)).toBeNull();
    expect(validateValue('600')).toBeNull();
  });

  test('rejects values outside the range or not whole', () => {
    const message = 'Value must be between 40 and 600 mg/dl.';
    expect(validateValue(39)).toBe(message);
    expect(validateValue(601)).toBe(message);
    expect(validateValue(120.5)).toBe(message);
    expect(validateValue('abc')).toBe(message);
  });
});

describe('slot validation', () => {
  test('accepts the four slots', () => {
    for (const slot of ['morning', 'after_breakfast', 'after_lunch', 'after_dinner']) {
      expect(validateSlot(slot)).toBeNull();
    }
  });

  test('rejects anything else', () => {
    expect(validateSlot('midnight')).toBe('Please choose a valid time slot.');
    expect(validateSlot(undefined)).toBe('Please choose a valid time slot.');
  });
});

describe('date validation', () => {
  test('requires a date', () => {
    expect(validateDate('', TODAY)).toBe('Please choose a date.');
  });

  test('rejects malformed and impossible dates', () => {
    expect(validateDate('15-10-2026', TODAY)).toBe('Please enter a valid date (YYYY-MM-DD).');
    expect(validateDate('2026-02-30', TODAY)).toBe('Please enter a valid date (YYYY-MM-DD).');
    expect(isRealDate('2024-02-29')).toBe(true);
    expect(isRealDate('2025-02-29')).toBe(false);
  });

  test('accepts today and the past but not the future', () => {
    expect(validateDate(TODAY, TODAY)).toBeNull();
    expect(validateDate('2026-10-14', TODAY)).toBeNull();
    expect(validateDate('2026-10-16', TODAY)).toBe('Date cannot be in the future.');
  });

  test('validateDateInput does not apply the future rule (used by reports)', () => {
    expect(validateDateInput('2026-10-16')).toBeNull();
  });
});

describe('notes validation', () => {
  test('notes are optional but bounded', () => {
    expect(validateNotes(undefined)).toBeNull();
    expect(validateNotes('Felt fine after lunch.')).toBeNull();
    expect(validateNotes('x'.repeat(280))).toBeNull();
    expect(validateNotes('x'.repeat(281))).toBe('Notes must be 280 characters or fewer.');
    expect(validateNotes(42)).toBe('Notes must be text.');
  });
});

describe('report date ranges', () => {
  test('month-to-date runs from the 1st to the selected date', () => {
    expect(monthToDateRange('2026-10-15')).toEqual({ start: '2026-10-01', end: '2026-10-15' });
  });

  test('monthly covers the whole previous month', () => {
    expect(previousMonthRange('2026-10-15')).toEqual({ start: '2026-09-01', end: '2026-09-30' });
    expect(previousMonthRange('2026-01-10')).toEqual({ start: '2025-12-01', end: '2025-12-31' });
    expect(previousMonthRange('2028-03-05')).toEqual({ start: '2028-02-01', end: '2028-02-29' });
  });

  test('labels match the report examples', () => {
    expect(rangeLabel('2026-10-15', '2026-10-15')).toBe('15 Oct 2026');
    expect(rangeLabel('2026-10-01', '2026-10-15')).toBe('1 Oct – 15 Oct 2026');
    expect(rangeLabel('2026-09-01', '2026-09-30')).toBe('1 Sep – 30 Sep 2026');
  });
});

describe('average rounding', () => {
  test('rounds to one decimal', () => {
    expect(roundOne(123.44)).toBe(123.4);
    expect(roundOne(123.45)).toBe(123.5);
    expect(roundOne(120)).toBe(120);
    expect(roundOne(null)).toBeNull();
  });
});
