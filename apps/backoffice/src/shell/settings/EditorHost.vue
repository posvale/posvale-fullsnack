<script setup lang="ts">
// Host for the heavy authoring editors (Pantallas / Colecciones). They used to
// live as full-bleed sections inside «Ajustes del sistema»; the unified settings
// surface (map #33, #35) no longer embeds them, and #36 gave them their seat in
// the sidebar footer «Sistema» group — each opening this full-window takeover at
// `/pantallas` `/colecciones` with a "Volver a la app" bar (same full-bleed
// mounting the old settings pane used: the editor's own panel fills the space; no
// UDashboardGroup wrapper, which would break out of the takeover).
import SettingsTakeover from "./SettingsTakeover.vue";
import ScreenDesigner from "../../modules/screen-designer/presentation/ScreenDesigner.vue";
import SchemaEditor from "../../crud/schema/editor/SchemaEditor.vue";

defineProps<{ which: "pantallas" | "colecciones" }>();
</script>

<template>
  <SettingsTakeover :crumb="which === 'pantallas' ? 'Pantallas' : 'Colecciones'">
    <div class="editor-bleed">
      <ScreenDesigner v-if="which === 'pantallas'" />
      <SchemaEditor v-else />
    </div>
  </SettingsTakeover>
</template>

<style scoped>
.editor-bleed {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
}
.editor-bleed :deep(> *) {
  flex: 1;
  min-width: 0;
}
</style>
