import { gcd, R } from "./parse.js?v=b72bc7f9";

const rad = Math.PI / 180;
export const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, v) => ((v = cl((v - a) / (b - a))), v * v * (3 - 2 * v));
export const vec = (p, h = 0) => {
  const c = Math.cos(p[1] * rad), r = R + h;
  return [r * c * Math.cos(p[0] * rad), r * c * Math.sin(p[0] * rad), r * Math.sin(p[1] * rad)];
};
export const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
export const geo = (v) => [Math.atan2(v[1], v[0]) / rad, Math.atan2(v[2], Math.hypot(v[0], v[1])) / rad];
const DT = 1 / 120;
const FAR = 26000;

export function cityFinder(db) {
  const grid = new Map();
  db.c.forEach((c, i) => {
    const k = Math.floor(c[3]) + "," + Math.floor(c[4]);
    grid.has(k) ? grid.get(k).push(i) : grid.set(k, [i]);
  });
  const regions = new Intl.DisplayNames(["en"], { type: "region" });
  const region = (c) => {
    const a = db.a[c[1]], n = regions.of(c[2]) || c[2];
    return a && a !== c[0] && a !== n ? `${a}, ${n}` : n;
  };
  return {
    region,
    near(p) {
      let best = null, bs = -1;
      const w = Math.min(8, Math.ceil(1 / Math.max(0.15, Math.cos(p[1] * rad))));
      for (let y = -1; y <= 1; y++)
        for (let x = -w; x <= w; x++) {
          const lon = ((((Math.floor(p[0]) + x + 180) % 360) + 360) % 360) - 180;
          for (const i of grid.get(Math.floor(p[1]) + y + "," + lon) || []) {
            const c = db.c[i], d = gcd(p, [c[4], c[3]]);
            if (d > 90) continue;
            const s = Math.pow(c[5] + 5, 0.62) / (1 + Math.pow(d / 14, 2.4));
            if (s > bs) (bs = s), (best = c);
          }
        }
      return best ? { name: best[0], region: region(best), country: regions.of(best[2]) || best[2] } : null;
    },
  };
}

const gauss = (a, s) => {
  const r = Math.ceil((s * 3) / DT), k = [], n = a.length, o = new Float64Array(n);
  let S = 0;
  for (let j = -r; j <= r; j++) {
    const v = Math.exp(-0.5 * ((j * DT) / s) ** 2);
    k.push(v);
    S += v;
  }
  for (let i = 0; i < n; i++) {
    let t = 0;
    for (let j = -r; j <= r; j++) t += a[i + j < 0 ? 0 : i + j >= n ? n - 1 : i + j] * k[j + r];
    o[i] = t / S;
  }
  return o;
};
const wide = (a, w) => {
  const r = Math.round(w / DT), n = a.length, o = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let m = -1e9;
    for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) if (a[j] > m) m = a[j];
    o[i] = m;
  }
  return o;
};

function rdp(q, e) {
  if (q.length < 3) return q;
  const keep = new Uint8Array(q.length), st = [[0, q.length - 1]];
  keep[0] = keep[q.length - 1] = 1;
  while (st.length) {
    const [s, z] = st.pop(), a = q[s], b = q[z], K = Math.cos(a[1] * rad), X = (b[0] - a[0]) * K, Y = b[1] - a[1], l = X * X + Y * Y;
    let m = 0, at = 0;
    for (let j = s + 1; j < z; j++) {
      const px = (q[j][0] - a[0]) * K, py = q[j][1] - a[1], t = l ? cl((px * X + py * Y) / l) : 0, d = 111.2 * Math.hypot(px - t * X, py - t * Y);
      if (d > m) (m = d), (at = j);
    }
    if (m > e) {
      keep[at] = 1;
      st.push([s, at], [at, z]);
    }
  }
  return q.filter((_, i) => keep[i]);
}

