import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Relative base keeps the build portable across the GitHub Pages project
// subpath, preview servers and the file system.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    target: "es2020",
    sourcemap: false,
  },
  test: {
    environment: "jsdom",
    setupFiles: "./tests/setup.ts",
    include: ["tests/**/*.test.{ts,tsx}"],
  },
});
