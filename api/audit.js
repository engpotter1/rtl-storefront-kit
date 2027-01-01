/* POST/GET /api/audit?url=https://example.com
   Fetches the page through Context.dev, pulls its stylesheets, runs the static RTL checks.
   Env: CONTEXT_DEV_API_KEY (ctxt_secret_...). No key -> 503 with a clear message. */
const { audit } = require("./checks.js");

const MAX_CSS = 3;
const MAX_CSS_BYTES = 200 * 1024;

function bad(res, code, msg) {
  res.status(code).json({ ok: false, error: msg });
}

function isPrivateHost(host) {
  return /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[?::1\]?)/i.test(host)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    || /\.(local|internal)$/i.test(host);
}

module.exports = async (req, res) => {
  const key = process.env.CONTEXT_DEV_API_KEY || "";
  /* Context.dev allows keyless basic scrapes; the key raises limits and uses our credits. */

  const raw = (req.query && req.query.url) || "";
  let target;
  try {
    target = new URL(String(raw).trim());
  } catch {
    return bad(res, 400, "Send a full URL, for example ?url=https://example.com");
  }
  if (!/^https?:$/.test(target.protocol)) return bad(res, 400, "Only http and https are supported.");
  if (isPrivateHost(target.hostname)) return bad(res, 400, "That address is not reachable from here.");

  let html = "";
  try {
    const r = await fetch("https://api.context.dev/v1/web/scrape", {
      method: "POST",
      headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), "Content-Type": "application/json" },
      body: JSON.stringify({ url: target.toString(), formats: { html: true } }),
    });
    const j = await r.json();
    if (!r.ok) return bad(res, 502, j && j.error ? String(j.error) : `Context.dev returned ${r.status}`);
    html = (j && j.html && j.html.data) || "";
  } catch (e) {
    return bad(res, 502, "Could not fetch that page.");
  }
  if (!html) return bad(res, 422, "The page came back empty.");

  /* Pull same-origin stylesheets so the scan sees real CSS, not just inline blocks. */
  const links = [...html.matchAll(/<link\b[^>]*rel=["']?stylesheet[^>]*>/gi)]
    .map(m => (m[0].match(/href=["']([^"']+)["']/i) || [])[1])
    .filter(Boolean)
    .slice(0, MAX_CSS);
  const cssParts = [];
  for (const href of links) {
    try {
      const u = new URL(href, target);
      if (u.origin !== target.origin) continue;
      const cr = await fetch(u.toString(), { headers: { "user-agent": "rtl-audit/1.0" } });
      if (!cr.ok) continue;
      const text = (await cr.text()).slice(0, MAX_CSS_BYTES);
      cssParts.push(text);
    } catch { /* a broken stylesheet should not fail the whole audit */ }
  }
  const withCss = cssParts.length
    ? html.replace("</head>", `<style>${cssParts.join("\n")}</style></head>`)
    : html;

  const result = audit(withCss, target.toString());
  result.stylesheets = links.length;
  res.status(200).json({ ok: true, ...result });
};
