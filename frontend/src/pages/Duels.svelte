<script>
  import { session, errorText } from "../lib/pb.svelte.js";
  import { go } from "../lib/router.svelte.js";
  import { loadDuels, badge, scoreLine, modeText } from "../lib/duels.js";

  let duels = $state(null);
  let error = $state("");

  const groups = $derived(
    duels && [
      { title: "Anfragen / Offen", list: duels.filter((d) => d.status === "pending") },
      { title: "Laufend", list: duels.filter((d) => d.status === "active") },
      { title: "Beendet", list: duels.filter((d) => !["pending", "active"].includes(d.status)) },
    ]
  );

  async function load() {
    error = "";
    try {
      duels = await loadDuels();
    } catch (e) {
      error = errorText(e);
    }
  }

  $effect(() => {
    load();
  });
</script>

<button class="link back" onclick={() => go("/")}>← Übersicht</button>

<div class="row head">
  <h1>Duelle</h1>
  <button class="small-btn" onclick={() => go("/duels/new")}>Duell starten</button>
</div>

{#if error}<p class="error">{error}</p>{/if}

{#if duels === null}
  <p class="muted">Lädt …</p>
{:else if duels.length === 0}
  <div class="card empty">
    <p>Noch kein Duell im Team.</p>
    <button onclick={() => go("/duels/new")}>Erstes Duell starten</button>
  </div>
{:else}
  {#each groups as g (g.title)}
    {#if g.list.length}
      <h3 class="group">{g.title}</h3>
      {#each g.list as d (d.id)}
        <button class={["card duel", { done: badge(d).cls === "done" }]} onclick={() => go(`/d/${d.id}`)}>
          <div class="row">
            <strong>{scoreLine(d)}</strong>
            <span class="badge {badge(d).cls}">{badge(d).text}</span>
          </div>
          <div class="muted small">
            {modeText(d)}
            {#if d.status === "pending" && !d.open && d.opponent?.id === session.user.id} · <strong class="good">wartet auf dich</strong>{/if}
          </div>
        </button>
      {/each}
    {/if}
  {/each}
{/if}

<style>
  .back {
    margin-bottom: 8px;
  }
  .head {
    align-items: center;
    margin-bottom: 10px;
  }
  h1 {
    font-size: 1.4rem;
    margin: 0;
  }
  .group {
    margin-top: 18px;
  }
  .duel {
    display: block;
    width: 100%;
    text-align: left;
    color: inherit;
    font: inherit;
    font-weight: normal;
  }
  .duel.done {
    opacity: 0.7;
  }
  .badge.pending {
    background: #fdf2e3;
    color: #b45309;
  }
  .empty {
    text-align: center;
  }
</style>
