<script>
  import { pb, isTrainer, errorText } from "../lib/pb.svelte.js";
  import { go } from "../lib/router.svelte.js";
  import { fmt, timing, fmtDate } from "../lib/util.js";
  import ProgressBar from "../components/ProgressBar.svelte";
  import InstallHint from "../components/InstallHint.svelte";
  import { team, loadTeam } from "../lib/team.svelte.js";
  import AndroidAppHint from "../components/AndroidAppHint.svelte";
  import { webVersion } from "../lib/version.js";

  let items = $state(null); // [{ ch, t, progress }]
  let error = $state("");

  async function load() {
    error = "";
    try {
      const list = await pb.collection("challenges").getFullList({ sort: "-start" });
      const rows = list.map((ch) => ({ ch, t: timing(ch), progress: null }));
      const order = { active: 0, upcoming: 1, done: 2 };
      rows.sort((a, b) => order[a.t.state] - order[b.t.state]);
      items = rows;
      await Promise.all(
        rows
          .filter((r) => r.t.state !== "upcoming")
          .map(async (r, i) => {
            const p = await pb.send(`/api/tc/challenges/${r.ch.id}/progress`, {});
            const idx = items.findIndex((x) => x.ch.id === r.ch.id);
            if (idx >= 0) items[idx].progress = p;
          })
      );
    } catch (e) {
      error = errorText(e);
    }
  }

  $effect(() => {
    load();
    loadTeam();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  });
</script>

<AndroidAppHint />
<InstallHint />

{#if team.rec?.whatsapp_url}
  <a class="wa card" href={team.rec.whatsapp_url} target="_blank" rel="noopener">
    <span class="wa-dot" aria-hidden="true"></span> WhatsApp-Gruppe von {team.rec.name} öffnen
  </a>
{/if}

{#if error}<p class="error">{error}</p>{/if}

{#if items === null}
  <p class="muted">Lädt …</p>
{:else if items.length === 0}
  <div class="card empty">
    <p>Noch keine Challenge.</p>
    {#if isTrainer()}
      <button onclick={() => go("/new")}>Erste Challenge anlegen</button>
    {:else}
      <p class="muted">Dein Trainer legt bald eine an.</p>
    {/if}
  </div>
{:else}
  {#each items as { ch, t, progress } (ch.id)}
    <button class={["card challenge", { done: t.state === "done" }]} onclick={() => go(`/c/${ch.id}`)}>
      <div class="row">
        <h2>{ch.title}</h2>
        <span class="badges">
        {#if ch.draft}<span class="badge draft">Entwurf</span>{/if}
        <span class="badge {t.state}">
          {#if t.state === "active"}noch {t.daysLeft} {t.daysLeft === 1 ? "Tag" : "Tage"}
          {:else if t.state === "upcoming"}ab {fmtDate(ch.start)}
          {:else}beendet{/if}
        </span>
        </span>
      </div>
      {#if t.state !== "upcoming"}
        <ProgressBar value={progress?.total ?? 0} target={ch.target} expected={t.state === "active" ? t.expected : null} />
        <div class="row small">
          <span><strong>{fmt(progress?.total)}</strong> / {fmt(ch.target)} {ch.target_unit}</span>
          <span class="muted">du: {fmt(progress?.mine)}</span>
        </div>
      {:else}
        <p class="muted small">Ziel: {fmt(ch.target)} {ch.target_unit}</p>
      {/if}
    </button>
  {/each}
  {#if isTrainer()}
    <button class="secondary" onclick={() => go("/new")}>+ Neue Challenge</button>
  {/if}
{/if}

<button class="link version" onclick={() => go("/info")}>Version {webVersion}</button>

<style>
  .challenge {
    display: block;
    width: 100%;
    text-align: left;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .challenge.done {
    opacity: 0.7;
  }
  .badges {
    display: flex;
    gap: 6px;
    flex-shrink: 0;
  }
  .badge.draft {
    background: #fdf2e3;
    color: #b45309;
  }
  .challenge h2 {
    margin: 0 0 10px;
    font-size: 1.15rem;
  }
  .wa {
    display: flex;
    align-items: center;
    gap: 10px;
    color: inherit;
    text-decoration: none;
    font-weight: 600;
  }
  .wa-dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #25d366;
  }
  .version {
    display: block;
    margin: 18px auto 0;
    font-size: 0.8rem;
    color: var(--muted);
  }
  .empty {
    text-align: center;
  }
</style>
