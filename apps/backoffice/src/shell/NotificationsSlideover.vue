<script setup lang="ts">
// Footer-bell notifications slideover — ported from the dashboard-vue template
// (wayfinder #7), with the template's remote `useFetch` replaced by a local mock
// list. Open state comes from the shared `useDashboard` (the footer bell writes
// it; `n` toggles it). Mark-read (per-row + all) mutates the mock in memory.
import { notifications, markAllRead, markRead } from "./mock/notifications";
import { useDashboard } from "./useDashboard";

const { isNotificationsSlideoverOpen } = useDashboard();
</script>

<template>
  <USlideover v-model:open="isNotificationsSlideoverOpen" title="Notificaciones">
    <template #actions>
      <UButton color="neutral" variant="link" size="xs" label="Marcar todas leídas" @click="markAllRead" />
    </template>

    <template #body>
      <div class="notif-list">
        <button
          v-for="n in notifications"
          :key="n.id"
          type="button"
          class="notif"
          :class="[n.tone, { unread: n.unread }]"
          @click="markRead(n.id)"
        >
          <span class="n-ic"><UIcon :name="n.icon" /></span>
          <span class="n-body">
            <b>{{ n.title }}</b>
            <span class="n-text">{{ n.body }}</span>
          </span>
          <span class="n-meta">
            <span class="n-ago">{{ n.ago }}</span>
            <span v-if="n.unread" class="n-dot" />
          </span>
        </button>
      </div>
    </template>
  </USlideover>
</template>

<style scoped>
.notif-list {
  margin: -0.5rem -1rem;
}
.notif {
  display: flex;
  gap: 0.7rem;
  width: 100%;
  padding: 0.75rem 1rem;
  border: 0;
  border-bottom: 1px solid var(--ui-border);
  background: transparent;
  color: inherit;
  text-align: start;
  cursor: pointer;
  font: inherit;
}
.notif:hover {
  background: var(--ui-bg-muted);
}
.notif.unread {
  background: color-mix(in srgb, var(--ui-primary) 8%, transparent);
}
.n-ic {
  width: 2rem;
  height: 2rem;
  flex: none;
  border-radius: 0.5rem;
  display: grid;
  place-items: center;
  background: var(--ui-bg-accented);
  color: var(--ui-text-muted);
  font-size: 1rem;
}
.notif.warn .n-ic {
  background: color-mix(in srgb, var(--ui-warning) 15%, transparent);
  color: var(--ui-warning);
}
.notif.ok .n-ic {
  background: color-mix(in srgb, var(--ui-primary) 15%, transparent);
  color: var(--ui-primary);
}
.n-body {
  flex: 1;
  min-width: 0;
}
.n-body b {
  display: block;
  font-size: 0.8125rem;
  font-weight: 600;
  margin-bottom: 0.05rem;
}
.n-text {
  display: block;
  font-size: 0.78rem;
  color: var(--ui-text-muted);
}
.n-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.25rem;
  flex: none;
}
.n-ago {
  font-size: 0.6875rem;
  color: var(--ui-text-dimmed);
  white-space: nowrap;
}
.n-dot {
  width: 0.44rem;
  height: 0.44rem;
  border-radius: 999px;
  background: var(--ui-primary);
}
</style>
