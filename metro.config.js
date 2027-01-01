// Learn more https://docs.expo.io/guides/customizing-metro
const fs = require('node:fs');
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { createVariantSwap, selectVariant } = require('./scripts/variant-resolver');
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
  variant: selectVariant(process.env),
  swaps: SWAPS,
  projectRoot: __dirname,
  fileExists: (relativePath) => fs.existsSync(path.join(__dirname, relativePath)),
});
// Without a variant the resolver is left untouched, so the normal build is exactly as before.
if (swap) {
  config.resolver.resolveRequest = (context, moduleName, platform) =>
    swap(context.resolveRequest(context, moduleName, platform), context.originModulePath, context.dev);
}

module.exports = config;
