import { PAD_MS, padPcm16 } from "./pad-pcm";
import { extractAudioData, RecordingConfig, useAudioRecorder } from "@siteed/audio-studio";
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { useEffect, useRef } from "react";

const SAMPLE_RATE = 16000;

const AUDIO_STUDIO_SETTINGS: RecordingConfig = {
  sampleRate: SAMPLE_RATE,
  channels: 1,
  encoding: 'pcm_16bit',
};

/** The native recorder outlives the screen, so closing it has to stop the mic. */
function useStopOnClose(stop: () => Promise<unknown>) {
  const closedRef = useRef(false);

  useEffect(() => {
    closedRef.current = false;
    return () => {
      closedRef.current = true;
      // Rejects when nothing is recording, which is fine.
      stop().catch(() => {});
    };
    // Unmount only: a re-run would cut a recording in progress.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return closedRef;
}

/** Records 16 kHz mono PCM; `onRecorded` gets the padded audio when recording stops. */
export function useMicrophoneRecording(onRecorded: (audio: ArrayBuffer) => void): [() => Promise<void>, () => Promise<void>, boolean] {
  const { startRecording: startAudioRecorder, stopRecording: stopAudioRecorder, prepareRecording, isRecording } = useAudioRecorder();
  const closedRef = useStopOnClose(stopAudioRecorder);

  async function requestPermission() {
    const status = await requestRecordingPermissionsAsync();

    if(!status.granted) {
      throw new Error("No permission was given to record audio.")
    }
  }

  useEffect(() => {
    // Pre-initialise the audio pipeline so the mic is live as soon as recording starts.
    requestPermission()
      .then(() => prepareRecording(AUDIO_STUDIO_SETTINGS))
      .catch((err) => console.log("Could not prepare recording:", err));
    // Mount only: prepareRecording isn't guaranteed stable, and re-preparing would reset the pipeline.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startRecording() {
    await requestPermission();

    if(closedRef.current || isRecording) {
      return;
    }
    await startAudioRecorder(AUDIO_STUDIO_SETTINGS);
  }

  async function stopRecording() {
    if(!isRecording) {
      return;
    }

    const result = await stopAudioRecorder();

    if (result?.fileUri) {
      const extraction = await extractAudioData({
        fileUri: result.fileUri,
        startTimeMs: 0,
        endTimeMs: result.durationMs,
      });

      if (__DEV__) {
        // If these differ, extraction is trimming the recording (a cause of lost first words).
        console.log(`[mic] recorded ${result.durationMs} ms, extracted ${extraction.durationMs} ms`);
      }

      onRecorded(padPcm16(extraction.pcmData, extraction.sampleRate || SAMPLE_RATE, PAD_MS));
    }
  }

  return [startRecording, stopRecording, isRecording];
}
