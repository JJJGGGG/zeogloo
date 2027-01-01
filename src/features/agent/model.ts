import type { Language } from '@/domain/language';
import { parseAmount } from '@/domain/money';
import { type CardState, MovementFieldsSchema, newCardState, type NewMovement } from '@/features/movements/model';

import type { SaidNumber } from './amount-words';

// The voice agent's pure parts: types, the router's and the expense agent's prompts, grammars and answers, and
// the record screen's history. No React, I/O or native imports, so it also runs in the desktop evals.

export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** One answer from the model to these messages, bound by a GBNF grammar. */
export type AskLLM = (messages: Message[], grammar: string) => Promise<{ text: string }>;

/** The messages of one call: nothing is carried between calls. */
export function startMessages(systemPrompt: string, userPrompt: string): Message[] {
  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];
}

// `category` is '' until the user picks one in the ConfirmationCard.
export type DraftValues = NewMovement;

// ---- The router: says whether a message is an expense.

export type Route = 'expense' | 'other';

// A country's own name, apart so a country setting can fill it later. The examples aren't covered.
const TRANSPORT_CARD = 'bip';

// The examples are in Spanish for both app languages. Never copy eval case sentences here.
export const ROUTER_PROMPT = `Sort each message into one of the categories. Answer with a reason of a few words, then the category.

The categories are: expense / other.

expense:
- The user spent, paid or lost money, or had money stolen or charged.
- The user asks to record an expense, even with no item or price.
- What something cost the user, told in the past tense, is money already spent, even if they don't say they paid.
- No indirect spending: if something happened that might make the user pay later, but they haven't mentioned spending or losing any money, choose other.
- Money put where it can't be taken back out, such as a transport card (the ${TRANSPORT_CARD}), phone credit or a gift card, is also an expense.

Examples of expense:
- 'me compré un jarabe por seis mil'
Reason: the user bought something
Category: expense
- 'el estacionamiento costó cuatro mil'
Reason: the user already paid what it cost
Category: expense
- 'me salió tres mil el taxi con mi primo'
Reason: the user paid that much for the taxi
Category: expense
- 'de los diez mil que traía, dejé tres mil en el almacén'
Reason: the user left part of their money at a shop
Category: expense
- 'puse cinco mil para el regalo de la oficina'
Reason: the user gave money for something
Category: expense
- 'le metí ocho mil de saldo a la tarjeta del metro'
Reason: the user can't take that money back out
Category: expense
- 'anótame un gasto'
Reason: the user asks to record one, details can come later
Category: expense

other: every other message, including:
- income
- saving money
- planned purchases
- repeating expenses
- changing or deleting a record
- questions about their money
- prices or numbers when nothing was paid
- greetings, noise and anything else

Examples of other:
- 'se me rompió la pantalla del celular'
Reason: the user may pay later, but hasn't yet
Category: other
- 'se me perdió el paraguas'
Reason: the user lost a thing, not money
Category: other
- 'mi tía me mandó un pastel'
Reason: the user received it and paid nothing
Category: other
- 'la mesa pesa cuarenta kilos'
Reason: the user gives a weight, not money
Category: other
- 'el libro cuesta doce mil en la librería'
Reason: the user saw a price and paid nothing
Category: other
- 'quiero juntar plata para un computador'
Reason: the user wants to keep money, not spend it
Category: other
- 'borra lo último que anoté'
Reason: the user asks about a record, not new spending
Category: other`;

/** A short reason and then the category: the reason gives the small model room to think. */
export const ROUTER_GRAMMAR = `root ::= "Reason: " [^\\n]{1,120} "\\nCategory: " ("expense" | "other")`;

/** The category the router's answer ends with, or null when it holds none. */
export function parseRoute(text: string): Route | null {
  const match = /(?:^|\nCategory: )(expense|other)$/.exec(text.trim());
  return (match?.[1] as Route | undefined) ?? null;
}

// ---- The expense agent: fills the amount and the name of one expense.

// Never copy eval case sentences here either.
export const EXPENSE_PROMPT = `The user reported money that is gone. Fill in how much and what for. Answer with a reason that says how much and what for, then the amount and the name.
- amount: the money they spent, gave, lost or had stolen, or the price of what they ordered, as written in the message. Leave it empty if they don't say how much. A count of things, or money they had or have left, doesn't count.
- name: what it went on or who got it, short, in their words. Leave it empty if they don't say.

Examples:
'anota seis mil del jarabe'
Reason: spent seis mil on a jarabe
amount: seis mil
name: Jarabe
'de los diez mil que traía, dejé tres mil en el almacén'
Reason: spent tres mil at the almacén, diez mil is what they had
amount: tres mil
name: Almacén
'compré dos lápices por mil doscientos'
Reason: spent mil doscientos on lápices, dos is how many
amount: mil doscientos
name: Lápices
'compré una linterna por dos mil y me sobraron ocho mil'
Reason: spent dos mil on a linterna, ocho mil is what they have left
amount: dos mil
name: Linterna
'le di dos mil a un músico en la calle'
Reason: gave dos mil to a músico en la calle
amount: dos mil
name: Músico en la calle
'se me cayeron cinco mil en la micro'
Reason: lost cinco mil on the micro
amount: cinco mil
name: Caída en micro`;

/**
 * A short reason first, as in the router, then the amount, which can only be one of the numbers in the message,
 * as written there, or empty.
 */
