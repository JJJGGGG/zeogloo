/**
 * Real-model eval for the voice agent. Runs each case through the app's own service (router, then the expense
 * agent) against llama-server, with the case's message in place of Whisper's transcript, and scores the draft.
 *
 *   npm run eval:agent -- [--runs 3] [--only id1,id2] [--live] [--repeat-penalty 1.05] [--frequency-penalty 0.25] [--presence-penalty 0.2] [--url http://127.0.0.1:8080]
 */
import type { AskLLM, DraftValues } from '@/features/agent/model';
import { createAgentService } from '@/features/agent/service';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { checkRun, type Expect, runWarnings } from './agent-checks';
import { formatScoreTable, inputExpectHash, median, placementHash, scoreRows } from './agent-report';
import { createLiveLog, type LiveLog } from './live-log';
import { describePenalties, llamaServerAskLLM, loadedModel, parsePenaltyFlags, SAMPLING } from './llama-server-ask-llm';

// The language the cases are written and graded in.
const LANGUAGE = 'es' as const;

// The agent's features, each with its categories. A new feature adds its entry here.
const FEATURES = {
  expense: ['stage', 'missing-data', 'stress', 'chile', 'number-scrambled'],
  none: ['not-expense', 'small-talk', 'off-topic', 'numbers', 'stress', 'number-scrambled'],
  future: ['other-feature'],
} as const;
type Feature = keyof typeof FEATURES;
type Case = { id: string; feature: Feature; category: string; input: string; expect: Expect };
type Suite = { today: string; cases: Case[] };

const { values: args } = parseArgs({
  options: {
    runs: { type: 'string', default: '3' },
    only: { type: 'string' },
    'repeat-penalty': { type: 'string' },
    'frequency-penalty': { type: 'string' },
    'presence-penalty': { type: 'string' },
    live: { type: 'boolean', default: false },
    url: { type: 'string', default: process.env.LLAMA_SERVER_URL ?? 'http://127.0.0.1:8080' },
  },
});

const penalties = parsePenaltyFlags({
  repeat: args['repeat-penalty'],
  frequency: args['frequency-penalty'],
  presence: args['presence-penalty'],
});

const suite: Suite = JSON.parse(readFileSync(join(__dirname, 'cases/movements.json'), 'utf8'));
const runs = Number(args.runs);
const only = args.only?.split(',');
const cases = suite.cases.filter((c) => !only || only.includes(c.id));

for (const c of suite.cases) {
  if (!c.input || !c.expect) throw new Error(`${c.id}: needs input + expect`);
  const categories: readonly string[] | undefined = Object.hasOwn(FEATURES, c.feature) ? FEATURES[c.feature] : undefined;
  if (!categories) throw new Error(`${c.id}: feature must be one of ${Object.keys(FEATURES).join(', ')}`);
  if (!categories.includes(c.category)) throw new Error(`${c.id}: category of ${c.feature} must be one of ${categories.join(', ')}`);
}

const short = (text: string, max = 90) => {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > max ? `${oneLine.slice(0, max)}…` : oneLine;
};

// Keeps every answer the model gave, even if the run fails later.
function recordingAsk(ask: AskLLM, answers: string[], live?: LiveLog): AskLLM {
  return async (messages, grammar) => {
    live?.next();
    const result = await ask(messages, grammar);
    answers.push(result.text);
    return result;
  };
}

