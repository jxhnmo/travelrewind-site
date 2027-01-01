import { gcd } from "./parse.js?v=b72bc7f9";

const text = (v, a, n) => {
  let s = "";
  for (let i = 0; i < n && a + i < v.byteLength; i++) s += String.fromCharCode(v.getUint8(a + i));
  return s;
};

function tiff(v, base) {
  const order = text(v, base, 2), le = order === "II";
  if (!le && order !== "MM") return null;
  const u16 = (o) => v.getUint16(base + o, le), u32 = (o) => v.getUint32(base + o, le);
  if (u16(2) !== 42) return null;
  const size = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  const dir = (at) => {
    const o = new Map();
    for (let i = 0, n = u16(at); i < n; i++) {
      const e = at + 2 + i * 12, type = u16(e + 2), many = u32(e + 4), bytes = (size[type] || 1) * many;
      o.set(u16(e), { type, many, at: bytes > 4 ? u32(e + 8) : e + 8 });
    }
    return o;
  };
  const str = (e) => e && text(v, base + e.at, Math.min(e.many, 64)).replace(/\0.*$/s, "").trim();
  const main = dir(u32(4)), sub = (tag) => {
    const e = main.get(tag);
    try {
      return e ? dir(u32(e.at)) : new Map();
    } catch {
      return new Map();
    }
  };
  const exif = sub(0x8769), gps = sub(0x8825);
  const angle = (e, ref, minus) => {
    if (!e || e.many < 3) return NaN;
    const r = (i) => {
      const d = u32(e.at + i * 8 + 4);
      return d ? u32(e.at + i * 8) / d : i ? 0 : NaN;
    };
    return (r(0) + r(1) / 60 + r(2) / 3600) * (str(ref)?.toUpperCase() === minus ? -1 : 1);
  };
  const lat = angle(gps.get(2), gps.get(1), "S"), lon = angle(gps.get(4), gps.get(3), "W");
  const p = Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon) ? [lon, lat] : null;
  const m = (str(exif.get(0x9003)) || str(exif.get(0x9004)) || str(main.get(0x0132)) || "").match(/^(\d{4}):(\d\d):(\d\d)[ T](\d\d):(\d\d):(\d\d)/);
  let t = NaN;
  if (m) {
    const zone = (str(exif.get(0x9011)) || str(exif.get(0x9010)) || "").match(/^[+-]\d\d:\d\d$/)?.[0] || "";
    t = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${zone}`);
  }
  return { p, t };
}

function jpeg(v) {
  let i = 2;
  while (i + 4 <= v.byteLength) {
    if (v.getUint8(i) !== 0xff) return null;
    const k = v.getUint8(i + 1);
    if (k === 0xff) {
      i++;
      continue;
    }
    if (k === 0xda || k === 0xd9) return null;
    const n = v.getUint16(i + 2);
    if (k === 0xe1 && text(v, i + 4, 6) === "Exif\0\0") return tiff(v, i + 10);
    i += 2 + n;
  }
  return null;
}

function* boxes(v, a, b) {
  while (a + 8 <= b) {
    let n = v.getUint32(a), head = 8;
    if (n === 1) (n = v.getUint32(a + 8) * 2 ** 32 + v.getUint32(a + 12)), (head = 16);
    if (n === 0) n = b - a;
    if (n < head) return;
    yield { type: text(v, a + 4, 4), a: a + head, b: a + n, end: Math.min(b, a + n) };
    a += n;
  }
}

async function heic(v, file) {
  const meta = [...boxes(v, 0, v.byteLength)].find((x) => x.type === "meta");
  if (!meta) return null;
  const kids = [...boxes(v, meta.a + 4, meta.end)], info = kids.find((x) => x.type === "iinf"), loc = kids.find((x) => x.type === "iloc");
  if (!info || !loc) return null;
  let id = null;
  for (const x of boxes(v, info.a + (v.getUint8(info.a) ? 8 : 6), info.end)) {
    const ver = v.getUint8(x.a), wide = ver >= 3;
    if (x.type === "infe" && ver >= 2 && text(v, x.a + (wide ? 10 : 8), 4) === "Exif") id = wide ? v.getUint32(x.a + 4) : v.getUint16(x.a + 4);
  }
  if (id == null) return null;
  const ver = v.getUint8(loc.a), s1 = v.getUint8(loc.a + 4), s2 = v.getUint8(loc.a + 5), os = s1 >> 4, ls = s1 & 15, bs = s2 >> 4, is = ver ? s2 & 15 : 0;
  let o = loc.a + 6;
  const take = (n) => {
    let r = 0;
    for (let i = 0; i < n; i++) r = r * 256 + v.getUint8(o++);
    return r;
  };
  const count = take(ver < 2 ? 2 : 4);
  for (let i = 0; i < count; i++) {
    const item = take(ver < 2 ? 2 : 4), how = ver ? take(2) & 15 : 0;
    o += 2;
    const from = take(bs), parts = take(2), list = [];
    for (let j = 0; j < parts; j++) {
      o += is;
      const at = take(os);
      list.push([from + at, take(ls)]);
    }
    if (item !== id) continue;
    if (how || !list.length) return null;
    const [at, n] = list[0], d = new DataView(await file.slice(at, at + Math.min(n, 262144)).arrayBuffer());
    return tiff(d, 4 + d.getUint32(0));
  }
  return null;
}

export async function stamp(file) {
  try {
    const v = new DataView(await file.slice(0, 262144).arrayBuffer());
    if (v.byteLength < 12) return null;
    if (v.getUint16(0) === 0xffd8) return jpeg(v);
    return text(v, 4, 4) === "ftyp" ? await heic(v, file) : null;
  } catch {
    return null;
  }
}

export async function readPhotos(files, tell = () => {}) {
  const list = [], all = files.length;
  let next = 0, done = 0, undated = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < all) {
      const s = await stamp(files[next++]);
      if (s?.p) {
        if (s.t > 7.9e11 && s.t < Date.now() + 1728e5) list.push({ t: s.t, p: s.p });
        else undated++;
      }
      tell(++done / all);
    }
  }));
  return { list: list.sort((a, b) => a.t - b.t), undated, all };
}

const HOUR = 36e5, NEAR = 25;

function areas(list) {
  const cells = new Map();
  for (const q of list) {
    const y = Math.round(q.p[1] * 20), x = Math.round(q.p[0] * 20 * Math.cos((y / 20) * Math.PI / 180)), k = x + "," + y, c = cells.get(k);
    c ? c.push(q) : cells.set(k, [q]);
  }
  const out = [];
  for (const c of [...cells.values()].sort((a, b) => b.length - a.length)) {
    let best = null, far = NEAR;
    for (const o of out) {
      const d = gcd(o.p, c[0].p);
      if (d < far) (far = d), (best = o);
    }
    if (!best) out.push((best = { p: c[c.length >> 1].p }));
    for (const q of c) q.area = best;
  }
}

function visits(list) {
  const o = [];
  for (const q of list) {
    const c = o.at(-1);
    if (c?.area === q.area) {
      c.b = q.t;
      c.n += q.n || 1;
      for (const i of q.items || [q]) c.items.push(i);
      c.end = q.end || q.p;
      c.lo = q.lo ?? q.t;
      c.rough ||= q.rough;
    } else o.push({ area: q.area, a: q.a ?? q.t, b: q.b ?? q.t, t: q.b ?? q.t, n: q.n || 1, items: q.items ? [...q.items] : [q], p: q.p, end: q.end || q.p, hi: q.hi ?? q.t, lo: q.lo ?? q.t, rough: q.rough });
    o.at(-1).t = o.at(-1).b;
  }
  return o;
}

const tooFast = (p, q, ms) => {
  const d = gcd(p, q);
  return d > 60 && d / Math.max(ms, 6e4) > (d < 400 ? 250 : 1100) / HOUR;
};

const sentByFriend = (v, d, busy) => busy && d > 400 && v.n < 5 && v.b - v.a < 6 * HOUR;

function steady(list, busy) {
  for (;;) {
    let worst = -1;
    list.forEach((v, i) => {
      const a = list[i - 1], b = list[i + 1];
      if (!a || !b) return;
      const d = Math.min(gcd(a.area.p, v.area.p), gcd(v.area.p, b.area.p));
      if (d < 60 || gcd(a.area.p, b.area.p) > d * 0.5 || v.n > Math.max(a.n, b.n)) return;
      const odd = sentByFriend(v, d, busy) || tooFast(a.end, v.p, v.hi - a.lo) || tooFast(v.end, b.p, b.hi - v.lo) || ((v.rough || a.rough || b.rough) && v.n < 3 && a.n + b.n >= v.n * 6);
      if (odd && (worst < 0 || v.n < list[worst].n)) worst = i;
    });
    if (worst < 0) return list;
    list.splice(worst, 1);
    list = visits(list);
  }
}

const blur = (p) => {
  const s = 0.015, lat = Math.round(p[1] / s) * s, w = s / Math.max(0.1, Math.cos((lat * Math.PI) / 180));
  return [Math.max(-180, Math.min(180, Math.round(p[0] / w) * w)), lat];
};

const plans = new WeakMap();
function plan(list) {
  if (!plans.has(list)) {
    areas(list);
    const raw = visits(list), good = steady([...raw], list.length >= 500), sure = new Set(good.flatMap((v) => v.items));
    plans.set(list, [...good.map((v) => ({ v, auto: false })), ...raw.filter((v) => !sure.has(v.items[0])).map((v) => ({ v, auto: true }))].sort((a, b) => a.v.a - b.v.a));
  }
  return plans.get(list);
}

export function photoMoves(list, from, to, privacy, { change = {}, extra = [] } = {}) {
  const at = (a) => (privacy && !a.own ? blur(a.p) : a.p), mv = [], fixed = [];
  const fix = (area, a, b, n) => (a = Math.max(a, from)) <= (b = Math.min(b, to - 1)) && fixed.push({ area, a, b, t: b, n, items: [], p: area.p, hi: a + 12 * HOUR, lo: b - 12 * HOUR });
  const rows = plan(list).map(({ v, auto }, id) => {
    const c = change[id] || {}, moved = c.a != null;
    return { id, v, auto, moved, on: c.on ?? !auto, a: moved ? c.a : v.a, b: moved ? c.b : v.b };
  });
  for (const r of rows) if (r.on && r.moved) fix(r.v.area, r.a, r.b, r.v.n);
  for (const { p, a, b } of extra) fix({ p, own: true }, a, b, 1);
  const use = rows.filter((r) => r.on && !r.moved).flatMap((r) => r.v.items).filter((q) => q.t >= from && q.t < to && !fixed.some((f) => q.t > f.a && q.t < f.b));
  const stops = visits([...use, ...fixed].sort((x, y) => (x.a ?? x.t) - (y.a ?? y.t)));
  stops.forEach((v, i) => stops[i + 1] && (v.b = Math.min(v.b, stops[i + 1].a)));
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1], b = stops[i], D = gcd(a.area.p, b.area.p), gap = Math.max(b.hi - a.lo, 6e4);
    const type = D > 3000 || (D > 1000 && (D * HOUR) / gap > 250) ? "fly" : "move";
    mv.push({ a: Math.max(a.b, b.a - (type === "fly" ? D / 800 + 1 : D / 80) * HOUR), b: b.a, type, km: D, pts: [at(a.area), at(b.area)] });
  }
  return { mv, places: true, rows: rows.filter((r) => r.b >= from && r.a < to).map(({ id, v, auto, moved, on, a, b }) => ({ id, p: at(v.area), n: v.n, auto, moved, on, a, b })) };
}

export function photoMonths(list) {
  const n = {};
  for (const q of list) {
    const d = new Date(q.t), k = d.getFullYear() * 12 + d.getMonth();
    n[k] = (n[k] || 0) + 1;
  }
  return n;
}

const WEEK = 7 * 864e5;
export function readPlaces(text) {
  const list = [], had = new Set(), dated = new Set(), num = (v) => parseFloat(v.replace(",", "."));
  let undated = 0;
  const parts = String(text).split(/^#week\s*$/m).slice(1), starts = parts.map((w) => Date.parse(w.trim().split(/\s/)[0]));
  for (const [n, week] of parts.entries()) {
    const long = starts[n + 1] - starts[n], span = long > 0 && long < WEEK ? long : WEEK;
    const [head, ...rest] = week.split(/^#(?=(?:dates|lat|lon)\s*$)/m), part = {};
    for (const r of rest) {
      const [name, ...lines] = r.split(/\r?\n/);
      if (!lines.at(-1)) lines.pop();
      part[name.trim()] = lines.map((l) => l.trim());
    }
    const start = Date.parse(head.trim()), dates = (part.dates || []).filter(Boolean);
    let { lat = [], lon = [] } = part;
    const padded = (v) => v.length >= dates.length && v.slice(dates.length).every((l) => !l);
    if (padded(lat) && padded(lon)) (lat = lat.slice(0, dates.length)), (lon = lon.slice(0, dates.length));
    else (lat = lat.filter(Boolean)), (lon = lon.filter(Boolean));
    for (const d of dates) dated.add(d);
    undated += Math.max(0, lat.length - dates.length);
    if (lat.length !== lon.length) continue;
    const times = dates.map((d) => Date.parse(d)), spare = times.length - lat.length, known = spare >= 0 && times.every((t, i) => t >= (times[i - 1] ?? 0));
    lat.forEach((v, i) => {
      const lo = known ? times[i] : start, hi = known ? times[i + spare] : start + span, p = [num(lon[i]), num(v)];
      const t = known ? times[i + Math.round(lat.length > 1 ? (spare * i) / (lat.length - 1) : spare / 2)] : start + (span * (i + 0.5)) / lat.length;
      if (t > 7.9e11 && t < Date.now() + 1728e5 && Math.abs(p[1]) <= 90 && Math.abs(p[0]) <= 180 && (p[0] || p[1]) && !had.has(`${t}|${p}`)) {
        had.add(`${t}|${p}`);
        list.push({ t, p, lo, hi, rough: hi - lo > 12 * HOUR });
      }
    });
  }
  return { list: list.sort((a, b) => a.t - b.t), undated: 0, all: Math.max(list.length, dated.size + undated) };
}
