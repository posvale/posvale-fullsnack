<script setup lang="ts">
// The copilot's visible face (ticket 05): a docked chat slide-over where a manager
// types a request and sees results render as INTERACTIVE gen-UI cards interleaved
// with streaming assistant text. Opened from the shell (⌘K → «Copiloto», or its
// shortcut). Thin binding: all state lives in useCopilot; the driver + ctx come
// from copilot-context. `?copilot=demo` runs the offline ScriptedDriver double.
import { nextTick, provide, ref, watch } from "vue";
import { useCopilot } from "./useCopilot";
import { useCopilotDriver, buildCopilotRefs, type CopilotMode } from "./copilot-context";
import { CopilotRefsKey } from "./gen-ui/refs";
import ToolCard from "./gen-ui/ToolCard.vue";
import BulkPreview from "./gen-ui/BulkPreview.vue";
import { useDashboard } from "../../../shell/useDashboard";

const { isCopilotOpen } = useDashboard();

provide(CopilotRefsKey, buildCopilotRefs());

const mode: CopilotMode =
  new URLSearchParams(window.location.search).get("copilot") === "demo"
    ? "demo"
    : "live";
const driver = useCopilotDriver(mode);
const { transcript, input, streaming, busy, awaitingApproval, submit, retryLast, resetChat } =
  useCopilot(driver);

const EXAMPLES = [
  "Añade Croquetas de jamón, 8,50 €, Entrantes",
  "Marca como 86 todos los postres",
  "Sube un 10 % todas las bebidas",
  "Muéstrame el catálogo",
];

function useExample(text: string): void {
  input.value = text;
  void submit();
}

function onEnter(e: KeyboardEvent): void {
  if (e.shiftKey) return; // Shift+Enter → newline
  e.preventDefault();
  void submit();
}

// Keep the newest turn in view as text streams and cards land.
const scrollEl = ref<HTMLElement | null>(null);
watch(
  () => transcript.value.length,
  () => {
    void nextTick(() => {
      if (scrollEl.value) scrollEl.value.scrollTop = scrollEl.value.scrollHeight;
    });
  },
);
</script>

<template>
  <USlideover v-model:open="isCopilotOpen" title="Copiloto de catálogo" :ui="{ content: 'w-[440px] max-w-full' }">
    <template #actions>
      <span v-if="mode === 'demo'" class="demo-tag">demo</span>
      <UButton
        color="neutral"
        variant="link"
        size="xs"
        icon="i-lucide-rotate-ccw"
        label="Nuevo"
        @click="resetChat"
      />
    </template>

    <template #body>
      <div class="copilot">
        <div ref="scrollEl" class="stream">
          <!-- Empty state: welcome + example prompts. -->
          <div v-if="transcript.length === 0" class="welcome">
            <div class="w-ic"><UIcon name="i-lucide-sparkles" /></div>
            <p class="w-title">¿Qué quieres hacer en el catálogo?</p>
            <p class="w-sub">Pídemelo en lenguaje natural. Por ejemplo:</p>
            <div class="examples">
              <button v-for="ex in EXAMPLES" :key="ex" type="button" class="example" @click="useExample(ex)">
                {{ ex }}
              </button>
            </div>
          </div>

          <template v-for="entry in transcript" :key="entry.id">
            <!-- user message -->
            <div v-if="entry.role === 'user'" class="msg user">{{ entry.text }}</div>

            <!-- streamed assistant text -->
            <div v-else-if="entry.role === 'assistant'" class="msg assistant">
              <span>{{ entry.text }}</span>
              <span v-if="entry.truncated" class="truncated">… (respuesta incompleta)</span>
            </div>

            <!-- a gen-UI result card -->
            <div v-else-if="entry.role === 'tool'" class="card">
              <ToolCard :result="entry.outcome.result" />
            </div>

            <!-- the gated confirm (approve / cancel) -->
            <div v-else-if="entry.role === 'gate' && entry.request.preview.kind === 'bulk-preview'" class="card">
              <BulkPreview
                :op="entry.request.preview.op"
                :rows="entry.request.preview.rows"
                :decided="entry.decided"
                @approve="entry.resolve('approve')"
                @reject="entry.resolve('reject')"
              />
            </div>

            <!-- refusal / transport failure notices -->
            <div v-else-if="entry.role === 'notice'" class="notice" :class="entry.tone">
              <UIcon :name="entry.tone === 'refusal' ? 'i-lucide-hand' : 'i-lucide-wifi-off'" />
              <span class="n-text">{{ entry.text }}</span>
              <UButton
                v-if="entry.canRetry"
                size="xs"
                color="neutral"
                variant="soft"
                label="Reintentar"
                @click="retryLast"
              />
            </div>
          </template>

          <!-- Live-typing dots while the model works, but not while a gate is
               pending (the confirm card is the active state then). -->
          <div v-if="streaming && !awaitingApproval" class="typing">
            <span class="dot" /><span class="dot" /><span class="dot" />
          </div>
        </div>

        <form class="composer" @submit.prevent="submit">
          <textarea
            v-model="input"
            class="input"
            rows="1"
            placeholder="Escribe una instrucción…"
            :disabled="busy"
            @keydown.enter="onEnter"
          />
          <UButton
            type="submit"
            icon="i-lucide-arrow-up"
            color="primary"
            size="sm"
            :disabled="busy || !input.trim()"
            aria-label="Enviar"
          />
        </form>
      </div>
    </template>
  </USlideover>
