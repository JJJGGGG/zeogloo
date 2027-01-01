import type { LlamaContext, NativeCompletionResult } from 'llama.rn';
import { runCompletion } from './run-completion';

type ChatContext = Pick<LlamaContext, 'completion' | 'getFormattedChat'>;

// Keep in sync with SAMPLING in evals/llama-server-ask-llm.ts, so the evals measure the phone's settings.
const COMPLETION_SETTINGS = {
  temperature: 0.2,
  // No repetition penalties: the answers copy words and amounts from the message, which they work against.
  penalty_repeat: 1,
  penalty_freq: 0,
  penalty_present: 0,
  // A grammar blocks thinking, and llama.rn turns it on by default.
  enable_thinking: false,
} as const;

/**
 * The agent's language model on llama.rn: one chat completion at a time, since the native
 * context can't run two. The guard lives in this object, so create exactly one per loaded
 * context. Its `ask` matches `LanguageModel` in src/features/agent/service.ts.
 */
export function createLlamaLanguageModel(context: ChatContext) {
  let busy = false;
  return {
    ask: async (messages: readonly object[], grammar: string): Promise<NativeCompletionResult> => {
      if (busy) throw new Error('Agent is being used.');
      busy = true;
      try {
        return await runCompletion(context, messages, grammar, () =>
          context.completion({ messages: messages as any, grammar, ...COMPLETION_SETTINGS }),
        );
      } finally {
        busy = false;
      }
    },
  };
}