export function expenseGrammar(said: SaidNumber[]): string {
  const amounts = [...new Set(said.map((number) => number.text))].map((text) => JSON.stringify(` ${text}`));
  return [
    'root ::= "Reason: " [^\\n]{1,120} "\\namount:" amount "\\nname:" name',
    `amount ::= ${[...amounts, '""'].join(' | ')}`,
    'name ::= (" " [^\\n]{1,40})?',
  ].join('\n');
}

// Words that don't show whether a name was said.
const FILLER_WORDS = new Set(['a', 'al', 'con', 'de', 'del', 'el', 'en', 'la', 'las', 'los', 'para', 'por', 'un', 'una', 'y', 'an', 'at', 'for', 'of', 'on', 'the', 'to']);

function contentWords(text: string): string[] {
  const plain = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return (plain.match(/[a-z0-9]+/g) ?? []).filter((word) => !FILLER_WORDS.has(word));
}

// The Levenshtein distance: how many letters to add, drop or change to turn one word into the other.
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const change = a[i - 1] === b[j - 1] ? 0 : 1;
      current.push(Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + change));
    }
    previous = current;
  }
  return previous[b.length]!;
}

// Two words are forms of one when the distance is at most this share of the longer word.
const MAX_WORD_DISTANCE = 0.5;

function isSameWord(a: string, b: string): boolean {
  return editDistance(a, b) / Math.max(a.length, b.length) <= MAX_WORD_DISTANCE;
}

// Only a name with none of its words in the message is taken as made up: a model names "arreglo de techo" from "arreglar el techo".
function wasSaid(name: string, message: string): boolean {
  const said = contentWords(message);
  const words = contentWords(name);
  return words.length === 0 || words.some((word) => said.some((other) => isSameWord(word, other)));
}

// A name too short for a movement, or with none of its words in the message (a small model copies the
// examples), is left for the user to fill in.
function usableName(name: string, message: string): string {
  return MovementFieldsSchema.shape.name.safeParse(name).success && wasSaid(name, message) ? name : '';
}

// A number too long to hold exactly, or 0, is no amount.
function usableAmount(value: number | undefined): number {
  const amount = parseAmount(String(value));
  return amount.ok ? amount.value : 0;
}

type ExpenseContext = { message: string; said: SaidNumber[]; date: string };

/** The draft to review from the expense agent's answer; what it didn't give stays empty. */
export function draftFromAnswer(answer: string, { message, said, date }: ExpenseContext): DraftValues {
  const [, amount = '', name = ''] = /(?:^|\n)amount:(.*)\nname:(.*)$/.exec(answer.trim()) ?? [];
  return {
    name: usableName(name.trim(), message),
    amount: usableAmount(said.find((number) => number.text === amount.trim())?.value),
    type: 'expense',
    category: '',
    date,
  };
}

// The reply to a message the router says is not an expense.
export const OTHER_REPLY: Record<Language, string> = {
  es: 'No te puedo ayudar con eso.',
  en: "I can't help you with that.",
};

// The chat reply when a draft is staged.
export const STAGED_REPLY: Record<Language, string> = {
  es: 'Revisa el gasto y confírmalo.',
  en: 'Review the expense and confirm it.',
};

/** What the voice screen is doing; `listening` comes from the recorder, the rest from the agent. */
export type AgentPhase = 'idle' | 'listening' | 'transcribing' | 'processing' | 'error';

export type Draft = {
  // Unique in the history, so each card is saved, discarded and rendered on its own.
  id: number;
  status: 'review' | 'saving' | 'saved' | 'discarded';
  values: DraftValues;
  card: CardState;
};

/** The record screen's history, in the order shown: each card stays after the reply to the message that created it. */
export type ChatItem = { kind: 'message'; message: Message } | { kind: 'draft'; draft: Draft };

export function withMessage(chat: ChatItem[], message: Message): ChatItem[] {
  return [...chat, { kind: 'message', message }];
}

/** The history with a new draft to review at the end. */
export function withNewDraft(chat: ChatItem[], values: DraftValues): ChatItem[] {
  const id = chat.filter((item) => item.kind === 'draft').length + 1;
  return [...chat, { kind: 'draft', draft: { id, status: 'review', values, card: newCardState(values) } }];
}

/** The history with one draft changed and everything else where it was. */
export function withChangedDraft(chat: ChatItem[], id: number, change: (draft: Draft) => Draft): ChatItem[] {
  return chat.map((item) => (item.kind === 'draft' && item.draft.id === id ? { kind: 'draft', draft: change(item.draft) } : item));
}

/** While a draft is open, the agent input stays locked (see project-decisions.md). */
export function hasOpenDraft(chat: ChatItem[]): boolean {
  return chat.some((item) => item.kind === 'draft' && (item.draft.status === 'review' || item.draft.status === 'saving'));
}

/** The confirmed draft while its save runs; the agent input stays locked. */
export function savingDraft(draft: Draft): Draft {
  return { ...draft, status: 'saving' };
}

/** The draft once saved, holding the values as stored. */
export function savedDraft(draft: Draft, values: DraftValues): Draft {
  return { ...draft, status: 'saved', values };
}

/** The draft after a failed save, open again so the user can fix it. */
export function reopenedDraft(draft: Draft): Draft {
  return { ...draft, status: 'review' };
}

/** The draft with its card changed. */
export function withCard(draft: Draft, change: (card: CardState) => CardState): Draft {
  return { ...draft, card: change(draft.card) };
}

/** The draft the user dismissed without saving. */
export function discardedDraft(draft: Draft): Draft {
  return { ...draft, status: 'discarded' };
}
