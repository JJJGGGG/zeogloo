import Storage from 'expo-sqlite/kv-store';
import { DEFAULT_LANGUAGE, getLanguageSetting, saveLanguageSetting } from './language-setting';
import { getMaskAmountsSetting, saveMaskAmountsSetting } from './mask-setting';
import { getPaydaySetting, savePaydaySetting } from './payday-setting';

beforeEach(async () => {
  await (Storage as any).clear();
});

describe('language setting', () => {
  it('defaults to es when nothing is stored', () => {
    expect(DEFAULT_LANGUAGE).toBe('es');
    expect(getLanguageSetting()).toBe('es');
  });

  it('round-trips a saved language', async () => {
    await saveLanguageSetting('en');
    expect(getLanguageSetting()).toBe('en');
  });

  it('falls back to es on an invalid stored value', async () => {
    await Storage.setItem('language', 'fr');
    expect(getLanguageSetting()).toBe('es');
  });
});

describe('mask setting', () => {
  it('is off by default', () => {
    expect(getMaskAmountsSetting()).toBe(false);
  });

  it('round-trips', async () => {
    await saveMaskAmountsSetting(true);
    expect(getMaskAmountsSetting()).toBe(true);
    await saveMaskAmountsSetting(false);
    expect(getMaskAmountsSetting()).toBe(false);
  });
});

describe('payday setting', () => {
  it('is unset by default', () => {
    expect(getPaydaySetting()).toBeNull();
  });

  it('round-trips a saved day', async () => {
    await savePaydaySetting(31);
    expect(getPaydaySetting()).toBe(31);
  });

  it.each(['0', '32', '1.5', 'abc', ''])('is unset on the invalid stored value %p', async (stored) => {
    await Storage.setItem('payday', stored);
    expect(getPaydaySetting()).toBeNull();
  });
});
