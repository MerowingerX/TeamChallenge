<script>
  // Back link to the landing page. Opened via window.open like the WhatsApp links,
  // so in the Android app it goes to the system browser and the app stays put.
  const HOME = "https://onlinesimon.duckdns.org/";

  function open(e) {
    e.preventDefault();
    window.open(HOME, "_blank", "noopener");
  }
</script>

<p class="muted tiny home">
  Ein Projekt von <a href={HOME} target="_blank" rel="noopener" onclick={open}>MerowingerX · onlinesimon.duckdns.org</a>
</p>

<style>
  .home {
    text-align: center;
    margin-top: 18px;
  }
  .home a {
    color: var(--accent);
  }
</style>
