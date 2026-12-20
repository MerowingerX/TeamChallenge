<script>
  import jsQR from "jsqr";
  import { onDestroy } from "svelte";

  let { onresult, oncancel } = $props();
  let video = $state();
  let error = $state("");
  let stream;
  let raf;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  async function start() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();
      raf = requestAnimationFrame(tick);
    } catch (e) {
      error =
        e?.name === "NotAllowedError"
          ? "Kein Kamerazugriff. Bitte in den Einstellungen erlauben oder den Code eintippen."
          : "Kamera nicht verfügbar. Bitte den Code eintippen.";
    }
  }

  function tick() {
    if (video && video.readyState === video.HAVE_ENOUGH_DATA) {
      const w = video.videoWidth;
      const h = video.videoHeight;
      const scale = Math.min(1, 640 / Math.max(w, h));
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
      if (code?.data) {
        stop();
        onresult(code.data);
        return;
      }
    }
    raf = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
  }

  $effect(() => {
    if (video) start();
  });
  onDestroy(stop);
</script>

<div class="scanner">
  {#if error}
    <p class="error">{error}</p>
  {:else}
    <!-- svelte-ignore a11y_media_has_caption -->
    <video bind:this={video} playsinline muted></video>
    <div class="frame"></div>
  {/if}
</div>
<button class="secondary" onclick={() => { stop(); oncancel?.(); }}>Abbrechen</button>

<style>
  .scanner {
    position: relative;
    border-radius: 16px;
    overflow: hidden;
    background: #000;
    aspect-ratio: 1;
    margin-bottom: 12px;
  }
  video {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .frame {
    position: absolute;
    inset: 18%;
    border: 3px solid rgba(255, 255, 255, 0.85);
    border-radius: 16px;
    box-shadow: 0 0 0 999px rgba(0, 0, 0, 0.35);
  }
  .error {
    color: #fff;
    padding: 24px;
  }
</style>
