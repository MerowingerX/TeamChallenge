/// <reference path="../pb_data/types.d.ts" />

// GPS tracks. Visible to the whole team, but anonymous: a track only references its entry,
// and players cannot read other players' entries. Created exclusively via POST /api/tc/tracks
// (entry + track in one transaction). Deleting the entry deletes the track.
migrate((app) => {
  const challenges = app.findCollectionByNameOrId("challenges");
  const activities = app.findCollectionByNameOrId("activities");
  const entries = app.findCollectionByNameOrId("entries");

  const tracks = new Collection({
    type: "base",
    name: "tracks",
    listRule: "challenge.team = @request.auth.team",
    viewRule: "challenge.team = @request.auth.team",
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: "challenge", type: "relation", required: true, collectionId: challenges.id, maxSelect: 1, cascadeDelete: true },
      { name: "entry", type: "relation", required: true, collectionId: entries.id, maxSelect: 1, cascadeDelete: true },
      { name: "activity", type: "relation", required: true, collectionId: activities.id, maxSelect: 1, cascadeDelete: false },
      // [[ [lat, lon, secondsSinceStart], ... ], ...] one array per segment (pause = new segment),
      // start and end already cut off on the phone (privacy zone)
      { name: "segments", type: "json", maxSize: 2000000 },
      { name: "distance_m", type: "number", min: 0 },
      { name: "duration_s", type: "number", min: 0, onlyInt: true },
      { name: "created", type: "autodate", onCreate: true },
    ],
    indexes: [
      "CREATE INDEX idx_tracks_challenge ON tracks (challenge)",
      "CREATE UNIQUE INDEX idx_tracks_entry ON tracks (entry)",
    ],
  });
  app.save(tracks);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("tracks"));
});
