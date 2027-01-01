// Learn more https://docs.expo.io/guides/customizing-metro
const fs = require('node:fs');
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { createVariantSwap } = require('./scripts/variant-resolver');
const { SWAPS } = require('./scripts/variant-swaps');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  buffer: require.resolve('buffer/'),
};

config.resolver.assetExts.push('sql');
config.resolver.assetExts.push('bin');

// Build variants (docs/build-variants.md); the swap table is in scripts/variant-swaps.js.
const swap = createVariantSwap({
  // Unset means dev, and empty means none. Only development bundles are swapped (the resolver checks).
  variant: process.env.BUILD_VARIANT ?? 'dev',
  swaps: SWAPS,
  projectRoot: __dirname,
  fileExists: (relativePath) => fs.existsSync(path.join(__dirname, relativePath)),
});
// With no variant the resolver is left untouched.
if (swap) {
  config.resolver.resolveRequest = (context, moduleName, platform) =>
    swap(context.resolveRequest(context, moduleName, platform), context.originModulePath, context.dev);
}

module.exports = config;
