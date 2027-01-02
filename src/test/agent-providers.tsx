import { AgentServiceProvider } from '@/features/agent';
import type { Language } from '@/domain/language';
import type { AskLLM } from '@/features/agent/model';
import { createQueryClient } from '@/hooks/QueryProvider';
import { ServicesContext } from '@/hooks/services';
import { LanguageSettingProvider } from '@/hooks/use-language-setting';
import { MaskSettingProvider } from '@/hooks/use-mask-setting';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ContextType, ReactNode } from 'react';

// Separate from providers.tsx: the agent feature loads native modules (the recorder), which
// tests that mock them load safely and settings-only tests shouldn't load at all.

const READY = { isReady: true, failed: false, downloadProgress: 100, loadProgress: 100, preparing: null };

type AgentWrapperOptions = {
  askLLM: AskLLM;
  /** The fake Whisper; defaults to one that hears an empty string. */
  speechToText?: ReturnType<typeof fakeSpeechToText>;
  queryClient?: QueryClient;
  services?: ContextType<typeof ServicesContext>;
};

/** A fake Whisper that returns `transcript` for every recording, recording each call. */
export function fakeSpeechToText(transcript = '') {
  const transcribe = jest.fn(async (_audio: ArrayBuffer, language: Language) => ({
    text: transcript,
    language,
    model: 'ggml-small.bin',
    ms: 1,
  }));
  return { transcribe };
}

/** The app's providers with fake engines: a scripted model and a fixed transcript. */
export function agentWrapper({
  askLLM,
  speechToText = fakeSpeechToText(),
  queryClient = createQueryClient(),
  services = null,
}: AgentWrapperOptions) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <LanguageSettingProvider>
          <ServicesContext.Provider value={services}>
            <AgentServiceProvider
              speechToText={speechToText}
              languageModel={{ ask: askLLM }}
              models={{ speech: READY, language: READY }}>
              <MaskSettingProvider>{children}</MaskSettingProvider>
            </AgentServiceProvider>
          </ServicesContext.Provider>
        </LanguageSettingProvider>
      </QueryClientProvider>
    );
  };
}

