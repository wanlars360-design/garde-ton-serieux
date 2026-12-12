import { defineConfig } from "vite";

export default defineConfig({
  base: "/",
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  build: { sourcemap: false, assetsInlineLimit: 0 },
});
