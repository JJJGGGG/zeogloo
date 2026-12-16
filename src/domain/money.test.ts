import { currencyPrefix, formatMoney, formatNumber, parseAmount } from './money';

// Intl inserts non-breaking spaces in some locales; normalize for comparisons.
const plain = (s: string) => s.replace(/\s/g, ' ');

describe('formatMoney', () => {
  it('formats CLP in Spanish with thousands dots and no decimals', () => {
    expect(plain(formatMoney(4500, 'es'))).toBe('$4.500');
  });

  it('rounds away decimals', () => {
    expect(plain(formatMoney(1234.6, 'es'))).toBe('$1.235');
  });

  it('uses the English locale for en', () => {
    expect(plain(formatMoney(4500, 'en'))).toMatch(/4,500/);
  });
});

describe('formatNumber', () => {
  it('groups thousands for the language with no currency symbol', () => {
    expect(plain(formatNumber(4500, 'es'))).toBe('4.500');
    expect(plain(formatNumber(4500, 'en'))).toBe('4,500');
  });

  it('rounds away decimals', () => {
    expect(plain(formatNumber(1234.6, 'es'))).toBe('1.235');
  });
});

describe('parseAmount', () => {
  it.each([
    ['4500', 4500],
    ['1', 1],
    [' 4500 ', 4500],
    ['007', 7],
    ['4500000000', 4500000000],
  ])('%p -> %p', (input, value) => {
    expect(parseAmount(input)).toEqual({ ok: true, value });
  });

  it.each([[''], ['   ']])('%p -> empty', (input) => {
    expect(parseAmount(input)).toEqual({ ok: false, error: 'empty' });
  });

  it.each([['0'], ['000']])('%p -> zero', (input) => {
    expect(parseAmount(input)).toEqual({ ok: false, error: 'zero' });
  });

  it.each([['4.500'], ['4,5'], ['45.50'], ['-4500'], ['$4500'], ['4 500'], ['abc'], ['1e3'], ['0x10'], ['99999999999999999999']])(
    '%p -> invalid',
    (input) => {
      expect(parseAmount(input)).toEqual({ ok: false, error: 'invalid' });
    },
  );
});

describe('currencyPrefix', () => {
  it.each(['es', 'en'] as const)('in %s is what formatMoney writes before the digits', (language) => {
    expect(`${currencyPrefix(language)}5`).toBe(formatMoney(5, language));
  });
});
