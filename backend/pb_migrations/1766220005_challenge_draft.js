/// <reference path="../pb_data/types.d.ts" />

// Draft challenges: visible only to trainers (to test or prepare a challenge).
// Entries and tracks of players are additionally blocked in the hooks.
const TRAINER = '@request.auth.role = "trainer"';

migrate((app) => {
  const challenges = app.findCollectionByNameOrId("challenges");
  challenges.fields.add(new BoolField({ name: "draft" }));
  challenges.listRule = `team = @request.auth.team && (draft = false || ${TRAINER})`;
  challenges.viewRule = challenges.listRule;
  app.save(challenges);

  const inVisibleChallenge = `challenge.team = @request.auth.team && (challenge.draft = false || ${TRAINER})`;
  for (const name of ["activities", "tracks"]) {
    const c = app.findCollectionByNameOrId(name);
    c.listRule = inVisibleChallenge;
    c.viewRule = inVisibleChallenge;
    app.save(c);
  }
}, (app) => {
  for (const name of ["activities", "tracks"]) {
    const c = app.findCollectionByNameOrId(name);
    c.listRule = "challenge.team = @request.auth.team";
    c.viewRule = c.listRule;
    app.save(c);
  }
  const challenges = app.findCollectionByNameOrId("challenges");
  challenges.listRule = "team = @request.auth.team";
  challenges.viewRule = challenges.listRule;
  challenges.fields.removeByName("draft");
  app.save(challenges);
});
