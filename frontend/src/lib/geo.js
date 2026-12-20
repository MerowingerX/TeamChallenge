// Geometry helpers for GPS tracks. A point is [lat, lon, secondsSinceStart].

const R = 6371000;
const RAD = Math.PI / 180;

export function haversine(a, b) {
  const dLat = (b[0] - a[0]) * RAD;
  const dLon = (b[1] - a[1]) * RAD;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function segmentLength(seg) {
  let d = 0;
  for (let i = 1; i < seg.length; i++) d += haversine(seg[i - 1], seg[i]);
  return d;
}

export function tracksLength(segments) {
  return segments.reduce((sum, s) => sum + segmentLength(s), 0);
}

/** Point on segment a->b at distance d from a. */
function interpolate(a, b, d) {
  const total = haversine(a, b) || 1;
  const f = Math.min(1, Math.max(0, d / total));
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.round(a[2] + (b[2] - a[2]) * f)];
}

/** Removes the first `metres` of a segment. */
function cutStart(seg, metres) {
  let left = metres;
  for (let i = 1; i < seg.length; i++) {
    const d = haversine(seg[i - 1], seg[i]);
    if (d >= left) return [interpolate(seg[i - 1], seg[i], left), ...seg.slice(i)];
    left -= d;
  }
  return [];
}

function cutEnd(seg, metres) {
  return cutStart([...seg].reverse(), metres).reverse();
}

/**
 * Privacy zone: removes `metres` at the start of the whole recording and at its end,
 * across segment borders. Never leaves the phone untrimmed.
 */
export function trimPrivacy(segments, metres = 300) {
  let segs = segments.filter((s) => s.length >= 2).map((s) => s.slice());
  // start
  let left = metres;
  while (segs.length && left > 0) {
    const len = segmentLength(segs[0]);
    if (len <= left) {
      left -= len;
      segs.shift();
    } else {
      segs[0] = cutStart(segs[0], left);
      left = 0;
    }
  }
  // end
  left = metres;
  while (segs.length && left > 0) {
    const last = segs.length - 1;
    const len = segmentLength(segs[last]);
    if (len <= left) {
      left -= len;
      segs.pop();
    } else {
      segs[last] = cutEnd(segs[last], left);
      left = 0;
    }
  }
  return segs.filter((s) => s.length >= 2);
}

/** Perpendicular distance in metres of p from line a-b (local flat approximation). */
function perpDistance(p, a, b) {
  const kx = Math.cos(a[0] * RAD) * R * RAD;
  const ky = R * RAD;
  const ax = 0, ay = 0;
  const bx = (b[1] - a[1]) * kx, by = (b[0] - a[0]) * ky;
  const px = (p[1] - a[1]) * kx, py = (p[0] - a[0]) * ky;
  const len2 = bx * bx + by * by;
  if (len2 === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, (px * bx + py * by) / len2));
  return Math.hypot(px - t * bx, py - t * by);
}

/** Douglas-Peucker simplification with tolerance in metres. */
export function simplify(seg, tolerance = 5) {
  if (seg.length <= 2) return seg;
  const keep = new Uint8Array(seg.length);
  keep[0] = keep[seg.length - 1] = 1;
  const stack = [[0, seg.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    let maxD = 0, idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = perpDistance(seg[i], seg[s], seg[e]);
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tolerance && idx > 0) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return seg.filter((_, i) => keep[i]);
}

export function fmtDuration(s) {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0");
  return h ? `${h}:${mm}:${String(sec).padStart(2, "0")}` : `${mm}:${String(sec).padStart(2, "0")}`;
}

/** Pace as min/km ("5:12"), or speed in km/h for faster activities. */
export function fmtPace(metres, seconds, asSpeed = false) {
  if (!(metres > 20) || !(seconds > 0)) return "–";
  if (asSpeed) return `${(metres / seconds * 3.6).toFixed(1).replace(".", ",")} km/h`;
  const secPerKm = seconds / (metres / 1000);
  return `${fmtDuration(secPerKm)} /km`;
}
