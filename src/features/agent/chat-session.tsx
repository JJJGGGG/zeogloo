import { createContext, type ReactNode, useContext, useState } from 'react';
import type { AgentPhase, ChatItem } from './model';

/** `listening` belongs to the recorder of the mounted screen, so it isn't kept here. */
export type BusyPhase = Exclude<AgentPhase, 'listening'>;

/**
 * The record screen's state that must outlive the screen: a message still being processed finishes into it.
 * In memory only, so it ends with the app.
 */
function useChatSessionState() {
  const [chat, setChat] = useState<ChatItem[]>([]);
  const [partialAnswer, setPartialAnswer] = useState('');
  const [busyPhase, setBusyPhase] = useState<BusyPhase>('idle');
  const [error, setError] = useState<unknown>(null);
  return { chat, setChat, partialAnswer, setPartialAnswer, busyPhase, setBusyPhase, error, setError };
}

const ChatSessionContext = createContext<ReturnType<typeof useChatSessionState> | undefined>(undefined);

export function ChatSessionProvider({ children }: { children: ReactNode }) {
  const session = useChatSessionState();
  return <ChatSessionContext.Provider value={session}>{children}</ChatSessionContext.Provider>;
}

export function useChatSession() {
  const session = useContext(ChatSessionContext);
  if (!session) throw new Error('useChatSession must be used inside a ChatSessionProvider.');
  return session;
}
