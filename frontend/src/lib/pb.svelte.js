import PocketBase from "pocketbase";

export const pb = new PocketBase(window.location.origin);
pb.autoCancellation(false);

/** Reactive view of the logged-in user. */
export const session = $state({ user: pb.authStore.record });
pb.authStore.onChange(() => {
  session.user = pb.authStore.record;
});

export function isTrainer() {
  return session.user?.role === "trainer";
}

/** Renews the session token on app start; drops it if the user was removed or got a new QR code. */
export async function refreshSession() {
  if (!pb.authStore.token) return;
  try {
    await pb.collection("users").authRefresh();
  } catch (e) {
    if (e?.status && e.status !== 0) pb.authStore.clear();
  }
}

/** QR login: exchanges a login code for a session. */
export async function joinWithToken(raw) {
  const res = await pb.send("/api/tc/join", { method: "POST", body: { token: raw } });
  pb.authStore.save(res.token, res.record);
  return res.record;
}

export function logout() {
  pb.authStore.clear();
}

/** Human readable error message from a PocketBase error. */
export function errorText(e) {
  if (!e) return "";
  if (e.status === 0) return "Keine Verbindung zum Server.";
  const r = e.response || {};
  const fields = Object.entries(r.data || {})
    .map(([k, v]) => `${k}: ${v?.message || v}`)
    .join(", ");
  return fields ? `${r.message || "Fehler"} (${fields})` : r.message || e.message || String(e);
}

/** Absolute join link for a login code (used in QR codes). */
export function joinLink(code) {
  return `${window.location.origin}/#/join/${String(code).replace(/[^a-zA-Z0-9]/g, "")}`;
}
