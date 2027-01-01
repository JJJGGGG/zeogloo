// Build variants (docs/build-variants.md): per variant, real file → replacement, relative to the
// project root. Read by metro.config.js; variant-swaps.test.ts checks every path exists and
// passes the resolver's startup checks.
const SWAPS = {
  dev: {
    'src/utils/build-label.ts': 'variants/dev/build-label.ts',
    'src/utils/whisper/transcription-tap.ts': 'variants/dev/transcription-tap.ts',
    'src/utils/llama/run-completion.ts': 'variants/dev/run-completion.ts',
  },
};

module.exports = { SWAPS };
