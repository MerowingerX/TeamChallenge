<script>
  import { joinWithToken, errorText } from "../lib/pb.svelte.js";
  import { go } from "../lib/router.svelte.js";

  let { token } = $props();
  let error = $state("");

  $effect(() => {
    joinWithToken(token)
      .then(() => go("/"))
      .catch((e) => (error = errorText(e)));
  });
</script>

<div class="center">
  {#if error}
    <p class="error">{error}</p>
    <button onclick={() => go("/")}>Zur Anmeldung</button>
  {:else}
    <p class="muted">Anmeldung läuft …</p>
  {/if}
</div>

<style>
  .center {
    text-align: center;
    padding-top: 20vh;
  }
</style>
