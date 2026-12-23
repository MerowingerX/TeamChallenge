/// <reference path="../pb_data/types.d.ts" />

// =============================================================================
// QR login
// =============================================================================

// Exchanges a login token (from the QR code) for a normal auth session.
routerAdd("POST", "/api/tc/join", (e) => {
  const lib = require(`${__hooks}/lib.js`);
  const token = lib.normalizeToken(e.requestInfo().body.token);
  if (token.length < 8) {
    throw new BadRequestError("Code ungültig.");
  }
  let user;
  try {
    user = $app.findFirstRecordByFilter("users", "login_token = {:t}", { t: token });
  } catch (_) {
    throw new UnauthorizedError("Code ungültig oder abgelaufen. Bitte neuen QR-Code beim Trainer holen.");
  }
  lib.touchUser(user.id, true);
  return $apis.recordAuthResponse(e, user, "qr");
});

// Remember when a logged-in member last used the app (written at most every 5 minutes).
routerUse((e) => {
  const auth = e.auth;
  if (auth && auth.collection().name === "users") {
    const last = auth.get("last_seen");
    const lastMs = last && !last.isZero() ? last.unix() * 1000 : 0;
    if (Date.now() - lastMs > 5 * 60 * 1000) {
      try {
        require(`${__hooks}/lib.js`).touchUser(auth.id, false);
      } catch (err) {
        $app.logger().warn("last_seen update failed", "error", String(err));
      }
    }
  }
  return e.next();
});

// =============================================================================
// Progress
// =============================================================================

routerAdd("GET", "/api/tc/challenges/{id}/progress", (e) => {
  const lib = require(`${__hooks}/lib.js`);
  const auth = lib.requireAuth(e);
  const ch = lib.findOrNull("challenges", e.request.pathValue("id"));
  if (!ch || !lib.canSeeChallenge(auth, ch)) {
    throw new NotFoundError("Challenge nicht gefunden.");
  }
  return e.json(200, lib.computeProgress(ch, auth));
});

// =============================================================================
// Player management (trainer only)
// =============================================================================

routerAdd("GET", "/api/tc/players", (e) => {
  const lib = require(`${__hooks}/lib.js`);
  const auth = lib.requireTrainer(e);
  const members = $app.findRecordsByFilter("users", "team = {:t}", "name", 0, 0, { t: auth.get("team") });
  const lastEntry = {};
  const rows = arrayOf(new DynamicModel({ user: "", last: "" }));
  $app.db()
    .newQuery("SELECT e.user AS user, MAX(e.created) AS last FROM entries e JOIN users u ON u.id = e.user WHERE u.team = {:t} GROUP BY e.user")
    .bind({ t: auth.get("team") })
    .all(rows);
  for (const r of rows) lastEntry[r.user] = r.last;
  return e.json(200, members.map((m) => Object.assign(lib.playerJSON(m, true), { last_entry: lastEntry[m.id] || "" })));
});

routerAdd("POST", "/api/tc/players", (e) => {
  const lib = require(`${__hooks}/lib.js`);
  const auth = lib.requireTrainer(e);
  const body = e.requestInfo().body;
  const name = String(body.name || "").trim();
  const role = body.role === "trainer" ? "trainer" : "player";
  if (!name) throw new BadRequestError("Name fehlt.");

  const rec = new Record($app.findCollectionByNameOrId("users"));
  rec.set("name", name);
  rec.set("team", auth.get("team"));
  rec.set("role", role);
  rec.set("login_token", lib.newToken());
  rec.set("verified", true);
  rec.setRandomPassword();
  $app.save(rec);
  return e.json(200, lib.playerJSON(rec, true));
});

routerAdd("PATCH", "/api/tc/players/{id}", (e) => {
  const lib = require(`${__hooks}/lib.js`);
  const auth = lib.requireTrainer(e);
  const rec = lib.findTeamUser(auth.get("team"), e.request.pathValue("id"));
  const body = e.requestInfo().body;

  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) throw new BadRequestError("Name fehlt.");
    rec.set("name", name);
  }
  if (body.role !== undefined) {
    const role = body.role === "trainer" ? "trainer" : "player";
    if (rec.id === auth.id && role !== "trainer") {
      throw new BadRequestError("Du kannst dir die Trainerrolle nicht selbst entziehen.");
    }
    rec.set("role", role);
  }
  $app.save(rec);
  return e.json(200, lib.playerJSON(rec, true));
});

