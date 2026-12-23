/// <reference path="../pb_data/types.d.ts" />

// Shared helpers for the hooks. Must be require()d inside each handler,
// because PocketBase handlers cannot see variables from the outer file scope.

const TOKEN_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no i, l, o, 0, 1
const TOKEN_LENGTH = 12;

function newToken() {
  return $security.randomStringWithAlphabet(TOKEN_LENGTH, TOKEN_ALPHABET);
}

/** Accepts "abcd-efgh-jkmn", full join URLs, mixed case, spaces. */
function normalizeToken(raw) {
  let s = String(raw || "");
  const hash = s.lastIndexOf("/join/");
  if (hash >= 0) s = s.slice(hash + 6);
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function formatToken(token) {
  return String(token || "").replace(/(.{4})(?=.)/g, "$1-");
}

/** YYYY-MM-DD for "now" with tolerance, used to reject entries far in the future. */
function isoDate(offsetDays) {
  const d = new Date(Date.now() + (offsetDays || 0) * 86400000);
  return d.toISOString().slice(0, 10);
}

function requireAuth(e) {
  if (!e.auth || e.auth.collection().name !== "users") {
    throw new UnauthorizedError("Bitte zuerst anmelden.");
  }
  return e.auth;
}

function requireTrainer(e) {
  const auth = requireAuth(e);
  if (auth.get("role") !== "trainer") {
    throw new ForbiddenError("Nur für Trainer.");
  }
  return auth;
}

function findOrNull(collection, id) {
  if (!id) return null;
  try {
    return $app.findRecordById(collection, id);
  } catch (_) {
    return null;
  }
}

/** Team member lookup that never leaks users of other teams. */
function findTeamUser(teamId, userId) {
  const u = findOrNull("users", userId);
  if (!u || u.get("team") !== teamId) {
    throw new NotFoundError("Person nicht gefunden.");
  }
  return u;
}

function playerJSON(rec, withToken) {
  const out = {
    id: rec.id,
    name: rec.get("name"),
    role: rec.get("role"),
    created: rec.get("created"),
    first_login: String(rec.get("first_login") || ""),
    last_seen: String(rec.get("last_seen") || ""),
  };
  if (withToken) out.login_token = formatToken(rec.get("login_token"));
  return out;
}

// Stores "now" as last_seen (and first_login if unset) without touching the
// record's other fields, its updated timestamp or any record hooks.
function touchUser(id, firstLogin) {
  const now = new DateTime().string();
  const sql = firstLogin
    ? "UPDATE users SET last_seen = {:now}, first_login = CASE WHEN first_login = '' THEN {:now} ELSE first_login END WHERE id = {:id}"
    : "UPDATE users SET last_seen = {:now} WHERE id = {:id}";
  $app.db().newQuery(sql).bind({ now: now, id: id }).execute();
}

function round(n) {
  return Math.round(n * 100) / 100;
}

/**
 * Validates an entry create/update request.
 * Players may only book for themselves; trainers for anyone in their team.
 */
function validateEntry(e, isUpdate) {
  if (e.hasSuperuserAuth()) return;
  const auth = requireAuth(e);
  const r = e.record;
  const isTrainer = auth.get("role") === "trainer";

  if (isUpdate) {
    const orig = r.original();
    if (r.get("challenge") !== orig.get("challenge")) {
      throw new BadRequestError("Die Challenge eines Eintrags kann nicht geändert werden.");
    }
    if (r.get("user") !== orig.get("user") && !isTrainer) {
      throw new ForbiddenError("Eintrag gehört jemand anderem.");
    }
  }

  if (!r.get("user")) r.set("user", auth.id);
  checkEntryData(auth, {
    user: r.get("user"),
    challenge: r.get("challenge"),
    activity: r.get("activity"),
    date: r.get("date"),
  });
}

/**
 * Shared checks for entries: user in team (trainer) or self, challenge of own team,
 * activity of that challenge, date inside the challenge and not in the future.
 * Returns { ch, act }.
 */
/** Same team, and drafts only for trainers. */
function canSeeChallenge(auth, ch) {
  if (ch.get("team") !== auth.get("team")) return false;
  return !ch.get("draft") || auth.get("role") === "trainer";
}

function checkEntryData(auth, d) {
  if (d.user !== auth.id) {
    if (auth.get("role") !== "trainer") throw new ForbiddenError("Du kannst nur für dich selbst eintragen.");
    findTeamUser(auth.get("team"), d.user);
  }

  const ch = findOrNull("challenges", d.challenge);
  if (!ch || !canSeeChallenge(auth, ch)) {
    throw new BadRequestError("Challenge nicht gefunden.");
  }
  const act = findOrNull("activities", d.activity);
  if (!act || act.get("challenge") !== ch.id) {
    throw new BadRequestError("Diese Aktivität gehört nicht zur Challenge.");
  }

  const date = String(d.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new BadRequestError("Datum fehlt.");
  }
  if (date < ch.get("start") || date > ch.get("end")) {
    throw new BadRequestError(`Datum muss zwischen ${ch.get("start")} und ${ch.get("end")} liegen.`);
  }
  if (date > isoDate(1)) {
    throw new BadRequestError("Einträge in der Zukunft sind nicht erlaubt.");
  }
  return { ch, act };
}

// ---------------------------------------------------------------------------
// GPS tracks
// ---------------------------------------------------------------------------

/** Factor from metres to the activity unit, or null if the activity is not distance based. */
function metresToUnit(unit) {
  const u = String(unit || "").trim().toLowerCase();
  if (u === "km") return 1 / 1000;
  if (u === "m") return 1;
  return null;
}

function haversine(a, b) {
  const R = 6371000;
  const toRad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * toRad;
  const dLon = (b[1] - a[1]) * toRad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * toRad) * Math.cos(b[0] * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Validates and normalizes segments; returns { segments, length }. */
function cleanSegments(raw) {
  if (!Array.isArray(raw)) throw new BadRequestError("Strecke fehlt.");
  let total = 0;
  let count = 0;
  const segments = [];
  for (const seg of raw) {
    if (!Array.isArray(seg)) throw new BadRequestError("Strecke ungültig.");
    const out = [];
    for (const p of seg) {
      if (!Array.isArray(p) || p.length < 2) throw new BadRequestError("Strecke ungültig.");
      const lat = Number(p[0]);
      const lon = Number(p[1]);
      const t = Math.max(0, Math.round(Number(p[2]) || 0));
      if (!(lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180)) throw new BadRequestError("Strecke ungültig.");
      out.push([Math.round(lat * 1e5) / 1e5, Math.round(lon * 1e5) / 1e5, t]);
    }
    for (let i = 1; i < out.length; i++) total += haversine(out[i - 1], out[i]);
    count += out.length;
    if (out.length >= 2) segments.push(out);
  }
  if (count > 20000) throw new BadRequestError("Strecke zu lang.");
  return { segments, length: total };
}


/** Team progress of a challenge. Per-player numbers only for trainers. */
function computeProgress(ch, auth) {
  const isTrainer = auth.get("role") === "trainer";
  const acts = $app.findRecordsByFilter("activities", "challenge = {:c}", "sort,created", 0, 0, { c: ch.id });
  const entries = $app.findRecordsByFilter("entries", "challenge = {:c}", "", 0, 0, { c: ch.id });

  const actMap = {};
  const activities = acts.map((a) => {
    const row = {
      id: a.id,
      name: a.get("name"),
      unit: a.get("unit"),
      per_point: a.get("per_point"),
      amount: 0,
      points: 0,
    };
    actMap[a.id] = row;
    return row;
  });

  const perUser = {};
  let total = 0;
  let mine = 0;
  for (const en of entries) {
    const act = actMap[en.get("activity")];
    if (!act) continue;
    const amount = en.get("amount");
    const pts = amount / act.per_point;
    total += pts;
    act.amount += amount;
    act.points += pts;
    const uid = en.get("user");
    if (uid === auth.id) mine += pts;
    if (isTrainer) {
      const u = perUser[uid] || (perUser[uid] = { points: 0, entries: 0, byActivity: {} });
      u.points += pts;
      u.entries += 1;
      u.byActivity[act.id] = (u.byActivity[act.id] || 0) + amount;
    }
  }

  const result = {
    challenge: {
      id: ch.id,
      title: ch.get("title"),
      description: ch.get("description"),
      target: ch.get("target"),
      target_unit: ch.get("target_unit"),
      start: ch.get("start"),
      end: ch.get("end"),
      draft: !!ch.get("draft"),
    },
    total: round(total),
    mine: round(mine),
    activities: activities.map((a) => ({ ...a, amount: round(a.amount), points: round(a.points) })),
  };

  if (isTrainer) {
    const members = $app.findRecordsByFilter("users", "team = {:t}", "name", 0, 0, { t: auth.get("team") });
    result.players = members
      .map((m) => {
        const u = perUser[m.id] || { points: 0, entries: 0, byActivity: {} };
        const byActivity = {};
        for (const k in u.byActivity) byActivity[k] = round(u.byActivity[k]);
        return { id: m.id, name: m.get("name"), role: m.get("role"), points: round(u.points), entries: u.entries, byActivity };
      })
      .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  }
  return result;
}

// ---------------------------------------------------------------------------
// Duels (1 gegen 1)
// ---------------------------------------------------------------------------

/** km per person and the entries (oldest first) of a duel. */
function sumDuel(id) {
  const list = $app.findRecordsByFilter("duel_entries", "duel = {:d}", "created,id", 0, 0, { d: id });
  const totals = {};
  const entries = list.map((en) => {
    const uid = en.get("user");
    totals[uid] = (totals[uid] || 0) + en.get("amount");
    return {
      id: en.id,
      user: uid,
      amount: en.get("amount"),
      date: en.get("date"),
      note: en.get("note"),
      created: String(en.get("created")),
    };
  });
  return { totals, entries };
}

/**
 * Ends a duel when its time is up or (mode "first") someone reached the target.
 * Saves the record if the status changed and returns it.
 */
function settleDuel(d) {
  const status = d.get("status");
  const over = isoDate(0) > d.get("end");

  if (status === "pending") {
    if (over) {
      d.set("status", "cancelled"); // nobody accepted in time
      $app.save(d);
    }
    return d;
  }
  if (status !== "active") return d;

  const a = d.get("challenger");
  const b = d.get("opponent");
  const { totals, entries } = sumDuel(d.id);

  if (d.get("mode") === "first") {
    const target = d.get("target");
    const run = {};
    for (const en of entries) {
      if (en.user !== a && en.user !== b) continue;
      run[en.user] = (run[en.user] || 0) + en.amount;
      if (round(run[en.user]) >= target) {
        d.set("winner", en.user);
        d.set("status", "finished");
        $app.save(d);
        return d;
      }
    }
  }

  if (over) {
    const ka = round(totals[a] || 0);
    const kb = round(totals[b] || 0);
    d.set("winner", ka > kb ? a : kb > ka ? b : ""); // tie: no winner
    d.set("status", "finished");
    $app.save(d);
  }
  return d;
}

function userRef(id) {
  if (!id) return null;
  const u = findOrNull("users", id);
  return { id: id, name: u ? u.get("name") : "?" };
}

function duelJSON(d, withEntries) {
  const a = d.get("challenger");
  const b = d.get("opponent");
  const { totals, entries } = sumDuel(d.id);
  const score = {};
  for (const uid of [a, b]) if (uid) score[uid] = round(totals[uid] || 0);
  const out = {
    id: d.id,
    challenger: userRef(a),
    opponent: userRef(b),
    open: !b,
    mode: d.get("mode"),
    target: d.get("target"),
    start: d.get("start"),
    end: d.get("end"),
    status: d.get("status"),
    winner: d.get("winner") || "",
    score: score,
    created: String(d.get("created")),
  };
  if (withEntries) out.entries = entries.reverse(); // newest first for display
  return out;
}

/** Duel of the user's team, 404 otherwise. */
function findDuel(auth, id) {
  const d = findOrNull("duels", id);
  if (!d || d.get("team") !== auth.get("team")) {
    throw new NotFoundError("Duell nicht gefunden.");
  }
  return d;
}

module.exports = {
  isoDate,
  round,
  sumDuel,
  settleDuel,
  duelJSON,
  findDuel,
  newToken,
  normalizeToken,
  formatToken,
  requireAuth,
  requireTrainer,
  findOrNull,
  findTeamUser,
  playerJSON,
  touchUser,
  validateEntry,
  checkEntryData,
  canSeeChallenge,
  computeProgress,
  metresToUnit,
  haversine,
  cleanSegments,
};
