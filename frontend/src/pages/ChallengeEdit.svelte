<script>
  import { pb, session, errorText } from "../lib/pb.svelte.js";
  import { go } from "../lib/router.svelte.js";
  import { todayISO, parseNum, fmt2 } from "../lib/util.js";

  let { id = null } = $props();

  // Suggestions; the trainer can change every value afterwards.
  const TEMPLATES = [
    { name: "Laufen", unit: "km", per_point: 1 },
    { name: "Radfahren", unit: "km", per_point: 3 },
    { name: "Gehen/Wandern", unit: "km", per_point: 1.5 },
    { name: "Schwimmen", unit: "m", per_point: 250 },
    { name: "Rudern", unit: "km", per_point: 2 },
    { name: "Plank", unit: "min", per_point: 1 },
    { name: "Liegestütze", unit: "Wdh.", per_point: 10 },
  ];

  function endOfMonth(iso) {
    const [y, m] = iso.split("-").map(Number);
    const last = new Date(y, m, 0).getDate();
    return `${iso.slice(0, 7)}-${String(last).padStart(2, "0")}`;
  }

  let form = $state({
    title: "",
    description: "",
    target: "100",
    target_unit: "km Laufen",
    start: todayISO(),
    end: endOfMonth(todayISO()),
    draft: false,
  });
  let rows = $state([{ id: null, name: "Laufen", unit: "km", per_point: "1" }]);
  let original = []; // activities as loaded
  let usedPoints = {}; // activity id -> points already booked
  let loaded = $state(false);
  let error = $state("");
  let busy = $state(false);

  async function load() {
    try {
      const [ch, acts, prog] = await Promise.all([
        pb.collection("challenges").getOne(id),
        pb.collection("activities").getFullList({ filter: pb.filter("challenge = {:c}", { c: id }), sort: "sort,created" }),
        pb.send(`/api/tc/challenges/${id}/progress`, {}),
      ]);
      form = {
        title: ch.title,
        description: ch.description,
        target: String(ch.target),
        target_unit: ch.target_unit,
        start: ch.start,
        end: ch.end,
        draft: !!ch.draft,
      };
      original = acts;
      rows = acts.map((a) => ({ id: a.id, name: a.name, unit: a.unit, per_point: String(a.per_point) }));
      usedPoints = Object.fromEntries(prog.activities.map((a) => [a.id, a.amount]));
      loaded = true;
    } catch (e) {
      error = errorText(e);
    }
  }

  function addRow(tpl = { name: "", unit: "", per_point: 1 }) {
    rows.push({ id: null, name: tpl.name, unit: tpl.unit, per_point: String(tpl.per_point) });
  }

  function removeRow(i) {
    const r = rows[i];
    if (r.id && usedPoints[r.id] > 0) {
      alert(`„${r.name}“ hat schon Einträge und kann nicht entfernt werden.`);
      return;
    }
    rows.splice(i, 1);
  }

  async function save(e) {
    e.preventDefault();
    error = "";
    const target = parseNum(form.target);
    if (!(target > 0)) return (error = "Ziel muss größer 0 sein.");
    if (form.end < form.start) return (error = "Ende liegt vor dem Start.");
    if (!rows.length) return (error = "Mindestens eine Aktivität nötig.");
    for (const r of rows) {
      if (!r.name.trim() || !r.unit.trim()) return (error = "Jede Aktivität braucht Name und Einheit.");
      if (!(parseNum(r.per_point) > 0)) return (error = `Umrechnung bei „${r.name}“ muss größer 0 sein.`);
    }

    const changedUsed = rows.filter((r) => {
      const o = original.find((a) => a.id === r.id);
      return o && usedPoints[r.id] > 0 && o.per_point !== parseNum(r.per_point);
    });
    if (changedUsed.length && !confirm(
      `Umrechnung von ${changedUsed.map((r) => r.name).join(", ")} geändert. ` +
      "Das gilt auch für alle bisherigen Einträge. Fortfahren?"
    )) return;

    busy = true;
    try {
      const data = {
        title: form.title.trim(),
        description: form.description.trim(),
        target,
        target_unit: form.target_unit.trim(),
        start: form.start,
        end: form.end,
        draft: form.draft,
      };
      const ch = id
        ? await pb.collection("challenges").update(id, data)
        : await pb.collection("challenges").create({ ...data, team: session.user.team });

      const keep = new Set();
      for (const [i, r] of rows.entries()) {
        const payload = { challenge: ch.id, name: r.name.trim(), unit: r.unit.trim(), per_point: parseNum(r.per_point), sort: i };
        if (r.id) {
          keep.add(r.id);
          await pb.collection("activities").update(r.id, payload);
        } else {
          await pb.collection("activities").create(payload);
        }
      }
      for (const o of original) {
        if (!keep.has(o.id)) await pb.collection("activities").delete(o.id);
      }
      go(`/c/${ch.id}`);
    } catch (err) {
      error = errorText(err);
    } finally {
      busy = false;
    }
  }

  async function removeChallenge() {
    if (!confirm(`Challenge „${form.title}“ mit allen Einträgen endgültig löschen?`)) return;
    try {
      await pb.collection("challenges").delete(id);
      go("/");
    } catch (err) {
      error = errorText(err);
    }
  }

  $effect(() => {
    if (id) load();
    else loaded = true;
  });
