import type { Language } from '@/domain/language';
import { type AmountResult, parseAmount } from '@/domain/money';
import { type CardState, MovementFieldsSchema, newCardState, type NewMovement } from '@/features/movements/model';

import { amountFromWords, numbersIn, type SaidNumber } from './amount-words';

// The voice agent's pure parts: types, the movements prompt and tool, and the decisions
// runAgent (service.ts) makes after each model turn. No React, I/O or native imports,
// so it also runs in the desktop evals.

export interface Message {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: {
    id?: string;
    type: 'function';
    function: {
      name: string;
      arguments: string | Record<string, any>;
    };
  }[];
  tool_call_id?: string;
}

export interface JSONSchemaProperty {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array';
  description?: string;
  enum?: string[];
  properties?: Record<string, JSONSchemaProperty>;
}

export interface ToolDefinition {
  type: 'function';
  // When this tool succeeds, the run ends and its output is the reply shown in the chat
  // (no further model step). Not sent to the model.
  end_in_tool_use?: boolean;
  function: {
    name: string;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, JSONSchemaProperty>;
    };
  };
}

type ResolvePropType<P extends JSONSchemaProperty> = 
  P['enum'] extends readonly string[] ? P['enum'][number] :
  P['type'] extends 'string' ? string :
  P['type'] extends 'number' | 'integer' ? number :
  P['type'] extends 'boolean' ? boolean :
  P['type'] extends 'array' ? any[] :
  P['type'] extends 'object' ? (
    P['properties'] extends Record<string, JSONSchemaProperty> 
      ? Simplify<{ [K in keyof P['properties']]: ResolvePropType<P['properties'][K]> }>
      : Record<string, any>
  ) : any;

type Simplify<T> = { [Key in keyof T]: T[Key] } & {};

// Every parameter is optional: the model may leave one out.
type InferParams<Props extends Record<string, JSONSchemaProperty>> = Simplify<{
  [K in keyof Props]?: ResolvePropType<Props[K]>;
}>;

export type ToolFunctions<T extends readonly ToolDefinition[]> = {
  [Tool in T[number] as Tool['function']['name']]: (
    params: InferParams<Tool['function']['parameters']['properties']>
  ) => Promise<string>;
};

/** The part of a streamed token the UI shows (llama.rn's TokenData has more). */
export type StreamedToken = { content?: string };

export type ToolCall = NonNullable<Message['tool_calls']>[number];

/** What a model turn returns: its text and the tools it asked to call. */
export type ModelReply = { text: string; tool_calls?: ToolCall[] };

/**
 * `thinking`: let the model reason before this answer; off when left out.
 * `grammar`: a GBNF grammar the answer must match; the tools are not sent with it, and it blocks thinking.
 */
export type AskLLMOptions = { thinking?: boolean; grammar?: string };

/** One chat completion: the history and tool schemas in, the model's turn out. */
export type AskLLM = (
  messages: Message[],
  tools: readonly ToolDefinition[],
  onToken?: (token: StreamedToken) => void,
  options?: AskLLMOptions,
) => Promise<ModelReply>;

export interface AgentDefinition<T extends readonly ToolDefinition[]> {
  systemPrompt: string;
  tools: T;
  toolFunctions: ToolFunctions<T>;
  maxTurns?: number;
}

export const DEFAULT_MAX_TURNS = 5;

/** A retry asked for one wrong argument, which the model doesn't see again. */
export type Retry = {
  argument: string;
  // Ends the run without the argument, when the model never calls the tool again; returns the reply.
  giveUp: () => string;
};

// Thrown by a tool function to report a failure the model should see as is
// (e.g. a JSON list of invalid fields), without the generic wrapper.
export class ToolError extends Error {
  constructor(message: string, readonly retry?: Retry) {
    super(message);
  }
}

/** One answered tool call. `failed` results go back to the model so it can retry. */
export type ToolResult = { callId: string; name: string; content: string; failed: boolean; retry?: Retry };

/** Removes model reasoning and raw tool-call markup from what the user sees. */
export function visibleContent(content: string): string {
  return content
    .replace(/<think>[\s\S]*?(<\/think>|$)/g, '')
    .replace(/<tool_call>[\s\S]*?(<\/tool_call>|$)/g, '')
    .trim();
}

// The schemas the model sees: app-only options like end_in_tool_use are left out.
export function toolSchemasForModel(tools: readonly ToolDefinition[]): ToolDefinition[] {
  return tools.map(({ end_in_tool_use: _, ...tool }) => tool);
}

/** The first messages of every run: nothing is carried between runs. */
export function startMessages(systemPrompt: string, userPrompt: string): Message[] {
  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];
}

