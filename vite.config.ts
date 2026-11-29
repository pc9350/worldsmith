import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      // One stable bundle name so the hosted copy can reference it directly.
      output: { entryFileNames: "worldsmith.js", assetFileNames: "[name][extname]", inlineDynamicImports: true },
    },
  },
});
