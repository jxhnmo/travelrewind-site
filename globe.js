import { R } from "./parse.js?v=b72bc7f9";
import { unit } from "./story.js?v=b72bc7f9";
import { grab } from "./net.js?v=b72bc7f9";

const rad = Math.PI / 180;
const VS = `#version 300 es
in vec3 p;in vec2 t;in vec3 n;uniform mat4 m;uniform vec3 o;out vec2 u;out vec3 N;out vec3 V;
void main(){vec3 q=p+o;V=q;N=n;u=t;gl_Position=m*vec4(q,1.);}`;
const FS = `#version 300 es
precision highp float;in vec2 u;in vec3 N;in vec3 V;uniform sampler2D a,b;uniform vec3 ua,ub;uniform float k,far;out vec4 c;
void main(){vec3 x=texture(a,u*ua.z+ua.xy).rgb,y=texture(b,u*ub.z+ub.xy).rgb;vec3 q=mix(y,x,k);
float d=clamp(dot(normalize(N),-normalize(V)),0.,1.);float rim=pow(1.-d,3.2);
q=mix(q,vec3(.42,.63,.9),rim*mix(.55,.72,far));c=vec4(q,1.);}`;
const SVS = `#version 300 es
in vec2 p;out vec2 u;void main(){u=p;gl_Position=vec4(p,0.,1.);}`;
const SFS = `#version 300 es
precision highp float;in vec2 u;uniform vec3 e,x,y,z;uniform float s;out vec4 c;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){vec3 d=normalize(z+x*u.x+y*u.y);float b=-dot(e,d),g=length(e+d*max(b,0.))-1.;
vec3 k=vec3(.012,.018,.034);vec2 q=vec2(atan(d.y,d.x)*90.,asin(clamp(d.z,-1.,1.))*90.);vec2 i=floor(q);float r=h(i);
float l=length(fract(q)-.5-(vec2(h(i+3.),h(i+7.))-.5)*.6);k+=vec3(.8,.87,1.)*step(.955,r)*smoothstep(.16*s,0.,l)*(r-.94)*9.;
float a=exp(-max(g,0.)*26.)*.85+exp(-max(g,0.)*7.)*.2;c=vec4(mix(k,vec3(.36,.6,.95),clamp(a,0.,1.)*step(0.,b)),1.);}`;

const wait = (t) => new Promise((r) => setTimeout(r, t));
const GAP = 40000, RUN = 1500000;

export class Tiles {
  constructor(cfg) {
    this.cfg = cfg;
    this.blobs = new Map();
    this.missing = new Set();
    this.busy = new Map();
    this.packs = new Map();
    this.queue = [];
    this.bytes = this.calls = 0;
  }

  get(k) {
    if (this.blobs.has(k)) return Promise.resolve(this.blobs.get(k));
    if (this.missing.has(k)) return Promise.resolve(null);
    if (!this.busy.has(k))
      this.busy.set(k, new Promise((done, fail) => {
        if (!this.queue.length) setTimeout(() => this.flush(), 8);
        this.queue.push({ k, done: (b) => (this.keep(k, b), done(b)), fail: (e) => (this.busy.delete(k), fail(e)) });
      }));
    return this.busy.get(k);
  }

  keep(k, b) {
    this.busy.delete(k);
    b ? this.blobs.set(k, b) : this.missing.add(k);
  }

  async ask(url, range) {
    for (let n = 0; ; n++) {
      try {
        const r = await grab(url, range ? { headers: { range: `bytes=${range[0]}-${range[1]}` } } : undefined);
        if (!range && (r.status === 404 || r.status === 204)) return null;
        if (!r.ok || (range && r.status !== 206)) throw new Error(r.status);
        this.calls++;
        const b = await r.body.arrayBuffer();
        this.bytes += b.byteLength;
        return b;
      } catch {
        if (n === 3) throw new Error("The map couldn't load. Check your connection and try again.");
        await wait(400 * 2 ** n);
      }
    }
  }

  flush() {
    const q = this.queue.splice(0), by = new Map();
    for (const o of q) {
      const [z, x, y] = o.k.split("/").map(Number);
      if (!this.cfg.base) {
        this.ask(this.cfg.url.replace("{z}", z).replace("{x}", x).replace("{y}", y)).then((b) => o.done(b?.byteLength ? b : null), o.fail);
        continue;
      }
      const n = z < 7 ? "base" : (x >> (z - 4)) + "-" + (y >> (z - 4));
      o.id = (4 ** z - 1) / 3 + y * 2 ** z + x;
      if (!this.cfg.packs[n]) o.done(null);
      else by.has(n) ? by.get(n).push(o) : by.set(n, [o]);
    }
    for (const [n, list] of by) this.pull(n, list).catch((e) => list.forEach((o) => o.fail(e)));
  }

