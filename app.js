import { MAP, MARK, CREDIT, SHORTCUT } from "./config.js?v=b72bc7f9";
import { Tiles, Globe } from "./globe.js?v=b72bc7f9";
import { build, cityFinder } from "./story.js?v=b72bc7f9";
import { placeSearch, part } from "./search.js?v=b72bc7f9";
import { painter } from "./draw.js?v=b72bc7f9";
import { make, codec } from "./export.js?v=b72bc7f9";
import { gcd } from "./parse.js?v=b72bc7f9";
import { count, start } from "./count.js?v=b72bc7f9";
import { grab } from "./net.js?v=b72bc7f9";

const $ = (id) => document.getElementById(id);
const phone = matchMedia("(pointer:coarse)").matches;
const tiles = new Tiles(MAP);
const opt = { mark: MARK, credit: CREDIT, small: phone };
const worker = new Worker("worker.js?v=b72bc7f9", { type: "module" });
const calls = new Map();
worker.onmessage = ({ data }) => {
  const c = calls.get(data.id);
  if (data.part != null) return c?.[2]?.(data.part);
  calls.delete(data.id);
  data.error ? c?.[1](new Error(data.error)) : c?.[0](data);
};
worker.onerror = () => {
  for (const c of calls.values()) c[1](new Error("This file is too big for this browser to read. Try it on a computer."));
  calls.clear();
};
let seq = 0;
const ask = (m, tell) => new Promise((a, b) => {
  calls.set(++seq, [a, b, tell]);
  worker.postMessage({ ...m, id: seq });
});

let finder, story, art, globe, source = null, playing = !matchMedia("(prefers-reduced-motion:reduce)").matches, T = 0, last = 0, busy = false, links = [], video = null, redo = 0, halt = false, cancel = () => {};

const DAY = 864e5;
function trip(stops, from, to) {
  const n = stops.length - 1, mv = [];
  for (let i = 0; i < n; i++) {
    const a = stops[i], b = stops[i + 1], D = gcd(a.p, b.p), type = b.by || (D > 600 ? "fly" : "drive"), t = from + ((to - from) * (i + 0.6)) / (n + 0.4), h = Math.max(0.5, D / (type === "fly" ? 800 : 90)) * 36e5;
    const side = i % 2 ? 1 : -1, bend = type === "fly" ? [] : [0.2, 0.4, 0.6, 0.8].map((f) => {
      const w = Math.sin(Math.PI * f) * 0.06 * side + Math.sin(f * 17 + i) * 0.012;
      return [a.p[0] + (b.p[0] - a.p[0]) * f - (b.p[1] - a.p[1]) * w, a.p[1] + (b.p[1] - a.p[1]) * f + (b.p[0] - a.p[0]) * w];
    });
    mv.push({ a: t, b: t + h, type, km: type === "fly" ? D : D * 1.08, pts: [a.p, ...bend, b.p] });
  }
  return mv;
}
const YEAR = new Date().getMonth() < 2 ? new Date().getFullYear() - 1 : new Date().getFullYear();
const EXAMPLE = [[-0.128, 51.507], [2.352, 48.857, "train"], [4.835, 45.764, "train"], [7.262, 43.71, "drive"], [12.496, 41.903, "fly"], [14.268, 40.852, "train"], [31.236, 30.044, "fly"], [139.692, 35.69, "fly"], [135.502, 34.694, "train"], [-0.128, 51.507, "fly"]].map((q) => ({ p: [q[0], q[1]], by: q[2] }));

const pick = (n) => document.querySelector(`input[name=${n}]:checked`).value;
const size = () => {
  const s = pick("shape"), q = +pick("q");
  return s === "tall" ? [q, (q * 16) / 9] : s === "wide" ? [(q * 16) / 9, q] : [q, q];
};

