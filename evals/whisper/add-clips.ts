/**
 * Imports clips recorded on the phone in benchmark recording mode (`EXPO_PUBLIC_DEV_ENABLE_RECORD`)
 * into the Whisper benchmark. For each clip: plays it, shows what Whisper heard on the phone, and
 * asks for the exact reference. Imported and discarded clips are deleted from the phone.
 * See docs/benchmarks/whisper-benchmark.md.
 *
 *   npm run eval:whisper:add -- [--serial <adb device>] [--no-play]
 */
import { BENCHMARK_CLIPS_DIR, BenchmarkClipMeta } from '@/utils/whisper/benchmark-clip-format';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { Clip, CLIPS_DIR, loadClips, nextClipId, saveClips } from './clips';
import { durationMs, pcmToWav, stripPadding } from './wav';

const { values: args } = parseArgs({
  options: {
    serial: { type: 'string' },
    'no-play': { type: 'boolean', default: false },
  },
});

const appJson = JSON.parse(readFileSync(join(__dirname, '..', '..', 'app.json'), 'utf8'));
const PACKAGE: string = appJson.expo.android.package;
const PHONE_DIR = `files/${BENCHMARK_CLIPS_DIR}`;

type PhoneClipMeta = BenchmarkClipMeta & { createdAt: number };

function adb(...command: string[]): Buffer {
  const serial = args.serial ? ['-s', args.serial] : [];
  return execFileSync('adb', [...serial, ...command], { maxBuffer: 512 << 20 });
}

/** Copies the clip folder from the app's private storage (debug builds allow `run-as`). */
function pullClips(into: string): string {
  const tar = join(into, 'clips.tar');
  writeFileSync(tar, adb('exec-out', 'run-as', PACKAGE, 'tar', 'c', PHONE_DIR));
  execFileSync('tar', ['xf', tar, '-C', into]);
  return join(into, PHONE_DIR);
}

function deleteFromPhone(timestamp: string) {
  adb('shell', 'run-as', PACKAGE, 'rm', '-f', `${PHONE_DIR}/${timestamp}.pcm`, `${PHONE_DIR}/${timestamp}.json`);
}

function play(wavFile: string) {
  if (args['no-play']) return;
  const result = spawnSync('ffplay', ['-nodisp', '-autoexit', '-loglevel', 'quiet', wavFile], { stdio: 'ignore' });
  if (result.error) console.log('  (ffplay not available; use --no-play to hide this)');
}

async function main() {
  const workDir = mkdtempSync(join(tmpdir(), 'whisper-add-'));
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    let phoneDir: string;
    try {
      phoneDir = pullClips(workDir);
    } catch (err) {
      console.error(`Could not pull ${PHONE_DIR} from ${PACKAGE}. Is the phone connected with a debug build, and were clips recorded?`);
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    }
    const timestamps = existsSync(phoneDir)
      ? readdirSync(phoneDir).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')).sort()
      : [];
    if (timestamps.length === 0) {
      console.log('No new clips on the phone.');
      return;
    }

    console.log(`${timestamps.length} new clip(s). Type the exact reference: accents, numbers in words.\n`);
    const clips = loadClips();
    let imported = 0;

    for (const [index, timestamp] of timestamps.entries()) {
      const meta: PhoneClipMeta = JSON.parse(readFileSync(join(phoneDir, `${timestamp}.json`), 'utf8'));
      const pcm = stripPadding(new Uint8Array(readFileSync(join(phoneDir, `${timestamp}.pcm`))), meta.padMs);
      const wav = pcmToWav(pcm);
      const preview = join(workDir, `${timestamp}.wav`);
      writeFileSync(preview, wav);

      console.log(`[${index + 1}/${timestamps.length}] ${meta.language}, ${(durationMs(pcm) / 1000).toFixed(1)} s, ${meta.model} ${meta.transcribeMs} ms`);
      console.log(`  Whisper heard: ${meta.transcript}`);
      play(preview);

      let reference: string | undefined;
      while (reference === undefined) {
        const answer = (await rl.question('  Reference (Enter = correct as heard, p = play again, s = skip, d = discard): ')).trim();
        if (answer === 'p') play(preview);
        else if (answer === 's' || answer === 'd') reference = answer;
        else reference = answer || meta.transcript.trim();
      }

      if (reference === 's') continue;
      if (reference !== 'd') {
        const id = nextClipId(clips, meta.language);
        writeFileSync(join(CLIPS_DIR, `${id}.wav`), wav);
        const clip: Clip = {
          id,
          file: `${id}.wav`,
          language: meta.language,
          reference,
          durationMs: durationMs(pcm),
          phone: {
            model: meta.model,
            language: meta.language,
            transcript: meta.transcript,
            transcribeMs: meta.transcribeMs,
          },
          recordedAt: new Date(meta.createdAt).toISOString(),
        };
        clips.push(clip);
        saveClips(clips); // after every clip, so an interrupted session keeps what was imported
        imported++;
        console.log(`  Saved as ${id}.`);
      }
      deleteFromPhone(timestamp);
    }

    console.log(`\nImported ${imported} clip(s). Run: npm run eval:whisper`);
  } finally {
    rl.close();
    rmSync(workDir, { recursive: true, force: true });
  }
}

main();