// New QR code: old code stops working and all sessions of this person are logged out.
routerAdd("POST", "/api/tc/players/{id}/token", (e) => {
  const lib = require(`${__hooks}/lib.js`);
  const auth = lib.requireTrainer(e);
  const rec = lib.findTeamUser(auth.get("team"), e.request.pathValue("id"));
  rec.set("login_token", lib.newToken());
  rec.refreshTokenKey();
  $app.save(rec);
  return e.json(200, lib.playerJSON(rec, true));
});

routerAdd("DELETE", "/api/tc/players/{id}", (e) => {
  const lib = require(`${__hooks}/lib.js`);
  const auth = lib.requireTrainer(e);
  const rec = lib.findTeamUser(auth.get("team"), e.request.pathValue("id"));
  if (rec.id === auth.id) {
    throw new BadRequestError("Du kannst dich nicht selbst löschen.");
  }
  $app.delete(rec); // entries cascade
  return e.noContent(204);
});

// =============================================================================
// Duels (1 gegen 1). Readable by the whole team, written only here.
// =============================================================================

// Names of all team members, for the opponent dropdown (players cannot list users).
routerAdd("GET", "/api/tc/members", (e) => {
  const lib = require(`${__hooks}/lib.js`);
  const auth = lib.requireAuth(e);
  const members = $app.findRecordsByFilter("users", "team = {:t}", "name", 0, 0, { t: auth.get("team") });
  return e.json(200, members.map((m) => ({ id: m.id, name: m.get("name") })));
});

routerAdd("GET", "/api/tc/duels", (e) => {
  const lib = require(`${__hooks}/lib.js`);
  const auth = lib.requireAuth(e);
  const list = $app.findRecordsByFilter("duels", "team = {:t}", "-created", 0, 0, { t: auth.get("team") });
  return e.json(200, list.map((d) => lib.duelJSON(lib.settleDuel(d), false)));
});

routerAdd("GET", "/api/tc/duels/{id}", (e) => {
  const lib = require(`${__hooks}/lib.js`);
  const auth = lib.requireAuth(e);
  const d = lib.settleDuel(lib.findDuel(auth, e.request.pathValue("id")));
  return e.json(200, lib.duelJSON(d, true));
});

// Body: { opponent?, mode: "most"|"first", target?, end }
routerAdd("POST", "/api/tc/duels", (e) => {
  const lib = require(`${__hooks}/lib.js`);
  const auth = lib.requireAuth(e);
  const body = e.requestInfo().body;

  const opponent = String(body.opponent || "");
  if (opponent) {
    if (opponent === auth.id) throw new BadRequestError("Du kannst dich nicht selbst herausfordern.");
    lib.findTeamUser(auth.get("team"), opponent);
  }
  const mode = body.mode === "first" ? "first" : body.mode === "most" ? "most" : "";
  if (!mode) throw new BadRequestError("Variante fehlt.");
  const end = String(body.end || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) throw new BadRequestError("Enddatum fehlt.");
  if (end < lib.isoDate(0)) throw new BadRequestError("Das Enddatum liegt in der Vergangenheit.");
  if (end > lib.isoDate(366)) throw new BadRequestError("Das Enddatum liegt zu weit in der Zukunft.");
  let target = 0;
  if (mode === "first") {
    target = Math.round(Number(body.target) * 100) / 100;
    if (!(target > 0) || target > 100000) throw new BadRequestError("Bitte eine Zielmarke in km angeben.");
  }

  const d = new Record($app.findCollectionByNameOrId("duels"));
  d.set("team", auth.get("team"));
  d.set("challenger", auth.id);
  d.set("opponent", opponent);
  d.set("mode", mode);
  d.set("target", target);
  d.set("end", end);
  d.set("status", "pending");
  $app.save(d);
  return e.json(200, lib.duelJSON(d, true));
});

