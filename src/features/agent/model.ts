import type { Language } from '@/domain/language';
import { type AmountResult, parseAmount } from '@/domain/money';
import { type MovementFieldErrors, movementFieldErrors, type MovementType, NewMovementSchema } from '@/features/movements/model';
import { ZodError } from 'zod';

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
  required?: string[];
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
      required?: string[];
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

type InferParams<
  Props extends Record<string, JSONSchemaProperty>, 
  RequiredList extends readonly string[] | undefined
> = Simplify<
  {
    [K in keyof Props as K extends (RequiredList extends readonly string[] ? RequiredList[number] : never) ? K : never]: ResolvePropType<Props[K]>;
  } & 
  {
    [K in keyof Props as K extends (RequiredList extends readonly string[] ? RequiredList[number] : never) ? never : K]?: ResolvePropType<Props[K]>;
  }
>;

export type ToolFunctions<T extends readonly ToolDefinition[]> = {
  [Tool in T[number] as Tool['function']['name']]: (
    params: InferParams<
      Tool['function']['parameters']['properties'], 
      Tool['function']['parameters']['required']
    >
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
export type DraftValues = { name: string; amount: number; type: MovementType; category: string; date: string };

const REPLY_LANGUAGE: Record<Language, string> = { es: 'Spanish', en: 'English' };

// The chat reply when a draft is staged (addNewExpense ends the run, see end_in_tool_use).
export const STAGED_REPLY: Record<Language, string> = {
  es: 'Revisa el gasto y confírmalo.',
  en: 'Review the expense and confirm it.',
};

// Localized example phrasings; the instructions and reasons stay in English.
// Never copy eval case sentences here, so the eval keeps measuring generalization.
const ADD_EXPENSE_EXAMPLES: Record<Language, string> = {
  es: `'me compré un jarabe para la tos por 6.990' → {name:'Jarabe para la tos',amount:'6990'} (the dot separates thousands); 'la entrada al museo me salió cuatro mil doscientos' → {name:'Entrada museo',amount:'4200'} (spoken number as digits, every part kept); 'pedí un café en Starbucks por 3500' → {name:'Café Starbucks',amount:'3500'} (the store name is kept); 'anota la bencina' → {name:'Bencina'} → error amount missing (call anyway; the tool reports what's missing)`,
  en: `'got cough syrup for 6,990' → {name:'Cough syrup',amount:'6990'} (the comma separates thousands); 'the museum ticket cost me four thousand two hundred' → {name:'Museum ticket',amount:'4200'} (spoken number as digits, every part kept); 'got a coffee at Starbucks for 3500' → {name:'Coffee Starbucks',amount:'3500'} (the store name is kept); 'log the gas' → {name:'Gas'} → error amount missing (call anyway; the tool reports what's missing)`,
};

export function buildMovementsSystemPrompt(language: Language): string {
  return `You record the user's expenses. Always answer in ${REPLY_LANGUAGE[language]}. Call tools inside <tool_call> tags. When the user reports a spend, call addNewExpense with what they said, even if something is missing. If addNewExpense returns an error you can fix (a format), fix the arguments and call it again; if a value is missing, reply in one short sentence saying what is missing and asking the user to say the whole expense again. If the message is not an expense, reply in one short sentence without calling a tool.`;
}

export function buildMovementsAgentTools(language: Language) {
  return [
    {
      type: 'function',
      end_in_tool_use: true,
      function: {
        name: 'addNewExpense',
        description: `Shows the user an expense draft to confirm; does not save. Call it when the user reports a spend. Not for income or questions. On success the user sees the draft; otherwise it returns status error with the missing or invalid fields. Examples: ${ADD_EXPENSE_EXAMPLES[language]}`,
        parameters: {
          type: 'object',
          properties: {
            name: { type: "string", description: "What was bought or where, as the user said it, 2+ chars. E.g. 'Pan'." },
            amount: { type: "string", description: "Positive pesos as digits. E.g. '4500'." },
          }
        }
      }
    },
  ] as const;
}

// Dots grouping every three digits are thousands separators ("4.500"); any other dot is a decimal point.
const THOUSANDS_DOTS = /^\d{1,3}(\.\d{3})+$/;

/**
 * Reads the amount the model sent, which may be a number or text like "$ 4.500" or "-4500", as whole pesos.
 * The sign is dropped (the movement type says whether it's an expense); decimals, letters and 0 are rejected.
 */
export function normalizeModelAmount(value: unknown): AmountResult {
  if (value == null) return { ok: false, error: 'empty' };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? parseAmount(String(Math.abs(value))) : { ok: false, error: 'invalid' };
  }
  if (typeof value !== 'string') return { ok: false, error: 'invalid' };
  const unsigned = value.trim().replace(/^-/, '').replace(/^\$\s*/, '');
  return parseAmount(THOUSANDS_DOTS.test(unsigned) ? unsigned.replace(/\./g, '') : unsigned);
}

// What each addNewExpense field needs, sent back to the model when it's invalid.
const FIELD_NEEDS: Record<string, string> = {
  name: 'needs 2+ chars',
  amount: 'needs digits',
};

const DraftInputSchema = NewMovementSchema.pick({ name: true, amount: true });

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
      // Set the amount after the spread so the model's raw value never reaches validation;
      // NaN makes validation report the amount.
      const amount = normalizeModelAmount(params?.amount);
      const { data, success, error } = DraftInputSchema.safeParse({
        ...params,
        amount: amount.ok ? amount.value : NaN,
      });

      // A short error per field, so the model can fix the arguments or tell the user.
      if (!success) {
        const errors: Record<string, string> = {};
        for (const issue of error.issues) {
          const field = String(issue.path[0]);
          const given = params?.[field];
          errors[field] = given === undefined ? `missing; ${FIELD_NEEDS[field]}` : `${FIELD_NEEDS[field]}, got ${JSON.stringify(given)}`;
        }
        throw new ToolError(JSON.stringify({ status: 'error', errors }));
      }

      stageDraft({ name: data.name, amount: data.amount, type: 'expense', category: '', date: getToday() });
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

/** What the user has done on an open card, kept with the draft so it outlives the screen. */
export type CardState = {
  form: DraftForm;
  editing: boolean;
  fieldErrors: MovementFieldErrors;
  // Why the last save attempt was refused; the card words it in the current language.
  failure: DraftFailure['reason'] | null;
};

export function newCardState(values: DraftValues): CardState {
  return { form: toDraftForm(values), editing: false, fieldErrors: {}, failure: null };
}

/** The card with one field changed; that field's error no longer applies. */
export function withCardField(card: CardState, field: keyof DraftForm, value: string): CardState {
  return { ...card, form: { ...card.form, [field]: value }, fieldErrors: { ...card.fieldErrors, [field]: undefined } };
}

/** The card after a refused save. Invalid fields open the edit form so they can be fixed. */
export function withSaveFailure(card: CardState, failure: DraftFailure): CardState {
  if (failure.reason === 'saveFailed') return { ...card, failure: failure.reason };
  return { ...card, failure: failure.reason, fieldErrors: failure.fieldErrors, editing: true };
}

/** A failed save is either invalid fields, which the card marks, or anything else, which only gets a generic message. */
export type DraftFailure = { ok: false; reason: 'invalid'; fieldErrors: MovementFieldErrors } | { ok: false; reason: 'saveFailed' };
export type DraftResult = { ok: true } | DraftFailure;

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

/** Why saving failed, for the card: an error code per invalid field, or a failure whose text the user never sees. */
export function draftFailure(err: unknown): DraftFailure {
  if (err instanceof ZodError) return { ok: false, reason: 'invalid', fieldErrors: movementFieldErrors(err) };
  return { ok: false, reason: 'saveFailed' };
}

/** The ConfirmationCard's editable values, as the inputs hold them. */
export type DraftForm = { name: string; amount: string; category: string; date: string };

export function toDraftForm(values: DraftValues): DraftForm {
  return { name: values.name, amount: String(values.amount), category: values.category, date: values.date };
}

/**
 * The edited values to save, or why the edited amount can't be saved, with the other fields' errors
 * so the card marks every invalid field at once.
 */
export type EditedDraft = { ok: true; values: DraftValues } | { ok: false; fieldErrors: MovementFieldErrors };

const EditedFieldsSchema = NewMovementSchema.pick({ name: true, category: true, date: true });

/** What the card saves after the user edited the fields: the staged type with the edited values. */
export function editedDraftValues(values: DraftValues, form: DraftForm): EditedDraft {
  const amount = parseAmount(form.amount);
  if (amount.ok) return { ok: true, values: { ...form, type: values.type, amount: amount.value } };
  const fields = EditedFieldsSchema.safeParse(form);
  return { ok: false, fieldErrors: { ...(fields.success ? {} : movementFieldErrors(fields.error)), amount: amount.error } };
}

/** What the amount field keeps of what was typed or pasted: its digits ("$ 4.500" → "4500"). */
export function amountFieldText(typed: string): string {
  return typed.replace(/\D/g, '');
}

/** What the card saves without the edit form: the staged values plus the category and date picked on the card. */
export function reviewedDraftValues(values: DraftValues, form: DraftForm): DraftValues {
  return { ...values, category: form.category, date: form.date };
}
