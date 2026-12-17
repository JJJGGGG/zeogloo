import { describePenalties, parsePenaltyFlags } from './llama-server-ask-llm';

describe('parsePenaltyFlags', () => {
  it('changes only the penalties that were given', () => {
    expect(parsePenaltyFlags({ frequency: '0.25' })).toEqual({ frequency_penalty: 0.25 });
  });

  it('accepts the values that turn every penalty off', () => {
    expect(parsePenaltyFlags({ repeat: '1', frequency: '0', presence: '0' })).toEqual({
      repeat_penalty: 1,
      frequency_penalty: 0,
      presence_penalty: 0,
    });
  });

  it('changes nothing when no flag is given', () => {
    expect(parsePenaltyFlags({})).toEqual({});
  });

  it.each(['abc', '', '  ', 'Infinity'])('rejects "%s"', (raw) => {
    expect(() => parsePenaltyFlags({ presence: raw })).toThrow('--presence-penalty needs a number');
  });
});

describe('describePenalties', () => {
  it('lists the changed penalties for the run summary', () => {
    expect(describePenalties({ repeat_penalty: 1, presence_penalty: 0 })).toBe(', repeat_penalty 1, presence_penalty 0');
  });

  it('is empty when nothing changed', () => {
    expect(describePenalties({})).toBe('');
  });
});
