import { WHISPER_MODEL_SIZE_BYTES } from '@/config/app-config';
import { downloadFileIfNotExists } from '@/utils/files/file-tools';
// @ts-expect-error whisper.rn's exports map gives types only for subpaths, so the bare import has none
import { initWhisper } from 'whisper.rn';
import { loadWhisperModel } from './load-whisper-model';

jest.mock('whisper.rn', () => ({ initWhisper: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
// Only the download is faked, so the real size check runs.
jest.mock('@/utils/files/file-tools', () => ({
  ...jest.requireActual('@/utils/files/file-tools'),
  downloadFileIfNotExists: jest.fn(),
}));

function downloadedFile(size: number) {
  const file = { name: 'model.bin', uri: 'file:///docs/model.bin', size, delete: jest.fn() };
  jest.mocked(downloadFileIfNotExists).mockResolvedValue(file as never);
  return file;
}

beforeEach(() => jest.mocked(initWhisper).mockReset());

describe('loadWhisperModel', () => {
  it('loads a file that has the expected size', async () => {
    downloadedFile(WHISPER_MODEL_SIZE_BYTES);

    await loadWhisperModel(jest.fn());

    expect(initWhisper).toHaveBeenCalledWith({ filePath: '/docs/model.bin' });
  });

  it('deletes a file of another size and rejects it before loading', async () => {
    const file = downloadedFile(WHISPER_MODEL_SIZE_BYTES - 1);

    await expect(loadWhisperModel(jest.fn())).rejects.toThrow(`expected ${WHISPER_MODEL_SIZE_BYTES}`);

    expect(file.delete).toHaveBeenCalled();
    expect(initWhisper).not.toHaveBeenCalled();
  });
});
