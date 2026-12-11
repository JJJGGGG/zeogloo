export type WerOptions = {
  /** Treat "más" and "mas" as the same word. Off by default: a missing accent is a real error. */
  foldAccents?: boolean;
};

/** Lowercases, removes punctuation and splits into words. */
export function normalizeWords(text: string, { foldAccents = false }: WerOptions = {}): string[] {
  let s = text.toLowerCase();
  if (foldAccents) s = s.normalize('NFD').replace(/\p{M}/gu, '');
  return s
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

// Every row holds hyp.length + 1 cells and the loops stay inside that range, so the fallback never applies.
const cell = (row: number[], k: number) => row[k] ?? 0;

/**
 * Word error rate: (substitutions + deletions + insertions) / reference word count.
 * It can go above 1 when the hypothesis has many extra words. An empty reference gives
 * 0 for an empty hypothesis and 1 otherwise.
 */
export function wordErrorRate(reference: string, hypothesis: string, options?: WerOptions): number {
  const ref = normalizeWords(reference, options);
  const hyp = normalizeWords(hypothesis, options);
  if (ref.length === 0) return hyp.length === 0 ? 0 : 1;

  // Word-level Levenshtein distance, keeping one row of the table.
  let prev = Array.from({ length: hyp.length + 1 }, (_, j) => j);
  for (let i = 1; i <= ref.length; i++) {
    const curr = [i];
    for (let j = 1; j <= hyp.length; j++) {
      const cost = ref[i - 1] === hyp[j - 1] ? 0 : 1;
      curr[j] = Math.min(cell(prev, j) + 1, cell(curr, j - 1) + 1, cell(prev, j - 1) + cost);
    }
    prev = curr;
  }
  return cell(prev, hyp.length) / ref.length;
}