function shape(m) {
  const line = (q) => {
    const o = [];
    for (let i = 0; i < q.length - 1; i++) {
      const a = unit(vec(q[i])), b = unit(vec(q[i + 1])), D = gcd(q[i], q[i + 1]), n = Math.max(1, Math.ceil(D / 40));
      for (let j = 0; j < n; j++) o.push(slerp(a, b, j / n).map((v) => v * R));
    }
    o.push(vec(q.at(-1)));
    return o;
  };
  if (m.type === "fly") {
    const a = unit(vec(m.pts[0])), b = unit(vec(m.pts.at(-1))), n = Math.max(24, Math.min(160, Math.ceil(m.km / 60))), H = Math.min(700, m.km * 0.085);
    const v = Array.from({ length: n + 1 }, (_, i) => slerp(a, b, i / n).map((x) => x * (R + H * Math.pow(Math.sin((Math.PI * i) / n), 0.85))));
    m.lod = [v, v, v];
  } else m.lod = [line(rdp(m.pts, 0.05)), line(rdp(m.pts, 0.6)), line(rdp(m.pts, 4))];
  const v = (m.v = m.lod[0]);
  m.s = [0];
  for (let i = 1; i < v.length; i++) m.s.push(m.s[i - 1] + Math.hypot(v[i][0] - v[i - 1][0], v[i][1] - v[i - 1][1], v[i][2] - v[i - 1][2]));
  m.L = m.s.at(-1) || 1e-3;
  const c = [0, 0, 0];
  for (const p of v) for (let k = 0; k < 3; k++) c[k] += p[k] / v.length;
  m.mid = c;
  m.rad = Math.max(...v.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])));
}

