import { amountMatches, numbersAsDigits } from './amounts';

describe('amountMatches', () => {
  it('accepts the same amount written in digits', () => {
    expect(amountMatches('Almuerzo, doce mil', 'Almuerzo, 12.000.', 'es')).toBe(true);
  });

  it('rejects another amount', () => {
    expect(amountMatches('Gasté setecientos pesos', 'Gasté seiscientos pesos', 'es')).toBe(false);
  });

  it('rejects a transcript that lost the amount', () => {
    expect(amountMatches('Almuerzo, doce mil', 'Almuerzo', 'es')).toBe(false);
  });

  it('takes the largest number, not the day', () => {
    const reference = 'El tres de noviembre compré paracetamol por dos mil quinientos pesos';
    expect(amountMatches(reference, 'El 4 de noviembre compré paracetamol por 2.500 pesos', 'es')).toBe(true);
  });

  it('reads English amounts', () => {
    expect(amountMatches('I spent nine hundred pesos on bread', 'I spent 900 pesos on bread', 'en')).toBe(true);
  });

  it('is null when the reference has no amount', () => {
    expect(amountMatches('No, fue el martes', 'No, fue el martes', 'es')).toBeNull();
  });
});

describe('numbersAsDigits', () => {
  it('writes words and grouped digits the same way', () => {
    expect(numbersAsDigits('Netflix, siete mil cuatrocientos pesos', 'es')).toBe('Netflix, 7400 pesos');
    expect(numbersAsDigits('Netflix, 7.400 pesos', 'es')).toBe('Netflix, 7400 pesos');
    expect(numbersAsDigits('nine thousand, or 9,000', 'en')).toBe('9000, or 9000');
  });

  it('replaces whole words only', () => {
    expect(numbersAsDigits('Regalo para Camila, mil pesos', 'es')).toBe('Regalo para Camila, 1000 pesos');
  });

  it('leaves the article "un" as a word', () => {
    expect(numbersAsDigits('Gasté novecientos pesos en un pan', 'es')).toBe('Gasté 900 pesos en un pan');
  });
});
