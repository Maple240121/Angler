import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@synergy/shared": fileURLToPath(new URL("../../packages/shared/src/index.ts", import.meta.url)),
      "@synergy/visual-spec": fileURLToPath(new URL("../../packages/visual-spec/src/index.ts", import.meta.url))
    }
  },
  server: {
    port: 5173
  },
  build: {
    sourcemap: true
  }
});
