import { Muxer, ArrayBufferTarget } from "./lib/mp4-muxer.mjs?v=e89d9596";
import { Globe } from "./globe.js?v=e89d9596";
import { painter } from "./draw.js?v=e89d9596";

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

export async function make({ story, tiles, width, height, fps, opt, progress, stop, wake }) {
  const cfg = await codec(width, height, fps);
  if (!cfg) throw new Error("This browser can't make videos. On iPhone, update to iOS 16.4 or later; on a computer, use Chrome, Edge or Safari.");
  const gc = document.createElement("canvas"), cv = document.createElement("canvas");
  gc.width = cv.width = width;
  gc.height = cv.height = height;
  const globe = new Globe(gc, tiles, opt.small ? 260 : 420), art = painter(cv, globe, story, opt), size = 256, N = Math.round(story.total * fps);
  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: "avc", width, height, frameRate: fps }, fastStart: "in-memory" });
  let fail = null, out = 0, over = false;
  const enc = new VideoEncoder({ output: (c, m) => (out++, muxer.addVideoChunk(c, m)), error: (e) => (fail = e) });
  const drop = () => globe.gl.getExtension("WEBGL_lose_context")?.loseContext();
  try {
    enc.configure(cfg);
    const views = [];
    for (let i = 0; i < N; i += Math.round(fps / 15)) views.push(art.view((i + 0.5) / fps));
    progress("map", 0);
    const map = prefetch(globe, views, size, (p) => progress("map", p), () => over || stop());
    map.catch((e) => (fail ??= e));
    for (let i = 0; i < N; i++) {
      if (stop()) return null;
      if (fail) throw fail;
      const T = (i + 0.5) / fps;
      await globe.ready(art.view(T), size);
      art.paint(T, size);
      const f = new VideoFrame(cv, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      enc.encode(f, { keyFrame: i % (fps * 2) === 0 });
      f.close();
      while (enc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4));
      if (i % 3 === 0) {
        progress("video", i / N);
        await nap();
      }
    }
    const count = await map;
    await enc.flush();
    if (fail) throw fail;
    muxer.finalize();
    return { blob: new Blob([muxer.target.buffer], { type: "video/mp4" }), frames: out, tiles: count, bytes: tiles.bytes, calls: tiles.calls };
  } finally {
    over = true;
    if (enc.state !== "closed") enc.close();
    drop();
    wake?.();
  }
}
