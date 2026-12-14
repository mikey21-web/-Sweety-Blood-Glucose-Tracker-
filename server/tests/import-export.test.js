const {
  parseCsv,
  parseTimestamp,
  parseGlucoseCsv,
  normalizeNightscoutEntries,
} = require('../src/utils/cgm-import');
const { estimateCarbsFromText } = require('../src/utils/foods');
const { buildFhirBundle } = require('../src/utils/fhir');

describe('CSV parser', () => {
  test('handles quoted fields', () => {
    expect(parseCsv('a,"b,c",d\n1,2,3')).toEqual([
      ['a', 'b,c', 'd'],
      ['1', '2', '3'],
    ]);
  });

  test('handles escaped quotes and trailing newlines', () => {
    expect(parseCsv('x,"say ""hi"""\n1,2\n')).toEqual([
      ['x', 'say "hi"'],
      ['1', '2'],
    ]);
  });
});

describe('timestamp parsing', () => {
  test('parses ISO timestamps', () => {
    const date = parseTimestamp('2026-10-15T08:30:00');
    expect(date.getFullYear()).toBe(2026);
    expect(date.getHours()).toBe(8);
  });

  test('parses US-style timestamps with AM/PM', () => {
    const date = parseTimestamp('10-14-2026 08:12 AM');
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(9);
    expect(date.getDate()).toBe(14);
    expect(date.getHours()).toBe(8);
    expect(parseTimestamp('10-14-2026 08:12 PM').getHours()).toBe(20);
  });

  test('rejects nonsense', () => {
    expect(parseTimestamp('')).toBeNull();
    expect(parseTimestamp('not a date')).toBeNull();
  });
});

describe('glucose CSV import', () => {
  test('imports a generic timestamp/glucose file', () => {
    const result = parseGlucoseCsv(
      'timestamp,glucose\n2026-10-15T08:00:00Z,110\n2026-10-15T08:15:00Z,115\n'
    );
    expect(result.error).toBeNull();
    expect(result.entries).toHaveLength(2);
    expect(result.entries[0].value).toBe(110);
  });

  test('imports a Dexcom Clarity style file', () => {
    const csv = [
      'Timestamp (YYYY-MM-DDThh:mm:ss),Event Type,Glucose Value (mg/dL)',
      '2026-10-14T00:02:00,EGV,120',
      '2026-10-14T00:07:00,EGV,125',
      '2026-10-14T00:12:00,Calibration,130',
    ].join('\n');
    const result = parseGlucoseCsv(csv);
    expect(result.error).toBeNull();
    expect(result.entries).toHaveLength(3);
  });

  test('imports a LibreView style file using historic glucose', () => {
    const csv = [
      'Device Timestamp,Record Type,Historic Glucose mg/dL,Scan Glucose mg/dL',
      '10-14-2026 08:12 AM,0,105,',
      '10-14-2026 08:27 AM,0,110,',
      '10-14-2026 08:42 AM,1,,120',
    ].join('\n');
    const result = parseGlucoseCsv(csv);
    expect(result.error).toBeNull();
    expect(result.entries.map((entry) => entry.value)).toEqual([105, 110, 120]);
  });

  test('converts mmol/L columns to mg/dL', () => {
    const result = parseGlucoseCsv('time,glucose (mmol/L)\n2026-10-14T08:00:00Z,6.1');
    expect(result.entries[0].value).toBe(110);
  });

  test('skips bad rows and deduplicates timestamps', () => {
    const result = parseGlucoseCsv(
      'timestamp,glucose\n2026-10-15T08:00:00Z,110\n2026-10-15T08:00:00Z,111\nnot-a-date,120\n2026-10-15T09:00:00Z,abc\n'
    );
    expect(result.entries).toHaveLength(1);
    expect(result.skipped).toBe(3);
  });

  test('explains unusable files', () => {
    expect(parseGlucoseCsv('').error).toBe('The file has no data rows.');
    expect(parseGlucoseCsv('a,b\n1,2').error).toContain('date/time');
    expect(parseGlucoseCsv('timestamp,other\n2026-10-15,1').error).toContain('glucose');
    expect(parseGlucoseCsv('timestamp,glucose\nbad,bad').error).toContain('No usable');
  });
});

describe('Nightscout normalization', () => {
  test('maps sgv/date entries, dedupes and skips invalid ones', () => {
    const result = normalizeNightscoutEntries([
      { sgv: 120, date: 1700000000000 },
      { sgv: 120, date: 1700000000000 },
      { sgv: null, date: 1700000001000 },
      { sgv: 900, date: 1700000002000 },
    ]);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].value).toBe(120);
    expect(result.skipped).toBe(3);
  });
});

describe('meal carb estimate', () => {
  test('sums matched foods', () => {
    const result = estimateCarbsFromText('2 roti and dal');
    expect(result.totalCarbs).toBe(80);
    expect(result.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ food: 'roti', quantity: 2, carbs: 60 }),
        expect.objectContaining({ food: 'dal', quantity: 1, carbs: 20 }),
      ])
    );
  });

  test('handles a single food', () => {
    expect(estimateCarbsFromText('rice').totalCarbs).toBe(45);
  });

  test('explains when nothing matched', () => {
    const result = estimateCarbsFromText('mystery slop');
    expect(result.totalCarbs).toBe(0);
    expect(result.items).toEqual([]);
    expect(result.note).toContain('Nothing was recognised');
  });
});

describe('FHIR export', () => {
  test('builds a Bundle with a Patient and one Observation per record', () => {
    const bundle = buildFhirBundle({
      user: { id: 1, name: 'Demo Patient', email: 'demo@sweety.app' },
      readings: [{ date: '2026-10-15', slot: 'morning', value: 120 }],
      cgmEntries: [{ recorded_at: new Date('2026-10-15T08:00:00Z'), value: 130 }],
    });
    expect(bundle.resourceType).toBe('Bundle');
    expect(bundle.type).toBe('collection');
    expect(bundle.entry).toHaveLength(3);
    expect(bundle.entry[0].resource.resourceType).toBe('Patient');
    expect(bundle.entry[1].resource.code.coding[0].code).toBe('2339-0');
    expect(bundle.entry[1].resource.valueQuantity.value).toBe(120);
    expect(bundle.entry[1].resource.effectiveDateTime).toBe('2026-10-15T07:00:00');
    expect(bundle.entry[2].resource.code.coding[0].code).toBe('41653-7');
  });
});
