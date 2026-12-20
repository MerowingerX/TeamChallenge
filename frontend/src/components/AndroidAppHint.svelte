<script>
  // Android in the browser: recommend the app (background GPS recording).
  import { isNative } from "../lib/tracker.svelte.js";

  let { compact = false } = $props();
  const android = /android/i.test(navigator.userAgent);
  let dismissed = $state(localStorage.getItem("tc-android-hint") === "off");
  let open = $state(false);

  function close() {
    dismissed = true;
    localStorage.setItem("tc-android-hint", "off");
  }
</script>

{#if android && !isNative && (compact || !dismissed)}
  <div class="card hint">
    {#if !compact}<button class="x" aria-label="Schließen" onclick={close}>×</button>{/if}
    <strong>Android-App</strong>: zeichnet Strecken auch bei gesperrtem Bildschirm auf.
    <a class="dl" href="/android/challenge.apk" download>App herunterladen</a>
    <button class="link" onclick={() => (open = !open)}>{open ? "Weniger" : "So geht's"}</button>
    {#if open}
      <ol class="small">
        <li>„App herunterladen“ antippen und Download bestätigen.</li>
        <li>Datei öffnen. Da die App als APK und nicht aus dem Play Store kommt, braucht der Browser beim ersten Mal das Installationsrecht: <em>Einstellungen</em> → <em>Aus dieser Quelle zulassen</em>. Warnt Play Protect: <em>Trotzdem installieren</em>.</li>
        <li>Installieren, öffnen, QR-Code vom Trainer scannen.</li>
      </ol>
      <p class="muted tiny">Die App kommt nicht aus dem Play Store, sondern direkt von diesem Server. Updates meldet die App selbst.</p>
    {/if}
  </div>
{/if}

<style>
  .hint {
    position: relative;
    padding-right: 40px;
    border: 1px dashed var(--accent);
    font-size: 0.95rem;
  }
  .dl {
    display: block;
    text-align: center;
    background: var(--accent);
    color: var(--accent-text);
    border-radius: 12px;
    padding: 10px;
    margin: 10px 0 4px;
    font-weight: 600;
    text-decoration: none;
  }
  ol {
    padding-left: 20px;
    margin: 8px 0;
  }
  .x {
    position: absolute;
    top: 6px;
    right: 6px;
    background: none;
    color: var(--muted);
    font-size: 1.4rem;
    padding: 4px 10px;
    width: auto;
  }
</style>
