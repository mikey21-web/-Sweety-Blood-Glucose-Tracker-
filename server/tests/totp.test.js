const { base32Encode, base32Decode, hotp, totp, verifyTotp, otpauthUrl } = require('../src/utils/totp');

describe('base32', () => {
  test('round-trips buffers', () => {
    const buffer = Buffer.from('hello world');
    expect(base32Decode(base32Encode(buffer)).equals(buffer)).toBe(true);
  });

  test('encodes the RFC 4648 example', () => {
    expect(base32Encode(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
  });
});

describe('HOTP/TOTP', () => {
  // RFC 6238 test vectors (SHA-1, 8 digits), secret '12345678901234567890'.
  const secret = base32Encode(Buffer.from('12345678901234567890'));

  test('matches the RFC 6238 vectors', () => {
    const cases = [
      [59, '94287082'],
      [1111111109, '07081804'],
      [1111111111, '14050471'],
      [1234567890, '89005924'],
    ];
    for (const [seconds, expected] of cases) {
      expect(hotp(secret, Math.floor(seconds / 30), 8)).toBe(expected);
    }
  });

  test('verifies within the allowed window only', () => {
    const now = 1_700_000_000_000;
    const code = totp(secret, { timestamp: now });
    expect(verifyTotp(secret, code, { timestamp: now })).toBe(true);
    expect(verifyTotp(secret, code, { timestamp: now + 30_000, window: 1 })).toBe(true);
    expect(verifyTotp(secret, code, { timestamp: now + 120_000, window: 1 })).toBe(false);
    expect(verifyTotp(secret, '000000', { timestamp: now })).toBe(false);
    expect(verifyTotp(secret, 'abc', { timestamp: now })).toBe(false);
  });

  test('builds an otpauth URL', () => {
    const url = otpauthUrl({ secret, account: 'demo@sweety.app' });
    expect(url).toContain('otpauth://totp/Sweety:demo%40sweety.app');
    expect(url).toContain(`secret=${secret}`);
  });
});
