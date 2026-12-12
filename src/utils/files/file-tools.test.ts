import { assertFileSize, downloadFileIfNotExists, stripFilePrefix } from './file-tools';

// Minimal in-memory model of expo-file-system's File class.
jest.mock('expo-file-system', () => {
  const existing = new Set<string>();
  const sizes = new Map<string, number>();
  const download = jest.fn();

  class File {
    uri: string;
    name: string;
    constructor(_dir: unknown, fileName: string) {
      this.name = fileName;
      this.uri = `file:///docs/${fileName}`;
    }
    get exists() {
      return existing.has(this.name);
    }
    get size() {
      return sizes.get(this.name);
    }
    delete() {
      existing.delete(this.name);
    }
    async move(target: File) {
      existing.delete(this.name);
      existing.add(target.name);
    }
    static downloadFileAsync = download;
  }

  return { File, Paths: { document: 'docs' }, __existing: existing, __sizes: sizes, __download: download };
});

const fs = jest.requireMock('expo-file-system');
const existing: Set<string> = fs.__existing;
const sizes: Map<string, number> = fs.__sizes;
const { File } = fs;
const download: jest.Mock = fs.__download;

beforeEach(() => {
  existing.clear();
  sizes.clear();
  download.mockReset();
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

describe('stripFilePrefix', () => {
  it('removes file://', () => {
    expect(stripFilePrefix('file:///data/model.gguf')).toBe('/data/model.gguf');
  });
  it('leaves plain paths alone', () => {
    expect(stripFilePrefix('/data/model.gguf')).toBe('/data/model.gguf');
  });
});

describe('downloadFileIfNotExists', () => {
  it('downloads to a temp file and moves it into place on success', async () => {
    download.mockImplementation(async (_url, temp, { onProgress }) => {
      expect(temp.name).toBe('model.gguf.download');
      onProgress({ bytesWritten: 50, totalBytes: 100 });
      onProgress({ bytesWritten: 100, totalBytes: 100 });
      existing.add(temp.name);
    });
    const progress = jest.fn();

    const file = await downloadFileIfNotExists('model.gguf', 'https://x/model.gguf', progress);

    expect(file.exists).toBe(true);
    expect(existing.has('model.gguf.download')).toBe(false);
    expect(progress).toHaveBeenNthCalledWith(1, 50);
    expect(progress).toHaveBeenLastCalledWith(100);
  });

  it('never leaves a partial file under the final name when the download fails', async () => {
    download.mockImplementation(async (_url, temp) => {
      existing.add(temp.name); // partial bytes written
      throw new Error('network lost');
    });

    await expect(downloadFileIfNotExists('model.gguf', 'https://x', jest.fn())).rejects.toThrow('network lost');

    expect(existing.has('model.gguf')).toBe(false);
    expect(existing.has('model.gguf.download')).toBe(false);
  });

  it('removes a stale temp file from an earlier interrupted run', async () => {
    existing.add('model.gguf.download');
    download.mockImplementation(async (_url, temp) => {
      expect(existing.has('model.gguf.download')).toBe(false);
      existing.add(temp.name);
    });

    await downloadFileIfNotExists('model.gguf', 'https://x');
    expect(existing.has('model.gguf')).toBe(true);
  });

  it('skips the download and reports 100% when the file exists', async () => {
    existing.add('model.gguf');
    const progress = jest.fn();

    await downloadFileIfNotExists('model.gguf', 'https://x', progress);

    expect(download).not.toHaveBeenCalled();
    expect(progress).toHaveBeenCalledWith(100);
  });

  it('re-downloads when alwaysDelete is set', async () => {
    existing.add('model.gguf');
    download.mockImplementation(async (_url, temp) => existing.add(temp.name));

    await downloadFileIfNotExists('model.gguf', 'https://x', undefined, true);
    expect(download).toHaveBeenCalledTimes(1);
  });

  it('ignores progress events without a total size', async () => {
    download.mockImplementation(async (_url, temp, { onProgress }) => {
      onProgress({ bytesWritten: 10, totalBytes: 0 });
      existing.add(temp.name);
    });
    const progress = jest.fn();
    await downloadFileIfNotExists('model.gguf', 'https://x', progress);
    expect(progress).not.toHaveBeenCalled();
  });
});

describe('assertFileSize', () => {
  it('keeps a file that has the expected size', () => {
    existing.add('model.gguf');
    sizes.set('model.gguf', 100);

    assertFileSize(new File('docs', 'model.gguf'), 100);

    expect(existing.has('model.gguf')).toBe(true);
  });

  it('deletes a file of another size and throws, so it is downloaded again next time', () => {
    existing.add('model.gguf');
    sizes.set('model.gguf', 60);

    expect(() => assertFileSize(new File('docs', 'model.gguf'), 100)).toThrow('model.gguf has 60 bytes, expected 100.');

    expect(existing.has('model.gguf')).toBe(false);
  });
});
