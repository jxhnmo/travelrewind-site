import { Muxer, ArrayBufferTarget } from "./lib/mp4-muxer.mjs?v=b72bc7f9";
import { Globe } from "./globe.js?v=b72bc7f9";
import { painter } from "./draw.js?v=b72bc7f9";

const CODECS = ["avc1.640033", "avc1.64002a", "avc1.640028", "avc1.4d0028", "avc1.42002a", "avc1.420028"];

export async function codec(w, h, fps) {
  if (!("VideoEncoder" in window)) return null;
  const bitrate = Math.round(w * h * fps * 0.085 + 2.5e6);
  for (const hw of ["prefer-hardware", "no-preference"])
    for (const c of CODECS) {
      const o = { codec: c, width: w, height: h, framerate: fps, bitrate, hardwareAcceleration: hw, avc: { format: "avc" }, latencyMode: "quality" };
      try {
        if ((await VideoEncoder.isConfigSupported(o)).supported) return o;
      } catch {}
    }
  return null;
}

const nap = () => new Promise((r) => {
  const c = new MessageChannel();
  c.port1.onmessage = r;
  c.port2.postMessage(0);
});

export async function prefetch(globe, views, size, progress, stop) {
  const keys = new Set();
  let n = 0;
  for (const v of views) {
    for (const k of globe.need(v, size)) keys.add(k);
    if (++n % 40 === 0) await nap();
  }
  const list = [...keys].filter((k) => !globe.tiles.blobs.has(k) && !globe.tiles.missing.has(k)), total = list.length;
  let done = 0;
  for (let i = 0; i < total && !stop(); i += 600) await Promise.all(list.slice(i, i + 600).map((k) => globe.tiles.get(k).then(() => progress(++done / total))));
  return keys.size;
}

const TRIES = [{ format: "avc" }, { format: "annexb" }, { format: "annexb", latencyMode: "realtime", hardwareAcceleration: "no-preference" }];

export function unpack(data) {
  const n = data.length, at = [];
  for (let i = 0; i + 2 < n; i++) {
    if (data[i + 2] > 1) i += 2;
    else if (!data[i] && !data[i + 1] && data[i + 2] === 1) at.push(i + 3), (i += 2);
  }
  const nals = at.map((a, k) => {
    let z = k + 1 < at.length ? at[k + 1] - 3 : n;
    while (z > a && !data[z - 1]) z--;
    return data.subarray(a, z);
  });
  const kind = (t) => nals.find((u) => (u[0] & 31) === t), sps = kind(7), pps = kind(8), body = nals.filter((u) => ![7, 8, 9].includes(u[0] & 31));
  const out = new Uint8Array(body.reduce((a, u) => a + u.length + 4, 0)), v = new DataView(out.buffer);
  let o = 0;
  for (const u of body) {
    v.setUint32(o, u.length);
    out.set(u, o + 4);
    o += u.length + 4;
  }
  let avcc = null;
  if (sps && pps) {
    const high = [100, 110, 122, 144].includes(sps[1]);
    avcc = new Uint8Array([1, sps[1], sps[2], sps[3], 255, 225, sps.length >> 8, sps.length & 255, ...sps, 1, pps.length >> 8, pps.length & 255, ...pps, ...(high ? [253, 248, 248, 0] : [])]);
  }
  return { out, avcc };
}

const awake = () => new Promise((r) => {
  if (!document.hidden) return r();
  const f = () => {
    if (document.hidden) return;
    document.removeEventListener("visibilitychange", f);
    r();
  };
  document.addEventListener("visibilitychange", f);
});

