<script setup lang="ts">
// The left dock's zone tree — the fixed structure: the five zones, each with its
// nested action slots as indented children (connector lines, an `(n)` count, a
// collapse toggle). Selecting a row focuses it in the inspector; the eye-toggle
// hides/shows it (hide appears on hover of a visible row; show stays visible on a
// hidden, dimmed row). A thin binding to the shared view-model — every action is a
// vm call that routes writes through the repository.
import { computed } from "vue";
import type { ScreenDesignerVm } from "./useScreenDesigner";
import { slotLabel } from "./useScreenDesigner";
import EyeIcon from "./controls/EyeIcon.vue";

const props = defineProps<{ vm: ScreenDesignerVm }>();
const {
  layout,
  selectZone,
  selectSlot,
  toggleZone,
  toggleSlot,
  toggleCollapse,
  isCollapsed,
  isSelectedZone,
  isSelectedSlot,
} = props.vm;

const zones = computed(() => layout.value?.zones ?? []);
</script>

<template>
  <div class="dock">
    <div class="dock-sec">
      <div class="dock-h">
        <span class="t">Zonas</span><span class="hint">estructura fija</span>
      </div>
      <div class="zlist">
        <template v-for="z in zones" :key="z.key">
          <!-- zone row -->
          <div
            class="zitem"
            :class="{ sel: isSelectedZone(z.key), off: !z.enabled }"
            @click="selectZone(z.key)"
          >
            <button
              v-if="z.slots.length"
              class="ztog"
              :aria-label="isCollapsed(z.key) ? 'Expandir' : 'Colapsar'"
              @click.stop="toggleCollapse(z.key)"
            >
              {{ isCollapsed(z.key) ? "▸" : "▾" }}
            </button>
            <span v-else class="ztog spacer" />
            <span class="zlabel">
              {{ z.name }}<span v-if="z.slots.length" class="zcount"> ({{ z.slots.length }})</span>
            </span>
            <button
              class="zeye"
              :title="z.enabled ? 'Ocultar' : 'Mostrar'"
              :aria-label="z.enabled ? 'Ocultar' : 'Mostrar'"
              @click.stop="toggleZone(z.key)"
            >
              <EyeIcon :off="z.enabled" />
            </button>
          </div>

          <!-- slot children -->
          <template v-if="z.slots.length && !isCollapsed(z.key)">
            <div
              v-for="(s, i) in z.slots"
              :key="s.key"
              class="zitem child"
              :class="{
                last: i === z.slots.length - 1,
                sel: isSelectedSlot(z.key, s.key),
                off: !s.enabled,
              }"
              @click="selectSlot(z.key, s.key)"
            >
              <span class="zlabel">{{ slotLabel(s.key) }}</span>
              <button
                class="zeye"
                :title="s.enabled ? 'Ocultar' : 'Mostrar'"
                :aria-label="s.enabled ? 'Ocultar' : 'Mostrar'"
                @click.stop="toggleSlot(z.key, s.key)"
              >
                <EyeIcon :off="s.enabled" />
              </button>
            </div>
          </template>
        </template>
      </div>
    </div>
    <div class="dock-note">
      Estructura fija. Cada zona tiene su componente; algunas alojan
      <b>slots de acciones</b> (sangrados) — rejillas de botones con un propósito
      según la zona. Se <b>activan/desactivan</b>, se
      <b>redimensionan por porciones</b> y se <b>personalizan</b> en propiedades.
    </div>
  </div>
</template>

<style scoped>
.dock {
  border-right: 1px solid var(--line);
  background: var(--panel);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}
.dock-sec {
  padding: 14px 14px 6px;
}
.dock-h {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.dock-h .t {
  font-size: 11px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--faint);
  font-weight: 700;
}
.dock-h .hint {
  font-size: 11px;
  color: var(--faint);
}

.zlist {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.zitem {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  padding: 0 6px 0 8px;
  border-radius: 7px;
  cursor: pointer;
  color: var(--ink);
}
.zitem:hover {
  background: var(--panel-2);
}
.zitem.sel {
  background: var(--accent-soft);
}
.zitem.sel .zlabel {
  color: var(--accent);
  font-weight: 750;
}
.zitem.off .zlabel {
  color: var(--faint);
}
.ztog {
  width: 17px;
  height: 17px;
  flex: none;
  display: grid;
  place-items: center;
  border: 1px solid var(--line-strong);
  border-radius: 4px;
  background: var(--panel);
  color: var(--muted);
  font-size: 9px;
  line-height: 1;
  cursor: pointer;
  padding: 0;
}
.ztog:hover {
  border-color: var(--muted);
  color: var(--ink);
}
.ztog.spacer {
  border: none;
  background: transparent;
  cursor: default;
}
.zlabel {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.zcount {
  color: var(--faint);
  font-weight: 600;
  font-size: 12px;
}
.zeye {
  width: 24px;
  height: 24px;
  flex: none;
  display: grid;
  place-items: center;
  border: none;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  opacity: 0;
  border-radius: 6px;
}
.zeye:hover {
  background: color-mix(in srgb, var(--ink) 8%, transparent);
  color: var(--ink);
}
.zitem:hover .zeye {
  opacity: 1;
}
.zitem.off .zeye {
  opacity: 1;
  color: var(--faint);
}
.zitem.off:hover .zeye,
.zitem.off .zeye:hover {
  color: var(--accent);
}

/* child connector (tree lines) */
.zitem.child {
  padding-left: 32px;
}
.zitem.child::before {
  content: "";
  position: absolute;
  left: 16px;
  top: 0;
  bottom: 0;
  border-left: 1.5px solid var(--line-strong);
}
.zitem.child.last::before {
  bottom: 50%;
}
.zitem.child::after {
  content: "";
  position: absolute;
  left: 16px;
  top: 50%;
  width: 10px;
  border-top: 1.5px solid var(--line-strong);
}
.zitem.child .zlabel {
  font-weight: 550;
  font-size: 12.5px;
}

.dock-note {
  padding: 4px 14px 16px;
  font-size: 11px;
  color: var(--faint);
  line-height: 1.55;
}
.dock-note b {
  font-weight: 700;
  color: var(--muted);
}
</style>
