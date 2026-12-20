/// <reference path="../pb_data/types.d.ts" />

// When a player first logged in with her code and when she last used the app.
// Hidden: only exposed to trainers through /api/tc/players.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  users.fields.add(new DateField({ name: "first_login", hidden: true }));
  users.fields.add(new DateField({ name: "last_seen", hidden: true }));
  app.save(users);
  // Members who logged in before this existed: their first entry proves it.
  app.db().newQuery(
    "UPDATE users SET first_login = (SELECT MIN(created) FROM entries WHERE entries.user = users.id) " +
    "WHERE first_login = '' AND EXISTS (SELECT 1 FROM entries WHERE entries.user = users.id)"
  ).execute();
}, (app) => {
  const users = app.findCollectionByNameOrId("users");
  users.fields.removeByName("first_login");
  users.fields.removeByName("last_seen");
  app.save(users);
});
