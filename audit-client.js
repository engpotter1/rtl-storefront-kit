/* RTL audit in the browser. Context.dev does the fetching (CORS is open), the checks run here. */
/* RTL audit — static checks over HTML + inline <style> blocks.
   Deliberately conservative: every finding names what was seen, where, and the fix.
   It cannot see external stylesheets or classes added at runtime; the report says so. */

const RULES = [
  {
    id: "html-dir", ar: "الصفحة مش معلّمة كعربي", plain: "المتصفح مش عارف إن الصفحة عربية، فبيتعامل معاها كإنجليزي في السكرول والقوايم.",
    weight: 10,
    test: ({ html }) => {
      const m = html.match(/<html\b[^>]*>/i);
      if (!m) return null;
      const tag = m[0];
      const dir = (tag.match(/dir\s*=\s*["']?([a-z-]+)/i) || [])[1];
      if (dir && dir.toLowerCase() === "rtl") return null;
      return { where: "<html>", seen: dir ? `dir="${dir}"` : "no dir attribute",
        fix: 'Add dir="rtl" to <html>, not only to <body>.' };
    },
  },
  {
    id: "html-lang", ar: "اللغة مش محدّدة", plain: "لازم تحدد لغة الصفحة ar عشان الخطوط وقارئ الشاشة.",
    weight: 4,
    test: ({ html }) => {
      const m = html.match(/<html\b[^>]*>/i);
      if (m && /lang\s*=\s*["']ar/i.test(m[0])) return null;
      return { where: "<html>", seen: "no lang=\"ar\"", fix: 'Add lang="ar" so fonts, hyphenation and screen readers behave.' };
    },
  },
  {
    id: "physical-margins", ar: "مسافات متحددة يمين وشمال", plain: "استخدم margin-inline-start / end بدل left / right عشان تنقلب لوحدها.",
    weight: 8,
    test: ({ styles }) => {
      const hits = [...styles.matchAll(/(margin|padding)-(left|right)\s*:\s*([^;}]+)/gi)];
      if (!hits.length) return null;
      return { where: "styles", seen: hits.slice(0, 4).map(h => h[0].trim()).join(" · "),
        count: hits.length,
        fix: "Use margin-inline-start / padding-inline-end. Physical sides do not flip in RTL." };
    },
  },
  {
    id: "left-right", ar: "عناصر متثبتة بـ left و right", plain: "العناصر دي هتفضل في نفس المكان لما الاتجاه يتقلب.",
    weight: 6,
    test: ({ styles }) => {
      const hits = [...styles.matchAll(/(?:^|[;{\s])(left|right)\s*:\s*(?!auto)[^;}]+/gi)];
      if (!hits.length) return null;
      return { where: "styles", seen: hits.slice(0, 4).map(h => h[0].trim()).join(" · "), count: hits.length,
        fix: "Use inset-inline-start / inset-inline-end for positioned elements." };
    },
  },
  {
    id: "text-align", ar: "محاذاة ثابتة بدل الاتجاه", plain: "start و end بيتبعوا اتجاه الصفحة، left و right لأ.",
    weight: 5,
    test: ({ styles }) => {
      const hits = [...styles.matchAll(/text-align\s*:\s*(left|right)/gi)];
      if (!hits.length) return null;
      return { where: "styles", seen: hits.slice(0, 4).map(h => h[0]).join(" · "), count: hits.length,
        fix: "text-align:start / end follows the document direction; left / right does not." };
    },
  },
  {
    id: "letter-spacing", ar: "تباعد بين حروف العربي", plain: "التباعد بيقطع اتصال الحروف العربية.",
    weight: 7,
    test: ({ styles }) => {
      const hits = [...styles.matchAll(/letter-spacing\s*:\s*([^;}]+)/gi)]
        .filter(h => !/^\s*0(px|em|rem)?\s*$/.test(h[1]))
        .filter(h => !/^\s*(inherit|unset|initial|revert)\s*$/i.test(h[1]));
      if (!hits.length) return null;
      return { where: "styles", seen: hits.slice(0, 3).map(h => h[0]).join(" · "),
        fix: "Letter-spacing breaks the joins between Arabic letters. Remove it, or use word-spacing." };
    },
  },
  {
    id: "uppercase", ar: "تحويل النص لحروف كبيرة", plain: "مالوش معنى في العربي وبيبوّظ النص المختلط.",
    weight: 4,
    test: ({ styles }) => /text-transform\s*:\s*uppercase/i.test(styles)
      ? { where: "styles", seen: "text-transform:uppercase", fix: "Uppercase does nothing to Arabic and mangles mixed strings." } : null,
  },
  {
    id: "line-height", ar: "السطور ضيقة على العربي", plain: "العربي محتاج حوالي ١.٧، أقل من كده بيقص النقط والتشكيل.",
    weight: 6,
    test: ({ styles }) => {
      const m = [...styles.matchAll(/line-height\s*:\s*([0-9.]+)/gi)].map(x => parseFloat(x[1]));
      const tight = m.filter(v => v > 1 && v < 1.6);
      if (!tight.length) return null;
      return { where: "styles", seen: `line-height: ${tight.slice(0,3).join(", ")}`, fix: "Arabic needs about 1.7 for body text; anything under 1.6 clips diacritics and dots." };
    },
  },
  {
    id: "input-font-size", ar: "حقول الإدخال صغيرة", plain: "أقل من ١٦px بيخلي سفاري يعمل زوم للصفحة عند الكتابة.",
    weight: 8,
    test: ({ styles }) => {
      const blocks = [...styles.matchAll(/([^{}]*input[^{}]*)\{([^}]*)\}/gi)];
      const small = [];
      for (const b of blocks) {
        const size = (b[2].match(/font-size\s*:\s*([0-9.]+)px/i) || [])[1];
        if (size && parseFloat(size) < 16) small.push(`${size}px`);
      }
      if (!small.length) return null;
      return { where: "styles", seen: `input font-size ${[...new Set(small)].join(", ")}`,
        fix: "Under 16px, iOS Safari zooms the whole page when a field is focused. Use 16px minimum on mobile." };
    },
  },
  {
    id: "row-reverse", ar: "ترتيب معكوس مرتين", plain: "مع dir=rtl الترتيب بيتقلب لوحده، فـ row-reverse بيرجّعه تاني.",
    weight: 3,
    test: ({ styles }) => /flex-direction\s*:\s*row-reverse/i.test(styles)
      ? { where: "styles", seen: "flex-direction:row-reverse", fix: "With dir=rtl, row already reverses. row-reverse double-flips and breaks in LTR locales." } : null,
  },
  {
    id: "float", ar: "عناصر عايمة بـ float", plain: "float بيتحدد يمين وشمال، مش بيتبع الاتجاه.",
    weight: 3,
    test: ({ styles }) => {
      const hits = [...styles.matchAll(/float\s*:\s*(left|right)/gi)];
      if (!hits.length) return null;
      return { where: "styles", seen: hits.slice(0,3).map(h=>h[0]).join(" · "), fix: "Floats are physical. Use flex/grid with logical ordering." };
    },
  },
  {
    id: "bdi", ar: "أرقام وأسعار من غير عزل اتجاه", plain: "الأسعار وأرقام الموبايل محتاجة عزل عشان العلامات متتنقلش.",
    weight: 4,
    test: ({ html }) => {
      const hasDigitsInArabic = /[\u0600-\u06FF][^<>\n]{0,20}\d/.test(html);
      const isolates = (html.match(/<bdi\b|unicode-bidi\s*:\s*isolate/gi) || []).length;
      if (!hasDigitsInArabic || isolates > 0) return null;
      return { where: "body", seen: "Arabic text next to digits with no <bdi> or isolate",
        fix: "Wrap prices, phone numbers and codes in <bdi> or unicode-bidi:isolate, otherwise punctuation jumps sides." };
    },
  },
  {
    id: "viewport", ar: "مفيش إعداد عرض للموبايل", plain: "من غيره الموبايل بيعرض الصفحة بعرض ٩٨٠px.",
    weight: 3,
    test: ({ html }) => /name=["']viewport["']/i.test(html) ? null
      : { where: "<head>", seen: "no viewport meta", fix: "Without it mobile renders at 980px wide and the RTL layout collapses." },
  },
  {
    id: "arabic-font", ar: "مفيش خط عربي محمّل", plain: "خط عربي حقيقي بيقرا أوضح بكتير من خط النظام.",
    weight: 3,
    test: ({ html }) => {
      const ok = /family=([^"']*(Arabic|Cairo|Tajawal|Almarai|Rubik|IBM\+Plex))/i.test(html)
        || /font-family\s*:\s*[^;}]*(Arabic|Cairo|Tajawal|Almarai)/i.test(html);
      return ok ? null : { where: "<head>", seen: "no Arabic webfont detected",
        fix: "A real Arabic face (IBM Plex Sans Arabic, Noto Sans Arabic) renders far better than the system fallback." };
    },
  },
  {
    id: "bidi-css", ar: "اتجاه مضبوط من غير عزل", plain: "اللصق بين عربي وإنجليزي محتاج unicode-bidi.",
    weight: 2,
    test: ({ styles }) => /direction\s*:\s*rtl/i.test(styles) && !/unicode-bidi/i.test(styles)
      ? { where: "styles", seen: "direction:rtl without unicode-bidi anywhere",
          fix: "Fine for layout, but mixed strings still need unicode-bidi:isolate on the embedded parts." } : null,
  },
];

function extractStyles(html) {
  const blocks = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]);
  const inline = [...html.matchAll(/style\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]);
  return blocks.join("\n") + "\n" + inline.join("\n");
}

function audit(html, url) {
  const styles = extractStyles(html);
  const findings = [];
  let score = 100;
  for (const rule of RULES) {
    let res = null;
    try { res = rule.test({ html, styles }); } catch { res = null; }
    if (res) {
      score -= rule.weight;
      findings.push({ id: rule.id, weight: rule.weight, ar: rule.ar || rule.id, plain: rule.plain || "", ...res });
    }
  }
  return {
    url: url || null,
    score: Math.max(0, score),
    passed: RULES.length - findings.length,
    total: RULES.length,
    findings,
    note: "Static scan of the HTML and inline <style> blocks. External stylesheets and classes added at runtime are not visible to it.",
  };
}

window.RTL = { audit, RULES };

(function () {
  var SCRAPE = "https://api.context.dev/v1/web/scrape";
  /* No key in the page: Context.dev allows keyless reads (a daily quota, and
     no css format), which is why the stylesheets are fetched one by one. */
  async function scrape(target) {
    const r = await fetch(SCRAPE, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: target, formats: { html: true } }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || ("Context.dev returned " + r.status));
    return { html: (j.html && j.html.data) || "", url: j.url || target };
  }
  window.runAudit = async function (raw) {
    let url = String(raw || "").trim();
    if (!/^https?:\/\//i.test(url)) url = "https://" + url;
    const first = await scrape(url);
    if (!first.html) throw new Error("الصفحة رجعت فاضية");
    let base;
    try { base = new URL(first.url || url); } catch (e) { base = new URL(url); }
    const links = [...first.html.matchAll(/<link\b[^>]*rel=["']?stylesheet[^>]*>/gi)]
      .map(m => (m[0].match(/href=["']([^"']+)["']/i) || [])[1])
      .filter(Boolean)
      .map(h => { try { return new URL(h, base).toString(); } catch (e) { return ""; } })
      .filter(h => h && h.indexOf(base.origin) === 0)
      .slice(0, 3);
    const parts = [];
    for (const href of links) {
      try { const r = await scrape(href); if (r.html) parts.push(r.html); } catch (e) { /* a broken stylesheet must not fail the audit */ }
    }
    const withCss = parts.length ? first.html.replace("</head>", "<style>" + parts.join("\n") + "</style></head>") : first.html;
    const res = window.RTL.audit(withCss, base.toString());
    res.stylesheets = links.length;
    return res;
  };
})();