</template>

<style scoped>
.copilot {
  display: flex;
  flex-direction: column;
  height: 100%;
  margin: -1rem;
}
.stream {
  flex: 1;
  overflow-y: auto;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.welcome {
  margin: auto;
  text-align: center;
  padding: 1.5rem 0.5rem;
}
.w-ic {
  width: 2.6rem;
  height: 2.6rem;
  margin: 0 auto 0.6rem;
  display: grid;
  place-items: center;
  border-radius: 0.7rem;
  background: color-mix(in srgb, var(--ui-primary) 12%, transparent);
  color: var(--ui-primary);
  font-size: 1.3rem;
}
.w-title {
  font-weight: 650;
  font-size: 0.95rem;
}
.w-sub {
  font-size: 0.8rem;
  color: var(--ui-text-muted);
  margin-top: 0.2rem;
}
.examples {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin-top: 0.9rem;
}
.example {
  border: 1px solid var(--ui-border);
  background: var(--ui-bg-elevated);
  border-radius: 0.55rem;
  padding: 0.5rem 0.7rem;
  font: inherit;
  font-size: 0.8rem;
  color: var(--ui-text);
  cursor: pointer;
  text-align: start;
}
.example:hover {
  border-color: var(--ui-border-accented);
  background: var(--ui-bg-muted);
}
.msg {
  font-size: 0.85rem;
  line-height: 1.45;
  max-width: 90%;
}
.msg.user {
  align-self: flex-end;
  background: var(--ui-primary);
  color: var(--ui-bg);
  padding: 0.5rem 0.75rem;
  border-radius: 0.8rem 0.8rem 0.2rem 0.8rem;
}
.msg.assistant {
  align-self: flex-start;
  color: var(--ui-text);
  white-space: pre-wrap;
}
.truncated {
  color: var(--ui-text-dimmed);
  font-style: italic;
}
.card {
  align-self: stretch;
}
.notice {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.55rem 0.7rem;
  border-radius: 0.6rem;
  font-size: 0.8rem;
  border: 1px solid var(--ui-border);
  background: var(--ui-bg-muted);
}
.notice.transport {
  border-color: color-mix(in srgb, var(--ui-error) 40%, var(--ui-border));
  background: color-mix(in srgb, var(--ui-error) 8%, transparent);
  color: var(--ui-error);
}
.notice .n-text {
  flex: 1;
}
.typing {
  display: flex;
  gap: 0.25rem;
  padding: 0.2rem 0;
}
.typing .dot {
  width: 0.4rem;
  height: 0.4rem;
  border-radius: 999px;
  background: var(--ui-text-dimmed);
  animation: blink 1.2s infinite ease-in-out;
}
.typing .dot:nth-child(2) {
  animation-delay: 0.2s;
}
.typing .dot:nth-child(3) {
  animation-delay: 0.4s;
}
@keyframes blink {
  0%,
  80%,
  100% {
    opacity: 0.3;
  }
  40% {
    opacity: 1;
  }
}
.composer {
  display: flex;
  gap: 0.5rem;
  align-items: flex-end;
  padding: 0.7rem 1rem;
  border-top: 1px solid var(--ui-border);
}
.input {
  flex: 1;
  resize: none;
  max-height: 8rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.6rem;
  padding: 0.5rem 0.65rem;
  font: inherit;
  font-size: 0.85rem;
  background: var(--ui-bg-elevated);
  color: var(--ui-text);
}
.input:focus {
  outline: none;
  border-color: var(--ui-primary);
}
.demo-tag {
  font-size: 0.62rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--ui-warning);
  border: 1px solid color-mix(in srgb, var(--ui-warning) 40%, var(--ui-border));
  border-radius: 999px;
  padding: 0.05rem 0.4rem;
}
</style>
