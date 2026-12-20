import { Culture, recognizeNumber } from '@microsoft/recognizers-text-number/dist/recognizers-text-number.umd.js';

import type { Language } from '@/domain/language';

// Reads an amount the model sent in words ("ochocientos mil", "one hundred twenty thousand") as whole pesos.
// Pure, so it also runs in the desktop evals.

const CULTURES: Record<Language, string> = { es: Culture.Spanish, en: Culture.English };

const WHOLE_NUMBER = /^\d+$/;
const TRAILING_CURRENCY = /\s+pesos?$/i;

/**
 * The whole number the text says, or undefined. One number must cover the whole text (a trailing "pesos" aside),
 * so "tres lucas" and "dos mil quinientos con cincuenta" are rejected instead of read wrong.
 */
export function amountFromWords(text: string, language: Language): number | undefined {
  const spoken = text.trim().replace(TRAILING_CURRENCY, '');
  const found = recognizeNumber(spoken, CULTURES[language]);
  const [number] = found;
  if (found.length !== 1 || !number) return undefined;
  const covers = number.start === 0 && number.end === spoken.length - 1;
  return number.typeName === 'number' && covers && WHOLE_NUMBER.test(number.resolution.value) ? Number(number.resolution.value) : undefined;
}
