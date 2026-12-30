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
  type ModelReply,
  parseToolArgs,
  type Retry,
  retriedTurn,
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
    if (err instanceof ToolError) return { callId, name, content: err.message, failed: true, retry: err.retry };
    const reason = err instanceof Error ? err.message : String(err);
    return { callId, name, content: toolFailureContent(name, reason), failed: true };
  }
}

// Answers the calls in order, even on failure, so the model can retry with the error.
// Calls after one that asks for a retry don't run and leave the history.
async function answerToolCalls<T extends readonly ToolDefinition[]>(toolFunctions: ToolFunctions<T>, calls: ToolCall[]) {
  const results: ToolResult[] = [];
  for (const call of calls) {
    const result = await runToolCall(toolFunctions, call);
    results.push(result);
    // Once a retry is asked for, the turn's other calls don't run: one of them could end the run first.
    if (result.retry) break;
  }
  return results;
}

const askedRetry = (results: ToolResult[]): Retry | undefined => results.find((r) => r.retry)?.retry;

// A retry the model can't answer counts as one without a call; any other failure reaches the caller.
async function askOrSkipRetry(ask: () => Promise<ModelReply>, pending: Retry | undefined): Promise<ModelReply> {
  try {
    return await ask();
  } catch (err) {
    if (!pending) throw err;
    return { text: '' };
  }
}

// A model that was asked to retry and answers without a call still gets its card.
const replyWithoutCall = (text: string, pending: Retry | undefined): string => (pending ? pending.giveUp() : text);

function replyOutOfTurns(pending: Retry | undefined): string {
  if (!pending) throw new Error(MAX_TURNS_MESSAGE);
  return pending.giveUp();
}

/**
 * Runs one stateless agent task: a fresh history (system + one user message),
 * looping over tool calls until the model answers without calling tools, or until a
 * tool marked end_in_tool_use succeeds (its output is then the reply). A run that
 * ends while a retry is pending gives up on the wrong argument instead.
 */
export async function runAgent<T extends readonly ToolDefinition[]>(
  def: AgentDefinition<T>,
  userPrompt: string,
  { askLLM, onToken }: RunAgentOptions,
): Promise<RunAgentResult> {
  const messages = startMessages(def.systemPrompt, userPrompt);
  const tools = toolSchemasForModel(def.tools);
  let pending: Retry | undefined;
  // The model thinks only when it has a rejected call to fix: it is slow, and first calls do better without it.
  let thinking = false;

  for (let turn = 0; turn < (def.maxTurns ?? DEFAULT_MAX_TURNS); turn++) {
    const response = await askOrSkipRetry(() => askLLM(messages, tools, onToken, { thinking }), pending);
    const text = response.text || '';
    const toolCalls = withCallIds(response.tool_calls, turn);
    const modelTurn = { role: 'assistant', content: text, tool_calls: toolCalls } satisfies Message;

    if (!toolCalls || toolCalls.length === 0) {
      messages.push(modelTurn);
      return { text: replyWithoutCall(text, pending), messages };
    }

    const results = await answerToolCalls(def.toolFunctions, toolCalls);
    messages.push(retriedTurn(modelTurn, results), ...results.map(toolMessage));
    pending = askedRetry(results) ?? pending;
    thinking = results.some((r) => r.failed);

    const reply = endingReply(def.tools, results);
    if (reply !== null) return { text: reply, messages };
  }

  return { text: replyOutOfTurns(pending), messages };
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
