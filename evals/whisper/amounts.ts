import { numbersIn } from '@/features/agent/model';
import type { Language } from '@/domain/language';

// A phrase can also say a day ("el tres de noviembre ... dos mil quinientos"), so the amount is the largest number.
function amountIn(text: string, language: Language): number | null {
  const values = numbersIn(text, language).map((n) => n.value);
  return values.length ? Math.max(...values) : null;
}

/** Whether the transcript says the reference's amount, read as the app reads it. Null: the reference has none. */
export function amountMatches(reference: string, transcript: string, language: Language): boolean | null {
  const expected = amountIn(reference, language);
  return expected === null ? null : amountIn(transcript, language) === expected;
}

// "4.500" and "9,000" lose their separators, which would otherwise split them into two words.
const THOUSANDS_SEPARATOR = /(?<=\d)[.,](?=\d{3}(?!\d))/g;

/** The text with the numbers the app reads written in digits, so WER counts "doce mil" and "12.000" as equal. */
export function numbersAsDigits(text: string, language: Language): string {
  const plain = text.replace(THOUSANDS_SEPARATOR, '');
  let result = '';
  let end = 0;
  for (const number of numbersIn(plain, language)) {
    // Whole words only: "mil" is also inside "Camila". A number the reader respells ("millón y medio"
    // without "un") isn't found and stays in words.
    const words = new RegExp(`(?<![\\p{L}\\p{N}])${number.text}(?![\\p{L}\\p{N}])`, 'giu');
    words.lastIndex = end;
    const found = words.exec(plain);
    if (!found) continue;
    result += plain.slice(end, found.index) + number.value;
    end = words.lastIndex;
  }
  return result + plain.slice(end);
}
