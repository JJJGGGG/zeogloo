// The app's language model on a desktop llama-server, for the evals.
import type { AskLLM } from '@/features/agent/model';
import { type OnDelta, readStreamedText } from './llama-stream';

// Keep in sync with COMPLETION_SETTINGS in src/utils/llama/llama-language-model.ts, so the evals measure the
// phone's settings.
export const SAMPLING = {
  temperature: 0.2,
  repeat_penalty: 1,
  frequency_penalty: 0,
  presence_penalty: 0,
} as const;

// The three repetition penalties, which the eval can override per run (`--repeat-penalty` and the like).
export type Penalties = Record<'repeat_penalty' | 'frequency_penalty' | 'presence_penalty', number>;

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
  // Eval-only experiment: values that replace the phone's penalties for this run.
  penalties?: Partial<Penalties>;
  // Watching a run live: the answer is streamed and each piece handed on. The result is the same.
  onDelta?: OnDelta;
};

export function llamaServerAskLLM(baseUrl: string, { seed, penalties = {}, onDelta }: AskOptions = {}): AskLLM {
  return async (messages, grammar) => {
    const res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages,
        grammar,
        seed,
        // As on the phone: a grammar blocks thinking.
        chat_template_kwargs: { enable_thinking: false },
        ...SAMPLING,
        ...penalties,
        stream: onDelta !== undefined,
      }),
    });
    if (!res.ok) throw new Error(`llama-server ${res.status}: ${await res.text()}`);

    if (onDelta) return { text: await readStreamedText(res.body!, onDelta) };
    return { text: (await res.json()).choices?.[0]?.message?.content ?? '' };
  };
}

/** The GGUF file llama-server loaded, so reports from different models can't be mixed up. */
export async function loadedModel(baseUrl: string): Promise<string> {
  const props = await (await fetch(`${baseUrl}/props`)).json();
  const path: string = props.model_path ?? props.model_alias ?? 'unknown';
  return path.split('/').at(-1)!;
}
