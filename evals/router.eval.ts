/**
 * Real-model test of routing alone: Qwen is forced to call `route` on each case's message,
 * and only the category it picks is scored. No expense step runs.
 *
 *   npx tsx evals/router.eval.ts [--runs 3] [--only id1,id2] [--url http://127.0.0.1:8080]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { formatScoreTable, median, scoreRows } from './agent-report';
import { llamaServerAskLLM, loadedModel, SAMPLING } from './llama-server-ask-llm';
import { chosenCategory, expectedCategory, ROUTER_PROMPT, ROUTER_TOOLS } from './router';

type Case = { id: string; feature: string; category: string; input: string };

const { values: args } = parseArgs({
  options: {
    runs: { type: 'string', default: '3' },
    only: { type: 'string' },
    url: { type: 'string', default: process.env.LLAMA_SERVER_URL ?? 'http://127.0.0.1:8080' },
  },
});

const suite: { cases: Case[] } = JSON.parse(readFileSync(join(__dirname, 'cases/movements.json'), 'utf8'));
const runs = Number(args.runs);
const only = args.only?.split(',');
const cases = suite.cases.filter((c) => !only || only.includes(c.id));

// The reply is kept whole, so a choice with no category can be diagnosed. A failed request is one failed run.
async function route(input: string, seed: number) {
  const ask = llamaServerAskLLM(args.url!, { seed, toolChoice: 'required' });
  const messages = [
    { role: 'system', content: ROUTER_PROMPT },
    { role: 'user', content: input },
  ] as const;
  const started = Date.now();
  try {
    const reply = await ask([...messages], ROUTER_TOOLS);
    return { chosen: chosenCategory(reply.tool_calls), reply, ms: Date.now() - started };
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
  console.log(`Routing ${cases.length} cases, ${runs} times each, with ${model}\n`);
  const report = [];
  for (const c of cases) {
    const expected = expectedCategory(c.feature);
    const results = [];
    for (let r = 0; r < runs; r++) results.push(await route(c.input, 1000 + r));
    const ok = results.filter((r) => r.chosen === expected).length;
    const chosen = results.map((r) => r.chosen ?? 'no category').join(', ');
    const outcome = ok === runs ? `✓ ${expected}` : `✗ "${c.input}" → ${chosen} (expected ${expected})`;
    console.log(`${report.length + 1}/${cases.length}  ${c.feature}/${c.category}  ${c.id}  ${outcome}`);
    report.push({ ...c, expected, passRate: ok / runs, results });
  }

  const times = report.flatMap((c) => c.results.map((r) => r.ms));
  const dir = join(__dirname, 'results');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `router-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(file, JSON.stringify({ model, sampling: SAMPLING, prompt: ROUTER_PROMPT, tools: ROUTER_TOOLS, runs, cases: report }, null, 2));

  console.log(`\n${formatScoreTable(scoreRows(report))}`);
  console.log(`\nMedian time per choice (desktop): ${median(times)} ms`);
  console.log(`Full report: ${file}`);
}

main();
