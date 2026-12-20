// GPS recording.
// - Android app (Capacitor): background geolocation plugin, keeps running with screen off.
// - Browser/PWA: navigator.geolocation + screen wake lock; only works while the app is in front.
// The recording is persisted in localStorage after every point, so a reload/restart resumes it.

import { Capacitor, registerPlugin } from "@capacitor/core";
import { haversine, tracksLength } from "./geo.js";

const BackgroundGeolocation = registerPlugin("BackgroundGeolocation");
const KEY = "tc-recording";
const MAX_ACCURACY = 35; // m, worse fixes are ignored
const MIN_STEP = 3; // m, jitter filter
const MAX_SPEED = 30; // m/s, jumps above are GPS glitches

export const isNative = Capacitor.isNativePlatform();

function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || null;
  } catch (_) {
    return null;
  }
}

/** Current recording (or null) plus live info. */
export const rec = $state({
  data: loadSaved(), // { challenge, activity, startedAt, pausedTotal, pauseStart, paused, segments }
  accuracy: null, // last fix accuracy in m
  error: "",
  watching: false,
  now: Date.now(),
});

let watcherId = null; // native
let webWatch = null; // browser
let wakeLock = null;
let ticker = null;

function persist() {
  if (rec.data) localStorage.setItem(KEY, JSON.stringify(rec.data));
  else localStorage.removeItem(KEY);
}

export function elapsedSeconds(d = rec.data, now = rec.now) {
  if (!d) return 0;
  const pausedNow = d.paused && d.pauseStart ? now - d.pauseStart : 0;
  return Math.max(0, (now - d.startedAt - d.pausedTotal - pausedNow) / 1000);
}

export function distance(d = rec.data) {
  return d ? tracksLength(d.segments) : 0;
}

function onLocation(lat, lon, accuracy, time) {
  const d = rec.data;
  rec.accuracy = accuracy;
  rec.error = "";
  if (!d || d.paused || d.finished) return;
  if (accuracy != null && accuracy > MAX_ACCURACY) return;

  const t = Math.round(elapsedSeconds(d, time) * 10) / 10;
  const seg = d.segments[d.segments.length - 1];
  const p = [lat, lon, t];
  const last = seg[seg.length - 1];
  if (last) {
    const step = haversine(last, p);
    const dt = Math.max(0.5, t - last[2]);
    if (step < MIN_STEP && dt < 30) return;
    if (step / dt > MAX_SPEED) return;
  }
  seg.push(p);
  persist();
}

async function requestWakeLock() {
  try {
    wakeLock = await navigator.wakeLock?.request("screen");
  } catch (_) {
    wakeLock = null;
  }
}

function onVisibility() {
  if (document.visibilityState === "visible" && webWatch !== null) requestWakeLock();
}

/** Starts (or resumes after reload) the location watcher. */
export async function startWatching() {
  if (rec.watching) return;
  rec.watching = true;
  ticker = setInterval(() => (rec.now = Date.now()), 1000);

  if (isNative) {
    try {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      await LocalNotifications.requestPermissions(); // Android 13+: needed for the tracking notification
    } catch (_) {}
    watcherId = await BackgroundGeolocation.addWatcher(
      {
        backgroundTitle: "Challenge zeichnet auf",
        backgroundMessage: "Deine Strecke wird aufgezeichnet. Tippen zum Öffnen.",
        requestPermissions: true,
        stale: false,
        distanceFilter: 3,
      },
      (loc, err) => {
        if (err) {
          rec.error = err.code === "NOT_AUTHORIZED"
            ? "Kein Standortzugriff. Bitte in den Einstellungen erlauben."
            : err.message || "GPS-Fehler";
          return;
        }
        onLocation(loc.latitude, loc.longitude, loc.accuracy, loc.time || Date.now());
      }
    );
  } else {
    if (!navigator.geolocation) {
      rec.error = "Dieses Gerät unterstützt keine Ortung.";
      return;
    }
    webWatch = navigator.geolocation.watchPosition(
      (pos) => onLocation(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, pos.timestamp || Date.now()),
      (err) => {
        rec.error = err.code === 1
          ? "Kein Standortzugriff. Bitte im Browser bzw. in den Einstellungen erlauben."
          : "GPS-Signal wird gesucht …";
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 }
    );
    await requestWakeLock();
    document.addEventListener("visibilitychange", onVisibility);
  }
}

export async function stopWatching() {
  clearInterval(ticker);
  ticker = null;
  if (watcherId !== null) {
    await BackgroundGeolocation.removeWatcher({ id: watcherId }).catch(() => {});
    watcherId = null;
  }
  if (webWatch !== null) {
    navigator.geolocation.clearWatch(webWatch);
    webWatch = null;
    document.removeEventListener("visibilitychange", onVisibility);
  }
  await wakeLock?.release?.().catch(() => {});
  wakeLock = null;
  rec.watching = false;
}

export async function start(challenge, activity) {
  rec.data = {
    challenge,
    activity,
    startedAt: Date.now(),
    pausedTotal: 0,
    pauseStart: null,
    paused: false,
    finished: false,
    segments: [[]],
  };
  persist();
  await startWatching();
}

export function pause() {
  if (!rec.data || rec.data.paused) return;
  rec.data.paused = true;
  rec.data.pauseStart = Date.now();
  persist();
}

export function resume() {
  if (!rec.data || !rec.data.paused) return;
  rec.data.pausedTotal += Date.now() - rec.data.pauseStart;
  rec.data.pauseStart = null;
  rec.data.paused = false;
  rec.data.segments.push([]); // pause = new segment, no line across the gap
  persist();
}

/** Ends the recording; data stays until saved or discarded. */
export async function finish() {
  if (!rec.data) return;
  if (rec.data.paused) resume();
  rec.data.finished = true;
  rec.data.endedAt = Date.now();
  rec.data.duration = Math.round(elapsedSeconds(rec.data, rec.data.endedAt));
  rec.data.segments = rec.data.segments.filter((s) => s.length >= 2);
  persist();
  await stopWatching();
}

export async function discard() {
  await stopWatching();
  rec.data = null;
  persist();
}

/** Opens the system settings (native only), e.g. after denied permission. */
export function openSettings() {
  if (isNative) BackgroundGeolocation.openSettings();
}
