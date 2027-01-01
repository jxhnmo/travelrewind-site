import { R } from "./parse.js?v=22efefe3";
import { at, cl, mix, ss, vec } from "./story.js?v=22efefe3";

const GOLD = "#ffc83d";
const FONT = "Geist,-apple-system,Segoe UI,sans-serif";
const MI = 0.621371;
export const NAMES = { drive: "Driving", fly: "Flying", train: "Train", walk: "Walking", bike: "Cycling", boat: "Boat" };
const LONG = new Intl.DateTimeFormat("en", { month: "short" });
const ARROW = { plane: [[20, 0], [15, -3], [6, -3], [-5, -18], [-10, -18], [-4, -3], [-12, -2.6], [-16, -8], [-19, -8], [-17, 0], [-19, 8], [-16, 8], [-12, 2.6], [-4, 3], [-10, 18], [-5, 18], [6, 3], [15, 3]] };

export function painter(canvas, globe, story, opt) {
  const x = canvas.getContext("2d", { alpha: false }), W = canvas.width, H = canvas.height, V = H > W, U = Math.min(W, H) / 1080, PAD = (V ? 68 : 84) * U;
  const dist = (km) => Math.round(story.unit ? km : km * MI).toLocaleString("en-US"), un = story.unit ? "km" : "mi";
  const pins = story.places, tally = (list, one, many, T = Infinity) => {
    const n = list.reduce((a, q) => a + (q.t <= T), 0);
    return [n, n === 1 ? one : many];
  };
  let view = null;
  const pj = (p) => globe.project(view, p);

  const text = (s, X, Y, size, wt, col, al = "left", max = 0) => {
    x.font = `${wt} ${size * U}px ${FONT}`;
    if (max) {
      const w = x.measureText(s).width;
      if (w > max) x.font = `${wt} ${(size * U * max) / w}px ${FONT}`;
    }
    x.textAlign = al;
    x.shadowColor = "rgba(0,0,0,.6)";
    x.shadowBlur = 14 * U;
    x.fillStyle = col;
    x.fillText(s, X, Y);
    x.shadowBlur = 0;
  };
  const near = (m, r) => m.type === "fly" || r > 2500 || Math.hypot(m.mid[0] - view.eye[0], m.mid[1] - view.eye[1], m.mid[2] - view.eye[2]) < r * 4 + m.rad;
  const trail = (list, lod) => {
    x.beginPath();
    for (const m of list) {
      let on = false;
      for (const v of m.lod[lod]) {
        const p = pj(v);
        if (!p) {
          on = false;
          continue;
        }
        on ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]);
        on = true;
      }
    }
  };
  const part = (m, e) => {
    x.beginPath();
    let on = false;
    const n = e >= 1 ? m.v.length : at(m, e)[0], put = (v) => {
      const p = pj(v);
      if (p) on ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]);
      on = !!p;
      return p;
    };
    for (let i = 0; i < n; i++) put(m.v[i]);
    return e < 1 ? put(at(m, e)[1]) : null;
  };
  const dot = (p, r, fill) => {
    x.beginPath();
    x.arc(p[0], p[1], r + 2.6 * U, 0, 7);
    x.fillStyle = "rgba(10,16,28,.75)";
    x.fill();
    x.beginPath();
    x.arc(p[0], p[1], r, 0, 7);
    x.fillStyle = fill;
    x.fill();
  };
  const heading = (T, p, h, r) => {
    const q = pj(story.icons.ahead(T, p, r * 0.02));
    return q ? Math.atan2(q[1] - h[1], q[0] - h[0]) : 0;
  };
  const box = (X, Y, w, h, r, c) => {
    x.beginPath();
    x.roundRect(X, Y, w, h, r);
    x.fillStyle = c;
    x.fill();
  };
  const place = (p, a, k, f) => {
    x.save();
    x.translate(p[0], p[1]);
    x.rotate(a);
    x.scale(k * U, k * U);
    x.shadowColor = "rgba(0,0,0,.65)";
    x.shadowBlur = 10 * U;
    f();
    x.restore();
  };
  const plane = (p, a) => place(p, a, 1.75, () => {
    x.fillStyle = "#fff";
    x.beginPath();
    ARROW.plane.forEach(([X, Y], i) => (i ? x.lineTo(X, Y) : x.moveTo(X, Y)));
    x.fill();
  });
  const car = (p, a) => place(p, a, 1.55, () => {
    for (const X of [-12, 6]) for (const Y of [-10.2, 7.2]) box(X, Y, 7, 3, 1.2, "#10151f");
    box(-19, -9, 38, 18, 6.5, "#fff");
    x.shadowBlur = 0;
    x.fillStyle = "#1d2736";
    x.beginPath();
    x.moveTo(8.5, -6.6);
    x.quadraticCurveTo(11, 0, 8.5, 6.6);
    x.lineTo(3, 5.2);
    x.lineTo(3, -5.2);
    x.fill();
    x.beginPath();
    x.moveTo(-13.5, -6);
    x.quadraticCurveTo(-15, 0, -13.5, 6);
    x.lineTo(-9.5, 5);
    x.lineTo(-9.5, -5);
    x.fill();
    box(-8, -7.4, 9.5, 1.6, 0.8, "#1d2736");
    box(-8, 5.8, 9.5, 1.6, 0.8, "#1d2736");
    for (const Y of [-7, 3.6]) box(16.2, Y, 2.2, 3.4, 1, GOLD);
    for (const Y of [-7, 3.8]) box(-18.6, Y, 1.8, 3.2, 0.8, "#e5483a");
  });
  const boat = (p, a) => place(p, a, 1.5, () => {
    x.fillStyle = "#fff";
    x.beginPath();
    x.moveTo(24, 0);
    x.quadraticCurveTo(12, -10, -18, -8);
    x.lineTo(-18, 8);
    x.quadraticCurveTo(12, 10, 24, 0);
    x.fill();
    x.shadowBlur = 0;
    box(-12, -5, 18, 10, 2, "#2f7fe0");
  });
  const train = (ci, e, h, ang) => {
    const G = 1.35 * U, step = 4 * G, NB = 34, CL = 34;
    const walk = (dir, n) => {
      const o = [];
      let a = h, need = step, c = ci, m = story.mv[c], i = at(m, e)[0] - (dir < 0 ? 1 : 0);
      for (; o.length < n; i += dir) {
        if (i < 0 || i >= m.v.length) {
          const z = story.mv[c + dir];
          if (!z || Math.abs(dir < 0 ? m.s0 - z.s1 : z.s0 - m.s1) > 0.5 || z.type !== "train") break;
          c += dir;
          m = z;
          i = dir < 0 ? m.v.length - 1 : 0;
        }
        const b = pj(m.v[i]);
        if (!b) break;
        let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        while (d >= need && o.length < n) {
          a = [mix(a[0], b[0], need / d), mix(a[1], b[1], need / d)];
          o.push(a);
          d -= need;
          need = step;
        }
        need -= d;
        a = b;
      }
      return o;
    };
    const B = walk(-1, NB), F = walk(1, 10), len = (B.length * step) / G;
    const grow = (q, n, s) => {
      const l = q.length > 8 ? [q.at(-1), q.at(-8)] : null, d = l ? Math.atan2(l[0][1] - l[1][1], l[0][0] - l[1][0]) : ang + (s < 0 ? Math.PI : 0);
      let p = q.at(-1) || h;
      while (q.length < n) q.push((p = [p[0] + Math.cos(d) * step, p[1] + Math.sin(d) * step]));
    };
    grow(B, NB, -1);
    grow(F, 10, 1);
    const L = [...F.reverse(), h, ...B], S = L.map((_, i) => {
      let X = 0, Y = 0, w = 0;
      for (let j = Math.max(0, i - 10); j <= Math.min(L.length - 1, i + 10); j++) {
        const g = Math.exp(-0.5 * ((j - i) / 3.6) ** 2);
        X += g * L[j][0];
        Y += g * L[j][1];
        w += g;
      }
      return [X / w, Y / w];
    }).slice(10);
    const P = (d) => {
      const z = cl((d * G) / step, 0, S.length - 1.001), i = Math.floor(z);
      return [mix(S[i][0], S[i + 1][0], z - i), mix(S[i][1], S[i + 1][1], z - i)];
    };
    const base = x.globalAlpha;
    for (let k = 2; k >= 0; k--) {
      const al = k ? cl((len - (k + 0.35) * CL) / (CL * 0.4)) : 1;
      if (!al) continue;
      const a = P(k * CL + 1), b = P(k * CL + CL - 3);
      x.globalAlpha = base * al;
      place([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], Math.atan2(a[1] - b[1], a[0] - b[0]), 1.35, () => {
        if (k < 2) box(-20, -3.5, 6, 7, 1, "#10151f");
        box(-16, -7.5, 32, 15, k === 0 ? [2.5, 11, 11, 2.5] : k === 2 ? [11, 2.5, 2.5, 11] : 2.5, "#fff");
        x.shadowBlur = 0;
        const l = k === 2 ? -9 : -14, w = (k === 0 ? 8 : 14) - l;
        box(l, -6.6, w, 1.7, 0.8, "#2f7fe0");
        box(l, 4.9, w, 1.7, 0.8, "#2f7fe0");
        for (let X = k === 2 ? -8 : -11; X < (k === 0 ? 3 : 11); X += 7.5) box(X, -2.2, 4.6, 4.4, 1, "#b9c4d2");
        if (k === 0) box(7, -4, 5, 8, 2.5, "#1d2736");
      });
    }
    x.globalAlpha = base;
  };

  const span = story.to - story.from, marks = [];
  {
    const d = new Date(story.from), list = [];
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    while (+d < story.to) {
      list.push(new Date(d));
      d.setMonth(d.getMonth() + 1);
    }
    const every = Math.ceil(list.length / 12);
    list.forEach((m, i) => i % every === 0 && marks.push([LONG.format(m), Math.max(0, (+m - story.from) / span)]));
  }

  function overlay(T, cam, blank) {
    const { mv } = story, ci = story.index(T), cur = mv[ci], ce = ci < 0 ? 0 : cur.e(T), r = cam.r;
    const g = x.createLinearGradient(0, H * 0.55, 0, H);
    g.addColorStop(0, "rgba(4,8,16,0)");
    g.addColorStop(1, "rgba(4,8,16,.66)");
    x.fillStyle = g;
    x.fillRect(0, H * 0.55, W, H * 0.45);
    const end = ss(story.outroAt, story.outroAt + 1.2, T), lod = r < 420 ? 0 : r < 2600 ? 1 : 2, old = [], hot = [];
    for (let i = 0; i <= ci; i++) {
      const m = mv[i];
      if (!near(m, r)) continue;
      const age = T - m.s1;
      age > 0.45 ? old.push(m) : hot.push([m, i, age]);
    }
    x.lineJoin = x.lineCap = "round";
    const fat = 1 + 0.5 * end;
    trail(old, lod);
    x.strokeStyle = "rgba(0,0,0,.35)";
    x.lineWidth = 4.4 * U * fat;
    x.stroke();
    x.strokeStyle = "rgba(255,212,110,.9)";
    x.lineWidth = 2.4 * U * fat;
    x.stroke();
    for (const [m, i, age] of hot) {
      const e = i === ci ? ce : 1, k = age <= 0 ? 1 : 1 - age / 0.45;
      part(m, e);
      x.strokeStyle = `rgba(255,170,30,${0.3 * k})`;
      x.lineWidth = 14 * U;
      x.stroke();
      x.strokeStyle = "rgba(0,0,0,.28)";
      x.lineWidth = (3.6 + 2.6 * k) * U;
      x.stroke();
      x.strokeStyle = GOLD;
      x.lineWidth = (2.4 + 2.6 * k) * U;
      x.stroke();
    }
    for (const p of pins) {
      if (p.t > T) continue;
      const q = pj(p.v);
      if (!q) continue;
      const z = cl((T - p.t) / 0.8);
      if (z < 1) {
        x.beginPath();
        x.arc(q[0], q[1], (12 + 46 * z) * U, 0, 7);
        x.strokeStyle = `rgba(255,200,61,${0.95 * (1 - z)})`;
        x.lineWidth = 4 * U;
        x.stroke();
      }
      dot(q, 6 * U * ss(0, 0.2, T - p.t), "#fff");
    }
    if (story.counts && !end) {
      const used = [[0, 0, W, 330 * U], [0, H - (V ? 660 : 290) * U, W, H]];
      for (const p of [...pins].reverse()) {
        const age = T - p.t, q = age > 0 && age < 1.6 && !story.labels.some((l) => l.name === p.name && l.region === p.region) && pj(p.v);
        if (!q) continue;
        x.font = `600 ${30 * U}px ${FONT}`;
        const w = x.measureText(p.name).width, left = q[0] + w + 40 * U > W, X = left ? q[0] - w - 18 * U : q[0] + 18 * U, b = [X, q[1] - 18 * U, X + w, q[1] + 18 * U];
        if (b[0] < 10 || used.some((c) => b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1])) continue;
        used.push(b);
        x.globalAlpha = ss(0, 0.2, age) * (1 - ss(1.2, 1.6, age));
        text(p.name, X, q[1] + 10 * U, 30, 600, "#fff");
      }
      x.globalAlpha = 1;
    }
    const p = ci < 0 ? story.mv[0].v[0] : at(cur, ce)[1], h = pj(p), a = h && heading(T, p, h, r);
    for (const [type, k] of h ? story.icons(T) : []) {
      x.save();
      x.globalAlpha = k;
      if (type === "fly") plane(h, a);
      else if (type === "drive") car(h, a);
      else if (type === "train") train(Math.max(0, ci), ce, h, a);
      else if (type === "boat") boat(h, a);
      else dot(h, 9 * U, GOLD);
      x.restore();
    }
    if (end > 0.35) {
      const al = ss(0.35, 1, end), used = [[0, 0, W, 330 * U], [0, H - (V ? 640 : 190) * U, W, H]];
      x.globalAlpha = al;
      for (const p of pins) {
        const q = pj(p.v);
        if (!q) continue;
        x.font = `600 ${24 * U}px ${FONT}`;
        const w = x.measureText(p.name).width, b = [q[0] + 13 * U, q[1] - 15 * U, q[0] + w + 18 * U, q[1] + 15 * U];
        if (b[2] > W - 20 || b[0] < 10 || used.some((c) => b[0] < c[2] && b[2] > c[0] && b[1] < c[3] + 6 && b[3] > c[1] - 6)) continue;
        used.push(b);
        text(p.name, b[0], q[1] + 8 * U, 24, 600, "#fff");
      }
      x.globalAlpha = 1;
    }
    const live = ss(story.intro * 0.75, story.intro + 0.1, T), low = V ? 520 : 118, base = H - low * U, bar = base + (V ? 98 : 58) * U;
    if (live > 0 && end < 1) {
      x.globalAlpha = live * (1 - end);
      const km = ci < 0 ? 0 : cur.k0 + cur.km * ce, y = (V ? 210 : 96) * U;
      const [n, word] = tally(pins, "place", "places", T), big = story.counts ? String(n) : dist(km), [c, land] = tally(story.lands, "country", "countries", T);
      text(story.counts ? "Been to" : "Total distance", PAD, y, 32, 600, GOLD);
      text(big, PAD - 3 * U, y + 86 * U, 92, 700, "#fff");
      const w = x.measureText(big).width;
      text(story.counts ? `${word}${c > 1 ? ` in ${c} ${land}` : ""}` : un, PAD + w + 12 * U, y + 86 * U, 42, 600, "rgba(255,255,255,.88)");
      const day = ci < 0 ? story.from : mix(cur.a, cur.b, ce), f = cl((day - story.from) / span), X1 = W - PAD * (V ? 1.9 : 1), L = X1 - PAD;
      x.fillStyle = "rgba(255,255,255,.28)";
      x.fillRect(PAD, bar, L, 2.5 * U);
      x.fillStyle = GOLD;
      x.fillRect(PAD, bar - U, L * f, 4 * U);
      x.beginPath();
      x.arc(PAD + L * f, bar + U, 8 * U, 0, 7);
      x.fill();
      marks.forEach(([n, p], i) => {
        const on = f >= p && (i === marks.length - 1 || f < marks[i + 1][1]);
        text(n, PAD + L * p, bar + 36 * U, 20, on ? 700 : 500, on ? "#fff" : "rgba(255,255,255,.6)");
      });
      x.globalAlpha = 1;
      for (const l of story.labels) {
        if (T < l.a || T > l.b) continue;
        const d = l.b - l.a, al = ss(l.a, l.a + Math.min(0.22, d * 0.25), T) * (1 - ss(l.b - Math.min(0.18, d * 0.2), l.b, T));
        x.globalAlpha = al;
        const dy = (1 - ss(l.a, l.a + Math.min(0.35, d * 0.4), T)) * 18 * U;
        text(l.name, PAD - 3 * U, base - 34 * U + dy, V ? 92 : 84, 700, "#fff", "left", W - PAD * 2);
        text(l.region, PAD, base + 16 * U + dy, 33, 500, "rgba(255,255,255,.88)", "left", W - PAD * 2);
      }
      x.globalAlpha = 1;
    }
    const open = (1 - ss(story.intro * 0.62, story.intro * 0.95, T)) * ss(0, 0.25, T);
    if (open > 0) {
      x.globalAlpha = open;
      text(story.title, W / 2, H * (V ? 0.2 : 0.17), 104, 700, "#fff", "center", W - PAD * 2);
      x.globalAlpha = 1;
    }
    const fin = ss(story.outroAt + 0.7, story.outroAt + 1.5, T);
    if (fin > 0) {
      x.globalAlpha = fin;
      text(story.title, W / 2, (V ? 240 : 100) * U, 60, 700, "#fff", "center", W - PAD * 2);
      const y = H - (V ? 540 : 118) * U, up = 1 - Math.pow(1 - cl((T - story.outroAt - 0.7) / 1.1), 3), [n, word] = tally(pins, "place", "places"), [c, land] = tally(story.lands, "country", "countries");
      text(story.counts ? `${Math.round(n * up)} ${word}` : `${dist(story.km * up)} ${un}`, W / 2, y, V ? 118 : 96, 700, GOLD, "center", W - PAD * 2);
      const row = story.counts ? (c > 1 ? [`${c} ${land}`] : []) : Object.entries(story.by).sort((a, b) => b[1] - a[1]).filter((q) => q[1] >= 1).slice(0, 4).map(([k, v]) => `${NAMES[k]} ${dist(v)} ${un}`);
      if (V) [row.slice(0, 2), row.slice(2)].forEach((q, i) => q.length && text(q.join("   ·   "), W / 2, y + (58 + i * 44) * U, 29, 500, "rgba(255,255,255,.92)", "center", W - PAD * 2));
      else text(row.join("    ·    "), W / 2, y + 52 * U, 28, 500, "rgba(255,255,255,.92)", "center", W - PAD * 2);
      x.globalAlpha = 1;
    }
    text(opt.mark, PAD, H - (V ? 330 : 22) * U, V ? 23 : 18, 600, "rgba(255,255,255,.75)");
    text(opt.credit, W - PAD, V ? 120 * U : 34 * U, V ? 15 : 14, 400, "rgba(255,255,255,.55)", "right", W - PAD * 2);
    const bl = Math.max(blank ? 0 : 1 - ss(0, 0.2, T), ss(story.total - 0.35, story.total, T) * (blank ? 0 : 1));
    if (bl > 0) {
      x.fillStyle = `rgba(0,0,0,${bl})`;
      x.fillRect(0, 0, W, H);
    }
  }

  const look = (T) => globe.view(story.cam(T), globe.cv.width, globe.cv.height);
  return {
    view: look,
    paint(T, size) {
      const cam = story.cam(T), v = globe.view(cam, globe.cv.width, globe.cv.height), whole = globe.draw(v, size);
      view = { ...v, W, H };
      x.globalAlpha = 1;
      x.imageSmoothingQuality = "high";
      x.drawImage(globe.cv, 0, 0, W, H);
      overlay(T, cam, false);
      return whole;
    },
  };
}
