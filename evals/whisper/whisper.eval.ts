/**
 * Whisper accuracy benchmark on the desktop. Runs every recorded clip through whisper-cli
 * (whisper.cpp at commit 9f255e3, the version inside whisper.rn) with the app's own padding and decoding
 * options, and scores the transcripts with WER. See docs/benchmarks/whisper-benchmark.md.
 *
 *   npm run eval:whisper -- [--models a.bin,b.bin] [--only es-001,en-002] [--language es]
 *                           [--mode end|chunked] [--chunk-ms 3000] [--beam 5] [--threads 4]
 *                           [--no-prompt] [--audio-ctx auto|768] [--bin /path/to/whisper-cli]
 *                           [--parakeet-bin /path/to/parakeet-cli]
 *
 * The binaries can also come from WHISPER_CLI and PARAKEET_CLI.
 *
 * Without flags a run measures what ships: the app's options (`buildTranscribeOptions`, beam 5,
 * default threads). `--beam`, `--threads` and `--audio-ctx` override them (benchmark only). Models with
 * "parakeet" in their name run with parakeet-cli, which takes none of the options but the threads. `--mode chunked` replays chunked transcription, which the app doesn't have (see ./chunks.ts).
 */
import { whisperModelUrl } from '@/config/app-config';
import { padPcm16 } from '@/utils/audio/pad-pcm';
import { buildTranscribeOptions } from '@/utils/whisper/transcribe-options';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { parseArgs, promisify } from 'node:util';
import { amountMatches, numbersAsDigits } from './amounts';
import { joinChunkTexts, splitPcm } from './chunks';
import { buildParakeetCliArgs, buildWhisperCliArgs, fitAudioCtx, parseCliOutput, TranscribeOptions } from './cli-args';
import { Clip, CLIPS_DIR, loadClips } from './clips';
import { pcmToWav, SAMPLE_RATE, wavToPcm } from './wav';
import { normalizeWords, wordErrorRate } from './wer';

const run = promisify(execFile);

/** Candidates compared by default. Add a model here to include it in every run. */
const DEFAULT_MODELS = ['ggml-small.bin', 'ggml-medium-q5_0.bin', 'ggml-large-v3-turbo-q5_0.bin'];
const MODELS_DIR = join(__dirname, '..', 'models');
const RESULTS_DIR = join(__dirname, '..', 'results');

/** Community conversion of Moondream's Parakeet Ultra (CC-BY-4.0), pinned to a commit and checked by SHA-256. */
const PINNED_MODELS: Record<string, { url: string; sha256: string }> = {
  'ggml-parakeet-ultra-0.6b-q8_0.bin': {
    url: 'https://huggingface.co/adebimpe1/parakeet-ultra-ggml/resolve/59d8902bd4bf48af8d30608c45a3eba9d159c048/ggml-parakeet-ultra-0.6b-q8_0.bin',
    sha256: 'fa28ec8c6afd9893da9829ec9f2fa908a60bc0fbebd37fd60bbd2f0953076fb2',
  },
};
const isParakeet = (model: string) => model.includes('parakeet');

const { values: args } = parseArgs({
  options: {
    models: { type: 'string' },
    only: { type: 'string' },
    language: { type: 'string' },
    mode: { type: 'string' },
    'chunk-ms': { type: 'string' },
    beam: { type: 'string' },
    threads: { type: 'string' },
    'no-prompt': { type: 'boolean', default: false },
    'audio-ctx': { type: 'string' },
    'parakeet-bin': { type: 'string', default: process.env.PARAKEET_CLI ?? 'parakeet-cli' },
    bin: { type: 'string', default: process.env.WHISPER_CLI ?? 'whisper-cli' },
  },
});

const models = args.models?.split(',') ?? DEFAULT_MODELS;
const only = args.only?.split(',');
/** `end`: one pass on the whole clip, like the app. `chunked`: benchmark-only (./chunks.ts). */
type Mode = 'end' | 'chunked';
const MODES: Mode[] = ['end', 'chunked'];
if (args.mode && !MODES.includes(args.mode as Mode)) {
  console.error(`--mode must be one of: ${MODES.join(', ')}.`);
  process.exit(1);
}
const mode: Mode = (args.mode as Mode | undefined) ?? 'end';
const chunkMs = args['chunk-ms'] ? Number(args['chunk-ms']) : 3000;
/** Benchmark-only thread count; the app uses whisper.rn's default. Parity is skipped when it's set. */
const threads = args.threads ? Number(args.threads) : undefined;
/** Benchmark-only override of the app's fixed beam size; parity is skipped when it's set. */
const beamSize = args.beam ? Number(args.beam) : undefined;

