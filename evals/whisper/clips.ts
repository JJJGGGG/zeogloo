import type { Language } from '@/domain/language';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** One benchmark clip: `clips/<id>.wav` (16 kHz mono int16, unpadded) and what was said. */
export type Clip = {
  id: string;
  file: string;
  language: Language;
  /** Exactly what was said: accents, numbers in words. */
  reference: string;
  durationMs: number;
  /**
   * What the app produced on the phone when the clip was recorded, with the app's thread count. `language` is the
   * app's setting then. Clips up to es-018 were recorded with ggml-small.
   */
  phone: { model: string; language: Language; transcript: string; transcribeMs: number };
  recordedAt: string;
};

export const CLIPS_DIR = join(__dirname, 'clips');
const MANIFEST = join(__dirname, 'clips.json');

export function loadClips(): Clip[] {
  return JSON.parse(readFileSync(MANIFEST, 'utf8')).clips;
}

export function saveClips(clips: Clip[]): void {
  writeFileSync(MANIFEST, `${JSON.stringify({ clips }, null, 2)}\n`);
}

/** Next free id for a language: `es-001`, `es-002`, … */
export function nextClipId(clips: Clip[], language: Language): string {
  const used = clips.filter((c) => c.language === language).map((c) => Number(c.id.split('-')[1]) || 0);
  return `${language}-${String(Math.max(0, ...used) + 1).padStart(3, '0')}`;
}
