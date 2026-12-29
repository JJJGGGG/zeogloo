import type { Language } from '@/domain/language';
import type { Transcription } from '@/utils/whisper/whisper-speech-to-text';
import {
  type AgentDefinition,
  type AskLLM,
  buildMovementsAgentTools,
  buildMovementsSystemPrompt,
  createMovementsToolFunctions,
  DEFAULT_MAX_TURNS,
  type DraftValues,
  endingReply,
  MAX_TURNS_MESSAGE,
  type Message,
  parseToolArgs,
  startMessages,
  type StreamedToken,
  type ToolCall,
  type ToolDefinition,
  toolFailureContent,
  ToolError,
  type ToolFunctions,
  toolMessage,
  type ToolResult,
  toolSchemasForModel,
  withCallIds,
} from './model';

export interface SpeechToText {
  /** Takes 16 kHz mono 16-bit PCM. */
  transcribe(audio: ArrayBuffer, language: Language): Promise<Transcription>;
}

export interface LanguageModel {
  ask: AskLLM;
}

export interface RunAgentOptions {
  askLLM: AskLLM;
  onToken?: (token: StreamedToken) => void;
}

export interface RunAgentResult {
  text: string;
  // This run's messages only, for debugging. Never re-sent to the model.
  messages: Message[];
}

async function executeTool<T extends readonly ToolDefinition[]>(
  toolFunctions: ToolFunctions<T>,
  toolName: string,
  toolArgs: Record<string, any>,
): Promise<string> {
  if (!(toolName in toolFunctions)) {
    throw new Error(`Tool "${toolName}" is not registered in this agent context.`);
  }
  const fn = toolFunctions[toolName as keyof ToolFunctions<T>] as (...args: any[]) => Promise<string>;
  return await fn(toolArgs);
}

// Never throws: any failure is returned as the tool result so the model sees it.
async function runToolCall<T extends readonly ToolDefinition[]>(toolFunctions: ToolFunctions<T>, call: ToolCall): Promise<ToolResult> {
  const name = call.function.name;
  const callId = call.id!;
  try {
    const content = await executeTool(toolFunctions, name, parseToolArgs(call.function.arguments));
    return { callId, name, content, failed: false };
  } catch (err) {
    if (err instanceof ToolError) return { callId, name, content: err.message, failed: true };
    const reason = err instanceof Error ? err.message : String(err);
    return { callId, name, content: toolFailureContent(name, reason), failed: true };
  }
}

// Answers every call in order, even on failure, so the history never holds an
// unanswered tool call and the model can retry with the error.
async function answerToolCalls<T extends readonly ToolDefinition[]>(toolFunctions: ToolFunctions<T>, calls: ToolCall[]) {
  const results: ToolResult[] = [];
  for (const call of calls) results.push(await runToolCall(toolFunctions, call));
  return results;
}

/**
 * Runs one stateless agent task: a fresh history (system + one user message),
 * looping over tool calls until the model answers without calling tools, or until a
 * tool marked end_in_tool_use succeeds (its output is then the reply).
 */
export async function runAgent<T extends readonly ToolDefinition[]>(
  def: AgentDefinition<T>,
  userPrompt: string,
  { askLLM, onToken }: RunAgentOptions,
): Promise<RunAgentResult> {
  const messages = startMessages(def.systemPrompt, userPrompt);
  const tools = toolSchemasForModel(def.tools);

  for (let turn = 0; turn < (def.maxTurns ?? DEFAULT_MAX_TURNS); turn++) {
    const response = await askLLM(messages, tools, onToken);
    const text = response.text || '';
    const toolCalls = withCallIds(response.tool_calls, turn);
    messages.push({ role: 'assistant', content: text, tool_calls: toolCalls });

    if (!toolCalls || toolCalls.length === 0) return { text, messages };

    const results = await answerToolCalls(def.toolFunctions, toolCalls);
    messages.push(...results.map(toolMessage));

    const reply = endingReply(def.tools, results);
    if (reply !== null) return { text: reply, messages };
  }

  throw new Error(MAX_TURNS_MESSAGE);
}

/** What the agent made of one recording. `draft` is set when it staged an expense for review. */
export type Interpretation = { transcript: string; reply: string; draft?: DraftValues };

/** Lets the screen show the transcript and the streamed reply before the run ends. */
export type InterpretProgress = {
  onTranscript?: (text: string) => void;
  onToken?: (token: StreamedToken) => void;
};

type Deps = {
  speechToText: SpeechToText;
  languageModel: LanguageModel;
  /** YYYY-MM-DD, like movement dates. Read on every call. */
  today: () => string;
  /** The language setting, read on every call since the user can change it any time. */
  language: () => Language;
};

export function createAgentService({ speechToText, languageModel, today, language }: Deps) {
  return {
    /**
     * Transcribes the recording and lets the movements agent stage an expense draft from it.
     * Never saves: the draft is only shown for the user to confirm (see project-decisions.md).
     */
    interpret: async (audio: ArrayBuffer, progress: InterpretProgress = {}): Promise<Interpretation> => {
      const lang = language();
      const { text: transcript } = await speechToText.transcribe(audio, lang);
      progress.onTranscript?.(transcript);

      let draft: DraftValues | undefined;
      // The first draft wins: a small model sometimes adds a second call that copies a prompt example,
      // and that one must not replace the user's expense.
      const stageDraft = (values: DraftValues) => {
        draft ??= values;
      };
      const def = {
        systemPrompt: buildMovementsSystemPrompt(lang),
        tools: buildMovementsAgentTools(lang),
        toolFunctions: createMovementsToolFunctions({ stageDraft, getToday: today, language: lang, message: transcript }),
      };
      const { text } = await runAgent(def, transcript, { askLLM: languageModel.ask, onToken: progress.onToken });
      return { transcript, reply: text, draft };
    },
  };
}

export type AgentService = ReturnType<typeof createAgentService>;
