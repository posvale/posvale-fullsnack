<script setup lang="ts">
// The active-operator strip in the shell topbar — replaces the old hardcoded
// "Camarera Nourya" chip. Shows who is logged in (seller colour + initials, ★ for
// a supervisor) and a fast-switch that drops back to the login pad with the shift
// still open. Renders nothing when no one is logged in (the login screen is up).
import { operatorColor, operatorInitials } from "./colors";
import { useOperatorSession } from "./view-models/useOperatorSession";

const { activeOperator, switchOperator } = useOperatorSession();
</script>

<template>
  <button
    v-if="activeOperator"
    class="op-strip"
    type="button"
    title="Cambiar operador"
    @click="switchOperator"
  >
    <span class="avatar" :style="{ background: operatorColor(activeOperator.id) }">
      {{ operatorInitials(activeOperator.name) }}
      <span v-if="activeOperator.level === 'supervisor'" class="star" aria-hidden="true">★</span>
    </span>
    <span class="op-who">
      <span class="name">{{ activeOperator.name }}</span>
      <span class="lvl" :class="{ sup: activeOperator.level === 'supervisor' }">
        {{ activeOperator.level === "supervisor" ? "Supervisor" : "Operador" }}
      </span>
    </span>
    <span class="op-switch" aria-hidden="true">⇄</span>
  </button>
</template>

<style scoped>
.op-strip {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 5px 10px 5px 5px;
  border-radius: 999px;
  background: var(--panel-2);
  border: 1px solid var(--line);
  cursor: pointer;
}
.op-strip:hover {
  border-color: var(--line-strong);
}
.op-strip:active {
  transform: scale(0.985);
}
.avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: #fff;
  font-weight: 800;
  font-size: 13px;
  letter-spacing: 0.02em;
  flex: none;
  position: relative;
}
.avatar .star {
  position: absolute;
  right: -3px;
  bottom: -3px;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: var(--warn);
  color: #fff;
  font-size: 9px;
  display: grid;
  place-items: center;
  border: 2px solid var(--panel);
}
.op-who {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}
.op-who .name {
  font-weight: 700;
  font-size: 14px;
  color: var(--ink);
}
.op-who .lvl {
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--faint);
}
.op-who .lvl.sup {
  color: var(--warn);
}
.op-switch {
  color: var(--muted);
  font-size: 16px;
}
</style>
