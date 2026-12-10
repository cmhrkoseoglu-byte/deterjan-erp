// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const globals = require("globals");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["android/*", "ios/*", "node_modules/*", ".expo/*"],
  },
  {
    files: ["jest.setup.js", "src/**/__tests__/**", "src/test/**"],
    languageOptions: { globals: globals.jest },
  },
  {
    // Gradle eklentisi Node (CommonJS) modülüdür; testi de onu require ile yükler.
    files: ["plugins/**", "src/__tests__/signing.test.ts"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
]);
