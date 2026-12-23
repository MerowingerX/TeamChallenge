<script>
  import { pb, session, errorText } from "../lib/pb.svelte.js";
  import { go } from "../lib/router.svelte.js";
  import { todayISO, parseNum } from "../lib/util.js";

  function plusDays(iso, n) {
    const [y, m, d] = iso.split("-").map(Number);
    const x = new Date(y, m - 1, d + n);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  }

  let members = $state([]);
  let opponent = $state(""); // "" = open for everyone in the team
  let mode = $state("most");
  let target = $state("20");
  let end = $state(plusDays(todayISO(), 7));
  let error = $state("");
  let busy = $state(false);

  const others = $derived(members.filter((m) => m.id !== session.user.id));

  async function load() {
    try {
      members = await pb.send("/api/tc/members", {});
    } catch (e) {
      error = errorText(e);
    }
  }

  async function submit(e) {
    e.preventDefault();
    error = "";
    const t = parseNum(target);
    if (mode === "first" && !(t > 0)) {
      error = "Bitte eine Zielmarke in km angeben.";
      return;
    }
    busy = true;
    try {
      const d = await pb.send("/api/tc/duels", {
        method: "POST",
        body: { opponent, mode, target: mode === "first" ? t : 0, end },
      });
      go(`/d/${d.id}`);
    } catch (err) {
      error = errorText(err);
    } finally {
      busy = false;
    }
  }

  $effect(() => {
    load();
  });
</script>

<button class="link back" onclick={() => go("/duels")}>← Duelle</button>

<section class="card">
  <h1>Duell starten</h1>
  <form onsubmit={submit}>
    <label>
      Gegner
      <select bind:value={opponent}>
        <option value="">Offen für alle im Team</option>
        {#each others as m (m.id)}
          <option value={m.id}>{m.name}</option>
        {/each}
      </select>
    </label>

    <div class="chips" role="radiogroup" aria-label="Variante">
      <button type="button" class={["chip", { active: mode === "most" }]} role="radio"
        aria-checked={mode === "most"} onclick={() => (mode = "most")}>Wer bis zum Enddatum mehr läuft</button>
      <button type="button" class={["chip", { active: mode === "first" }]} role="radio"
        aria-checked={mode === "first"} onclick={() => (mode = "first")}>Wer zuerst X km schafft</button>
    </div>

    <div class="grid2">
      {#if mode === "first"}
        <label>
          X km
          <input bind:value={target} inputmode="decimal" autocomplete="off" required />
        </label>
      {/if}
      <label>
        Enddatum
        <input type="date" bind:value={end} min={todayISO()} required />
      </label>
    </div>
    <p class="muted small">
      {#if mode === "first"}
        Wer zuerst die Marke erreicht, gewinnt. Schafft es niemand bis zum Enddatum, gewinnt, wer mehr km hat.
      {:else}
        Am Enddatum gewinnt, wer mehr km hat. Gleichstand = unentschieden.
      {/if}
      Das Duell startet, sobald jemand annimmt.
    </p>

    <button disabled={busy}>Herausfordern</button>
    {#if error}<p class="error">{error}</p>{/if}
  </form>
</section>

<style>
  .back {
    margin-bottom: 8px;
  }
  h1 {
    font-size: 1.4rem;
    margin: 0 0 14px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
  }
</style>
