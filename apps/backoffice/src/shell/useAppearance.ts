// Appearance (light / dark / system) for the backoffice, driven by @vueuse/core
// `useColorMode` — the mechanism chosen in wayfinder #4 for the shell swap.
//
// The reskin (#9) keys every `--ui-*` surface (assets/nuxt-ui.css) off
// `[data-theme]` on <html> + OS `prefers-color-scheme`, so we point useColorMode
// at that attribute. On "system" (`auto`) vueuse writes the *resolved* light/dark
// value (emitAuto defaults off), so no `data-theme="auto"` leaks through.
//
// SINGLE SOURCE OF TRUTH (#20): Nuxt UI's vue-plugin installs its own color-mode
// plugin — a bare `useDark()` (dist/runtime/vue/plugins/color-mode.js) that
// toggles the `.dark` class off @vueuse's default `vueuse-color-scheme` store. If
// we persisted under our own key, that instance would run uncontrolled (stuck on
// `auto`→OS), leaving `.dark` out of sync with the user's choice and risking a
// cold-load flash. So we persist under that SAME `vueuse-color-scheme` key: our
// instance stamps `[data-theme]` (for the reskin) while Nuxt UI's `useDark()`,
// now reading the same store, drives the `.dark` class in lockstep. The `.dark`
// class is otherwise vestigial here (v4 components read `--ui-*` vars, not the
// class), but keeping it correct future-proofs any raw Tailwind `dark:` utility.
//
// This replaced the shell's old `lib/theme.ts` toggle; that module (and the /tema
// ThemeBoard) were removed when the theming migration landed (#9). Adopting the
// shared key resets any value stored under the old `posvale-theme` key once, to
// system default — a one-time, harmless fallback.
import { computed, type WritableComputedRef } from "vue";
import { useColorMode } from "@vueuse/core";

export type Appearance = "light" | "dark" | "system";

export function useAppearance(): { appearance: WritableComputedRef<Appearance> } {
  const mode = useColorMode({
    selector: "html",
    attribute: "data-theme",
    // Share Nuxt UI's default store key so its `useDark()` follows this control.
    storageKey: "vueuse-color-scheme",
    // Only light/dark map to an attribute value; `auto` resolves to one of them.
    modes: { light: "light", dark: "dark" },
  });

  const appearance = computed<Appearance>({
    get: () => (mode.value === "auto" ? "system" : (mode.value as "light" | "dark")),
    set: (v) => {
      mode.value = v === "system" ? "auto" : v;
    },
  });

  return { appearance };
}
