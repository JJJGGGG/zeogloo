import { buildParakeetCliArgs, parseCliOutput } from './cli-args';

describe('buildParakeetCliArgs', () => {
  it('passes the model, the file and the threads, and asks for the result only', () => {
    expect(buildParakeetCliArgs('model.bin', 'clip.wav', 2)).toEqual(['-m', 'model.bin', '-f', 'clip.wav', '-t', '2', '-np']);
  });
});

describe('parseCliOutput', () => {
  it('joins the lines into one, without the blank ones', () => {
    expect(parseCliOutput('\n Registra un gasto\n por mil pesos.\n')).toBe('Registra un gasto por mil pesos.');
  });
});
