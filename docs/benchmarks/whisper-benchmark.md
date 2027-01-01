# Whisper benchmark

How to measure speech recognition accuracy, and how to repeat it after a change. Accuracy is
measured on the computer; speed and RAM are checked by hand on the phone (see
`.claude/rules/dev-tooling.md`).

## When to rerun it

- Changing the Whisper model (`WHISPER_MODEL_NAME` in `src/config/app-config.ts`).
- Changing the prompt or the entity list (`src/utils/whisper/whisper-prompt.ts`,
  `whisper-entities.ts`).
- Changing the decoding options (`src/utils/whisper/transcribe-options.ts`) or the padding (`PAD_MS` in
  `src/utils/audio/pad-pcm.ts`).
- Upgrading `whisper.rn`: rebuild whisper-cli at the whisper.cpp version it bundles (below).
- Adding clips for a new kind of phrase, or one that failed in real use.

Run it before and after the change, and compare.

## How it works

```
phone (dev build variant with EXPO_PUBLIC_DEV_ENABLE_RECORD=true)
  record button → same mic pipeline as the app → Whisper → clip saved, agent skipped
        │  adb
        ▼
npm run eval:whisper:add  → evals/whisper/clips/<id>.wav (local only) + clips.json (committed)
        ▼
npm run eval:whisper      → whisper-cli with the app's padding and options → WER per model × language
```

- **Clips come from the app itself**, never from another recorder app, so they have the same
  mic source, sample rate and pre-roll as what the app sends to Whisper.
- **The evaluator uses the app's code:** `padPcm16` + `buildTranscribeOptions(language)` (prompt,
  entities, beam size, temperature). Changing those files changes both the app and the benchmark.
- **Same engine version:** whisper-cli is built from whisper.cpp **1.9.6** at commit `9f255e3` (not the `v1.9.6` tag), the one inside
  `whisper.rn` 0.8.0-rc.4 (`node_modules/whisper.rn/vendor/VERSIONS`). Options
  the app doesn't set come from the same whisper.cpp defaults and are passed explicitly
  (`evals/whisper/cli-args.ts`).
- **Parity check:** each clip stores what the phone transcribed, and the language it decoded with.
  When the evaluator runs the same model with the app's options (no `--beam`, `--threads`,
  `--no-prompt` or `--mode chunked`), it reports how many clips give
  the same words as the phone (clips the phone decoded in another language are left out).
  - **Don't expect every clip to match.** The phone computes on ARM and the computer on x86; beam
    search turns tiny numeric differences into one-word changes ("Le dio" / "Se dio") that go
    both ways. First run (2026-11-26, `ggml-small`, 17 `es` clips): 6/17 identical, but mean WER
    0.203 on the desktop vs 0.211 on the phone.
  - **What to check:** the phone's mean WER (its stored transcripts against the references) is
    close to the desktop's. A gap of more than about 0.03 means the setup drifted: compare the
    params in whisper.rn's `RNWhisperJSI.cpp` (`createTranscribeConfig`) with whisper-cli's
    `examples/cli/cli.cpp`. Example: `-nt` looks like an output flag but sets `no_timestamps`,
    which changes decoding; with it the desktop scored 0.035 better than the phone.
  - **Reading results:** treat model differences under about 0.03 WER as a tie.
- **WER** (`evals/whisper/wer.ts`): word-level edit distance divided by the reference length,
  after lowercasing and removing punctuation. Accents count as errors. Numbers are first written in
  digits with the app's amount reader, so "doce mil" and "12.000" are equal; the results dated
  2026-11-26 were scored without this.
- **Amounts** (`evals/whisper/amounts.ts`): the largest number in the transcript, read by the app's
  amount reader, equals the largest in the reference, so digits and words count the same. Clips
  with no number are left out.

## Setup (once)

1. Build whisper-cli at the version whisper.rn bundles:
   ```sh
   git init whisper.cpp
   cd whisper.cpp
   git fetch --depth 1 https://github.com/ggml-org/whisper.cpp.git 9f255e3bcee6300e98c70815cb2b6ff95b30135a
   git checkout FETCH_HEAD
   cmake -B build -DCMAKE_BUILD_TYPE=Release
   cmake --build build -j --config Release --target whisper-cli parakeet-cli
   ```
   `parakeet-cli` is found the same way, with `--parakeet-bin` or `PARAKEET_CLI`.
   Then put `build/bin/whisper-cli` on the `PATH`, or pass `--bin`, or set `WHISPER_CLI`.
