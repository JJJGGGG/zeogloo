/**
 * Pure scoring for the agent eval: Wilson interval, per-feature and per-category accuracy, and the totals table.
 * No I/O and no model, so `eval:agent` prints it and `compare:agent` can reuse it.
 */
import { createHash } from 'node:crypto';

export const GOAL = 0.95;
// The interval's level. One constant: change it here and the table header follows.
export const INTERVAL_LEVEL = 0.7;
const Z = 1.0364; // two-sided z for a 70% level

export type Interval = { low: number; high: number };
export type Mark = '✓' | '~' | '✗';
export type ScoredCase = { feature: string; category: string; passRate: number };
// A category row (indented) has no mark: the goal is read per feature.
export type Row = { label: string; indent: boolean; cases: number; accuracy: number; interval: Interval; mark: Mark | null };

/** Wilson score interval for a share `p` measured over `n` cases. */
export function wilsonInterval(p: number, n: number, z = Z): Interval {
  if (n === 0) return { low: 0, high: 1 };
  const z2 = z * z;
  const denominator = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denominator;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denominator;
  return { low: Math.max(0, center - half), high: Math.min(1, center + half) };
}

/** ✓ if the whole interval is above the goal, ✗ if it is entirely below, ~ if the goal is inside it. */
export function goalMark({ low, high }: Interval): Mark {
  if (low > GOAL) return '✓';
  if (high < GOAL) return '✗';
  return '~';
}

function row(label: string, indent: boolean, cases: ScoredCase[]): Row {
  // Accuracy is the mean pass rate of the unique cases; n is the number of cases, not of runs.
  const accuracy = cases.reduce((sum, c) => sum + c.passRate, 0) / cases.length;
  const interval = wilsonInterval(accuracy, cases.length);
  return { label, indent, cases: cases.length, accuracy, interval, mark: indent ? null : goalMark(interval) };
}

/** One row per feature, one per category under it (in order of first appearance), then TOTAL. */
export function scoreRows(cases: ScoredCase[]): Row[] {
  const rows: Row[] = [];
  const features = [...new Set(cases.map((c) => c.feature))];
  for (const feature of features) {
    const ofFeature = cases.filter((c) => c.feature === feature);
    rows.push(row(feature, false, ofFeature));
    for (const category of new Set(ofFeature.map((c) => c.category)))
      rows.push(row(category, true, ofFeature.filter((c) => c.category === category)));
  }
  if (cases.length) rows.push(row('TOTAL', false, cases));
  return rows;
}

const percent = (x: number) => `${Math.round(100 * x)}%`;
export const formatInterval = ({ low, high }: Interval) => `${Math.round(100 * low)}–${Math.round(100 * high)}`;

export function formatScoreTable(rows: Row[]): string {
  const level = percent(INTERVAL_LEVEL);
  const lines = [
    `interval: ${level}`,
    `${''.padEnd(18)}${'cases'.padStart(5)}  ${'acc'.padStart(4)}  ${`${level} interval`.padEnd(13)}  goal`,
  ];
  for (const r of rows) {
    const label = `${r.indent ? '  ' : ''}${r.label}`.padEnd(18);
    lines.push(`${label}${String(r.cases).padStart(5)}  ${percent(r.accuracy).padStart(4)}  ${formatInterval(r.interval).padEnd(13)}  ${r.mark ?? ''}`.trimEnd());
  }
  lines.push(`goal ${percent(GOAL)}: ✓ interval above   ~ ${percent(GOAL)} inside   ✗ interval below`);
  return lines.join('\n');
}

// JSON with object keys sorted by code unit (not by locale) and `undefined` entries dropped, as JSON.stringify
// does when the report is saved, so the same case always gives the same text.
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`)
      .join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}

const hash = (value: unknown) => createHash('sha256').update(stableStringify(value)).digest('hex').slice(0, 16);

/** Decides whether two reports can compare a case: the same input and the same expected result. */
export const inputExpectHash = (c: { input: string; expect: unknown }) => hash({ input: c.input, expect: c.expect });

/** Tells whether a case moved to another feature or category. */
export const placementHash = (c: { feature: string; category: string }) => hash({ feature: c.feature, category: c.category });

export const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const upper = s[Math.floor(s.length / 2)];
  if (upper === undefined) return 0; // empty list
  const lower = s[Math.ceil(s.length / 2) - 1] ?? upper; // same element for odd lengths
  return (lower + upper) / 2;
};
