/**
 * Pure comparison of two agent eval reports on the cases they share (same id, same input and expected result).
 * No I/O and no model: `compare:agent` reads the files and prints this.
 */
import { formatInterval, INTERVAL_LEVEL, type Interval, inputExpectHash, scoreRows, type Row } from './agent-report';

export type Placement = { feature: string; category: string };
export type ReportCase = {
  id: string;
  input: string;
  expect: unknown;
  passRate: number;
  results: { pass: boolean }[];
  // Reports written before the feature/category fields don't have them.
  feature?: string;
  category?: string;
};
export type Report = { cases: ReportCase[] };

type Score = { accuracy: number; interval: Interval };
export type CompareRow = { label: string; indent: boolean; cases: number; before: Score; now: Score; overlap: boolean };
export type Change = Placement & { id: string; before: Tally; now: Tally };
type Tally = { passed: number; runs: number };
export type Comparison = {
  rows: CompareRow[];
  shared: number;
  total: number; // cases in the newer report
  improved: Change[];
  regressed: Change[];
  // Kept in the saved comparison, not printed.
  added: string[];
  removed: string[];
  // Shared by id and hash, but with no feature/category in the report or in the current cases file.
  unplaced: string[];
  // Only seen when both reports hold their own placement; an older report is placed from the current cases file.
  moved: string[];
  expectChanged: string[];
};

export const intervalsOverlap = (a: Interval, b: Interval) => a.low <= b.high && b.low <= a.high;

const tally = (c: ReportCase): Tally => ({ passed: c.results.filter((r) => r.pass).length, runs: c.results.length });

/**
 * `fallback` places the cases a report doesn't place itself (older reports), by id, from the current cases file.
 * A shared case is placed where the newer report puts it, so one that changed category is compared in the new one.
 */
export function compareReports(before: Report, now: Report, fallback: ReadonlyMap<string, Placement>): Comparison {
  const placeOf = (c: ReportCase): Placement | undefined =>
    c.feature && c.category ? { feature: c.feature, category: c.category } : fallback.get(c.id);
  const beforeById = new Map(before.cases.map((c) => [c.id, c]));
  const nowIds = new Set(now.cases.map((c) => c.id));

  const comparison: Comparison = {
    rows: [],
    shared: 0,
    total: now.cases.length,
    improved: [],
    regressed: [],
    added: [],
    removed: before.cases.filter((c) => !nowIds.has(c.id)).map((c) => c.id),
    unplaced: [],
    moved: [],
    expectChanged: [],
  };

  const pairs: { before: ReportCase; now: ReportCase; place: Placement }[] = [];
  for (const c of now.cases) {
    const old = beforeById.get(c.id);
    if (!old) {
      comparison.added.push(c.id);
    } else if (inputExpectHash(old) !== inputExpectHash(c)) {
      comparison.expectChanged.push(c.id);
    } else {
      const place = placeOf(c);
      const oldPlace = placeOf(old);
      if (!place) {
        comparison.unplaced.push(c.id);
      } else {
        if (oldPlace && (oldPlace.feature !== place.feature || oldPlace.category !== place.category)) comparison.moved.push(c.id);
        pairs.push({ before: old, now: c, place });
      }
    }
  }
  comparison.shared = pairs.length;

  const score = (pick: 'before' | 'now') =>
    scoreRows(pairs.map((p) => ({ ...p.place, passRate: p[pick].passRate })));
  const beforeRows = score('before');
  const nowRows = score('now');
  comparison.rows = nowRows.map((n: Row, i) => {
    const b = beforeRows[i]!; // same shared cases and placement, so the rows line up
    return {
      label: n.label,
      indent: n.indent,
      cases: n.cases,
      before: { accuracy: b.accuracy, interval: b.interval },
      now: { accuracy: n.accuracy, interval: n.interval },
      overlap: intervalsOverlap(b.interval, n.interval),
    };
  });

  for (const p of pairs) {
    const change = { ...p.place, id: p.now.id, before: tally(p.before), now: tally(p.now) };
    if (p.now.passRate > p.before.passRate) comparison.improved.push(change);
    else if (p.now.passRate < p.before.passRate) comparison.regressed.push(change);
  }
  return comparison;
}

const percent = (x: number) => `${Math.round(100 * x)}%`;
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

export function formatComparison(c: Comparison): string {
  if (!c.rows.length) return `No shared cases (0 of ${c.total}).`;
  const level = percent(INTERVAL_LEVEL);
  const lines = [
    `shared cases only. interval: ${level}`,
    `${''.padEnd(18)}${'cases'.padStart(5)}  ${'before'.padEnd(13)}  ${'now'.padEnd(13)}  ${'Δ'.padStart(4)}`,
  ];
  for (const r of c.rows) {
    const label = `${r.indent ? '  ' : ''}${r.label}`.padEnd(18);
    const withInterval = r.label === 'TOTAL' && !r.indent;
    const cell = (s: Score) => `${percent(s.accuracy)}${withInterval ? ` (${formatInterval(s.interval)})` : ''}`.padEnd(13);
    const delta = signed(Math.round(100 * r.now.accuracy) - Math.round(100 * r.before.accuracy));
    lines.push(`${label}${String(r.cases).padStart(5)}  ${cell(r.before)}  ${cell(r.now)}  ${delta.padStart(4)}${r.overlap ? '  ≈' : ''}`);
  }
  lines.push(`≈ the ${level} intervals of before and now overlap`);
  lines.push(`${c.shared} shared of ${c.total} cases`);

  const list = (title: string, changes: Change[]) => {
    if (!changes.length) return;
    lines.push('', `${title} (${changes.length})`);
    for (const ch of changes) {
      const single = ch.before.runs === ch.now.runs && Math.abs(ch.now.passed - ch.before.passed) === 1 ? '~' : ' ';
      lines.push(`  ${single} ${ch.feature}/${ch.category}  ${ch.id}  ${ch.before.passed}/${ch.before.runs} → ${ch.now.passed}/${ch.now.runs}`);
    }
  };
  list('improved', c.improved);
  list('regressed', c.regressed);
  if (c.improved.length + c.regressed.length) lines.push('', '~ a change of one run only');
  return lines.join('\n');
}
