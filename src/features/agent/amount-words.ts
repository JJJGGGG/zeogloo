import { Culture, recognizeNumber } from '@microsoft/recognizers-text-number/dist/recognizers-text-number.umd.js';

import type { Language } from '@/domain/language';

// Reads an amount the model sent in words ("ochocientos mil", "one hundred twenty thousand") as whole pesos.
// Pure, so it also runs in the desktop evals.

const CULTURES: Record<Language, string> = { es: Culture.Spanish, en: Culture.English };

const WHOLE_NUMBER = /^\d+$/;

// The Spanish reader takes "millón y medio" as half a million, so the half is spelled out first.
// It also needs the "un" in "un millón quinientos mil".
const MILLION_AND_A_HALF = /(?:\bun )?\bmill[oó]n y medio(?![a-záéíóúñ])/gi;
const MILLIONS_AND_A_HALF = /\bmillones y medio(?![a-záéíóúñ])/gi;

function spellOutHalves(text: string): string {
  return text.replace(MILLION_AND_A_HALF, 'un millón quinientos mil').replace(MILLIONS_AND_A_HALF, 'millones quinientos mil');
}

/**
 * The whole number the text says, or undefined. One number must cover the whole text,
 * so "tres lucas" and "dos mil quinientos con cincuenta" are rejected instead of read wrong.
 */
export function amountFromWords(text: string, language: Language): number | undefined {
  const spoken = spellOutHalves(text.trim());
  const found = recognizeNumber(spoken, CULTURES[language]);
  const [number] = found;
  if (found.length !== 1 || !number) return undefined;
  const covers = number.start === 0 && number.end === spoken.length - 1;
  return number.typeName === 'number' && covers && WHOLE_NUMBER.test(number.resolution.value) ? Number(number.resolution.value) : undefined;
}

// One run of digits with its separators, and whether those separators group thousands ("23.500", "9,000").
const DIGIT_RUN = /\d+(?:[.,]\d+)*/g;
const GROUPED_THOUSANDS = /^\d{1,3}([.,])\d{3}(?:\1\d{3})*$/;
// Read as 1 by the Spanish reader, but in a message it is the article unless "peso" follows.
const ARTICLE = /^una?$/i;
const THEN_PESO = /^\s+pesos?(?![a-záéíóúñ])/i;

// What spellOutHalves wrote, to give the user's words back.
const SPELLED_HALF = /(millones|millón) quinientos mil$/i;

// The reader sees digits without their dots and halves spelled out; this is what the message said. Commas
// stay removed, because an amount with commas isn't read back.
function asWritten(text: string, message: string): string {
  if (message.includes(text)) return text;
  const dotted = message.match(DIGIT_RUN)?.find((run) => run.replace(/\./g, '') === text);
  return dotted ?? text.replace(SPELLED_HALF, '$1 y medio');
}

/** A whole number in a message: its value, and the words or digits that say it. */
export type SaidNumber = { value: number; text: string };

/** Every whole number in a message, in digits or words; thousands separators are ignored. */
export function numbersIn(message: string, language: Language): SaidNumber[] {
  const ungrouped = message.replace(DIGIT_RUN, (run) => (GROUPED_THOUSANDS.test(run) ? run.replace(/[.,]/g, '') : run));
  const spoken = spellOutHalves(ungrouped);
  return recognizeNumber(spoken, CULTURES[language]).flatMap(({ start, end, resolution }) => {
    const text = spoken.slice(start, end + 1);
    const isArticle = ARTICLE.test(text) && !THEN_PESO.test(spoken.slice(end + 1));
    return WHOLE_NUMBER.test(resolution.value) && !isArticle ? [{ value: Number(resolution.value), text: asWritten(text, message) }] : [];
  });
}
