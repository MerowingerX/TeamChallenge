<script>
  import { session, isTrainer, logout } from "../lib/pb.svelte.js";
  import { go } from "../lib/router.svelte.js";
  import { team, loadTeam } from "../lib/team.svelte.js";
  import { isNative } from "../lib/tracker.svelte.js";
  import { build, webVersion, nativeInfo, latestAndroid } from "../lib/version.js";
  import HomeLink from "../components/HomeLink.svelte";

  let native = $state(null);
  let latest = $state(null);
  const android = /android/i.test(navigator.userAgent);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  const updateAvailable = $derived(native && latest && Number(latest.versionCode) > native.build);

  function doLogout() {
    if (confirm("Abmelden? Zum erneuten Anmelden brauchst du deinen QR-Code.")) {
      logout();
      go("/");
    }
  }

  $effect(() => {
    loadTeam();
    nativeInfo().then((n) => (native = n));
    latestAndroid().then((l) => (latest = l));
  });
</script>

<button class="link back" onclick={() => go("/")}>← Übersicht</button>

<section class="card">
  <h1>Info</h1>
  <table>
    <tbody>
      <tr><td class="muted">Angemeldet als</td><td>{session.user?.name}</td></tr>
      <tr><td class="muted">Rolle</td><td>{isTrainer() ? "Trainer" : "Spielerin"}</td></tr>
      {#if team.rec}<tr><td class="muted">Team</td><td>{team.rec.name}</td></tr>{/if}
    </tbody>
  </table>
  <button class="secondary logout" onclick={doLogout}>Abmelden</button>
</section>

<section class="card">
  <h3>Version</h3>
  <table>
    <tbody>
      {#if isNative}
        <tr>
          <td class="muted">Android-App</td>
          <td>{native ? `${native.version} (Build ${native.build})` : "…"}</td>
        </tr>
      {:else}
        <tr>
          <td class="muted">Ausführung</td>
          <td>{standalone ? "Web-App (Home-Bildschirm)" : "Browser"}</td>
        </tr>
      {/if}
      <tr>
        <td class="muted">Oberfläche</td>
        <td><span class="mono">{webVersion}</span></td>
      </tr>
      {#if latest}
        <tr>
          <td class="muted">Aktuelle Android-App</td>
          <td>{latest.versionName} (Build {latest.versionCode})</td>
        </tr>
      {/if}
    </tbody>
  </table>

  {#if updateAvailable}
    <a class="update" href={latest.url} target="_blank" rel="noopener">Update auf {latest.versionName} herunterladen</a>
  {:else if isNative && native && latest}
    <p class="good small">Die App ist aktuell.</p>
  {:else if android && !isNative && latest}
    <p class="small"><a href={latest.url} download>Android-App {latest.versionName} herunterladen</a></p>
  {/if}
  <p class="muted tiny">Die Oberfläche kommt immer aktuell vom Server, auch in der Android-App. Ein App-Update ist nur bei neuen Funktionen des Handys nötig, z. B. für die Streckenaufzeichnung.</p>
</section>

<section class="card small">
  <h3>Datenschutz</h3>
  <ul>
    <li>Gespeichert werden dein Name, deine Einträge (Menge, Datum, Notiz) und aufgezeichnete Strecken, auf einem eigenen Server in Deutschland.</li>
    <li>Das Team sieht nur die Summe. Einzelwerte sieht nur der Trainer.</li>
    <li>Strecken sieht das ganze Team ohne Namen. Die ersten und letzten 300 m werden schon auf dem Handy abgeschnitten.</li>
    <li>Löschen: Einträge jederzeit selbst; dein Zugang samt allen Daten über den Trainer.</li>
  </ul>
</section>

<HomeLink />
<p class="muted tiny build">Build {build.commit}{build.dirty ? "*" : ""} · {new Date(build.date).toLocaleString("de-DE")}</p>

<style>
  .back {
    margin-bottom: 8px;
  }
  h1 {
    font-size: 1.3rem;
    margin: 0 0 8px;
  }
  td:first-child {
    width: 45%;
  }
  .mono {
    font-family: ui-monospace, monospace;
    font-size: 0.9rem;
  }
  .logout {
    margin-top: 12px;
    color: var(--danger);
  }
  .update {
    display: block;
    text-align: center;
    background: var(--accent);
    color: var(--accent-text);
    border-radius: 12px;
    padding: 12px;
    margin-top: 12px;
    font-weight: 600;
    text-decoration: none;
  }
  ul {
    padding-left: 18px;
    margin: 0;
  }
  li {
    margin-bottom: 6px;
  }
  .build {
    text-align: center;
  }
</style>
