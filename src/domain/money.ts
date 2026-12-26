import { Language, LOCALES } from './language';

// Amounts are whole Chilean pesos: CLP has no decimals.
export const CURRENCY = 'CLP';
// What the currency is called in speech; the agent's tool description uses it.
export const CURRENCY_NAME = 'pesos';

/** Whether money comes in or goes out; amounts themselves are always positive. */
export type MoneyDirection = 'income' | 'expense';

/** Formats a positive amount with the currency; the sign is rendered separately so it never relies on color. */
export function formatMoney(amount: number, language: Language): string {
  return new Intl.NumberFormat(LOCALES[language], {
    style: 'currency',
    currency: CURRENCY,
    maximumFractionDigits: 0,
  }).format(amount);
}

/** The currency as formatMoney writes it before a number, for a field whose digits are typed after it. */
export function currencyPrefix(language: Language): string {
  return formatMoney(0, language).replace('0', '');
}

/** Plain grouped number with no currency symbol (e.g. form previews): 4500 → "4.500" (es) / "4,500" (en). */
export function formatNumber(value: number, language: Language): string {
  return new Intl.NumberFormat(LOCALES[language], { maximumFractionDigits: 0 }).format(value);
}

export type AmountError = 'empty' | 'zero' | 'invalid';

export type AmountResult = { ok: true; value: number } | { ok: false; error: AmountError };

/**
 * Parses an amount of whole pesos written as digits only ("4500"); surrounding spaces are ignored.
 * Anything else (dots, signs, decimals, letters) is 'invalid', and so is a number too large to hold exactly.
 */
export function parseAmount(input: string): AmountResult {
  const digits = input.trim();
  if (digits === '') return { ok: false, error: 'empty' };
  if (!/^\d+$/.test(digits)) return { ok: false, error: 'invalid' };
  const value = Number(digits);
  if (!Number.isSafeInteger(value)) return { ok: false, error: 'invalid' };
  if (value === 0) return { ok: false, error: 'zero' };
  return { ok: true, value };
}
