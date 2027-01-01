import { TRANSCRIBE_OPTIONS } from './transcribe-options';
import { tapTranscription } from './transcription-tap';
import { createWhisperSpeechToText } from './whisper-speech-to-text';

jest.mock('./transcription-tap', () => ({ tapTranscription: jest.fn() }));

const audio = new ArrayBuffer(8);

function fakeWhisper(result: Promise<{ result: string }>) {
  return { transcribeData: jest.fn(() => ({ promise: result })) };
}

describe('createWhisperSpeechToText', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it('transcribes with the app options, keeps the language and times the call', async () => {
    const whisper = fakeWhisper(Promise.resolve({ result: 'Gasté mil pesos' }));
    const times = [1000, 2200];

    const transcription = await createWhisperSpeechToText(whisper, () => times.shift()!).transcribe(audio, 'en');

    expect(whisper.transcribeData).toHaveBeenCalledWith(audio, TRANSCRIBE_OPTIONS);
    expect(transcription).toEqual({ text: 'Gasté mil pesos', language: 'en', model: 'ggml-parakeet-ultra-0.6b-q8_0.bin', ms: 1200 });
  });

  it('passes each recording and its transcription to the transcription tap', async () => {
    const whisper = fakeWhisper(Promise.resolve({ result: 'hola' }));

    const transcription = await createWhisperSpeechToText(whisper).transcribe(audio, 'es');

    expect(tapTranscription).toHaveBeenCalledWith(audio, transcription);
  });

  it('rejects when the transcription tap throws', async () => {
    jest.mocked(tapTranscription).mockImplementationOnce(() => {
      throw new Error('disk full');
    });

    await expect(createWhisperSpeechToText(fakeWhisper(Promise.resolve({ result: 'hola' }))).transcribe(audio, 'es')).rejects.toThrow(
      'disk full',
    );
  });

  it('propagates a transcription error', async () => {
    const whisper = fakeWhisper(Promise.reject(new Error('boom')));

    await expect(createWhisperSpeechToText(whisper).transcribe(audio, 'es')).rejects.toThrow('boom');
  });
});