function show(id) {
  for (const k of ["start", "edit", "work", "done"]) $(k).hidden = k !== id;
  document.body.dataset.step = id;
  $("result").hidden = id !== "done";
  $("view").hidden = id === "done";
  $("play").hidden = $("seek").hidden = id === "done" || id === "work";
  if (id === "start") $("seek").hidden = true;
  $("tag").hidden = !!source || id === "done";
}
function oops(e) {
  $("error").textContent = e?.message || String(e);
  $("error").hidden = false;
}
const clear = () => ($("error").hidden = true);

let names = null, turn = 0, search = null;
const towns = new Map();
async function places() {
  for (let n = 0; ; n++) {
    try {
      const r = await grab("cities.json");
      if (!r.ok) throw new Error(r.status);
      const db = JSON.parse(await r.body.text());
      search = placeSearch(db);
      return cityFinder(db);
    } catch {
      if (n === 3) throw new Error("The place names couldn't load. Check your connection and try again.");
      await new Promise((r) => setTimeout(r, 500 * 2 ** n));
    }
  }
}
const load = () => (names ??= places().then((f) => (finder = f), (e) => {
  names = null;
  throw e;
}));

async function rebuild() {
  if (!finder) await load();
  const mine = ++turn;
  const [w, h] = size(), k = 540 / Math.min(w, h), cv = $("view");
  let mv, from, to, places = false, rows = [], named = finder, area;
  if (!source) {
    from = +new Date(YEAR, 0, 1);
    to = +new Date(YEAR + 1, 0, 1);
    mv = trip(EXAMPLE, from, to);
  } else if (source.cities) ({ mv, from, to } = { mv: trip(source.cities, +new Date(YEAR, 0, 1), +new Date(YEAR + 1, 0, 1)), from: +new Date(YEAR, 0, 1), to: +new Date(YEAR + 1, 0, 1) }, area = 0.5, named = { near: (p) => source.cities.find((c) => gcd(c.p, p) < 0.5) });
  else {
    from = +$("from").value;
    const d = new Date(+$("to").value);
    to = Math.min(+new Date(d.getFullYear(), d.getMonth() + 1, 1), Date.now());
    if (to <= from) throw new Error("The end month is before the start month.");
    ({ mv, places, rows = [] } = await ask({ from, to, privacy: $("hide").checked, ...picks() }));
    if (mine !== turn) return;
  }
  drawSpots(rows, from, to);
  if (places) named = { near: (p) => extra.find((q) => q.on && gcd(q.p, p) < 0.01) || finder.near(p) };
  const s = build({ mv, title: $("title").value.trim() || `My ${new Date(from).getFullYear()}`, seconds: +pick("len"), vertical: h > w, names: named, from, to, km: pick("unit") === "km", places, area });
  story = s;
  if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k) || !globe) {
    cv.width = Math.round(w * k);
    cv.height = Math.round(h * k);
    const g = globe?.cv || document.createElement("canvas");
    g.width = cv.width;
    g.height = cv.height;
    globe ??= new Globe(g, tiles, phone ? 200 : 380);
    $("screen").style.setProperty("--ar", `${w}/${h}`);
    $("screen").classList.toggle("flat", w >= h);
  }
  art = painter(cv, globe, story, opt);
  const n = (v) => Math.round(story.unit ? v : v * 0.621371).toLocaleString("en-US");
  const c = story.lands.length, spots = `${story.stops} ${story.stops === 1 ? "place" : "places"}`;
  $("unitRow").hidden = !!places;
  const longer = +pick("len") < 60;
  $("fits").hidden = story.shown >= story.every;
  $("fits").textContent = `Stops at ${story.shown} of ${story.every} main places. ${longer ? "A longer video shows more." : source?.cities ? "" : "Pick fewer months to see more."}`.trim();
  $("summary").textContent = `${places ? `${spots}${c > 1 ? ` in ${c} countries` : ""}` : `${n(story.km)} ${story.unit ? "km" : "miles"} across ${spots}`}.${source?.note || ""}`;
  window.story = story;
}

