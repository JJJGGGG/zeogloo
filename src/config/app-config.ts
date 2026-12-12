// App configuration. Environment-dependent values come from `.env` (EXPO_PUBLIC_* vars are inlined
// into the bundle at build time, so never put a real secret there); fixed settings are defined here.

/** SQLite database file name. Set with `EXPO_PUBLIC_DB_NAME`. */
export const DB_NAME = process.env.EXPO_PUBLIC_DB_NAME || 'voice_ai.db';

// Commit of ggerganov/whisper.cpp the app downloads from, so a change to the repo's `main` can't replace the file.
export const WHISPER_MODEL_REVISION = '5359861c739e955e79d9a303bcbc70fb988958b1';

/** Downloads a ggml Whisper model from the official whisper.cpp Hugging Face repo, at a fixed commit. */
export function whisperModelUrl(fileName: string): string {
  return `https://huggingface.co/ggerganov/whisper.cpp/resolve/${WHISPER_MODEL_REVISION}/${fileName}?download=true`;
}

/** Whisper model the app uses for transcription. */
// Chosen 2026-11-26: the only benchmarked model fast enough on the phone (docs/benchmarks/whisper-benchmark.md).
export const WHISPER_MODEL_NAME = 'ggml-small.bin';
export const WHISPER_MODEL_URL = whisperModelUrl(WHISPER_MODEL_NAME);

// Size and SHA-256 of that file at WHISPER_MODEL_REVISION, as Hugging Face publishes them. The app checks only the
// size, every time it loads the model. The SHA-256 is read only by `npm run check:models`, which checks the commit,
// size and SHA-256 against Hugging Face; the constants live here so the model's facts sit in one file.
export const WHISPER_MODEL_SIZE_BYTES = 487601967;
export const WHISPER_MODEL_SHA256 = '1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b';

// Commit of Qwen/Qwen2.5-1.5B-Instruct-GGUF the app downloads from, so a change to the repo's `main` can't replace the file.
export const QWEN_MODEL_REVISION = '91cad51170dc346986eccefdc2dd33a9da36ead9';

/** Downloads a Qwen2.5 1.5B Instruct GGUF from the official Qwen Hugging Face repo, at a fixed commit. */
export function qwenModelUrl(fileName: string): string {
  return `https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/${QWEN_MODEL_REVISION}/${fileName}?download=true`;
}

/** LLM the agent runs (llama.rn). Evals must use the same file (see `evals/README.md`). */
export const QWEN_MODEL_NAME = 'qwen2.5-1.5b-instruct-q4_k_m.gguf';
export const QWEN_MODEL_URL = qwenModelUrl(QWEN_MODEL_NAME);

// Size and SHA-256 of that file at QWEN_MODEL_REVISION, used like Whisper's above.
export const QWEN_MODEL_SIZE_BYTES = 1117320736;
export const QWEN_MODEL_SHA256 = '6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e';
