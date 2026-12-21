<script>
  import { pb, errorText } from "../lib/pb.svelte.js";
  import { go } from "../lib/router.svelte.js";
  import { fmt2, todayISO } from "../lib/util.js";
  import { trimPrivacy, simplify, fmtDuration, fmtPace } from "../lib/geo.js";
  import {
    rec, isNative, start, pause, resume, finish, discard,
    startWatching, elapsedSeconds, distance, openSettings,
  } from "../lib/tracker.svelte.js";
  import TrackMap from "../components/TrackMap.svelte";
  import AndroidAppHint from "../components/AndroidAppHint.svelte";
  import { celebrate } from "../lib/reward.svelte.js";

  let { id } = $props();

  const PRIVACY_M = 300;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  let challenge = $state(null);
  let activities = $state([]);
  let activityId = $state(localStorage.getItem("tc-last-track-activity") || "");
  let error = $state("");
  let busy = $state(false);
  let note = $state("");
  let locked = $state(false);
  let unlockTimer;
  let batteryHint = $state("");

  const distanceActs = $derived(activities.filter((a) => ["km", "m"].includes(a.unit.trim().toLowerCase())));
  const recording = $derived(rec.data && rec.data.challenge === id ? rec.data : null);
  const otherRecording = $derived(rec.data && rec.data.challenge !== id);
  const activity = $derived(activities.find((a) => a.id === (recording?.activity || activityId)));
  const isFast = $derived(/rad|bike|mtb|ski|inline|roller/i.test(activity?.name || ""));
  const dist = $derived(recording ? distance(recording) : 0);
  const secs = $derived(recording ? (recording.finished ? recording.duration : elapsedSeconds(recording, rec.now)) : 0);
  const trimmed = $derived(recording?.finished ? trimPrivacy(recording.segments, PRIVACY_M).map((s) => simplify(s, 4)) : []);
  const points = $derived(activity && dist > 0 ? (dist * (activity.unit.trim().toLowerCase() === "km" ? 0.001 : 1)) / activity.per_point : 0);
  const gps = $derived(
    rec.error ? { cls: "bad", text: rec.error }
    : rec.accuracy == null ? { cls: "wait", text: "GPS-Signal wird gesucht …" }
    : rec.accuracy > 35 ? { cls: "wait", text: `GPS ungenau (±${Math.round(rec.accuracy)} m)` }
    : { cls: "ok", text: `GPS ok (±${Math.round(rec.accuracy)} m)` }
  );

  async function load() {
    try {
      const [ch, acts] = await Promise.all([
        pb.collection("challenges").getOne(id),
        pb.collection("activities").getFullList({ filter: pb.filter("challenge = {:c}", { c: id }), sort: "sort,created" }),
      ]);
      challenge = ch;
      activities = acts;
      const dActs = acts.filter((a) => ["km", "m"].includes(a.unit.trim().toLowerCase()));
      if (!dActs.some((a) => a.id === activityId)) activityId = dActs[0]?.id || "";
    } catch (e) {
      error = errorText(e);
    }
    // a recording survived a reload/restart: keep going
    if (recording && !recording.finished && !rec.watching) startWatching();
    if (isNative) loadBatteryHint();
  }

  async function loadBatteryHint() {
    if (localStorage.getItem("tc-battery-hint") === "off") return;
    try {
      const { Device } = await import("@capacitor/device");
      const info = await Device.getInfo();
      batteryHint = (info.manufacturer || "").toLowerCase().replace(/[^a-z]/g, "");
    } catch (_) {}
  }

  async function doStart() {
    error = "";
    localStorage.setItem("tc-last-track-activity", activityId);
    await start(id, activityId);
  }

  async function doFinish() {
    if (!confirm("Aufzeichnung beenden?")) return;
    await finish();
  }

  async function doDiscard() {
    if (!confirm("Aufzeichnung verwerfen? Die Strecke geht verloren.")) return;
    await discard();
    go(`/c/${id}`);
  }

  async function save() {
    error = "";
    busy = true;
    try {
      await pb.send("/api/tc/tracks", {
        method: "POST",
        body: {
          challenge: id,
          activity: recording.activity,
          date: dateOf(recording.startedAt),
          distance_m: Math.round(dist),
          duration_s: recording.duration,
          segments: trimmed,
          note: note.trim(),
        },
      });
      const won = points;
      const extra = { distance_m: Math.round(dist), duration_s: recording.duration, fast: isFast };
      await discard();
      try {
        celebrate(await pb.send(`/api/tc/challenges/${id}/progress`, {}), won, extra);
      } catch (_) {
        // saved anyway; the celebration is a bonus
      }
      go(`/c/${id}`);
    } catch (e) {
      error = errorText(e);
    } finally {
      busy = false;
    }
  }

  function dateOf(ms) {
    const d = new Date(ms);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    const iso = d.toISOString().slice(0, 10);
    return challenge && iso > challenge.end ? challenge.end : iso;
  }

  // Screen lock against accidental taps (browser mode): hold 1 s to unlock.
  function holdStart() {
    unlockTimer = setTimeout(() => (locked = false), 1000);
  }
  function holdEnd() {
    clearTimeout(unlockTimer);
  }

  $effect(() => {
    load();
  });
