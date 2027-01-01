import path from 'node:path';

jest.mock('expo/metro-config', () => ({ getDefaultConfig: () => ({ resolver: { assetExts: [] } }) }));

const projectRoot = path.join(__dirname, '..');
const realFile = path.join(projectRoot, 'src/utils/build-label.ts');
const devFile = path.join(projectRoot, 'variants/dev/build-label.ts');
const originalVariant = process.env.BUILD_VARIANT;

/** Loads metro.config.js with this BUILD_VARIANT and returns the file a bundle gets for the build label. */
function bundledFile(variant: string | undefined, dev: boolean) {
  if (variant === undefined) delete process.env.BUILD_VARIANT;
  else process.env.BUILD_VARIANT = variant;
  let config: any;
  jest.isolateModules(() => {
    config = require('../metro.config');
  });
  const resolveRequest = () => ({ type: 'sourceFile', filePath: realFile });
  const context = { dev, originModulePath: path.join(projectRoot, 'src/app/_layout.tsx'), resolveRequest };
  const resolve = config.resolver.resolveRequest;
  return (resolve ? resolve(context, '@/utils/build-label', 'android') : resolveRequest()).filePath;
}

describe('metro.config.js build variant', () => {
  afterAll(() => {
    if (originalVariant === undefined) delete process.env.BUILD_VARIANT;
    else process.env.BUILD_VARIANT = originalVariant;
  });

  it('keeps a release bundle on the real files, even with BUILD_VARIANT set to dev', () => {
    expect(bundledFile('dev', false)).toBe(realFile);
    expect(bundledFile(undefined, false)).toBe(realFile);
  });

  it('uses the dev variant in a development bundle when BUILD_VARIANT is unset or dev', () => {
    expect(bundledFile(undefined, true)).toBe(devFile);
    expect(bundledFile('dev', true)).toBe(devFile);
  });

  it('runs the normal app with an empty BUILD_VARIANT', () => {
    expect(bundledFile('', true)).toBe(realFile);
  });
});
