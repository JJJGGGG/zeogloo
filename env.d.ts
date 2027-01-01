export { };

// Types for vars read from `.env` (EXPO_PUBLIC_* vars are inlined into the app bundle,
// so never put a real secret behind that prefix). Fixed settings live in src/config/app-config.ts.
declare global {
  namespace NodeJS {
    interface ProcessEnv {
      /** SQLite database file name (defaults to `voice_ai.db`). */
      EXPO_PUBLIC_DB_NAME?: string;
      /** Dev variant only: `'answers'` logs each model answer and its times, `'full'` also the grammar and prompt. */
      EXPO_PUBLIC_DEV_ENABLE_LOG?: string;
      /** Dev variant only: `'true'` saves recordings for the Whisper benchmark and skips the agent. */
      EXPO_PUBLIC_DEV_ENABLE_RECORD?: string;
    }
  }
}
