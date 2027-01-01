import { buildTranscribeOptions } from '@/utils/whisper/transcribe-options';
import { buildWhisperCliArgs, parseCliOutput } from './cli-args';

describe('buildWhisperCliArgs', () => {
  it('maps the app options to whisper-cli flags', () => {
    const options = buildTranscribeOptions('es');
    const args = buildWhisperCliArgs(options, 'model.bin', 'clip.wav');
    const flag = (name: string) => args[args.indexOf(name) + 1];

    expect(flag('-m')).toBe('model.bin');
    expect(flag('-f')).toBe('clip.wav');
    expect(flag('-l')).toBe('es');
    expect(flag('-bs')).toBe(String(options.beamSize));
    expect(flag('-tp')).toBe(String(options.temperature));
    expect(flag('--prompt')).toBe(options.prompt);
    expect(args).not.toContain('-tr');
    expect(args).toContain('-nfa'); // phone runs without flash attention
    expect(args).not.toContain('-nt'); // -nt changes decoding, not only the output
  });

  it('only uses flags whisper-cli at 9f255e3 accepts', () => {
    // Checked against commit 9f255e3's examples/cli/cli.cpp. Update both if a flag is added.
    const known = ['-m', '-f', '-l', '-bs', '-bo', '-tp', '-tpi', '-et', '-lpt', '-nfa', '-np', '-t', '--prompt'];
    const flags = buildWhisperCliArgs(buildTranscribeOptions('es'), 'm', 'f').filter((a) => /^-[a-z-]+$/.test(a));
    expect(flags.every((f) => known.includes(f))).toBe(true);
  });

  it('passes maxThreads only when set', () => {
    expect(buildWhisperCliArgs(buildTranscribeOptions('es'), 'm', 'f')).not.toContain('-t');
    const args = buildWhisperCliArgs({ ...buildTranscribeOptions('es'), maxThreads: 2 }, 'm', 'f');
    expect(args[args.indexOf('-t') + 1]).toBe('2');
  });

  it('leaves out the prompt when it is empty', () => {
    const args = buildWhisperCliArgs({ ...buildTranscribeOptions('en'), prompt: '' }, 'm', 'f');
    expect(args).not.toContain('--prompt');
  });
});

describe('parseCliOutput', () => {
  it('joins segments into one line', () => {
    expect(parseCliOutput('\n Registra un gasto\n por mil pesos.\n')).toBe('Registra un gasto por mil pesos.');
  });

  it('strips segment timestamps', () => {
    const stdout = '\n[00:00:00.000 --> 00:00:02.500]   Registra un gasto\n[00:00:02.500 --> 00:00:04.360]   por mil pesos.\n';
    expect(parseCliOutput(stdout)).toBe('Registra un gasto por mil pesos.');
  });
});