let change = {}, extra = [], filter = "all", kept = new Set(), editing = null, latest = null;
const picks = () => ({ change, extra: extra.filter((q) => q.on).map(({ p, a, b }) => ({ p, a, b })) });
const noon = (v) => {
  const [y, m, d] = v.split("-");
  return Math.min(+new Date(y, m - 1, d, 12), Date.now() - 1);
};
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
async function alter(apply, undo) {
  apply();
  await refresh();
  if (!$("make").disabled) return true;
  undo();
  await refresh();
  oops(new Error("A video needs at least two places that aren't next to each other."));
}
function datePair(a, b) {
  const [from, to] = [latest.from, latest.to].map((t, i) => day(t - i)), one = el("input", { type: "date", value: a, min: from, max: to, required: true }), two = el("input", { type: "date", value: b, min: a || from, max: to, required: true }), note = el("p", { className: "note", hidden: true });
  note.setAttribute("role", "status");
  const say = (v) => new Date(v + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const check = () => {
    const wrong = [one, two].some((x) => x.value && (x.value < from || x.value > to)), back = one.value && two.value && two.value < one.value;
    note.hidden = !wrong && !back;
    note.textContent = wrong ? `Pick dates from ${say(from)} to ${say(to)}.` : back ? "The last day is before the first day." : "";
    return !!one.value && !!two.value && !wrong && !back;
  };
  one.addEventListener("change", () => {
    if (one.value && (!two.value || two.value < one.value)) two.value = one.value;
    two.min = one.value || from;
    one.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return { one, two, check, box: el("div", {}, el("div", { className: "pair" }, el("label", { className: "field" }, "First day", one), el("label", { className: "field" }, "Last day", two)), note) };
}
function drawSpots(rows, from, to) {
  latest = { rows, from, to };
  const many = new Date(from).getFullYear() !== new Date(to - 1).getFullYear(), F = { month: "short", day: "numeric", ...(many && { year: "numeric" }) }, show = (t) => new Date(t).toLocaleDateString("en-US", F);
  const list = [
    ...rows.map((q) => ({ ...q, ...(finder.near(q.p) || { name: "Unnamed place", region: q.p.map((v) => v.toFixed(1)).reverse().join(", ") }), p: q.p, key: `photo ${q.id}` })),
    ...extra.filter((q) => q.b >= from && q.a < to).map((q) => ({ ...q, key: `added ${q.id}`, own: q })),
  ].sort((x, y) => x.a - y.a);
  const box = $("spotList"), top = box.scrollTop, held = document.activeElement?.dataset?.key, ons = list.filter((q) => q.on).length;
  $("spots").hidden = !list.length;
  for (const [id, n] of [["seeAll", list.length], ["seeOn", ons], ["seeOff", list.length - ons]]) $(id).textContent = n;
  const visible = list.filter((q) => filter === "all" || q.on === (filter === "on") || kept.has(q.key));
  kept = new Set(filter === "all" ? [] : visible.map((q) => q.key));
  box.replaceChildren(...visible.map((q) => {
    const dates = show(q.a) === show(q.b) ? show(q.a) : `${show(q.a)} to ${show(q.b)}`, why = q.auto && !q.on ? "Off because it may be someone else's photo or a wrong location." : "";
    const small = el("small", {}, `${q.region} · ${q.own ? "added by you" : `${q.n} photo${s(q.n)}`}`), flip = el("input", { type: "checkbox", checked: q.on });
    const when = el("button", { type: "button", className: "link", textContent: dates });
    flip.setAttribute("role", "switch");
    flip.setAttribute("aria-label", `${q.name}, ${dates}`);
    flip.dataset.key = q.key;
    when.dataset.key = `${q.key} dates`;
    when.setAttribute("aria-label", `Change dates for ${q.name}, ${dates}`);
    when.setAttribute("aria-expanded", editing === q.key);
    const set = (v) => {
      if (q.own) Object.assign(q.own, v);
      else change = { ...change, [q.id]: { ...change[q.id], ...v } };
    };
    flip.onchange = () => alter(() => set({ on: flip.checked }), () => set({ on: q.on }));
    when.onclick = () => {
      editing = editing === q.key ? null : q.key;
      redraw();
    };
    const li = el("li", {}, el("div", { className: "row" }, el("label", {}, el("span", {}, q.name, small, ...(why ? [el("small", {}, why)] : [])), flip), when));
    if (editing === q.key) {
      const d = datePair(day(Math.max(q.a, from)), day(Math.min(q.b, to - 1))), save = el("button", { type: "button", className: "main", textContent: "Save dates" }), old = { on: q.on, a: q.own || q.moved ? q.a : null, b: q.own || q.moved ? q.b : null };
      const go = (v) => {
        editing = null;
        alter(() => set(v), () => set(old));
      };
      d.box.addEventListener("input", () => (save.disabled = !d.check()));
      save.onclick = () => d.check() && go({ on: true, a: noon(d.one.value), b: noon(d.two.value) });
      const other = q.own ? el("button", { type: "button", className: "plain", textContent: "Delete this place" }) : q.moved ? el("button", { type: "button", className: "plain", textContent: "Use the photo dates" }) : null;
      if (other) other.onclick = () => {
        if (!q.own) return go({ a: null, b: null });
        const before = extra;
        editing = null;
        alter(() => (extra = extra.filter((x) => x !== q.own)), () => (extra = before));
      };
      li.append(el("div", { className: "edit" }, d.box, save, ...(other ? [other] : [])));
    }
    return li;
  }));
  if (!visible.length) box.append(el("li", { className: "note none", textContent: filter === "off" ? "Nothing is switched off." : "Nothing is switched on." }));
  box.scrollTop = top;
  if (held) [...box.querySelectorAll("[data-key]")].find((x) => x.dataset.key === held)?.focus({ preventScroll: true });
}
const redraw = () => latest && drawSpots(latest.rows, latest.from, latest.to);
for (const x of document.querySelectorAll("input[name=see]")) x.onchange = () => {
  filter = x.value;
  kept = new Set();
  redraw();
  $("spotList").scrollTop = 0;
};
const day = (t) => {
  const d = new Date(t), two = (v) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};

let queued = false;
async function refresh(reset) {
  if (queued) return;
  queued = true;
  await new Promise((r) => setTimeout(r, 60));
  queued = false;
  try {
    clear();
    await rebuild();
    if (!story) return;
    if (reset) T = 0;
    T = Math.min(T, story.total - 0.01);
    $("make").disabled = false;
  } catch (e) {
    $("make").disabled = true;
    oops(e);
  }
}

function loop(now) {
  requestAnimationFrame(loop);
  const d = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!art || busy || document.hidden || $("view").hidden) return;
  if (playing) {
    T += d;
    if (T >= story.total) T = 0;
    $("seek").value = (T / story.total) * 1000;
  }
  for (const a of [0, 0.35, 0.8]) globe.ready(art.view(Math.min(story.total, T + a)), 256).catch(oops);
  art.paint(T, 256);
}

function setPlay(v) {
  playing = v;
  $("play").textContent = v ? "Pause" : "Play";
  $("play").setAttribute("aria-label", v ? "Pause" : "Play");
}
$("play").onclick = () => setPlay(!playing);
$("seek").oninput = (e) => {
  if (!story) return;
  setPlay(false);
  T = (e.target.value / 1000) * story.total;
};

const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
const s = (n) => (n === 1 ? "" : "s");
function missing(r) {
  if (r.undated) return "Those photos have a location but no date, so they can't be put in order.";
  const none = r.all === 1 ? "That photo came without a location." : `None of those ${r.all} photos came with a location.`;
  return apple ? `${none} Choose them again, and tap Options in the photo picker and turn on Location first. Screenshots and photos saved from chats don't have one.`
    : `${none} Use the original photos. Screenshots and photos saved from chats don't have one, and some Android phones remove it, so try a computer.`;
}

async function open(f) {
  if (!f) return;
  const pasted = typeof f === "string", photos = pasted || Array.isArray(f);
  clear();
  forget();
  $("workTitle").textContent = photos ? "Reading your photos" : "Reading your Timeline";
  $("workText").textContent = photos ? "Looking for where and when each one was taken." : "Big files can take a few seconds.";
  $("bar").removeAttribute("value");
  $("stop").hidden = true;
  show("work");
  try {
    const got = await ask(pasted ? { places: f } : photos ? { photos: f } : { file: f }, (part) => ($("bar").value = part)), { months } = got;
    if (photos && !got.used) throw new Error(pasted ? "That doesn't have any places in it. Run the shortcut again, then paste." : missing(got));
    $("bar").removeAttribute("value");
    const keys = Object.keys(months).map(Number).sort((a, b) => a - b);
    const F = new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }), at = (k) => new Date(Math.floor(k / 12), k % 12, 1), year = {};
    for (const k of keys) year[Math.floor(k / 12)] = (year[Math.floor(k / 12)] || 0) + months[k];
    const y = year[YEAR] ? YEAR : Math.floor(keys.at(-1) / 12), all = [];
    for (let k = keys[0]; k <= keys.at(-1); k++) all.push(k);
    for (const id of ["from", "to"]) $(id).replaceChildren(...all.map((k) => new Option(F.format(at(k)), +at(k))));
    const yr = all.filter((k) => Math.floor(k / 12) === y);
    $("from").value = +at(yr[0]);
    $("to").value = +at(yr.at(-1));
    const left = got.all - got.used;
    source = photos ? { photos: true, note: ` From ${got.used} photo${s(got.used)}${left ? `, ${left} had no location or date` : ""}.${got.rough > got.used / 2 ? " Dates are approximate." : ""}` } : { file: true };
    $("hideText").firstChild.data = photos ? "Hide exact spots" : "Hide my exact home";
    $("hideNote").textContent = photos ? "Moves every place by up to about a kilometre." : "Moves home by about a kilometre and removes routes close to it.";
    if (!finder) {
      $("workTitle").textContent = "Loading place names";
      $("workText").textContent = "Your internet is slow, so this can take a moment.";
    }
    $("title").value = `My ${y}`;
    $("dates").hidden = $("hideRow").hidden = false;
    try {
      await rebuild();
    } catch (e) {
      if (!photos) throw e;
      $("from").value = +at(keys[0]);
      $("to").value = +at(keys.at(-1));
      await rebuild().catch(() => {
        throw new Error("Those photos are all from one place. Pick photos from at least two places.");
      });
    }
    T = 0;
    setPlay(true);
    $("make").disabled = false;
    show("edit");
    count(pasted ? "places_added" : photos ? "photos_added" : "file_added");
  } catch (e) {
    count(pasted ? "places_failed" : photos ? "photos_failed" : "file_failed");
    source = null;
    show("start");
    oops(e);
    $("error").scrollIntoView({ block: "center" });
  }
  $("file").value = $("photos").value = "";
}
$("file").onchange = (e) => open(e.target.files[0]);
$("photos").onchange = (e) => e.target.files.length && open([...e.target.files]);
const ways = [...document.querySelectorAll(".way")], way = (id) => {
  for (const w of ways) w.open = w.id === id;
  $(id).scrollIntoView({ block: "nearest" });
};
for (const w of ways) w.addEventListener("toggle", () => w.open && ways.forEach((o) => o !== w && (o.open = false)));
$("toPhotos").onclick = () => way("byPhotos");
const device = apple ? "apple" : /Android/.test(navigator.userAgent) ? "android" : "computer";
for (const e of document.querySelectorAll("[data-for]")) e.hidden = device !== "computer" && e.dataset.for !== device;
$(apple ? "photoOther" : "photoApple").hidden = true;
const shortcuts = apple || /Mac/.test(navigator.platform);
$("viaShortcut").hidden = !shortcuts || !SHORTCUT;
$("byHand").open = $("viaShortcut").hidden;
if (SHORTCUT) $("getShortcut").href = SHORTCUT;
$("getShortcut").onclick = () => count("shortcut_opened");
$("paste").onclick = async () => {
  clear();
  let text = "";
  try {
    text = await navigator.clipboard.readText();
  } catch {
    return oops(new Error("The paste didn't go through. Tap Paste my places again, then tap the Paste bubble."));
  }
  await open(text || " ");
  if (source) navigator.clipboard.writeText("").catch(() => {});
};
const ready = (on) => {
  $("fromShortcut").hidden = $("other").hidden = !on;
  $("ways").hidden = on;
  if (on) $("fromShortcut").scrollIntoView({ block: "center" });
};
$("ran").onclick = () => ready(true);
$("other").onclick = () => {
  clear();
  ready(false);
};
const arrive = () => {
  if (location.hash !== "#places") return;
  if (!$("edit").hidden) $("again").click();
  if ($("start").hidden) return;
  ready(true);
};
addEventListener("hashchange", arrive);
arrive();
for (const n of ["dragover", "dragleave", "drop"])
  addEventListener(n, (e) => {
    e.preventDefault();
    $("ways").classList.toggle("over", n === "dragover");
    if (n === "drop" && !$("start").hidden) {
      const list = [...e.dataTransfer.files], pics = list.filter((f) => /^image\//.test(f.type) || /\.hei[cf]$/i.test(f.name));
      open(pics.length ? pics : list[0]);
    }
  });

const chosen = [];
function drawStops() {
  $("stops").replaceChildren(...chosen.map((c, i) => {
    const li = document.createElement("li"), d = document.createElement("div"), s = document.createElement("span"), x = document.createElement("button");
    s.textContent = c.name;
    d.append(s);
    if (i) {
      const m = document.createElement("select");
      m.setAttribute("aria-label", `How you got to ${c.name}`);
      for (const [v, t] of [["fly", "Flight"], ["drive", "Drive"], ["train", "Train"], ["boat", "Boat"]]) m.append(new Option(t, v));
      c.by ||= gcd(chosen[i - 1].p, c.p) > 600 ? "fly" : "drive";
      m.value = c.by;
      m.onchange = () => (c.by = m.value);
      d.append(m);
    }
    x.type = "button";
    x.textContent = "×";
    x.setAttribute("aria-label", `Remove ${c.name}`);
    x.onclick = () => {
      chosen.splice(i, 1);
      drawStops();
    };
    d.append(x);
    li.append(d);
    return li;
  }));
  $("useCities").disabled = chosen.length < 2;
  $("city").placeholder = chosen.length ? "Where next?" : "Start with home";
}
function combo(input, box, none, take) {
  let hits = [], sel = 0;
  const draw = () => {
    box.replaceChildren(...hits.map((h, i) => {
      const li = document.createElement("li"), s = document.createElement("small");
      li.role = "option";
      li.setAttribute("aria-selected", i === sel);
      s.textContent = " " + h.region;
      li.append(h.name, s);
      li.onpointerdown = (e) => {
        e.preventDefault();
        pick(i);
      };
      return li;
    }));
    input.setAttribute("aria-expanded", hits.length > 0);
  };
  const shut = () => {
    hits = [];
    draw();
  };
  const pick = (i) => {
    const h = hits[i];
    if (!h || take(h) === false) return;
    shut();
    none.hidden = true;
  };
  const look = () => {
    const q = input.value.trim();
    hits = (q && search?.search(q)) || [];
    sel = 0;
    draw();
    none.hidden = hits.length > 0 || q.length < 3;
    const got = towns.get(part(q));
    none.textContent = got === "ready" ? "No match. Check the spelling or try a bigger place nearby." : got === "failed" ? "No match. Smaller towns couldn't load, so check your connection and type again." : "Looking for smaller towns...";
  };
  input.oninput = () => {
    const k = part(input.value);
    if (k[1] !== "_" || input.value.trim().length > 1) moreTowns(k);
    look();
  };
  input.onblur = shut;
  input.onkeydown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      sel = Math.max(0, Math.min(hits.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1)));
      draw();
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(sel);
    } else if (e.key === "Escape") shut();
  };
  return { input, look, clear: () => ((input.value = ""), (none.hidden = true), shut()) };
}
const city = combo($("city"), $("hits"), $("nohit"), (h) => {
  if (chosen.length && gcd(chosen.at(-1).p, h.p) < 1) return false;
  chosen.push({ ...h });
  $("city").value = "";
  drawStops();
});
let found = null, made = 0;
const spot = combo($("spot"), $("spotHits"), $("spotNone"), (h) => {
  found = h;
  $("spot").value = h.name;
  canAdd();
});
let days = null;
const canAdd = () => {
  const ok = days?.check();
  $("addSpot").disabled = !found || !ok;
};
const pickDays = () => {
  days = latest && datePair(days?.one.value || "", days?.two.value || "");
  $("addDates").replaceChildren(...(days ? [days.box] : []));
  canAdd();
};
const blank = () => {
  found = days = null;
  spot.clear();
  pickDays();
};
const forget = () => {
  change = {};
  extra = [];
  filter = "all";
  kept = new Set();
  editing = latest = null;
  document.querySelector("input[name=see][value=all]").checked = true;
  $("spots").open = $("addOne").open = false;
  blank();
};
$("spots").addEventListener("change", (e) => e.stopPropagation());
$("spots").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.target.tagName !== "INPUT") return;
  e.preventDefault();
  if (e.target.type === "date") e.target.closest(".edit, #addOne").querySelector(".main").click();
});
$("spot").addEventListener("input", () => {
  found = null;
  canAdd();
});
$("addDates").addEventListener("input", canAdd);
$("addSpot").onclick = async () => {
  const id = ++made;
  extra.push({ ...found, id, on: true, a: noon(days.one.value), b: noon(days.two.value) });
  $("addOne").open = false;
  blank();
  if (filter === "off") (filter = "all"), (document.querySelector("input[name=see][value=all]").checked = true);
  await refresh();
  const row = $("spotList").querySelector(`[data-key="added ${id}"]`)?.closest("li");
  if (row) $("spotList").scrollTop += row.getBoundingClientRect().top - $("spotList").getBoundingClientRect().top - 60;
};
$("addOne").addEventListener("toggle", () => {
  if (!$("addOne").open) return;
  pickDays();
});
async function moreTowns(k) {
  if (towns.has(k) && towns.get(k) !== "failed") return;
  towns.set(k, "loading");
  for (let n = 0; towns.get(k) === "loading"; n++)
    try {
      await load();
      const r = await grab(`towns/${k}.txt`);
      if (!r.ok && r.status !== 404) throw new Error(r.status);
      if (r.ok) search.more(await r.body.text());
      towns.set(k, "ready");
    } catch {
      if (n) towns.set(k, "failed");
    }
  for (const c of [city, spot]) if (document.activeElement === c.input && part(c.input.value) === k) c.look();
}
$("useCities").onclick = async () => {
  source = { cities: chosen.map((c) => ({ ...c })) };
  $("title").value = `My ${YEAR}`;
  $("dates").hidden = $("hideRow").hidden = true;
  await refresh(true);
  setPlay(true);
  show("edit");
  count("cities_added", { cities: chosen.length });
};

