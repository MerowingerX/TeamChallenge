<script>
  import { pb, session, isTrainer, errorText } from "../lib/pb.svelte.js";
  import { go } from "../lib/router.svelte.js";
  import { fmt, fmt2, fmtDate, timing, todayISO, parseNum } from "../lib/util.js";
  import ProgressBar from "../components/ProgressBar.svelte";
  import { openWhatsApp } from "../lib/whatsapp.js";
  import { celebrate } from "../lib/reward.svelte.js";

  let { id } = $props();

  let progress = $state(null);
  let activities = $state([]);
  let entries = $state([]);
  let error = $state("");
  let formError = $state("");
  let busy = $state(false);
  let saved = $state("");
  let trackByEntry = $state({}); // entry id -> track id

  // form
  let activityId = $state(localStorage.getItem("tc-last-activity") || "");
  let amount = $state("");
  let date = $state(todayISO());
  let note = $state("");
  let forUser = $state(session.user?.id);

  const ch = $derived(progress?.challenge);
  const t = $derived(ch ? timing(ch) : null);
  const activity = $derived(activities.find((a) => a.id === activityId));
  const amountNum = $derived(parseNum(amount));
  const previewPoints = $derived(activity && amountNum > 0 ? amountNum / activity.per_point : null);
  const maxDate = $derived(ch ? (todayISO() < ch.end ? todayISO() : ch.end) : todayISO());
  const actById = $derived(Object.fromEntries(activities.map((a) => [a.id, a])));
  const entryRows = $derived(entries.map((en) => ({ en, a: actById[en.activity], track: trackByEntry[en.id] })));
  const hasDistance = $derived(activities.some((a) => ["km", "m"].includes(a.unit.trim().toLowerCase())));
  const soll = $derived(ch && t?.state === "active" ? ch.target * t.expected : 0);

  async function load() {
    error = "";
    try {
      const [p, acts] = await Promise.all([
        pb.send(`/api/tc/challenges/${id}/progress`, {}),
        pb.collection("activities").getFullList({ filter: pb.filter("challenge = {:c}", { c: id }), sort: "sort,created" }),
      ]);
      progress = p;
      activities = acts;
      if (!acts.some((a) => a.id === activityId)) activityId = acts[0]?.id || "";
      if (date > maxDate) date = maxDate;
      if (date < p.challenge.start) date = p.challenge.start;
      await loadEntries();
    } catch (e) {
      error = errorText(e);
    }
  }

  async function loadEntries() {
    // Players only get their own entries (API rule), trainers all entries of the challenge.
    const [ens, trs] = await Promise.all([
      pb.collection("entries").getFullList({
        filter: pb.filter("challenge = {:c}", { c: id }),
        sort: "-date,-created",
        expand: "user",
      }),
      pb.collection("tracks").getFullList({ filter: pb.filter("challenge = {:c}", { c: id }), fields: "id,entry" }),
    ]);
    entries = ens;
    trackByEntry = Object.fromEntries(trs.map((t) => [t.entry, t.id]));
  }

  async function submit(e) {
    e.preventDefault();
    formError = "";
    saved = "";
    if (!(amountNum > 0)) {
      formError = "Bitte eine Menge größer 0 eingeben.";
      return;
    }
    busy = true;
    try {
      await pb.collection("entries").create({
        challenge: id,
        activity: activityId,
        amount: amountNum,
        date,
        note: note.trim(),
        user: forUser || session.user.id,
      });
      localStorage.setItem("tc-last-activity", activityId);
      const points = previewPoints;
      const own = !forUser || forUser === session.user.id;
      const extra = { activity: activity.name, amount: amountNum, unit: activity.unit };
      saved = `+${fmt(points)} ${ch.target_unit} eingetragen`;
      amount = "";
      note = "";
      await load();
      // the celebration is for the player herself, not for a trainer entering on someone's behalf
      if (own && progress) {
        saved = "";
        celebrate(progress, points, extra);
      }
    } catch (err) {
      formError = errorText(err);
    } finally {
      busy = false;
    }
  }

  async function remove(entry) {
    const a = actById[entry.activity];
    if (!confirm(`Eintrag löschen? ${fmt2(entry.amount)} ${a?.unit ?? ""} ${a?.name ?? ""} am ${fmtDate(entry.date)}`)) return;
    try {
      await pb.collection("entries").delete(entry.id);
      await load();
    } catch (err) {
      error = errorText(err);
    }
  }

  function shareProgress() {
    const pct = Math.round((progress.total / ch.target) * 100);
    const lines = [`*${ch.title}*`, `${fmt(progress.total)} / ${fmt(ch.target)} ${ch.target_unit} (${pct} %)`];
    if (progress.total >= ch.target) lines.push("Ziel erreicht! Stark, Team! 🎉");
    else if (t.state === "active") {
      const tage = `Noch ${t.daysLeft} ${t.daysLeft === 1 ? "Tag" : "Tage"}`;
      lines.push(progress.total >= soll ? `${tage} – wir liegen im Plan 💪` : `${tage} – ${fmt(soll - progress.total)} hinter dem Plan, packen wir's! 🏃`);
    }
    if (activities.length > 1) {
      lines.push("", "Zählt auch: " + activities.map((a) => `${a.name} (${fmt2(a.per_point)} ${a.unit} = 1 P)`).join(", "));
    }
    lines.push("", `👉 ${location.origin}/#/c/${id}`);
    openWhatsApp(lines.join("\n"));
  }

  function playerBreakdown(p) {
    return Object.entries(p.byActivity)
      .map(([aid, amt]) => `${actById[aid]?.name ?? "?"} ${fmt(amt)} ${actById[aid]?.unit ?? ""}`)
      .join(" · ");
  }

  $effect(() => {
    load();
  });
