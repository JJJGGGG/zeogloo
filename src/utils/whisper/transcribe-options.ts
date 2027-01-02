/**
 * Decoding options for every transcription (the app and the dev benchmark), so a benchmark result reflects what
 * the app does. Parakeet detects the language itself and takes no prompt.
 */
export const TRANSCRIBE_OPTIONS = {
  // whisper.rn's default is 4 on 8-core phones, where the test phone has only 2 fast cores
  // (docs/benchmarks/whisper-benchmark.md).
  maxThreads: 2,
};
