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

  it('writes one label for each run of pieces of a kind, and again after a new turn', () => {
    const log = createLiveLog(file());

    log.delta('thinking', 'uno ');
    log.delta('thinking', 'dos');
    log.delta('call', 'addNewExpense ');
    log.turn([]);
    log.delta('call', '{}');

    expect(readFileSync(file(), 'utf8')).toBe('\nTHINKING: uno dos\nCALL: addNewExpense \nCALL: {}');
  });

  it('writes a line of its own, and labels the next piece again', () => {
    const log = createLiveLog(file());

    log.delta('call', 'route ');
    log.line('PASS (1.0 s)');
    log.delta('call', 'route');

    expect(readFileSync(file(), 'utf8')).toBe('\nCALL: route \nPASS (1.0 s)\nCALL: route');
  });

  it('shows what goes back after the message, with call arguments as written', () => {
    const log = createLiveLog(file());

    log.turn([
      { role: 'system', content: 'S' },
      { role: 'user', content: 'U' },
      { role: 'assistant', content: '', tool_calls: [{ id: 'c', type: 'function', function: { name: 'addNewExpense', arguments: '{"name":"Pan"}' } }] },
      { role: 'tool', content: 'error', tool_call_id: 'c' },
    ]);

    expect(readFileSync(file(), 'utf8')).toBe('\nSENT BACK (assistant):  [calls: addNewExpense {"name":"Pan"}]\nSENT BACK (tool): error');
  });

  it('ends a run with the reply, the card and why it failed', () => {
    const log = createLiveLog(file());

    log.start('expense/stage  x, seed 1', 'gasté mil');
    log.end([{ name: 'amount', pass: false, why: 'amount is 0, expected 1000' }], { reply: 'Ok', seconds: 2 });

    expect(readFileSync(file(), 'utf8')).toBe('\n\n===== expense/stage  x, seed 1\nUSER: gasté mil\nREPLY: Ok\nCARD: none\nFAIL: amount is 0, expected 1000 (2.0 s)');
  });
});
