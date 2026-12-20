<script>
  import L from "leaflet";
  import "leaflet/dist/leaflet.css";
  import { onDestroy } from "svelte";

  /**
   * tracks: [{ id, segments, color, weight?, opacity?, popup? }]
   * focus:  id of a track to zoom to (optional)
   * follow: keep the last point of the first track in view (live recording)
   */
  let { tracks = [], focus = null, follow = false, height = "60vh" } = $props();

  let el = $state();
  let map;
  let layer;
  let fitted = false;

  function draw() {
    if (!map) return;
    layer.clearLayers();
    const bounds = L.latLngBounds([]);
    let focusBounds = null;
    for (const t of tracks) {
      for (const seg of t.segments || []) {
        if (seg.length < 2) continue;
        const latlngs = seg.map((p) => [p[0], p[1]]);
        const line = L.polyline(latlngs, {
          color: t.color || "#1e4fa3",
          weight: t.weight || 4,
          opacity: t.opacity ?? 0.8,
          lineCap: "round",
          lineJoin: "round",
        }).addTo(layer);
        if (t.popup) line.bindPopup(t.popup);
        bounds.extend(line.getBounds());
        if (t.id === focus) focusBounds = (focusBounds || L.latLngBounds([])).extend(line.getBounds());
      }
    }
    if (follow) {
      const seg = tracks[0]?.segments?.at(-1);
      const last = seg?.at(-1);
      if (last) map.setView([last[0], last[1]], Math.max(map.getZoom(), 16));
      return;
    }
    if (!fitted && bounds.isValid()) {
      map.fitBounds(focusBounds || bounds, { padding: [24, 24], maxZoom: 17 });
      fitted = true;
    }
  }

  $effect(() => {
    if (!el || map) return;
    map = L.map(el, { zoomControl: true, attributionControl: true }).setView([51.2, 10.4], 6);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    layer = L.layerGroup().addTo(map);
    draw();
  });

  $effect(() => {
    // re-draw whenever the tracks (or their points) change
    JSON.stringify(tracks.map((t) => [t.id, t.color, t.weight, t.segments?.length, t.segments?.at(-1)?.length]));
    focus;
    draw();
  });

  onDestroy(() => map?.remove());
</script>

<div class="map" bind:this={el} style:height></div>

<style>
  .map {
    width: 100%;
    border-radius: var(--radius);
    overflow: hidden;
    z-index: 0;
    border: 1px solid var(--line);
  }
</style>
