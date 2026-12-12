import { QWEN_MODEL_NAME, QWEN_MODEL_SIZE_BYTES, QWEN_MODEL_URL } from '@/config/app-config';
import { assertFileSize, downloadFileIfNotExists, stripFilePrefix } from '@/utils/files/file-tools';
import { initLlama, type LlamaContext } from 'llama.rn';

// Coupled limits: prompt (~600-1000 tokens) + answer must fit in N_CTX, plus THINKING_BUDGET
// (llama-language-model.ts) if thinking is turned on. The KV cache is allocated up front, so RAM grows linearly with N_CTX (and
// depends on the model's KV heads). Revisit both when the model file changes.
const N_CTX = 4096;

/** Downloads the agent's model on first use, then loads it. The caller releases the context. */
export async function loadLlamaModel(onProgress: (progress: number) => void): Promise<LlamaContext> {
  const modelFile = await downloadFileIfNotExists(QWEN_MODEL_NAME, QWEN_MODEL_URL, onProgress, false);
  assertFileSize(modelFile, QWEN_MODEL_SIZE_BYTES);
  return initLlama({
    model: stripFilePrefix(modelFile.uri),
    n_ctx: N_CTX,
    n_gpu_layers: 0,
    n_threads: 4,
  });
}
