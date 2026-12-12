import { QWEN_MODEL_NAME, QWEN_MODEL_REVISION, QWEN_MODEL_URL, qwenModelUrl } from './app-config';

describe('qwenModelUrl', () => {
  it('pins the revision to a full commit hash, never a branch name', () => {
    expect(QWEN_MODEL_REVISION).toMatch(/^[0-9a-f]{40}$/);
  });

  it('downloads from the pinned revision over HTTPS', () => {
    expect(qwenModelUrl('model.gguf')).toMatch(
      new RegExp(`^https://huggingface\\.co/[^/]+/[^/]+/resolve/${QWEN_MODEL_REVISION}/model\\.gguf\\?download=true$`),
    );
  });

  it('points the model constant at the configured file', () => {
    expect(QWEN_MODEL_URL).toBe(qwenModelUrl(QWEN_MODEL_NAME));
  });
});
