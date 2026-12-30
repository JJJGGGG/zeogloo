/**
 * Real-model eval for the movements agent. Runs each case through the app's own
 * runAgent + prompt + tool functions against llama-server, and scores what the model did.
 *
 *   npm run eval:agent -- [--runs 3] [--only id1,id2] [--thinking] [--strip-think] [--no-think-after-stage] [--live] [--repeat-penalty 1.05] [--frequency-penalty 0.25] [--presence-penalty 0.2] [--url http://127.0.0.1:8080]
 */
import { runAgent } from '@/features/agent/service';
import {
  buildMovementsAgentTools,
  buildMovementsSystemPrompt,
  createMovementsToolFunctions,
  DraftValues,
  visibleContent,
} from '@/features/agent/model';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { checkRun, type Expect, runWarnings, type ToolCall } from './agent-checks';
import { formatScoreTable, inputExpectHash, placementHash, scoreRows } from './agent-report';
import { createLiveLog, type LiveLog } from './live-log';
import { describePenalties, llamaServerAskLLM, parsePenaltyFlags, SAMPLING } from './llama-server-ask-llm';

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
    thinking: { type: 'boolean', default: false },
    'repeat-penalty': { type: 'string' },
    'frequency-penalty': { type: 'string' },
    'presence-penalty': { type: 'string' },
    'strip-think': { type: 'boolean', default: false },
    'no-think-after-stage': { type: 'boolean', default: false },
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

// Same estimate as the budget test in src/features/agent/model.test.ts.
const estimateTokens = (chars: number) => Math.round(chars / 4);

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const upper = s[Math.floor(s.length / 2)];
  if (upper === undefined) return 0; // empty list
  const lower = s[Math.ceil(s.length / 2) - 1] ?? upper; // same element for odd lengths
  return (lower + upper) / 2;
};

const short = (text: string, max = 90) => {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > max ? `${oneLine.slice(0, max)}…` : oneLine;
};

// One tool call in plain words: "addNewExpense staged a draft", "addNewExpense REJECTED (amount missing)".
function describeToolCall({ name, args, result }: ToolCall): string {
  if (!result.startsWith('threw: ')) return `${name} staged a draft`;
  const raw = result.slice('threw: '.length);
  let parsed: any;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return `${name} FAILED (${short(raw, 60)})`;
  }
  if (parsed?.status === 'error' && parsed.errors) {
    const given = (args ?? {}) as Record<string, unknown>;
    const fields = Object.keys(parsed.errors).map((f) =>
      given[f] === undefined ? `${f} missing` : `${f}=${JSON.stringify(given[f])} invalid`);
    return `${name} REJECTED (${fields.join(', ') || 'invalid arguments'})`;
  }
  return `${name} FAILED (${short(raw, 60)})`;
}

// Wraps each tool function so every call's arguments and result are pushed to `log`.
function recordToolCalls<F extends Record<string, (args: any) => Promise<string>>>(fns: F, log: ToolCall[]): F {
  const wrapped: Record<string, (args: any) => Promise<string>> = {};
  for (const [name, fn] of Object.entries(fns)) {
    wrapped[name] = async (toolArgs) => {
      try {
        const result = await fn(toolArgs);
        log.push({ name, args: toolArgs, result });
        return result;
      } catch (err) {
        log.push({ name, args: toolArgs, result: `threw: ${err instanceof Error ? err.message : String(err)}` });
        throw err;
      }
    };
  }
  return wrapped as F;
}

// Counts every request the agent loop sends to the model.
function countingAsk<F extends (...a: any[]) => Promise<any>>(ask: F, onAsk: () => void): F {
  return ((...a: Parameters<F>) => {
    onAsk();
    return ask(...a);
  }) as F;
}

// One model run for the case's single user message.
async function runCase(c: Case, seed: number, live?: LiveLog) {
  const systemPrompt = buildMovementsSystemPrompt(LANGUAGE);
  const tools = buildMovementsAgentTools(LANGUAGE);
  const promptTokens = estimateTokens(systemPrompt.length + JSON.stringify(tools).length);
  const stagedThisRun: DraftValues[] = [];
  const toolsCalled: string[] = [];
  // Every call the model made, with its arguments and result, kept even if the run fails
  // later (e.g. at the step limit). Calls runAgent couldn't parse or route never reach a
  // tool function, so they show up only in `toolsCalled`.
  const toolCalls: ToolCall[] = [];
  const toolFunctions = recordToolCalls(
    createMovementsToolFunctions({
      stageDraft: (v) => stagedThisRun.push(v),
      getToday: () => suite.today,
      language: LANGUAGE,
      message: c.input,
    }),
    toolCalls,
  );
  live?.start(`${c.feature}/${c.category}  ${c.id}, seed ${seed}`, c.input);

  const started = Date.now();
  let turns = 0; // times the model was asked in this run
  let text = '';
  let error: string | undefined;
  try {
    const result = await runAgent(
      { systemPrompt, tools, toolFunctions },
      c.input,
      {
        askLLM: countingAsk(
          llamaServerAskLLM(args.url!, {
            seed,
            thinking: args.thinking,
            penalties,
            stripThink: args['strip-think'],
            thinkAfterStage: !args['no-think-after-stage'],
            onDelta: live?.delta,
            onSend: live?.turn,
          }),
          () => turns++,
        ),
      },
    );
    text = result.text;
    for (const m of result.messages) for (const call of m.tool_calls ?? []) toolsCalled.push(call.function.name);
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
    for (const call of toolCalls) toolsCalled.push(call.name);
  }

  const staged = stagedThisRun.at(-1);
  const reply = visibleContent(text);
  const checks = checkRun(c.expect, { error, toolsCalled, toolCalls, staged, reply, language: LANGUAGE });
  const warnings = runWarnings(c.expect, { toolCalls, staged });
  live?.end(checks, { reply, staged, error, seconds: (Date.now() - started) / 1000 });
  return { pass: checks.every((ch) => ch.pass), checks, warnings, toolsCalled, toolCalls, staged, reply, rawAnswer: text, promptTokens, turns, ms: Date.now() - started };
}

