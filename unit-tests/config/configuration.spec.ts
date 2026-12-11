import configuration, { DEFAULT_PORT, resolvePort } from '../../backend/src/config/configuration';

describe('resolvePort', () => {
  it.each([
    [undefined, DEFAULT_PORT],
    [null, DEFAULT_PORT],
    ['', DEFAULT_PORT],
    ['   ', DEFAULT_PORT],
    ['5000', 5000],
    [' 8080 ', 8080],
    ['1', 1],
    ['65535', 65535],
    [3000, 3000],
  ])('%p -> %p', (raw, expected) => {
    expect(resolvePort(raw as any)).toBe(expected);
  });

  it.each(['abc', '50OO', '8080abc', '3.5', '-1', '+80', '0x50', '1e3', 'NaN', 'Infinity'])(
    'refuses %p (no NaN, no silent truncation)',
    (raw) => {
      expect(() => resolvePort(raw)).toThrow(/PORT must be a whole number between 1 and 65535/);
    },
  );

  it.each(['0', '65536', '70000', '99999999999999999999'])('refuses out-of-range %p', (raw) => {
    expect(() => resolvePort(raw)).toThrow(/between 1 and 65535/);
  });

  it.each([Number.NaN, 3.5, -1])('refuses the number %p', (raw) => {
    expect(() => resolvePort(raw)).toThrow(/FATAL CONFIGURATION/);
  });
});

describe('configuration()', () => {
  const original = process.env.PORT;
  afterEach(() => {
    if (original === undefined) delete process.env.PORT;
    else process.env.PORT = original;
  });

  it('uses the validated port', () => {
    process.env.PORT = '4321';
    expect(configuration().port).toBe(4321);
    delete process.env.PORT;
    expect(configuration().port).toBe(DEFAULT_PORT);
  });

  it('fails fast on a non-numeric PORT instead of returning NaN', () => {
    process.env.PORT = 'not-a-port';
    expect(() => configuration()).toThrow(/PORT/);
  });
});
