/* Netlify function: /api/audit?url=https://example.com (rewritten by netlify.toml)
   Fetches the page through Context.dev, pulls its stylesheets, runs the static RTL checks.
   Env: CONTEXT_DEV_API_KEY (optional; keyless basic scrapes work too). */
const { audit } = require("./checks.js");

const MAX_CSS = 3;
const MAX_CSS_BYTES = 200 * 1024;

function isPrivateHost(host) {
  return /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[?::1\]?)/i.test(host)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    || /\.(local|internal)$/i.test(host);
}

exports.handler = async (event) => {
  const key = process.env.CONTEXT_DEV_API_KEY || "";
  const send = (statusCode, obj) => ({
    statusCode,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    body: JSON.stringify(obj),
  });
  const bad = (code, msg) => send(code, { ok: false, error: msg });

  const qs = event.queryStringParameters || {};
  let raw = qs.url || "";
  if (!raw && event.body) {
    try { raw = (JSON.parse(event.body) || {}).url || ""; } catch (e) { /* not JSON */ }
  }
  let target;
  try {
    target = new URL(String(raw).trim());
  } catch (e) {
    return bad(400, "Enter a full address starting with https://");
  }
  if (!/^https?:$/.test(target.protocol)) return bad(400, "Only http and https are supported.");
  if (isPrivateHost(target.hostname)) return bad(400, "That address is not reachable from here.");

  let html = "";
  let base = target.toString();
  try {
    const r = await fetch("https://api.context.dev/v1/web/scrape", {
      method: "POST",
      headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), "Content-Type": "application/json" },
      body: JSON.stringify({ url: target.toString(), formats: { html: true } }),
    });
    const j = await r.json();
    if (!r.ok) return bad(502, j && j.error ? String(j.error) : `Context.dev returned ${r.status}`);
    html = (j && j.html && j.html.data) || "";
    /* Context.dev reports the URL it actually landed on. A bare domain usually
       redirects (raneen.com -> www.raneen.com/ar/), and the stylesheets live on
       the host it landed on, so use that host for the same-origin test. */
    if (j && typeof j.url === "string" && j.url) base = j.url;
  } catch (e) {
    return bad(502, "Could not fetch that page.");
  }
  const site = (() => { try { return new URL(base); } catch (e) { return target; } })();
  if (!html) return bad(422, "The page came back empty.");

  /* Pull same-origin stylesheets so the scan sees real CSS, not just inline blocks. */
  const links = [...html.matchAll(/<link\b[^>]*rel=["']?stylesheet[^>]*>/gi)]
    .map(m => (m[0].match(/href=["']([^"']+)["']/i) || [])[1])
    .filter(Boolean)
    .slice(0, MAX_CSS);
  const cssParts = [];
  for (const href of links) {
    try {
      const u = new URL(href, target);
      if (u.origin !== site.origin) continue;
      const cr = await fetch(u.toString(), { headers: { "user-agent": "rtl-audit/1.0" } });
      if (!cr.ok) continue;
      const text = (await cr.text()).slice(0, MAX_CSS_BYTES);
      cssParts.push(text);
    } catch { /* a broken stylesheet should not fail the whole audit */ }
  }
  const withCss = cssParts.length
    ? html.replace("</head>", `<style>${cssParts.join("\n")}</style></head>`)
    : html;

  const result = audit(withCss, site.toString());
  result.stylesheets = links.length;
  return send(200, { ok: true, ...result });
};
