import tailwind from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwind()],
  cacheDir: "node_modules/.vite",
  server: {
    port: 5174,
    strictPort: true,
    cors: false,
    watch: { ignored: ["**/check/**"] },
  },
});
