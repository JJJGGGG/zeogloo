import type { LlamaContext, NativeCompletionResult, TokenData } from 'llama.rn';
import { logAgentRequest } from './request-log';

// See N_CTX in load-llama-model.ts: both limits must fit together.
const THINKING_BUDGET = 1024;

type ChatContext = Pick<LlamaContext, 'completion' | 'getFormattedChat'>;

// Keep in sync with SAMPLING in evals/llama-server-ask-llm.ts, so the evals measure the phone's settings.
const COMPLETION_SETTINGS = {
  tool_choice: 'auto',
  reasoning_format: 'auto',
  thinking_budget_tokens: THINKING_BUDGET,
  thinking_budget_message: "thinking budget exceeded, let's answer now.",
  temperature: 0.2,
  penalty_repeat: 1.05,
  penalty_freq: 0.25,
  penalty_present: 0.2,
} as const;

/**
 * The agent's language model on llama.rn: one chat completion at a time, since the native
 * context can't run two. The guard lives in this object, so create exactly one per loaded
 * context. Its `ask` matches `LanguageModel` in src/features/agent/service.ts.
 */
export function createLlamaLanguageModel(context: ChatContext) {
  let busy = false;
  return {
    ask: async (
      messages: readonly object[],
      tools: readonly object[],
      onToken?: (token: TokenData) => void,
      options?: { thinking: boolean },
    ): Promise<NativeCompletionResult> => {
      if (busy) throw new Error('Agent is being used.');
      busy = true;
      try {
                // Off unless asked: Qwen3.5 2B scored higher and answered faster without it (docs/benchmarks/agent-benchmark.md).
        // The thinking budget in the settings applies when it is on.
        const enable_thinking = options?.thinking ?? false;
        await logAgentRequest(context, messages, tools, enable_thinking);
        const result = await context.completion(
          { messages: messages as any, tools: tools as any, ...COMPLETION_SETTINGS, enable_thinking },
          (data) => onToken?.(data),
        );
        // With thinking on, `text` is the raw output, reasoning included and maybe without its opening tag, so only
        // the parsed answer goes on. llama.rn leaves `content` out when there is none.
        return enable_thinking ? { ...result, text: result.content ?? '' } : result;
      } finally {
        busy = false;
      }
    },
  };
}