</script>

<button class="link back" onclick={() => go(`/c/${id}`)}>← Zur Challenge</button>

{#if error}<p class="error">{error}</p>{/if}

{#if !challenge}
  {#if !error}<p class="muted">Lädt …</p>{/if}
{:else if otherRecording}
  <div class="card">
    <p>Es läuft schon eine Aufzeichnung für eine andere Challenge.</p>
    <button onclick={() => go(`/c/${rec.data.challenge}/record`)}>Zur laufenden Aufzeichnung</button>
  </div>
{:else if !recording}
  <!-- ======================= start ======================= -->
  <section class="card">
    <h1>Strecke aufzeichnen</h1>
    <p class="muted small">{challenge.title}</p>
    {#if distanceActs.length === 0}
      <p>In dieser Challenge gibt es keine Aktivität in km oder m.</p>
    {:else}
      <div class="chips" role="radiogroup" aria-label="Aktivität">
        {#each distanceActs as a (a.id)}
          <button type="button" class={["chip", { active: a.id === activityId }]} role="radio"
            aria-checked={a.id === activityId} onclick={() => (activityId = a.id)}>{a.name}</button>
        {/each}
      </div>
      <button class="go" onclick={doStart} disabled={!activityId}>Start</button>
    {/if}
  </section>

  <section class="card small">
    {#if isNative}
      <p>Die Aufzeichnung läuft auch bei ausgeschaltetem Bildschirm weiter. Eine Benachrichtigung zeigt an, dass aufgezeichnet wird.</p>
    {:else}
      <p><strong>Browser-Modus:</strong> Der Bildschirm bleibt während der Aufzeichnung an. App nicht wechseln und Handy nicht sperren, sonst entstehen Lücken.
        {#if !ios}Für Aufzeichnung im Hintergrund die Android-App nutzen.{/if}</p>
    {/if}
    <p class="muted">Privatsphäre: Die ersten und letzten {PRIVACY_M} m werden schon auf dem Handy abgeschnitten. Das Team sieht die Strecke ohne Namen.</p>
  </section>

  <AndroidAppHint compact />

  {#if batteryHint}
    <section class="card small hint">
      <p><strong>Wichtig für lange Aufzeichnungen:</strong> Manche Handys beenden Apps im Hintergrund trotzdem.
        Nimm die App einmalig von der Akku-Optimierung aus.</p>
      <p><a href="https://dontkillmyapp.com/{batteryHint}" target="_blank" rel="noopener">Anleitung für dein Handy</a></p>
      <button class="link" onclick={() => { localStorage.setItem("tc-battery-hint", "off"); batteryHint = ""; }}>Erledigt</button>
    </section>
  {/if}
{:else if !recording.finished}
  <!-- ======================= running ======================= -->
  <section class="card live">
    <p class="act">{activity?.name ?? ""}{recording.paused ? " · pausiert" : ""}</p>
    <div class="big">{fmt2(dist / 1000)} <span>km</span></div>
    <div class="stats">
      <div><span class="muted">Zeit</span><strong>{fmtDuration(secs)}</strong></div>
      <div><span class="muted">{isFast ? "Schnitt" : "Pace"}</span><strong>{fmtPace(dist, secs, isFast)}</strong></div>
      <div><span class="muted">Punkte</span><strong>{fmt2(points)}</strong></div>
    </div>
    <p class="gps {gps.cls}">{gps.text}</p>
    {#if rec.error && isNative}<button class="link" onclick={openSettings}>Einstellungen öffnen</button>{/if}

    <div class="controls">
      {#if recording.paused}
        <button onclick={resume}>Weiter</button>
      {:else}
        <button class="secondary" onclick={pause}>Pause</button>
      {/if}
      <button class="stop" onclick={doFinish}>Beenden</button>
    </div>
    {#if !isNative}
      <button class="link lockbtn" onclick={() => (locked = true)}>Bildschirm sperren (Hosentasche)</button>
    {/if}
  </section>

  <TrackMap tracks={[{ id: "live", segments: recording.segments, color: "#1e4fa3", weight: 5 }]} follow height="40vh" />
{:else}
  <!-- ======================= finished ======================= -->
  <section class="card">
    <h1>Fertig!</h1>
    <div class="stats">
      <div><span class="muted">Strecke</span><strong>{fmt2(dist / 1000)} km</strong></div>
      <div><span class="muted">Zeit</span><strong>{fmtDuration(secs)}</strong></div>
      <div><span class="muted">Punkte</span><strong>{fmt2(points)}</strong></div>
    </div>
    <p class="muted small">{activity?.name} · {isFast ? fmtPace(dist, secs, true) : fmtPace(dist, secs)}</p>
  </section>

  {#if trimmed.length}
    <TrackMap tracks={[{ id: "done", segments: trimmed, color: "#1e4fa3", weight: 5 }]} height="40vh" />
    <p class="muted tiny">So sieht das Team die Strecke: ohne Namen, Start und Ziel um {PRIVACY_M} m gekürzt.</p>
  {:else}
    <p class="muted small">Die Strecke ist kürzer als die Privatzone, deshalb wird keine Karte gespeichert. Die Distanz zählt trotzdem.</p>
  {/if}

  <section class="card">
    <label>Notiz <span class="muted">(optional)</span><input bind:value={note} maxlength="200" /></label>
    {#if dist < 50}
      <p class="error">Zu kurz zum Eintragen ({Math.round(dist)} m).</p>
    {/if}
    <button onclick={save} disabled={busy || dist < 50}>Eintragen ({fmt2(points)} Punkte)</button>
    <button class="link danger discard" onclick={doDiscard}>Verwerfen</button>
  </section>
{/if}

{#if locked}
  <div class="lock" role="button" tabindex="0" aria-label="Zum Entsperren gedrückt halten"
    onpointerdown={holdStart} onpointerup={holdEnd} onpointerleave={holdEnd} oncontextmenu={(e) => e.preventDefault()}>
    <div class="big">{fmt2(dist / 1000)} <span>km</span></div>
    <div>{fmtDuration(secs)}</div>
    <p>Gesperrt. Zum Entsperren 1 Sekunde gedrückt halten.</p>
  </div>
{/if}

<style>
  .back {
    margin-bottom: 8px;
  }
  h1 {
    font-size: 1.3rem;
    margin: 0 0 4px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 14px 0;
  }
  .go {
    font-size: 1.2rem;
    padding: 16px;
  }
  .hint {
    border: 1px dashed var(--warn);
  }
  .live {
    text-align: center;
  }
  .act {
    margin: 0;
    color: var(--muted);
  }
  .big {
    font-size: 3.4rem;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    line-height: 1.1;
  }
  .big span {
    font-size: 1.2rem;
    font-weight: 600;
    color: var(--muted);
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin: 12px 0;
    text-align: center;
  }
  .stats div {
    display: flex;
    flex-direction: column;
  }
  .stats strong {
    font-size: 1.2rem;
    font-variant-numeric: tabular-nums;
  }
  .gps {
    font-size: 0.85rem;
    margin: 4px 0 12px;
  }
  .gps.ok { color: var(--good); }
  .gps.wait { color: var(--warn); }
  .gps.bad { color: var(--danger); }
  .controls {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .stop {
    background: var(--danger);
    color: #fff;
  }
  .lockbtn {
    margin-top: 12px;
  }
  .discard {
    display: block;
    margin: 12px auto 0;
  }
  .lock {
    position: fixed;
    inset: 0;
    z-index: 1000;
    background: #000;
    color: #fff;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 24px;
    user-select: none;
    -webkit-user-select: none;
    touch-action: none;
  }
  .lock p {
    color: #aaa;
    margin-top: 24px;
  }
  .lock .big span {
    color: #aaa;
  }
</style>
