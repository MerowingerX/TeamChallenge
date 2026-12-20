/// <reference path="../pb_data/types.d.ts" />

// Initial schema: teams, users (extended), challenges, activities, entries.
//
// Access model:
// - Everyone sees their own team, its challenges and activities.
// - Players see only their own entries. Team totals come from /api/tc/challenges/{id}/progress.
// - Trainers manage challenges/activities of their team and see all entries of their team.
// - Users are managed exclusively through the custom /api/tc/players endpoints.

const TRAINER = '@request.auth.role = "trainer"';

migrate((app) => {
  // ---- teams -------------------------------------------------------------
  const teams = new Collection({
    type: "base",
    name: "teams",
    listRule: "id = @request.auth.team",
    viewRule: "id = @request.auth.team",
    createRule: null,
    updateRule: `${TRAINER} && id = @request.auth.team`,
    deleteRule: null,
    fields: [
      { name: "name", type: "text", required: true, max: 100 },
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
  });
  app.save(teams);

  // ---- users (extend the default auth collection) -------------------------
  const users = app.findCollectionByNameOrId("users");
  users.fields.add(new RelationField({
    name: "team", required: true, collectionId: teams.id, maxSelect: 1, cascadeDelete: true,
  }));
  users.fields.add(new SelectField({
    name: "role", required: true, maxSelect: 1, values: ["trainer", "player"],
  }));
  users.fields.add(new TextField({
    name: "login_token", hidden: true, max: 64,
  }));
  const email = users.fields.getByName("email");
  email.required = false;
  const nameField = users.fields.getByName("name");
  nameField.required = true;
  nameField.max = 60;

  users.listRule = `id = @request.auth.id || (${TRAINER} && team = @request.auth.team)`;
  users.viewRule = users.listRule;
  users.createRule = null;
  users.updateRule = null;
  users.deleteRule = null;
  users.passwordAuth.enabled = false;
  users.authAlert.enabled = false;
  users.authToken.duration = 60 * 60 * 24 * 365; // 1 year, refreshed on every app start
  users.addIndex("idx_users_login_token", true, "login_token", "login_token != ''");
  app.save(users);

  // ---- challenges ----------------------------------------------------------
  const challenges = new Collection({
    type: "base",
    name: "challenges",
    listRule: "team = @request.auth.team",
    viewRule: "team = @request.auth.team",
    createRule: `${TRAINER} && @request.body.team = @request.auth.team`,
    updateRule: `${TRAINER} && team = @request.auth.team && (@request.body.team:isset = false || @request.body.team = @request.auth.team)`,
    deleteRule: `${TRAINER} && team = @request.auth.team`,
    fields: [
      { name: "team", type: "relation", required: true, collectionId: teams.id, maxSelect: 1, cascadeDelete: true },
      { name: "title", type: "text", required: true, max: 100 },
      { name: "description", type: "text", max: 1000 },
      { name: "target", type: "number", required: true, min: 1 },
      { name: "target_unit", type: "text", required: true, max: 40 }, // e.g. "km Laufen"
      { name: "start", type: "text", required: true, pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      { name: "end", type: "text", required: true, pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
  });
  app.save(challenges);

  // ---- activities (allowed alternatives per challenge) ---------------------
  const activities = new Collection({
    type: "base",
    name: "activities",
    listRule: "challenge.team = @request.auth.team",
    viewRule: "challenge.team = @request.auth.team",
    // team check for create happens in the hook (relation of the request body)
    createRule: TRAINER,
    updateRule: `${TRAINER} && challenge.team = @request.auth.team`,
    deleteRule: `${TRAINER} && challenge.team = @request.auth.team`,
    fields: [
      { name: "challenge", type: "relation", required: true, collectionId: challenges.id, maxSelect: 1, cascadeDelete: true },
      { name: "name", type: "text", required: true, max: 40 },   // "Radfahren"
      { name: "unit", type: "text", required: true, max: 20 },   // "km"
      { name: "per_point", type: "number", required: true, min: 0.0001 }, // 3 => 3 km = 1 Punkt
      { name: "sort", type: "number", onlyInt: true },
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
  });
  app.save(activities);

  // ---- entries --------------------------------------------------------------
  const ownOrTrainer = `user = @request.auth.id || (${TRAINER} && challenge.team = @request.auth.team)`;
  const entries = new Collection({
    type: "base",
    name: "entries",
    listRule: ownOrTrainer,
    viewRule: ownOrTrainer,
    // detailed validation (team, activity belongs to challenge, date range) in the hook
    createRule: '@request.auth.id != ""',
    updateRule: ownOrTrainer,
    deleteRule: ownOrTrainer,
    fields: [
      { name: "challenge", type: "relation", required: true, collectionId: challenges.id, maxSelect: 1, cascadeDelete: true },
      // no cascade: an activity with entries cannot be deleted
      { name: "activity", type: "relation", required: true, collectionId: activities.id, maxSelect: 1, cascadeDelete: false },
      { name: "user", type: "relation", required: true, collectionId: users.id, maxSelect: 1, cascadeDelete: true },
      { name: "amount", type: "number", required: true, min: 0.01, max: 100000 },
      { name: "date", type: "text", required: true, pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      { name: "note", type: "text", max: 200 },
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: [
      "CREATE INDEX idx_entries_challenge ON entries (challenge)",
      "CREATE INDEX idx_entries_user ON entries (user)",
    ],
  });
  app.save(entries);
}, (app) => {
  for (const name of ["entries", "activities", "challenges"]) {
    app.delete(app.findCollectionByNameOrId(name));
  }
  const users = app.findCollectionByNameOrId("users");
  users.fields.removeByName("team");
  users.fields.removeByName("role");
  users.fields.removeByName("login_token");
  users.removeIndex("idx_users_login_token");
  users.passwordAuth.enabled = true;
  app.save(users);
  app.delete(app.findCollectionByNameOrId("teams"));
});
