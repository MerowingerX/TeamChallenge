<script>
  import { joinWithToken, errorText } from "../lib/pb.svelte.js";
  import { go } from "../lib/router.svelte.js";
  import QrScanner from "../components/QrScanner.svelte";
  import InstallHint from "../components/InstallHint.svelte";
  import Guide from "../components/Guide.svelte";
  import HomeLink from "../components/HomeLink.svelte";

  let scanning = $state(false);
  let code = $state("");
  let error = $state("");
  let busy = $state(false);

  async function login(raw) {
    error = "";
    busy = true;
    try {
      await joinWithToken(raw);
      go("/");
    } catch (e) {
      error = errorText(e);
    } finally {
      busy = false;
    }
  }

  function scanned(text) {
    scanning = false;
    login(text);
  }
</script>

<div class="login">
  <img src="/icons/crest.png" alt="Logo SG Cremlingen/Destedt/Schapen" height="120" />
  <h1>TrainingsChallenge</h1>
  <p class="muted">Gemeinsam Ziele erreichen. Zum Anmelden den QR-Code von deinem Trainer scannen.</p>

  {#if scanning}
    <QrScanner onresult={scanned} oncancel={() => (scanning = false)} />
  {:else}
    <button onclick={() => (scanning = true)} disabled={busy}>QR-Code scannen</button>

    <form class="card" onsubmit={(e) => { e.preventDefault(); login(code); }}>
      <label>
        Oder Code eingeben
        <input
          bind:value={code}
          placeholder="abcd-efgh-jkmn"
          autocapitalize="none"
          autocomplete="one-time-code"
          spellcheck="false"
        />
      </label>
      <button class="secondary" disabled={busy || code.trim().length < 8}>Anmelden</button>
    </form>
  {/if}

  {#if error}<p class="error">{error}</p>{/if}

  <HomeLink />

  {#if !scanning}<Guide />{/if}

  <InstallHint />
</div>

<style>
  .login {
    text-align: center;
    padding-top: 6vh;
  }
  .login img {
    filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.15));
  }
  form {
    margin-top: 20px;
    text-align: left;
  }
</style>
