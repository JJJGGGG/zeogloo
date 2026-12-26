import type { Language } from '@/domain/language';
import { type AmountResult, parseAmount } from '@/domain/money';
import { type CardState, MovementFieldsSchema, newCardState, type NewMovement } from '@/features/movements/model';

import { amountFromWords } from './amount-words';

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

/** One chat completion: the history and tool schemas in, the model's turn out. */
export type AskLLM = (
  messages: Message[],
  tools: readonly ToolDefinition[],
  onToken?: (token: StreamedToken) => void,
) => Promise<ModelReply>;

export interface AgentDefinition<T extends readonly ToolDefinition[]> {
  systemPrompt: string;
  tools: T;
  toolFunctions: ToolFunctions<T>;
  maxTurns?: number;
}

export const DEFAULT_MAX_TURNS = 5;

// Thrown by a tool function to report a failure the model should see as is
// (e.g. a JSON list of invalid fields), without the generic wrapper.
export class ToolError extends Error {}

/** One answered tool call. `failed` results go back to the model so it can retry. */
export type ToolResult = { callId: string; name: string; content: string; failed: boolean };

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

const REPLY_LANGUAGE: Record<Language, string> = { es: 'Spanish', en: 'English' };

// The chat reply when a draft is staged (addNewExpense ends the run, see end_in_tool_use).
export const STAGED_REPLY: Record<Language, string> = {
  es: 'Revisa el gasto y confírmalo.',
  en: 'Review the expense and confirm it.',
};

// Localized example phrasings; the instructions and reasoning stay in English.
// Never copy eval case sentences here, so the eval keeps measuring generalization.
const ADD_EXPENSE_EXAMPLES: Record<Language, string> = {
  es: `'me compré un jarabe para la tos por seis mil novecientos noventa' → {name:'Jarabe para la tos',amount:'seis mil novecientos noventa'} (bought something with a price, so call); 'la reparación de la moto me salió cuatrocientos setenta y cinco mil' → {name:'Reparación moto',amount:'cuatrocientos setenta y cinco mil'} (paid for a repair, so call); 'pagué el curso, ciento cuarenta y nueve mil novecientos noventa' → {name:'Curso',amount:'ciento cuarenta y nueve mil novecientos noventa'} (a payment, so call); 'fueron mil doscientas personas al teatro' → no call, one short reply (a count of people, not a price, so don't call); 'pagué el internet' → {name:'Internet'} (a payment with no price: still call, leave amount out)`,
  en: `'got cough syrup for six thousand nine hundred ninety' → {name:'Cough syrup',amount:'six thousand nine hundred ninety'} (bought something with a price, so call); 'the motorcycle repair cost me four hundred seventy-five thousand' → {name:'Motorcycle repair',amount:'four hundred seventy-five thousand'} (paid for a repair, so call); 'paid for the course, one hundred forty-nine thousand nine hundred ninety' → {name:'Course',amount:'one hundred forty-nine thousand nine hundred ninety'} (a payment, so call); 'twelve hundred people went to the theater' → no call, one short reply (a count of people, not a price, so don't call); 'paid the internet bill' → {name:'Internet'} (a payment with no price: still call, leave amount out)`,
};

export function buildMovementsSystemPrompt(language: Language): string {
  return `You record the user's expenses. Always answer in ${REPLY_LANGUAGE[language]}. Call tools inside <tool_call> tags. If the message is not an expense, reply in one short sentence without calling a tool.`;
}

export function buildMovementsAgentTools(language: Language) {
  return [
    {
      type: 'function',
      end_in_tool_use: true,
      function: {
        name: 'addNewExpense',
        description: `Shows the user an expense draft to confirm; does not save. Call it when the user wants to record an expense, says they paid, bought or spent something, or says what it cost them, with what they said, even if the price is missing. Not for income or questions. On success the user sees the draft, with any missing name or amount left empty for the user to fill in; otherwise it returns status error with the invalid fields. Examples: ${ADD_EXPENSE_EXAMPLES[language]}`,
        parameters: {
          type: 'object',
          properties: {
            name: { type: "string", description: "What was bought or where, as the user said it. E.g. 'Pan'." },
            amount: { type: "string", description: "Positive pesos in words, exactly as the user said them; leave it out if they said none. E.g. 'cuatro mil quinientos'." },
          }
        }
      }
    },
  ] as const;
}

// Dots grouping every three digits are thousands separators ("4.500"); any other dot is a decimal point.
const THOUSANDS_DOTS = /^\d{1,3}(\.\d{3})+$/;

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
  const unsigned = value.trim().replace(/^-/, '').replace(/^\$\s*/, '');
  const digits = parseAmount(THOUSANDS_DOTS.test(unsigned) ? unsigned.replace(/\./g, '') : unsigned);
  if (digits.ok || digits.error !== 'invalid') return digits;
  return parseSpokenAmount(unsigned, language) ?? digits;
}

// The digits parse failed, so the text may be number words; undefined when it isn't.
function parseSpokenAmount(text: string, language: Language): AmountResult | undefined {
  const spoken = amountFromWords(text, language);
  return spoken === undefined ? undefined : parseAmount(String(spoken));
}

// Sent with every addNewExpense error: the model gets one more turn, and this says what to do with it.
export const FIX_AND_RETRY_STEP = 'Fix it and do it again.';

type Read<T> = { value: T } | { error: string };

// A name the model left out is empty, for the user to fill in; one it sent that is too short is an error.
function readName(raw: unknown): Read<string> {
  if (raw == null) return { value: '' };
  const name = typeof raw === 'string' ? raw.trim() : raw;
  if (name === '') return { value: '' };
  if (MovementFieldsSchema.shape.name.safeParse(name).success) return { value: name as string };
  return { error: `must be 2+ characters, got ${JSON.stringify(raw)}` };
}

// An amount the model left out, or sent as 0, is empty (0), for the user to fill in; one that isn't a number is an error.
function readAmount(raw: unknown, language: Language): Read<number> {
  const amount = normalizeModelAmount(raw, language);
  if (amount.ok) return { value: amount.value };
  if (amount.error === 'invalid') return { error: `must be a number, got ${JSON.stringify(raw)}` };
  return { value: 0 };
}

// One short error per invalid field, with what to do about it.
function invalidDraft(name: Read<string>, amount: Read<number>): ToolError {
  const errors = { ...('error' in name && { name: name.error }), ...('error' in amount && { amount: amount.error }) };
  return new ToolError(JSON.stringify({ status: 'error', errors, next: FIX_AND_RETRY_STEP }));
}

export interface MovementsToolDeps {
  // Shows the draft to the user for confirmation. Must never write to the DB.
  stageDraft: (values: DraftValues) => void;
  getToday: () => string;
  language: Language;
}

export function createMovementsToolFunctions({ stageDraft, getToday, language }: MovementsToolDeps) {
  return {
    // Stages a draft for the user to review; nothing is written until confirmDraft().
    // The date is today and the category is left for the user; both are set in the card.
    "addNewExpense": async (params: any) => {
      const name = readName(params?.name);
      const amount = readAmount(params?.amount, language);
      if ('error' in name || 'error' in amount) throw invalidDraft(name, amount);

      stageDraft({ name: name.value, amount: amount.value, type: 'expense', category: '', date: getToday() });
      return STAGED_REPLY[language];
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