function slerp(a, b, t) {
  const d = Math.acos(cl(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
  if (d < 1e-7) return a;
  const s = Math.sin(d), x = Math.sin((1 - t) * d) / s, y = Math.sin(t * d) / s;
  return [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y];
}

export function at(m, e) {
  const d = m.L * e;
  let l = 1, h = m.s.length - 1;
  while (l < h) {
    const c = (l + h) >> 1;
    m.s[c] < d ? (l = c + 1) : (h = c);
  }
  const f = cl((d - m.s[l - 1]) / (m.s[l] - m.s[l - 1] || 1)), a = m.v[l - 1], b = m.v[l];
  return [l, [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]];
}

const AREA = 45;
const HOUR = 36e5;

function stays(mv, from, to, area = AREA) {
  const o = [{ p: mv[0].pts[0], a: Math.min(from, mv[0].a), b: mv[0].a, first: 0 }];
  mv.forEach((m, i) => {
    const q = m.pts.at(-1), c = o.at(-1), next = mv[i + 1]?.a ?? Math.max(to, m.b);
    if (gcd(c.p, q) <= area) {
      c.b = next;
      return;
    }
    o.push({ p: q, a: m.b, b: next, first: i + 1, leg: i });
  });
  return o;
}

function choose(all, max, every, area = AREA, most = max) {
  const S = all.map((s, i) => ({ ...s, i }));
  const key = [];
  for (const s of S) {
    let k = key.find((z) => gcd(z.p, s.p) <= area);
    if (!k) key.push((k = { p: s.p, n: 0, w: 0, id: key.length }));
    s.area = k;
    k.n++;
    k.w += s.b - s.a;
  }
  let L = S.filter((s, i) => i === 0 || i === S.length - 1 || every || s.b - s.a >= 3 * HOUR);
  const tidy = () => {
    L = L.filter((s, i) => !i || s.area !== L[i - 1].area);
  };
  tidy();
  while (L.length > max) {
    const seen = new Set(), times = new Map();
    for (const s of L) times.set(s.area, (times.get(s.area) || 0) + 1);
    const again = L.some((s, i) => i && i < L.length - 1 && times.get(s.area) > 1);
    if (!again && L.length <= most) break;
    let low = 1e9, at = -1;
    L.forEach((s, i) => {
      const fresh = !seen.has(s.area);
      seen.add(s.area);
      if (!i || i === L.length - 1 || (again && times.get(s.area) === 1)) return;
      const d = Math.max(gcd(s.p, L[i - 1].p), gcd(s.p, L[i + 1].p));
      const w = Math.log(1 + d / 25) * (fresh ? 1 : every ? 0.15 : 0.4) * (0.55 + 0.45 * Math.min(1, (s.b - s.a) / (30 * HOUR)));
      if (w < low) (low = w), (at = i);
    });
    if (at < 0) break;
    L.splice(at, 1);
    tidy();
  }
  return L;
}

function direct(mv, from, to, max, most) {
  const all = stays(mv, from, to), main = choose(all, max, true, AREA, most), out = [], seen = [{ p: mv[0].pts[0], leg: -1, f: 1 }];
  for (let n = 1; n < main.length; n++) {
    const a = main[n - 1], b = main[n], list = mv.slice(a.first, b.first), D = gcd(a.p, b.p), long = list.reduce((o, m) => (m.km > o.km ? m : o));
    list.forEach((m, i) => seen.push({ p: m.pts.at(-1), leg: n - 1, f: (i + 1) / list.length }));
    out.push({ a: Math.max(a.a, Math.min(list.at(-1).a, b.a)), b: b.a, type: long.type === "fly" && D > 1000 && long.km > D * 0.7 ? "fly" : "move", km: D, pts: [a.p, b.p] });
  }
  mv.slice(main.at(-1).first).forEach((m) => seen.push({ p: m.pts.at(-1), leg: out.length - 1, f: 1 }));
  return { mv: out, seen };
}

function share(w, floor, total) {
  const fixed = new Set();
  for (;;) {
    let left = total, W = 0;
    w.forEach((v, i) => (fixed.has(i) ? (left -= floor[i]) : (W += v)));
    const n = fixed.size;
    w.forEach((v, i) => !fixed.has(i) && (v / W) * left < floor[i] && fixed.add(i));
    if (fixed.size === n) return w.map((v, i) => (fixed.has(i) ? floor[i] : (v / W) * left));
  }
}

export function build({ mv, title, seconds, vertical, names, from, to, km, places, area = AREA }) {
  if (!mv.length) throw new Error("No trips found in those dates. Try a wider range.");
  let visited = null;
  const every = new Set(choose(stays(mv, from, to, area), Infinity, places, area).map((s) => s.area)).size;
  const total = seconds, full = every * 1.15 > total * 0.7, intro = Math.min(2.2, total * (full ? 0.08 : 0.1)), outro = Math.min(5, Math.max(full ? 2.8 : 3.4, total * 0.15)), body = total - intro - outro, max = Math.max(2, Math.floor(body / 1.15)), most = Math.max(max, Math.floor(body / 0.25));
  if (places) ({ mv, seen: visited } = direct(mv, from, to, max, most));
  if (!mv.length) throw new Error("Those places are too close together. Try a wider range.");
  mv.forEach(shape);
  let acc = 0;
  for (const m of mv) {
    m.k0 = acc;
    acc += m.km;
  }
  const main = choose(stays(mv, from, to, area), max, places, area, most);
  const items = [];
  const local = (list, p) => list.length && items.push({ k: "local", list, p, w: Math.min(1.1, 0.16 + 0.085 * Math.sqrt(list.length)) });
  let i = 0;
  main.forEach((s, n) => {
    const next = main[n + 1];
    if (n) {
      const list = mv.slice(i, s.leg + 1), D = gcd(main[n - 1].p, s.p), km = list.reduce((a, m) => a + m.km, 0);
      items.push({ k: "leg", list, p: s.p, stay: s, w: cl(0.62 + 0.46 * Math.log2(1 + Math.max(D, km * 0.3) / 90), 0.8, 3.1) });
      i = s.leg + 1;
    } else if (s.leg == null) items.push({ k: "hold", list: [], p: s.p, stay: s, w: 0.45 });
    let end = next ? next.leg : mv.length - 1;
    while (next && end > i && gcd(mv[end].pts[0], s.p) > area) end--;
    if (next && gcd(mv[end].pts[0], s.p) > area) end = i;
    local(mv.slice(i, next ? end : end + 1), s.p);
    i = Math.max(i, next ? end : end + 1);
    items.push({ k: "hold", list: [], p: s.p, w: 0.3 });
  });
  const big = (m) => {
    if ((m.type === "fly" && m.km > 100) || (m.type === "train" && m.km > 60)) return 1;
    return gcd(m.pts[0], m.pts.at(-1)) > 200 ? 0.55 : 0;
  };
  const many = mv.reduce((a, m) => a + big(m), 0), least = Math.min(0.5, (body * 0.6) / Math.max(1, many));
  const quick = body / main.length < 0.9, times = share(items.map((o) => (quick ? (o.k === "leg" ? Math.sqrt(o.w) : o.w * 0.5) : o.w)), items.map((o) => o.list.reduce((a, m) => a + big(m), 0) * least * 1.15), body);
  let t = intro;
  for (const [n, o] of items.entries()) {
    o.t0 = t;
    t += times[n];
    o.t1 = t;
    if (!o.list.length) continue;
    const w = o.list.map((m) => (o.k === "leg" ? 0.02 + Math.pow(m.km, m.type === "fly" ? 0.42 : 0.5) : 0.1 + Math.sqrt(m.km))), d = share(w, o.list.map((m) => big(m) * least), o.t1 - o.t0);
    let z = o.t0;
    o.list.forEach((m, j) => {
      m.s0 = z;
      z += d[j];
      m.s1 = z;
    });
  }
  const avg = mv.map((m) => m.L / Math.max(m.s1 - m.s0, 1e-6)), J = [0];
  for (let j = 1; j < mv.length; j++) J.push(mv[j].s0 - mv[j - 1].s1 > 0.02 ? 0 : Math.min(Math.sqrt(avg[j - 1] * avg[j]), 2.8 * Math.min(avg[j - 1], avg[j])));
  J.push(0);
  mv.forEach((m, j) => {
    const p = J[j] / avg[j], z = J[j + 1] / avg[j], d = m.s1 - m.s0;
    m.e = (T) => {
      const v = cl((T - m.s0) / (d || 1e-6));
      return cl(p * v * (1 - v) * (1 - v) + v * v * (3 - 2 * v) - z * v * v * (1 - v));
    };
  });
  let cur = 0;
  const index = (T) => {
    while (cur + 1 < mv.length && mv[cur + 1].s0 <= T) cur++;
    while (cur >= 0 && mv[cur].s0 > T) cur--;
    const c = cur;
    if (cur < 0) cur = 0;
    return c;
  };
  const { icons, rides } = guide(mv, index, total);
  const labels = [];
  const seen = new Map();
  main.forEach((s) => {
    const n = names.near(s.p);
    if (!n) return;
    const o = items.find((x) => x.stay === s), nx = items.slice(items.indexOf(o) + 1).find((x) => x.k === "leg");
    const a = o.k === "leg" ? Math.max(o.t0 + (quick ? 0.03 : 0.1), o.t1 - Math.min(0.9, (o.t1 - o.t0) * (quick ? 0.6 : 0.45))) : o.t0, b = nx ? nx.t0 + Math.min((nx.t1 - nx.t0) * (quick ? 0.4 : 0.22), quick ? 0.3 : 9) : t;
    labels.push({ ...n, a, b, p: s.p });
    const key = `${n.name}, ${n.region}`;
    if (!seen.has(key)) seen.set(key, { ...n, p: s.p, v: vec(s.p), t: o.k === "leg" ? o.t1 : o.t0 });
  });
  if (visited) {
    seen.clear();
    for (const q of visited) {
      const n = names.near(q.p), m = mv[q.leg], when = m ? mix(m.s0, m.s1, q.f) : intro;
      if (!n) continue;
      const k = `${n.name}, ${n.region}`, had = seen.get(k);
      had ? had.all.push(q.p) : seen.set(k, { ...n, p: q.p, v: vec(q.p), t: when, all: [q.p] });
    }
  }
  labels.forEach((l, j) => {
    const n = labels[j + 1];
    if (n && l.b > n.a - (quick ? 0.02 : 0.12)) l.b = n.a - (quick ? 0.02 : 0.12);
  });
  const cam = camera({ mv, items, intro, total, vertical, index, main });
  const spots = [...seen.values()].sort((a, b) => a.t - b.t), lands = [];
  for (const q of spots) if (!lands.some((l) => l.name === q.country)) lands.push({ name: q.country, t: q.t });
  const by = {};
  for (const m of mv) by[m.type] = (by[m.type] || 0) + m.km;
  return { mv, items, labels: labels.filter((l) => l.b - l.a > (quick ? 0.12 : 0.25)), places: spots, lands, counts: !!places, total, intro, outroAt: t, km: acc, by, index, icons, rides, cam, title, from, to, unit: km, vertical, stops: seen.size, every, shown: new Set(main.map((s) => s.area)).size };
}

const PULL = { fly: 4, train: 1.6, drive: 1, boat: 1, bike: 0.5, walk: 0.35 };

function guide(mv, index, total) {
  const rides = [];
  let run = [];
  const close = () => {
    for (; !run.some((r) => r.type === "move"); ) {
      let k = -1;
      run.forEach((r, i) => r.b - r.a < (r.long ? 0.13 : 0.35) && (k < 0 || r.pull < run[k].pull) && (k = i));
      if (k < 0 || run.length < 2) break;
      const l = run[k - 1], n = run[k + 1], to = !n || (l && l.pull >= n.pull) ? k - 1 : k, a = run[to], b = run[to + 1];
      run.splice(to, 2, { ...(a.pull >= b.pull ? a : b), a: a.a, b: b.b, pull: Math.max(a.pull, b.pull) });
      for (let i = run.length - 1; i; i--) if (run[i].type === run[i - 1].type) run.splice(i - 1, 2, { ...run[i], long: run[i].long || run[i - 1].long, a: run[i - 1].a, pull: run[i].pull + run[i - 1].pull });
    }
    run.forEach((r, i) => rides.push({ type: r.type, a: r.a, b: r.b, first: !i, last: i === run.length - 1 }));
    run = [];
  };
  for (const m of mv) {
    const c = run.at(-1), pull = (m.s1 - m.s0) * (PULL[m.type] || 0.35);
    if (c && m.s0 - c.b > 0.5) close();
    const l = run.at(-1);
    const long = gcd(m.pts[0], m.pts.at(-1)) > (m.type === "fly" ? 100 : m.type === "train" ? 50 : 200);
    if (l?.type === m.type) (l.b = m.s1), (l.pull += pull), (l.long ||= long);
    else {
      if (l) l.b = m.s0;
      run.push({ type: m.type, a: m.s0, b: m.s1, pull, long });
    }
  }
  close();
  const n = Math.ceil(total / DT) + 1, P = [], turn = new Float64Array(n), climb = new Float64Array(n), known = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const k = index(i * DT);
    P.push(k < 0 ? mv[0].v[0] : at(mv[k], mv[k].e(i * DT))[1]);
  }
  let last = 0, any = false;
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 3)], b = P[Math.min(n - 1, i + 3)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    if (Math.hypot(...d) > 0.02) {
      const [e, o, u] = frame(P[i]), x = dot3(d, e), y = dot3(d, o);
      let t = Math.atan2(y, x);
      if (any) t += Math.round((last - t) / (2 * Math.PI)) * 2 * Math.PI;
      last = t;
      climb[i] = Math.atan2(dot3(d, u), Math.hypot(x, y));
      if (!any) turn.fill(t, 0, i);
      any = true;
      known[i] = 1;
    } else if (i) climb[i] = climb[i - 1];
    turn[i] = last;
  }
  for (let i = 0; i < n; i++) {
    if (known[i] || !i) continue;
    let j = i;
    while (j < n && !known[j]) j++;
    if (j < n) for (let k = i; k < j; k++) (turn[k] = mix(turn[i - 1], turn[j], (k - i + 1) / (j - i + 1))), (climb[k] = mix(climb[i - 1], climb[j], (k - i + 1) / (j - i + 1)));
    i = j;
  }
  const G = gauss(turn, 0.055), C = gauss(climb, 0.055);
  const icons = (T) => {
    const o = [];
    for (const r of rides) {
      const k = (r.first ? ss(r.a - 0.02, r.a + 0.1, T) : ss(r.a - 0.07, r.a + 0.07, T)) * (r.last ? 1 - ss(r.b + 0.12, r.b + 0.3, T) : 1 - ss(r.b - 0.07, r.b + 0.07, T));
      if (k > 0) o.push([r.type, k]);
    }
    return o;
  };
  icons.ahead = (T, p, d) => {
    const z = cl(T / DT, 0, n - 1.001), i = Math.floor(z), t = mix(G[i], G[i + 1], z - i), c = mix(C[i], C[i + 1], z - i), [e, o, u] = frame(p);
    return p.map((v, k) => v + d * (Math.cos(c) * (Math.cos(t) * e[k] + Math.sin(t) * o[k]) + Math.sin(c) * u[k]));
  };
  return { icons, rides };
}

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const frame = (p) => {
  const u = unit(p), e = unit([-u[1], u[0], 0]);
  return [e, [-u[2] * e[1], u[2] * e[0], u[0] * e[1] - u[1] * e[0]], u];
};

