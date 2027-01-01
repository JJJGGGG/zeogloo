import type { LlamaContext, NativeCompletionResult, TokenData } from 'llama.rn';
import { logAgentRequest } from './request-log';

// See N_CTX in load-llama-model.ts: both limits must fit together.
const THINKING_BUDGET = 1024;

type ChatContext = Pick<LlamaContext, 'completion' | 'getFormattedChat'>;

// Keep in sync with SAMPLING in evals/llama-server-ask-llm.ts, so the evals measure the phone's settings.
const COMPLETION_SETTINGS = {
  reasoning_format: 'auto',
  thinking_budget_tokens: THINKING_BUDGET,
  thinking_budget_message: "thinking budget exceeded, let's answer now.",
  temperature: 0.2,
  penalty_repeat: 1.05,
  penalty_freq: 0.25,
  penalty_present: 0.2,
} as const;

// A grammar-bound answer copies words and amounts from the message, which the penalties work against.
const NO_PENALTIES = { penalty_repeat: 1, penalty_freq: 0, penalty_present: 0 } as const;

type AnswerOptions = { thinking?: boolean; grammar?: string };

// A grammar or the tools decide the shape of the answer. A grammar also blocks thinking.
function planAnswer(tools: readonly object[], { thinking = false, grammar }: AnswerOptions = {}) {
  if (grammar) return { shape: { grammar }, penalties: NO_PENALTIES, enable_thinking: false };
  // Off unless asked: Qwen3.5 2B scored higher and answered faster without it (docs/benchmarks/agent-benchmark.md).
  // The thinking budget in the settings applies when it is on.
  return { shape: { tools: tools as any, tool_choice: 'auto' }, penalties: {}, enable_thinking: thinking };
}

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
      options?: AnswerOptions,
    ): Promise<NativeCompletionResult> => {
      if (busy) throw new Error('Agent is being used.');
      busy = true;
      try {
        const { shape, penalties, enable_thinking } = planAnswer(tools, options);
        await logAgentRequest(context, messages, shape, enable_thinking);
        const result = await context.completion(
          { messages: messages as any, ...COMPLETION_SETTINGS, ...shape, ...penalties, enable_thinking },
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
