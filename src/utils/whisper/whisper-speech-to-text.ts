import { WHISPER_MODEL_NAME } from '@/config/app-config';
import type { Language } from '@/domain/language';
import { TRANSCRIBE_OPTIONS } from './transcribe-options';
import { tapTranscription } from './transcription-tap';

export type Transcription = {
  text: string;
  language: Language;
  model: string;
  /** Time spent transcribing, without recording. */
  ms: number;
};

/** The part of whisper.rn's context this adapter calls. */
type Transcriber = {
  transcribeData(
    data: ArrayBuffer,
    options: typeof TRANSCRIBE_OPTIONS,
  ): { promise: Promise<{ result: string }> };
};

/**
 * Speech to text on whisper.rn. Its `transcribe` matches `SpeechToText` in
 * src/features/agent/service.ts.
 */
export function createWhisperSpeechToText(context: Transcriber, now: () => number = Date.now) {
  return {
    transcribe: async (audio: ArrayBuffer, language: Language): Promise<Transcription> => {
      const startedAt = now();
      const { result } = await context.transcribeData(audio, TRANSCRIBE_OPTIONS).promise;
      const ms = now() - startedAt;
      if (__DEV__) console.log(`[whisper] ${WHISPER_MODEL_NAME} ${language} ${ms} ms: ${result}`);
      const transcription = { text: result, language, model: WHISPER_MODEL_NAME, ms };
      tapTranscription(audio, transcription);
      return transcription;
    },
  };
}
