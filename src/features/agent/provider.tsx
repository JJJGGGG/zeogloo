import { getTodayDate } from '@/utils/clock/today';
import { createLlamaLanguageModel } from '@/utils/llama/llama-language-model';
import { loadLlamaModel } from '@/utils/llama/load-llama-model';
import { getLanguageSetting } from '@/utils/settings/language-setting';
import { loadWhisperModel } from '@/utils/whisper/load-whisper-model';
import { createWhisperSpeechToText } from '@/utils/whisper/whisper-speech-to-text';
import { type ReactNode, useEffect, useState } from 'react';
import { AgentContext, type AgentModelsStatus, type ModelStatus } from './agent-context';
import { ChatSessionProvider } from './chat-session';
import { EXPENSE_PROMPT, ROUTER_PROMPT } from './model';
import { createAgentService, type LanguageModel, type SpeechToText } from './service';

/** A loaded native model: the adapter the service uses, and how to free the native context. */
export type LoadedModel<T> = { engine: T; release: () => void };

type Preparing = NonNullable<ModelStatus['preparing']>;

/** What a load says about itself; `preparing` is for a loaded model that has more to do before it can be used. */
type LoadReport = {
  downloadProgress: (progress: number) => void;
  loadProgress: (progress: number) => void;
  preparing: (count: Preparing) => void;
};

type LoadModel<T> = (report: LoadReport) => Promise<LoadedModel<T>>;

/**
 * Loads a native model once on mount and releases it on unmount. `load` must be a stable function.
 * A failure is logged with the step's name; the status only says it failed, so no native text reaches the UI.
 */
export function useNativeModel<T>(step: string, load: LoadModel<T>) {
  const [loaded, setLoaded] = useState<LoadedModel<T> | null>(null);
  const [failed, setFailed] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [loadProgress, setLoadProgress] = useState(0);
  const [preparing, setPreparing] = useState<Preparing | null>(null);

  useEffect(() => {
    let model: LoadedModel<T> | null = null;
    let unmounted = false;
    load({ downloadProgress: setDownloadProgress, loadProgress: setLoadProgress, preparing: setPreparing })
      .then((m) => {
        model = m;
        if (unmounted) m.release();
        else setLoaded(m);
      })
      .catch((err) => {
        console.error(`Failed to load ${step}:`, err);
        setFailed(true);
      });
    return () => {
      unmounted = true;
      model?.release();
    };
  }, [step, load]);

  const status: ModelStatus = {
    isReady: loaded !== null,
    failed,
    downloadProgress,
    loadProgress,
    preparing: loaded === null && !failed ? preparing : null,
  };
  return { engine: loaded?.engine ?? null, status };
}

// Each loader builds the adapter right after loading, so there is exactly one adapter per
// native context (the llama adapter's one-call-at-a-time guard depends on it).
async function loadSpeechToText({ downloadProgress }: LoadReport): Promise<LoadedModel<SpeechToText>> {
  const context = await loadWhisperModel(downloadProgress);
  return { engine: createWhisperSpeechToText(context), release: () => context.release() };
}

async function loadLanguageModel({ downloadProgress, loadProgress, preparing }: LoadReport): Promise<LoadedModel<LanguageModel>> {
  const context = await loadLlamaModel(downloadProgress, loadProgress);
  const model = createLlamaLanguageModel(context);
  await model.prepare([ROUTER_PROMPT, EXPENSE_PROMPT], preparing);
  return { engine: model, release: () => context.release() };
}

type AgentServiceProviderProps = {
  speechToText: SpeechToText | null;
  languageModel: LanguageModel | null;
  models: AgentModelsStatus;
  children: ReactNode;
};

/** Builds the agent service once both engines exist. Tests pass fake engines here. */
export function AgentServiceProvider({ speechToText, languageModel, models, children }: AgentServiceProviderProps) {
  const service =
    speechToText && languageModel
      ? createAgentService({ speechToText, languageModel, today: getTodayDate, language: getLanguageSetting })
      : null;
  return (
    <AgentContext.Provider value={{ models, service }}>
      {/* A provider of its own, so streamed tokens don't re-render what only reads the models. */}
      <ChatSessionProvider>{children}</ChatSessionProvider>
    </AgentContext.Provider>
  );
}

/** Downloads and loads Whisper and the LLM on app start, and releases them on unmount. */
export function AgentProvider({ children }: { children: ReactNode }) {
  const speech = useNativeModel('Whisper', loadSpeechToText);
  const language = useNativeModel('Qwen', loadLanguageModel);
  return (
    <AgentServiceProvider
      speechToText={speech.engine}
      languageModel={language.engine}
      models={{ speech: speech.status, language: language.status }}>
      {children}
    </AgentServiceProvider>
  );
}