</script>

<button class="link back" onclick={() => go(id ? `/c/${id}` : "/")}>← Zurück</button>

{#if !loaded}
  {#if error}<p class="error">{error}</p>{:else}<p class="muted">Lädt …</p>{/if}
{:else}
  <form onsubmit={save}>
    <section class="card">
      <h1>{id ? "Challenge bearbeiten" : "Neue Challenge"}</h1>
      <label>Titel <input bind:value={form.title} required maxlength="100" placeholder="Januar: 100 km" /></label>
      <label>Beschreibung <span class="muted">(optional)</span>
        <textarea bind:value={form.description} rows="3" maxlength="1000"></textarea>
      </label>
      <div class="grid2">
        <label>Ziel (Punkte) <input bind:value={form.target} inputmode="decimal" required /></label>
        <label>Einheit des Ziels <input bind:value={form.target_unit} required maxlength="40" placeholder="km Laufen" /></label>
      </div>
      <div class="grid2">
        <label>Start <input type="date" bind:value={form.start} required /></label>
        <label>Ende <input type="date" bind:value={form.end} min={form.start} required /></label>
      </div>
      <label class="draft">
        <input type="checkbox" bind:checked={form.draft} />
        <span>
          <strong>Entwurf – nur für Trainer sichtbar</strong>
          <span class="muted small">Zum Testen oder Vorbereiten. Die Spielerinnen sehen die Challenge erst, wenn du das Häkchen entfernst.
            Vorher Testeinträge löschen.</span>
        </span>
      </label>
    </section>

    <section class="card">
      <h3>Erlaubte Aktivitäten</h3>
      <p class="muted small">
        Jede Aktivität zählt mit eigener Umrechnung auf das Ziel. Beispiel: Ziel in km Laufen,
        Radfahren mit „3 km = 1 Punkt“.
      </p>

      {#each rows as r, i (r)}
        <div class="act">
          <input class="name" bind:value={r.name} placeholder="Name" aria-label="Name" maxlength="40" />
          <div class="rule">
            <input class="num" bind:value={r.per_point} inputmode="decimal" aria-label="Menge pro Punkt" />
            <input class="unit" bind:value={r.unit} placeholder="Einheit" aria-label="Einheit" maxlength="20" />
            <span class="muted">= 1 Punkt</span>
            <button type="button" class="link danger" onclick={() => removeRow(i)} aria-label="Entfernen">✕</button>
          </div>
        </div>
      {/each}

      <div class="chips">
        {#each TEMPLATES.filter((tpl) => !rows.some((r) => r.name === tpl.name)) as tpl (tpl.name)}
          <button type="button" class="chip" onclick={() => addRow(tpl)}>+ {tpl.name}
            <span class="muted tiny">{fmt2(tpl.per_point)} {tpl.unit}</span></button>
        {/each}
        <button type="button" class="chip" onclick={() => addRow()}>+ Eigene</button>
      </div>
    </section>

    {#if error}<p class="error">{error}</p>{/if}
    <button disabled={busy}>{id ? "Speichern" : "Challenge anlegen"}</button>
    {#if id}
      <button type="button" class="secondary danger-btn" onclick={removeChallenge}>Challenge löschen</button>
    {/if}
  </form>
{/if}

<style>
  .draft {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    margin-top: 6px;
  }
  .draft input {
    width: auto;
    margin-top: 4px;
    accent-color: var(--accent);
  }
  .draft > span {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .back {
    margin-bottom: 8px;
  }
  h1 {
    font-size: 1.3rem;
    margin-top: 0;
  }
  textarea {
    resize: vertical;
  }
  .act {
    padding: 10px 0;
    border-top: 1px solid var(--line);
  }
  .act .name {
    margin-bottom: 6px;
    font-weight: 600;
  }
  .rule {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .rule .num {
    width: 80px;
  }
  .rule .unit {
    width: 90px;
  }
  .rule span {
    white-space: nowrap;
    flex: 1;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
  }
  .danger-btn {
    margin-top: 10px;
    color: var(--danger);
  }
</style>