// One model run for the case's single user message.
async function runCase(c: Case, seed: number, live?: LiveLog) {
  // The router's answer, then the expense agent's when the router sent the message to it.
  const answers: string[] = [];
  const ask = llamaServerAskLLM(args.url!, { seed, penalties, onDelta: live?.delta });
  const service = createAgentService({
    speechToText: { transcribe: async (_audio, language) => ({ text: c.input, language, model: 'eval', ms: 0 }) },
    languageModel: { ask: recordingAsk(ask, answers, live) },
    today: () => suite.today,
    language: () => LANGUAGE,
  });
  live?.start(`${c.feature}/${c.category}  ${c.id}, seed ${seed}`, c.input);

  const started = Date.now();
  let reply = '';
  let staged: DraftValues | undefined;
  let error: string | undefined;
  try {
    ({ reply, draft: staged } = await service.interpret(new ArrayBuffer(0)));
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  const checks = checkRun(c.expect, { error, staged, reply });
  const warnings = runWarnings(c.expect, staged);
  live?.end(checks, { reply, staged, error, seconds: (Date.now() - started) / 1000 });
  return { pass: checks.every((ch) => ch.pass), checks, warnings, staged, reply, answers, ms: Date.now() - started };
}

async function main() {
  let model: string;
  try {
    await fetch(`${args.url}/health`);
    model = await loadedModel(args.url!);
  } catch {
    console.error(`llama-server is not reachable at ${args.url}. See evals/README.md.`);
    process.exit(1);
  }
  const settings = `${model}${describePenalties(penalties)}`;

  console.log(`Running ${cases.length} cases, ${runs} times each, against ${args.url}`);
  console.log(`Model: ${settings}`);
  console.log('A case passes a run only if every check passes. Failed runs list what the model answered and what went wrong.\n');
  const dir = join(__dirname, 'results');
  mkdirSync(dir, { recursive: true });
  const live = args.live ? createLiveLog(join(dir, 'live.log')) : undefined;
  if (live) console.log(`Watch in another terminal: tail -F ${join(dir, 'live.log')}\n`);
  const report = [];
  const tally = { passed: 0, total: 0 };
  const times: number[] = [];

  for (const c of cases) {
    const results = [];
    for (let r = 0; r < runs; r++) results.push(await runCase(c, 1000 + r, live));
    const ok = results.filter((r) => r.pass).length;
    tally.passed += ok;
    tally.total += runs;
    times.push(...results.map((r) => r.ms));

    const mark = ok === runs ? '✓ PASS ' : ok === 0 ? '✗ FAIL ' : '~ FLAKY';
    const avgSeconds = results.reduce((sum, res) => sum + res.ms, 0) / runs / 1000;
    console.log(`${mark} ${c.feature}/${c.category}  ${c.id}: ${ok} of ${runs} runs passed (avg ${avgSeconds.toFixed(1)} s)`);
    results.forEach((res, r) => res.warnings.forEach((w) => console.log(`    ⚠ run ${r + 1}: ${w}`)));
    if (ok < runs) {
      console.log(`    user: "${c.input}"`);
      results.forEach((res, r) => {
        if (res.pass) return;
        console.log(`    run ${r + 1}`);
        console.log(`      answers: ${res.answers.map((answer) => short(answer)).join(' → ') || 'none'}`);
        for (const ch of res.checks.filter((ch) => !ch.pass)) console.log(`      ✗ ${ch.why}`);
      });
    }
    report.push({ ...c, inputExpectHash: inputExpectHash(c), placementHash: placementHash(c), passRate: ok / runs, results });
  }

  const pct = tally.total ? `${Math.round((100 * tally.passed) / tally.total)}%` : '-';
  const line = (label: string, value: string) => console.log(`  ${label.padEnd(34)} ${value}`);
  console.log('\nSummary');
  line('Model:', settings);
  line('Score:', `${tally.passed} of ${tally.total} runs passed (${pct})`);
  const allResults = report.flatMap((c) => c.results);
  line('Runs with a name warning:', `${allResults.filter((res) => res.warnings.length).length}`);
  line('Time per run (average, desktop):', `${(times.reduce((a, b) => a + b, 0) / Math.max(1, times.length) / 1000).toFixed(1)} s`);
  line('Time per run (median, desktop):', `${(median(times) / 1000).toFixed(1)} s`);

  const file = join(dir, `movements-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(file, JSON.stringify({ model, sampling: { ...SAMPLING, ...penalties }, today: suite.today, runs, tally, medianMs: median(times), cases: report }, null, 2));
  line('Full report (every reply and answer):', file);

  console.log(`\n${formatScoreTable(scoreRows(report))}`);
}

main();
