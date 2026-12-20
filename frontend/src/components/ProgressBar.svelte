<script>
  /** value/target in points; expected = share (0..1) the team should have reached by today */
  let { value = 0, target = 1, expected = null, big = false } = $props();
  const pct = $derived(Math.min(100, (value / target) * 100));
  const onTrack = $derived(expected === null || value / target >= expected);
</script>

<div class={["bar", { big }]} role="progressbar" aria-valuemin="0" aria-valuemax={target} aria-valuenow={value}>
  <div class={["fill", { behind: !onTrack, done: value >= target }]} style:width="{pct}%"></div>
  {#if expected !== null && expected > 0 && expected < 1}
    <div class="marker" style:left="{expected * 100}%" title="Soll heute"></div>
  {/if}
</div>

<style>
  .bar {
    position: relative;
    height: 12px;
    border-radius: 999px;
    background: var(--track);
    overflow: visible;
  }
  .bar.big {
    height: 22px;
  }
  .fill {
    height: 100%;
    border-radius: 999px;
    background: var(--accent);
    transition: width 0.6s ease;
    min-width: 4px;
  }
  .fill.behind {
    background: var(--warn);
  }
  .fill.done {
    background: var(--good);
  }
  .marker {
    position: absolute;
    top: -4px;
    bottom: -4px;
    width: 2px;
    background: var(--text);
    opacity: 0.55;
    border-radius: 1px;
  }
</style>
