/** Found by the release-bundle check (`npm run check:release`): it must never be in a normal build. */
export const BUILD_VARIANT_MARKER = '__BUILD_VARIANT_DEV__';

/** What the dev variant does, set in `.env` (see `.env.example`). A flag is on only when it is `true`. */
export const devFlags = {
  /** Log each model call: grammar, full prompt, answer and time. */
  log: process.env.EXPO_PUBLIC_DEV_ENABLE_LOG === 'true',
  /** Save each recording for the Whisper benchmark, and skip the agent. */
  record: process.env.EXPO_PUBLIC_DEV_ENABLE_RECORD === 'true',
};
