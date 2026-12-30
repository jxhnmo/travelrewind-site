export const R = 6371;
const rad = Math.PI / 180;

export function gcd(a, b) {
  const h = Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(((b[0] - a[0]) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const pt = (v) => {
  if (!v) return null;
  if (typeof v === "object") {
    if (v.latLng) return pt(v.latLng);
    const la = v.latitudeE7 ?? v.latE7, lo = v.longitudeE7 ?? v.lngE7;
    return la == null || lo == null ? null : ok(lo / 1e7, la / 1e7);
  }
  const m = String(v).match(/(-?\d+(?:\.\d+)?)[^\d-]+(-?\d+(?:\.\d+)?)/);
  return m ? ok(+m[2], +m[1]) : null;
};
const ok = (lo, la) => (Math.abs(la) <= 90 && Math.abs(lo) <= 180 && (la || lo) ? [lo, la] : null);
const ms = (v) => (v == null ? NaN : typeof v === "number" || /^\d+$/.test(v) ? +v : Date.parse(v));

export function kind(t) {
  t = String(t || "").toLowerCase().replace(/_/g, " ");
  if (/fly|flight|plane/.test(t)) return "fly";
  if (/train|rail|subway|tram|metro/.test(t)) return "train";
  if (/walk|run|foot|hik/.test(t)) return "walk";
  if (/cycl|bik/.test(t) && !/motor/.test(t)) return "bike";
  if (/ferry|boat|sail|kayak|ship/.test(t)) return "boat";
  if (/vehicle|driv|car|bus|taxi|motor|scooter/.test(t)) return "drive";
  return "";
}

export function read(data) {
  const pts = [], acts = [], visits = [];
  const push = (t, p) => p && t > 0 && pts.push([t, p[0], p[1]]);
  const act = (a, b, type, p, q, m) => a > 0 && b >= a && p && q && acts.push({ a, b, type: kind(type), p, q, m: +m || 0 });
  const segs = Array.isArray(data) ? data : data?.semanticSegments;
  if (segs) {
    for (const s of segs) {
      const a = ms(s.startTime), b = ms(s.endTime);
      if (s.activity) act(a, b, s.activity.topCandidate?.type, pt(s.activity.start), pt(s.activity.end), s.activity.distanceMeters);
      if (s.visit) {
        const c = s.visit.topCandidate || {}, p = pt(c.placeLocation);
        if (p && a > 0 && b > a && +(s.visit.hierarchyLevel || 0) === 0) visits.push({ a, b, p, home: /home/i.test(c.semanticType || "") });
      }
      for (const q of s.timelinePath || []) push(q.time ? ms(q.time) : a + (+q.durationMinutesOffsetFromStartTime || 0) * 6e4, pt(q.point));
    }
  } else if (data?.timelineObjects) {
    for (const o of data.timelineObjects) {
      const s = o.activitySegment, v = o.placeVisit, d = (s || v)?.duration || {};
      const a = ms(d.startTimestamp ?? d.startTimestampMs), b = ms(d.endTimestamp ?? d.endTimestampMs);
      if (s) {
        act(a, b, s.activityType, pt(s.startLocation), pt(s.endLocation), s.distance);
        for (const q of s.simplifiedRawPath?.points || []) push(ms(q.timestamp ?? q.timestampMs), pt(q));
        const w = s.waypointPath?.waypoints || [];
        w.forEach((q, i) => push(a + ((b - a) * (i + 1)) / (w.length + 1), pt(q)));
      }
      if (v && b > a) {
        const p = pt(v.location);
        if (p) visits.push({ a, b, p, home: /home/i.test(v.location?.semanticType || "") });
      }
    }
  } else if (data?.locations) {
    let last = 0;
    for (const q of data.locations) {
      const t = ms(q.timestamp ?? q.timestampMs);
      if (t - last < 6e4 || q.accuracy > 500) continue;
      last = t;
      push(t, pt(q));
    }
  } else throw new Error("That doesn't look like a Google Timeline file. It should be called Timeline.json or location-history.json.");
  pts.sort((x, y) => x[0] - y[0]);
  acts.sort((x, y) => x.a - y.a);
  visits.sort((x, y) => x.a - y.a);
  if (!acts.length && pts.length) derive(pts, acts, visits);
  if (!acts.length && !visits.length) throw new Error("There are no trips in this file. Timeline may have been turned off.");
  return { pts, acts, visits };
}

function derive(pts, acts, visits) {
  let i = 0;
  const stops = [];
  while (i < pts.length) {
    let j = i;
    while (j + 1 < pts.length && gcd(pts[i].slice(1), pts[j + 1].slice(1)) < 0.25) j++;
    if (pts[j][0] - pts[i][0] >= 6e5) stops.push([i, j]);
    i = j + 1;
  }
  stops.forEach(([a, b], k) => {
    visits.push({ a: pts[a][0], b: pts[b][0], p: pts[a].slice(1), home: false });
    const n = stops[k + 1];
    if (n) acts.push({ a: pts[b][0], b: pts[n[0]][0], type: "", p: pts[b].slice(1), q: pts[n[0]].slice(1), m: 0 });
  });
}

export function months(src) {
  const n = {};
  for (const a of src.acts) {
    const d = new Date(a.a), k = d.getFullYear() * 12 + d.getMonth();
    n[k] = (n[k] || 0) + gcd(a.p, a.q);
  }
  return n;
}

const low = (a, t) => {
  let l = 0, h = a.length;
  while (l < h) {
    const m = (l + h) >> 1;
    a[m][0] < t ? (l = m + 1) : (h = m);
  }
  return l;
};

export function moves(src, from, to, privacy) {
  const vis = src.visits.filter((v) => v.b > from && v.a < to), acts = src.acts.filter((a) => a.b > from && a.a < to);
  const home = findHome(vis), out = [];
  const turn = Math.random() * 2 * Math.PI, far = (0.7 + 0.6 * Math.random()) / 111.2;
  const shift = home && [home[0] + (Math.cos(turn) * far) / Math.max(0.1, Math.cos((home[1] * Math.PI) / 180)), home[1] + Math.sin(turn) * far];
  const veil = (p) => (privacy && home && gcd(p, home) < 1.6 ? shift : p);
  const has = (a, b) => low(src.pts, b + 1) - low(src.pts, a);
  let P = src.pts.slice(low(src.pts, from), low(src.pts, to));
  const flights = acts.filter((a) => a.type === "fly" && gcd(a.p, a.q) > 60);
  for (const a of acts) if (a.type !== "fly" && has(a.a - 6e4, a.b + 6e4) < 2) P.push([a.a, ...a.p], [a.b, ...a.q]);
  for (const v of vis) if (has(v.a, v.b) < 1) P.push([Math.max(from, v.a + 1e3), ...v.p], [Math.min(to, v.b - 1e3), ...v.p]);
  P.sort((x, y) => x[0] - y[0]);
  const air = [];
  for (const f of flights) if (!air.length || f.a >= air.at(-1).b) air.push(f);
  let k = 0;
  P = P.filter((p) => {
    while (k < air.length && air[k].b + 6e4 < p[0]) k++;
    return !(k < air.length && p[0] > air[k].a - 6e4);
  });
  for (const f of air) P.push([f.a, ...f.p, 1], [f.b, ...f.q, 2]);
  P.sort((x, y) => x[0] - y[0] || (x[3] || 0) - (y[3] || 0));
  P = P.filter((p, i) => !i || p[3] || p[0] > P[i - 1][0] + 1e3);
  if (P.length < 2) return { mv: out, visits: vis, home };
  P = calm(P);
  const stops = [];
  for (let i = 0; i < P.length; ) {
    let j = i, cx = P[i][1], cy = P[i][2], n = 1;
    while (j + 1 < P.length && P[j][3] !== 1 && gcd([cx, cy], P[j + 1].slice(1)) < 0.2) {
      j++;
      n++;
      cx += (P[j][1] - cx) / n;
      cy += (P[j][2] - cy) / n;
    }
    if (P[j][0] - P[i][0] >= 3e5) {
      stops.push([i, j]);
      i = j + 1;
    } else i++;
  }
  let ai = 0;
  const label = (a, b) => {
    while (ai < acts.length && acts[ai].b < a - 864e5) ai++;
    const w = {};
    for (let i = ai; i < acts.length && acts[i].a < b; i++) {
      const o = Math.min(b, acts[i].b) - Math.max(a, acts[i].a);
      if (o > 0 && acts[i].type) w[acts[i].type] = (w[acts[i].type] || 0) + o;
    }
    return Object.entries(w).sort((x, y) => y[1] - x[1])[0]?.[0] || "";
  };
  const emit = (w, fly) => {
    let q = w[0], km = 0, rad = 0;
    const line = [q];
    for (let i = 1; i < w.length; i++) {
      const d = gcd(q.slice(1), w[i].slice(1));
      rad = Math.max(rad, gcd(w[0].slice(1), w[i].slice(1)));
      if (d > 0.03 || i === w.length - 1) {
        km += d;
        q = w[i];
        line.push(q);
      }
    }
    if (km < 0.2) return;
    const a = w[0][0], b = w.at(-1)[0], h = Math.max((b - a) / 36e5, 0.02), v = km / h, net = gcd(w[0].slice(1), w.at(-1).slice(1));
    let type = fly ? "fly" : label(a, b);
    if (!type && rad < 0.8) return;
    if (type === "walk" && (v > 14 || km > 25)) type = "drive";
    if (type === "bike" && (km > 80 || v > 32)) type = "drive";
    if (!fly && (type === "fly" || v > 280) && net > 150 && v > 200) type = "fly";
    else if (type === "fly" && !fly) type = "drive";
    if (!type) type = v < 6.5 && km < 6 ? "walk" : "drive";
    if (type === "drive" && km > 120 && v > 128) type = "train";
    let pts = (type === "fly" ? [line[0], line.at(-1)] : line).map((p) => veil([p[1], p[2]])).filter((p, i, z) => !i || p[0] !== z[i - 1][0] || p[1] !== z[i - 1][1]);
    if (pts.length < 2) return;
    out.push({ a, b, type, km: type === "fly" ? net : km, pts });
  };
  const ends = [[0, 0], ...(stops[0]?.[0] === 0 ? stops.slice(0, 1) : []), ...stops.filter((s) => s[0] > 0), [P.length - 1, P.length - 1]];
  for (let n = 1; n < ends.length; n++) {
    const a = ends[n - 1][1], b = ends[n][0];
    if (b <= a) continue;
    let s = a;
    for (let i = a; i < b; i++)
      if (P[i][3] === 1 && P[i + 1][3] === 2) {
        if (i > s) emit(P.slice(s, i + 1));
        emit(P.slice(i, i + 2), true);
        s = i + 1;
      }
    if (b > s) emit(P.slice(s, b + 1));
  }
  return { mv: out, visits: vis, home: privacy ? shift : home };
}

function calm(o) {
  for (let r = 0; r < 6; r++) {
    const k = [o[0]];
    for (let i = 1; i < o.length - 1; i++) {
      const x = k.at(-1), y = o[i], z = o[i + 1];
      if (!y[3]) {
        const xy = gcd(x.slice(1), y.slice(1)), yz = gcd(y.slice(1), z.slice(1)), xz = gcd(x.slice(1), z.slice(1));
        const v = Math.max(xy / Math.max(y[0] - x[0], 2e4), yz / Math.max(z[0] - y[0], 2e4)) * 36e5;
        if (xy + yz > xz * 2.2 + 0.35 && (v > 190 || (xz < 0.25 && Math.min(xy, yz) > 0.35))) continue;
      }
      k.push(y);
    }
    k.push(o.at(-1));
    if (k.length === o.length) break;
    o = k;
  }
  return o;
}

function findHome(vis) {
  const g = new Map();
  for (const v of vis) {
    const k = Math.round(v.p[0] * 250) + "," + Math.round(v.p[1] * 250), e = g.get(k) || { w: 0, p: v.p };
    e.w += Math.min(v.b - v.a, 3 * 864e5) * (v.home ? 3 : 1);
    g.set(k, e);
  }
  let best = null;
  for (const e of g.values()) if (!best || e.w > best.w) best = e;
  return best?.p || null;
}
