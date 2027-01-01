import { Directory, File } from 'expo-file-system';
import { devFlags } from './flags';
import { tapTranscription } from './transcription-tap';

jest.mock('./flags', () => ({ devFlags: { log: false, record: false } }));
jest.mock('expo-file-system', () => ({
  Directory: jest.fn(() => ({ exists: true, create: jest.fn() })),
  File: jest.fn(() => ({ write: jest.fn() })),
  Paths: { document: 'document' },
}));

const transcription = { result: 'hola', language: 'es', ms: 10 } as any;

describe('dev tapTranscription', () => {
  beforeEach(() => jest.clearAllMocks());

  it('touches no file with `record` off', () => {
    devFlags.record = false;

    tapTranscription(new ArrayBuffer(2), transcription);

    expect(Directory).not.toHaveBeenCalled();
    expect(File).not.toHaveBeenCalled();
  });

  it('writes the clip and its data with `record` on', () => {
    devFlags.record = true;

    tapTranscription(new ArrayBuffer(2), transcription);

    const names = jest.mocked(File).mock.calls.map(([, name]) => name);
    expect(names).toEqual([expect.stringMatching(/\.pcm$/), expect.stringMatching(/\.json$/)]);
  });
});
