import { parseRoute } from '@/features/agent/model';
import { devFlags } from './flags';
import { runCompletion } from './run-completion';

jest.mock('./flags', () => ({ devFlags: { log: false, record: false } }));

const context = { getFormattedChat: jest.fn(async () => 'prompt') };
const answer = { text: 'Category: expense' };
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

  it('logs only the answer with its time at `answers`', async () => {
    devFlags.log = 'answers';

    await expect(run()).resolves.toBe(answer);

    expect(console.log).toHaveBeenCalledTimes(1);
    expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^\[agent\] answer \(\d+ ms\):$/), answer.text);
    expect(context.getFormattedChat).not.toHaveBeenCalled();
  });

  it('also logs the grammar and the prompt at `full`', async () => {
    devFlags.log = 'full';

    await expect(run()).resolves.toBe(answer);

    expect(console.log).toHaveBeenCalledWith('[agent] grammar:', 'root ::= "a"');
    expect(console.log).toHaveBeenCalledWith('[agent] raw prompt:', 'prompt');
    expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/^\[agent\] answer \(\d+ ms\):$/), answer.text);
  });

  it('skips the model with `record` and answers `other`, so no draft is staged', async () => {
    Object.assign(devFlags, { log: 'full', record: true });

    const { text } = await run();

    expect(parseRoute(text)).toBe('other');
    expect(complete).not.toHaveBeenCalled();
    expect(console.log).not.toHaveBeenCalled();
  });
});
