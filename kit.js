/* RTL Storefront Kit — cart, sheets, form. No dependencies. */
(() => {
  "use strict";

  /* Sample catalogue. Replace with your own data or a fetch() to your backend. */
  const PRODUCTS = [
    {id:"b1", name:"حبوب إثيوبيا ٢٥٠ جم", price:240, cat:"beans", desc:"تحميص فاتح، نوتة ياسمين وخوخ. تطحن قبل التحضير بيوم.", img:"b1.webp"},
    {id:"b2", name:"حبوب كولومبيا ٢٥٠ جم", price:210, cat:"beans", desc:"تحميص وسط، كراميل ولوز. مناسبة للفلتر والاسبريسو.", img:"b2.webp"},
    {id:"b3", name:"حبوب بيتش ميكس ١ كجم", price:620, cat:"beans", desc:"خلطة المحمصة للاستخدام اليومي، تحميص وسط غامق.", img:"b3.webp"},
    {id:"d1", name:"في إي ٦٠ ورقي", price:180, cat:"brew", desc:"قمع تحضير بمقاس ٠١، مع ٤٠ فلتر ورقي.", img:"d1.webp"},
    {id:"d2", name:"مطحنة يدوية ستانلس", price:850, cat:"brew", desc:"ترس ستانلس، درجة طحن قابلة للتعديل من الفلتر للتركي.", img:"d2.webp"},
    {id:"d3", name:"كِتّل ٦٠٠ مل", price:540, cat:"brew", desc:"ستانلس مزدوج الجدار، بيحفظ الحرارة ساعتين.", img:"d3.webp"},
    {id:"c1", name:"كوب سيراميك ٢٥٠ مل", price:190, cat:"cups", desc:"سيراميك مصقول، آمن في غسالة الأطباق.", img:"c1.webp"},
    {id:"c2", name:"طقم أكواب زجاج مزدوج", price:320, cat:"cups", desc:"طقم من كوبين، زجاج بوروسيليكات مزدوج الجدار.", img:"c2.webp"},
  ];

  /* Some old Android WebViews throw on an Arabic locale; the shop must still render. */
  const fmt = (() => {
    try { return new Intl.NumberFormat("ar-EG", {minimumFractionDigits:2, maximumFractionDigits:2}); }
    catch (e) { return { format: n => Number(n).toFixed(2) }; }
  })();
  const money = n => fmt.format(n) + " ج.م";

  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];

  /* ---------- cart state (persisted) ---------- */
  const KEY = "rtl-kit-cart";
  let cart = [];
  try { cart = JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { cart = []; }
  if (!Array.isArray(cart)) cart = [];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch {} };
  const total = () => cart.reduce((s, l) => s + l.price * l.qty, 0);
  const count = () => cart.reduce((s, l) => s + l.qty, 0);

  /* ---------- grid ---------- */
  const grid = $("#grid");
  const renderGrid = (cat = "all") => {
    if (!grid) return;
    const list = cat === "all" ? PRODUCTS : PRODUCTS.filter(p => p.cat === cat);
    grid.innerHTML = list.map(p => `
      <li class="card">
        <div class="card-media"><img src="${p.img}" alt="${p.name}" width="700" height="700" loading="lazy"></div>
        <div class="card-body">
          <h3>${p.name}</h3>
          <p class="price"><span class="money">${money(p.price)}</span></p>
          <div class="card-actions">
            <button class="btn btn-primary" type="button" data-add="${p.id}">أضف للسلة</button>
            <button class="btn btn-ghost" type="button" data-quick="${p.id}" aria-label="تفاصيل ${p.name}">التفاصيل</button>
          </div>
        </div>
      </li>`).join("");
    const empty = $("#empty");
    if (empty) empty.hidden = list.length > 0;
  };

  /* ---------- cart rendering ---------- */
  const cartBody = $("#cartBody");
  const renderCart = () => {
    if (cartBody) {
      cartBody.innerHTML = cart.length ? cart.map(l => `
        <div class="cart-line">
          <div class="cart-thumb" aria-hidden="true"></div>
          <div>
            <b>${l.name}</b>
            <p class="muted"><span class="money">${money(l.price)}</span></p>
          </div>
          <div>
            <div class="qty">
              <button type="button" data-dec="${l.id}" aria-label="تقليل الكمية">−</button>
              <span>${l.qty}</span>
              <button type="button" data-inc="${l.id}" aria-label="زيادة الكمية">+</button>
            </div>
            <button class="muted" type="button" data-del="${l.id}" style="border:0;background:none;cursor:pointer;padding:6px 0">إزالة</button>
          </div>
        </div>`).join("") : `<div class="empty">السلة فاضية.<br>اختار حاجة من المنتجات وهتلاقيها هنا.</div>`;
    }
    const t = $("#cartTotal"); if (t) t.textContent = money(total());
    const c1 = $("#cartCount"), c2 = $("#cartCount2");
    if (c1) { c1.textContent = count(); c1.hidden = count() === 0; }
    if (c2) c2.textContent = count();
    const ft = $("#formTotal"); if (ft) ft.textContent = money(total());
  };

  /* ---------- sheets ---------- */
  let lastFocus = null;
  const openSheet = id => {
    const el = document.getElementById(id); if (!el) return;
    lastFocus = document.activeElement;
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add("on"));
    $("#scrim").classList.add("on");
    document.body.style.overflow = "hidden";
    const focusable = el.querySelector("button, a, input, select, textarea");
    if (focusable) focusable.focus({preventScroll:true});
  };
  const closeSheets = () => {
    $$(".sheet").forEach(el => {
      el.classList.remove("on");
      setTimeout(() => { el.hidden = true; }, 220);
    });
    $("#scrim").classList.remove("on");
    document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus({preventScroll:true});
  };

  const quickBody = $("#quickBody");
  const openQuick = id => {
    const p = PRODUCTS.find(x => x.id === id); if (!p || !quickBody) return;
    quickBody.innerHTML = `
      <div class="card-media" style="border-radius:12px"><img src="${p.img}" alt="${p.name}" width="700" height="700"></div>
      <h3>${p.name}</h3>
      <p class="price"><span class="money">${money(p.price)}</span></p>
      <p class="muted">${p.desc}</p>
      <button class="btn btn-primary" type="button" data-add="${p.id}">أضف للسلة</button>`;
    openSheet("quick");
  };

  const toast = (msg) => {
    const t = $("#toast"); if (!t) return;
    t.textContent = msg; t.classList.add("on");
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 1800);
  };

  /* ---------- events ---------- */
  document.addEventListener("click", e => {
    const add = e.target.closest("[data-add]");
    if (add) {
      const p = PRODUCTS.find(x => x.id === add.dataset.add); if (!p) return;
      const line = cart.find(l => l.id === p.id);
      if (line) line.qty += 1; else cart.push({id:p.id, name:p.name, price:p.price, qty:1});
      save(); renderCart(); toast("تمت الإضافة للسلة");
      return;
    }
    const inc = e.target.closest("[data-inc]");
    if (inc) { const l = cart.find(x => x.id === inc.dataset.inc); if (l) { l.qty++; save(); renderCart(); } return; }
    const dec = e.target.closest("[data-dec]");
    if (dec) {
      const l = cart.find(x => x.id === dec.dataset.dec);
      if (l) { l.qty--; if (l.qty <= 0) cart = cart.filter(x => x !== l); save(); renderCart(); }
      return;
    }
    const del = e.target.closest("[data-del]");
    if (del) { cart = cart.filter(x => x.id !== del.dataset.del); save(); renderCart(); return; }
    const quick = e.target.closest("[data-quick]");
    if (quick) { openQuick(quick.dataset.quick); return; }
    const opener = e.target.closest("[data-open]");
    if (opener) { openSheet(opener.dataset.open); return; }
    if (e.target.closest("[data-close]") || e.target.id === "scrim") { closeSheets(); return; }
  });

  document.addEventListener("keydown", e => { if (e.key === "Escape") closeSheets(); });

  $$(".chip").forEach(chip => chip.addEventListener("click", () => {
    $$(".chip").forEach(c => c.setAttribute("aria-pressed", String(c === chip)));
    renderGrid(chip.dataset.cat);
  }));

  /* ---------- order form ---------- */
  const form = $("#orderForm");
  if (form) form.addEventListener("submit", e => {
    e.preventDefault();
    const note = $("#formNote");
    const phone = form.phone.value.replace(/\s|-/g, "");
    /* Egyptian mobile: 11 digits starting 010/011/012/015. Change the pattern for your market. */
    if (!/^01[0125]\d{8}$/.test(phone)) {
      form.phone.setCustomValidity("اكتب رقم موبايل مصري صحيح (١١ رقم)");
      form.phone.reportValidity();
      form.phone.setCustomValidity("");
      return;
    }
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const lines = cart.length
      ? cart.map(l => `• ${l.name} × ${l.qty} = ${money(l.price * l.qty)}`).join("\n")
      : "• (السلة فاضية)";
    const msg = `طلب جديد من متجر نَوى\n\n${lines}\n\nالإجمالي: ${money(total())}\n\nالاسم: ${form.name.value}\nالموبايل: ${phone}\nالمحافظة: ${form.gov.value}\nالعنوان: ${form.address.value}`;
    if (note) note.textContent = "تم تجهيز الطلب — هيتم تحويلك على واتساب للتأكيد.";
    /* In the kit this is a demo: replace the URL with your own WhatsApp number. */
    window.open("https://wa.me/201000000000?text=" + encodeURIComponent(msg), "_blank", "noopener");
  });

  renderGrid();
  renderCart();
})();