/** Benchmark-only audio window: 'auto' fits it to each clip, as whisper.rn's `audioCtx: 'auto'` does. */
const audioCtx = args['audio-ctx'];
if (audioCtx && audioCtx !== 'auto' && !(Number.isInteger(Number(audioCtx)) && Number(audioCtx) > 0)) {
  console.error('--audio-ctx must be "auto" or a positive integer.');
  process.exit(1);
}

type Row = { clip: Clip; transcript: string; wer: number; amountOk: boolean | null; ms: number; matchesPhone: boolean | null };

async function ensureModel(name: string): Promise<string> {
  const path = join(MODELS_DIR, name);
  if (existsSync(path)) return path;

  mkdirSync(MODELS_DIR, { recursive: true });
  console.log(`Downloading ${name}…`);
  const pinned = PINNED_MODELS[name];
  const res = await fetch(pinned?.url ?? whisperModelUrl(name));
  if (!res.ok || !res.body) throw new Error(`Download of ${name} failed: ${res.status}`);
  await pipeline(Readable.fromWeb(res.body as any), createWriteStream(`${path}.part`));
  if (pinned) {
    const hash = createHash('sha256');
    await pipeline(createReadStream(`${path}.part`), hash);
    if (hash.digest('hex') !== pinned.sha256) {
      rmSync(`${path}.part`);
      throw new Error(`${name} doesn't match its pinned SHA-256.`);
    }
  }
  renameSync(`${path}.part`, path);
  return path;
}

function optionsFor(clip: Clip) {
  const options: TranscribeOptions = buildTranscribeOptions(clip.language);
  if (threads !== undefined) options.maxThreads = threads;
  if (beamSize !== undefined) options.beamSize = beamSize;
  if (args['no-prompt']) options.prompt = '';
  return options;
}

function withAudioCtx(options: TranscribeOptions, samples: number): TranscribeOptions {
  if (!audioCtx) return options;
  return { ...options, audioCtx: audioCtx === 'auto' ? fitAudioCtx(samples) : Number(audioCtx) };
}

/** One CLI pass, on the audio exactly as the app hands it to Whisper (with its padding). */
async function runCli(modelPath: string, clip: Clip, pcm: Uint8Array, wavFile: string): Promise<string> {
  const padded = new Uint8Array(padPcm16(pcm, SAMPLE_RATE));
  writeFileSync(wavFile, pcmToWav(padded));
  const [bin, cliArgs] = isParakeet(basename(modelPath))
    ? [args['parakeet-bin']!, buildParakeetCliArgs(modelPath, wavFile, threads)]
    : [args.bin!, buildWhisperCliArgs(withAudioCtx(optionsFor(clip), padded.length / 2), modelPath, wavFile)];
  const { stdout } = await run(bin, cliArgs, { maxBuffer: 1 << 20 });
  return parseCliOutput(stdout);
}

async function transcribe(modelPath: string, clip: Clip, workDir: string): Promise<{ text: string; ms: number }> {
  const pcm = wavToPcm(readFileSync(join(CLIPS_DIR, clip.file)));
  const startedAt = Date.now();
  if (mode === 'end') {
    const text = await runCli(modelPath, clip, pcm, join(workDir, `${clip.id}.wav`));
    return { text, ms: Date.now() - startedAt };
  }

  // Chunked: each chunk padded and transcribed alone, then the texts joined.
  const chunks = splitPcm(pcm, chunkMs, SAMPLE_RATE);
  const texts: string[] = [];
  for (const [i, chunk] of chunks.entries()) {
    texts.push(await runCli(modelPath, clip, chunk, join(workDir, `${clip.id}-${i}.wav`)));
  }
  return { text: joinChunkTexts(texts), ms: Date.now() - startedAt };
}

const mean = (values: number[]) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : NaN);
const sameWords = (a: string, b: string) => normalizeWords(a).join(' ') === normalizeWords(b).join(' ');

async function cliExists(bin: string): Promise<boolean> {
  try {
    await run(bin, ['--help']);
    return true;
  } catch (err) {
    // Only a missing binary counts; --help exiting non-zero is fine.
    return (err as NodeJS.ErrnoException).code !== 'ENOENT';
  }
}

