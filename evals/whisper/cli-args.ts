/**
 * parakeet-cli arguments equivalent to the app's `transcribeData` call. Like whisper.rn, it runs whisper.cpp's
 * greedy defaults and takes no language or prompt.
 */
export function buildParakeetCliArgs(model: string, wavFile: string, threads: number): string[] {
  return [
    '-m', model,
    '-f', wavFile,
    '-t', String(threads),
    '-np', // print only the result
  ];
}

/** Joins parakeet-cli's stdout lines into one transcript, like whisper.rn's `result`. */
export function parseCliOutput(stdout: string): string {
  return stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ');
}
