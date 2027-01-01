import { numbersIn } from './amount-words';

const values = (message: string, language: 'es' | 'en' = 'es') => numbersIn(message, language).map((number) => number.value);

describe('numbersIn', () => {
  it.each([
    ['compré una polera en doce mil novecientos noventa', [12990]],
    ['me cobraron un millón doscientos mil', [1200000]],
    ['tres manzanas por mil quinientos', [3, 1500]],
    ['pagué 649990 por la tele', [649990]],
    ['compré un helado', []],
  ])('finds the numbers of %j', (message, numbers) => {
    expect(values(message)).toEqual(numbers);
  });

  it.each([
    ['compré un helado y una bebida', []],
    ['me quedó un peso', [1]],
    ['gasté 23.500 en la feria', [23500]],
    ['pagué 9,000 por el taxi', [9000]],
    ['gasté millón y medio', [1500000]],
  ])('reads %j as %j', (message, numbers) => {
    expect(values(message)).toEqual(numbers);
  });

  it('reads English number words', () => {
    expect(values('I paid eight hundred thousand', 'en')).toEqual([800000]);
  });

  it.each([
    ['pagué 396.098 en la tele', '396.098'],
    ['gasté millón y medio', 'millón y medio'],
    ['gasté 20 mil', '20 mil'],
  ])('gives the text the message used for %j', (message, text) => {
    expect(numbersIn(message, 'es').map((number) => number.text)).toEqual([expect.stringContaining(text)]);
  });
});
