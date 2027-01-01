import type { Language } from '@/domain/language';
import type { Transcription } from '@/utils/whisper/whisper-speech-to-text';
import { numbersIn } from './amount-words';
import {
  type AskLLM,
  type DraftValues,
  draftFromAnswer,
  EXPENSE_PROMPT,
  expenseGrammar,
  OTHER_REPLY,
  parseRoute,
  ROUTER_GRAMMAR,
  ROUTER_PROMPT,
  STAGED_REPLY,
  startMessages,
} from './model';

export interface SpeechToText {
  /** Takes 16 kHz mono 16-bit PCM. */
  transcribe(audio: ArrayBuffer, language: Language): Promise<Transcription>;
}

export interface LanguageModel {
  ask: AskLLM;
}

/** What the agent made of one recording. `draft` is set when it staged an expense for review. */
export type Interpretation = { transcript: string; reply: string; draft?: DraftValues };

/** Lets the screen show the transcript before the run ends. */
export type InterpretProgress = {
  onTranscript?: (text: string) => void;
};

type Deps = {
  speechToText: SpeechToText;
  languageModel: LanguageModel;
  /** YYYY-MM-DD, like movement dates. Read on every call. */
  today: () => string;
  /** The language setting, read on every call since the user can change it any time. */
  language: () => Language;
};

// No clear answer counts as an expense: a card can be discarded, a lost expense goes unnoticed.
async function isExpense({ ask }: LanguageModel, message: string): Promise<boolean> {
  const { text } = await ask(startMessages(ROUTER_PROMPT, message), ROUTER_GRAMMAR);
  return parseRoute(text) !== 'other';
}

type FillContext = { message: string; language: Language; date: string };

/** The expense agent's step alone; the expense-only eval runs it without the router. */
export async function fillDraft({ ask }: LanguageModel, { message, language, date }: FillContext): Promise<DraftValues> {
  // A number split over two lines would break the one-line answer the grammar asks for.
  const said = numbersIn(message.replace(/\s+/g, ' '), language);
  const { text } = await ask(startMessages(EXPENSE_PROMPT, message), expenseGrammar(said));
  return draftFromAnswer(text, { message, said, date });
}

export function createAgentService({ speechToText, languageModel, today, language }: Deps) {
  return {
    /**
     * Transcribes the recording, asks the router whether it is an expense and, if it is, has the expense agent
     * fill a draft. Never saves: the draft is only shown for the user to confirm (see project-decisions.md).
     */
    interpret: async (audio: ArrayBuffer, progress: InterpretProgress = {}): Promise<Interpretation> => {
      const lang = language();
      const { text: transcript } = await speechToText.transcribe(audio, lang);
      progress.onTranscript?.(transcript);

      if (!(await isExpense(languageModel, transcript))) return { transcript, reply: OTHER_REPLY[lang] };
      const draft = await fillDraft(languageModel, { message: transcript, language: lang, date: today() });
      return { transcript, reply: STAGED_REPLY[lang], draft };
    },
  };
}

export type AgentService = ReturnType<typeof createAgentService>;
