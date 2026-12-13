import js from "@eslint/js";
import eslintConfigPrettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";
import pluginVue from "eslint-plugin-vue";
import globals from "globals";
import { config as baseConfig } from "./base.js";

/**
 * A shared ESLint configuration for Vue 3 apps and libraries.
 *
 * @type {import("eslint").Linter.Config[]}
 */
export const config = [
  ...baseConfig,
  ...pluginVue.configs["flat/recommended"],
  {
    files: ["**/*.vue"],
    languageOptions: {
      parserOptions: {
        // vue-eslint-parser handles <template>; delegate <script lang="ts"> to
        // the TS parser.
        parser: tseslint.parser,
      },
    },
  },
  {
    languageOptions: {
      globals: { ...globals.browser },
    },
    rules: {
      // Starter template: single-word component names are intentional — view
      // components (Home) and registry components (Button, Card) alike.
      "vue/multi-word-component-names": "off",
    },
  },
  eslintConfigPrettier,
];
