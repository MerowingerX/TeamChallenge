import { pb, session } from "./pb.svelte.js";

/** The logged-in user's team record (name, whatsapp_url). */
export const team = $state({ rec: null });

export async function loadTeam() {
  if (!session.user?.team) return;
  try {
    team.rec = await pb.collection("teams").getOne(session.user.team);
  } catch (_) {
    team.rec = null;
  }
}
