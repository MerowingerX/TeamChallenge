<script>
  import { isNative } from "../lib/tracker.svelte.js";
  // Short step-by-step guide for players, shown on the login page.
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /android/i.test(navigator.userAgent);
</script>

<section class="guide card">
  <h2>So geht's</h2>
  <ol class="steps">
    <li>
      <strong>Code holen.</strong> Dein Trainer schickt dir einen QR-Code oder einen Link,
      z. B. per WhatsApp. Der ist nur für dich – bitte nicht weitergeben.
    </li>
    <li>
      <strong>Anmelden.</strong> Link antippen – fertig. Oder oben auf <em>QR-Code scannen</em>
      tippen und die Kamera auf den Code halten. Klappt beides nicht: Code abtippen
      (Groß-/Kleinschreibung egal).
    </li>
    <li>
      <strong>Eintragen.</strong> Nach dem Training die Challenge öffnen, Aktivität und Menge
      wählen (z. B. 5 km Laufen), speichern. Laufen und Radfahren kannst du auch direkt mit
      GPS aufzeichnen.
    </li>
    <li>
      <strong>Gemeinsam ans Ziel.</strong> Der Balken zeigt, wie weit das Team ist. Die anderen
      sehen nur die Summe, nicht deine Einzelwerte.
    </li>
  </ol>

  {#if !isNative}
  <details open={android}>
    <summary>Android: App installieren</summary>
    <ol>
      <li><a href="/android/challenge.apk" download>App herunterladen</a> und die Datei öffnen.</li>
      <li>
        <strong>Installationsrecht erteilen:</strong> Die App kommt nicht aus dem Play Store, sondern
        als APK-Datei direkt von hier. Android fragt deshalb beim ersten Mal, ob der Browser
        (z. B. Chrome) <em>unbekannte Apps installieren</em> darf. Auf <em>Einstellungen</em> tippen,
        <em>Aus dieser Quelle zulassen</em> einschalten, zurück und <em>Installieren</em>.
      </li>
      <li>Warnt Google Play Protect: <em>Weitere Details</em> → <em>Trotzdem installieren</em>.
        Die App ist vom Verein und unbedenklich.</li>
      <li>Installieren, App öffnen, oben QR-Code scannen.</li>
    </ol>
    <p class="muted">Die App zeichnet Strecken auch bei ausgeschaltetem Bildschirm auf.</p>
  </details>

  <details open={ios}>
    <summary>iPhone: auf den Home-Bildschirm legen</summary>
    <ol>
      <li>Diese Seite in <strong>Safari</strong> öffnen.</li>
      <li>Unten auf <em>Teilen</em> <span aria-hidden="true">⎙</span> tippen, dann
        <em>Zum Home-Bildschirm</em>.</li>
      <li>Über das neue Symbol öffnen und den QR-Code dort nochmal scannen.</li>
    </ol>
    <p class="muted">Beim Aufzeichnen einer Strecke den Bildschirm anlassen.</p>
  </details>
  {/if}

  <details>
    <summary>Probleme?</summary>
    <ul>
      <li><strong>Kamera geht nicht:</strong> Kamera-Zugriff für den Browser bzw. die App
        erlauben, oder Code abtippen.</li>
      <li><strong>„Code ungültig“:</strong> Trainer um einen neuen Code bitten. Ein neuer Code
        macht den alten ungültig.</li>
      <li><strong>Neues Handy:</strong> Einfach mit demselben Code anmelden, deine Einträge
        bleiben erhalten.</li>
    </ul>
  </details>
</section>

<style>
  .guide {
    text-align: left;
    margin-top: 24px;
  }
  h2 {
    margin: 0 0 8px;
    font-size: 1.15rem;
  }
  ol,
  ul {
    padding-left: 1.3em;
    margin: 6px 0;
  }
  .steps li {
    margin-bottom: 10px;
  }
  details {
    border-top: 1px solid var(--border, rgba(0, 0, 0, 0.1));
    padding: 10px 0 4px;
  }
  summary {
    cursor: pointer;
    font-weight: 600;
    color: var(--accent);
  }
  details li {
    margin-bottom: 6px;
  }
  details p {
    margin: 4px 0 6px;
    font-size: 0.9rem;
  }
</style>
