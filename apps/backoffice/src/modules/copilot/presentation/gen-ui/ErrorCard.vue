<script setup lang="ts">
// Renders an `error` ActionResult (ticket 04 §3-4). Tone follows `retryable`: a
// model-caused error (validation / not_found) is a soft, self-healing note; a
// terminal one (conflict / unknown) is a firmer error. Never fabricated — it
// shows the real ToolError message (ticket 05 §4 "never misleading").
import { computed } from "vue";
import type { ToolError } from "../../domain/action";

const props = defineProps<{ error: ToolError }>();
const soft = computed(() => props.error.retryable);
</script>

<template>
  <div class="ecard" :class="{ soft }">
    <UIcon :name="soft ? 'i-lucide-info' : 'i-lucide-alert-triangle'" class="ic" />
    <div class="body">
      <span class="msg">{{ error.message }}</span>
      <span class="kind">{{ error.kind }}{{ soft ? " · reintentable" : "" }}</span>
    </div>
  </div>
</template>

<style scoped>
.ecard {
  display: flex;
  gap: 0.5rem;
  align-items: flex-start;
  padding: 0.55rem 0.7rem;
  border-radius: 0.6rem;
  border: 1px solid color-mix(in srgb, var(--ui-error) 40%, var(--ui-border));
  background: color-mix(in srgb, var(--ui-error) 8%, var(--ui-bg-elevated));
}
.ecard.soft {
  border-color: color-mix(in srgb, var(--ui-warning) 35%, var(--ui-border));
  background: color-mix(in srgb, var(--ui-warning) 7%, var(--ui-bg-elevated));
}
.ic {
  color: var(--ui-error);
  margin-top: 0.1rem;
  flex: none;
}
.ecard.soft .ic {
  color: var(--ui-warning);
}
.body {
  min-width: 0;
}
.msg {
  display: block;
  font-size: 0.82rem;
  font-weight: 550;
}
.kind {
  display: block;
  font-size: 0.7rem;
  color: var(--ui-text-dimmed);
  margin-top: 0.1rem;
}
</style>