2. `adb` (Android platform tools) and, to listen to clips while importing, `ffplay` (ffmpeg).
3. A debug build on the phone (`npm run android`). `adb run-as` only works on debug builds.
   To connect the phone (wireless or USB), see `docs/testing_on_phone.md`.

## Add clips

1. Set `EXPO_PUBLIC_DEV_ENABLE_RECORD=true` in `.env` and start the dev server with `npm start` (see
   `docs/build-variants.md`), and open the debug build already on the phone; no native rebuild is
   needed. Each recording is transcribed and saved in `files/whisper-clips/` on the phone: the
   transcript shows as your message and the reply is "No te puedo ayudar con eso."
   (the agent is off). A failed save shows the error banner instead.
2. Choose the language in the drawer, then record each phrase with the normal button.
   Conditions as in real use: phone held normally, quiet room, normal speed.
3. `npm run eval:whisper:add` (phone connected). For each clip it plays the audio, shows what
   Whisper heard, and asks for the reference:
   - Enter: the transcript is exactly right. `p`: play again. `s`: skip (stays on the phone).
     `d`: discard (deleted from the phone).
   - Type **exactly** what was said: accents (`gasté`, `miércoles`) and **numbers in words**
     ("cuatro mil quinientos", not "4.500").
   - Imported clips get ids `es-001`, `en-001`, … and are deleted from the phone.
4. Set the flag back to `false`, restart with `npm start`, and commit `clips.json`. The `.wav` files stay on your
   computer: they are recordings of your voice, so they are gitignored.

## Record your own clips

The repo has the phrases but not the audio, so a fresh clone needs its own recordings before
`npm run eval:whisper` can run.

- **Phrases:** each entry in `evals/whisper/clips.json` has the phrase to say in `reference` and
  the file name in `file`.
- **File names:** `evals/whisper/clips/<id>.wav`, matching the entry's `id`: `es-001.wav` …
  `es-017.wav`, `en-001.wav` … `en-017.wav`.
- **Format:** WAV, 16 kHz, mono, 16-bit PCM, with no added silence (the evaluator adds the app's
  padding). Any other format is rejected. To convert a recording:
  `ffmpeg -i input.m4a -ar 16000 -ac 1 -c:a pcm_s16le evals/whisper/clips/es-001.wav`.
- **Partial sets:** a missing file stops the run, so run only the clips you have with
  `--only es-001,es-002`.
- **Limits:** recording through the app with the `RECORD` flag is still the most faithful option (see
  "How it works"). The parity check compares against the phone transcripts stored in
  `clips.json`, which came from the original recordings, so ignore it for your own clips.

## Run

```sh
npm run eval:whisper                                   # all clips, default models
npm run eval:whisper -- --models ggml-small.bin        # one model
npm run eval:whisper -- --language es --only es-001,es-004
npm run eval:whisper -- --beam 1                       # benchmark only, see below
npm run eval:whisper -- --threads 2                    # benchmark only, see below
npm run eval:whisper -- --no-prompt                    # measure what the prompt is worth
npm run eval:whisper -- --audio-ctx auto               # benchmark only, see below
npm run eval:whisper -- --models ggml-parakeet-ultra-0.6b-q8_0.bin --parakeet-bin <path>
npm run eval:whisper -- --mode chunked --chunk-ms 3000 # benchmark only, see below
```

Without flags, a run uses the app's options, so it measures what ships; the first output line
shows the threads, beam and mode.

### Threads (benchmark only)

The app leaves the thread count to whisper.rn (4 on 8-core phones). `maxThreads: 2` was timed on
the phone on 2026-11-26 (moto g34, `ggml-small`): ~14 s, the same as 4 threads, so the app
setting was removed. `--threads` stays here to try other counts on the desktop.

### Audio window (benchmark only)

Whisper encodes 30 s even for a short clip. `--audio-ctx auto` fits the window to each clip with the
formula of whisper.rn's `audioCtx: 'auto'`; the app doesn't pass it yet.

### Parakeet (benchmark only)

A model with "parakeet" in its name runs with parakeet-cli, built from the same commit. It takes no
language and no prompt. Parakeet Ultra is a community conversion, pinned in `whisper.eval.ts`.

### Beam size (benchmark only)

The app always uses beam 5 (`src/utils/whisper/transcribe-options.ts`); `--beam` overrides it
here only. Beam 1 was measured on 2026-11-26 (rows in the results table): accuracy within noise for
small and turbo, but only 2–8% faster on the desktop, because the encoder (a full 30 s window
per pass) takes most of the time. Not worth a setting in the app.

