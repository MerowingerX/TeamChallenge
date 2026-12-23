<script>
  import { session, refreshSession, isTrainer } from "./lib/pb.svelte.js";
  import { route, go } from "./lib/router.svelte.js";
  import Login from "./pages/Login.svelte";
  import Join from "./pages/Join.svelte";
  import Home from "./pages/Home.svelte";
  import Challenge from "./pages/Challenge.svelte";
  import ChallengeEdit from "./pages/ChallengeEdit.svelte";
  import Team from "./pages/Team.svelte";
  import Record from "./pages/Record.svelte";
  import Tracks from "./pages/Tracks.svelte";
  import Info from "./pages/Info.svelte";
  import Duels from "./pages/Duels.svelte";
  import DuelNew from "./pages/DuelNew.svelte";
  import Duel from "./pages/Duel.svelte";
  import UpdateBanner from "./components/UpdateBanner.svelte";
  import Reward from "./components/Reward.svelte";
  import { rec } from "./lib/tracker.svelte.js";
  import { watchForNewVersion } from "./lib/version.js";
  import { reward } from "./lib/reward.svelte.js";

  // Reload into a new web build when the app returns to the foreground, unless
  // the user is editing a form, recording a track or looking at a celebration.
  watchForNewVersion(
    () =>
      (rec.data && !rec.data.finished) ||
      !!reward.data ||
      /\/(edit|new)$|^\/duels\/new$|\/record$|^\/team$/.test(route.path)
  );

  let ready = $state(false);
  refreshSession().finally(() => (ready = true));

  const join = $derived(route.path.match(/^\/join\/([^/]+)$/));
  const edit = $derived(route.path.match(/^\/c\/([^/]+)\/edit$/));
  const detail = $derived(route.path.match(/^\/c\/([^/]+)$/));
  const record = $derived(route.path.match(/^\/c\/([^/]+)\/record$/));
  const duelRoute = $derived(route.path.match(/^\/d\/([^/]+)$/));
  const tracksRoute = $derived(route.path.match(/^\/c\/([^/]+)\/map(?:\/([^/]+))?$/));
</script>

{#if session.user && !join}
  <header>
    <button class="brand" onclick={() => go("/")}>
      <img src="/icons/crest.png" alt="" height="32" /> Challenge
    </button>
    <nav>
      {#if isTrainer()}<button class="link" onclick={() => go("/team")}>Team</button>{/if}
      <button class="link who" onclick={() => go("/info")} title="Info & Abmelden">
        <span class="who-name">{session.user.name}</span>
        <span class={["role", { trainer: isTrainer() }]}>{isTrainer() ? "Trainer" : "Spielerin"}</span>
      </button>
    </nav>
  </header>
{/if}

<main>
  {#if session.user && !join}
    <UpdateBanner />
    {#if rec.data && !record}
      <button class="card recbar" onclick={() => go(`/c/${rec.data.challenge}/record`)}>
        <span class="dot" aria-hidden="true"></span>
        {rec.data.finished ? "Aufzeichnung noch nicht eingetragen" : "Aufzeichnung läuft"} · antippen
      </button>
    {/if}
  {/if}
  {#if join}
    <Join token={join[1]} />
  {:else if !ready}
    <p class="muted">Lädt …</p>
  {:else if !session.user}
    <Login />
  {:else if route.path === "/new" && isTrainer()}
    <ChallengeEdit />
  {:else if edit && isTrainer()}
    {#key edit[1]}<ChallengeEdit id={edit[1]} />{/key}
  {:else if record}
    {#key record[1]}<Record id={record[1]} />{/key}
  {:else if tracksRoute}
    {#key tracksRoute[0]}<Tracks id={tracksRoute[1]} focus={tracksRoute[2] || null} />{/key}
  {:else if detail}
    {#key detail[1]}<Challenge id={detail[1]} />{/key}
  {:else if route.path === "/duels"}
    <Duels />
  {:else if route.path === "/duels/new"}
    <DuelNew />
  {:else if duelRoute}
    {#key duelRoute[1]}<Duel id={duelRoute[1]} />{/key}
  {:else if route.path === "/info"}
    <Info />
  {:else if route.path === "/team" && isTrainer()}
    <Team />
  {:else}
    <Home />
  {/if}
</main>

<Reward />

<style>
  .who {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    line-height: 1.15;
    color: var(--text);
  }
  .who-name {
    font-weight: 600;
    max-width: 40vw;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .role {
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .role.trainer {
    color: var(--accent);
  }
  .recbar {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    color: var(--text);
    background: var(--card);
    border: 1px solid var(--danger);
    font-weight: 600;
    text-align: left;
  }
  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--danger);
    animation: blink 1.2s infinite;
  }
  @keyframes blink {
    50% { opacity: 0.2; }
  }
</style>
