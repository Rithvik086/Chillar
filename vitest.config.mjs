import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(".", "apps/mobile/src"),
      // Test the source, not whatever dist/ was last built.
      "@chillar/core": path.resolve(".", "packages/core/src/index.ts"),
    },
  },
});
