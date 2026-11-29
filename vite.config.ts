import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tanstackStart from "@tanstack/start/plugin/vite";

export default defineConfig({
  plugins: [tanstackStart({ target: "node" }), react(), tailwindcss()],
  test: {
    environment: "node",
    include: ["src/tests/**/*.test.ts"],
  },
});