  index(n) {
    if (!this.packs.has(n)) {
      const c = this.cfg.packs[n], url = `${this.cfg.base}/${n}.bin`;
      const p = this.ask(url, [0, 3 + c * 8]).then((b) => {
        const v = new DataView(b), m = new Map();
        let at = 4 + c * 8;
        for (let i = 0; i < c; i++) {
          const l = v.getUint32(8 + i * 8, true);
          m.set(v.getUint32(4 + i * 8, true), [at, l]);
          at += l;
        }
        return { url, m };
      });
      p.catch(() => this.packs.delete(n));
      this.packs.set(n, p);
    }
    return this.packs.get(n);
  }

  async pull(n, list) {
    const { url, m } = await this.index(n), runs = [];
    for (const o of list) (o.at = m.get(o.id)) || o.done(null);
    for (const o of list.filter((o) => o.at).sort((a, b) => a.at[0] - b.at[0])) {
      const r = runs.at(-1), end = o.at[0] + o.at[1];
      if (r && o.at[0] - r.b < GAP && end - r.a < RUN) (r.b = end), r.list.push(o);
      else runs.push({ a: o.at[0], b: end, list: [o] });
    }
    await Promise.all(runs.map(async (r) => {
      try {
        const b = await this.ask(url, [r.a, r.b - 1]);
        for (const o of r.list) o.done(b.slice(o.at[0] - r.a, o.at[0] - r.a + o.at[1]));
      } catch (e) {
        for (const o of r.list) o.fail(e);
      }
    }));
  }
}