</script>

<button class="link back" onclick={() => go("/")}>← Übersicht</button>

{#if error}<p class="error">{error}</p>{/if}

{#if ch}
  <section class="card">
    <div class="row">
      <h1>{ch.title}</h1>
      {#if isTrainer()}
        <button class="link" onclick={() => go(`/c/${id}/edit`)}>Bearbeiten</button>
      {/if}
    </div>
    {#if ch.draft}
      <p class="draft-note">Entwurf – nur Trainer sehen diese Challenge. Zum Veröffentlichen unter <em>Bearbeiten</em> das Häkchen entfernen.</p>
    {/if}
    {#if ch.description}<p class="desc">{ch.description}</p>{/if}
    <p class="muted small">{fmtDate(ch.start)} – {fmtDate(ch.end, true)}
      {#if t.state === "active"} · noch {t.daysLeft} {t.daysLeft === 1 ? "Tag" : "Tage"}{/if}
      {#if t.state === "upcoming"} · startet in {t.startsIn} {t.startsIn === 1 ? "Tag" : "Tagen"}{/if}
      {#if t.state === "done"} · beendet{/if}
    </p>

    <div class="total">
      <span class="big">{fmt(progress.total)}</span>
      <span class="muted">/ {fmt(ch.target)} {ch.target_unit}</span>
    </div>
    <ProgressBar big value={progress.total} target={ch.target} expected={t.state === "active" ? t.expected : null} />
    <p class="small status">
      {#if progress.total >= ch.target}
        <strong class="good">Ziel erreicht! Stark, Team!</strong>
      {:else if t.state === "active"}
        {#if progress.total >= soll}
          Im Plan: Soll heute {fmt(soll)}, noch {fmt(ch.target - progress.total)} bis zum Ziel.
        {:else}
          {fmt(soll - progress.total)} hinter dem Plan. Noch {fmt(ch.target - progress.total)} bis zum Ziel.
        {/if}
      {:else}
        Noch {fmt(ch.target - progress.total)} bis zum Ziel.
      {/if}
    </p>
    <p class="small">Dein Beitrag: <strong>{fmt(progress.mine)}</strong> Punkte</p>
    {#if t.state === "active" && hasDistance}
      <button class="wa-btn" onclick={() => go(`/c/${id}/record`)}>Strecke aufzeichnen</button>
    {/if}
    {#if hasDistance}
      <button class="secondary wa-btn" onclick={() => go(`/c/${id}/map`)}>Streckenkarte vom Team</button>
    {/if}
    {#if t.state !== "upcoming"}
      {#if !ch.draft}<button class="secondary wa-btn" onclick={shareProgress}>Stand per WhatsApp teilen</button>{/if}
    {/if}
  </section>

  {#if activities.length > 1}
    <section class="card">
      <h3>So zählt's</h3>
      <table>
        <tbody>
          {#each progress.activities as a (a.id)}
            <tr>
              <td>{a.name}</td>
              <td class="muted">{fmt2(a.per_point)} {a.unit} = 1 Punkt</td>
              <td class="num">{fmt(a.points)} P</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </section>
  {/if}

  {#if t.state !== "upcoming" && activities.length}
    <section class="card">
      <h3>Eintragen</h3>
      <form onsubmit={submit}>
        {#if isTrainer() && progress.players}
          <label>
            Für
            <select bind:value={forUser}>
              {#each progress.players as p (p.id)}
                <option value={p.id}>{p.name}{p.id === session.user.id ? " (ich)" : ""}</option>
              {/each}
            </select>
          </label>
        {/if}

        <div class="chips" role="radiogroup" aria-label="Aktivität">
          {#each activities as a (a.id)}
            <button type="button" class={["chip", { active: a.id === activityId }]} role="radio"
              aria-checked={a.id === activityId} onclick={() => (activityId = a.id)}>{a.name}</button>
          {/each}
        </div>

        <div class="grid2">
          <label>
            Menge {#if activity}({activity.unit}){/if}
            <input bind:value={amount} inputmode="decimal" placeholder="0" autocomplete="off" required />
          </label>
          <label>
            Datum
            <input type="date" bind:value={date} min={ch.start} max={maxDate} required />
          </label>
        </div>
        <label>
          Notiz <span class="muted">(optional)</span>
          <input bind:value={note} maxlength="200" />
        </label>

        <p class="preview">
          {#if previewPoints !== null}
            = <strong>{fmt2(previewPoints)}</strong> Punkte
            {#if activity.per_point !== 1}<span class="muted">({fmt2(activity.per_point)} {activity.unit} = 1 Punkt)</span>{/if}
          {:else}&nbsp;{/if}
        </p>
        <button disabled={busy}>Eintragen</button>
        {#if formError}<p class="error">{formError}</p>{/if}
        {#if saved}<p class="good">{saved}</p>{/if}
      </form>
    </section>
  {/if}

  {#if isTrainer() && progress.players}
    <section class="card">
      <h3>Einzelwertung <span class="muted small">(nur für Trainer)</span></h3>
      <table>
        <thead><tr><th>Name</th><th class="num">Punkte</th><th class="num">Anteil</th></tr></thead>
        <tbody>
          {#each progress.players as p (p.id)}
            <tr class={{ zero: p.points === 0 }}>
              <td>
                {p.name}
                {#if p.entries}<div class="muted tiny">{playerBreakdown(p)}</div>{/if}
              </td>
              <td class="num">{fmt(p.points)}</td>
              <td class="num muted">{progress.total ? fmt((p.points / progress.total) * 100) : 0} %</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </section>
  {/if}

  <section class="card">
    <h3>{isTrainer() ? "Alle Einträge" : "Meine Einträge"}</h3>
    {#if entries.length === 0}
      <p class="muted">Noch nichts eingetragen.</p>
    {:else}
      <ul class="entries">
        {#each entryRows as { en, a, track } (en.id)}
          <li>
            <div>
              <strong>{fmt2(en.amount)} {a?.unit} {a?.name}</strong>
              <span class="muted">· {fmt2(en.amount / (a?.per_point || 1))} P</span>
              <div class="muted tiny">
                {fmtDate(en.date)}
                {#if isTrainer()} · {en.expand?.user?.name}{/if}
                {#if en.note} · {en.note}{/if}
              </div>
            </div>
            <div class="entry-actions">
              {#if track}<button class="link" onclick={() => go(`/c/${id}/map/${track}`)}>Karte</button>{/if}
              <button class="link danger" aria-label="Löschen" onclick={() => remove(en)}>Löschen</button>
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{:else if !error}
  <p class="muted">Lädt …</p>
{/if}

<style>
  .draft-note {
    margin: 6px 0;
    padding: 8px 12px;
    border-radius: 10px;
    border: 1px dashed #b45309;
    color: #b45309;
    font-size: 0.92rem;
  }
  .back {
    margin-bottom: 8px;
  }
  h1 {
    font-size: 1.4rem;
    margin: 0;
  }
  .desc {
    white-space: pre-line;
  }
  .total {
    margin: 14px 0 8px;
  }
  .total .big {
    font-size: 2.2rem;
    font-weight: 700;
  }
  .status {
    margin-top: 10px;
  }
  .wa-btn {
    margin-top: 8px;
  }
  .entry-actions {
    display: flex;
    gap: 14px;
  }
  .preview {
    min-height: 1.4em;
    margin: 4px 0 12px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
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
  tr.zero td {
    color: var(--muted);
  }
</style>
