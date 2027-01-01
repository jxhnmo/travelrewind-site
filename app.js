import { MAP, MARK, CREDIT, SHORTCUT } from "./config.js?v=22efefe3";
import { Tiles, Globe } from "./globe.js?v=22efefe3";
import { build, cityFinder } from "./story.js?v=22efefe3";
import { placeSearch } from "./search.js?v=22efefe3";
import { painter } from "./draw.js?v=22efefe3";
import { make, codec } from "./export.js?v=22efefe3";
import { gcd } from "./parse.js?v=22efefe3";
import { count, start } from "./count.js?v=22efefe3";

const $ = (id) => document.getElementById(id);
const phone = matchMedia("(pointer:coarse)").matches;
const tiles = new Tiles(MAP);
const opt = { mark: MARK, credit: CREDIT, small: phone };
const worker = new Worker("worker.js?v=22efefe3", { type: "module" });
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

let finder, story, art, globe, source = null, playing = !matchMedia("(prefers-reduced-motion:reduce)").matches, T = 0, last = 0, busy = false, links = [], video = null, redo = 0, halt = false;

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

let names = null, turn = 0, search = null, towns = null;
async function places() {
  for (let n = 0; ; n++) {
    try {
      const r = await fetch("cities.json");
      if (!r.ok) throw new Error(r.status);
      const db = await r.json();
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
  let mv, from, to, places = false, all = [], named = finder, area;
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
    ({ mv, places, all = [] } = await ask({ from, to, privacy: $("hide").checked, ...picks() }));
    if (mine !== turn) return;
  }
  drawSpots(all, from, to);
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

const flips = new Map();
let extra = [];
const picks = () => {
  const f = [...flips.values()], pts = (on) => f.filter((x) => x.on === on).flatMap((x) => x.pts);
  return { skip: pts(false), keep: pts(true), extra: extra.filter((q) => q.on).map(({ p, t }) => ({ p, t })) };
};
const dated = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
function drawSpots(all, from, to) {
  const rows = new Map();
  for (const q of all) {
    const n = finder.near(q.p) || { name: "Unnamed place", region: q.p.map((v) => v.toFixed(1)).reverse().join(", ") }, key = `${n.name}, ${n.region}`, had = rows.get(key);
    if (!had) rows.set(key, { key, name: n.name, region: n.region, n: q.n, t: q.t, on: q.on, auto: q.auto, pts: [q.p] });
    else Object.assign(had, { n: had.n + q.n, on: had.on || q.on, auto: had.auto && q.auto, t: Math.min(had.t, q.t) }).pts.push(q.p);
  }
  const mine = extra.filter((q) => q.t >= from && q.t < to).map((q) => ({ key: `added ${q.id}`, name: q.name, region: q.region, t: q.t, on: q.on, own: q }));
  const list = [...rows.values(), ...mine].sort((a, b) => !!b.auto - !!a.auto || a.t - b.t), held = document.activeElement?.dataset?.key;
  $("spots").hidden = !list.length;
  $("spotCount").textContent = `${list.filter((q) => q.on).length} of ${list.length}`;
  $("when").min = day(from);
  $("when").max = day(to - 1);
  $("spotList").replaceChildren(...list.map((q) => {
    const li = document.createElement("li"), l = document.createElement("label"), name = document.createElement("span"), small = document.createElement("small"), c = document.createElement("input");
    name.textContent = q.name;
    small.textContent = `${q.region} · ${q.own ? `added for ${dated(q.t)}` : `${q.n} photo${s(q.n)}`}${q.auto && !q.on ? ". Off because it may be someone else's photo or a wrong location." : ""}`;
    name.append(small);
    c.type = "checkbox";
    c.setAttribute("role", "switch");
    c.setAttribute("aria-label", q.name);
    c.setAttribute("aria-description", small.textContent);
    c.dataset.key = q.key;
    c.checked = q.on;
    c.onchange = async (e) => {
      e.stopPropagation();
      const set = (on) => {
        if (q.own) return (q.own.on = on);
        for (const [k, f] of flips) if (f.pts.some((a) => q.pts.some((b) => gcd(a, b) < 12))) flips.delete(k);
        flips.set(q.key, { on, pts: q.pts });
      };
      const on = c.checked;
      set(on);
      await refresh();
      if (on || !$("make").disabled) return;
      set(true);
      await refresh();
      oops(new Error("A video needs at least two places that aren't next to each other."));
    };
    l.append(name, c);
    li.append(l);
    return li;
  }));
  if (held) [...$("spotList").querySelectorAll("input")].find((c) => c.dataset.key === held)?.focus({ preventScroll: true });
}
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
  if (location.hash !== "#places" || $("start").hidden) return;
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
    none.textContent = towns === "ready" ? "No match. Check the spelling or try a bigger place nearby." : towns === "failed" ? "No match. Smaller towns couldn't load, so check your connection and type again." : "Loading smaller towns...";
  };
  input.oninput = () => {
    if (towns === "failed") moreTowns();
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
const canAdd = () => {
  const w = $("when"), say = (v) => new Date(v + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }), out = w.value && !w.validity.valid;
  $("addSpot").disabled = !found || !w.value || !!out;
  $("whenNote").hidden = !out;
  $("whenNote").textContent = out ? `Pick a date from ${say(w.min)} to ${say(w.max)}.` : "";
};
const forget = () => {
  flips.clear();
  extra = [];
  found = null;
  spot.clear();
  $("when").value = "";
  canAdd();
  $("spots").open = $("addOne").open = false;
};
$("spots").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.target.tagName !== "INPUT") return;
  e.preventDefault();
  if (e.target === $("when")) $("addSpot").click();
});
$("spot").addEventListener("input", () => {
  found = null;
  canAdd();
});
$("when").oninput = canAdd;
for (const n of ["spot", "when"]) $(n).addEventListener("change", (e) => e.stopPropagation());
$("addSpot").onclick = async () => {
  const [y, m, d] = $("when").value.split("-");
  extra.push({ ...found, id: ++made, on: true, t: Math.min(+new Date(y, m - 1, d, 12), Date.now() - 1) });
  found = null;
  spot.clear();
  $("when").value = "";
  canAdd();
  $("addOne").open = false;
  await refresh();
};
$("addOne").addEventListener("toggle", () => $("addOne").open && moreTowns());
async function moreTowns() {
  if (towns && towns !== "failed") return;
  towns = "loading";
  try {
    await load();
    const r = await fetch("towns.txt");
    if (!r.ok) throw new Error(r.status);
    search.more(await r.text());
    towns = "ready";
  } catch {
    towns = "failed";
  }
  for (const c of [city, spot]) if (document.activeElement === c.input) c.look();
}
$("typed").addEventListener("toggle", () => $("typed").open && moreTowns());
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
$("stop").onclick = () => (halt = true);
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
