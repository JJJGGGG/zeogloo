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

  it('turns a flag on only when its variable is `true`', () => {
    expect(loadFlags('true')).toEqual({ log: true, record: true });
    for (const value of [undefined, '', 'false', '1']) {
      expect(loadFlags(value)).toEqual({ log: false, record: false });
    }
  });
});
