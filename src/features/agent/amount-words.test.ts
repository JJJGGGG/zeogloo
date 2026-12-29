import { amountFromWords } from './amount-words';

describe('amountFromWords', () => {
  it.each([
    ['veinticinco mil novecientos noventa', 25990],
    ['seiscientos cuarenta y nueve mil novecientos noventa', 649990],
    ['ochocientos mil', 800000],
    ['trescientos doce mil', 312000],
    ['diecisiete mil novecientos cincuenta', 17950],
    ['un millón doscientos mil', 1200000],
    ['dos millones quinientos mil', 2500000],
    ['cien mil', 100000],
    ['mil', 1000],
    ['  tres mil quinientos ', 3500],
  ])('reads %j in Spanish as %d', (text, expected) => {
    expect(amountFromWords(text, 'es')).toBe(expected);
  });

  it.each([
    ['un millón y medio', 1500000],
    ['millón y medio', 1500000],
    ['Un Millon y medio', 1500000],
    ['dos millones y medio', 2500000],
  ])('adds the half in %j', (text, expected) => {
    expect(amountFromWords(text, 'es')).toBe(expected);
  });

  it.each([
    ['six hundred forty-nine thousand nine hundred ninety', 649990],
    ['eight hundred thousand', 800000],
    ['a hundred and twenty thousand', 120000],
    ['one thousand two hundred', 1200],
  ])('reads %j in English as %d', (text, expected) => {
    expect(amountFromWords(text, 'en')).toBe(expected);
  });

  it.each([
    'tres lucas',
    'dos mil quinientos con cincuenta',
    'nueve mil pesos con cincuenta',
    'compré pan por tres mil',
    'tres mil y cuatro mil',
    'pan',
    '',
  ])('rejects %j in Spanish', (text) => {
    expect(amountFromWords(text, 'es')).toBeUndefined();
  });

  it('rejects a fraction in English', () => {
    expect(amountFromWords('two and a half million', 'en')).toBeUndefined();
  });
});
