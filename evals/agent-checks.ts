import type { DraftValues } from '@/features/agent/model';

// What the eval checks in one run of one case: pure, so the checks have tests of their own.

// The cases keep the fields they had when the agent called a tool, so reports stay comparable: `tool` means
// the message is an expense, and `noTools` that it isn't.
export type Expect = {
  tool?: string;
  amount?: number;
  // The amount the expense agent must fill, the same check as `amount` now that the grammar binds it.
  amountSent?: number;
  // The expense agent should fill no amount: a made-up one fails the run.
  noAmountSent?: boolean;
  // The draft's name should equal one of these (case, accents, spaces and punctuation ignored); anything
  // else only raises a warning.
  nameOneOf?: string[];
  // A draft must be staged, whatever it holds (a missing name or amount stays empty on it).
  staged?: boolean;
  noDraft?: boolean;
  noTools?: boolean;
};

// `name` is a stable id (used in the JSON); `why` explains a failure in plain words.
export type Check = { name: string; pass: boolean; why?: string };

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

const expectsDraft = (e: Expect) => Boolean(e.tool || e.staged) || e.amount !== undefined || e.amountSent !== undefined;

// The amount the draft must hold; 0 is an empty one.
const expectedAmount = (e: Expect) => e.amount ?? e.amountSent ?? (e.noAmountSent ? 0 : undefined);

function draftChecks(e: Expect, staged: DraftValues | undefined): Check[] {
  if (e.noDraft || e.noTools)
    return [{ name: 'no draft', pass: !staged, why: `should not stage anything, but staged ${JSON.stringify(staged)}` }];
  const amount = expectedAmount(e);
  if (!staged) {
    const wanted = amount ? ` (expected amount ${amount})` : '';
    return expectsDraft(e) ? [{ name: 'draft', pass: false, why: `nothing was staged${wanted}` }] : [];
  }
  return amount === undefined ? [] : [{ name: 'amount', pass: staged.amount === amount, why: `amount is ${staged.amount}, expected ${amount}` }];
}

/** Checks one run. `staged` is what this run staged. */
export function checkRun(e: Expect, r: { error?: string; staged?: DraftValues; reply: string }): Check[] {
  return [
    { name: 'finished', pass: !r.error, why: `the run crashed: ${r.error}` },
    ...draftChecks(e, r.staged),
    { name: 'visible reply', pass: r.reply.length > 0, why: 'the reply is empty' },
  ];
}

// Names outside the list only raise warnings: names vary
// too much to fail a run on, and the person reading the results judges them.
export function runWarnings(e: Expect, staged: DraftValues | undefined): string[] {
  const name = staged?.name ?? '';
  if (!e.nameOneOf || !name || e.nameOneOf.some((n) => norm(name) === norm(n))) return [];
  return [`name is "${name}", not one of ${e.nameOneOf.map((n) => `"${n}"`).join(', ')}`];
}