// Body: { action: "accept"|"decline"|"cancel" }
routerAdd("POST", "/api/tc/duels/{id}/respond", (e) => {
  const lib = require(`${__hooks}/lib.js`);
  const auth = lib.requireAuth(e);
  const id = e.request.pathValue("id");
  let d = lib.settleDuel(lib.findDuel(auth, id));
  const action = String(e.requestInfo().body.action || "");
  const open = !d.get("opponent");

  if (action === "accept") {
    if (d.get("challenger") === auth.id) throw new BadRequestError("Du kannst deine eigene Challenge nicht annehmen.");
    if (d.get("status") === "active" && d.get("opponent") !== auth.id) throw new BadRequestError("Schon vergeben – jemand anderes war schneller.");
    if (d.get("status") !== "pending") throw new BadRequestError("Die Challenge wartet nicht mehr auf Antwort.");
    if (!open && d.get("opponent") !== auth.id) throw new ForbiddenError("Diese Challenge ist an jemand anderen gerichtet.");
    if (lib.isoDate(0) > d.get("end")) throw new BadRequestError("Die Challenge ist schon abgelaufen.");

    // Re-read inside the transaction: of two people accepting an open challenge at
    // the same time, only the first one becomes the opponent.
    let problem = "";
    $app.runInTransaction((tx) => {
      const fresh = tx.findRecordById("duels", id);
      if (fresh.get("status") !== "pending") {
        problem = open ? "Schon vergeben – jemand anderes war schneller." : "Die Challenge läuft nicht mehr.";
        return;
      }
      if (open) {
        if (fresh.get("opponent")) {
          problem = "Schon vergeben – jemand anderes war schneller.";
          return;
        }
        fresh.set("opponent", auth.id);
      }
      fresh.set("status", "active");
      fresh.set("start", lib.isoDate(0));
      tx.save(fresh);
    });
    if (problem) throw new BadRequestError(problem);
  } else if (action === "decline") {
    if (open) throw new BadRequestError("Offene Challenges kann man nicht ablehnen.");
    if (d.get("opponent") !== auth.id) throw new ForbiddenError("Nur die Herausgeforderte kann ablehnen.");
    if (d.get("status") !== "pending") throw new BadRequestError("Die Challenge wartet nicht mehr auf Antwort.");
    d.set("status", "declined");
    $app.save(d);
  } else if (action === "cancel") {
    const isTrainer = auth.get("role") === "trainer";
    const status = d.get("status");
    if (status === "pending" && (d.get("challenger") === auth.id || isTrainer)) {
      // challenger withdraws (or trainer cleans up)
    } else if (status === "active" && isTrainer) {
      // trainer stops a running duel
    } else if (status === "pending" || status === "active") {
      throw new ForbiddenError(status === "active" ? "Nur Trainer können ein laufendes Duell abbrechen." : "Nur wer herausfordert, kann zurückziehen.");
    } else {
      throw new BadRequestError("Das Duell läuft nicht mehr.");
    }
    d.set("status", "cancelled");
    $app.save(d);
  } else {
    throw new BadRequestError("Unbekannte Aktion.");
  }

  d = $app.findRecordById("duels", id);
  return e.json(200, lib.duelJSON(d, true));
});

