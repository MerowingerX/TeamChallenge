<script>
  import { pb, session, errorText, joinLink } from "../lib/pb.svelte.js";
  import { go } from "../lib/router.svelte.js";
  import QrCode from "../components/QrCode.svelte";
  import { team, loadTeam } from "../lib/team.svelte.js";
  import { openWhatsApp } from "../lib/whatsapp.js";
  import { fmtAgo } from "../lib/util.js";

  let waUrl = $state("");
  let waSaved = $state("");

  async function saveWa(e) {
    e.preventDefault();
    error = "";
    waSaved = "";
    try {
      team.rec = await pb.collection("teams").update(session.user.team, { whatsapp_url: waUrl.trim() });
      waSaved = waUrl.trim() ? "Gespeichert. Alle sehen jetzt den Knopf auf der Übersicht." : "Link entfernt.";
    } catch (err) {
      error = errorText(err);
    }
  }

  function sendWa(p) {
    openWhatsApp(
      `Hallo ${p.name}, hier dein persönlicher Zugang zur Team-Challenge. ` +
      `Einfach antippen, dann bist du angemeldet (bitte nicht weitergeben):\n${joinLink(p.login_token)}`
    );
  }

  let players = $state(null);
  let loggedIn = $derived(players ? players.filter((p) => p.first_login || p.last_seen).length : 0);
  let name = $state("");
  let error = $state("");
  let busy = $state(false);
  let shown = $state(null); // player whose QR code is shown
  let dialog = $state();

  async function load() {
    try {
      players = await pb.send("/api/tc/players", {});
    } catch (e) {
      error = errorText(e);
    }
  }

  async function add(e) {
    e.preventDefault();
    error = "";
    busy = true;
    try {
      const p = await pb.send("/api/tc/players", { method: "POST", body: { name: name.trim() } });
      name = "";
      await load();
      showQr(p);
    } catch (err) {
      error = errorText(err);
    } finally {
      busy = false;
    }
  }

  async function call(path, method, body) {
    error = "";
    try {
      return await pb.send(path, { method, body });
    } catch (err) {
      error = errorText(err);
    }
  }

  function showQr(p) {
    shown = p;
    dialog.showModal();
  }

  async function newCode(p) {
    if (!confirm(`Neuen QR-Code für ${p.name} erzeugen? Der alte Code funktioniert dann nicht mehr und ${p.name} wird auf allen Geräten abgemeldet.`)) return;
    const res = await call(`/api/tc/players/${p.id}/token`, "POST");
    if (res) {
      await load();
      shown = res;
    }
  }

  async function rename(p) {
    const n = prompt("Neuer Name", p.name);
    if (!n || n.trim() === p.name) return;
    if (await call(`/api/tc/players/${p.id}`, "PATCH", { name: n.trim() })) load();
  }

  async function toggleRole(p) {
    const role = p.role === "trainer" ? "player" : "trainer";
    const msg = role === "trainer"
      ? `${p.name} Trainerrechte geben? Damit sieht ${p.name} alle Einzelwerte und verwaltet das Team.`
      : `${p.name} die Trainerrechte entziehen?`;
    if (!confirm(msg)) return;
    if (await call(`/api/tc/players/${p.id}`, "PATCH", { role })) load();
  }

  async function remove(p) {
    if (!confirm(`${p.name} mit allen Einträgen aus dem Team löschen?`)) return;
    await call(`/api/tc/players/${p.id}`, "DELETE");
    load();
  }

  async function share(p) {
    const url = joinLink(p.login_token);
    if (navigator.share) {
      try {
        await navigator.share({ title: "TrainingsChallenge", text: `Hallo ${p.name}, hier dein Zugang zur Team-Challenge:`, url });
      } catch (_) {}
    } else {
      await navigator.clipboard.writeText(url);
      alert("Link kopiert.");
    }
  }

  $effect(() => {
    load();
    loadTeam().then(() => (waUrl = team.rec?.whatsapp_url || ""));
  });
</script>

<button class="link back" onclick={() => go("/")}>← Übersicht</button>

