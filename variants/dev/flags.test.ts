const original = { ...process.env };

function loadFlags(value: string | undefined) {
  process.env.EXPO_PUBLIC_DEV_ENABLE_LOG = value;
  process.env.EXPO_PUBLIC_DEV_ENABLE_RECORD = value;
  if (value === undefined) {
    delete process.env.EXPO_PUBLIC_DEV_ENABLE_LOG;
    delete process.env.EXPO_PUBLIC_DEV_ENABLE_RECORD;
  }
  let flags!: typeof import('./flags').devFlags;
  jest.isolateModules(() => ({ devFlags: flags } = require('./flags')));
  return flags;
}

describe('devFlags', () => {
  afterAll(() => {
    process.env = original;
  });

  it('reads the log level, and turns logging off for any other value', () => {
    expect(loadFlags('answers').log).toBe('answers');
    expect(loadFlags('full').log).toBe('full');
    for (const value of [undefined, '', 'false', 'true']) {
      expect(loadFlags(value).log).toBe(false);
    }
  });

  it('records only when its variable is `true`', () => {
    expect(loadFlags('true').record).toBe(true);
    for (const value of [undefined, '', 'false', '1']) {
      expect(loadFlags(value).record).toBe(false);
    }
  });
});
