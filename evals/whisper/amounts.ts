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