async function main() {
  const bins = new Set(models.map((m) => (isParakeet(m) ? args['parakeet-bin']! : args.bin!)));
  for (const bin of bins) {
    if (!(await cliExists(bin))) {
      console.error(`"${bin}" not found. Build it (docs/benchmarks/whisper-benchmark.md) and pass --bin (or WHISPER_CLI) or --parakeet-bin (or PARAKEET_CLI).`);
      process.exit(1);
    }
  }

  const modeLabel = mode === 'chunked' ? `chunked ${chunkMs} ms` : 'end';
  const beamLabel = beamSize !== undefined ? `beam ${beamSize}` : 'beam 5 (app)';
  console.log(`Threads: ${threads ?? 'default'}, ${beamLabel}, mode ${modeLabel}${args['no-prompt'] ? ', no prompt' : ''}${audioCtx ? `, audio ctx ${audioCtx}` : ''}`);
  if (models.some(isParakeet)) console.log('Parakeet models take only --threads: no prompt, beam or audio window.');
  const clips = loadClips().filter((c) => (!only || only.includes(c.id)) && (!args.language || c.language === args.language));
  if (clips.length === 0) {
    console.error('No clips to run. Record some first (docs/benchmarks/whisper-benchmark.md).');
    process.exit(1);
  }

  const workDir = mkdtempSync(join(tmpdir(), 'whisper-eval-'));
  const report: { model: string; rows: Row[] }[] = [];
  try {
    for (const model of models) {
      const modelPath = await ensureModel(model);
      console.log(`\n${model}`);
      const rows: Row[] = [];
      for (const clip of clips) {
        const { text, ms } = await transcribe(modelPath, clip, workDir);
        const wer = wordErrorRate(numbersAsDigits(clip.reference, clip.language), numbersAsDigits(text, clip.language));
        const comparable =
          !args['no-prompt'] &&
          beamSize === undefined &&
          mode === 'end' &&
          clip.phone.model === model &&
          clip.phone.language === clip.language &&
          threads === undefined &&
          !audioCtx;
        const matchesPhone = comparable ? sameWords(text, clip.phone.transcript) : null;
        const amountOk = amountMatches(clip.reference, text, clip.language);
        rows.push({ clip, transcript: text, wer, amountOk, ms, matchesPhone });
        const parity = matchesPhone === false ? '  ≠phone' : '';
        const amountFlag = amountOk === false ? '  ≠amount' : '';
        console.log(`  ${wer.toFixed(2)}  ${clip.id}  ${clip.reference}  →  ${text}${amountFlag}${parity}`);
      }
      report.push({ model, rows });
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }

  console.log('\nModel                          Lang  Clips  Mean WER  Exact  Amounts');
  for (const { model, rows } of report) {
    for (const language of [...new Set(rows.map((r) => r.clip.language))]) {
      const subset = rows.filter((r) => r.clip.language === language);
      const exact = subset.filter((r) => r.wer === 0).length;
      const amounts = subset.filter((r) => r.amountOk !== null);
      const right = amounts.filter((r) => r.amountOk).length;
      console.log(
        `${model.padEnd(30)} ${language.padEnd(5)} ${String(subset.length).padStart(5)}  ${mean(subset.map((r) => r.wer)).toFixed(3).padStart(8)}  ${`${exact}/${subset.length}`.padEnd(5)}  ${right}/${amounts.length}`,
      );
    }
  }

  const parityRows = report.flatMap((r) => r.rows).filter((r) => r.matchesPhone !== null);
  if (parityRows.length) {
    const mismatches = parityRows.filter((r) => !r.matchesPhone);
    console.log(`\nParity with the phone: ${parityRows.length - mismatches.length}/${parityRows.length} clips give the same words.`);
    for (const r of mismatches) console.log(`  ${r.clip.id}  phone: ${r.clip.phone.transcript}  |  desktop: ${r.transcript}`);
  }

  mkdirSync(RESULTS_DIR, { recursive: true });
  const file = join(RESULTS_DIR, `whisper-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(file, JSON.stringify({ args, threads, mode, chunkMs: mode === 'chunked' ? chunkMs : undefined, models: report }, null, 2));
  console.log(`\nReport: ${file}`);
}

main();