function camera({ mv, items, intro, total, vertical, index, main }) {
  const n = Math.ceil(total / DT) + 1, X = [0, 1, 2].map(() => new Float64Array(n)), rng = new Float64Array(n), head = new Array(n).fill(null), MIN = vertical ? 190 : 175, end = items.at(-1).t1;
  for (const o of items) {
    if (o.k !== "local") continue;
    let far = 0;
    const w = unit(vec(o.p));
    for (const m of o.list) if (m.type !== "fly") for (const p of [m.pts[0], m.pts[m.pts.length >> 1], m.pts.at(-1)]) far = Math.max(far, Math.min(400, gcd(p, o.p)));
    o.c = w;
    o.r = Math.max(MIN, far * 2.9);
  }
  const sum = [0, 0, 0];
  for (const m of mv) for (const p of [m.pts[0], m.pts.at(-1)]) unit(vec(p)).forEach((v, k) => (sum[k] += v * Math.sqrt(m.km)));
  let mid = geo(unit(sum));
  mid = [mid[0], cl(mid[1], -38, 38)];
  let reach = 0;
  for (const s of main) reach = Math.max(reach, gcd(mid, s.p));
  const endR = cl(reach * 3.1, 900, vertical ? 21500 : 19500), spin = reach > 5200 ? 70 : reach > 2500 ? 14 : 3;
  const first = items[0].p, start = [first[0] + 55, cl(first[1] * 0.5, -25, 25)];
  let it = 0;
  for (let i = 0; i < n; i++) {
    const T = Math.min(i * DT, total);
    let c, r;
    if (T < intro) {
      const u = T / intro, e = ss(0.05, 1, u);
      c = slerp(unit(vec(start)), unit(vec(first)), e);
      r = Math.exp(mix(Math.log(FAR), Math.log(MIN), ss(0.12, 1, u)));
    } else if (T >= end) {
      const u = (T - end) / (total - end), e = ss(0, 0.45, u), g = [mid[0] - spin * 0.4 + spin * u, mid[1]];
      c = slerp(unit(vec(items.at(-1).p)), unit(vec(g)), e);
      r = Math.exp(mix(Math.log(MIN), Math.log(endR), e));
    } else {
      while (it < items.length - 1 && T >= items[it].t1) it++;
      const o = items[it];
      const m = mv[Math.max(0, index(T))], p = at(m, m.e(T))[1], away = o.k === "local" && R * Math.acos(cl(dot3(unit(p), o.c), -1, 1)) > Math.min(300, o.r * 0.4);
      if (o.k === "leg" || away) {
        head[i] = p;
        c = unit(p);
        r = MIN;
      } else {
        c = o.c || unit(vec(o.p));
        r = o.r || MIN;
      }
    }
    for (let k = 0; k < 3; k++) X[k][i] = c[k];
    rng[i] = Math.log(r);
  }
  const sm = cl(total * 0.009, 0.24, 0.42), G = X.map((a) => gauss(a, sm)), need = new Float64Array(n), w = Math.round(0.05 / DT);
  const arc = (i, j) => {
    const a = unit([G[0][i], G[1][i], G[2][i]]), b = unit([G[0][j], G[1][j], G[2][j]]);
    return R * 2 * Math.asin(Math.min(1, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2));
  };
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - w), b = Math.min(n - 1, i + w), T = i * DT, v = T < intro || T > end ? 0 : arc(a, b) / ((b - a) * DT);
    let h = 0;
    if (head[i]) {
      const c = unit([G[0][i], G[1][i], G[2][i]]);
      h = Math.hypot(head[i][0] - c[0] * R, head[i][1] - c[1] * R, head[i][2] - c[2] * R);
    }
    need[i] = Math.max(rng[i], Math.log(Math.max(1, Math.min(FAR * 0.62, v * 1.5))), Math.log(Math.max(1, Math.min(FAR * 0.7, h * 3.4))));
  }
  const L = gauss(wide(need, 0.14), sm);
  return (T) => {
    const z = cl(T / DT, 0, n - 1.001), i = Math.floor(z), f = z - i, g = (a) => mix(a[i], a[i + 1], f), r = Math.exp(g(L));
    return { c: unit([g(G[0]), g(G[1]), g(G[2])]), r, pitch: 46 * (1 - ss(Math.log(260), Math.log(3800), Math.log(r))), turn: 7 * Math.sin(T * 0.32) * (1 - ss(300, 3000, r)) };
  };
}