export class Globe {
  constructor(canvas, tiles, cap = 380) {
    this.cv = canvas;
    this.tiles = tiles;
    this.cap = cap;
    const gl = (this.gl = canvas.getContext("webgl2", { alpha: false, antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" }));
    if (!gl) throw new Error("This browser can't draw the 3D map. Try the latest Safari or Chrome.");
    const prog = (v, f) => {
      const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
        const h = gl.createShader(t);
        gl.shaderSource(h, s);
        gl.compileShader(h);
        if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
        gl.attachShader(p, h);
      }
      gl.linkProgram(p);
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const n = gl.getActiveUniform(p, i).name;
        u[n] = gl.getUniformLocation(p, n);
      }
      return { p, u };
    };
    this.ground = prog(VS, FS);
    this.sky = prog(SVS, SFS);
    this.quad = gl.createVertexArray();
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const q = gl.getAttribLocation(this.sky.p, "p");
    gl.enableVertexAttribArray(q);
    gl.vertexAttribPointer(q, 2, gl.FLOAT, false, 0, 0);
    this.mesh = new Map();
    this.tex = new Map();
    this.want = new Map();
    this.aniso = gl.getExtension("EXT_texture_filter_anisotropic");
    this.tick = 0;
    this.blank = this.upload(null);
  }

  view(cam, W, H) {
    const c = cam.c, up0 = [0, 0, 1], east = unit(cross(up0, c)), north = cross(c, east);
    const a = cam.turn * rad, f = [0, 1, 2].map((k) => north[k] * Math.cos(a) + east[k] * Math.sin(a)), p = cam.pitch * rad;
    const dir = [0, 1, 2].map((k) => c[k] * Math.cos(p) - f[k] * Math.sin(p));
    const eye = [0, 1, 2].map((k) => c[k] * R + dir[k] * cam.r);
    const zc = [-dir[0], -dir[1], -dir[2]], up = [0, 1, 2].map((k) => f[k] * Math.cos(p) + c[k] * Math.sin(p)), x = unit(cross(zc, up));
    const t = 0.36, tx = W < H ? t : (t * W) / H, ty = W < H ? (t * H) / W : t;
    const d = Math.hypot(...eye), near = Math.max(1, (d - R) * 0.3), far = d + R;
    return { eye, x, y: up, z: zc, tx, ty, W, H, near, far, d, r: cam.r };
  }

  project(v, p, out) {
    const a = p[0] - v.eye[0], b = p[1] - v.eye[1], c = p[2] - v.eye[2];
    const z = a * v.z[0] + b * v.z[1] + c * v.z[2];
    if (z < 1) return null;
    const l2 = a * a + b * b + c * c, t = -(a * v.eye[0] + b * v.eye[1] + c * v.eye[2]) / l2;
    if (t > 0 && t < 1) {
      const m = v.d * v.d - t * t * l2;
      if (m < (R - 2) * (R - 2)) return null;
    }
    const x = (a * v.x[0] + b * v.x[1] + c * v.x[2]) / (z * v.tx), y = (a * v.y[0] + b * v.y[1] + c * v.y[2]) / (z * v.ty);
    if (Math.abs(x) > 6 || Math.abs(y) > 6) return null;
    return [((x + 1) / 2) * v.W, ((1 - y) / 2) * v.H];
  }

  pick(v, size) {
    const o = [], max = this.tiles.cfg.max, px = v.H / (2 * v.ty), cosH = R / v.d;
    const walk = (z, x, y) => {
      const m = this.geom(z, x, y), dx = m.c[0] - v.eye[0], dy = m.c[1] - v.eye[1], dz = m.c[2] - v.eye[2];
      const dep = dx * v.z[0] + dy * v.z[1] + dz * v.z[2];
      if (dep < -m.r) return;
      const sx = Math.abs(dx * v.x[0] + dy * v.x[1] + dz * v.x[2]), sy = Math.abs(dx * v.y[0] + dy * v.y[1] + dz * v.y[2]);
      if (sx - Math.max(dep, 0) * v.tx > m.r * Math.sqrt(1 + v.tx * v.tx) || sy - Math.max(dep, 0) * v.ty > m.r * Math.sqrt(1 + v.ty * v.ty)) return;
      const cc = (m.c[0] * v.eye[0] + m.c[1] * v.eye[1] + m.c[2] * v.eye[2]) / (Math.hypot(...m.c) * v.d);
      if (z > 1 && Math.acos(Math.min(1, cc)) - m.a > Math.acos(cosH)) return;
      const dist = Math.max(Math.hypot(dx, dy, dz) - m.r * 0.6, v.d - R, 1), lod = Math.log2((m.w * px) / (dist * size));
      if (z < 2 || (lod > 0 && z < max)) {
        for (let i = 0; i < 4; i++) walk(z + 1, x * 2 + (i & 1), y * 2 + (i >> 1));
        return;
      }
      o.push({ k: z + "/" + x + "/" + y, z, x, y, m, f: z >= max && lod > 0 ? 1 : Math.max(0, Math.min(1, lod + 1)) });
    };
    walk(0, 0, 0);
    return o;
  }

  geom(z, x, y) {
    const k = z + "/" + x + "/" + y;
    let m = this.mesh.get(k);
    if (m) return m;
    const N = 2 ** z, lon = (u) => ((x + u) / N) * 360 - 180, lat = (t) => {
      const q = (y + t) / N;
      return q <= 0 ? 90 : q >= 1 ? -90 : Math.atan(Math.sinh(Math.PI * (1 - 2 * q))) / rad;
    };
    const P = (a, b) => {
      const c = Math.cos(b * rad);
      return [R * c * Math.cos(a * rad), R * c * Math.sin(a * rad), R * Math.sin(b * rad)];
    };
    const c = P(lon(0.5), lat(0.5));
    let r = 0;
    for (const [u, t] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5]]) {
      const p = P(lon(u), lat(t));
      r = Math.max(r, Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]));
    }
    const a = P(lon(0.5), lat(0)), b = P(lon(0.5), lat(1));
    m = { c, r, a: 2 * Math.asin(Math.min(1, r / (2 * R))), w: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), P, lon, lat };
    this.mesh.set(k, m);
    return m;
  }

  buffer(t) {
    const m = t.m, gl = this.gl;
    if (m.vao) return m;
    const n = t.z < 3 ? 32 : t.z < 6 ? 16 : 8, d = new Float32Array((n + 1) * (n + 1) * 8);
    let i = 0;
    for (let y = 0; y <= n; y++)
      for (let x = 0; x <= n; x++) {
        const p = m.P(m.lon(x / n), m.lat(y / n));
        d.set([p[0] - m.c[0], p[1] - m.c[1], p[2] - m.c[2], x / n, y / n, p[0] / R, p[1] / R, p[2] / R], i);
        i += 8;
      }
    const q = new Uint16Array(n * n * 6);
    i = 0;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const a = y * (n + 1) + x, b = a + n + 1;
        q.set([a, b, a + 1, a + 1, b, b + 1], i);
        i += 6;
      }
    m.vao = gl.createVertexArray();
    gl.bindVertexArray(m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    [["p", 3, 0], ["t", 2, 12], ["n", 3, 20]].forEach(([k, s, o]) => {
      const l = gl.getAttribLocation(this.ground.p, k);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, s, gl.FLOAT, false, 32, o);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, q, gl.STATIC_DRAW);
    m.n = q.length;
    return m;
  }

  upload(img) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (!img) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([12, 30, 52, 255]));
      return t;
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  }

  fetch(k) {
    if (this.tex.has(k) || this.tiles.missing.has(k)) return null;
    if (this.want.has(k)) return this.want.get(k);
    const p = this.tiles.get(k).then(async (b) => {
      if (!b) return;
      const img = await createImageBitmap(new Blob([b], { type: "image/webp" }));
      this.tex.set(k, { t: this.upload(img), n: this.tick });
      img.close();
    }).finally(() => this.want.delete(k));
    this.want.set(k, p);
    return p;
  }

  need(v, size) {
    const s = new Set(["0/0/0"]);
    for (const t of this.pick(v, size)) {
      s.add(t.k);
      if (t.z) s.add(t.z - 1 + "/" + (t.x >> 1) + "/" + (t.y >> 1));
    }
    return s;
  }

  async ready(v, size) {
    const w = [];
    for (let k of this.need(v, size)) {
      for (;;) {
        const p = this.fetch(k);
        if (p) w.push(p);
        const [z, x, y] = k.split("/").map(Number);
        if (!this.tiles.missing.has(k) || !z) break;
        k = z - 1 + "/" + (x >> 1) + "/" + (y >> 1);
      }
    }
    if (!w.length) return;
    await Promise.all(w);
    for (const k of this.need(v, size)) if (this.tiles.missing.has(k) && !this.find(k)) return this.ready(v, size);
  }

  find(k) {
    let [z, x, y] = k.split("/").map(Number), s = 1, ox = 0, oy = 0;
    for (;;) {
      const t = this.tex.get(z + "/" + x + "/" + y);
      if (t) {
        t.n = this.tick;
        return { t: t.t, u: [ox, oy, s] };
      }
      if (!z) return null;
      ox = (x & 1) / 2 + ox / 2;
      oy = (y & 1) / 2 + oy / 2;
      s /= 2;
      z--;
      x >>= 1;
      y >>= 1;
    }
  }

  draw(v, size) {
    const gl = this.gl, { p, u } = this.ground;
    this.tick++;
    gl.viewport(0, 0, v.W, v.H);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.sky.p);
    gl.bindVertexArray(this.quad);
    gl.uniform3f(this.sky.u.e, v.eye[0] / R, v.eye[1] / R, v.eye[2] / R);
    gl.uniform3f(this.sky.u.x, ...v.x.map((q) => q * v.tx));
    gl.uniform3f(this.sky.u.y, ...v.y.map((q) => q * v.ty));
    gl.uniform3f(this.sky.u.z, ...v.z);
    gl.uniform1f(this.sky.u.s, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.useProgram(p);
    const A = (v.far + v.near) / (v.near - v.far), B = (2 * v.far * v.near) / (v.near - v.far), M = new Float32Array(16);
    for (let k = 0; k < 3; k++) {
      M[k * 4] = v.x[k] / v.tx;
      M[k * 4 + 1] = v.y[k] / v.ty;
      M[k * 4 + 2] = -v.z[k] * A;
      M[k * 4 + 3] = v.z[k];
    }
    M[14] = B;
    gl.uniformMatrix4fv(u.m, false, M);
    gl.uniform1i(u.a, 0);
    gl.uniform1i(u.b, 1);
    gl.uniform1f(u.far, Math.max(0, Math.min(1, (v.r - 400) / 4000)));
    const list = this.pick(v, size);
    let whole = true;
    for (const t of list) {
      const m = this.buffer(t), a = this.find(t.k), b = t.z ? this.find(t.z - 1 + "/" + (t.x >> 1) + "/" + (t.y >> 1)) : null;
      if (!this.tex.has(t.k) && !this.tiles.missing.has(t.k)) whole = false;
      gl.bindVertexArray(m.vao);
      gl.uniform3f(u.o, m.c[0] - v.eye[0], m.c[1] - v.eye[1], m.c[2] - v.eye[2]);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, a?.t || this.blank);
      gl.uniform3f(u.ua, ...(a?.u || [0, 0, 1]));
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, b?.t || a?.t || this.blank);
      const q = b ? [((t.x & 1) / 2) * b.u[2] + b.u[0], ((t.y & 1) / 2) * b.u[2] + b.u[1], b.u[2] / 2] : a?.u || [0, 0, 1];
      gl.uniform3f(u.ub, ...q);
      gl.uniform1f(u.k, t.f);
      gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
    }
    if (this.tex.size > this.cap) {
      const old = [...this.tex].filter(([k, t]) => k !== "0/0/0" && t.n < this.tick).sort((x, y) => x[1].n - y[1].n).slice(0, this.tex.size - Math.floor(this.cap * 0.85));
      for (const [k, t] of old) {
        gl.deleteTexture(t.t);
        this.tex.delete(k);
      }
    }
    if (this.mesh.size > 3000)
      for (const [k, m] of this.mesh) {
        if (this.mesh.size < 2000) break;
        if (m.vao) gl.deleteVertexArray(m.vao);
        this.mesh.delete(k);
      }
    return whole;
  }
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