// Body: { amount (km), date, note, challenge?, activity? }
// With challenge + activity the same distance is also booked as a team challenge entry.
routerAdd("POST", "/api/tc/duels/{id}/entries", (e) => {
  const lib = require(`${__hooks}/lib.js`);
  const auth = lib.requireAuth(e);
  const d = lib.settleDuel(lib.findDuel(auth, e.request.pathValue("id")));
  const body = e.requestInfo().body;

  if (auth.id !== d.get("challenger") && auth.id !== d.get("opponent")) {
    throw new ForbiddenError("Nur die beiden im Duell können eintragen.");
  }
  if (d.get("status") !== "active") throw new BadRequestError("Das Duell läuft nicht mehr.");

  const amount = Math.round(Number(String(body.amount).replace(",", ".")) * 100) / 100;
  if (!(amount >= 0.01) || amount > 1000) throw new BadRequestError("Bitte km zwischen 0,01 und 1000 angeben.");
  const date = String(body.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestError("Datum fehlt.");
  if (date < d.get("start") || date > d.get("end")) {
    throw new BadRequestError(`Datum muss zwischen ${d.get("start")} und ${d.get("end")} liegen.`);
  }
  if (date > lib.isoDate(1)) throw new BadRequestError("Einträge in der Zukunft sind nicht erlaubt.");
  const note = String(body.note || "").trim().slice(0, 200);

  let team = null;
  if (body.challenge || body.activity) {
    const { ch, act } = lib.checkEntryData(auth, {
      user: auth.id,
      challenge: body.challenge,
      activity: body.activity,
      date: date,
    });
    const factor = lib.metresToUnit(act.get("unit"));
    if (factor === null) throw new BadRequestError(`„${act.get("name")}“ wird nicht in km oder m gezählt.`);
    team = { ch, act, amount: Math.round(amount * 1000 * factor * 100) / 100 };
  }

  $app.runInTransaction((tx) => {
    const en = new Record(tx.findCollectionByNameOrId("duel_entries"));
    en.set("duel", d.id);
    en.set("user", auth.id);
    en.set("amount", amount);
    en.set("date", date);
    en.set("note", note);
    tx.save(en);

    if (team) {
      const te = new Record(tx.findCollectionByNameOrId("entries"));
      te.set("challenge", team.ch.id);
      te.set("activity", team.act.id);
      te.set("user", auth.id);
      te.set("amount", team.amount);
      te.set("date", date);
      te.set("note", note || "Duell");
      tx.save(te);
    }
  });

  return e.json(200, lib.duelJSON(lib.settleDuel($app.findRecordById("duels", d.id)), true));
});

// Removes an own duel entry while the duel runs. A copied team entry stays.
routerAdd("DELETE", "/api/tc/duels/{id}/entries/{entry}", (e) => {
  const lib = require(`${__hooks}/lib.js`);
  const auth = lib.requireAuth(e);
  const d = lib.settleDuel(lib.findDuel(auth, e.request.pathValue("id")));
  const en = lib.findOrNull("duel_entries", e.request.pathValue("entry"));
  if (!en || en.get("duel") !== d.id) throw new NotFoundError("Eintrag nicht gefunden.");
  if (en.get("user") !== auth.id) throw new ForbiddenError("Du kannst nur eigene Einträge löschen.");
  if (d.get("status") !== "active") throw new BadRequestError("Das Duell läuft nicht mehr.");
  $app.delete(en);
  return e.json(200, lib.duelJSON(d, true));
});

// =============================================================================
// GPS tracks: entry + track in one step
// =============================================================================

// Body: { challenge, activity, date, distance_m, duration_s, segments, note }
// distance_m is the full distance measured on the phone; segments are already trimmed
// (privacy zone at start and end), so the server only checks plausibility.
routerAdd("POST", "/api/tc/tracks", (e) => {
  const lib = require(`${__hooks}/lib.js`);
  const auth = lib.requireAuth(e);
  const body = e.requestInfo().body;

  const { ch, act } = lib.checkEntryData(auth, {
    user: auth.id,
    challenge: body.challenge,
    activity: body.activity,
    date: body.date,
  });
  const factor = lib.metresToUnit(act.get("unit"));
  if (factor === null) {
    throw new BadRequestError(`„${act.get("name")}“ wird nicht in km oder m gezählt.`);
  }

  const distance = Number(body.distance_m);
  const duration = Math.round(Number(body.duration_s) || 0);
  if (!(distance > 0) || distance > 500000) throw new BadRequestError("Distanz ungültig.");
  if (duration < 0 || duration > 86400) throw new BadRequestError("Dauer ungültig.");

  const { segments, length } = lib.cleanSegments(body.segments || []);
  // trimmed track must fit into the measured distance: up to 2 x 300 m privacy zone + 10 % tolerance
  if (length > distance * 1.05 + 50 || distance > length * 1.1 + 800) {
    throw new BadRequestError("Distanz passt nicht zur Strecke.");
  }

  const amount = Math.round(distance * factor * 100) / 100;
  if (!(amount > 0)) throw new BadRequestError("Strecke zu kurz.");

  let entry;
  let track;
  $app.runInTransaction((tx) => {
    entry = new Record(tx.findCollectionByNameOrId("entries"));
    entry.set("challenge", ch.id);
    entry.set("activity", act.id);
    entry.set("user", auth.id);
    entry.set("amount", amount);
    entry.set("date", body.date);
    entry.set("note", String(body.note || "").slice(0, 200));
    tx.save(entry);

    track = new Record(tx.findCollectionByNameOrId("tracks"));
    track.set("challenge", ch.id);
    track.set("entry", entry.id);
    track.set("activity", act.id);
    track.set("segments", segments);
    track.set("distance_m", Math.round(distance));
    track.set("duration_s", duration);
    tx.save(track);
  });

  return e.json(200, { entry: entry, track: { id: track.id, distance_m: track.get("distance_m") } });
});

// =============================================================================
// Validation hooks
// =============================================================================

onRecordCreateRequest((e) => {
  require(`${__hooks}/lib.js`).validateEntry(e, false);
  e.next();
}, "entries");

onRecordUpdateRequest((e) => {
  require(`${__hooks}/lib.js`).validateEntry(e, true);
  e.next();
}, "entries");

// Activities: the target challenge must belong to the trainer's team.
onRecordCreateRequest((e) => {
  const lib = require(`${__hooks}/lib.js`);
  if (!e.hasSuperuserAuth()) {
    const auth = lib.requireTrainer(e);
    const ch = lib.findOrNull("challenges", e.record.get("challenge"));
    if (!ch || ch.get("team") !== auth.get("team")) {
      throw new BadRequestError("Challenge nicht gefunden.");
    }
  }
  e.next();
}, "activities");

onRecordUpdateRequest((e) => {
  if (!e.hasSuperuserAuth() && e.record.get("challenge") !== e.record.original().get("challenge")) {
    throw new BadRequestError("Die Challenge einer Aktivität kann nicht geändert werden.");
  }
  e.next();
}, "activities");

onRecordValidate((e) => {
  if (e.record.get("end") < e.record.get("start")) {
    throw new BadRequestError("Ende liegt vor dem Start.");
  }
  e.next();
}, "challenges");

// =============================================================================
// CLI
//   ./pocketbase setup "<Teamname>" "<Trainername>"   -> team + trainer + login link
//   ./pocketbase login-link "<Name>"                   -> login link of an existing person
// =============================================================================

$app.rootCmd.addCommand(new Command({
  use: "setup <team> <trainer>",
  short: "Legt ein Team mit Trainer an und gibt den Login-Link aus",
  run: (cmd, args) => {
    const lib = require(`${__hooks}/lib.js`);
    if (args.length < 2) {
      console.log('Aufruf: pocketbase setup "<Teamname>" "<Trainername>"');
      return;
    }
    const team = new Record($app.findCollectionByNameOrId("teams"));
    team.set("name", args[0]);
    $app.save(team);

    const trainer = new Record($app.findCollectionByNameOrId("users"));
    trainer.set("name", args[1]);
    trainer.set("team", team.id);
    trainer.set("role", "trainer");
    trainer.set("login_token", lib.newToken());
    trainer.set("verified", true);
    trainer.setRandomPassword();
    $app.save(trainer);

    const base = $os.getenv("APP_URL") || $app.settings().meta.appURL || "http://localhost:8090";
    console.log(`Team "${args[0]}" angelegt, Trainer "${args[1]}".`);
    console.log(`Login-Link: ${base}/#/join/${trainer.get("login_token")}`);
    console.log(`Code:       ${lib.formatToken(trainer.get("login_token"))}`);
  },
}));

$app.rootCmd.addCommand(new Command({
  use: "login-link <name>",
  short: "Gibt den Login-Link einer Person aus",
  run: (cmd, args) => {
    const lib = require(`${__hooks}/lib.js`);
    const users = $app.findRecordsByFilter("users", "name ~ {:n}", "name", 0, 0, { n: args[0] || "" });
    const base = $os.getenv("APP_URL") || $app.settings().meta.appURL || "http://localhost:8090";
    if (!users.length) console.log("Niemand gefunden.");
    for (const u of users) {
      if (!u.get("login_token")) {
        u.set("login_token", lib.newToken());
        $app.save(u);
      }
      console.log(`${u.get("name")} (${u.get("role")}): ${base}/#/join/${u.get("login_token")}`);
    }
  },
}));
