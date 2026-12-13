import { config } from "@repo/eslint-config/vue";

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...config,
  {
    // Nuxt UI composables are auto-imported by the Vite plugin (see
    // auto-imports.d.ts), so ESLint cannot see them as declared globals.
    languageOptions: { globals: { useToast: "readonly" } },
  },
  {
    // The CRUD and schema editors bind a draft object passed down as a prop
    // straight into form controls; the draft is owned by the parent editor
    // and is replaced, never shared, so the in-place mutation is intended.
    files: ["src/crud/**/*.vue"],
    rules: { "vue/no-mutating-props": "off" },
  },
];
