import type * as Real from '@/utils/llama/request-log';

/** Found by the release-bundle check (`npm run check:release`): it must never be in a normal build. */
export const BUILD_VARIANT_MARKER = '__BUILD_VARIANT_AGENT_LOG__';

/** Agent-log: logs the tool definitions and the full formatted prompt of each agent call. */
export const logAgentRequest: typeof Real.logAgentRequest = async (context, messages, tools) => {
  console.log('[agent] tools:', tools);
  const rawPrompt = await context.getFormattedChat(messages as any, null, {
    tools,
    tool_choice: 'auto',
    enable_thinking: false, // as in llama-language-model.ts; llama.rn defaults to true
  });
  console.log('[agent] raw prompt:', rawPrompt);
};
