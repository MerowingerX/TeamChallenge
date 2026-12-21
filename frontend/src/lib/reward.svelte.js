// Celebration shown after a player logged an entry or saved a track.
// Global so it survives the navigation from the recording page back to the challenge.

export const reward = $state({ data: null });

/**
 * @param {object} progress  /api/tc/challenges/{id}/progress response *after* saving
 * @param {number} points    points of the new entry (in the challenge's target unit)
 * @param {object} [extra]   { activity, amount, unit, distance_m, duration_s } for the summary line
 */
export function celebrate(progress, points, extra = {}) {
  const ch = progress.challenge;
  const after = progress.total;
  const before = Math.max(0, after - points);
  reward.data = { ch, before, after, points, extra, at: Date.now() };
}

export function closeReward() {
  reward.data = null;
}

const MILESTONES = [25, 50, 75, 100];

/** Highest team milestone (in %) crossed by this entry, or null. */
export function crossedMilestone(before, after, target) {
  const b = (before / target) * 100;
  const a = (after / target) * 100;
  const hit = MILESTONES.filter((m) => b < m && a >= m);
  return hit.length ? hit[hit.length - 1] : null;
}

const CHEERS = [
  "Stark gemacht!",
  "Jeder Schritt zählt!",
  "Weiter so!",
  "Das Team sagt danke!",
  "Super Einsatz!",
  "Klasse, dranbleiben!",
  "Bärenstark!",
  "Läuft bei dir!",
];

export function randomCheer() {
  return CHEERS[Math.floor(Math.random() * CHEERS.length)];
}
