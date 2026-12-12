// Checks that the model the app downloads is the file Hugging Face serves at the pinned commit.
// Uses the network, so it is not part of `npm test`; run it with `npm run check:models` when the model or
// its revision changes.
import { QWEN_MODEL_REVISION, QWEN_MODEL_SHA256, QWEN_MODEL_SIZE_BYTES, QWEN_MODEL_URL } from '../src/config/app-config';

/** One problem line when the header is missing or differs from the expected value; nothing when it matches. */
function checkHeader(response: Response, header: string, label: string, expected: string, clean = (value: string) => value) {
  const raw = response.headers.get(header);
  if (raw === null) return `header ${header} is missing, so the ${label} could not be checked`;
  const served = clean(raw);
  return served !== expected && `${label} is ${served}, expected ${expected}`;
}

async function main() {
  // The redirect response carries the file's commit, size and SHA-256 headers; the file itself is not downloaded.
  const response = await fetch(QWEN_MODEL_URL, { method: 'HEAD', redirect: 'manual' });
  const problems = [
    response.status !== 302 && `expected a redirect (302), got ${response.status}`,
    checkHeader(response, 'x-repo-commit', 'commit', QWEN_MODEL_REVISION),
    checkHeader(response, 'x-linked-size', 'size', String(QWEN_MODEL_SIZE_BYTES)),
    checkHeader(response, 'x-linked-etag', 'SHA-256', QWEN_MODEL_SHA256, (value) => value.replace(/"/g, '')),
  ].filter(Boolean);

  if (problems.length) {
    console.error(`Qwen model check failed:\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`Qwen model OK: commit ${QWEN_MODEL_REVISION}, ${QWEN_MODEL_SIZE_BYTES} bytes, SHA-256 ${QWEN_MODEL_SHA256}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
