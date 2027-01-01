import { createVariantSwap, selectVariant } from './variant-resolver';

const projectRoot = '/project';
const swaps = { bench: { 'src/utils/real.ts': 'variants/bench/real.ts' } };
const fileExists = () => true;
const sourceFile = (filePath: string) => ({ type: 'sourceFile', filePath });
const origin = '/project/src/features/agent/provider.tsx';

function benchSwap(table: Record<string, string> = swaps.bench, exists: (path: string) => boolean = fileExists) {
  const swap = createVariantSwap({ variant: 'bench', swaps: { bench: table }, projectRoot, fileExists: exists });
  if (!swap) throw new Error('expected a swap for bench');
  return swap;
}

describe('createVariantSwap', () => {
  it('swaps a resolved file that is in the variant table', () => {
    expect(benchSwap()(sourceFile('/project/src/utils/real.ts'), origin, true)).toEqual(sourceFile('/project/variants/bench/real.ts'));
  });

  it('swaps nothing in a release bundle', () => {
    const real = sourceFile('/project/src/utils/real.ts');
    expect(benchSwap()(real, origin, false)).toBe(real);
  });

  it('leaves files outside the table and non-source resolutions unchanged', () => {
    const swap = benchSwap();
    const other = sourceFile('/project/src/utils/other.ts');
    const asset = { type: 'assetFiles', filePaths: ['/project/src/utils/real.ts'] };
    expect(swap(other, origin, true)).toBe(other);
    expect(swap(asset, origin, true)).toBe(asset);
  });

  it('throws on an unknown variant, including inherited object keys', () => {
    for (const variant of ['nope', 'constructor']) {
      expect(() => createVariantSwap({ variant, swaps, projectRoot, fileExists })).toThrow(`Unknown BUILD_VARIANT "${variant}"`);
    }
  });

  it('returns null when no variant is set, so Metro keeps its own resolver', () => {
    for (const variant of [undefined, '']) {
      expect(createVariantSwap({ variant, swaps, projectRoot, fileExists })).toBeNull();
    }
  });

  it('throws when a replacement imports the module it replaces', () => {
    expect(() => benchSwap()(sourceFile('/project/src/utils/real.ts'), '/project/variants/bench/real.ts', true)).toThrow(
      'variants/bench/real.ts imports src/utils/real.ts, the module it replaces',
    );
  });

  it('rejects a swap of a file outside src/utils/', () => {
    expect(() => benchSwap({ 'src/features/agent/hooks.ts': 'variants/bench/hooks.ts' })).toThrow('swaps only target src/utils/');
  });

  it("rejects a replacement outside the variant's folder", () => {
    expect(() => benchSwap({ 'src/utils/real.ts': 'variants/other/real.ts' })).toThrow('must live in variants/bench/');
  });

  it('rejects a swap that names a missing file', () => {
    expect(() => benchSwap(swaps.bench, (path) => path !== 'variants/bench/real.ts')).toThrow('names a missing file');
  });
});

describe('selectVariant', () => {
  it('defaults to dev in development only, never in a release', () => {
    expect(selectVariant({ NODE_ENV: 'development' })).toBe('dev');
    for (const NODE_ENV of ['production', 'test', undefined]) {
      expect(selectVariant({ NODE_ENV })).toBeUndefined();
    }
  });

  it('takes BUILD_VARIANT over the default, and an empty one means none', () => {
    expect(selectVariant({ NODE_ENV: 'development', BUILD_VARIANT: 'e2e' })).toBe('e2e');
    expect(selectVariant({ NODE_ENV: 'development', BUILD_VARIANT: '' })).toBe('');
  });
});
