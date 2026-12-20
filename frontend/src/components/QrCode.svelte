<script>
  import QRCode from "qrcode";
  let { text, size = 240 } = $props();
  let src = $state("");
  $effect(() => {
    QRCode.toDataURL(text, { width: size * 2, margin: 1, errorCorrectionLevel: "M" }).then((u) => (src = u));
  });
</script>

{#if src}
  <img {src} width={size} height={size} alt="QR-Code" />
{/if}

<style>
  img {
    display: block;
    margin: 0 auto;
    background: #fff;
    border-radius: 8px;
    image-rendering: pixelated;
  }
</style>
