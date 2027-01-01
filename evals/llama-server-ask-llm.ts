import type { AskLLM, Message, ToolDefinition } from '@/features/agent/model';
import { type OnDelta, readStreamedMessage } from './llama-stream';

// askLLM backed by llama.cpp's `llama-server --jinja`. llama.rn wraps the same llama.cpp
// chat-template + tool-call parser, so the model sees the same prompt as on the phone.
// Keep the sampling settings in sync with COMPLETION_SETTINGS in src/utils/llama/llama-language-model.ts.
export const SAMPLING = {
  temperature: 0.2,
  repeat_penalty: 1.05,
  frequency_penalty: 0.25,
  presence_penalty: 0.2,
};

// The three repetition penalties, which the eval can override per run (`--repeat-penalty` and the like).
export type Penalties = Pick<typeof SAMPLING, 'repeat_penalty' | 'frequency_penalty' | 'presence_penalty'>;

type PenaltyFlags = { repeat?: string; frequency?: string; presence?: string };

// The penalties a run changes, from its raw flag values; the rest keep the phone's values.
export function parsePenaltyFlags({ repeat, frequency, presence }: PenaltyFlags): Partial<Penalties> {
  const flags = [
    ['repeat-penalty', 'repeat_penalty', repeat],
    ['frequency-penalty', 'frequency_penalty', frequency],
    ['presence-penalty', 'presence_penalty', presence],
  ] as const;
  const overrides: Partial<Penalties> = {};
  for (const [flag, key, raw] of flags) {
    if (raw === undefined) continue;
    const value = Number(raw);
    if (raw.trim() === '' || !Number.isFinite(value)) throw new Error(`--${flag} needs a number, got "${raw}"`);
    overrides[key] = value;
  }
  return overrides;
}

/** ", repeat_penalty 1, ..." for the changed penalties; empty when none changed. */
export function describePenalties(penalties: Partial<Penalties>): string {
  return Object.entries(penalties)
    .map(([key, value]) => `, ${key} ${value}`)
    .join('');
}

export type AskOptions = {
  seed?: number;
  thinking?: boolean;
  // `required` makes the model call a tool. The app leaves it to the model (`auto`).
  toolChoice?: 'auto' | 'required';
  // Eval-only experiment: a GBNF grammar the answer must match, sent in place of the tools.
  grammar?: string;
  // Eval-only experiment: values that replace the phone's penalties for this run.
  penalties?: Partial<Penalties>;
  // Eval-only experiments (Phase 7, thinking on Qwen3); the phone does neither.
  // `stripThink`: drop earlier steps' <think> blocks from the history before sending.
  stripThink?: boolean;
  // `thinkAfterStage: false`: no thinking on the step right after addNewExpense staged a draft.
  thinkAfterStage?: boolean;
  // Watching a run live: the answer is streamed and each piece handed on. The result is the same.
  onDelta?: OnDelta;
  // The history as this request sends it, after any stripping.
  onSend?: (messages: Message[]) => void;
};

// Keep in sync with NO_PENALTIES in src/utils/llama/llama-language-model.ts.
const NO_PENALTIES: Penalties = { repeat_penalty: 1, frequency_penalty: 0, presence_penalty: 0 };

const THINK_BLOCK = /<think>[\s\S]*?<\/think>\s*/g;

function stagedLastStep(messages: Message[]): boolean {
  const last = messages[messages.length - 1];
  return last?.role === 'tool' && typeof last.content === 'string' && last.content.includes('pending_user_confirmation');
}

// `thinking`, or the agent asking for it on one call, goes to the chat template as `enable_thinking`,
// which is sent as false too, so a thinking model never thinks unless asked. The phone's thinking budget can't be sent per
// request: llama-server takes it as a server flag (`--reasoning-budget`, see evals/README.md).
export function llamaServerAskLLM(baseUrl: string, { seed, thinking = false, penalties = {}, stripThink = false, thinkAfterStage = true, toolChoice = 'auto', grammar, onDelta, onSend }: AskOptions = {}): AskLLM {
  return async (messages: Message[], tools: readonly ToolDefinition[], _onToken, options) => {
    const sent = stripThink
      ? messages.map((m) => (m.role === 'assistant' && typeof m.content === 'string' ? { ...m, content: m.content.replace(THINK_BLOCK, '') } : m))
      : messages;
    onSend?.(sent);
    const bound = options?.grammar ?? grammar;
    const enableThinking = options?.thinking || (thinking && (thinkAfterStage || !stagedLastStep(messages)));
    const res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: sent.map(toOpenAIMessage),
        ...(bound ? { grammar: bound } : { tools, tool_choice: toolChoice }),
        seed,
        chat_template_kwargs: { enable_thinking: enableThinking },
        ...SAMPLING,
        // As on the phone, a grammar-bound answer has no penalties; a run's own flags still win.
        ...(bound ? NO_PENALTIES : {}),
        ...penalties,
        stream: onDelta !== undefined,
      }),
    });
    if (!res.ok) throw new Error(`llama-server ${res.status}: ${await res.text()}`);

    const msg = onDelta ? await readStreamedMessage(res.body!, onDelta) : ((await res.json()).choices?.[0]?.message ?? {});
    const reasoning = msg.reasoning_content ? `<think>${msg.reasoning_content}</think>` : '';
    return {
      text: `${reasoning}${msg.content ?? ''}`,
      tool_calls: msg.tool_calls?.map((c: any) => ({
        id: c.id,
        type: 'function',
        function: { name: c.function.name, arguments: c.function.arguments },
      })),
    } as any;
  };
}

// The OpenAI API wants tool-call arguments as a JSON string.
function toOpenAIMessage(m: Message) {
  if (!m.tool_calls?.length) return m;
  return {
    ...m,
    tool_calls: m.tool_calls.map((c) => ({
      ...c,
      function: {
        name: c.function.name,
        arguments: typeof c.function.arguments === 'string' ? c.function.arguments : JSON.stringify(c.function.arguments),
      },
    })),
  };
}

/** The GGUF file llama-server loaded, so reports from different models can't be mixed up. */
export async function loadedModel(baseUrl: string): Promise<string> {
  const props = await (await fetch(`${baseUrl}/props`)).json();
  const path: string = props.model_path ?? props.model_alias ?? 'unknown';
  return path.split('/').at(-1)!;
}
