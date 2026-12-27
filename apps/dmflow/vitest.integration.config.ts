import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: { "@": resolve(process.cwd(), "frontend") } },
  test: { include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"] },
});
