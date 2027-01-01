// App configuration. Environment-dependent values come from `.env` (EXPO_PUBLIC_* vars are inlined
// into the bundle at build time, so never put a real secret there); fixed settings are defined here.

/** SQLite database file name. Set with `EXPO_PUBLIC_DB_NAME`. */
export const DB_NAME = process.env.EXPO_PUBLIC_DB_NAME || 'voice_ai.db';

// Commit of adebimpe1/parakeet-ultra-ggml the app downloads from, so a change to the repo's `main` can't replace the file.
export const WHISPER_MODEL_REVISION = '59d8902bd4bf48af8d30608c45a3eba9d159c048';

/**
 * Downloads a ggml Parakeet Ultra model, at a fixed commit. The repo is a community conversion of Moondream's
 * model (CC-BY-4.0), not an official upload.
 */
export function whisperModelUrl(fileName: string): string {
  return `https://huggingface.co/adebimpe1/parakeet-ultra-ggml/resolve/${WHISPER_MODEL_REVISION}/${fileName}?download=true`;
}

/** Speech-to-text model the app uses. It is a Parakeet model; the `WHISPER_` names are from the earlier one. */
// Chosen 2027-01-01: see docs/benchmarks/whisper-benchmark.md.
export const WHISPER_MODEL_NAME = 'ggml-parakeet-ultra-0.6b-q8_0.bin';
export const WHISPER_MODEL_URL = whisperModelUrl(WHISPER_MODEL_NAME);

// Size and SHA-256 of that file at WHISPER_MODEL_REVISION, as Hugging Face publishes them. The app checks only the
// size, every time it loads the model. The SHA-256 is read by `npm run check:models`, which checks the commit, size
// and SHA-256 against Hugging Face, and by the speech benchmark when it downloads the file.
export const WHISPER_MODEL_SIZE_BYTES = 668757119;
export const WHISPER_MODEL_SHA256 = 'fa28ec8c6afd9893da9829ec9f2fa908a60bc0fbebd37fd60bbd2f0953076fb2';

// Commit of unsloth/Qwen3.5-2B-GGUF the app downloads from, so a change to the repo's `main` can't replace the file.
export const QWEN_MODEL_REVISION = 'f6d5376be1edb4d416d56da11e5397a961aca8ae';

/** Downloads a Qwen3.5 2B GGUF from Unsloth's Hugging Face repo (a third-party quantization), at a fixed commit. */
export function qwenModelUrl(fileName: string): string {
  return `https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/${QWEN_MODEL_REVISION}/${fileName}?download=true`;
}

/** LLM the agent runs (llama.rn). Evals must use the same file (see `evals/README.md`). */
// Chosen 2026-12-12: see "Current decision" in docs/benchmarks/agent-benchmark.md.
export const QWEN_MODEL_NAME = 'Qwen3.5-2B-Q4_K_M.gguf';
export const QWEN_MODEL_URL = qwenModelUrl(QWEN_MODEL_NAME);

// Size and SHA-256 of that file at QWEN_MODEL_REVISION, used like Whisper's above.
export const QWEN_MODEL_SIZE_BYTES = 1280835840;
export const QWEN_MODEL_SHA256 = 'aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223';
