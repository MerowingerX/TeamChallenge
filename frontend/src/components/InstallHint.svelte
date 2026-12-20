<script>
  // Shows how to install the app on the home screen, until dismissed.
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  let dismissed = $state(localStorage.getItem("tc-install-hint") === "off");
  let deferred = $state(null);

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
  });

  function close() {
    dismissed = true;
    localStorage.setItem("tc-install-hint", "off");
  }

  async function install() {
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    close();
  }
</script>

{#if !standalone && !dismissed && (ios || (deferred && !/android/i.test(navigator.userAgent)))}
  <div class="hint card">
    <button class="x" aria-label="Schließen" onclick={close}>×</button>
    {#if ios}
      <strong>Als App installieren:</strong> In Safari unten auf <em>Teilen</em>
      <span aria-hidden="true">⎙</span> tippen, dann <em>Zum Home-Bildschirm</em>.
      <small>Falls du danach in der App nicht angemeldet bist: QR-Code dort einfach nochmal scannen.</small>
    {:else}
      <strong>Als App installieren</strong>, dann ist die Challenge immer einen Tipp entfernt.
      <button onclick={install}>Installieren</button>
    {/if}
  </div>
{/if}

<style>
  .hint {
    position: relative;
    padding-right: 40px;
    font-size: 0.95rem;
    border: 1px dashed var(--accent);
  }
  .hint small {
    display: block;
    margin-top: 6px;
    color: var(--muted);
  }
  .hint button:not(.x) {
    margin-top: 10px;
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
