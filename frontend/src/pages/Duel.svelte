<script>
  import { pb, session, isTrainer, errorText } from "../lib/pb.svelte.js";
  import { go } from "../lib/router.svelte.js";
  import { fmt, fmt2, fmtDate, todayISO, parseNum } from "../lib/util.js";
  import { badge, modeText, nameOf, daysLeft } from "../lib/duels.js";
  import ProgressBar from "../components/ProgressBar.svelte";
  import { openWhatsApp } from "../lib/whatsapp.js";

  let { id } = $props();

  const LAST = "tc-last-duel-challenge";

  let d = $state(null);
  let error = $state("");
  let formError = $state("");
  let busy = $state(false);
  let saved = $state("");

  // entry form
  let amount = $state("");
  let date = $state(todayISO());
  let note = $state("");
  let copy = $state(false);
  let challenges = $state([]);
  let activities = $state([]); // only km / m
  let challengeId = $state(localStorage.getItem(LAST) || "");
  let activityId = $state("");

  const me = $derived(session.user.id);
  const isChallenger = $derived(d?.challenger.id === me);
  const isOpponent = $derived(!!d?.opponent && d.opponent.id === me);
  const inDuel = $derived(isChallenger || isOpponent);
  const b = $derived(d ? badge(d) : null);
  const maxDate = $derived(d ? (todayISO() < d.end ? todayISO() : d.end) : todayISO());
  const sides = $derived(
    d ? [d.challenger, d.opponent].map((p) => (p ? { ...p, km: d.score[p.id] ?? 0 } : null)) : []
  );
  // "most": bars relative to the leader; "first": relative to the target
  const barTarget = $derived(d ? (d.mode === "first" ? d.target : Math.max(1, ...sides.filter(Boolean).map((s) => s.km))) : 1);
  const fitting = $derived(
    challenges.filter((c) => c.start <= date && date <= c.end && activities.some((a) => a.challenge === c.id))
  );
  const fittingActs = $derived(activities.filter((a) => a.challenge === challengeId));

  // keep the team challenge selection valid when the date changes
  $effect(() => {
    if (!copy) return;
    if (!fitting.some((c) => c.id === challengeId)) challengeId = fitting[0]?.id || "";
  });
  $effect(() => {
    if (!fittingActs.some((a) => a.id === activityId)) activityId = fittingActs[0]?.id || "";
  });

  async function load() {
    error = "";
    try {
      d = await pb.send(`/api/tc/duels/${id}`, {});
      if (date > maxDate) date = maxDate;
      if (d.start && date < d.start) date = d.start;
    } catch (e) {
      error = errorText(e);
    }
  }

  async function loadTeamChallenges() {
    try {
      const [chs, acts] = await Promise.all([
        pb.collection("challenges").getFullList({ sort: "-start" }),
        pb.collection("activities").getFullList({ sort: "sort,created" }),
      ]);
      challenges = chs.filter((c) => !c.draft || isTrainer());
      activities = acts.filter((a) => ["km", "m"].includes(a.unit.trim().toLowerCase()));
    } catch (_) {
      challenges = [];
    }
  }

  async function respond(action, question) {
    if (question && !confirm(question)) return;
    error = "";
    try {
      d = await pb.send(`/api/tc/duels/${id}/respond`, { method: "POST", body: { action } });
    } catch (e) {
      error = errorText(e);
      await load();
    }
  }

  async function submit(e) {
    e.preventDefault();
    formError = "";
    saved = "";
    const km = parseNum(amount);
    if (!(km > 0)) {
      formError = "Bitte km größer 0 eingeben.";
      return;
    }
    if (copy && !(challengeId && activityId)) {
      formError = "Keine passende Teamchallenge für dieses Datum.";
      return;
    }
    busy = true;
    try {
      d = await pb.send(`/api/tc/duels/${id}/entries`, {
        method: "POST",
        body: { amount: km, date, note: note.trim(), ...(copy ? { challenge: challengeId, activity: activityId } : {}) },
      });
      if (copy) localStorage.setItem(LAST, challengeId);
      saved = `+${fmt2(km)} km eingetragen${copy ? " (auch in der Teamchallenge)" : ""}`;
      amount = "";
      note = "";
    } catch (err) {
      formError = errorText(err);
    } finally {
      busy = false;
    }
  }

  async function remove(en) {
    if (!confirm(`Eintrag löschen? ${fmt2(en.amount)} km am ${fmtDate(en.date)}\n(Ein Eintrag in der Teamchallenge bleibt bestehen.)`)) return;
    try {
      d = await pb.send(`/api/tc/duels/${id}/entries/${en.id}`, { method: "DELETE" });
    } catch (err) {
      error = errorText(err);
    }
  }

  function share() {
    const link = `👉 ${location.origin}/#/d/${id}`;
    let lines;
    if (d.open && d.status === "pending") {
      lines = [`${d.challenger.name} fordert das Team heraus: ${modeText(d)}, wer nimmt an? ${link}`];
    } else {
      const [a, o] = sides;
      lines = [`*Duell: ${a.name} gegen ${o?.name ?? "?"}*`, modeText(d)];
      if (o) lines.push(`${a.name} ${fmt(a.km)} km : ${fmt(o.km)} km ${o.name}`);
      if (d.status === "finished") lines.push(d.winner ? `🏆 ${nameOf(d, d.winner)} gewinnt!` : "Unentschieden 🤝");
      else if (d.status === "active") lines.push(`Noch ${daysLeft(d)} ${daysLeft(d) === 1 ? "Tag" : "Tage"} 🏃`);
      else if (d.status === "pending") lines.push(`${o.name}, nimmst du an?`);
      lines.push("", link);
    }
    openWhatsApp(lines.join("\n"));
  }

  $effect(() => {
    load();
    loadTeamChallenges();
  });
