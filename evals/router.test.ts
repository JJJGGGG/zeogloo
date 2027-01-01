import { expectedCategory } from './router';

describe('expectedCategory', () => {
  it('is expense only for the expense cases', () => {
    expect(['expense', 'none', 'future'].map(expectedCategory)).toEqual(['expense', 'other', 'other']);
  });
});
