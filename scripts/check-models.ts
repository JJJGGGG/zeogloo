// Checks that each model the app downloads is the file Hugging Face serves at the pinned commit.
// Uses the network, so it is not part of `npm test`; run it with `npm run check:models` when a model or
// its revision changes.
import {
  QWEN_MODEL_REVISION,
  QWEN_MODEL_SHA256,
  QWEN_MODEL_SIZE_BYTES,
  QWEN_MODEL_URL,
  WHISPER_MODEL_REVISION,
  WHISPER_MODEL_SHA256,
  WHISPER_MODEL_SIZE_BYTES,
  WHISPER_MODEL_URL,
} from '../src/config/app-config';

const MODELS = [
  {
    name: 'Whisper',
    url: WHISPER_MODEL_URL,
    revision: WHISPER_MODEL_REVISION,
    sizeBytes: WHISPER_MODEL_SIZE_BYTES,
    sha256: WHISPER_MODEL_SHA256,
  },
  {
    name: 'Qwen',
    url: QWEN_MODEL_URL,
    revision: QWEN_MODEL_REVISION,
    sizeBytes: QWEN_MODEL_SIZE_BYTES,
    sha256: QWEN_MODEL_SHA256,
  },
];

/** One problem line when the header is missing or differs from the expected value; nothing when it matches. */
function checkHeader(response: Response, header: string, label: string, expected: string, clean = (value: string) => value) {
  const raw = response.headers.get(header);
  if (raw === null) return `header ${header} is missing, so the ${label} could not be checked`;
  const served = clean(raw);
  return served !== expected && `${label} is ${served}, expected ${expected}`;
}

/** Prints the result for one model and returns whether it matches. */
async function checkModel({ name, url, revision, sizeBytes, sha256 }: (typeof MODELS)[number]) {
  // The redirect response carries the file's commit, size and SHA-256 headers; the file itself is not downloaded.
  const response = await fetch(url, { method: 'HEAD', redirect: 'manual' });
  const problems = [
    response.status !== 302 && `expected a redirect (302), got ${response.status}`,
    checkHeader(response, 'x-repo-commit', 'commit', revision),
    checkHeader(response, 'x-linked-size', 'size', String(sizeBytes)),
    checkHeader(response, 'x-linked-etag', 'SHA-256', sha256, (value) => value.replace(/"/g, '')),
  ].filter(Boolean);

  if (problems.length) {
    console.error(`${name} model check failed:\n- ${problems.join('\n- ')}`);
    return false;
  }
  console.log(`${name} model OK: commit ${revision}, ${sizeBytes} bytes, SHA-256 ${sha256}`);
  return true;
}

async function main() {
  const results = await Promise.all(MODELS.map(checkModel));
  if (results.includes(false)) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
