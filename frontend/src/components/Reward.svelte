<script>
  import { reward, closeReward, crossedMilestone, randomCheer } from "../lib/reward.svelte.js";
  import { fmt, fmt2 } from "../lib/util.js";
  import { fmtDuration, fmtPace } from "../lib/geo.js";
  import { openWhatsApp } from "../lib/whatsapp.js";

  const r = $derived(reward.data);
  const target = $derived(r ? r.ch.target : 1);
  const unit = $derived(r ? r.ch.target_unit : "");
  const beforePct = $derived(r ? Math.min(100, (r.before / target) * 100) : 0);
  const afterPct = $derived(r ? Math.min(100, (r.after / target) * 100) : 0);
  const sharePct = $derived(r ? (r.points / target) * 100 : 0);
  const milestone = $derived(r ? crossedMilestone(r.before, r.after, target) : null);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let shown = $state(0); // counted-up points
  let barPct = $state(0);
  let cheer = $state("");
  let confetti = $state([]);

  const COLORS = ["#1e4fa3", "#f5c518", "#e63946", "#2a9d8f", "#ffffff", "#7aa5f5"];

  $effect(() => {
    if (!r) return;
    cheer = randomCheer();
    barPct = beforePct;
    const pieces = milestone ? 120 : 60;
    confetti = reduceMotion ? [] : Array.from({ length: pieces }, (_, i) => ({
      i,
      left: Math.random() * 100,
      delay: Math.random() * 0.6,
      dur: 2.2 + Math.random() * 1.8,
      size: 6 + Math.random() * 7,
      rot: Math.random() * 360,
      drift: (Math.random() - 0.5) * 120,
      color: COLORS[i % COLORS.length],
      round: Math.random() < 0.3,
    }));

    // count the points up and move the team bar after a short pause
    const start = performance.now();
    const len = reduceMotion ? 0 : 900;
    let raf;
    const tick = (now) => {
      const k = len ? Math.min(1, (now - start) / len) : 1;
      shown = r.points * (1 - Math.pow(1 - k, 3));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const t = setTimeout(() => (barPct = afterPct), reduceMotion ? 0 : 350);

    const onKey = (e) => e.key === "Escape" && closeReward();
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  });

  const headline = $derived(
    !r ? ""
    : milestone === 100 ? "Teamziel erreicht! 🏆"
    : milestone === 50 ? "Halbzeit geknackt! 🎉"
    : milestone ? `${milestone} % geschafft! 🎉`
    : cheer
  );
  const milestoneText = $derived(
    milestone === 100 ? "Dein Eintrag hat das Team ins Ziel gebracht!"
    : milestone ? `Mit deinem Eintrag hat das Team die ${milestone}-%-Marke überschritten.`
    : ""
  );

  function share() {
    const pct = Math.round(afterPct);
    const lines = [
      `+${fmt(r.points)} ${unit} für „${r.ch.title}“ 💪`,
      milestone === 100 ? "Teamziel erreicht! 🏆" : `Wir stehen bei ${pct} % (${fmt(r.after)} / ${fmt(target)} ${unit}).`,
      "",
      `👉 ${location.origin}/#/c/${r.ch.id}`,
    ];
    openWhatsApp(lines.join("\n"));
  }

  function fmtShare(p) {
    return p >= 10 ? fmt(Math.round(p)) : p >= 0.1 ? fmt(p) : "< 0,1";
  }
</script>

{#if r}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="overlay" onclick={closeReward} role="dialog" aria-modal="true" aria-label="Geschafft">
    <div class="confetti" aria-hidden="true">
      {#each confetti as c (c.i)}
        <span
          style:left="{c.left}%"
          style:width="{c.size}px"
          style:height="{c.round ? c.size : c.size * 0.45}px"
          style:background={c.color}
          style:border-radius={c.round ? "50%" : "2px"}
          style:animation-delay="{c.delay}s"
          style:animation-duration="{c.dur}s"
          style:--rot="{c.rot}deg"
          style:--drift="{c.drift}px"
        ></span>
      {/each}
    </div>

    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class={["box", { big: milestone }]} onclick={(e) => e.stopPropagation()}>
      <p class="headline">{headline}</p>
      <p class="points">+{fmt(shown)} <span>{unit}</span></p>
      {#if r.extra.distance_m}
        <p class="stats">
          {fmt2(r.extra.distance_m / 1000)} km · {fmtDuration(r.extra.duration_s)}
          {#if r.extra.distance_m > 200}· {fmtPace(r.extra.distance_m, r.extra.duration_s, r.extra.fast)}{/if}
        </p>
      {:else if r.extra.activity && Math.abs(r.extra.amount - r.points) > 1e-9}
        <p class="stats">{fmt2(r.extra.amount)} {r.extra.unit} {r.extra.activity}</p>
      {/if}

      {#if milestoneText}<p class="milestone">{milestoneText}</p>{/if}

      <div class="team">
        <div class="bar"><div class="fill" style:width="{barPct}%"></div><div class="mine" style:left="{beforePct}%" style:width="{Math.max(0, barPct - beforePct)}%"></div></div>
        <div class="row">
          <span>Team: {fmt(r.after)} / {fmt(target)} {unit}</span>
          <strong>{Math.round(afterPct)} %</strong>
        </div>
        <p class="mineText">Du hast das Team um <strong>{fmtShare(sharePct)} %</strong> weitergebracht.</p>
      </div>

      {#if !r.ch.draft}<button class="secondary" onclick={share}>Im Team teilen (WhatsApp)</button>{/if}
      <button onclick={closeReward}>Weiter</button>
    </div>
  </div>
{/if}

<style>
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 1000;
    background: rgba(13, 47, 107, 0.82);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    animation: fade 0.25s ease-out;
    overflow: hidden;
  }
  .box {
    position: relative;
    z-index: 1;
    width: 100%;
    max-width: 380px;
    background: var(--card, #fff);
    color: var(--text);
    border-radius: 20px;
    padding: 26px 22px 18px;
    text-align: center;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
    animation: pop 0.45s cubic-bezier(0.2, 1.4, 0.4, 1);
  }
  .box.big {
    border: 3px solid #f5c518;
  }
  .headline {
    margin: 0;
    font-size: 1.35rem;
    font-weight: 700;
  }
  .points {
    margin: 8px 0 2px;
    font-size: 3.2rem;
    font-weight: 800;
    line-height: 1.1;
    color: var(--accent);
    font-variant-numeric: tabular-nums;
  }
  .points span {
    font-size: 1.4rem;
    font-weight: 700;
  }
  .stats {
    margin: 0;
    color: var(--muted);
  }
  .milestone {
    margin: 12px 0 0;
    font-weight: 600;
    color: #b7791f;
  }
  .team {
    margin: 18px 0 16px;
    text-align: left;
  }
  .bar {
    position: relative;
    height: 16px;
    border-radius: 999px;
    background: var(--track, #e3e8f0);
    overflow: hidden;
  }
  .fill {
    height: 100%;
    background: var(--accent);
    border-radius: 999px;
    transition: width 1.1s cubic-bezier(0.25, 1, 0.5, 1);
  }
  .mine {
    position: absolute;
    top: 0;
    height: 100%;
    background: #f5c518;
    transition: width 1.1s cubic-bezier(0.25, 1, 0.5, 1);
  }
  .row {
    display: flex;
    justify-content: space-between;
    margin-top: 6px;
    font-size: 0.95rem;
  }
  .mineText {
    margin: 8px 0 0;
    font-size: 0.95rem;
  }
  .box button {
    margin-top: 8px;
  }
  .confetti span {
    position: absolute;
    top: -20px;
    display: block;
    animation-name: fall;
    animation-timing-function: cubic-bezier(0.3, 0.6, 0.6, 1);
    animation-fill-mode: forwards;
    opacity: 0.95;
  }
  @keyframes fall {
    from {
      transform: translate(0, 0) rotate(var(--rot));
    }
    to {
      transform: translate(var(--drift), 110vh) rotate(calc(var(--rot) + 720deg));
      opacity: 0.8;
    }
  }
  @keyframes pop {
    from {
      transform: scale(0.6);
      opacity: 0;
    }
    to {
      transform: scale(1);
      opacity: 1;
    }
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .overlay, .box {
      animation: none;
    }
    .fill, .mine {
      transition: none;
    }
  }
</style>
