/** Found by the release-bundle check (`npm run check:release`): it must never be in a normal build. */
export const BUILD_VARIANT_MARKER = '__BUILD_VARIANT_DEV__';

/** How much of each model call is logged: its answer and times, or also the grammar and the full prompt. */
type LogLevel = false | 'answers' | 'full';

function toLogLevel(value: string | undefined): LogLevel {
  return value === 'answers' || value === 'full' ? value : false;
}

/** What the dev variant does, set in `.env` (see `.env.example`). Any other value leaves a flag off. */
export const devFlags = {
  log: toLogLevel(process.env.EXPO_PUBLIC_DEV_ENABLE_LOG),
  /** Save each recording for the Whisper benchmark, and skip the agent. */
  record: process.env.EXPO_PUBLIC_DEV_ENABLE_RECORD === 'true',
};
