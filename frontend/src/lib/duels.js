// Shared helpers for duels (1 gegen 1). Data comes from /api/tc/duels.
import { pb } from "./pb.svelte.js";
import { fmt, fmtDate, daysBetween, todayISO } from "./util.js";

export function loadDuels() {
  return pb.send("/api/tc/duels", {});
}

/** "Wer bis 30. Dez. mehr läuft" / "Wer zuerst 20 km schafft" */
export function modeText(d) {
  return d.mode === "first" ? `Wer zuerst ${fmt(d.target)} km schafft` : `Wer bis ${fmtDate(d.end)} mehr läuft`;
}

export function daysLeft(d) {
  return Math.max(0, daysBetween(todayISO(), d.end));
}

export function involves(d, uid) {
  return d.challenger.id === uid || d.opponent?.id === uid;
}

export function nameOf(d, uid) {
  if (d.challenger.id === uid) return d.challenger.name;
  if (d.opponent?.id === uid) return d.opponent.name;
  return "?";
}

/** Short status badge: { text, cls } */
export function badge(d) {
  switch (d.status) {
    case "pending":
      return { text: d.open ? "offen" : "Anfrage", cls: "pending" };
    case "active": {
      const n = daysLeft(d);
      return { text: n === 0 ? "letzter Tag" : `noch ${n} ${n === 1 ? "Tag" : "Tage"}`, cls: "active" };
    }
    case "finished":
      return { text: d.winner ? `🏆 ${nameOf(d, d.winner)}` : "unentschieden", cls: "done" };
    case "declined":
      return { text: "abgelehnt", cls: "done" };
    default:
      return { text: "abgebrochen", cls: "done" };
  }
}

/** "Anna 5,5 : 3,2 Berta" */
export function scoreLine(d) {
  const a = d.score[d.challenger.id] ?? 0;
  if (!d.opponent) return `${d.challenger.name} wartet auf Gegner`;
  const b = d.score[d.opponent.id] ?? 0;
  return `${d.challenger.name} ${fmt(a)} : ${fmt(b)} ${d.opponent.name}`;
}
