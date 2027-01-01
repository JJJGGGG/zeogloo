import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLiveLog } from './live-log';

describe('createLiveLog', () => {
  let dir: string;
  const file = () => join(dir, 'live.log');

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'live-log-'));
  });
  afterEach(() => rmSync(dir, { recursive: true }));

  it('writes one label for each answer', () => {
    const log = createLiveLog(file());

    log.delta('uno ');
    log.delta('dos');
    log.next();
    log.delta('tres');

    expect(readFileSync(file(), 'utf8')).toBe('\nANSWER: uno dos\nANSWER: tres');
  });

  it('writes a line of its own, and labels the next piece again', () => {
    const log = createLiveLog(file());

    log.delta('expense');
    log.line('PASS (1.0 s)');
    log.delta('other');

    expect(readFileSync(file(), 'utf8')).toBe('\nANSWER: expense\nPASS (1.0 s)\nANSWER: other');
  });

  it('ends a run with the reply, the card and why it failed', () => {
    const log = createLiveLog(file());

    log.start('expense/stage  x, seed 1', 'gasté mil');
    log.end([{ name: 'amount', pass: false, why: 'amount is 0, expected 1000' }], { reply: 'Ok', seconds: 2 });

    expect(readFileSync(file(), 'utf8')).toBe('\n\n===== expense/stage  x, seed 1\nUSER: gasté mil\nREPLY: Ok\nCARD: none\nFAIL: amount is 0, expected 1000 (2.0 s)');
  });
});