export async function make(job) {
  job.cancelled ??= new Promise(() => {});
  const cfg = await codec(job.width, job.height, job.fps);
  if (!cfg) throw new Error("This browser can't make videos. On iPhone, update to iOS 16.4 or later; on a computer, use Chrome, Edge or Safari.");
  let last = null;
  for (let n = 0; n < TRIES.length; n++) {
    const { format, ...more } = TRIES[n], use = { ...cfg, ...more, avc: { format } };
    if (n && !(await VideoEncoder.isConfigSupported(use).catch(() => null))?.supported) continue;
    try {
      const r = await attempt(job, use);
      return r && { ...r, tries: n + 1 };
    } catch (e) {
      if (e.map) throw e;
      last = e;
      job.progress("again", n + 1, e);
    }
  }
  throw Object.assign(new Error("This device stopped making the video partway. Close other apps, keep this page open and try again, or pick 720p or a shorter length."), { name: last?.name || "Error", cause: last });
}

async function attempt({ story, tiles, width, height, fps, opt, progress, stop, cancelled }, cfg) {
  const gc = document.createElement("canvas"), cv = document.createElement("canvas");
  gc.width = cv.width = width;
  gc.height = cv.height = height;
  const globe = new Globe(gc, tiles, opt.small ? 260 : 420), art = painter(cv, globe, story, opt), size = 256, N = Math.round(story.total * fps), raw = cfg.avc.format === "annexb";
  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: "avc", width, height, frameRate: fps }, fastStart: "in-memory" });
  let fail = null, out = 0, over = false, told = false, beat = performance.now();
  const broken = (name) => Object.assign(new Error(name), { name });
  const take = (c, m) => {
    beat = performance.now();
    if (over || fail) return;
    try {
      let meta = m, data = new Uint8Array(c.byteLength);
      c.copyTo(data);
      if (raw) {
        const u = unpack(data);
        data = u.out;
        meta = !told && u.avcc ? { decoderConfig: { ...m?.decoderConfig, codec: cfg.codec, codedWidth: width, codedHeight: height, description: u.avcc } } : undefined;
      }
      told ||= !!meta?.decoderConfig?.description;
      if (!told) throw broken("NoDecoderConfig");
      muxer.addVideoChunkRaw(data, c.type, c.timestamp, c.duration ?? Math.round(1e6 / fps), meta);
      out++;
    } catch (e) {
      fail ??= e;
    }
  };
  const enc = new VideoEncoder({ output: take, error: (e) => (fail ??= e) });
  try {
    enc.configure(cfg);
    const views = [];
    for (let i = 0; i < N; i += Math.round(fps / 15)) views.push(art.view((i + 0.5) / fps));
    progress("map", 0);
    const map = prefetch(globe, views, size, (p) => progress("map", p), () => over || stop());
    map.catch((e) => (fail ??= Object.assign(e, { map: true })));
    for (let i = 0; i < N; i++) {
      if (stop()) return null;
      if (opt.small && document.hidden) {
        await awake();
        beat = performance.now();
      }
      if (fail) throw fail;
      const T = (i + 0.5) / fps;
      await Promise.race([cancelled, globe.ready(art.view(T), size).catch((e) => {
        throw fail || e;
      })]);
      if (stop()) return null;
      art.paint(T, size);
      if (globe.gl.isContextLost()) throw broken("ContextLost");
      const f = new VideoFrame(cv, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      enc.encode(f, { keyFrame: i % (fps * 2) === 0 });
      f.close();
      while (enc.encodeQueueSize > 6) {
        if (stop()) return null;
        if (fail) throw fail;
        if (document.hidden) beat = performance.now();
        if (performance.now() - beat > 15000) throw broken("EncoderStalled");
        await new Promise((r) => setTimeout(r, 4));
      }
      if (i % 3 === 0) {
        progress("video", i / N);
        await nap();
      }
    }
    const count = await Promise.race([cancelled, map]);
    if (stop()) return null;
    await Promise.race([cancelled, enc.flush()]);
    if (stop()) return null;
    if (fail) throw fail;
    if (!told || out < N * 0.98) throw broken("FramesMissing");
    muxer.finalize();
    return { buffer: muxer.target.buffer, frames: out, tiles: count, bytes: tiles.bytes, calls: tiles.calls };
  } finally {
    over = true;
    if (enc.state !== "closed") enc.close();
    globe.gl.getExtension("WEBGL_lose_context")?.loseContext();
    gc.width = gc.height = cv.width = cv.height = 0;
  }
}
