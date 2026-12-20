import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

export default defineConfig({
  plugins: [svelte()],
  server: {
    host: true,
    proxy: {
      "/api": "http://127.0.0.1:8090",
    },
  },
  build: {
    // PocketBase serves the built app from pb_public
    outDir: "../backend/pb_public",
    emptyOutDir: true,
  },
});
