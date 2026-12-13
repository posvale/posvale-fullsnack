// The copilot view-model (ticket 05): owns the transcript, the submit flow, the
// streaming state, the approval-gate prompts, and the failure surfaces — so
// CopilotPanel.vue stays a thin binding. It talks to a `CopilotDriver` (the real
// ClaudeDriver, or the offline ScriptedDriver demo), never to the SDK directly.
import { computed, ref } from "vue";
import type {
  ApprovalDecision,
  ApprovalRequest,
  CopilotDriver,
  CopilotHandlers,
  ToolOutcome,
} from "../driver/driver";

/** One rendered turn fragment. Text and tool cards interleave in order. */
export type Entry =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "assistant"; text: string; truncated?: boolean }
  | { id: number; role: "tool"; outcome: ToolOutcome }
  | {
      id: number;
      role: "gate";
      request: ApprovalRequest;
      decided?: ApprovalDecision;
      resolve: (decision: ApprovalDecision) => void;
    }
  | { id: number; role: "notice"; tone: "refusal" | "transport"; text: string; canRetry: boolean };

/** Neutral, non-fabricated refusal copy (ticket 05 §4). */
const REFUSAL_TEXT =
  "No puedo ayudarte con eso. Puedo gestionar el catálogo: crear y editar productos, precios, 86 y operaciones en bloque.";

export function useCopilot(driver: CopilotDriver) {
  const transcript = ref<Entry[]>([]);
  const streaming = ref(false);
  const input = ref("");

  let seq = 0;
  const nextId = (): number => ++seq;

  // The assistant entry currently receiving text deltas; a tool card or a gate
  // clears it so text that resumes afterward starts a fresh bubble.
  let current: Extract<Entry, { role: "assistant" }> | null = null;

  function appendText(delta: string): void {
    if (!current) {
      current = { id: nextId(), role: "assistant", text: "" };
      transcript.value.push(current);
    }
    current.text += delta;
  }

  let lastMessage = "";

  const handlers: CopilotHandlers = {
    onTextDelta: appendText,
    onToolResult: (outcome: ToolOutcome) => {
      current = null;
      // A rejected gate already renders "cancelado" on its own entry — don't
      // double-render the declined preview as a second card.
      if (outcome.declined) return;
      transcript.value.push({ id: nextId(), role: "tool", outcome });
    },
    onApprovalRequired: (request: ApprovalRequest) =>
      new Promise<ApprovalDecision>((resolve) => {
        current = null;
        const entry: Extract<Entry, { role: "gate" }> = {
          id: nextId(),
          role: "gate",
          request,
          decided: undefined,
          resolve: (decision) => {
            entry.decided = decision;
            resolve(decision);
          },
        };
        transcript.value.push(entry);
      }),
    onRefusal: () => {
      current = null;
      transcript.value.push({
        id: nextId(),
        role: "notice",
        tone: "refusal",
        text: REFUSAL_TEXT,
        canRetry: false,
      });
    },
    onTruncated: () => {
      if (current) current.truncated = true;
    },
    onError: (message: string) => {
      current = null;
      transcript.value.push({
        id: nextId(),
        role: "notice",
        tone: "transport",
        text: message,
        canRetry: true,
      });
    },
  };

  /** True while a gated tool_use is awaiting the user's decision (loop paused). */
  const awaitingApproval = computed(() =>
    transcript.value.some((e) => e.role === "gate" && e.decided == null),
  );
  const busy = computed(() => streaming.value || awaitingApproval.value);

  async function run(text: string): Promise<void> {
    streaming.value = true;
    current = null;
    try {
      await driver.send(text, handlers);
    } catch (error) {
      handlers.onError?.(error instanceof Error ? error.message : String(error));
    } finally {
      streaming.value = false;
      current = null;
    }
  }

  async function submit(): Promise<void> {
    const text = input.value.trim();
    if (!text || busy.value) return;
    input.value = "";
    lastMessage = text;
    transcript.value.push({ id: nextId(), role: "user", text });
    await run(text);
  }

  /** Retry the last turn (transport failure recovery, ticket 05 §4 / 06). */
  function retryLast(): void {
    if (lastMessage && !busy.value) void run(lastMessage);
  }

  function resetChat(): void {
    transcript.value = [];
    current = null;
    driver.reset();
  }

  return {
    transcript,
    input,
    streaming,
    busy,
    awaitingApproval,
    submit,
    retryLast,
    resetChat,
  };
}
