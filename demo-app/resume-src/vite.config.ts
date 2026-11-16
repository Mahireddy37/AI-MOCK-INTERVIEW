import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const dirname = path.dirname(fileURLToPath(import.meta.url));

// The Resume Builder is built as an ES module that the host page imports and mounts
// (see src/mount.tsx). Output goes straight into the host's static folder.
export default defineConfig(({ command }) => ({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(dirname, "./src"),
    },
  },
  // Library mode does not replace this and React reads it. Build only: tests need the dev build of React.
  define: command === "build" ? { "process.env.NODE_ENV": JSON.stringify("production") } : {},
  build: {
    outDir: path.resolve(dirname, "../web/resume"),
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: path.resolve(dirname, "src/mount.tsx"),
      formats: ["es"],
      fileName: () => "resume-module.js",
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/test/setup.ts",
  },
}));
