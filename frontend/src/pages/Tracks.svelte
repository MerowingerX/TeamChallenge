<script>
  import { pb, session, errorText } from "../lib/pb.svelte.js";
  import { go } from "../lib/router.svelte.js";
  import { fmt, fmt2 } from "../lib/util.js";
  import { fmtDuration, fmtPace } from "../lib/geo.js";
  import TrackMap from "../components/TrackMap.svelte";

  let { id, focus = null } = $props();

  const PALETTE = ["#1e4fa3", "#0f766e", "#d97706", "#9333ea", "#dc2626", "#0891b2", "#65a30d"];

  let challenge = $state(null);
  let activities = $state([]);
  let tracks = $state([]);
  let mine = $state(new Set()); // entry ids of the current user
  let onlyMine = $state(false);
  let error = $state("");

  const colorOf = $derived(Object.fromEntries(activities.map((a, i) => [a.id, PALETTE[i % PALETTE.length]])));
  const nameOf = $derived(Object.fromEntries(activities.map((a) => [a.id, a.name])));

  const shown = $derived(
    tracks
      .filter((t) => !onlyMine || mine.has(t.entry))
      .map((t) => {
        const own = mine.has(t.entry);
        const fast = /rad|bike|mtb|ski|inline|roller/i.test(nameOf[t.activity] || "");
        return {
          id: t.id,
          segments: t.segments,
          color: colorOf[t.activity],
          weight: t.id === focus ? 7 : own ? 5 : 3,
          opacity: t.id === focus ? 1 : own ? 0.9 : 0.55,
          popup:
            `<strong>${nameOf[t.activity] ?? ""}</strong>${own ? " · deine Strecke" : ""}<br>` +
            `${fmt2(t.distance_m / 1000)} km · ${fmtDuration(t.duration_s)} · ${fmtPace(t.distance_m, t.duration_s, fast)}`,
        };
      })
  );

  const stats = $derived(
    activities
      .map((a) => {
        const ts = tracks.filter((t) => t.activity === a.id);
        return { id: a.id, name: a.name, count: ts.length, km: ts.reduce((s, t) => s + t.distance_m, 0) / 1000 };
      })
      .filter((s) => s.count)
  );

  async function load() {
    try {
      const [ch, acts, trs, own] = await Promise.all([
        pb.collection("challenges").getOne(id),
        pb.collection("activities").getFullList({ filter: pb.filter("challenge = {:c}", { c: id }), sort: "sort,created" }),
        pb.collection("tracks").getFullList({ filter: pb.filter("challenge = {:c}", { c: id }), sort: "created" }),
        pb.collection("entries").getFullList({
          filter: pb.filter("challenge = {:c} && user = {:u}", { c: id, u: session.user.id }),
          fields: "id",
        }),
      ]);
      challenge = ch;
      activities = acts;
      tracks = trs;
      mine = new Set(own.map((e) => e.id));
    } catch (e) {
      error = errorText(e);
    }
  }

  $effect(() => {
    load();
  });
</script>

<button class="link back" onclick={() => go(`/c/${id}`)}>← Zur Challenge</button>
{#if error}<p class="error">{error}</p>{/if}

{#if challenge}
  <section class="card">
    <h1>Strecken</h1>
    <p class="muted small">{challenge.title} · {tracks.length} {tracks.length === 1 ? "Strecke" : "Strecken"} vom Team, ohne Namen</p>
    {#if stats.length}
      <div class="legend">
        {#each stats as s (s.id)}
          <span><i style:background={colorOf[s.id]}></i>{s.name}: {s.count}× · {fmt(s.km)} km</span>
        {/each}
      </div>
    {/if}
    {#if mine.size}
      <label class="toggle"><input type="checkbox" bind:checked={onlyMine} /> Nur meine Strecken</label>
    {/if}
  </section>

  {#if tracks.length}
    {#key onlyMine}
      <TrackMap tracks={shown} {focus} height="65vh" />
    {/key}
    <p class="muted tiny">Dicke Linien: deine Strecken. Antippen zeigt Details. Start und Ziel sind zum Schutz der Privatsphäre gekürzt.</p>
  {:else}
    <p class="muted">Noch keine aufgezeichnete Strecke.</p>
  {/if}
{:else if !error}
  <p class="muted">Lädt …</p>
{/if}

<style>
  .back {
    margin-bottom: 8px;
  }
  h1 {
    font-size: 1.3rem;
    margin: 0 0 4px;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    font-size: 0.9rem;
    margin-top: 10px;
  }
  .legend i {
    display: inline-block;
    width: 14px;
    height: 4px;
    border-radius: 2px;
    margin-right: 6px;
    vertical-align: middle;
  }
  .toggle {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 12px 0 0;
    color: var(--text);
  }
  .toggle input {
    width: auto;
    margin: 0;
  }
</style>
