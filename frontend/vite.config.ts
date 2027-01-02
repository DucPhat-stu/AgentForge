import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Vitest removes this override for in-source tests. Vite strips them from the app.
  define: { "import.meta.vitest": "undefined" },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "^/api(?:/|\\?|$)": {
        target: "http://127.0.0.1:8000",
        changeOrigin: false,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    includeSource: ["src/**/*.{ts,tsx}"],
    setupFiles: ["@testing-library/jest-dom/vitest"],
    restoreMocks: true,
    unstubGlobals: true,
    css: true,
  },
});
