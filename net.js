const QUIET = 20000;
let heard = 0;

export async function grab(url, init) {
  const stop = new AbortController();
  let timer;
  const check = () => {
    const left = heard + QUIET - performance.now();
    left > 0 ? (timer = setTimeout(check, left)) : stop.abort();
  };
  const noise = () => (heard = performance.now());
  noise();
  check();
  try {
    const r = await fetch(url, { ...init, signal: stop.signal }), parts = [];
    noise();
    if (!r.ok || (init?.headers?.range && r.status !== 206)) {
      stop.abort();
      return { ok: false, status: r.status };
    }
    if (r.body) for (const read = r.body.getReader(); ; ) {
      const { done, value } = await read.read();
      if (done) break;
      noise();
      parts.push(value);
    }
    return { ok: r.ok, status: r.status, body: new Blob(parts) };
  } finally {
    clearTimeout(timer);
  }
}
