import { createContext, useContext } from 'react';
import type { AgentService } from './service';

/** Loading state of one native model, for the setup screen. */
export type ModelStatus = {
  isReady: boolean;
  failed: boolean;
  downloadProgress: number;
  /** Loaded, and doing the work that comes before it can be used. */
  isPreparing: boolean;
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