$("edit").onchange = () => refresh();
$("title").oninput = () => refresh();
$("title").onkeydown = (e) => {
  if (e.key !== "Enter" || e.isComposing) return;
  e.preventDefault();
  $("title").blur();
};
$("again").onclick = () => {
  source = null;
  forget();
  clear();
  $("title").value = "";
  refresh(true);
  show("start");
};

const asFile = () => new File([video], "travel-rewind.mp4", { type: "video/mp4" });
const fresh = () => {
  const u = URL.createObjectURL(asFile());
  links.push(u);
  return u;
};
$("edit").onsubmit = async (e) => {
  e.preventDefault();
  if (busy || !story) return;
  clear();
  busy = true;
  halt = false;
  $("workTitle").textContent = "Making your video";
  $("workText").textContent = "Loading the map. Keep this page open.";
  $("bar").value = 0;
  $("stop").hidden = false;
  show("work");
  let lock = null;
  const about = { seconds: story.total, shape: pick("shape"), quality: pick("q"), from: source?.cities ? "cities" : source?.photos ? "photos" : "timeline" };
  count("video_started", about);
  try {
    lock = await navigator.wakeLock?.request("screen").catch(() => null);
    const [w, h] = size(), fps = phone ? 30 : 60, t0 = performance.now();
    let v0 = 0, got = 0, drawn = 0;
    const r = await make({
      story, tiles, width: w, height: h, fps, opt,
      stop: () => halt,
      cancelled: new Promise((r) => (cancel = r)),
      progress: (k, p, e) => {
        if (k === "again") {
          v0 = drawn = 0;
          $("workText").textContent = "This device stopped partway, so it's trying again. Keep this page open.";
          count("video_retried", { ...about, error_type: e?.name || "unknown" });
          return;
        }
        if (k === "map") got = p;
        else drawn = p;
        $("bar").value = got * 0.25 + drawn * 0.75;
        if (k === "video") {
          v0 ||= performance.now();
          const s = p > 0.04 ? Math.ceil((((performance.now() - v0) / p) * (1 - p)) / 1000) : 0;
          $("workText").textContent = s ? `About ${s < 90 ? s + " seconds" : Math.round(s / 60) + " minutes"} left. Keep this page open.` : "Drawing the video. Keep this page open.";
        }
      },
    });
    if (!r) {
      count("video_cancelled", about);
      show("edit");
      return;
    }
    window.lastExport = { ...r, buffer: undefined, size: r.buffer.byteLength, ms: performance.now() - t0 };
    links.splice(0).forEach((u) => URL.revokeObjectURL(u));
    video = r.buffer;
    redo = 0;
    $("result").src = $("save").href = fresh();
    const can = phone && navigator.canShare?.({ files: [asFile()] });
    $("share").hidden = $("tip").hidden = !can;
    $("save").className = can ? "plain" : "main";
    $("save").textContent = can ? "Save to Files instead" : "Download";
    $("doneText").textContent = `${story.total} seconds, ${Math.max(1, Math.round(r.buffer.byteLength / 1e6))} MB. Add your music when you post it.`;
    show("done");
    count("video_finished", { ...about, took_seconds: Math.round(window.lastExport.ms / 1000) });
    $("result").play().catch(() => {});
  } catch (err) {
    count("video_failed", { ...about, error_type: err?.name || "unknown" });
    show("edit");
    oops(err);
  } finally {
    busy = false;
    lock?.release?.();
  }
};
$("stop").onclick = () => {
  halt = true;
  cancel();
};
$("back").onclick = () => show("edit");
$("share").onclick = () => {
  clear();
  $("result").pause();
  navigator.share({ files: [asFile()] }).then(() => count("video_shared"), (e) => {
    if (e.name === "AbortError" || e.name === "InvalidStateError") return;
    count("video_share_failed", { error_type: e.name });
    oops(new Error(`Sharing didn't work (${e.name}). Try again, or tap Save to Files instead. If you opened this page inside Instagram or another app, open it in Safari or Chrome first.`));
  });
};
$("save").addEventListener("click", () => {
  clear();
  $("result").pause();
  $("save").href = fresh();
  count("video_saved");
});
$("result").onerror = () => {
  if (!video || $("done").hidden || redo++ > 2) return;
  $("result").src = fresh();
};

try {
  await document.fonts.load("700 40px Geist").catch(() => {});
  if (phone) document.querySelector("input[name=q][value='720']").checked = true;
  await rebuild();
  if (!source && !$("start").hidden) {
    setPlay(playing);
    if (!playing) T = story.total - 1.2;
    show("start");
  }
  codec(720, 1280, 30).then((c) => c || oops("This browser can play the preview but can't save videos. Use Safari on iOS 16.4 or later, or Chrome."));
} catch (e) {
  if (!$("start").hidden) oops(e);
}
start();
requestAnimationFrame(loop);
