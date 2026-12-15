import js from "@eslint/js";
import globals from "globals";
import prettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/", "release/", "**/node_modules/", ".agents/", ".codegraph/"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ["src/server/**/*.ts", "src/server-setup.ts", "test/**/*.ts", "*.config.{js,ts}"],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
  },
  prettier,
);
