const ID = "G-HVHVCL3LL0";
const on = location.hostname === "travelrewind.morsl.ai" && !navigator.webdriver;
const list = (window.dataLayer = window.dataLayer || []);
function gtag() {
  list.push(arguments);
}

export function count(name, more = {}) {
  if (on) gtag("event", "rewind_" + name, more);
}

export function start() {
  if (!on) return;
  try {
    const jar = new Map();
    Object.defineProperty(document, "cookie", {
      configurable: true,
      get: () => [...jar].map(([k, v]) => k + "=" + v).join("; "),
      set(c) {
        const [pair, ...rest] = String(c).split(";"), i = pair.indexOf("="), k = pair.slice(0, i).trim(), gone = rest.some((r) => {
          const [n, v = ""] = r.trim().split("=");
          return (/^expires$/i.test(n) && Date.parse(v) <= Date.now()) || (/^max-age$/i.test(n) && +v <= 0);
        });
        gone ? jar.delete(k) : jar.set(k, pair.slice(i + 1).trim());
      },
    });
  } catch {
    return;
  }
  gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" });
  gtag("js", new Date());
  gtag("config", ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://www.googletagmanager.com/gtag/js?id=" + ID;
  document.head.append(s);
}
