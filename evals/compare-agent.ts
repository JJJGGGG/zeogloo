/**
 * Compares two agent eval reports on the cases they share. Runs no model.
 *
 *   npm run compare:agent                       # the two latest reports in evals/results/
 *   npm run compare:agent -- before.json now.json
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { compareReports, formatComparison, type Placement, type Report } from './compare-report';

const resultsDir = join(__dirname, 'results');

function readReport(file: string): Report {
  const report: { cases?: Partial<Report['cases'][number]>[] } = JSON.parse(readFileSync(file, 'utf8'));
  // Early reports stored no input and expect per case, so they can't be compared.
  const comparable =
    Array.isArray(report.cases) &&
    report.cases.every((c) => typeof c.input === 'string' && c.expect !== undefined && Array.isArray(c.results));
  if (!comparable) throw new Error(`${file} has no input and expect per case, so it can't be compared`);
  return report as Report;
}

function pickFiles(argv: string[]): [string, string] {
  if (argv.length === 2) return [resolve(argv[0]!), resolve(argv[1]!)];
  if (argv.length !== 0) throw new Error('give two report files, or none to use the two latest');
  // Names hold the timestamp, so sorting by name sorts by time. Whisper reports are not agent reports.
  const names = readdirSync(resultsDir).filter((n) => n.startsWith('movements-') && n.endsWith('.json')).sort();
  const picked: string[] = [];
  for (const name of names.reverse()) {
    try {
      readReport(join(resultsDir, name));
      picked.unshift(join(resultsDir, name));
    } catch {
      console.warn(`skipping ${name}: no input and expect per case`);
    }
    if (picked.length === 2) return [picked[0]!, picked[1]!];
  }
  throw new Error('need two agent reports in evals/results/');
}

function main() {
  const [beforeFile, nowFile] = pickFiles(process.argv.slice(2));
  const current: { cases: ({ id: string } & Placement)[] } = JSON.parse(readFileSync(join(__dirname, 'cases/movements.json'), 'utf8'));
  const fallback = new Map(current.cases.map((c) => [c.id, { feature: c.feature, category: c.category }]));

  const comparison = compareReports(readReport(beforeFile), readReport(nowFile), fallback);
  console.log(`before: ${beforeFile}\nnow:    ${nowFile}\n`);
  console.log(formatComparison(comparison));

  const out = join(resultsDir, `compare-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(out, JSON.stringify({ before: beforeFile, now: nowFile, ...comparison }, null, 2));
  console.log(`\nFull comparison (with new, removed, moved and changed cases): ${out}`);
}

main();
