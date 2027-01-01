/**
 * Real-model test of routing alone: Qwen picks a category for each case's message, and only that
 * choice is scored. No expense step runs. `--answer` says how it answers (see router.ts); by
 * default it is forced to call `route`.
 *
 *   npx tsx evals/router.eval.ts [--runs 3] [--only id1,id2] [--answer tool|word|reason] [--thinking] [--live] [--url http://127.0.0.1:8080]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { formatScoreTable, median, scoreRows } from './agent-report';
import { createLiveLog, type LiveLog } from './live-log';
import { llamaServerAskLLM, loadedModel, SAMPLING } from './llama-server-ask-llm';
import {
  ANSWER_FORMATS,
  type AnswerFormat,
  categoryInText,
  chosenCategory,
  expectedCategory,
  ROUTER_GRAMMARS,
  ROUTER_PENALTIES,
  ROUTER_TOOLS,
  routerPrompt,
} from './router';

type Case = { id: string; feature: string; category: string; input: string };

const { values: args } = parseArgs({
  options: {
    runs: { type: 'string', default: '3' },
    only: { type: 'string' },
    answer: { type: 'string', default: 'tool' },
    live: { type: 'boolean', default: false },
    thinking: { type: 'boolean', default: false },
    url: { type: 'string', default: process.env.LLAMA_SERVER_URL ?? 'http://127.0.0.1:8080' },
  },
});

const suite: { cases: Case[] } = JSON.parse(readFileSync(join(__dirname, 'cases/movements.json'), 'utf8'));
const answer = args.answer as AnswerFormat;
if (!ANSWER_FORMATS.includes(answer)) throw new Error(`--answer is one of ${ANSWER_FORMATS.join(', ')}, got "${args.answer}"`);
const grammar = ROUTER_GRAMMARS[answer];
if (grammar && args.thinking) throw new Error('--thinking only works with --answer tool: a grammar blocks it.');
const prompt = routerPrompt(answer);
const runs = Number(args.runs);
const only = args.only?.split(',');
const cases = suite.cases.filter((c) => !only || only.includes(c.id));

// The reply is kept whole, so a choice with no category can be diagnosed. A failed request is one failed run.
async function route(input: string, seed: number, live?: LiveLog) {
  const ask = llamaServerAskLLM(args.url!, { seed, toolChoice: 'required', thinking: args.thinking, grammar, penalties: ROUTER_PENALTIES, onDelta: live?.delta });
  const messages = [
    { role: 'system', content: prompt },
    { role: 'user', content: input },
  ] as const;
  const started = Date.now();
  try {
    const reply = await ask([...messages], ROUTER_TOOLS);
    const chosen = grammar ? categoryInText(reply.text) : chosenCategory(reply.tool_calls);
    return { chosen, reply, ms: Date.now() - started };
  } catch (err) {
    return { chosen: null, error: err instanceof Error ? err.message : String(err), ms: Date.now() - started };
  }
}

async function main() {
  let model: string;
  try {
    model = await loadedModel(args.url!);
  } catch {
    console.error(`llama-server is not reachable at ${args.url}. See evals/README.md.`);
    process.exit(1);
  }
  console.log(`Routing ${cases.length} cases, ${runs} times each, with ${model}, answer ${answer}, thinking ${args.thinking ? 'on' : 'off'}\n`);
  const dir = join(__dirname, 'results');
  mkdirSync(dir, { recursive: true });
  const live = args.live ? createLiveLog(join(dir, 'router-live.log')) : undefined;
  if (live) console.log(`Watch in another terminal: tail -F ${join(dir, 'router-live.log')}\n`);
  const report = [];
  for (const c of cases) {
    const expected = expectedCategory(c.feature);
    const results = [];
    for (let r = 0; r < runs; r++) {
      live?.start(`${c.feature}/${c.category}  ${c.id}, seed ${1000 + r}`, c.input);
      const result = await route(c.input, 1000 + r, live);
      const failure = `FAIL: ${'error' in result ? result.error : `expected ${expected}`}`;
      live?.line(`${result.chosen === expected ? 'PASS' : failure} (${(result.ms / 1000).toFixed(1)} s)`);
      results.push(result);
    }
    const ok = results.filter((r) => r.chosen === expected).length;
    const chosen = results.map((r) => r.chosen ?? 'no category').join(', ');
    const outcome = ok === runs ? `✓ ${expected}` : `✗ "${c.input}" → ${chosen} (expected ${expected})`;
    console.log(`${report.length + 1}/${cases.length}  ${c.feature}/${c.category}  ${c.id}  ${outcome}`);
    report.push({ ...c, expected, passRate: ok / runs, results });
  }

  const times = report.flatMap((c) => c.results.map((r) => r.ms));
  const file = join(dir, `router-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(file, JSON.stringify({ model, thinking: args.thinking, sampling: { ...SAMPLING, ...ROUTER_PENALTIES }, answer, prompt, grammar, tools: grammar ? undefined : ROUTER_TOOLS, runs, cases: report }, null, 2));

  console.log(`\n${formatScoreTable(scoreRows(report))}`);
  console.log(`\nMedian time per choice (desktop): ${median(times)} ms`);
  console.log(`Full report: ${file}`);
}

main();
