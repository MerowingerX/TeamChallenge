<script>
  // Android app only: tells the user when a newer app shell (APK) is available.
  // The web part updates itself, so this is only needed for native changes.
  import { isNative } from "../lib/tracker.svelte.js";

  let update = $state(null);

  $effect(() => {
    if (!isNative) return;
    (async () => {
      try {
        const { App } = await import("@capacitor/app");
        const info = await App.getInfo();
        const res = await fetch("/android/version.json", { cache: "no-store" });
        if (!res.ok) return;
        const latest = await res.json();
        if (Number(latest.versionCode) > Number(info.build)) update = latest;
      } catch (_) {}
    })();
  });
</script>

{#if update}
  <a class="card update" href={update.url} target="_blank" rel="noopener">
    <strong>Neue App-Version {update.versionName}</strong> verfügbar. Tippen zum Herunterladen und Installieren.
  </a>
{/if}

<style>
  .update {
    display: block;
    color: inherit;
    text-decoration: none;
    border: 1px solid var(--accent);
  }
</style>
