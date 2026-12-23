/// <reference path="../pb_data/types.d.ts" />

// 1-gegen-1-Duelle. Independent of team challenges, with their own entries (km).
// The whole team can read duels and their entries; every write goes through the
// /api/tc/duels endpoints (main.pb.js), so all write rules are null.
const DATE = "^\\d{4}-\\d{2}-\\d{2}$";

migrate((app) => {
  const teams = app.findCollectionByNameOrId("teams");
  const users = app.findCollectionByNameOrId("users");

  const duels = new Collection({
    type: "base",
    name: "duels",
    listRule: "team = @request.auth.team",
    viewRule: "team = @request.auth.team",
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: "team", type: "relation", required: true, collectionId: teams.id, maxSelect: 1, cascadeDelete: true },
      { name: "challenger", type: "relation", required: true, collectionId: users.id, maxSelect: 1, cascadeDelete: true },
      // empty = open challenge, the first team member to accept becomes the opponent
      { name: "opponent", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: true },
      { name: "mode", type: "select", required: true, maxSelect: 1, values: ["most", "first"] },
      { name: "target", type: "number", min: 0 }, // km, only for mode "first"
      { name: "start", type: "text", pattern: DATE }, // set on accept
      { name: "end", type: "text", required: true, pattern: DATE },
      { name: "status", type: "select", required: true, maxSelect: 1, values: ["pending", "active", "finished", "declined", "cancelled"] },
      { name: "winner", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_duels_team ON duels (team)"],
  });
  app.save(duels);

  const duelEntries = new Collection({
    type: "base",
    name: "duel_entries",
    listRule: "duel.team = @request.auth.team",
    viewRule: "duel.team = @request.auth.team",
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: "duel", type: "relation", required: true, collectionId: duels.id, maxSelect: 1, cascadeDelete: true },
      { name: "user", type: "relation", required: true, collectionId: users.id, maxSelect: 1, cascadeDelete: true },
      { name: "amount", type: "number", required: true, min: 0.01, max: 100000 },
      { name: "date", type: "text", required: true, pattern: DATE },
      { name: "note", type: "text", max: 200 },
      { name: "created", type: "autodate", onCreate: true },
    ],
    indexes: ["CREATE INDEX idx_duel_entries_duel ON duel_entries (duel)"],
  });
  app.save(duelEntries);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("duel_entries"));
  app.delete(app.findCollectionByNameOrId("duels"));
});
