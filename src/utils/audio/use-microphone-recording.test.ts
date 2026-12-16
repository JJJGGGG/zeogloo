import { act, renderHook } from '@testing-library/react-native';
import { useMicrophoneRecording } from './use-microphone-recording';

const mockStart = jest.fn();
const mockStop = jest.fn();
const mockPermission = jest.fn();
let mockIsRecording = false;

// The recorder and the permission dialog are native.
jest.mock('@siteed/audio-studio', () => ({
  useAudioRecorder: () => ({
    startRecording: mockStart,
    stopRecording: mockStop,
    prepareRecording: async () => {},
    isRecording: mockIsRecording,
  }),
  extractAudioData: async () => ({ pcmData: new Uint8Array(2), sampleRate: 16000, durationMs: 1 }),
}));
jest.mock('expo-audio', () => ({ requestRecordingPermissionsAsync: () => mockPermission() }));

const granted = { granted: true };
const onRecorded = jest.fn();

beforeEach(() => {
  mockIsRecording = false;
  mockStart.mockReset().mockResolvedValue(undefined);
  mockStop.mockReset().mockResolvedValue({ fileUri: 'file:///clip.wav', durationMs: 1 });
  mockPermission.mockReset().mockResolvedValue(granted);
  onRecorded.mockReset();
});

const open = () => renderHook(() => useMicrophoneRecording(onRecorded));

describe('useMicrophoneRecording', () => {
  it('stops the recorder when closed mid-recording, without handing over the audio', async () => {
    const hook = await open();
    await act(() => hook.result.current[0]());

    await act(() => hook.unmount());

    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(onRecorded).not.toHaveBeenCalled();
  });

  it('never starts when closed while the permission is still being checked', async () => {
    const hook = await open();
    let grant!: (status: typeof granted) => void;
    mockPermission.mockReturnValue(new Promise((resolve) => (grant = resolve)));
    const starting = hook.result.current[0]();

    await act(() => hook.unmount());
    grant(granted);
    await starting;

    expect(mockStart).not.toHaveBeenCalled();
  });

  it('ignores the rejected stop when closed with nothing recording', async () => {
    mockStop.mockRejectedValue(new Error('Recording is not active'));
    const hook = await open();

    await act(() => hook.unmount());

    expect(mockStop).toHaveBeenCalledTimes(1);
  });

  it('records again after a failed start, a close and a reopen', async () => {
    mockStart.mockRejectedValueOnce(new Error('mic busy'));
    const first = await open();
    await expect(first.result.current[0]()).rejects.toThrow('mic busy');
    await act(() => first.unmount());

    const second = await open();
    await act(() => second.result.current[0]());

    expect(mockStart).toHaveBeenCalledTimes(2);
  });

  it('still hands over the audio when closed right after the release', async () => {
    mockIsRecording = true;
    const hook = await open();
    let finish!: (result: { fileUri: string; durationMs: number }) => void;
    const stopping = new Promise((resolve) => (finish = resolve));
    // The library answers a second stop with the one in progress.
    mockStop.mockReturnValue(stopping);
    const released = hook.result.current[1]();

    await act(() => hook.unmount());
    finish({ fileUri: 'file:///clip.wav', durationMs: 1 });
    await released;

    expect(onRecorded).toHaveBeenCalledTimes(1);
  });

  it('hands over the audio when the button is released', async () => {
    mockIsRecording = true;
    const hook = await open();

    await act(() => hook.result.current[1]());

    expect(onRecorded).toHaveBeenCalledWith(expect.any(ArrayBuffer));
  });
});
