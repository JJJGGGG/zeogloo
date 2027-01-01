import type { DraftValues } from '@/features/agent/model';
import { fillDraft, type LanguageModel } from '@/features/agent/service';
import type { Language } from '@/domain/language';

// The agents that can be run without the router, and the cases each one is run on.

type Context = { message: string; language: Language; date: string };

export type SingleAgent = {
  /** The cases of this feature are the ones the router would send to the agent. */
  feature: string;
  run: (languageModel: LanguageModel, context: Context) => Promise<DraftValues>;
};

// A new agent, such as income or savings, adds its entry here.
const AGENTS: Record<string, SingleAgent> = {
  expense: { feature: 'expense', run: fillDraft },
};

export function singleAgent(name: string | undefined): SingleAgent {
  const agent = name && Object.hasOwn(AGENTS, name) ? AGENTS[name] : undefined;
  if (!agent) throw new Error(`--agent must be one of ${Object.keys(AGENTS).join(', ')}`);
  return agent;
}

export function casesFor<T extends { id: string; feature: string }>(agent: SingleAgent, cases: T[], only?: string[]): T[] {
  return cases.filter((c) => c.feature === agent.feature && (!only || only.includes(c.id)));
}
