import type { buildTranscribeOptions } from '@/utils/whisper/transcribe-options';

/** The app's options, plus the benchmark-only `--threads` and `--audio-ctx` (the app passes neither). */
export type TranscribeOptions = ReturnType<typeof buildTranscribeOptions> & { maxThreads?: number; audioCtx?: number };

/**
 * The audio window whisper.rn picks for `audioCtx: 'auto'`, from the samples it transcribes (padding
 * included). Copied from its `cpp/jsi/AudioCtx.h`; 1500 is the model's full 30 s.
 */
export function fitAudioCtx(samples: number): number {
  const frames = Math.ceil(samples / 320);
  const padded = Math.floor((frames + 100 + 63) / 64) * 64;
  return Math.min(1500, Math.max(256, padded));
}

/** parakeet-cli arguments. Like whisper.rn, it takes no language or prompt and defaults to the same threads. */
export function buildParakeetCliArgs(model: string, wavFile: string, threads?: number): string[] {
  return ['-m', model, '-f', wavFile, '-np', ...(threads ? ['-t', String(threads)] : [])];
}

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
  if (options.audioCtx) args.push('-ac', String(options.audioCtx));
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
