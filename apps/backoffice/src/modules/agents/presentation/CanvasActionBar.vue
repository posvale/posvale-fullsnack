<script setup lang="ts">
// The horizontal editor toolbar under the main header, above the canvas: undo/redo
// + selection actions (duplicate/delete) + auto-organize (horizontal/vertical) +
// align/distribute (enabled when 2+ nodes are selected). Undo/redo drive the
// view-model directly; the canvas-selection and auto-organize actions are emitted
// (FlowEditor forwards them to the canvas, which owns the live Vue Flow
// selection). Mirrors the keyboard shortcuts on the canvas.
import { computed } from "vue";
import type { DropdownMenuItem } from "@nuxt/ui";
import type { FlowEditorVm } from "./view-models/useFlowEditor";
import type { AlignOp } from "./canvas/align";
import type { LayoutDirection } from "./canvas/auto-layout";

const props = defineProps<{ vm: FlowEditorVm }>();
const emit = defineEmits<{
  delete: [];
  duplicate: [];
  copy: [];
  paste: [];
  selectAll: [];
  fit: [];
  align: [AlignOp];
  autoArrange: [LayoutDirection];
}>();

const arrangeItems: DropdownMenuItem[] = [
  {
    label: "Horizontal",
    icon: "i-lucide-move-horizontal",
    onSelect: () => emit("autoArrange", "horizontal"),
  },
  {
    label: "Vertical",
    icon: "i-lucide-move-vertical",
    onSelect: () => emit("autoArrange", "vertical"),
  },
];

const selCount = computed(() => props.vm.selectedIds.value.length);
const hasSel = computed(() => selCount.value >= 1);
const hasNodes = computed(() => (props.vm.flow.value?.nodes.length ?? 0) > 0);

const ALIGN_OPS = [
  { op: "left", icon: "i-lucide-align-start-vertical", label: "Alinear a la izquierda", min: 2 },
  { op: "hcenter", icon: "i-lucide-align-center-vertical", label: "Centrar horizontalmente", min: 2 },
  { op: "right", icon: "i-lucide-align-end-vertical", label: "Alinear a la derecha", min: 2 },
  { op: "top", icon: "i-lucide-align-start-horizontal", label: "Alinear arriba", min: 2 },
  { op: "vcenter", icon: "i-lucide-align-center-horizontal", label: "Centrar verticalmente", min: 2 },
  { op: "bottom", icon: "i-lucide-align-end-horizontal", label: "Alinear abajo", min: 2 },
  { op: "dist-h", icon: "i-lucide-align-horizontal-distribute-center", label: "Distribuir horizontalmente", min: 3 },
  { op: "dist-v", icon: "i-lucide-align-vertical-distribute-center", label: "Distribuir verticalmente", min: 3 },
] as const;
</script>

<template>
  <div class="action-bar">
    <UButton
      icon="i-lucide-undo-2"
      color="neutral"
      variant="ghost"
      size="sm"
      :disabled="!vm.canUndo.value"
      aria-label="Deshacer"
      title="Deshacer (Cmd/Ctrl+Z)"
      @click="vm.undo()"
    />
    <UButton
      icon="i-lucide-redo-2"
      color="neutral"
      variant="ghost"
      size="sm"
      :disabled="!vm.canRedo.value"
      aria-label="Rehacer"
      title="Rehacer (Cmd/Ctrl+Shift+Z)"
      @click="vm.redo()"
    />

    <span class="sep" />

    <UButton
      icon="i-lucide-clipboard-copy"
      color="neutral"
      variant="ghost"
      size="sm"
      :disabled="!hasSel"
      aria-label="Copiar"
      title="Copiar (Cmd/Ctrl+C)"
      @click="emit('copy')"
    />
    <UButton
      icon="i-lucide-clipboard-paste"
      color="neutral"
      variant="ghost"
      size="sm"
      :disabled="!vm.canPaste.value"
      aria-label="Pegar"
      title="Pegar (Cmd/Ctrl+V)"
      @click="emit('paste')"
    />
    <UButton
      icon="i-lucide-copy-plus"
      color="neutral"
      variant="ghost"
      size="sm"
      :disabled="!hasSel"
      aria-label="Duplicar"
      title="Duplicar (Cmd/Ctrl+D)"
      @click="emit('duplicate')"
    />
    <UButton
      icon="i-lucide-trash-2"
      color="neutral"
      variant="ghost"
      size="sm"
      :disabled="!hasSel"
      aria-label="Eliminar"
      title="Eliminar (Supr)"
      @click="emit('delete')"
    />

    <span class="sep" />

    <UButton
      icon="i-lucide-box-select"
      color="neutral"
      variant="ghost"
      size="sm"
      :disabled="!hasNodes"
      aria-label="Seleccionar todo"
      title="Seleccionar todo (Cmd/Ctrl+A)"
      @click="emit('selectAll')"
    />
    <UButton
      icon="i-lucide-maximize"
      color="neutral"
      variant="ghost"
      size="sm"
      :disabled="!hasNodes"
      aria-label="Ajustar a la selección"
      title="Ajustar a la selección (F)"
      @click="emit('fit')"
    />

    <span class="sep" />

    <UDropdownMenu
      :items="arrangeItems"
      :content="{ align: 'start', collisionPadding: 12 }"
    >
      <UButton
        icon="i-lucide-layout-dashboard"
        trailing-icon="i-lucide-chevron-down"
        color="neutral"
        variant="ghost"
        size="sm"
        :disabled="!hasNodes"
        aria-label="Auto-organizar"
        title="Auto-organizar (horizontal / vertical)"
      />
    </UDropdownMenu>

    <span class="spacer" />

    <UButton
      v-for="o in ALIGN_OPS"
      :key="o.op"
      :icon="o.icon"
      color="neutral"
      variant="ghost"
      size="sm"
      :disabled="selCount < o.min"
      :aria-label="o.label"
      :title="o.label"
      @click="emit('align', o.op)"
    />
  </div>
</template>

<style scoped>
.action-bar {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 5px 10px;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
}
/* Nuxt UI's default disabled state (opacity-75) is barely visible on an icon-only
   ghost button — dim clearly and show the not-allowed cursor. */
.action-bar :deep(button:disabled) {
  opacity: 0.3;
  cursor: not-allowed;
}
.sep {
  width: 1px;
  height: 18px;
  margin: 0 7px;
  background: var(--line);
}
/* pushes the align/distribute group to the far end of the bar */
.spacer {
  flex: 1;
}
</style>