/**
 * Gives every call an id so its tool result can be matched to it. Turn and position keep
 * ids unique within a run, which is all the history needs.
 */
export function withCallIds(calls: ToolCall[] | undefined, turn: number): ToolCall[] | undefined {
  return calls?.map((call, index) => (call.id ? call : { ...call, id: `call_${call.function.name}_${turn}_${index}` }));
}

function isObjectRecord(value: unknown): value is Record<string, any> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Arguments the model sent as a JSON string; they must hold an object. */
function parseJsonArgs(rawArgs: string): Record<string, any> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawArgs);
  } catch {
    throw new Error(`los argumentos no son JSON válido: ${rawArgs}`);
  }
  if (!isObjectRecord(parsed)) throw new Error(`los argumentos deben ser un objeto JSON: ${rawArgs}`);
  return parsed;
}

/** Tool arguments as an object; throws with a reason the model can act on. */
export function parseToolArgs(rawArgs: unknown): Record<string, any> {
  if (rawArgs == null || rawArgs === '') return {};
  if (isObjectRecord(rawArgs)) return rawArgs;
  if (typeof rawArgs !== 'string') throw new Error(`argumentos de tipo inesperado (${typeof rawArgs})`);
  return parseJsonArgs(rawArgs);
}

/** The tool result sent back when a call fails for a reason other than a ToolError. */
export function toolFailureContent(toolName: string, reason: string): string {
  return `Error al ejecutar la herramienta "${toolName}": ${reason}. Revisa los argumentos e inténtalo de nuevo.`;
}

function callWithout(call: ToolCall, argument: string): ToolCall {
  const { [argument]: _, ...args } = parseToolArgs(call.function.arguments);
  return { ...call, function: { ...call.function, arguments: JSON.stringify(args) } };
}

/**
 * A model turn as it is kept after one of its calls failed: without its text, so neither its
 * reasoning nor a rejected argument is read back. A small model that sees them repeats the mistake.
 */
export function retriedTurn(turn: Message, results: ToolResult[]): Message {
  if (!results.some((r) => r.failed)) return turn;
  // A call without a result was skipped for the retry, and is left out.
  const calls = turn.tool_calls?.flatMap((call) => {
    const result = results.find((r) => r.callId === call.id);
    if (!result) return [];
    return [result.retry ? callWithout(call, result.retry.argument) : call];
  });
  return { ...turn, content: '', tool_calls: calls };
}

export function toolMessage({ callId, content }: ToolResult): Message {
  return { role: 'tool', tool_call_id: callId, content };
}

/**
 * The reply that ends the run after a turn's tool calls: the output of the first
 * end_in_tool_use tool that succeeded, or null to keep looping.
 */
export function endingReply(tools: readonly ToolDefinition[], results: ToolResult[]): string | null {
  const ending = new Set(tools.filter((t) => t.end_in_tool_use).map((t) => t.function.name));
  return results.find((r) => !r.failed && ending.has(r.name))?.content ?? null;
}

export const MAX_TURNS_MESSAGE = 'Se alcanzó el límite de pasos del agente sin obtener una respuesta final.';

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
Reason: bought something
Category: expense
- 'el estacionamiento costó cuatro mil'
Reason: it already cost them, so it was paid
Category: expense
- 'de los diez mil que traía, dejé tres mil en el almacén'
Reason: part of their money stayed at a shop
Category: expense
- 'puse cinco mil para el regalo de la oficina'
Reason: gave money for something
Category: expense
- 'le metí ocho mil de saldo a la tarjeta del metro'
Reason: the money can't be taken back out
Category: expense
- 'anótame un gasto'
Reason: asks to record one, details can come later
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
Reason: may cost money later, none mentioned yet
Category: other
- 'mi tía me mandó un pastel'
Reason: received it, paid nothing
Category: other
- 'la mesa pesa cuarenta kilos'
Reason: the number is a weight, not money
Category: other
- 'el libro cuesta doce mil en la librería'
Reason: a listed price, nothing paid
Category: other
- 'quiero juntar plata para un computador'
Reason: money to keep, not spent
Category: other
- 'borra lo último que anoté'
Reason: about a record, not new spending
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
export const EXPENSE_PROMPT = `The user reported an expense. Fill in how much they paid and what for.
- amount: the price they paid, as written in the message. Leave it empty if there is no price. A count of things, or the money they have left, is not the price.
- name: what they bought or paid, short, in their words. Leave it empty if they don't say.

Examples:
'me compré un jarabe por seis mil'
amount: seis mil
name: Jarabe
'de los diez mil que traía, dejé tres mil en el almacén'
amount: tres mil
name: Almacén
'compré dos cuadernos'
amount:
name: Cuadernos
'pagué la peluquería'
amount:
name: Peluquería
'anótame un gasto'
amount:
name:`;