/* ---------------------------------------------------------------------------
   13. Motion layer
   - the intro plays once per session and never blocks the page for long
   - sections reveal as they enter, and stay put if the browser asks for less
   Both are additive: with JavaScript off the page is fully visible and usable.
   --------------------------------------------------------------------------- */
(function () {
  const intro = document.getElementById("intro");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const seen = (() => { try { return sessionStorage.getItem("nawa:intro") === "1"; } catch (e) { return false; } })();

  if (intro) {
    if (calm || seen) {
      intro.remove();
    } else {
      document.body.classList.add("intro-lock");
      const out = () => {
        intro.classList.add("done");
        document.body.classList.remove("intro-lock");
        try { sessionStorage.setItem("nawa:intro", "1"); } catch (e) {}
        setTimeout(() => intro.remove(), 600);
      };
      setTimeout(out, 1150);
      intro.addEventListener("click", out, { once: true });
    }
  }

  const items = document.querySelectorAll(".reveal");
  if (!items.length || calm || !("IntersectionObserver" in window)) return;
  document.documentElement.classList.add("motion");
  const io = new IntersectionObserver((entries) => {
    entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  items.forEach(el => io.observe(el));
  /* Fail-safe: anything still hidden after four seconds is shown anyway, so a
     section can never be lost to a slow observer or a screenshot. */
  setTimeout(() => items.forEach(el => el.classList.add("in")), 4000);
})();
