import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

// Version info of the web app. On the server there is no git checkout, so
// scripts/deploy.sh writes build-info.json; locally it comes from git.
function buildInfo() {
  if (existsSync("build-info.json")) return JSON.parse(readFileSync("build-info.json", "utf8"));
  const git = (cmd) => {
    try {
      return execSync(`git ${cmd}`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    } catch (_) {
      return "";
    }
  };
  return {
    commit: git("rev-parse --short HEAD") || "dev",
    dirty: git("status --porcelain") !== "",
    date: new Date().toISOString(),
  };
}

export default defineConfig({
  plugins: [svelte()],
  define: {
    __BUILD_INFO__: JSON.stringify(buildInfo()),
  },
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
