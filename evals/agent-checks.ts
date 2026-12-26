import type { Language } from '@/domain/language';
import { type DraftValues, normalizeModelAmount } from '@/features/agent/model';

// What the eval checks in one run of one case: pure, so the checks have tests of their own.

export type Expect = {
  tool?: string;
  amount?: number;
  // The amount the model's last call must send, whatever the tool then did with it.
  amountSent?: number;
  // The model's last call should send no amount (empty or 0 is fine); a made-up one fails the run.
  noAmountSent?: boolean;
  // The name the model sent (or, without a call, the staged one) should equal one of these (case, accents,
  // spaces and punctuation ignored); anything else only raises a warning.
  nameOneOf?: string[];
  // A draft must be staged, whatever it holds (a missing name or amount stays empty on it).
  staged?: boolean;
  noDraft?: boolean;
  noTools?: boolean;
};

// `name` is a stable id (used in the JSON); `why` explains a failure in plain words.
export type Check = { name: string; pass: boolean; why?: string };
export type ToolCall = { name: string; args: unknown; result: string };

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

// The arguments of the model's last tool call: a retry after a rejected call is what counts, not the rejected one.
function lastCallArgs(toolCalls: ToolCall[]): Record<string, unknown> | undefined {
  return toolCalls.at(-1)?.args as Record<string, unknown> | undefined;
}

// The name the model's last call sent, as written ('' when it sent none).
function lastCallName(toolCalls: ToolCall[]): string {
  const value = lastCallArgs(toolCalls)?.name;
  return typeof value === 'string' ? value.trim() : '';
}

// The amount the model's last call sent, read the way the app reads it ("4.500", "$ 4500" or a number).
// Undefined when it sent none, or one the app would reject (empty, 0, decimals, number words, other text).
function sentAmount(toolCalls: ToolCall[], language: Language): number | undefined {
  const result = normalizeModelAmount(lastCallArgs(toolCalls)?.amount, language);
  return result.ok ? result.value : undefined;
}

// The amount the model's last call sent, exactly as sent (undefined when it made no call or sent none).
function rawSentAmount(toolCalls: ToolCall[]): unknown {
  return lastCallArgs(toolCalls)?.amount;
}

// "No amount": absent, null, an empty string or 0. Anything else, even one the app would reject, is an amount.
function isEmptyAmount(raw: unknown): boolean {
  return raw === undefined || raw === null || raw === 0 || (typeof raw === 'string' && ['', '0'].includes(raw.trim()));
}

/** Checks one run. `staged` is what this run staged. */
export function checkRun(e: Expect, r: { error?: string; toolsCalled: string[]; toolCalls: ToolCall[]; staged?: DraftValues; reply: string; language: Language }): Check[] {
  const { staged, reply, toolsCalled } = r;
  const called = toolsCalled.join(', ') || 'no tools';
  const checks: Check[] = [{ name: 'finished', pass: !r.error, why: `the run crashed: ${r.error}` }];

  if (e.tool)
    checks.push({ name: `calls ${e.tool}`, pass: toolsCalled.includes(e.tool), why: `should call ${e.tool}, but called ${called}` });
  if (e.amountSent !== undefined) {
    const sent = sentAmount(r.toolCalls, r.language);
    checks.push({ name: 'amount sent', pass: sent === e.amountSent, why: `the call sent amount ${sent ?? 'none'}, expected ${e.amountSent}` });
  }
  if (e.noAmountSent) {
    const raw = rawSentAmount(r.toolCalls);
    checks.push({ name: 'no amount sent', pass: isEmptyAmount(raw), why: `the call sent amount ${JSON.stringify(raw)}, but the user said none` });
  }
  if (e.noTools) checks.push({ name: 'no tools', pass: toolsCalled.length === 0, why: `should call no tool, but called ${called}` });
  if (e.noDraft)
    checks.push({ name: 'no draft', pass: !staged, why: `should not stage anything, but staged ${JSON.stringify(staged)}` });

  if ((e.amount !== undefined || e.staged) && !staged) {
    const wanted = e.amount !== undefined ? ` (expected amount ${e.amount})` : '';
    checks.push({ name: 'draft', pass: false, why: `nothing was staged${wanted}` });
  } else if (staged && e.amount !== undefined) {
    checks.push({ name: 'amount', pass: staged.amount === e.amount, why: `amount is ${staged.amount}, expected ${e.amount}` });
  }

  // A rejected call the model fixes is fine; any call after the one that staged a draft, a second draft included, is not.
  const stagedAt = r.toolCalls.findIndex((call) => !call.result.startsWith('threw: '));
  if (stagedAt >= 0) {
    const after = r.toolCalls.length - 1 - stagedAt;
    checks.push({
      name: 'stops after the draft',
      pass: after === 0,
      why: `the model made ${after} more tool call${after === 1 ? '' : 's'} after staging a draft`,
    });
  }

  checks.push({ name: 'visible reply', pass: reply.length > 0, why: 'the reply is empty' });
  return checks;
}

// Names outside the list only raise warnings: names vary
// too much to fail a run on, and the person reading the results judges them.
export function runWarnings(e: Expect, r: { toolCalls: ToolCall[]; staged?: DraftValues }): string[] {
  const warnings: string[] = [];
  const name = lastCallName(r.toolCalls) || r.staged?.name || '';
  if (e.nameOneOf && name && !e.nameOneOf.some((n) => norm(name) === norm(n)))
    warnings.push(`name is "${name}", not one of ${e.nameOneOf.map((n) => `"${n}"`).join(', ')}`);
  return warnings;
}
