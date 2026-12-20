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