### Chunked transcription (benchmark only)

`--mode chunked` cuts each clip into `--chunk-ms` pieces, transcribes each one alone (padded)
and joins the texts (`evals/whisper/chunks.ts`). The idea: transcribe while the user is still
speaking, so only the last chunk is left after release, and show the text as it arrives.

The app had this mode briefly and it was removed on 2026-11-26 because accuracy dropped too much
(`ggml-small`, 17 `es` clips): WER 0.203 for one pass after release, **0.473** with 3 s chunks,
**0.685** with 2 s chunks. Words were cut at the edges ("por 19 pesos. 9.990 pesos"), and Whisper
invented text on short tails ("Soy Nautilus") or copied prompt words ("en otros" → "en comida").

To revisit it, try fixes here first and compare WER: don't transcribe a very short tail alone,
overlap chunks, cut at silences (whisper.rn's `WhisperVadContext`), or use the previous chunk's
text as the prompt. It's only worth it on the phone if a pass is faster than `chunkMs`;
otherwise chunks pile up while recording and the wait after release doesn't shrink.

Models download once into `evals/models/` (gitignored). The default list is `DEFAULT_MODELS` in
`evals/whisper/whisper.eval.ts`. To try a keyword or prompt change, edit the app files and rerun:
whatever wins is already what the app ships.

Output: one line per clip (`WER  id  reference → transcript`, `≠phone` on a parity mismatch),
then mean WER and exact matches per model × language, then the parity summary. A full JSON
report goes to `evals/results/` (gitignored).

Reading the results:
- Judge Spanish first; it's the default language.
- Look at the transcripts, not only the WER.
- Desktop timings mean nothing for the phone.

## Check speed and RAM on the phone (by hand)

For each shortlisted model:

1. Set `WHISPER_MODEL_NAME` and run the app (`npm run android`).
2. Say 3–5 phrases and read the Metro log: `[whisper] <model> <lang> <ms>: <transcript>`. With
   the benchmark flag on, each imported clip also stores this time (`phone.transcribeMs`).
   Target: transcript visible at most **5 s** after releasing the button. No model reached it on
   the test phone; the app accepts ~15 s with a visible "Transcribing…" state (see Results).
3. RAM with Whisper and Qwen loaded (record once, let the agent answer once):
   `adb shell dumpsys meminfo com.jjjgggg.zeogloo`, read TOTAL PSS. Test device:
   8 GB RAM.

## Phrase set

The first recording session uses 17 phrases per language. An expense has a name, an amount and
a date; about half the phrases say a date (the app defaults to today). The English set mirrors
the Spanish one, so both languages have the same difficulty.

### Spanish

| # | Phrase | Tests |
|---|---|---|
| 1 | Registra un gasto por cuatro mil quinientos pesos en comida | The original failure |
| 2 | Hoy gasté doce mil pesos en Uber Eats | Entity in prompt, "hoy" |
| 3 | Pedí una pizza en Papa Johns por diecinueve mil novecientos noventa pesos | Entity + long amount |
| 4 | Mañana me cobran Netflix, siete mil cuatrocientos pesos | Name not in prompt, future date |
| 5 | Anota un gasto de ochenta y cinco mil pesos en el Jumbo | Chilean store |
| 6 | Ayer gasté tres mil doscientos pesos en un completo | "ayer", Chilean food word |
| 7 | Anteayer pagué quince mil pesos en remedios en la farmacia | "anteayer" |
| 8 | El miércoles pasado gasté ocho mil pesos en una entrada al teatro, categoría entretención | Weekday + "pasado" |
| 9 | El viernes pagué cuarenta y dos mil pesos en bencina en la Copec | Weekday + brand |
| 10 | El tres de noviembre compré paracetamol por dos mil quinientos pesos | Explicit date, medical word |
| 11 | Registra un gasto de un millón doscientos mil pesos en otros | Large amount |
| 12 | Gasté novecientos pesos en un pan | Small amount |
| 13 | El lunes pasado pagué la consulta del doctor, treinta y cinco mil pesos | Pause after "doctor" |
| 14 | No, eran cinco mil | Amount correction |
| 15 | No, fue el martes | Date correction |
| 16 | ¿Cuál fue mi último gasto? | Question |
| 17 | Oye, hoy en la mañana gasté seis mil setecientos cincuenta en un café en Starbucks | Fast, casual, no "pesos"; "mañana" = morning |

Say 1 and 17 a bit faster than the rest.

### English

| # | Phrase |
|---|---|
| 1 | Register an expense of four thousand five hundred pesos for food |
| 2 | Today I spent twelve thousand pesos on Uber Eats |
| 3 | I ordered a pizza from Papa Johns for nineteen thousand nine hundred ninety pesos |
| 4 | Netflix charges me seven thousand four hundred pesos tomorrow |
| 5 | Add an expense of eighty-five thousand pesos at Jumbo |
| 6 | Yesterday I spent three thousand two hundred pesos on a completo |
| 7 | The day before yesterday I paid fifteen thousand pesos for medicine at the pharmacy |
| 8 | Last Wednesday I spent eight thousand pesos on a theater ticket, category entertainment |
| 9 | On Friday I paid forty-two thousand pesos for gas at Copec |
| 10 | On November third I bought paracetamol for two thousand five hundred pesos |
| 11 | Register an expense of one million two hundred thousand pesos in other |
| 12 | I spent nine hundred pesos on bread |
| 13 | Last Monday I paid for the doctor's appointment, thirty-five thousand pesos |
| 14 | No, it was five thousand |
| 15 | No, it was on Tuesday |
| 16 | What was my last expense? |
| 17 | Hey, this morning I spent six thousand seven hundred fifty on a coffee at Starbucks |

Out of scope for now: slang ("lucas", "palos") and noisy rooms.

## Results

Add a row per model × language for each run that informs a decision. Mean WER and exact matches
come from `npm run eval:whisper`; phone ms and RAM are measured by hand.

| Date | Model | Lang | Clips | Mean WER | Exact | Phone ms | RAM (PSS) | Notes |
|---|---|---|---|---|---|---|---|---|
| 2026-11-26 | ggml-small.bin | es | 17 | 0.203 | 4/17 | ~13 900 | | **Chosen (2026-11-26):** the only model fast enough on the phone; same time with 2 threads. Phone WER 0.211. Real mishearings: "Se dio" (pedí), "Anta y herpa" (anteayer), "vencina", "seiscientos" (setecientos). Often writes digits |
| 2026-11-26 | ggml-small.bin | en | 17 | 0.182 | 5/17 | ~13 900 | | Decoded as `es` on the phone, so no phone WER. "Parasita model", "Spitarbox", digits |
| 2026-11-26 | ggml-medium-q5_0.bin | es | 17 | 0.129 | 6/17 | ~65 000 | | **Ruled out: too slow on the phone** (1 phrase, default threads). "Anta Yerpa" (anteayer), "nuevecientos", digits in 4 clips. Desktop about 3.5× slower than small |
| 2026-11-26 | ggml-medium-q5_0.bin | en | 17 | 0.027 | 13/17 | | | Ties with turbo |
| 2026-11-26 | ggml-large-v3-turbo-q5_0.bin | es | 17 | 0.077 | 8/17 | ~119 000 | | **Ruled out: too slow on the phone** (1 phrase, es-001, default threads). Best in `es`. Numbers in words except "3", "35 mil", "750". Left: "Antayer payé", "benzina", "pan" → "par", missing accent on "gasté". Desktop about 5.4× slower than small |
| 2026-11-26 | ggml-large-v3-turbo-q5_0.bin | en | 17 | 0.038 | 13/17 | | | Ties with medium |
| 2026-11-26 | ggml-small.bin, beam 1 | es | 17 | 0.194 | 4/17 | | | Ties with beam 5. Desktop only ~5% faster: the encoder dominates |
| 2026-11-26 | ggml-small.bin, beam 1 | en | 17 | 0.197 | 4/17 | | | Ties with beam 5 |
| 2026-11-26 | ggml-medium-q5_0.bin, beam 1 | es | 17 | 0.163 | 6/17 | | | +0.034 vs beam 5 (edge of noise) |
| 2026-11-26 | ggml-medium-q5_0.bin, beam 1 | en | 17 | 0.052 | 12/17 | | | +0.025 vs beam 5 |
| 2026-11-26 | ggml-large-v3-turbo-q5_0.bin, beam 1 | es | 17 | 0.093 | 8/17 | | | Ties with beam 5; the extra errors are mostly digits ("19 mil 990"). Desktop ~2% faster |
| 2026-11-26 | ggml-large-v3-turbo-q5_0.bin, beam 1 | en | 17 | 0.042 | 12/17 | | | Ties with beam 5; digits in 2 clips, fixes en-006 |
