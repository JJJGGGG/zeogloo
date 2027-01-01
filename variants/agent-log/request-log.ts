import type * as Real from '@/utils/llama/request-log';

/** Found by the release-bundle check (`npm run check:release`): it must never be in a normal build. */
export const BUILD_VARIANT_MARKER = '__BUILD_VARIANT_AGENT_LOG__';

/** Agent-log: logs the grammar or the tool definitions, and the full formatted prompt, of each agent call. */
export const logAgentRequest: typeof Real.logAgentRequest = async (context, messages, shape, thinking) => {
  console.log('[agent] answer shape:', shape);
  // A grammar doesn't change the prompt; the tools do.
  const { grammar: _, ...promptOptions } = shape as { grammar?: string };
  const rawPrompt = await context.getFormattedChat(messages as any, null, {
    ...promptOptions,
    enable_thinking: thinking, // llama.rn defaults to true
  });
  console.log('[agent] raw prompt:', rawPrompt);
};
