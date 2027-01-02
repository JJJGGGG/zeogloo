import { createContext, useContext } from 'react';
import type { AgentService } from './service';

/** Loading state of one native model, for the setup screen. */
export type ModelStatus = {
  isReady: boolean;
  failed: boolean;
  downloadProgress: number;
  /** 0–100, and 0 for a model that reports none. */
  loadProgress: number;
  /** Set while a loaded model saves a prompt's state, before it can be used. */
  preparing: { current: number; total: number } | null;
};

export type AgentModelsStatus = { speech: ModelStatus; language: ModelStatus };

type AgentState = {
  models: AgentModelsStatus;
  /** Null until both models have loaded. */
  service: AgentService | null;
};

export const AgentContext = createContext<AgentState | undefined>(undefined);

export function useAgentState(): AgentState {
  const state = useContext(AgentContext);
  if (!state) throw new Error('useAgentState must be used inside an AgentProvider.');
  return state;
}
