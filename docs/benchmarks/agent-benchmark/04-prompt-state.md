# Saved prompt states: agent time on the phone

ZEO-46. Each agent's fixed prompt is read once, saved with llama.rn's `saveSession` and loaded before that agent's call (`src/utils/llama/prompt-states.ts`). Dev build, 4 threads, `EXPO_PUBLIC_DEV_ENABLE_LOG=answers`, on the test phone, 2027-01-01. Speech recognition is not counted; it took 0.9 to 2.1 s in these runs.

## Agent time per message

| Run | Router | Expense agent | Total | Of which writing |
|---|---|---|---|---|
| Before (two messages, ZEO-46 card) | 17.4–17.7 s | 15.2–16.1 s | about 33 s | 3.9–4.2 s |
| Trial code, message 1 | 2.2 s | 3.6 s | 5.8 s | 4.1 s |
| Trial code, message 2 | 2.7 s | 4.2 s | 6.9 s | 5.0 s |
| Built feature, message 1 | 3.1 s | 3.8 s | 6.9 s | 5.0 s |

- Before, no call reused any token. After, each reused its whole fixed prompt (473 and 371 tokens) and read only the message (20 to 22 tokens, 0.7 to 0.8 s).
- The target is 5 s per expense, so it is not met yet, and most of what is left is writing the answers.

## Cost of the states

| | Router | Expense agent |
|---|---|---|
| Reading the prompt to make the state | 15.0 s | 11.8 s |
| Loading it before a call | 20–40 ms | 17–25 ms |
| File size | 26 MB | 25 MB |

## Threads

Two messages per setting, with the saved states. Times are per token, since answers differ in length.

| `n_threads` | Writing | Reading the message |
|---|---|---|
| 2 | about 144 ms | about 38 ms |
| 4 | about 146 ms | about 36 ms |
| 6 | about 140 ms | about 30 ms |

The app uses 2 (user, 2027-01-01): about the same time as 4 with less of the phone. 6 is about half a second faster per message. The measurements above "Threads" were taken with 4.

## Context size

One message per size, 2 threads, each from a fresh process (force stop: after a JavaScript reload the app used more memory, up to 4.3 GB). Memory from `adb shell dumpsys meminfo`.

| `n_ctx` | Writing per token | Total PSS | Native heap PSS | Swap PSS |
|---|---|---|---|---|
| 4096 | about 130 ms | 3.88 GB | 2.50 GB | 0.01 GB |
| 2048 | about 124–132 ms | 3.90 GB | 2.39 GB | 0.08–0.10 GB |
| 1024 | about 125–128 ms | 3.79 GB | 2.40 GB | 0.01 GB |

The app keeps 4096 (user, 2027-01-01): the same speed, and little or no memory gain.

## Also tried

- **GPU** (`n_gpu_layers: 99`, Moto G34, Adreno 619): llama.rn answers `GPU backend is not available`. Its README supports Adreno 700 or newer with `Q4_0` or `Q6_K` files.
- **Grammar without its length limits:** about 127 ms per token against 132–147 ms with them, on one message, so no clear gain.
- **`Q4_0`** (same repo and commit as the app's model, 1.21 GB): about 120–128 ms per token writing and 33 ms reading, against about 130 and 36 with `Q4_K_M`, on two messages. Dropped (user): the eval was stopped partway, when `large-number-08`, which passed 3 of 3 with `Q4_K_M`, had one run routed as `other`.
- **Speculative decoding** (`draft-mtp`, `n_max` 3, `unsloth/Qwen3.5-2B-MTP-GGUF` `Q4_K_M`, two messages): slower. About 190–225 ms per token writing against about 130, about 30% of the drafted tokens accepted, and less of each prompt reused (about 440 and 325 tokens against 473 and 371), so 8.8–9.4 s per message against about 6. llama.rn's other draft kind, with a separate model, doesn't support hybrid models.

## Not measured

- RAM with and without the saved states.
- The time of a later app start, which should only hash the prompts.
- The time to make the states with 2 threads, and what any setting costs in heat or battery.