</script>

<button class="link back" onclick={() => go("/duels")}>← Duelle</button>

{#if error}<p class="error">{error}</p>{/if}

{#if d}
  <section class="card">
    <div class="row">
      <h1>Duell</h1>
      <span class="badge {b.cls}">{b.text}</span>
    </div>
    <p class="muted small">
      {modeText(d)}
      {#if d.start} · {fmtDate(d.start)} – {fmtDate(d.end, true)}{:else} · bis {fmtDate(d.end, true)}{/if}
    </p>

    {#if d.status === "finished"}
      <p class={["banner", { win: d.winner }]}>
        {#if d.winner}🏆 {nameOf(d, d.winner)} gewinnt{d.winner === me ? " – Glückwunsch!" : "!"}{:else}🤝 Unentschieden{/if}
      </p>
    {/if}

    {#each sides as s, i (i)}
      <div class="side">
        <div class="row">
          {#if s}
            <strong>{s.name}{s.id === me ? " (du)" : ""}{d.winner === s.id ? " 🏆" : ""}</strong>
            <span><strong>{fmt2(s.km)}</strong>{d.mode === "first" ? ` / ${fmt(d.target)}` : ""} km</span>
          {:else}
            <strong class="muted">?</strong>
            <span class="muted">wartet auf Gegner</span>
          {/if}
        </div>
        <ProgressBar value={s?.km ?? 0} target={barTarget} />
      </div>
    {/each}

    {#if d.status === "pending"}
      {#if !d.open && isOpponent}
        <p><strong>{d.challenger.name}</strong> fordert dich heraus!</p>
        <div class="grid2">
          <button onclick={() => respond("accept")}>Annehmen</button>
          <button class="secondary" onclick={() => respond("decline", "Duell ablehnen?")}>Ablehnen</button>
        </div>
      {:else if d.open && !isChallenger}
        <button onclick={() => respond("accept")}>Challenge annehmen</button>
      {:else if isChallenger}
        <p class="muted small">{d.open ? "Wartet darauf, dass jemand annimmt." : `Wartet auf Antwort von ${d.opponent.name}.`}</p>
        <button class="secondary" onclick={() => respond("cancel", "Challenge zurückziehen?")}>Zurückziehen</button>
      {:else}
        <p class="muted small">Wartet auf Antwort von {d.opponent.name}.</p>
      {/if}
    {/if}

    {#if !["declined", "cancelled"].includes(d.status)}
      <button class="secondary share" onclick={share}>Per WhatsApp teilen</button>
    {/if}
    {#if isTrainer() && d.status === "active"}
      <button class="link danger" onclick={() => respond("cancel", "Laufendes Duell abbrechen?")}>Duell abbrechen (Trainer)</button>
    {/if}
  </section>

  {#if d.status === "active" && inDuel}
    <section class="card">
      <h3>Eintragen</h3>
      <form onsubmit={submit}>
        <div class="grid2">
          <label>
            km
            <input bind:value={amount} inputmode="decimal" placeholder="0" autocomplete="off" required />
          </label>
          <label>
            Datum
            <input type="date" bind:value={date} min={d.start} max={maxDate} required />
          </label>
        </div>
        <label>
          Notiz <span class="muted">(optional)</span>
          <input bind:value={note} maxlength="200" />
        </label>
        <label class="check">
          <input type="checkbox" bind:checked={copy} />
          Auch in Teamchallenge übernehmen
        </label>
        {#if copy}
          {#if fitting.length === 0}
            <p class="muted small">Keine laufende Teamchallenge mit km-Aktivität an diesem Datum.</p>
          {:else}
            <div class="grid2">
              <label>
                Challenge
                <select bind:value={challengeId}>
                  {#each fitting as c (c.id)}<option value={c.id}>{c.title}</option>{/each}
                </select>
              </label>
              <label>
                Aktivität
                <select bind:value={activityId}>
                  {#each fittingActs as a (a.id)}<option value={a.id}>{a.name} ({a.unit})</option>{/each}
                </select>
              </label>
            </div>
          {/if}
        {/if}
        <button disabled={busy}>Eintragen</button>
        {#if formError}<p class="error">{formError}</p>{/if}
        {#if saved}<p class="good">{saved}</p>{/if}
      </form>
    </section>
  {/if}

  {#if d.opponent && d.status !== "declined"}
    <section class="card">
      <h3>Einträge</h3>
      {#if d.entries.length === 0}
        <p class="muted">Noch nichts eingetragen.</p>
      {:else}
        <ul class="entries">
          {#each d.entries as en (en.id)}
            <li>
              <div>
                <strong>{fmt2(en.amount)} km</strong> <span class="muted">· {nameOf(d, en.user)}</span>
                <div class="muted tiny">{fmtDate(en.date)}{#if en.note} · {en.note}{/if}</div>
              </div>
              {#if en.user === me && d.status === "active"}
                <button class="link danger" onclick={() => remove(en)}>Löschen</button>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/if}
{:else if !error}
  <p class="muted">Lädt …</p>
{/if}

<style>
  .back {
    margin-bottom: 8px;
  }
  h1 {
    font-size: 1.4rem;
    margin: 0;
  }
  .side {
    margin: 14px 0;
  }
  .side .row {
    margin-bottom: 6px;
  }
  .banner {
    margin: 12px 0;
    padding: 10px 14px;
    border-radius: 10px;
    background: var(--bg);
    font-weight: 700;
    text-align: center;
  }
  .banner.win {
    background: color-mix(in srgb, var(--good) 15%, transparent);
    color: var(--good);
  }
  .badge.pending {
    background: #fdf2e3;
    color: #b45309;
  }
  .share {
    margin-top: 10px;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--text);
  }
  .check input {
    width: auto;
    margin: 0;
  }
  .entries {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .entries li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 10px 0;
    border-top: 1px solid var(--line);
  }
  .entries li:first-child {
    border-top: none;
  }
</style>
