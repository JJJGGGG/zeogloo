// Build variants (docs/build-variants.md): swaps a resolved module for its variant's replacement.
// Pure (no Metro, no env, no fs), so metro.config.js stays thin and the rules are unit-tested.
const path = require('node:path');

const toPosix = (filePath) => filePath.split(path.sep).join('/');

function checkSwapTable(variant, table, fileExists) {
  for (const [real, replacement] of Object.entries(table)) {
    if (!real.startsWith('src/utils/')) {
      throw new Error(`BUILD_VARIANT "${variant}": swaps only target src/utils/ adapters, not ${real}.`);
    }
    if (!replacement.startsWith(`variants/${variant}/`)) {
      throw new Error(`BUILD_VARIANT "${variant}": replacement ${replacement} must live in variants/${variant}/.`);
    }
    if (!fileExists(real) || !fileExists(replacement)) {
      throw new Error(`BUILD_VARIANT "${variant}": swap ${real} → ${replacement} names a missing file.`);
    }
  }
}

/**
 * The variant to build: BUILD_VARIANT when set (empty means none), else `dev` in development only, so a
 * release never defaults to a variant. Expo sets NODE_ENV from the command's mode before it loads Metro.
 */
function selectVariant(env) {
  return env.BUILD_VARIANT ?? (env.NODE_ENV === 'development' ? 'dev' : undefined);
}

/**
 * Returns `swap(resolution, originModulePath, dev)`, which, in a dev bundle only, maps Metro's normal resolution of a request
 * to the variant's replacement file when the resolved path is in the variant's swap table,
 * or null when no variant is set (the normal build keeps Metro's resolver untouched).
 * `swaps` maps each variant to { 'src/utils/real.ts': 'variants/<name>/real.ts' }, relative to
 * `projectRoot`; `fileExists` takes such a relative path. An unknown variant or a bad table throws.
 */
function createVariantSwap({ variant, swaps, projectRoot, fileExists }) {
  if (!variant) return null;
  if (!Object.hasOwn(swaps, variant)) {
    throw new Error(`Unknown BUILD_VARIANT "${variant}". Known variants: ${Object.keys(swaps).join(', ')}.`);
  }
  const table = swaps[variant];
  checkSwapTable(variant, table, fileExists);
  const relative = (filePath) => toPosix(path.relative(projectRoot, filePath));

  return (resolution, originModulePath, dev) => {
    // A release bundle never gets variant code, even with BUILD_VARIANT set.
    if (!dev || resolution.type !== 'sourceFile') return resolution;
    const real = relative(resolution.filePath);
    if (!Object.hasOwn(table, real)) return resolution;
    const replacement = table[real];
    // The replacement would resolve to itself; only `import type` of the real module is allowed.
    if (relative(originModulePath) === replacement) {
      throw new Error(`${replacement} imports ${real}, the module it replaces. Use import type only.`);
    }
    return { type: 'sourceFile', filePath: path.join(projectRoot, replacement) };
  };
}

module.exports = { createVariantSwap, selectVariant };
