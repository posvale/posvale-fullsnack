<script setup lang="ts">
// A stub screen for every nav entry until its real view is built. Now the first
// adopter of the `ScreenPanel` seam (wayfinder #5/#8): it owns its own topbar
// (title from the route) instead of leaning on a shared shell topbar. Confirms
// the shell, routing, and the ScreenPanel composite work end to end.
import { computed } from "vue";
import { useRoute } from "vue-router";
import ScreenPanel from "../shell/ScreenPanel.vue";

const route = useRoute();
const title = computed(() => route.meta.title ?? "Pantalla");
</script>

<template>
  <ScreenPanel :title="title">
    <div class="stub">
      <div class="stub-glyph">🚧</div>
      <p><b>{{ title }}</b> — en construcción.</p>
      <p class="hint">
        El shell y la navegación funcionan; esta pantalla se construye en un
        ticket posterior.
      </p>
    </div>
  </ScreenPanel>
</template>

<style scoped>
.stub {
  margin: 24px;
  border: 1px dashed var(--line-strong);
  border-radius: var(--radius);
  background: var(--panel);
  padding: 48px 24px;
  display: grid;
  place-items: center;
  gap: 8px;
  text-align: center;
  color: var(--muted);
}
.stub-glyph {
  font-size: 34px;
  opacity: 0.7;
}
.stub p {
  margin: 0;
}
.stub .hint {
  font-size: 13px;
  color: var(--faint);
  max-width: 320px;
}
</style>
