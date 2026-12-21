/* global __BUILD_INFO__ */
import { isNative } from "./tracker.svelte.js";

export const build = __BUILD_INFO__; // { commit, dirty, date }

/** "902ec51 · 20.12.2026" (+ "*" for uncommitted local builds) */
export const webVersion = `${build.commit}${build.dirty ? "*" : ""} · ${new Date(build.date).toLocaleDateString("de-DE")}`;

/** Android app shell version, or null in the browser. */
export async function nativeInfo() {
  if (!isNative) return null;
  try {
    const { App } = await import("@capacitor/app");
    const info = await App.getInfo(); // { version, build, id }
    return { version: info.version, build: Number(info.build), id: info.id };
  } catch (_) {
    return null;
  }
}

/** Latest Android app on the server: { versionCode, versionName, url } or null. */
export async function latestAndroid() {
  try {
    const res = await fetch("/android/version.json", { cache: "no-store" });
    return res.ok ? await res.json() : null;
  } catch (_) {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Auto-update of the web part. Android keeps the app alive in the background,
// so a running app would show the old interface until it is closed. When the
// app comes back to the foreground (and every 30 minutes) we check whether the
// server has a new build and reload if it is safe to do so.
// ---------------------------------------------------------------------------

function currentBundle() {
  const s = document.querySelector('script[type="module"][src*="/assets/index-"]');
  return s ? new URL(s.src, location.href).pathname : null;
}

let lastCheck = 0;

async function checkForNewBuild(isBusy) {
  if (Date.now() - lastCheck < 60_000) return;
  lastCheck = Date.now();
  const mine = currentBundle();
  if (!mine) return; // dev server: no hashed bundle
  try {
    const html = await (await fetch("/", { cache: "no-store" })).text();
    const live = html.match(/\/assets\/index-[\w-]+\.js/)?.[0];
    if (live && live !== mine && !isBusy()) location.reload();
  } catch (_) {
    // offline: try again next time
  }
}

/** isBusy(): true while a reload would lose something (form open, GPS recording running). */
export function watchForNewVersion(isBusy) {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkForNewBuild(isBusy);
  });
  setInterval(() => document.visibilityState === "visible" && checkForNewBuild(isBusy), 30 * 60_000);
}
