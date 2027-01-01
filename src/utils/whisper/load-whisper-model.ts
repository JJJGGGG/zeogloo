import { WHISPER_MODEL_NAME, WHISPER_MODEL_SIZE_BYTES, WHISPER_MODEL_URL } from '@/config/app-config';
import { assertFileSize, downloadFileIfNotExists, stripFilePrefix } from '@/utils/files/file-tools';
import { initWhisper } from 'whisper.rn';

/** Downloads the Whisper model on first use, then loads it. The caller releases the context. */
export async function loadWhisperModel(onProgress: (progress: number) => void) {
  const modelFile = await downloadFileIfNotExists(WHISPER_MODEL_NAME, WHISPER_MODEL_URL, onProgress, false);
  assertFileSize(modelFile, WHISPER_MODEL_SIZE_BYTES);
  return initWhisper({ filePath: stripFilePrefix(modelFile.uri) });
}
