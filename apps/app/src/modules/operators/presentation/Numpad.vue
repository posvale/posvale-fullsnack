<script setup lang="ts">
// The reusable numeric keypad — shared by the seller login (password entry, free
// length + explicit Entrar) and the supervisor-PIN gate (4-digit, auto-submits).
// Pure presentation: it edits a `v-model` string and emits `submit`; the parent
// owns validation and what a full/submitted PIN means.
const props = withDefaults(
  defineProps<{
    modelValue: string;
    /** Cap on entry length. */
    maxLength?: number;
    /** Show a full-width Entrar key that emits `submit`. */
    enter?: boolean;
    enterLabel?: string;
  }>(),
  { maxLength: 6, enter: false, enterLabel: "Entrar" },
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
  submit: [];
}>();

function press(key: string): void {
  if (key === "clear") emit("update:modelValue", "");
  else if (key === "back") emit("update:modelValue", props.modelValue.slice(0, -1));
  else if (props.modelValue.length < props.maxLength) {
    emit("update:modelValue", props.modelValue + key);
  }
}

const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
</script>

<template>
  <div class="keypad">
    <button
      v-for="d in digits"
      :key="d"
      class="key"
      type="button"
      @click="press(d)"
    >
      {{ d }}
    </button>
    <button class="key util" type="button" aria-label="Borrar todo" @click="press('clear')">
      C
    </button>
    <button class="key" type="button" @click="press('0')">0</button>
    <button class="key util" type="button" aria-label="Borrar" @click="press('back')">
      ⌫
    </button>
    <button
      v-if="enter"
      class="key enter"
      type="button"
      :disabled="modelValue.length === 0"
      @click="emit('submit')"
    >
      {{ enterLabel }}
    </button>
  </div>
</template>

<style scoped>
.keypad {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}
.key {
  height: 58px;
  border-radius: 13px;
  border: 1px solid var(--line);
  background: var(--panel-2);
  color: var(--ink);
  font-size: 23px;
  font-weight: 700;
  cursor: pointer;
}
.key:hover {
  border-color: var(--line-strong);
  background: var(--panel);
}
.key:active {
  transform: scale(0.96);
}
.key.util {
  font-size: 15px;
  font-weight: 700;
  color: var(--muted);
}
.key.enter {
  grid-column: 1 / -1;
  height: 52px;
  margin-top: 2px;
  background: var(--accent);
  color: var(--accent-ink);
  border-color: transparent;
  font-size: 17px;
}
.key.enter:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
</style>