// The GGUF file llama-server loaded, so reports from different models can't be mixed up.
async function loadedModel(): Promise<string> {
  const props = await (await fetch(`${args.url}/props`)).json();
  const path: string = props.model_path ?? props.model_alias ?? 'unknown';
  return path.split('/').at(-1)!;
}

async function main() {
  let model: string;
  try {
    await fetch(`${args.url}/health`);
    model = await loadedModel();
  } catch {
    console.error(`llama-server is not reachable at ${args.url}. See evals/README.md.`);
    process.exit(1);
  }
  const thinking = args.thinking ? 'on' : 'on retries only';
  const settings = `${model}, thinking ${thinking}${describePenalties(penalties)}${args['strip-think'] ? ', strip think' : ''}${args['no-think-after-stage'] ? ', no think after stage' : ''}`;

  console.log(`Running ${cases.length} cases, ${runs} times each, against ${args.url}`);
  console.log(`Model: ${settings}`);
  console.log('A case passes a run only if every check passes. Failed runs list what the model did and what went wrong.\n');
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
    const maxTokens = Math.max(...results.map((r) => r.promptTokens));

    const mark = ok === runs ? '✓ PASS ' : ok === 0 ? '✗ FAIL ' : '~ FLAKY';
    const avgSeconds = results.reduce((sum, res) => sum + res.ms, 0) / runs / 1000;
    const avgTurns = results.reduce((sum, res) => sum + res.turns, 0) / runs;
    console.log(`${mark} ${c.feature}/${c.category}  ${c.id}: ${ok} of ${runs} runs passed (avg ${avgSeconds.toFixed(1)} s, ${avgTurns.toFixed(1)} turns per run)`);
    results.forEach((res, r) => res.warnings.forEach((w) => console.log(`    ⚠ run ${r + 1}: ${w}`)));
    if (ok < runs) {
      console.log(`    user: "${c.input}"`);
      results.forEach((res, r) => {
        if (res.pass) return;
        const tools = res.toolCalls.length ? res.toolCalls.map(describeToolCall).join(' → ') : res.toolsCalled.join(' → ') || 'no tools called';
        console.log(`    run ${r + 1}`);
        console.log(`      tools: ${tools}`);
        for (const ch of res.checks.filter((ch) => !ch.pass)) console.log(`      ✗ ${ch.why}`);
        if (res.reply) console.log(`      reply: "${short(res.reply)}"`);
      });
    }
    report.push({ ...c, inputExpectHash: inputExpectHash(c), placementHash: placementHash(c), passRate: ok / runs, maxPromptTokens: maxTokens, results });
  }

  const pct = tally.total ? `${Math.round((100 * tally.passed) / tally.total)}%` : '-';
  const line = (label: string, value: string) => console.log(`  ${label.padEnd(34)} ${value}`);
  console.log('\nSummary');
  line('Model:', settings);
  line('Score:', `${tally.passed} of ${tally.total} runs passed (${pct})`);
  const allResults = report.flatMap((c) => c.results);
  line('Runs with a name warning:', `${allResults.filter((res) => res.warnings.length).length}`);
  line('Time per run (average, desktop):', `${(times.reduce((a, b) => a + b, 0) / Math.max(1, times.length) / 1000).toFixed(1)} s`);
  line('Turns per run (average):', `${(allResults.reduce((a, res) => a + res.turns, 0) / Math.max(1, allResults.length)).toFixed(1)}`);
  line('Time per run (median, desktop):', `${(median(times) / 1000).toFixed(1)} s`);
  line('Prompt:', `~${Math.max(0, ...report.map((r) => r.maxPromptTokens))} tokens (system prompt + tools)`);

  const file = join(dir, `movements-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(file, JSON.stringify({ model, thinking: args.thinking, thinkOnRetry: true, sampling: { ...SAMPLING, ...penalties }, stripThink: args['strip-think'], thinkAfterStage: !args['no-think-after-stage'], today: suite.today, runs, tally, medianMs: median(times), cases: report }, null, 2));
  line('Full report (every reply and tool call):', file);

  console.log(`\n${formatScoreTable(scoreRows(report))}`);
}

main();
