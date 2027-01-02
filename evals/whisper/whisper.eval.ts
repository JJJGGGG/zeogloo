/**
 * Speech-to-text benchmark on the desktop. Runs every recorded clip through parakeet-cli (whisper.cpp at commit
 * 9f255e3, the version inside whisper.rn) with the app's own padding and threads, and scores the transcripts
 * with WER and amounts. See docs/benchmarks/whisper-benchmark.md.
 *
 *   npm run eval:whisper -- [--models a.bin,b.bin] [--only es-001,en-002] [--language es]
 *                           [--threads 4] [--bin /path/to/parakeet-cli]
 *
 * Without flags a run measures what ships. `--threads` overrides the app's count (benchmark only). The binary
 * can also come from PARAKEET_CLI.
 */
import { WHISPER_MODEL_NAME, WHISPER_MODEL_SHA256, whisperModelUrl } from '@/config/app-config';
import { padPcm16 } from '@/utils/audio/pad-pcm';
import { TRANSCRIBE_OPTIONS } from '@/utils/whisper/transcribe-options';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { parseArgs, promisify } from 'node:util';
import { amountMatches, numbersAsDigits } from './amounts';
import { buildParakeetCliArgs, parseCliOutput } from './cli-args';
import { Clip, CLIPS_DIR, loadClips } from './clips';
import { pcmToWav, SAMPLE_RATE, wavToPcm } from './wav';
import { normalizeWords, wordErrorRate } from './wer';

const run = promisify(execFile);

/** Compared by default. Another model of the pinned repo can be named with --models. */
const DEFAULT_MODELS = [WHISPER_MODEL_NAME];
const MODELS_DIR = join(__dirname, '..', 'models');
const RESULTS_DIR = join(__dirname, '..', 'results');

const { values: args } = parseArgs({
  options: {
    models: { type: 'string' },
    only: { type: 'string' },
    language: { type: 'string' },
    threads: { type: 'string' },
    bin: { type: 'string', default: process.env.PARAKEET_CLI ?? 'parakeet-cli' },
  },
});

const models = args.models?.split(',') ?? DEFAULT_MODELS;
const only = args.only?.split(',');
/** Benchmark-only override of the app's thread count; parity is skipped when it's set. */
const threads = args.threads ? Number(args.threads) : undefined;
if (threads !== undefined && !(Number.isInteger(threads) && threads > 0)) {
  console.error('--threads must be a positive integer.');
  process.exit(1);
}

type Row = { clip: Clip; transcript: string; wer: number; amountOk: boolean | null; ms: number; matchesPhone: boolean | null };

async function ensureModel(name: string): Promise<string> {
  const path = join(MODELS_DIR, name);
  if (existsSync(path)) return path;

  mkdirSync(MODELS_DIR, { recursive: true });
  console.log(`Downloading ${name}…`);
  const res = await fetch(whisperModelUrl(name));
  if (!res.ok || !res.body) throw new Error(`Download of ${name} failed: ${res.status}`);
  await pipeline(Readable.fromWeb(res.body as any), createWriteStream(`${path}.part`));
  if (name === WHISPER_MODEL_NAME) {
    const hash = createHash('sha256');
    await pipeline(createReadStream(`${path}.part`), hash);
    if (hash.digest('hex') !== WHISPER_MODEL_SHA256) {
      rmSync(`${path}.part`);
      throw new Error(`${name} doesn't match its pinned SHA-256.`);
    }
  }
  renameSync(`${path}.part`, path);
  return path;
}

/** One parakeet-cli pass, on the audio exactly as the app hands it to the model (with its padding). */
async function transcribe(modelPath: string, clip: Clip, workDir: string): Promise<{ text: string; ms: number }> {
  const pcm = wavToPcm(readFileSync(join(CLIPS_DIR, clip.file)));
  const wavFile = join(workDir, `${clip.id}.wav`);
  const startedAt = Date.now();
  writeFileSync(wavFile, pcmToWav(new Uint8Array(padPcm16(pcm, SAMPLE_RATE))));
  const cliArgs = buildParakeetCliArgs(modelPath, wavFile, threads ?? TRANSCRIBE_OPTIONS.maxThreads);
  const { stdout } = await run(args.bin!, cliArgs, { maxBuffer: 1 << 20 });
  return { text: parseCliOutput(stdout), ms: Date.now() - startedAt };
}

const mean = (values: number[]) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : NaN);
const sameWords = (a: string, b: string) => normalizeWords(a).join(' ') === normalizeWords(b).join(' ');

async function cliExists(): Promise<boolean> {
  try {
    await run(args.bin!, ['--help']);
    return true;
  } catch (err) {
    // Only a missing binary counts; --help exiting non-zero is fine.
    return (err as NodeJS.ErrnoException).code !== 'ENOENT';
  }
}

async function main() {
  if (!(await cliExists())) {
    console.error(`parakeet-cli not found at "${args.bin}". Build it (docs/benchmarks/whisper-benchmark.md) and pass --bin or PARAKEET_CLI.`);
    process.exit(1);
  }

  console.log(`Threads: ${threads ?? `${TRANSCRIBE_OPTIONS.maxThreads} (app)`}`);
  const clips = loadClips().filter((c) => (!only || only.includes(c.id)) && (!args.language || c.language === args.language));
  if (clips.length === 0) {
    console.error('No clips to run. Record some first (docs/benchmarks/whisper-benchmark.md).');
    process.exit(1);
  }

  const workDir = mkdtempSync(join(tmpdir(), 'speech-eval-'));
  const report: { model: string; rows: Row[] }[] = [];
  try {
    for (const model of models) {
      const modelPath = await ensureModel(model);
      console.log(`\n${model}`);
      const rows: Row[] = [];
      for (const clip of clips) {
        const { text, ms } = await transcribe(modelPath, clip, workDir);
        const wer = wordErrorRate(numbersAsDigits(clip.reference, clip.language), numbersAsDigits(text, clip.language));
        const comparable = clip.phone.model === model && threads === undefined;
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
  writeFileSync(file, JSON.stringify({ args, threads: threads ?? TRANSCRIBE_OPTIONS.maxThreads, models: report }, null, 2));
  console.log(`\nReport: ${file}`);
}

main();
