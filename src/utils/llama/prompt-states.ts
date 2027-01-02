import { QWEN_MODEL_SHA256 } from '@/config/app-config';
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { BuildInfo, type LlamaContext } from 'llama.rn';
import { N_CTX } from './load-llama-model';

// Reading a prompt takes seconds and loading its saved state takes milliseconds. The agents' prompts share almost
// no prefix, so without a state each call reads its whole prompt again.

export type PromptContext = Pick<LlamaContext, 'completion' | 'getFormattedChat' | 'saveSession' | 'loadSession'>;

// Stands for the user's message, to cut the formatted chat where the fixed part ends.
const MESSAGE_MARK = '<message>';

async function fixedPart(context: PromptContext, systemPrompt: string): Promise<string> {
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: MESSAGE_MARK },
  ];
  const { prompt } = await context.getFormattedChat(messages, null, { enable_thinking: false });
  const end = prompt.lastIndexOf(MESSAGE_MARK);
  if (end < 0) throw new Error('The message is not in the formatted prompt.');
  return prompt.slice(0, end);
}

// Everything that makes a saved state unusable changes the name, so an existing file is always current.
async function stateName(prompt: string): Promise<string> {
  const key = JSON.stringify([QWEN_MODEL_SHA256, BuildInfo.number, BuildInfo.commit, N_CTX, prompt]);
  return `${await digestStringAsync(CryptoDigestAlgorithm.SHA256, key)}.state`;
}

// Saved under another name first, so a run that is cut short never leaves a file that looks complete.
async function saveState(context: PromptContext, prompt: string, file: File): Promise<void> {
  const unfinished = new File(file.parentDirectory, `${file.name}.unfinished`);
  await context.completion({ prompt, n_predict: 0 });
  await context.saveSession(unfinished.uri);
  await unfinished.move(file);
}

/** Which prompt is being saved, counting from 1. */
export type PromptCount = { current: number; total: number };

type StateRequest = { directory: Directory; systemPrompt: string; onSaving: () => void };

// The prompt's state file, made if it is missing.
async function currentState(context: PromptContext, { directory, systemPrompt, onSaving }: StateRequest): Promise<File> {
  const prompt = await fixedPart(context, systemPrompt);
  const file = new File(directory, await stateName(prompt));
  if (!file.exists) {
    onSaving();
    await saveState(context, prompt, file);
  }
  return file;
}

function deleteOutdated(directory: Directory, current: readonly File[]): void {
  const names = new Set(current.map((file) => file.name));
  directory.list().filter((entry) => !names.has(entry.name)).forEach((entry) => entry.delete());
}

// A broken state goes, so the next start makes it again.
function discard(file: File): void {
  try {
    file.delete();
  } catch (err) {
    console.warn('Failed to delete a prompt state:', err);
  }
}

/**
 * One saved state per system prompt, holding only its fixed part, never a message. A state that can't be made or
 * loaded is only logged: the model then reads the whole prompt, which is slower and gives the same answer.
 */
export function createPromptStates(context: PromptContext) {
  const states = new Map<string, File>();

  return {
    /**
     * Makes the states that are missing, calling `onSaving` before each, and deletes the outdated ones.
     * Replaces what the context holds.
     */
    prepare: async (systemPrompts: readonly string[], onSaving: (count: PromptCount) => void): Promise<void> => {
      try {
        const directory = new Directory(Paths.document, 'prompt-states');
        directory.create({ idempotent: true });
        for (const [index, systemPrompt] of systemPrompts.entries()) {
          const count = { current: index + 1, total: systemPrompts.length };
          try {
            const request = { directory, systemPrompt, onSaving: () => onSaving(count) };
            states.set(systemPrompt, await currentState(context, request));
          } catch (err) {
            console.warn('Failed to prepare a prompt state:', err);
          }
        }
        // A failed prompt's name may be unknown, so nothing is deleted unless every state is there.
        if (states.size === systemPrompts.length) deleteOutdated(directory, [...states.values()]);
      } catch (err) {
        console.warn('Failed to prepare the prompt states:', err);
      }
    },

    /** Loads the state of the messages' system prompt, if it has one. */
    load: async (messages: readonly object[]): Promise<void> => {
      const [{ content }] = messages as readonly [{ content: string }];
      const file = states.get(content);
      if (!file) return;
      try {
        const { tokens_loaded } = await context.loadSession(file.uri);
        if (tokens_loaded === 0) throw new Error('The state is empty.');
      } catch (err) {
        console.warn('Failed to load a prompt state:', err);
        states.delete(content);
        discard(file);
      }
    },
  };
}
