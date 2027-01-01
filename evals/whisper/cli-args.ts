import type { buildTranscribeOptions } from '@/utils/whisper/transcribe-options';

/** The app's options, plus the benchmark-only `--threads` (the app uses whisper.rn's default). */
export type TranscribeOptions = ReturnType<typeof buildTranscribeOptions> & { maxThreads?: number };

/**
 * whisper.rn's settings that the app doesn't pass, so they come from whisper.cpp's
 * `whisper_full_default_params` (whisper.rn: `cpp/jsi/RNWhisperJSI.cpp` createTranscribeConfig).
 * They're passed to whisper-cli explicitly so its own defaults can't drift from the phone's.
 * `no_context` isn't passed: clips are shorter than one 30 s window, so there is no context to carry.
 */
export const WHISPER_RN_DEFAULTS = {
  bestOf: 5,
  temperatureInc: 0.2,
  entropyThold: 2.4,
  logprobThold: -1.0,
};

/** whisper-cli (whisper.cpp at commit 9f255e3) arguments equivalent to the app's `transcribeData` call. */
export function buildWhisperCliArgs(options: TranscribeOptions, model: string, wavFile: string): string[] {
  if (options.translate) throw new Error('translate is not supported by the evaluator.');

  const args = [
    '-m', model,
    '-f', wavFile,
    '-l', options.language,
    '-bs', String(options.beamSize),
    '-bo', String(WHISPER_RN_DEFAULTS.bestOf),
    '-tp', String(options.temperature),
    '-tpi', String(WHISPER_RN_DEFAULTS.temperatureInc),
    '-et', String(WHISPER_RN_DEFAULTS.entropyThold),
    '-lpt', String(WHISPER_RN_DEFAULTS.logprobThold),
    // whisper.rn's initWhisper defaults to useFlashAttn = false; whisper-cli at 9f255e3 turns it on.
    '-nfa',
    // No `-nt`: it sets no_timestamps, which changes decoding (no timestamp tokens). whisper.rn keeps
    // whisper.cpp's default (timestamps on), so the timestamps are stripped from the output instead.
    '-np', // print only the result
  ];
  // Without maxThreads both sides use 4 threads (whisper.rn on 8-core phones, whisper-cli's default).
  if (options.maxThreads) args.push('-t', String(options.maxThreads));
  if (options.prompt) args.push('--prompt', options.prompt);
  return args;
}

/** Joins whisper-cli's stdout segments into one transcript, like whisper.rn's `result`. */
export function parseCliOutput(stdout: string): string {
  return stdout
    .split('\n')
    .map((line) => line.replace(/^\s*\[[\d:.]+ --> [\d:.]+\]/, '').trim())
    .filter(Boolean)
    .join(' ');
}
