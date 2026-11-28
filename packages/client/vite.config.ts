import { defineConfig } from "vite";

export default defineConfig({
  server: {
    host: true, // 같은 와이파이의 폰에서 접속
    port: 5173,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
