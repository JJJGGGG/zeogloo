import type * as Real from '@/utils/build-label';
import { devFlags } from './flags';

/** Found by the release-bundle check (`npm run check:release`): it must never be in a normal build. */
export const BUILD_VARIANT_MARKER = '__BUILD_VARIANT_DEV__';

/** Names the dev variant and its active flags in the drawer's version line. */
export const getBuildLabel: typeof Real.getBuildLabel = () =>
  ['DEV', devFlags.log && 'LOG', devFlags.record && 'RECORD'].filter(Boolean).join(' · ');