/** The amount can only be one of the numbers in the message, as written there, or empty. */
export function expenseGrammar(said: SaidNumber[]): string {
  const amounts = [...new Set(said.map((number) => number.text))].map((text) => JSON.stringify(` ${text}`));
  return [
    'root ::= "amount:" amount "\\nname:" name',
    `amount ::= ${[...amounts, '""'].join(' | ')}`,
    'name ::= (" " [^\\n]{1,40})?',
  ].join('\n');
}

// A name too short for a movement, or with none of its words in the message, is left for the user to fill in.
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
  const [, amount = '', name = ''] = /^amount:(.*)\nname:(.*)$/.exec(answer.trim()) ?? [];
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

const REPLY_LANGUAGE: Record<Language, string> = { es: 'Spanish', en: 'English' };

// The chat reply when a draft is staged (addNewExpense ends the run, see end_in_tool_use).
export const STAGED_REPLY: Record<Language, string> = {
  es: 'Revisa el gasto y confírmalo.',
  en: 'Review the expense and confirm it.',
};

// The reply instead when the card has no amount because the one the model sent was rejected.
export const AMOUNT_DROPPED_REPLY: Record<Language, string> = {
  es: `${STAGED_REPLY.es} No pude leer el monto, escríbelo en la tarjeta.`,
  en: `${STAGED_REPLY.en} I couldn't read the amount, enter it on the card.`,
};

export function buildMovementsSystemPrompt(language: Language): string {
  return `You record the user's expenses. Always answer in ${REPLY_LANGUAGE[language]}. Call tools inside <tool_call> tags. If the message is not an expense, reply in one short sentence without calling a tool.`;
}

// Localized example phrasings; the instructions and reasoning stay in English.
// Never copy eval case sentences here, so the eval keeps measuring generalization.
const ADD_EXPENSE_EXAMPLES: Record<Language, string> = {
  es: `'me compré un jarabe para la tos por seis mil novecientos noventa' → {name:'Jarabe para la tos',amount:'seis mil novecientos noventa'} (bought something with a price, so call); 'la reparación de la moto me salió cuatrocientos setenta y cinco mil' → {name:'Reparación moto',amount:'cuatrocientos setenta y cinco mil'} (paid for a repair, so call); 'pagué el curso, ciento cuarenta y nueve mil novecientos noventa' → {name:'Curso',amount:'ciento cuarenta y nueve mil novecientos noventa'} (a payment, so call); 'fueron mil doscientas personas al teatro' → no call, one short reply (a count of people, not a price, so don't call); 'pagué el internet' → {name:'Internet'} (a payment with no price: still call, leave amount out)`,
  en: `'got cough syrup for six thousand nine hundred ninety' → {name:'Cough syrup',amount:'six thousand nine hundred ninety'} (bought something with a price, so call); 'the motorcycle repair cost me four hundred seventy-five thousand' → {name:'Motorcycle repair',amount:'four hundred seventy-five thousand'} (paid for a repair, so call); 'paid for the course, one hundred forty-nine thousand nine hundred ninety' → {name:'Course',amount:'one hundred forty-nine thousand nine hundred ninety'} (a payment, so call); 'twelve hundred people went to the theater' → no call, one short reply (a count of people, not a price, so don't call); 'paid the internet bill' → {name:'Internet'} (a payment with no price: still call, leave amount out)`,
};

export function buildMovementsAgentTools(language: Language) {
  return [
    {
      type: 'function',
      end_in_tool_use: true,
      function: {
        name: 'addNewExpense',
        description: `Shows the user an expense draft to confirm; does not save. Call it when the user wants to record an expense, says they paid, bought or spent something, or says what it cost them, with what they said, even if the price is missing. Not for income or questions. On success the user sees the draft, with any missing name or amount left empty for the user to fill in; otherwise it returns status error saying what to fix. Examples: ${ADD_EXPENSE_EXAMPLES[language]}`,
        parameters: {
          type: 'object',
          properties: {
            name: { type: "string", description: "What was bought or where, as the user said it. E.g. 'Pan'." },
            amount: { type: "string", description: "Positive pesos, copied exactly as the user wrote them, in digits or words; leave it out if they said none. E.g. 'cuatro mil quinientos'." },
          }
        }
      }
    },
  ] as const;
}

// Dots grouping every three digits are thousands separators ("4.500"); any other dot is a decimal point.
const THOUSANDS_DOTS = /^\d{1,3}(\.\d{3})+$/;
// Digits with separators are never number words: the word reader would take "2350.00" as 2350.
const DIGITS_AND_SEPARATORS = /^[\d.,]+$/;
const TRAILING_CURRENCY = /\s+((de|en)\s+)?pesos?$/i;

