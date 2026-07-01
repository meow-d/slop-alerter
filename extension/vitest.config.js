import { defineConfig } from "vitest/config";

export default defineConfig({
  define: {
    __DEV__: JSON.stringify("true"),
  },
  test: {
    include: ["test/**/*.test.js"],
  },
});
