const nf = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });

export function fmt(n) {
  return nf.format(n || 0);
}

export function fmt2(n) {
  return nf2.format(n || 0);
}

/** Local date as YYYY-MM-DD. */
export function todayISO() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

function toDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function daysBetween(a, b) {
  return Math.round((toDate(b) - toDate(a)) / 86400000);
}

export function fmtDate(iso, withYear = false) {
  if (!iso) return "";
  return toDate(iso).toLocaleDateString("de-DE", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

/** Accepts "12,5" and "12.5". Returns NaN for garbage. */
export function parseNum(s) {
  const t = String(s ?? "").trim().replace(",", ".");
  return t === "" ? NaN : Number(t);
}

/** Status and time info of a challenge relative to today. */
export function timing(ch) {
  const today = todayISO();
  const totalDays = daysBetween(ch.start, ch.end) + 1;
  if (today < ch.start) {
    return { state: "upcoming", startsIn: daysBetween(today, ch.start), totalDays, expected: 0 };
  }
  if (today > ch.end) {
    return { state: "done", totalDays, expected: 1 };
  }
  const elapsed = daysBetween(ch.start, today) + 1;
  return {
    state: "active",
    daysLeft: totalDays - elapsed,
    totalDays,
    expected: elapsed / totalDays, // share of the target the team should have by now
  };
}

/** "heute, 14:05" / "gestern, 9:30" / "vor 3 Tagen" / "12. Dez. 2026" for a PocketBase date string. */
export function fmtAgo(pbDate) {
  if (!pbDate) return "";
  const d = new Date(String(pbDate).replace(" ", "T"));
  if (isNaN(d)) return "";
  const time = d.toLocaleTimeString("de-DE", { hour: "numeric", minute: "2-digit" });
  const startOfDay = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);
  if (days <= 0) return `heute, ${time}`;
  if (days === 1) return `gestern, ${time}`;
  if (days < 7) return `vor ${days} Tagen`;
  return d.toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" });
}
