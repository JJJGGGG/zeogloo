import { parseRoute } from '@/features/agent/model';
import { devFlags } from './flags';
import { runCompletion } from './run-completion';

jest.mock('./flags', () => ({ devFlags: { log: false, record: false } }));

const context = { getFormattedChat: jest.fn(async () => 'prompt') };
const timings = { prompt_n: 300, prompt_ms: 900.4, cache_n: 332, predicted_n: 20, predicted_ms: 500.6 };
const answer = { text: 'Category: expense', timings, tokens_evaluated: 312 };
const answerLine = /^\[agent\] answer \(\d+ ms; read 300 tokens in 900 ms, reused 12, wrote 20 in 501 ms\):$/;
const complete = jest.fn(async () => answer);
const run = () => runCompletion(context as any, [], 'root ::= "a"', complete as any);

describe('dev runCompletion', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    Object.assign(devFlags, { log: false, record: false });
  });

  afterEach(() => jest.restoreAllMocks());

  it('only runs the model with every flag off', async () => {
    await expect(run()).resolves.toBe(answer);
    expect(console.log).not.toHaveBeenCalled();
  });

  it('logs only the answer with its times at `answers`', async () => {
    devFlags.log = 'answers';

    await expect(run()).resolves.toBe(answer);

    expect(console.log).toHaveBeenCalledTimes(1);
    expect(console.log).toHaveBeenCalledWith(expect.stringMatching(answerLine), answer.text);
    expect(context.getFormattedChat).not.toHaveBeenCalled();
  });

  it('also logs the grammar and the prompt at `full`', async () => {
    devFlags.log = 'full';

    await expect(run()).resolves.toBe(answer);

    expect(console.log).toHaveBeenCalledWith('[agent] grammar:', 'root ::= "a"');
    expect(console.log).toHaveBeenCalledWith('[agent] raw prompt:', 'prompt');
    expect(console.log).toHaveBeenCalledWith(expect.stringMatching(answerLine), answer.text);
  });

  it('skips the model with `record` and answers `other`, so no draft is staged', async () => {
    Object.assign(devFlags, { log: 'full', record: true });

    const { text } = await run();

    expect(parseRoute(text)).toBe('other');
    expect(complete).not.toHaveBeenCalled();
    expect(console.log).not.toHaveBeenCalled();
  });
});