<section class="card">
  <h1>Team</h1>
  <form class="add" onsubmit={add}>
    <input bind:value={name} placeholder="Name der Spielerin" maxlength="60" required aria-label="Name" />
    <button disabled={busy || !name.trim()}>Hinzufügen</button>
  </form>
  <p class="muted small">Jede Spielerin bekommt einen eigenen QR-Code. Scannen genügt zum Anmelden, kein Passwort nötig.</p>
  {#if error}<p class="error">{error}</p>{/if}
</section>

<section class="card">
  <h3>WhatsApp</h3>
  <form class="add" onsubmit={saveWa}>
    <input bind:value={waUrl} placeholder="https://chat.whatsapp.com/…" inputmode="url" aria-label="WhatsApp-Link" />
    <button>Speichern</button>
  </form>
  <p class="muted small">Einladungslink der Gruppe oder des Kanals (WhatsApp → Gruppeninfo → Per Link einladen). Leer lassen zum Entfernen.</p>
  {#if waSaved}<p class="good small">{waSaved}</p>{/if}
</section>

{#if players}
  <section class="card">
    <p class="muted small count">{loggedIn} von {players.length} angemeldet</p>
    <ul class="list">
      {#each players as p (p.id)}
        <li>
          <div class="who">
            <strong>{p.name}</strong>
            {#if p.role === "trainer"}<span class="badge">Trainer</span>{/if}
            {#if p.id === session.user.id}<span class="muted small">(ich)</span>{/if}
            <div class="status small">
              {#if p.last_seen}
                <span class="muted">Zuletzt aktiv: {fmtAgo(p.last_seen)}</span>
                {#if p.last_entry}<span class="muted"> · letzter Eintrag: {fmtAgo(p.last_entry)}</span>{/if}
              {:else if p.first_login}
                <span class="muted">Angemeldet: {fmtAgo(p.first_login)}</span>
              {:else}
                <span class="warn">Noch nicht angemeldet</span>
              {/if}
            </div>
          </div>
          <div class="actions">
            <button class="small-btn" onclick={() => showQr(p)}>QR-Code</button>
            <details>
              <summary aria-label="Mehr">⋯</summary>
              <div class="menu">
                <button class="link" onclick={() => rename(p)}>Umbenennen</button>
                <button class="link" onclick={() => newCode(p)}>Neuer QR-Code</button>
                {#if p.id !== session.user.id}
                  <button class="link" onclick={() => toggleRole(p)}>{p.role === "trainer" ? "Trainerrechte entziehen" : "Trainerrechte geben"}</button>
                  <button class="link danger" onclick={() => remove(p)}>Löschen</button>
                {/if}
              </div>
            </details>
          </div>
        </li>
      {/each}
    </ul>
  </section>
{:else if !error}
  <p class="muted">Lädt …</p>
{/if}

<dialog bind:this={dialog} onclose={() => (shown = null)}>
  {#if shown}
    <h2>{shown.name}</h2>
    <p class="muted small">Mit der Handy-Kamera scannen</p>
    <QrCode text={joinLink(shown.login_token)} size={240} />
    <p class="code">{shown.login_token}</p>
    <p class="muted tiny">Nicht weitergeben: Wer den Code hat, ist als {shown.name} angemeldet.</p>
    <div class="dlg-actions">
      <button class="secondary" onclick={() => sendWa(shown)}>Per WhatsApp</button>
      <button class="secondary" onclick={() => share(shown)}>Link teilen</button>
      <button class="secondary" onclick={() => window.print()}>Drucken</button>
      <button onclick={() => dialog.close()}>Fertig</button>
    </div>
  {/if}
</dialog>

<style>
  .status {
    margin-top: 2px;
  }
  .warn {
    color: #b45309;
  }
  .count {
    margin: 0 0 6px;
  }
  .back {
    margin-bottom: 8px;
  }
  h1 {
    font-size: 1.3rem;
    margin-top: 0;
  }
  .add {
    display: flex;
    gap: 8px;
  }
  .add button {
    width: auto;
    white-space: nowrap;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .list li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 0;
    border-top: 1px solid var(--line);
  }
  .list li:first-child {
    border-top: none;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  details {
    position: relative;
  }
  summary {
    list-style: none;
    cursor: pointer;
    padding: 6px 10px;
    font-size: 1.2rem;
    color: var(--muted);
  }
  summary::-webkit-details-marker {
    display: none;
  }
  .menu {
    position: absolute;
    right: 0;
    z-index: 5;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 6px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
    display: flex;
    flex-direction: column;
    min-width: 200px;
  }
  .menu button {
    text-align: left;
    padding: 8px 10px;
  }
  dialog {
    border: none;
    border-radius: 20px;
    padding: 24px;
    width: min(92vw, 360px);
    text-align: center;
    background: var(--card);
    color: var(--text);
  }
  dialog::backdrop {
    background: rgba(0, 0, 0, 0.5);
  }
  dialog h2 {
    margin: 0;
  }
  .code {
    font-family: ui-monospace, monospace;
    font-size: 1.3rem;
    letter-spacing: 0.05em;
    margin: 12px 0 4px;
  }
  .dlg-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-top: 16px;
  }
  .dlg-actions button:first-child,
  .dlg-actions button:last-child {
    grid-column: span 2;
  }
  @media print {
    dialog .dlg-actions,
    dialog .muted {
      display: none;
    }
  }
</style>
