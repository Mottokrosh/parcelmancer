import { defineConfig } from "vite"

export default defineConfig({
  build: {
    target: "es2022",
    outDir: "dist",
  },
  test: {
    environment: "happy-dom",
    include: ["test/**/*.test.js"],
    globals: true,
  },
})
