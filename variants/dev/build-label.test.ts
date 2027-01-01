import { getBuildLabel } from './build-label';
import { devFlags } from './flags';

jest.mock('./flags', () => ({ devFlags: { log: false, record: false } }));

describe('dev getBuildLabel', () => {
  it.each([
    [false, false, 'DEV'],
    ['answers', false, 'DEV · LOG'],
    ['full', false, 'DEV · LOG-FULL'],
    [false, true, 'DEV · RECORD'],
    ['full', true, 'DEV · LOG-FULL · RECORD'],
  ])('names log=%s record=%s as %s', (log, record, label) => {
    Object.assign(devFlags, { log, record });

    expect(getBuildLabel()).toBe(label);
  });
});
