import js from "@eslint/js";
import globals from "globals";
import { defineConfig } from "eslint/config";

export default defineConfig([
  {
    files: ["**/*.js"],
    extends: [js.configs.recommended],
    languageOptions: {
      globals: globals.node
    },
    rules: {
      // Express error handlers need all four parameters, even unused ones.
      "no-unused-vars": ["error", { argsIgnorePattern: "^_" }]
    }
  }
]);