/**
 * Reads the amount the model sent, which may be a number, text like "$ 4.500" or "-4500", or number words
 * ("ochocientos mil"), as whole pesos. The sign is dropped (the movement type says whether it's an expense);
 * decimals, other text and 0 are rejected.
 */
export function normalizeModelAmount(value: unknown, language: Language): AmountResult {
  if (value == null) return { ok: false, error: 'empty' };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? parseAmount(String(Math.abs(value))) : { ok: false, error: 'invalid' };
  }
  return typeof value === 'string' ? parseAmountText(value, language) : { ok: false, error: 'invalid' };
}

function parseAmountText(value: string, language: Language): AmountResult {
  const unsigned = value.trim().replace(/^-/, '').replace(/^\$\s*/, '').replace(TRAILING_CURRENCY, '');
  const digits = parseAmount(THOUSANDS_DOTS.test(unsigned) ? unsigned.replace(/\./g, '') : unsigned);
  if (digits.ok || digits.error !== 'invalid' || DIGITS_AND_SEPARATORS.test(unsigned)) return digits;
  return parseSpokenAmount(unsigned, language) ?? digits;
}

// The digits parse failed, so the text may be number words; undefined when it isn't.
function parseSpokenAmount(text: string, language: Language): AmountResult | undefined {
  const spoken = amountFromWords(text, language);
  return spoken === undefined ? undefined : parseAmount(String(spoken));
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

// Sent with a name error: the model gets one more turn, and this says what to do with it.
export const FIX_AND_RETRY_STEP = 'Fix it and do it again.';

// A name the model left out is empty, for the user to fill in, and so is one the user did not say (a small
// model copies the examples). One that is too short is an error.
function readName(raw: unknown, message: string): string {
  if (raw == null) return '';
  const name = typeof raw === 'string' ? raw.trim() : raw;
  if (name === '') return '';
  if (!MovementFieldsSchema.shape.name.safeParse(name).success) {
    throw new ToolError(JSON.stringify({ status: 'error', errors: { name: `must be 2+ characters, got ${JSON.stringify(raw)}` }, next: FIX_AND_RETRY_STEP }));
  }
  return wasSaid(name as string, message) ? (name as string) : '';
}

// The amount is kept only when it is a number the user said, else it is empty (0): a small model drops or
// invents words.
function readAmount(raw: unknown, language: Language, said: SaidNumber[]): number {
  const amount = normalizeModelAmount(raw, language);
  return amount.ok && said.some((number) => number.value === amount.value) ? amount.value : 0;
}

// Whether the model sent an amount at all: leaving it out, empty or 0 all say there is none.
function sentAnAmount(raw: unknown): boolean {
  return raw != null && !['', '0'].includes(String(raw).trim());
}

// The retry offers the user's numbers in the words the user used: the model is confused by a change
// between digits and words.
function amountError(said: SaidNumber[]): string {
  const offered = said.map((number) => `"${number.text}"`).join(' or ');
  return JSON.stringify({ status: 'error', next: `Call addNewExpense again, replacing amount with ${offered}, or leave amount blank.` });
}

export interface MovementsToolDeps {
  // Shows the draft to the user for confirmation. Must never write to the DB.
  stageDraft: (values: DraftValues) => void;
  getToday: () => string;
  language: Language;
  // What the user said or typed: the name and the amount are checked against it.
  message: string;
}

export function createMovementsToolFunctions({ stageDraft, getToday, language, message }: MovementsToolDeps) {
  const said = numbersIn(message, language);
  // One retry for a wrong amount in each run.
  let rejected = false;

  const stage = (name: string, amount: number): string => {
    stageDraft({ name, amount, type: 'expense', category: '', date: getToday() });
    return rejected && amount === 0 ? AMOUNT_DROPPED_REPLY[language] : STAGED_REPLY[language];
  };

  return {
    // Stages a draft for the user to review; nothing is written until confirmDraft().
    // The date is today and the category is left for the user; both are set in the card.
    "addNewExpense": async (params: any) => {
      const name = readName(params?.name, message);
      const amount = readAmount(params?.amount, language, said);

      // A message with no number has nothing to offer, so its amount is just left empty.
      if (!rejected && amount === 0 && sentAnAmount(params?.amount) && said.length > 0) {
        rejected = true;
        throw new ToolError(amountError(said), { argument: 'amount', giveUp: () => stage(name, 0) });
      }
      return stage(name, amount);
    },
  };
}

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
