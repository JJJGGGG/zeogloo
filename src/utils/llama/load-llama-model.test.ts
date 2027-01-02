import { QWEN_MODEL_SIZE_BYTES } from '@/config/app-config';
import { downloadFileIfNotExists } from '@/utils/files/file-tools';
import { initLlama } from 'llama.rn';
import { loadLlamaModel } from './load-llama-model';

jest.mock('llama.rn', () => ({ initLlama: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
// Only the download is faked, so the real size check runs.
jest.mock('@/utils/files/file-tools', () => ({
  ...jest.requireActual('@/utils/files/file-tools'),
  downloadFileIfNotExists: jest.fn(),
}));

function downloadedFile(size: number) {
  const file = { name: 'model.gguf', uri: 'file:///docs/model.gguf', size, delete: jest.fn() };
  jest.mocked(downloadFileIfNotExists).mockResolvedValue(file as never);
  return file;
}

const onLoad = jest.fn();

beforeEach(() => jest.mocked(initLlama).mockReset());

describe('loadLlamaModel', () => {
  it('loads a file that has the expected size', async () => {
    downloadedFile(QWEN_MODEL_SIZE_BYTES);

    await loadLlamaModel(jest.fn(), onLoad);

    expect(initLlama).toHaveBeenCalledWith(expect.objectContaining({ model: '/docs/model.gguf' }), onLoad);
  });

  it('deletes a file of another size and rejects it before loading', async () => {
    const file = downloadedFile(QWEN_MODEL_SIZE_BYTES - 1);

    await expect(loadLlamaModel(jest.fn(), onLoad)).rejects.toThrow(`expected ${QWEN_MODEL_SIZE_BYTES}`);

    expect(file.delete).toHaveBeenCalled();
    expect(initLlama).not.toHaveBeenCalled();
  });
});
