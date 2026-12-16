import { Language, LOCALES } from './language';

const ISO_DATE = new Intl.DateTimeFormat('fr-CA', { year: 'numeric', month: '2-digit', day: '2-digit' });

// A local date as YYYY-MM-DD (the format stored in the DB).
export function toIsoDate(date: Date): string {
  return ISO_DATE.format(date);
}

// A YYYY-MM-DD string as a local Date (midnight), for date pickers.
export function fromIsoDate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  if (year === undefined || month === undefined || day === undefined) {
    throw new Error(`Invalid ISO date: ${iso}`);
  }
  return new Date(year, month - 1, day);
}

/** Formats an ISO date (YYYY-MM-DD) for display without timezone shifts. */
export function formatDate(isoDate: string, language: Language, options?: Intl.DateTimeFormatOptions): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Intl.DateTimeFormat(LOCALES[language], options ?? { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(y, m - 1, d),
  );
}

/** The last date, up to today, that falls on that day of the month (1 to 31). Shorter months are skipped. */
export function latestDateWithDay(day: number, today: Date): Date {
  // Any day of the month occurs within this month and the two before it.
  for (let back = 0; back < 3; back++) {
    const date = new Date(today.getFullYear(), today.getMonth() - back, day);
    if (date.getDate() === day && date <= today) return date;
  }
  return today;
}
