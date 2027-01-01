/**
 * Real-model eval of one agent on its own: the app's code for that agent on each case of its feature, with no
 * router, so a router miss doesn't hide what the agent does.
 *
 *   npm run eval:single -- --agent expense [--runs 3] [--only id1,id2] [--live] [--url http://127.0.0.1:8080]
 */
import { type DraftValues, STAGED_REPLY } from '@/features/agent/model';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { checkRun, type Expect, runWarnings } from './agent-checks';
import { formatScoreTable, inputExpectHash, median, placementHash, scoreRows } from './agent-report';
import { createLiveLog, type LiveLog } from './live-log';
import { llamaServerAskLLM, loadedModel, SAMPLING } from './llama-server-ask-llm';
import { recordingAsk, short } from './run-helpers';
import { casesFor, singleAgent } from './single-agent';

// The language the cases are written and graded in.
const LANGUAGE = 'es' as const;

type Case = { id: string; feature: string; category: string; input: string; expect: Expect };

const { values: args } = parseArgs({
  options: {
    agent: { type: 'string' },
    runs: { type: 'string', default: '3' },
    only: { type: 'string' },
    live: { type: 'boolean', default: false },
    url: { type: 'string', default: process.env.LLAMA_SERVER_URL ?? 'http://127.0.0.1:8080' },
  },
});

const suite: { today: string; cases: Case[] } = JSON.parse(readFileSync(join(__dirname, 'cases/movements.json'), 'utf8'));
const runs = Number(args.runs);
const agent = singleAgent(args.agent);
const cases = casesFor(agent, suite.cases, args.only?.split(','));

async function runCase(c: Case, seed: number, live?: LiveLog) {
  const answers: string[] = [];
  const ask = recordingAsk(llamaServerAskLLM(args.url!, { seed, onDelta: live?.delta }), answers, live);
  live?.start(`${c.feature}/${c.category}  ${c.id}, seed ${seed}`, c.input);

  const started = Date.now();
  let staged: DraftValues | undefined;
  let error: string | undefined;
  try {
    staged = await agent.run({ ask }, { message: c.input, language: LANGUAGE, date: suite.today });
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  // No reply of its own: the app shows this one when a draft is staged.
  const reply = staged ? STAGED_REPLY[LANGUAGE] : '';
  const checks = checkRun(c.expect, { error, staged, reply });
  live?.end(checks, { reply, staged, error, seconds: (Date.now() - started) / 1000 });
  return { pass: checks.every((ch) => ch.pass), checks, warnings: runWarnings(c.expect, staged), staged, reply, answers, ms: Date.now() - started };
}

async function main() {
  let model: string;
  try {
    model = await loadedModel(args.url!);
  } catch {
    console.error(`llama-server is not reachable at ${args.url}. See evals/README.md.`);
    process.exit(1);
  }
  console.log(`Running the ${args.agent} agent on ${cases.length} cases, ${runs} times each, with ${model}\n`);
  const dir = join(__dirname, 'results');
  mkdirSync(dir, { recursive: true });
  const live = args.live ? createLiveLog(join(dir, 'single-live.log')) : undefined;
  if (live) console.log(`Watch in another terminal: tail -F ${join(dir, 'single-live.log')}\n`);

  const report = [];
  const tally = { passed: 0, total: 0 };
  for (const c of cases) {
    const results = [];
    for (let r = 0; r < runs; r++) results.push(await runCase(c, 1000 + r, live));
    const ok = results.filter((r) => r.pass).length;
    tally.passed += ok;
    tally.total += runs;
    console.log(`${ok === runs ? '✓ PASS ' : ok === 0 ? '✗ FAIL ' : '~ FLAKY'} ${c.category}  ${c.id}: ${ok} of ${runs} runs passed`);
    results.forEach((res, r) => res.warnings.forEach((w) => console.log(`    ⚠ run ${r + 1}: ${w}`)));
    if (ok < runs) {
      console.log(`    user: "${c.input}"`);
      results.forEach((res, r) => {
        if (res.pass) return;
        console.log(`    run ${r + 1}: ${res.answers.map((answer) => short(answer)).join(' → ') || 'no answer'}`);
        for (const ch of res.checks.filter((ch) => !ch.pass)) console.log(`      ✗ ${ch.why}`);
      });
    }
    report.push({ ...c, inputExpectHash: inputExpectHash(c), placementHash: placementHash(c), passRate: ok / runs, results });
  }

  const medianMs = median(report.flatMap((c) => c.results.map((r) => r.ms)));
  const file = join(dir, `single-${args.agent}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(file, JSON.stringify({ model, sampling: SAMPLING, today: suite.today, runs, tally, medianMs, cases: report }, null, 2));
  console.log(`\n${tally.passed} of ${tally.total} runs passed, median ${(medianMs / 1000).toFixed(1)} s`);
  console.log(`Full report: ${file}`);
  console.log(`\n${formatScoreTable(scoreRows(report))}`);
}

main();
