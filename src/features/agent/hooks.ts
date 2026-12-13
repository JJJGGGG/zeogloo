import { useRecordMovement } from '@/features/movements';
import { useMicrophoneRecording } from '@/utils/audio/use-microphone-recording';
import { type AgentModelsStatus, useAgentState } from './agent-context';
import { useChatSession } from './chat-session';
import {
  type AgentPhase,
  type CardState,
  discardedDraft,
  type Draft,
  draftFailure,
  type DraftResult,
  type DraftValues,
  hasOpenDraft,
  type Message,
  reopenedDraft,
  savedDraft,
  savingDraft,
  withCard,
  withChangedDraft,
  withMessage,
  withNewDraft,
} from './model';
import type { AgentService } from './service';

/** Download and load state of Whisper and the LLM, for the setup screen. */
export function useAgentModels(): AgentModelsStatus {
  return useAgentState().models;
}

function requireService(service: AgentService | null): AgentService {
  if (!service) throw new Error('Agent engine is not ready.');
  return service;
}

/** Display-only history: nothing here is sent back to the model. */
function useChatHistory() {
  const { chat, setChat, partialAnswer, setPartialAnswer } = useChatSession();

  return {
    /** What the screen shows of the history. */
    view: { chat, partialAnswer, draftOpen: hasOpenDraft(chat) },
    setPartialAnswer,
    addMessage: (message: Message) => setChat((c) => withMessage(c, message)),
    stageDraft: (values: DraftValues) => setChat((c) => withNewDraft(c, values)),
    changeDraft: (id: number, change: (draft: Draft) => Draft) => setChat((c) => withChangedDraft(c, id, change)),
  };
}

/** What the ConfirmationCards do. Only confirmDraft saves, through the movements feature. */
function useDraftActions(changeDraft: ReturnType<typeof useChatHistory>['changeDraft']) {
  const recordMovement = useRecordMovement();

  async function confirmDraft(id: number, values: DraftValues): Promise<DraftResult> {
    changeDraft(id, savingDraft);
    try {
      // Resolves after the movement list is refetched
      const movement = await recordMovement.mutateAsync(values);
      changeDraft(id, (draft) => savedDraft(draft, movement));
      return { ok: true };
    } catch (err) {
      changeDraft(id, reopenedDraft);
      const failure = draftFailure(err);
      if (failure.reason === 'saveFailed') console.error('Failed to save the draft:', err);
      return failure;
    }
  }

  return {
    confirmDraft,
    discardDraft: (id: number) => changeDraft(id, discardedDraft),
    changeCard: (id: number, change: (card: CardState) => CardState) => changeDraft(id, (draft) => withCard(draft, change)),
  };
}

function useBusyPhase() {
  const { busyPhase, setBusyPhase, error, setError } = useChatSession();

  return {
    busyPhase,
    error: busyPhase === 'error' ? error : null,
    setBusyPhase,
    fail: (err: unknown) => {
      console.error(err);
      setError(err);
      setBusyPhase('error');
    },
    dismissError: () => {
      setError(null);
      setBusyPhase('idle');
    },
  };
}

/** The mic button: starting clears a shown error; recorder failures go to the busy phase's error. */
function useListening(
  onRecorded: (audio: ArrayBuffer) => Promise<void>,
  busy: ReturnType<typeof useBusyPhase>,
) {
  const [startRecording, stopRecording, isRecording] = useMicrophoneRecording(onRecorded);

  return {
    isRecording,
    startListening: () => {
      busy.dismissError();
      startRecording().catch(busy.fail);
    },
    stopListening: () => {
      stopRecording().catch(busy.fail);
    },
  };
}

/**
 * The voice agent screen's state: record, transcribe, let the agent stage a draft, and save it
 * only when the user confirms.
 */
export function useVoiceAgent() {
  const { service } = useAgentState();
  const history = useChatHistory();
  const drafts = useDraftActions(history.changeDraft);
  const busy = useBusyPhase();

  async function interpret(audio: ArrayBuffer) {
    const result = await requireService(service)
      .interpret(audio, {
        onTranscript: (text) => {
          history.addMessage({ role: 'user', content: text });
          busy.setBusyPhase('processing');
        },
        onToken: (token) => history.setPartialAnswer(token.content || ''),
      })
      .finally(() => history.setPartialAnswer(''));
    history.addMessage({ role: 'assistant', content: result.reply });
    if (result.draft) history.stageDraft(result.draft);
  }

  async function onRecorded(audio: ArrayBuffer) {
    busy.setBusyPhase('transcribing');
    try {
      await interpret(audio);
      busy.setBusyPhase('idle');
    } catch (err) {
      busy.fail(err);
    }
  }

  const { isRecording, startListening, stopListening } = useListening(onRecorded, busy);
  const phase: AgentPhase = isRecording ? 'listening' : busy.busyPhase;

  return {
    ...history.view,
    ...drafts,
    phase,
    error: busy.error,
    dismissError: busy.dismissError,
    startListening,
    stopListening,
  };
}
