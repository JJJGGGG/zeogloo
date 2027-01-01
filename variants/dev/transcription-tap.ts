import { PAD_MS } from '@/utils/audio/pad-pcm';
import { BENCHMARK_CLIPS_DIR, toBenchmarkClipMeta } from '@/utils/whisper/benchmark-clip-format';
import type * as Real from '@/utils/whisper/transcription-tap';
import { Directory, File, Paths } from 'expo-file-system';
import { devFlags } from './flags';

/** Found by the release-bundle check (`npm run check:release`): it must never be in a normal build. */
export const BUILD_VARIANT_MARKER = '__BUILD_VARIANT_DEV__';

/**
 * Dev with `record`: saves each recording, padded exactly as Whisper got it, with its transcription for the
 * Whisper benchmark. `npm run eval:whisper:add` pulls the clips with adb and deletes them once imported.
 * A failed write throws, so the screen shows the error instead of a saved clip.
 */
export const tapTranscription: typeof Real.tapTranscription = (audio, transcription) => {
  if (!devFlags.record) return;

  const dir = new Directory(Paths.document, BENCHMARK_CLIPS_DIR);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });

  const createdAt = Date.now();
  const id = `${createdAt}`;
  new File(dir, `${id}.pcm`).write(new Uint8Array(audio));
  new File(dir, `${id}.json`).write(JSON.stringify({ ...toBenchmarkClipMeta(transcription, PAD_MS), createdAt }));
};
