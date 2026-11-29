// @ts-nocheck — ported as-is from the original dashboard script; types can be tightened over time.
import { Dash } from "./dash";
import { ShopilierInbox } from "./inbox";
import { SiteEditor } from "./editor";
import { SiteKit } from "./site";

// Shopilier store owner dashboard (/admin). start() runs once the dashboard shell is on the page.
export const start = async () => {
  const { esc, taka, uid, day, daysAgo, avatar, tag, load, toast, PIXELS, pixelLogo, normalizePixelId, trackingCode, dialog, confirm, router, bars, icon, hydrateIcons, limitText, withinLimit } = Dash;
  const PLANS = Dash.PLANS();
  // Custom Website accounts (set from the master dashboard) aren't one of the plans people pick themselves
  const CUSTOM = Dash.CUSTOM_PLAN();
  const planOf = (id) => (id === "custom" ? CUSTOM : PLANS[id]);
  const SIGN_IN = "/signin?next=" + encodeURIComponent(location.pathname + location.search);

  // The store switcher shows straight away what it showed last time on this device
  const ACCT_CACHE = "shopilier.acct";
  const paintAcctBtn = (a) => {
    const n = document.getElementById("acct-name");
    if (!n || !a) return;
    n.textContent = a.business || "My Store";
    document.getElementById("acct-sub").textContent = a.planName ? a.planName + " plan" : "";
    document.getElementById("acct-ava").innerHTML = a.logo ? `<img class="acct-logo" src="${esc(a.logo)}" alt="">` : avatar(a.business || "S");
    const bp = document.getElementById("brand-plan"); if (bp && a.planName) bp.textContent = a.planName;
    document.querySelectorAll("[data-brand-plan]").forEach((el) => { el.textContent = a.planName || ""; });
    document.querySelectorAll("[data-acct-name]").forEach((el) => { el.textContent = a.business || "My Store"; });
    document.querySelectorAll("[data-acct-plan]").forEach((el) => { el.textContent = a.planName ? a.planName + " plan" : ""; });
    document.querySelectorAll("[data-acct-ava]").forEach((el) => { el.innerHTML = a.logo ? `<img class="acct-logo" src="${esc(a.logo)}" alt="">` : avatar(a.business || "S"); });
  };
  try { paintAcctBtn(JSON.parse(localStorage.getItem(ACCT_CACHE) || "null")); } catch (e) { /* storage blocked */ }

  // ---------- Data (saved to the signed-in account by the Worker) ----------
  let me;
  try {
    const res = await fetch("/api/me");
    if (res.status === 401) { location.href = SIGN_IN; return; }
    if (!res.ok) throw new Error();
    me = await res.json();
  } catch (e) {
    document.getElementById("view").innerHTML = '<p class="muted" style="padding:24px">Couldn\'t load your store. Check your connection and refresh the page.</p>';
    return;
  }
  const account = me.account;
  // A notice from Shopilier (maintenance), set in the master dashboard
  if (me.notice) {
    const bar = document.createElement("div");
    bar.className = "platform-notice"; bar.setAttribute("role", "status");
    bar.innerHTML = `${icon("info")}<span>${esc(me.notice)}</span>`;
    document.querySelector(".main")?.prepend(bar);
  }
  const catalog = (load("shopiliar.master", null) || {}).templates || Dash.TEMPLATES();
  const findTemplate = (id) => catalog.find((t) => t.id === id) || catalog[0];

  // A design made in the master dashboard's template builder, for a brand-new store on that template
  let design = null;
  if (!me.store) {
    try { const r = await fetch("/api/templates/" + encodeURIComponent(account.template || "") + "/design"); if (r.ok) design = await r.json(); } catch (e) { /* use the built-in design */ }
  }
  const seedStore = () => {
    const t = findTemplate(account.template);
    // A template with its own sample products (in its language) uses those in the demo store
    const samples = SiteKit.sampleProducts(t.id);
    const products = (samples.length ? samples.map(({ id, ...p }) => p) : [
      { name: "Accent Chair", price: 12500, stock: 8, category: "Living room", color: "#c8a98a" },
      { name: "Table Lamp", price: 3200, stock: 24, category: "Lighting", color: "#e9e4da" },
      { name: "Coffee Table", price: 9800, stock: 5, category: "Living room", color: "#8a6a4f" },
      { name: "Wall Art Print", price: 1500, stock: 40, category: "Decor", color: "#d9cfc4" },
      { name: "Minimal Chair", price: 6900, stock: 0, category: "Dining", color: "#b98a63" },
      { name: "Linen Cushion", price: 950, stock: 60, category: "Decor", color: "#ece3d3" },
    ]).slice(0, account.demo ? (planOf(account.plan) || PLANS.starter).products ?? 6 : 0)
      .map((p, i) => ({ id: uid("p"), status: "active", created: daysAgo(30 - i), ...p }));
    const people = [
      ["Sarah Rahman", "01711-234567", "Dhaka"], ["Tanvir Hasan", "01819-456789", "Chattogram"], ["Nusrat Jahan", "01912-345678", "Sylhet"],
      ["Rafiq Ahmed", "01611-987654", "Dhaka"], ["Mitu Akter", "01556-112233", "Khulna"], ["Imran Hossain", "01715-778899", "Rajshahi"],
    ];
    const customers = (account.demo ? people : []).map(([name, phone, city], i) => ({
      id: uid("c"), name, phone, city, email: name.toLowerCase().replace(/\s+/g, ".") + "@gmail.com", joined: daysAgo(40 - i * 5),
    }));
    // Real sign-ups start with an empty store; the demo store gets sample orders.
    const statuses = !account.demo ? [] : ["Delivered", "Delivered", "Shipped", "Paid", "Pending", "Delivered", "Cancelled", "Shipped", "Pending", "Paid"];
    const payments = ["bKash", "Cash on delivery", "Nagad", "bKash", "Cash on delivery", "Card"];
    const orders = statuses.map((status, i) => {
      const p = products[i % products.length];
      const qty = (i % 3) + 1;
      return {
        id: uid("o"), number: 1050 - i, customer: customers[i % customers.length].name, phone: customers[i % customers.length].phone,
        items: [{ name: p.name, qty, price: p.price }], total: p.price * qty, payment: payments[i % payments.length], status, date: daysAgo(i * 1.6),
      };
    });
    // Templates with a starter website (pages, sections, language) start from it
    // The design's sample name (e.g. in "Why <name>?") becomes this store's name
    const renamed = (x) => { const from = JSON.stringify(String(design.site.name || "")).slice(1, -1), to = JSON.stringify(account.business || "My Store").slice(1, -1); const s = JSON.stringify(x); return JSON.parse(from ? s.split(from).join(to) : s); };
    const pages = design ? renamed(design.pages) : SiteKit.starterPages(t.id) || [
      { id: uid("pg"), title: "Home", slug: "", inNav: true, locked: true },
      { id: uid("pg"), title: "Shop", slug: "shop", inNav: true },
      { id: uid("pg"), title: "About", slug: "about", inNav: true },
      { id: uid("pg"), title: "Contact", slug: "contact", inNav: true },
    ];
    const site = design ? { ...renamed(design.site), name: account.business || "My Store", template: t.id, email: account.email } : SiteKit.applyStarter({
        name: account.business || "My Store", template: t.id, layout: t.layout, bg: t.bg, text: t.text, accent: t.accent, font: "modern",
        headline: t.headline, sub: t.sub, cta: t.cta, showProducts: true, showAbout: true, showContact: true,
        about: "We make simple, beautiful things for everyday life — designed and delivered across Bangladesh.",
        phone: "01700-000000", email: account.email, address: "Dhaka, Bangladesh",
      }, t.id);
    if (site.lang === "bn" && !design) site.address = "ঢাকা, বাংলাদেশ";
    return {
      site,
      published: false, publishedAt: null,
      products, customers, orders,
      pages,
      settings: {
        subdomain: (account.business || "mystore").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "mystore",
        domain: "", domainStatus: "", phone: "01700-000000", address: "Dhaka, Bangladesh",
        payments: { cod: true, bkash: true, nagad: false, card: false }, orderEmails: true,
      },
      visitors: Array.from({ length: 14 }, (_, i) => account.demo ? 180 + Math.round(Math.sin(i / 2) * 60 + i * 14) : 0),
      customized: false,
    };
  };
  const newStore = () => {
    const fresh = seedStore();
    // Text written in the sign-up flow (Create with AI) becomes the first version of the website
    let start = null;
    try { start = JSON.parse(sessionStorage.getItem("shopilier.start") || "null"); sessionStorage.removeItem("shopilier.start"); } catch (e) { /* storage blocked */ }
    // Only text from a sign-up in the last hour, so an old draft never lands in someone else's new store
    if (start && Date.now() - (start.at || 0) < 36e5) {
      ["headline", "sub", "cta", "about"].forEach((k) => { if (start[k]) fresh.site[k] = String(start[k]).slice(0, 300); });
      fresh.customized = !!start.headline;
    }
    return fresh;
  };
  const store = me.store || newStore();
  store.discounts ||= [];
  store.orders ||= []; store.products ||= []; store.customers ||= [];
  store.staff ||= [];
  // Categories: their own list (name, photo, description). Products keep the category's name.
  // Older stores only had names on products, so those become categories; "General" means no category.
  store.categories ||= [];
  store.products.forEach((p) => {
    if (p.category === "General") p.category = "";
    if (p.category && !store.categories.some((c) => c.name === p.category)) store.categories.push({ id: "cat" + Math.random().toString(36).slice(2, 9), name: p.category, image: "", description: "" });
  });
  store.marketing ||= { pixels: {}, headCode: "", bodyCode: "" };
  store.backups ||= [];
  // Older versions of the history saved identical copies over and over. For each distinct website keep
  // your named backups; with none, the newest published copy; with neither, the newest automatic copy.
  {
    const groups = new Map();
    store.backups.forEach((b) => { const k = JSON.stringify(b.data); groups.set(k, [...(groups.get(k) || []), b]); });
    const keep = new Set();
    groups.forEach((list) => {
      const manual = list.filter((b) => b.kind === "manual");
      if (manual.length) manual.forEach((b) => keep.add(b));
      else keep.add(list.find((b) => b.kind === "publish") || list[0]); // the list is newest first
    });
    store.backups = store.backups.filter((b) => keep.has(b));
  }
  store.site.social ||= {};
  store.site.seo ||= { title: "", description: "" };
  // Pages are built from sections (hero, products, …) edited in the website editor
  SiteKit.ensure(store.site, store.pages, { products: store.products });
  let saveTimer = null, saving = Promise.resolve();
  const saveNow = () => {
    clearTimeout(saveTimer);
    saveTimer = null;
    saving = saving.then(async () => {
      const res = await fetch("/api/store", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ store, account }) });
      if (res.status === 401) { location.href = SIGN_IN; return; }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        // e.g. the new email belongs to another account: go back to what's saved
        if (res.status === 409) { const fresh = await fetch("/api/me").then((r) => r.json()); Object.assign(account, fresh.account); refreshChrome(); }
        throw new Error(data.error || "Couldn't save your changes. Check your connection.");
      }
      Object.assign(account, data.account);
      // The first save swaps a taken sub-domain for a free one close to it
      if (data.subdomain && data.subdomain !== store.settings.subdomain) { store.settings.subdomain = data.subdomain; refreshChrome(); }
      return true;
    }).catch((err) => { toast(err.message); return false; });
    return saving;
  };
  const persist = () => { refreshChrome(); clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 400); };
  // Send a pending save when the tab is closed
  window.addEventListener("pagehide", () => {
    if (!saveTimer) return;
    clearTimeout(saveTimer);
    fetch("/api/store", { method: "PUT", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ store, account }) }).catch(() => {});
  });

  // A template picked on the Templates page while signed in (/admin/?template=id)
  const picked = new URLSearchParams(location.search).get("template");
  if (picked && catalog.some((t) => t.id === picked) && picked !== store.site.template) {
    const t = findTemplate(picked);
    SiteKit.applyTemplate(store.site, store.pages, t);
    account.template = t.id;
    if (me.store) setTimeout(() => toast("Template changed to " + t.name));
  }
  if (picked) history.replaceState(null, "", location.pathname + location.hash);
  if (!me.store || picked) saveNow();
  const plan = () => planOf(account.plan) || PLANS.starter;
  // Custom Website: the Shopilier team designs the website, so its design screens are locked here
  const isCustom = () => account.plan === "custom";
  // Business and Pro get a free domain with yearly billing
  const hasFreeDomain = () => account.billing === "yearly" && !!plan().freeDomain;
  // Support chat with the Shopilier team comes with the paid plans
  const hasSupport = () => plan().support !== false;

  // ---------- Chrome ----------
  // Active products with 3 or fewer left (0 = sold out)
  const lowStock = () => store.products.filter((p) => p.status !== "draft" && p.stock <= 3);
  let bellMenu = null, paintBell = () => {};
  let unreadReplies = 0;
  const refreshChrome = () => {
    const pending = store.orders.filter((o) => o.status === "Pending").length;
    document.querySelectorAll("[data-badge]").forEach((el) => { el.textContent = pending || ""; });
    // Same things the bell list shows, so the number matches it
    const alerts = pending + lowStock().length + (unreadReplies ? 1 : 0) + (store.published ? 0 : 1);
    document.getElementById("bell-count").textContent = alerts ? (alerts > 9 ? "9+" : alerts) : "";
    if (bellMenu && !bellMenu.hidden) paintBell();
    document.getElementById("me-avatar").innerHTML = avatar(account.name);
    document.getElementById("me-name").textContent = account.name.split(" ")[0];
    document.getElementById("me-store").textContent = siteUrl();
    document.querySelectorAll("[data-visit-url]").forEach((el) => { el.textContent = store.published ? "Opens in a new tab" : "Not live yet · a preview"; });
    document.querySelectorAll("[data-domain-url]").forEach((el) => { el.textContent = siteUrl(); });
    document.getElementById("menu-name").textContent = account.name;
    document.getElementById("me-email").textContent = account.email;
    document.getElementById("me-plan").textContent = plan().name + " · " + (account.billing === "yearly" ? "Yearly" : "Monthly");
    // The plan beside the Shopilier name, and this store in the store switcher (remembered for the next visit)
    const logo = SiteKit.safeImg(store.site.header && store.site.header.logo);
    const acct = { business: account.business || "My Store", planName: plan().name, logo: logo && logo.length < 2000 ? logo : "" };
    paintAcctBtn(acct);
    try { localStorage.setItem(ACCT_CACHE, JSON.stringify(acct)); } catch (e) { /* storage blocked */ }
    chatFab.classList.toggle("locked", !hasSupport());
  };
  const profileBtn = document.getElementById("profile-btn");
  const profileMenu = document.getElementById("profile-menu");
  const toggleMenu = (open) => { profileMenu.hidden = !open; profileBtn.setAttribute("aria-expanded", String(open)); };
  profileBtn.addEventListener("click", (e) => { e.stopPropagation(); if (bellMenu) bellMenu.hidden = true; document.querySelectorAll(".dd-menu").forEach((m) => { m.hidden = true; }); toggleMenu(profileMenu.hidden); });
  document.addEventListener("click", (e) => { if (!profileMenu.hidden && !e.target.closest(".profile")) toggleMenu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !profileMenu.hidden) { toggleMenu(false); profileBtn.focus(); } });
  profileMenu.addEventListener("click", (e) => { if (e.target.closest("a")) toggleMenu(false); });
  document.getElementById("logout").addEventListener("click", async () => {
    const ok = await confirm("Log out?", "You'll go back to the sign-in page. Your store stays saved in your account.", "Log out");
    if (!ok) return;
    toggleMenu(false);
    if (saveTimer) await saveNow();
    const out = await fetch("/api/signout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).then((r) => r.json()).catch(() => ({}));
    // Another store signed in on this device takes over; otherwise back to sign in
    location.href = out.switchedTo ? "/admin" : "/signin";
  });

  // ---------- Store switcher ----------
  // Every store is its own account with its own plan, so each one is paid for separately
  const acctBtn = document.getElementById("acct-btn"), acctMenu = document.getElementById("acct-menu");
  const closeAcct = () => { if (acctMenu) { acctMenu.hidden = true; acctBtn.setAttribute("aria-expanded", "false"); } };
  // The list is fetched once in the background after the dashboard starts, so the menu opens instantly
  let acctList = null, acctFetch = null;
  const fetchAccounts = () => (acctFetch ||= fetch("/api/accounts").then((r) => r.ok ? r.json() : Promise.reject()).then((d) => { acctList = d.accounts; return acctList; }).catch(() => acctList).finally(() => { acctFetch = null; }));
  setTimeout(fetchAccounts, 1200);
  const acctLogo = (a) => (a.logo ? `<img class="acct-logo" src="${esc(a.logo)}" alt="">` : avatar(a.business || a.name || "S"));
  const acctHTML = () => {
    const mine = { id: "me", ...account, logo: SiteKit.safeImg(store.site.header && store.site.header.logo) || "", current: true };
    const list = acctList && acctList.length ? acctList.map((a) => (a.current ? { ...a, ...mine, id: a.id } : a)) : [mine];
    return `<div class="acct-head">Your stores</div>
      ${list.map((a) => `<button type="button" role="menuitem" class="acct-item${a.current ? " on" : ""}" ${a.current ? 'aria-current="true"' : `data-switch="${esc(a.id)}"`}>
        ${acctLogo(a)}<span class="acct-text" title="${esc(a.email || "")}"><b>${esc(a.business || a.name)}</b><small>${esc((planOf(a.plan) || PLANS.starter).name)} plan</small></span>${a.current ? icon("check") : ""}</button>`).join("")}
      <div class="acct-sep"></div>
      <button type="button" role="menuitem" class="acct-add" data-acct-add>${icon("plus")}<span><b>Add another store</b><small>Each store has its own plan and payment</small></span></button>`;
  };
  const paintAcct = () => { acctMenu.innerHTML = acctHTML(); };
  const switchTo = async (btn, id) => {
    btn.disabled = true;
    if (saveTimer) await saveNow();
    const r = await fetch("/api/accounts/switch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { btn.disabled = false; toast(d.error || "Couldn't switch stores."); return; }
    location.href = "/admin";
  };
  // Phones: the store list as a sheet (from More)
  const storesDialog = () => {
    const d = dialog({ title: "Your stores", submit: "", body: `<div class="acct-sheet">${acctHTML()}</div>` });
    d.form.addEventListener("click", (e) => {
      const sw = e.target.closest("[data-switch]");
      if (sw) { switchTo(sw, sw.dataset.switch); return; }
      if (e.target.closest("[data-acct-add]")) { d.close(); addStoreDialog(); }
    });
    fetchAccounts().then(() => { const box = d.form.querySelector(".acct-sheet"); if (box) box.innerHTML = acctHTML(); });
  };
  // Add another store, all inside this popup: create a new one (its own account and plan) or sign in to one you have.
  // Either way this store stays signed in on the device, and the dashboard opens the other one.
  const addStoreDialog = () => {
    let mode = "choose";
    const tpls = catalog.filter((t) => t.status !== "draft");
    const planCards = Object.entries(PLANS).map(([id, pl], i) => `<label class="as-plan"><input type="radio" name="plan" value="${id}"${i ? "" : " checked"}>
      <span><b>${esc(pl.name)}</b><span class="as-price">${taka(pl.price)}<small>/month</small></span><small>${limitText(pl.pages)} pages · ${limitText(pl.products)} products</small></span></label>`).join("");
    const d = dialog({
      title: "Add another store", submit: "",
      body: `<div data-as="choose">
          <p class="muted">Each store is a separate account with its own website, products, orders and plan, so each one is paid for on its own. Plans start at ${taka(PLANS.starter.price)} a month.</p>
          <div class="acct-choices">
            <button type="button" class="acct-choice" data-as-go="create">${icon("plus")}<span><b>Create a new store</b><small>Name it, pick a template and a plan</small></span>${icon("chevronRight")}</button>
            <button type="button" class="acct-choice" data-as-go="signin">${icon("store")}<span><b>Sign in to a store you already have</b><small>It joins your stores, and you can switch any time</small></span>${icon("chevronRight")}</button>
          </div>
          <p class="muted small" style="margin-top:12px">Your stores stay signed in on this device, so switching takes one click.</p>
        </div>
        <div data-as="create" hidden>
          <button type="button" class="as-back" data-as-go="choose">${icon("arrowLeft")}Back</button>
          <div class="field"><label for="as-business">Store name</label><input class="input" id="as-business" name="business" maxlength="80" placeholder="e.g. Rupkotha Fashion"></div>
          <div class="row"><div class="field"><label for="as-name">Your name</label><input class="input" id="as-name" name="name" maxlength="80" value="${esc(account.name)}"></div>
            <div class="field"><label for="as-email">Email for this store</label><input class="input" id="as-email" name="email" type="email" maxlength="254" placeholder="A different email from ${esc(account.email)}"></div></div>
          <div class="row"><div class="field"><label for="as-pass">Password</label><input class="input" id="as-pass" name="password" type="password" minlength="8" maxlength="200" autocomplete="new-password" placeholder="At least 8 characters"></div>
            <div class="field"><label for="as-tpl">Template</label><select class="select" id="as-tpl" name="template">${tpls.map((t) => `<option value="${esc(t.id)}"${t.id === account.template ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select></div></div>
          <div class="field"><label>Plan</label><div class="as-plans">${planCards}</div>
            <label class="as-yearly"><input type="checkbox" name="yearly"> Pay yearly <span class="muted small">(free custom domain on Business and Pro)</span></label></div>
          <p class="muted small">Online payment isn't connected yet, so the new store starts on its plan straight away.</p>
          <button type="submit" class="btn btn-primary as-go">${icon("plus")}Create store</button>
        </div>
        <div data-as="signin" hidden>
          <button type="button" class="as-back" data-as-go="choose">${icon("arrowLeft")}Back</button>
          <div class="field"><label for="as-semail">Email</label><input class="input" id="as-semail" name="semail" type="email" maxlength="254" autocomplete="username"></div>
          <div class="field"><label for="as-spass">Password</label><input class="input" id="as-spass" name="spassword" type="password" maxlength="200" autocomplete="current-password"></div>
          <button type="submit" class="btn btn-primary as-go">${icon("store")}Sign in and open</button>
          <p class="muted small" style="margin-top:10px">Signs in with Google? <a class="link" href="/api/auth/google?next=/admin">Continue with Google</a></p>
        </div>`,
      onOpen: (form) => {
        form.classList.add("as-dialog");
        form.addEventListener("click", (e) => {
          const go = e.target.closest("[data-as-go]");
          if (!go) return;
          mode = go.dataset.asGo;
          form.querySelectorAll("[data-as]").forEach((p) => { p.hidden = p.dataset.as !== mode; });
          const h = form.querySelector(".dialog-head h3");
          h.textContent = mode === "create" ? "Create a new store" : mode === "signin" ? "Sign in to another store" : "Add another store";
          const first = form.querySelector(`[data-as="${mode}"] input`); if (first) first.focus();
        });
      },
      onSubmit: (v, close, form) => {
        if (mode === "choose") return false;
        const btn = form.querySelector(`[data-as="${mode}"] .as-go`);
        let url, body;
        if (mode === "create") {
          if (!v.business) { toast("Give the new store a name"); return false; }
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email || "")) { toast("Enter an email for the new store"); return false; }
          if ((v.email || "").toLowerCase() === account.email.toLowerCase()) { toast("Use a different email: each store is its own account"); return false; }
          if ((v.password || "").length < 8) { toast("The password needs at least 8 characters"); return false; }
          url = "/api/signup"; body = { business: v.business, name: v.name || account.name, email: v.email, password: v.password, template: v.template, plan: v.plan, billing: v.yearly ? "yearly" : "monthly", remember: true };
        } else {
          if (!v.semail || !v.spassword) { toast("Enter the store's email and password"); return false; }
          if (v.semail.toLowerCase() === account.email.toLowerCase()) { toast("You're already in this store"); return false; }
          url = "/api/signin"; body = { email: v.semail, password: v.spassword, remember: true };
        }
        btn.disabled = true;
        const label = btn.innerHTML; btn.textContent = mode === "create" ? "Creating your store…" : "Signing in…";
        (async () => {
          if (saveTimer) await saveNow();
          const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
          const data = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(data.error || "Something went wrong. Please try again.");
          try { localStorage.removeItem(ACCT_CACHE); } catch (e) { /* storage blocked */ }
          location.href = "/admin";
        })().catch((err) => { btn.disabled = false; btn.innerHTML = label; toast(err.message); });
        return false;
      },
    });
    return d;
  };
  if (acctBtn) {
    acctBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = acctMenu.hidden;
      if (!open) { closeAcct(); return; }
      acctMenu.hidden = false; acctBtn.setAttribute("aria-expanded", "true"); paintAcct();
      // Then check for changes (another store signed in or out)
      fetchAccounts().then(() => { if (!acctMenu.hidden) paintAcct(); });
    });
    acctMenu.addEventListener("click", async (e) => {
      const sw = e.target.closest("[data-switch]");
      if (sw) { switchTo(sw, sw.dataset.switch); return; }
      if (e.target.closest("[data-acct-add]")) { closeAcct(); addStoreDialog(); }
    });
    document.addEventListener("click", (e) => { if (!e.target.closest(".acct")) closeAcct(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeAcct(); });
  }

  // ---------- Phones: bottom tabs and the More sheet ----------
  const moreBtn = document.getElementById("more-btn"), moreSheet = document.getElementById("more-sheet");
  const WEBSITE_ROUTES = ["site", "site-nav", "site-pages", "site-sticky", "themes", "website", "pages", "navigation", "preferences"];
  const MORE_ROUTES = ["customers", "shipping", "categories", "discounts", "analytics", "marketing", "pages", "navigation", "preferences"];
  const setMore = (open) => {
    if (!moreSheet) return;
    moreSheet.hidden = !open; moreBtn.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("sheet-open", open);
    if (open) { const m = document.querySelector("[data-more-msgs]"), c = document.getElementById("msg-count"); if (m && c) m.textContent = c.textContent; }
  };
  const paintTabs = () => {
    const route = location.hash.replace(/^#\/?/, "").split("?")[0] || "home";
    const web = document.querySelector('.tabbar [data-tab="themes"]');
    if (web) web.classList.toggle("on", WEBSITE_ROUTES.includes(route) && !MORE_ROUTES.includes(route));
    if (moreBtn) moreBtn.classList.toggle("on", MORE_ROUTES.includes(route));
  };
  document.querySelectorAll("[data-more-open]").forEach((b) => b.addEventListener("click", () => setMore(true)));
  document.addEventListener("submit", (e) => {
    const f = e.target.closest(".m-search");
    if (!f) return;
    e.preventDefault();
    const top = document.getElementById("top-search");
    top.value = f.elements.q.value;
    top.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  // The calendar by the phone search opens the date-range list (after this tap's "click outside closes menus" has run)
  document.addEventListener("click", (e) => { if (e.target.closest("[data-m-filter]")) setTimeout(() => document.querySelector("#dd-range .top-select").click(), 0); });
  if (moreBtn) {
    moreBtn.addEventListener("click", () => setMore(moreSheet.hidden));
    moreSheet.addEventListener("click", (e) => {
      if (e.target === moreSheet) { setMore(false); return; }
      if (e.target.closest("a")) { setMore(false); return; }
      const b = e.target.closest("[data-more]");
      if (!b) return;
      setMore(false);
      const k = b.dataset.more;
      if (k === "stores") storesDialog();
      else if (k === "chat") document.getElementById("chat-fab").click();
      else if (k === "settings" || k === "billing" || k === "domain") openSettings(k === "settings" ? "general" : k);
      else if (k === "logout") document.getElementById("logout").click();
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !moreSheet.hidden) setMore(false); });
    // Phones: pull the page down from the top to refresh (the page scrolls inside .scroll, so the browser's own
    // pull-to-refresh can't happen; this brings it back)
    {
      const sc = document.querySelector(".scroll"), ptr = document.createElement("div");
      ptr.className = "ptr"; ptr.setAttribute("aria-hidden", "true"); ptr.innerHTML = icon("refresh");
      document.body.appendChild(ptr);
      let y0 = null, dy = 0, busy = false;
      const paint = () => {
        const d = Math.min(dy * .5, 90);
        ptr.style.transform = `translateY(${d - 44}px) rotate(${dy * 1.6}deg)`;
        ptr.style.opacity = String(Math.min(1, d / 40));
        ptr.classList.toggle("ready", d >= 60);
      };
      sc.addEventListener("touchstart", (e) => {
        if (busy || innerWidth > 760 || document.body.classList.contains("editor-open") || document.body.classList.contains("sheet-open") || sc.scrollTop > 0) return;
        y0 = e.touches[0].clientY; dy = 0; ptr.style.top = sc.getBoundingClientRect().top + "px";
      }, { passive: true });
      sc.addEventListener("touchmove", (e) => {
        if (y0 == null) return;
        dy = e.touches[0].clientY - y0;
        if (dy <= 0 || sc.scrollTop > 0) { dy = 0; ptr.style.opacity = "0"; return; }
        ptr.style.transition = "none"; paint();
      }, { passive: true });
      sc.addEventListener("touchend", () => {
        if (y0 == null) return;
        y0 = null; ptr.style.transition = "transform .2s, opacity .2s";
        if (Math.min(dy * .5, 90) >= 60) {
          busy = true; ptr.classList.add("spin"); ptr.style.transform = "translateY(16px)";
          setTimeout(() => location.reload(), 350);
        } else { ptr.style.transform = ""; ptr.style.opacity = "0"; ptr.classList.remove("ready"); }
        dy = 0;
      });
    }
    // Pull the sheet down to close it (from its top, or anywhere once its list is scrolled to the top)
    const morePanel = moreSheet.querySelector(".more-panel");
    let y0 = null, dy = 0;
    morePanel.addEventListener("touchstart", (e) => { if (morePanel.scrollTop > 0) return; y0 = e.touches[0].clientY; dy = 0; morePanel.style.transition = "none"; }, { passive: true });
    morePanel.addEventListener("touchmove", (e) => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); morePanel.style.transform = dy ? `translateY(${dy}px)` : ""; }, { passive: true });
    morePanel.addEventListener("touchend", () => {
      if (y0 == null) return;
      y0 = null;
      if (dy > 80) { morePanel.style.transition = "transform .2s"; morePanel.style.transform = "translateY(100%)"; setTimeout(() => { setMore(false); morePanel.style.transform = ""; morePanel.style.transition = ""; }, 180); }
      else { morePanel.style.transition = "transform .2s"; morePanel.style.transform = ""; }
    });
    window.addEventListener("hashchange", () => { setMore(false); paintTabs(); });
    paintTabs();
  }

  // ---------- Helpers ----------
  const ORDER_STATUS = { Pending: "yellow", Paid: "blue", Shipped: "purple", Delivered: "green", Cancelled: "red" };
  const PAYMENT_LABEL = SiteKit.PAYMENTS;
  // The Checkout page shows the payment methods turned on in Settings → Payments
  // ... and the store owner's own methods. Settings → Payments shows the four common ones as switches.
  const checkoutPays = () => {
    const pg = store.pages.find((p) => p.system === "checkout"), sec = pg && pg.sections.find((x) => x.type === "checkout");
    return sec ? sec.content.payMethods : null;
  };
  // A method counts by its English or Bangla name (a Bangla Checkout page says বিকাশ for bKash)
  const hasPay = (list, k) => { const names = [PAYMENT_LABEL[k], SiteKit.PAYMENTS_BN[k]].map((x) => x.toLowerCase()); return list.findIndex((m) => names.includes(String(m.label || "").trim().toLowerCase())); };
  const syncPayments = () => { const list = checkoutPays(); if (list) Object.keys(PAYMENT_LABEL).forEach((k) => { store.settings.payments[k] = hasPay(list, k) >= 0; }); };
  syncPayments();
  // The Checkout page is part of every website, so it doesn't count toward the plan's pages
  // ---------- Customers ----------
  const DISTRICTS = ["Dhaka", "Chattogram", "Gazipur", "Narayanganj", "Sylhet", "Rajshahi", "Khulna", "Barishal", "Rangpur", "Mymensingh", "Cumilla", "Cox's Bazar", "Bogura", "Jashore", "Narsingdi", "Savar", "Tangail", "Feni", "Noakhali", "Brahmanbaria", "Dinajpur", "Pabna", "Kushtia", "Faridpur", "Manikganj", "Munshiganj", "Kishoreganj", "Jamalpur", "Habiganj", "Moulvibazar", "Sunamganj", "Chandpur", "Lakshmipur", "Bhola", "Patuakhali", "Pirojpur", "Satkhira", "Bagerhat", "Natore", "Naogaon", "Chapainawabganj", "Sirajganj", "Joypurhat", "Gaibandha", "Kurigram", "Lalmonirhat", "Nilphamari", "Thakurgaon", "Panchagarh", "Netrokona", "Sherpur", "Madaripur", "Shariatpur", "Gopalganj", "Rajbari", "Magura", "Narail", "Jhenaidah", "Chuadanga", "Meherpur", "Barguna", "Jhalokathi", "Rangamati", "Khagrachari", "Bandarban"];
  // Phone numbers compare as 01XXXXXXXXX (drops +88 and spaces/dashes)
  const normPhone = (x) => { const d = String(x || "").replace(/\D/g, ""); return d.startsWith("880") ? d.slice(2) : d; };
  const validBDPhone = (x) => /^01[3-9]\d{8}$/.test(normPhone(x));
  // A customer's orders: same phone number, or the same name when there's no phone to go by
  const customerOrders = (c) => {
    const ph = normPhone(c.phone);
    return store.orders.filter((o) => (ph && normPhone(o.phone) === ph) || (!(ph && normPhone(o.phone)) && String(o.customer || "").toLowerCase() === String(c.name || "").toLowerCase()));
  };
  const customerStats = (c) => {
    const os = customerOrders(c), kept = os.filter((o) => o.status !== "Cancelled");
    return { count: kept.length, spent: sales(os) };
  };

  // ---------- Discounts ----------
  // How many orders used a code (cancelled ones don't count)
  const discountUses = (d) => store.orders.filter((o) => o.status !== "Cancelled" && o.discount && o.discount.code === d.code).length;
  const discountsForSite = () => store.discounts.map((d) => ({ ...d, used: discountUses(d) }));
  const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  // What a code gives, in a few words: "20% off up to ৳500", "৳200 off", "Free delivery"
  const discountText = (d) => d.type === "shipping" ? "Free delivery" : d.type === "percent" ? `${d.value}% off${d.max ? ` up to ${taka(d.max)}` : ""}` : `${taka(d.value)} off`;
  const discountState = (d) => {
    const today = todayISO();
    if (d.active === false) return ["Paused", "gray"];
    if (d.starts && d.starts > today) return ["Scheduled", "blue"];
    if (d.ends && d.ends < today) return ["Expired", "gray"];
    if (d.limit && discountUses(d) >= d.limit) return ["Used up", "yellow"];
    return ["Active", "green"];
  };
  // The website isn't live, or it changed after the last publish
  const unpublished = () => !store.published || !!(store.siteSavedAt && store.publishedAt && store.siteSavedAt > store.publishedAt);
  // Page links: unique, and never one the dashboard or the website itself uses
  const RESERVED_SLUGS = ["admin", "api", "media", "assets", "master-admin", "checkout"];
  const slugify = (x) => String(x || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const slugTaken = (slug, except) => RESERVED_SLUGS.includes(slug) || store.pages.some((p) => p !== except && p.slug === slug);
  const uniqueSlug = (title, except) => {
    const base = slugify(title) || "page";
    let slug = base, n = 2;
    while (slugTaken(slug, except)) slug = `${base}-${n++}`;
    return slug;
  };
  // Older stores could have two pages with the same link (e.g. a second "checkout"): give the extra one its own
  {
    const seen = new Set();
    store.pages.forEach((p) => {
      if (p.locked) { seen.add(p.slug); return; }
      if (seen.has(p.slug) || RESERVED_SLUGS.includes(p.slug)) { const base = p.slug || "page"; let n = 2; while (seen.has(`${base}-${n}`) || store.pages.some((x) => x.slug === `${base}-${n}`)) n++; p.slug = `${base}-${n}`; }
      seen.add(p.slug);
    });
  }
  const pageCount = () => store.pages.filter((p) => !p.system).length;
  // Navigation: the promotional banner and the buttons on the right of the header
  // Navigation is split in three tabs, so there's only one thing on screen at a time
  let navTab = "menu";
  const navSwitch = (k, on, label) => `<label class="switch"><input type="checkbox" data-nk="${k}" ${on ? "checked" : ""} aria-label="${esc(label)}"><i></i></label>`;
  // The promotional banner: on/off, message, link and color
  const navBanner = () => {
    const a = store.site.header.announcement, accent = store.site.accent;
    const cur = SiteKit.ANNOUNCE_COLORS.some(([, , bg]) => (bg || "") === (a.bg || "")) ? a.bg || "" : "custom";
    return `<div class="card nv-card">
      <div class="nv-row"><span class="nv-row-text"><b>Show the banner</b><small>A short message at the very top of every page</small></span>${navSwitch("announcement.show", a.show, "Show the banner")}</div>
      <div class="nv-fields${a.show ? "" : " off"}">
        <div class="field"><label for="nx-text">Message</label><input class="input" id="nx-text" data-nk="announcement.text" maxlength="90" value="${esc(a.text || "")}" placeholder="Free delivery on orders over ৳2,000"></div>
        <div class="field"><label for="nx-link">Link when tapped <span class="muted">(optional)</span></label><input class="input" id="nx-link" data-nk="announcement.link" maxlength="200" value="${esc(a.link || "")}" placeholder="/shop"></div>
        <div class="field"><label>Color</label><div class="nx-colors">
          ${SiteKit.ANNOUNCE_COLORS.map(([, name, bg, tx]) => `<button type="button" class="${cur === (bg || "") ? "on" : ""}" data-ann="${bg},${tx}" title="${name}" aria-label="${name}"><i style="background:${bg || esc(accent)};color:${tx || (SiteKit.isDark(accent) ? "#fff" : "#111")}">Aa</i><span>${name}</span></button>`).join("")}
          <label class="nx-custom ${cur === "custom" ? "on" : ""}" title="Pick your own color"><input type="color" data-ann-custom value="${esc(a.bg || accent)}" aria-label="Pick your own color"><i></i><span>Custom</span></label>
        </div></div>
      </div>
    </div>`;
  };
  // The buttons on the right of the header: one tile each, tap to turn on or off
  const navButtons = () => {
    const h = store.site.header, b = (h.buttons ||= {}), cta = (h.cta ||= { show: false, text: "Shop now", link: "/shop" });
    const waOk = (store.site.social && store.site.social.whatsapp) || store.site.phone, phoneOk = store.site.phone;
    const tiles = [
      ["search", icon("search"), "Search", h.search], ["account", icon("user"), "Account", h.account], ["cart", icon("cart"), "Cart", h.cart],
      ["buttons.wishlist", icon("heart"), "Wishlist", b.wishlist], ["buttons.track", icon("truck"), "Track order", b.track],
      ["buttons.whatsapp", SiteKit.socialIcon("whatsapp"), "WhatsApp", b.whatsapp, waOk ? "" : "Add a number in Preferences"],
      ["buttons.phone", icon("phone"), "Call us", b.phone, phoneOk ? "" : "Add a number in Preferences"],
      ["cta.show", '<span class="hb-btn"></span>', "Button", cta.show],
    ];
    return `<div class="card nv-card">
      <p class="nv-hint">Tap to turn a button on or off.</p>
      <div class="hb-grid">${tiles.map(([k, ico, name, on, warn]) => `<label class="hb-tile${on ? " on" : ""}"><input type="checkbox" data-nk="${k}" ${on ? "checked" : ""}><span class="hb-ico">${ico}</span><b>${name}</b>${warn && on ? `<small>${warn}</small>` : ""}<i class="hb-check">${icon("check")}</i></label>`).join("")}</div>
      ${cta.show ? `<div class="hb-cta"><div class="field"><label for="nx-cta">Button text</label><input class="input" id="nx-cta" data-nk="cta.text" maxlength="24" value="${esc(cta.text || "")}" placeholder="Shop now"></div><div class="field"><label for="nx-cta-link">Button link</label><input class="input" id="nx-cta-link" data-nk="cta.link" maxlength="200" value="${esc(cta.link || "")}" placeholder="/shop"></div></div>` : ""}
    </div>`;
  };
  // Dropdown style cards: zoom in on the open dropdown. Every card is the same height;
  // the dropdown is scaled to fit it and centred.
  const cropStyleFrames = (view) => view.querySelectorAll(".ms-frame:not([data-crop])").forEach((f) => {
    const shot = f.parentElement;
    const crop = () => {
      const d = f.contentDocument, panel = d && d.querySelector(".dd.open .dd-in");
      if (!panel || !f.isConnected) return;
      const r = panel.getBoundingClientRect(), W = f.parentElement.clientWidth, H = r.bottom + 18;
      const k = Math.min(0.75, W / (r.width + 48), f.parentElement.clientHeight / H);
      const x0 = r.left + r.width / 2 - W / (2 * k);
      f.style.height = H + "px"; f.style.transform = `scale(${k}) translateX(${-x0}px)`;
    };
    f.dataset.crop = "1";
    f.addEventListener("load", crop); crop();
    new ResizeObserver(crop).observe(shot);
  });
  // The menu as rows: each top item, then the items in its dropdown
  const menuRows = () => {
    const menu = store.pages.filter((p) => p.inNav);
    const top = menu.filter((p) => !p.parent || !menu.some((x) => x.id === p.parent && !x.parent));
    return top.flatMap((p) => [{ p, child: false }, ...menu.filter((x) => x.parent === p.id && !top.includes(x)).map((x) => ({ p: x, child: true }))]);
  };
  // Save the menu from rows in order; a dropdown item belongs to the top item above it
  const saveMenu = (rows) => {
    let top = null;
    rows.forEach((r) => { if (r.child && top) r.p.parent = top.id; else { delete r.p.parent; top = r.p; } });
    store.pages = [...rows.map((r) => r.p), ...store.pages.filter((p) => !p.inNav)];
    touchSite(); persist(); go();
  };
  // ---------- Website (the Website tab on phones): Edit Nav, Edit Pages, Edit Sticky ----------
  // Every screen shows the real website live, at the size picked here (shared by the three screens)
  const curRoute = () => location.hash.replace(/^#\/?/, "").split("?")[0];
  // The top of each screen: back, title and Publish
  // back: an address, or "pages" for Edit Pages' own list (a page is open)
  // review: a Review button beside Publish that opens the website as visitors see it
  const wsTop = (title, back = "#/site", review = false) => `<div class="page ws-page"><div class="ws-top">
      ${back === "pages" ? `<button type="button" class="ws-back" data-wp-back aria-label="All pages" title="All pages">${icon("arrowLeft")}</button>` : `<a class="ws-back" href="${back}" aria-label="Back" title="Back">${icon("arrowLeft")}</a>`}<h1>${esc(title)}</h1>
      ${review ? `<button type="button" class="btn ws-review" data-action="view-store" title="See your website as visitors do">${icon("eye")}<span>Review</span></button>` : ""}<button type="button" class="btn btn-primary ws-publish${unpublished() ? " has-changes" : ""}" data-action="publish" title="${unpublished() ? "You have changes that aren't live yet" : "Your website is up to date"}">${icon("send")}<span>Publish</span></button>
    </div>`;
  // A live preview box: the page at its real width (data-w), scaled down to fit.
  // fit="content" grows the box to the page's height (the header preview); otherwise the page scrolls inside the box.
  const wsScreen = (html, w, cls = "", fit = "") => `<div class="ws-screen ${cls}" data-w="${w}"${fit ? ` data-fit="${fit}"` : ""}><div class="ws-inner"><iframe class="ws-frame" srcdoc="${esc(html)}" title="Website preview" tabindex="-1"></iframe></div></div>`;
  const wsFit = (sc) => {
    const cw = sc.clientWidth, W = sc.dataset.w === "auto" ? cw : Number(sc.dataset.w) || 1280;
    if (!cw) return;
    const content = sc.dataset.fit === "content";
    // Small screens: a computer-wide header stays readable (at least half size) and scrolls sideways
    const k = content ? Math.min(1, Math.max(cw / W, 0.5)) : Math.min(1, cw / W);
    const inner = sc.querySelector(".ws-inner");
    let h = 0;
    sc.querySelectorAll("iframe").forEach((f) => {
      f.style.width = W + "px"; f.style.transform = `scale(${k})`;
      // The box takes the height of the preview on show; one still loading behind it doesn't count,
      // so the box never shrinks for a moment and makes the screen jump
      if (content) { const d = f.contentDocument, ht = d && d.body ? d.body.scrollHeight : 0; if (ht) f.style.height = ht + "px"; if (ht && f.style.visibility !== "hidden") h = ht; }
      else f.style.height = sc.clientHeight / k + "px";
    });
    inner.style.width = W * k + "px";
    if (content && h) inner.style.height = Math.ceil(h * k) + "px";
  };
  // Links and buttons in a preview don't go anywhere
  const wsGuard = (f) => { const d = f.contentDocument; if (d && !d.wsGuarded) { d.wsGuarded = true; d.addEventListener("click", (e) => { if (e.target.closest("a, button, form, input")) e.preventDefault(); }, true); } };
  let wsRO = null;
  const wsWatch = (sc) => {
    const f = sc.querySelector("iframe");
    f.addEventListener("load", () => { wsFit(sc); if (!sc.classList.contains("ws-site")) wsGuard(f); if (sc.onFit) sc.onFit(); });
    wsFit(sc); wsRO.observe(sc);
  };
  const wsMount = (view) => {
    if (wsRO) wsRO.disconnect();
    wsRO = new ResizeObserver((es) => es.forEach((e) => { wsFit(e.target); if (e.target.onFit) e.target.onFit(); }));
    view.querySelectorAll(".ws-screen").forEach(wsWatch);
  };
  // A new preview loads behind the current one and takes its place when ready (no white flash, same scroll)
  const wsSwap = (sc, html, w) => {
    if (!sc) return;
    const cur = [...sc.querySelectorAll("iframe")].pop();
    if (w) sc.dataset.w = w;
    if (cur.getAttribute("srcdoc") === html) { wsFit(sc); return; }
    const y = cur.contentWindow ? cur.contentWindow.scrollY : 0;
    const next = cur.cloneNode(false);
    next.style.visibility = "hidden";
    next.addEventListener("load", () => {
      if (!next.isConnected || next !== [...sc.querySelectorAll("iframe")].pop()) return;
      sc.querySelectorAll("iframe").forEach((x) => { if (x !== next) x.remove(); });
      wsFit(sc); if (!sc.classList.contains("ws-site")) wsGuard(next);
      if (y && next.contentWindow) next.contentWindow.scrollTo(0, y);
      next.style.visibility = "";
      if (sc.onFit) sc.onFit();
    }, { once: true });
    next.srcdoc = html;
    sc.querySelector(".ws-inner").appendChild(next);
    wsFit(sc);
  };
  const pageDoc = (p, o = {}) => SiteKit.documentHTML(store.site, store.pages, { thumb: true, page: p, products: store.products, ...o });
  // Pages in the menu bar (not counting dropdown items): a website shows 5 at most
  const MENU_MAX = 5;
  const menuTopCount = () => menuRows().filter((r) => !r.child).length;
  const addToMenu = (pg) => {
    if (menuTopCount() >= MENU_MAX) { toast(`Your menu holds ${MENU_MAX} pages. Take one out first, or put pages in a dropdown in Edit Nav.`); return false; }
    pg.inNav = true; delete pg.parent;
    store.pages = [...store.pages.filter((p) => p.inNav && p !== pg), pg, ...store.pages.filter((p) => !p.inNav)];
    return true;
  };
  const removeFromMenu = (pg) => { pg.inNav = false; delete pg.parent; store.pages.forEach((p) => { if (p.parent === pg.id) delete p.parent; }); };
  // Navigation: the header preview (the first dropdown open)
  const navDocHTML = (o = {}) => SiteKit.documentHTML(store.site, store.pages, { thumb: true, page: store.pages[0], products: store.products, headerOnly: true, ddOpenFirst: menuRows().some((r) => r.child), ...o });

  // Edit Pages: a page's settings in one small window. A page is a menu page, a landing page
  // (outside the menu, can hide the header and sticky bar) or the checkout page.
  const wsOpt = (name, label, sub, on) => `<label class="wpd-opt"><span><b>${label}</b><small>${sub}</small></span><span class="switch"><input type="checkbox" name="${name}" ${on ? "checked" : ""}><i></i></span></label>`;
  const wsKinds = (cur) => `<div class="wpd-kinds">${[["menu", "pages", "Menu page", "In the menu"], ["landing", "rocket", "Landing page", "Outside the menu"]].map(([k, ic, l, sub]) => `<label class="wpd-kind"><input type="radio" name="kind" value="${k}" ${cur === k ? "checked" : ""}>${icon(ic)}<b>${l}</b><small>${sub}</small></label>`).join("")}</div>`;
  const wsLandingOpts = (pg) => `<div class="wpd-opts" data-landing>${wsOpt("header", "Header", "The banner, logo and menu at the top", !pg || !pg.hideHeader)}${wsOpt("mbar", "Sticky bar", "The bar at the bottom of the screen", !pg || !pg.hideMbar)}</div>`;
  // The header and sticky bar switches only show for landing pages
  const wsKindSwitch = (form) => { const sync = () => { const l = form.querySelector("[data-landing]"); if (l) l.hidden = (form.querySelector('input[name="kind"]:checked') || {}).value !== "landing"; }; form.addEventListener("change", sync); sync(); };
  const wsPageSettings = (pg) => {
    if (!pg) return;
    const kind = pg.system ? "checkout" : pg.inNav ? "menu" : "landing";
    dialog({
      title: "Page settings",
      submit: "Save",
      body: `<div class="field"><label>Name</label><input class="input" name="title" required maxlength="40" value="${esc(pg.title)}"></div>
        <div class="field"><label>Link</label><div class="slug-field"><span>/</span><input class="input" name="slug" maxlength="60" value="${esc(pg.slug)}" ${pg.locked ? "disabled" : 'placeholder="about-us"'} spellcheck="false" autocomplete="off"></div></div>
        ${pg.system ? '<p class="muted small">The checkout page is where customers order. Its link stays /checkout.</p>' : `<div class="field"><label>Page type</label>${wsKinds(kind)}</div>${wsLandingOpts(pg)}`}
        ${pg.locked ? "" : `<button type="button" class="btn btn-danger-soft wpd-del" data-wpd-del>${icon("trash")}Delete this page</button>`}`,
      onSubmit: (v) => {
        if (!pg.locked) {
          const slug = slugify(v.slug);
          if (!slug) { toast("Please add a link, e.g. about-us"); return false; }
          if (slug !== pg.slug && slugTaken(slug, pg)) { toast(RESERVED_SLUGS.includes(slug) ? `/${slug} is used by Shopilier — please pick another link` : `Another page already uses /${slug}`); return false; }
          pg.slug = slug;
        }
        if (!pg.system) {
          if (v.kind === "menu") {
            if (!pg.inNav && !addToMenu(pg)) return false;
            delete pg.hideHeader; delete pg.hideMbar;
          } else {
            if (pg.inNav) removeFromMenu(pg);
            pg.hideHeader = !v.header; pg.hideMbar = !v.mbar;
          }
        }
        pg.title = v.title;
        touchSite(); persist(); go(); toast("Page saved");
      },
      onOpen: (form) => {
        wsKindSwitch(form);
        const del = form.querySelector("[data-wpd-del]");
        if (del) del.addEventListener("click", () => { form.querySelector("[data-close]").click(); actions["delete-page"]({ dataset: { id: pg.id } }); });
      },
    });
  };
  // A new page is either a blank page or a landing page: a ready page that sells a product, with the product
  // and its order button, a video, reasons to buy, reviews, questions and the order form, all on one page
  const ptypeCards = (cur) => `<div class="wpd-kinds np-types">${[["page", "pages", "Page", "A blank page you build yourself"], ["landing", "rocket", "Landing page", "Product, video and order form, ready to sell"]]
    .map(([k, ic, l, sub]) => `<label class="wpd-kind"><input type="radio" name="ptype" value="${k}" ${cur === k ? "checked" : ""}>${icon(ic)}<b>${l}</b><small>${sub}</small></label>`).join("")}</div>`;
  const lpProductField = () => {
    const list = store.products.filter((p) => p.status !== "draft");
    return `<div class="field np-product" data-lp-only><label>Product to sell</label>${list.length
      ? `<select class="select" name="product">${list.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} · ${taka(p.price)}</option>`).join("")}</select><small class="np-hint">You can add up to 3 products, a video and reviews on the page after.</small>`
      : `<p class="np-hint">You have no products yet. Add one in Products, then pick it on the page.</p>`}</div>`;
  };
  // The product picker (and the header and sticky bar switches) show only for a landing page
  const ptypeSync = (form) => {
    const sync = () => {
      const lp = (form.querySelector('input[name="ptype"]:checked') || {}).value === "landing";
      form.querySelectorAll("[data-lp-only]").forEach((el) => { el.hidden = !lp; });
      const t = form.querySelector('input[name="title"]');
      if (t) t.placeholder = lp ? "e.g. Eid offer" : "e.g. About us";
    };
    form.addEventListener("change", sync); sync();
  };
  // A landing page's sections; its order form asks the same questions and charges the same delivery as Checkout
  const landingFor = (np, productId) => {
    const co = store.pages.find((p) => p.system === "checkout"), sec = co && co.sections.find((x) => x.type === "checkout");
    np.sections = SiteKit.landingSections({ site: store.site, products: store.products }, productId, sec && sec.content);
  };
  // A new menu page or landing page, then straight into editing it
  const wsAddPage = (kind) => {
    if (!withinLimit(plan().pages, pageCount())) { toast(`Your ${plan().name} plan allows ${plan().pages} pages — upgrade to add more`); return; }
    if (kind === "menu" && menuTopCount() >= MENU_MAX) { toast(`The menu holds ${MENU_MAX} pages. Add a landing page instead.`); return; }
    dialog({
      title: kind === "menu" ? "New menu page" : "New landing page",
      submit: "Create page",
      body: `${kind === "landing" ? ptypeCards("landing") : ""}<div class="field"><label>Page name</label><input class="input" name="title" required maxlength="40" placeholder="${kind === "menu" ? "e.g. About us" : "e.g. Eid offer"}"></div>${kind === "landing" ? lpProductField() + wsLandingOpts(null) : ""}`,
      onOpen: (form) => { if (kind === "landing") ptypeSync(form); },
      onSubmit: (v) => {
        const np = { id: uid("pg"), title: v.title, slug: uniqueSlug(v.title), inNav: false };
        if (kind === "landing" && v.ptype === "landing") landingFor(np, v.product);
        else np.sections = SiteKit.pageSections(np, { site: store.site, products: store.products });
        store.pages.push(np);
        if (kind === "menu") addToMenu(np);
        else { np.hideHeader = !v.header; np.hideMbar = !v.mbar; }
        touchSite(); persist(); toast("Page created");
        location.hash = `#/website?page=${np.id}&split=1`;
      },
    });
  };
  // A live preview whose parts can be tapped: outline(d) marks the chosen part, tap(target) picks one
  const wsParts = (sc, css, outline, tap) => () => sc.querySelectorAll("iframe").forEach((f) => {
    const d = f.contentDocument;
    if (!d || !d.body) return;
    if (!d.wsParts) {
      d.wsParts = true;
      d.head.insertAdjacentHTML("beforeend", `<style>${css}</style>`);
      d.addEventListener("click", (e) => tap(e.target), true);
    }
    outline(d);
  });
  // Edit Nav: the header at the phone's own size, and one card for the part being edited
  const navPhoneDoc = () => SiteKit.documentHTML(store.site, store.pages, { thumb: true, page: store.pages[0], products: store.products, headerOnly: true });
  const MN_TABS = [["banner", "megaphone", "Banner"], ["logo", "image", "Logo"], ["buttons", "cart", "Icons"], ["menu", "menu", "Menu"], ["search", "search", "Search"]];
  let mnTab = "banner";
  const mnRow = (k, on, label, sub) => `<div class="nv-row"><span class="nv-row-text"><b>${label}</b><small>${sub}</small></span>${navSwitch(k, on, label)}</div>`;
  const wsNavCard = () => {
    const h = store.site.header, x = (h.buttons ||= {}), cta = (h.cta ||= { show: false, text: "Shop now", link: "/shop" });
    if (mnTab === "banner") return `<section class="card mn-card mn-banner">${navBanner().replace(/^<div class="card nv-card">|<\/div>\s*$/g, "")}</section>`;
    if (mnTab === "logo") {
      const logo = SiteKit.safeImg(h.logo), name = store.site.name || "";
      return `<section class="card mn-card">
        <div class="mn-logo"><span class="mn-logo-img">${logo ? `<img src="${esc(logo)}" alt="">` : `<b>${esc((name || "S").slice(0, 1).toUpperCase())}</b>`}</span>
          <div class="mn-logo-t"><b>Logo</b><small>A square image works best (512 × 512)</small>
            <div class="mn-logo-btns"><label class="btn btn-sm mn-upload">${icon("plus")}${logo ? "Replace" : "Upload"}<input type="file" accept="image/*" data-logo hidden></label>${logo ? `<button type="button" class="btn btn-sm btn-danger-soft" data-logo-clear>Remove</button>` : ""}</div></div></div>
        <div class="field"><label for="mn-name">Website name</label><input class="input" id="mn-name" data-site-name maxlength="40" value="${esc(name)}" placeholder="Your store"></div>
        ${logo ? mnRow("hideName", h.hideName, "Logo only", "Hide the name beside the logo") : ""}
      </section>`;
    }
    if (mnTab === "buttons") {
      const waOk = (store.site.social && store.site.social.whatsapp) || store.site.phone, phoneOk = store.site.phone;
      const tiles = [["account", icon("user"), "Account", h.account], ["cart", icon("cart"), "Cart", h.cart], ["buttons.wishlist", icon("heart"), "Wishlist", x.wishlist], ["buttons.track", icon("truck"), "Track order", x.track],
        ["buttons.whatsapp", SiteKit.socialIcon("whatsapp"), "WhatsApp", x.whatsapp, waOk ? "" : "Add a number in Preferences"], ["buttons.phone", icon("phone"), "Call us", x.phone, phoneOk ? "" : "Add a number in Preferences"],
        ["cta.show", '<span class="hb-btn"></span>', "Button", cta.show]];
      return `<section class="card mn-card"><div class="wl-head"><div><b>Icons on the right</b><small>Tap to turn one on or off</small></div></div>
        <div class="wsk-btns mn-icons">${tiles.map(([k, ico, name, on, warn]) => `<label class="wsk-btn${on ? " on" : ""}"><input type="checkbox" data-nk="${k}" ${on ? "checked" : ""}><span class="wsk-btn-ico">${ico}</span><b>${name}</b>${warn && on ? `<small>${warn}</small>` : ""}</label>`).join("")}</div>
        ${cta.show ? `<div class="field"><label for="mn-cta">Button text</label><input class="input" id="mn-cta" data-nk="cta.text" maxlength="24" value="${esc(cta.text || "")}" placeholder="Shop now"></div>
          <div class="field"><label for="mn-cta-link">Button link</label><input class="input" id="mn-cta-link" data-nk="cta.link" maxlength="200" value="${esc(cta.link || "")}" placeholder="/shop"></div>` : ""}
      </section>`;
    }
    if (mnTab === "search") return `<section class="card mn-card">
        ${mnRow("search", h.search, "Search", "Customers can search your products")}
        ${h.search ? mnRow("searchBar", h.searchBar, "Search box", "A wide box under the logo (off: just an icon)") : ""}
        ${h.search && h.searchBar ? `<div class="field"><label for="mn-st">Text in the box</label><input class="input" id="mn-st" data-nk="searchText" maxlength="60" value="${esc(h.searchText || "")}" placeholder="Search products…"></div>` : ""}
      </section>`;
    // Menu
    const rows = menuRows(), full = menuTopCount() >= MENU_MAX;
    const list = rows.map(({ p, child }) => {
      const sibs = rows.filter((r) => r.child === child && (!child || r.p.parent === p.parent)), si = sibs.findIndex((r) => r.p === p);
      return `<div class="mn-row${child ? " child" : ""}">
        <span class="mn-t"><b>${esc(p.title)}</b><small>/${esc(p.slug)}${child ? " · in a dropdown" : ""}</small></span>
        <span class="mn-tools">
          <button type="button" data-action="nav-move" data-dir="-1" data-id="${p.id}" aria-label="Move up" ${si > 0 ? "" : "disabled"}>${icon("arrowUp")}</button>
          <button type="button" data-action="nav-move" data-dir="1" data-id="${p.id}" aria-label="Move down" ${si < sibs.length - 1 ? "" : "disabled"}>${icon("arrowDown")}</button>
          <button type="button" data-action="nav-edit" data-id="${p.id}" aria-label="Edit ${esc(p.title)}">${icon("edit")}</button>
          <button type="button" class="danger" data-action="nav-remove" data-id="${p.id}" aria-label="Remove ${esc(p.title)} from the menu">${icon("x")}</button>
        </span>
      </div>`;
    }).join("");
    return `<section class="card mn-card"><div class="wl-head"><div><b>Menu</b><small>${menuTopCount()}/${MENU_MAX} pages · opens from ☰ on phones</small></div></div>
        <div class="mn-list">${list || '<p class="wl-empty">Your menu is empty.</p>'}</div>
        ${full ? '<p class="wl-empty">The menu is full. Remove a page to add another.</p>' : `<button type="button" class="wl-add" data-mn-add>${icon("plus")}Add a page to the menu</button>`}
      </section>`;
  };
  // Edit Sticky: the bars to choose from, then what's on the bar
  const wsSwitch = (attr, on, label, sub) => `<label class="wp-opt"><span><b>${label}</b><small>${sub}</small></span><span class="switch"><input type="checkbox" ${attr} ${on ? "checked" : ""} aria-label="${esc(label)}"><i></i></span></label>`;
  // One look of the bar, drawn with the dashboard's own icons and this store's buttons and colours.
  // Plain HTML (no website loaded), so the list opens at once.
  const wsBarMock = (style) => {
    const mb = store.site.header.mbar, site = store.site, T = (x) => SiteKit.tr(site, x);
    const dark = style === "dark";
    const bg = mb.bg || (dark ? "#15171c" : "#ffffff"), fg = mb.text || (dark ? "#f3f4f6" : "#111111"), cta = mb.ctaBg || site.accent || "#0e7a4b";
    const waOn = mb.chat !== false && ((site.social && site.social.whatsapp) || site.phone);
    const item = (ic, label, cls = "") => `<span class="mk-i ${cls}">${ic}<em>${esc(label)}</em></span>`;
    const left = [mb.home !== false ? item(icon("home"), T("Home"), "on") : "", mb.shop !== false ? item(icon("bag"), T("Shop")) : ""].join("");
    const right = [mb.cart !== false ? item(icon("cart"), T("Cart")) : "", waOn ? item(SiteKit.socialIcon("whatsapp"), "WhatsApp", "wa") : "", mb.account ? item(icon("user"), T("Account")) : ""].join("");
    const ctaText = mb.cta || (style === "buy" || style === "center" ? (site.lang === "bn" ? "অর্ডার করুন" : "Order now") : "");
    const main = ctaText ? `<span class="mk-cta">${icon("bag")}<em>${esc(ctaText)}</em></span>` : "";
    return `<span class="mk mk-${style}${mb.shape === "float" ? " mk-float" : ""}" style="--b:${esc(bg)};--t:${esc(fg)};--c:${esc(cta)};--oc:${SiteKit.isDark(cta) ? "#fff" : "#111"}"><span class="mk-bar">${left}${main}${right}</span></span>`;
  };
  const wsLooks = () => {
    const mb = store.site.header.mbar;
    return SiteKit.MBAR_STYLES.map((x) => { const on = mb.show && (mb.style || "classic") === x.id; return `<button type="button" class="wsk-look${on ? " on" : ""}" data-mb-style="${x.id}" aria-pressed="${on}">
        ${wsBarMock(x.id)}
        <span class="wsk-look-name"><i class="wsk-radio"></i><span><b>${esc(x.name)}</b><small>${esc(x.text)}</small></span></span>
      </button>`; }).join("");
  };
  // Edit Sticky: the bar alone (always shown, even while it's off, so it can be set up), and one card per tab
  const WSK_TABS = [["look", "layers", "Look"], ["buttons", "grid", "Buttons"], ["main", "bag", "Main button"], ["colors", "palette", "Colours"], ["shape", "layout", "Shape"], ["pages", "pages", "Pages"]];
  let wskTab = "look";
  const wskDoc = () => { const mb = store.site.header.mbar; return SiteKit.documentHTML({ ...store.site, header: { ...store.site.header, mbar: { ...mb, show: true, where: "phone" } } }, store.pages, { thumb: true, mbarOnly: true, page: store.pages[0] }); };
  const wskCard = () => {
    const mb = store.site.header.mbar, seg = (k, opts) => `<div class="ed-seg wsk-seg">${opts.map(([v, l]) => `<button type="button" class="${(mb[k] || opts[0][0]) === v ? "on" : ""}" data-mb-set="${k}" data-v="${v}">${l}</button>`).join("")}</div>`;
    const off = mb.show ? "" : `<p class="wsk-off">${icon("eyeOff")}The sticky bar is off on your website. Turn it on under Look.</p>`;
    if (wskTab === "look") return `<section class="card wp-card">${wsSwitch('data-mb="show"', mb.show, "Show the sticky bar", "At the bottom of every page")}</section>
      <section class="card wp-card wsk-looks-card"><h3>Choose a look</h3><div class="wsk-looks">${wsLooks()}</div></section>`;
    if (wskTab === "buttons") {
      const waOk = (store.site.social && store.site.social.whatsapp) || store.site.phone;
      const btns = [["home", icon("home"), "Home", mb.home !== false], ["shop", icon("bag"), "Shop", mb.shop !== false], ["cart", icon("cart"), "Cart", mb.cart !== false],
        ["chat", SiteKit.socialIcon("whatsapp"), "WhatsApp", mb.chat !== false, waOk ? "" : "Add a number in Preferences"], ["account", icon("user"), "Account", !!mb.account]];
      return `${off}<section class="card wp-card"><h3>Buttons on the bar</h3><p class="wsk-hint">Tap to turn one on or off</p>
        <div class="wsk-btns">${btns.map(([k, ico, name, on, warn]) => `<label class="wsk-btn${on ? " on" : ""}"><input type="checkbox" data-mb="${k}" ${on ? "checked" : ""}><span class="wsk-btn-ico">${ico}</span><b>${name}</b>${warn && on ? `<small>${warn}</small>` : ""}</label>`).join("")}</div></section>`;
    }
    if (wskTab === "main") return `${off}<section class="card wp-card"><h3>Main button</h3><p class="wsk-hint">The big button in the bar. Leave the text empty for no main button.</p>
        <div class="field"><label for="mb-cta">Text</label><input class="input" id="mb-cta" data-mb-text="cta" maxlength="24" value="${esc(mb.cta || "")}" placeholder="Order now"></div>
        <div class="field"><label for="mb-link">Opens</label><input class="input" id="mb-link" data-mb-text="link" maxlength="200" value="${esc(mb.link || "")}" placeholder="/shop"></div></section>`;
    if (wskTab === "colors") {
      const color = (k, label, fb) => { const c = /^#[0-9a-f]{6}$/i.test(String(mb[k] || "")) ? mb[k] : ""; return `<div class="wsk-color"><label><input type="color" data-mb-color="${k}" value="${esc(c || fb)}" aria-label="${label}"><span><b>${label}</b><small>${c ? esc(c) : "Website colour"}</small></span></label>${c ? `<button type="button" class="btn btn-sm" data-mb-clear="${k}">Reset</button>` : ""}</div>`; };
      return `${off}<section class="card wp-card"><h3>Colours</h3>${color("bg", "Bar", "#ffffff")}${color("text", "Icons", "#111111")}${color("ctaBg", "Main button", store.site.accent || "#0e7a4b")}</section>`;
    }
    if (wskTab === "shape") return `${off}<section class="card wp-card"><h3>Shape</h3>${seg("shape", [["flat", "Bottom edge"], ["float", "Floating"]])}</section>`;
    return `${off}<section class="card wp-card"><h3>Pages with the bar</h3>
        <div class="wsk-pages">${store.pages.filter((p) => !p.system).map((p) => `<label class="wsk-page"><span>${esc(p.title)}<small>/${esc(p.slug)}</small></span><span class="switch"><input type="checkbox" data-mb-page="${p.id}" ${p.hideMbar ? "" : "checked"} aria-label="${esc(p.title)}"><i></i></span></label>`).join("")}</div></section>`;
  };
  const PAY_COLOR = { "Cash on delivery": "gray", bKash: "pink", Nagad: "orange", Card: "blue" };
  const sales = (orders) => orders.filter((o) => o.status !== "Cancelled").reduce((s, o) => s + o.total, 0);
  // Where the published website really opens: <sub-domain>.shopilier.com on the live site, /s/<sub-domain> on
  // this server elsewhere (local development, workers.dev)
  const onShopilier = () => /(^|\.)shopilier\.com$/.test(location.hostname);
  const liveUrl = () => onShopilier() ? `https://${store.settings.subdomain}.shopilier.com` : location.origin + "/s/" + encodeURIComponent(store.settings.subdomain || "");
  const siteUrl = () => store.settings.domain && store.settings.domainStatus === "connected" ? store.settings.domain : store.settings.subdomain + ".shopilier.com";
  const orderNo = (o) => "#" + o.number;

  // ---------- Shipping & Delivery ----------
  // Couriers with a merchant API (booked from the dashboard) and couriers whose tracking number is added by hand
  const COURIERS = {
    steadfast: { name: "Steadfast", color: "#00a86b", api: true, where: "Steadfast merchant panel → API (portal.packzy.com)" },
    pathao: { name: "Pathao Courier", color: "#e3262b", api: true, where: "Pathao merchant panel → Developers API (merchant.pathao.com)" },
    redx: { name: "RedX", color: "#d7262b", api: true, where: "RedX merchant panel → Developer API (redx.com.bd)" },
    paperfly: { name: "Paperfly", color: "#1b75bc" }, ecourier: { name: "eCourier", color: "#f7941d" },
    sundarban: { name: "Sundarban Courier", color: "#00843d" }, sapa: { name: "SA Paribahan", color: "#c4161c" },
  };
  const COURIER_FIELDS = {
    steadfast: [["apiKey", "API key"], ["secretKey", "Secret key"]],
    pathao: [["clientId", "Client ID"], ["clientSecret", "Client secret"], ["username", "Merchant email"], ["password", "Merchant password"]],
    redx: [["token", "API access token"]],
  };
  const bn = () => store.site.lang === "bn";
  const shipping = () => {
    if (!store.shipping) {
      const co = (store.pages.find((p) => p.system === "checkout")?.sections || []).find((x) => x.type === "checkout");
      const fromCheckout = co && Array.isArray(co.content.delivery) && co.content.delivery.length ? co.content.delivery.map((d) => ({ name: d.label, fee: Number(d.fee) || 0, days: "" })) : null;
      store.shipping = {
        zones: fromCheckout || (bn() ? [{ name: "ঢাকার ভেতরে", fee: 60, days: "১–২ দিন" }, { name: "ঢাকার আশেপাশে", fee: 100, days: "২–৩ দিন" }, { name: "ঢাকার বাইরে", fee: 120, days: "২–৪ দিন" }]
          : [{ name: "Inside Dhaka", fee: 60, days: "1–2 days" }, { name: "Dhaka suburbs", fee: 100, days: "2–3 days" }, { name: "Outside Dhaka", fee: 120, days: "2–4 days" }]),
        defaultCourier: "", weight: 0.5,
      };
    }
    return store.shipping;
  };
  // Connected couriers, from the server (the keys never come back)
  let couriers = null, couriersLoading = false;
  const loadCouriers = async (force) => {
    if ((couriers && !force) || couriersLoading) return couriers;
    couriersLoading = true;
    try { const r = await fetch("/api/couriers"); const d = await r.json(); if (!r.ok) throw new Error(d.error); couriers = d.couriers || {}; }
    catch (e) { couriers = couriers || {}; toast("Couldn't load your couriers. Check your connection."); }
    couriersLoading = false;
    return couriers;
  };
  const courierApi = async (method, path, body) => {
    const res = await fetch("/api/couriers" + path, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "The courier didn't answer. Please try again.");
    return data;
  };
  const courierBadge = (id) => { const c = COURIERS[id] || { name: id, color: "#667085" }; return `<span class="cr-logo" style="background:${c.color}">${esc(c.name.slice(0, 1))}</span>`; };
  const shipTag = (o) => o.shipment ? `<span class="tag dot ${/deliver/i.test(o.shipment.status) ? "green" : /cancel|return/i.test(o.shipment.status) ? "red" : "blue"}">${esc(o.shipment.status || "Sent")}</span>` : "";
  const zoneRow = (z, i) => `<div class="zn-row"><input class="input" name="zname" maxlength="40" value="${esc(z.name)}" placeholder="e.g. Inside Dhaka" aria-label="Area ${i + 1}">
    <input class="input" name="zfee" type="number" min="0" step="1" value="${esc(z.fee)}" aria-label="Charge for area ${i + 1}"><input class="input" name="zdays" maxlength="20" value="${esc(z.days || "")}" placeholder="1–2 days" aria-label="Delivery time for area ${i + 1}">
    <button type="button" class="icon-btn danger" data-zone-rm aria-label="Remove area" title="Remove">${icon("trash")}</button></div>`;
  // The customer's address from the order (website checkout answers) or their saved details
  const orderAddress = (o) => {
    const a = (o.answers || []).find((x) => x.type === "textarea");
    if (a) return a.value;
    const c = store.customers.find((x) => x.name === o.customer || (x.phone && x.phone === o.phone));
    return c ? [c.address, c.city].filter(Boolean).join(", ") : "";
  };
  const head = (title, desc, actions = "") => `<div class="page"><div class="page-head">${title ? `<div><h1>${title}</h1>${desc ? `<p>${desc}</p>` : ""}</div>` : ""}<div class="page-actions">${actions}</div></div>`;
  const statusTag = (s) => `<span class="tag dot ${ORDER_STATUS[s]}">${esc(s)}</span>`;
  const searchBox = (action, value, label) => `<label class="box-search">${icon("search")}<input data-action="${action}" value="${esc(value)}" placeholder="${label}" aria-label="${label}"></label>`;
  const limitCallout = (kind, used, limit) => limit == null ? "" : used >= limit
    ? `<div class="callout yellow"><span class="ico">${icon("alert")}</span><div><b>You've used all ${limit} ${kind} on the ${plan().name} plan.</b> <a class="u" href="#" data-settings="billing">Upgrade your plan</a> to add more.</div></div>`
    : "";
  const usage = (kind, used, limit) => limit == null ? `<span class="muted small">Unlimited ${kind}</span>` : `<span class="muted small">${used} / ${limit} ${kind}</span>`;

  // ---------- Home helpers ----------
  // Home shows a preset range (rolling days) or one calendar month, chosen in the top bar
  let period = { days: 30 };
  const RANGES = [[7, "Last 7 days"], [30, "Last 30 days"], [90, "Last 90 days"], [365, "Last 12 months"]];
  const monthName = (y, m) => new Date(y, m, 1).toLocaleString("en-GB", { month: "long", year: "numeric" });
  // from/to and the period before it, plus what the chart needs (number of days, end, offset to the previous period)
  const periodInfo = () => {
    const now = Date.now();
    if (period.month) {
      const { y, m } = period.month;
      const from = new Date(y, m, 1).getTime(), to = Math.min(new Date(y, m + 1, 1).getTime(), now);
      const prevFrom = new Date(y, m - 1, 1).getTime();
      return { from, to, prevFrom, prevTo: prevFrom + (to - from), days: Math.max(1, Math.ceil((to - from) / 864e5)), chartEnd: to - 1, span: from - prevFrom,
        vs: `vs. ${new Date(y, m - 1, 1).toLocaleString("en-GB", { month: "long" })}` };
    }
    const span = period.days * 864e5;
    return { from: now - span, to: now, prevFrom: now - 2 * span, prevTo: now - span, days: period.days, chartEnd: now, span, vs: `vs. previous ${period.days} days` };
  };
  // store.visitors holds the last 14 days, oldest first
  const visitorsBetween = (from, to) => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const n = store.visitors.length;
    return store.visitors.reduce((sum, v, i) => { const t = today.getTime() - (n - 1 - i) * 864e5; return t >= new Date(from).setHours(0, 0, 0, 0) && t < to ? sum + v : sum; }, 0);
  };
  const inPeriod = (orders, from, to) => orders.filter((o) => { const t = new Date(o.date).getTime(); return t >= from && t < to; });
  const delta = Dash.delta;
  // Share of this period's customers who had ordered before
  const returning = (orders, from) => {
    const names = [...new Set(orders.map((o) => o.customer.toLowerCase()))];
    if (!names.length) return 0;
    const counts = {};
    orders.forEach((o) => { const k = o.customer.toLowerCase(); counts[k] = (counts[k] || 0) + 1; });
    const back = names.filter((n) => counts[n] > 1 || store.orders.some((o) => o.customer.toLowerCase() === n && new Date(o.date).getTime() < from));
    return (back.length / names.length) * 100;
  };
  // Daily line chart for this period against the previous one (shared with the master dashboard)
  const lineChart = (days, now, span, valueFor, money = true) => Dash.lineChart(days, now, span, valueFor, money);
  // Website preview with the store's products
  const stamp = (d) => d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "Not yet";
  // Any change to the website itself (design, text, pages, menu, preferences)
  // It also means the website no longer matches any saved version
  const touchSite = () => { store.siteSavedAt = new Date().toISOString(); store.currentVersion = null; };

  // ---------- Versions & backups of the website ----------
  const MAX_BACKUPS = 20;
  const snapshot = () => JSON.parse(JSON.stringify({ site: store.site, pages: store.pages }));
  // store.currentVersion: id of the saved version the website matches right now (cleared by any edit)
  // Falls back to comparing content, so it's known even right after the page loads
  const currentBackup = () => {
    const byId = store.backups.find((b) => b.id === store.currentVersion);
    if (byId) return byId;
    const now = JSON.stringify({ site: store.site, pages: store.pages });
    return store.backups.find((b) => JSON.stringify(b.data) === now);
  };
  const addBackup = (name, kind) => {
    const b = { id: uid("v"), name, kind, at: new Date().toISOString(), template: store.site.template, data: snapshot() };
    store.backups.unshift(b);
    store.currentVersion = b.id;
    // Over the limit: drop the oldest automatic copy first, then the oldest backup
    while (store.backups.length > MAX_BACKUPS) {
      const i = store.backups.map((b) => b.kind).lastIndexOf("auto");
      store.backups.splice(i >= 0 ? i : store.backups.length - 1, 1);
    }
    return b;
  };
  // What a version is called in the list; automatic ones always get the same short name
  // A name you give a version (Rename) wins; otherwise automatic ones get a plain name
  // A backup's title is the name you gave it, or else its date in large text
  // (names the app used to fill in by itself count as no name)
  const DEFAULT_NAME = /^(backup|my saved copy|backup \d.*)$/i;
  const named = (b) => b.title || (b.kind === "manual" && b.name && !DEFAULT_NAME.test(b.name) ? b.name : "");
  const versionTitle = (b) => named(b) || new Date(b.at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).replace(" at ", ", ");
  const versionHow = (b) => (b.kind === "auto" ? "Saved automatically" : b.kind === "publish" ? "Saved when you published" : "Saved by you");
  // The active backup: the one your website matches; with unsaved edits, the one that's live
  const activeBackup = () => currentBackup() || (store.published ? store.backups.find((b) => b.id === store.liveVersion) || store.backups.find((b) => b.kind === "publish") : null);
  // "Today at 3:56 pm", "Yesterday at …", "25 Oct 2026 at …"
  const versionWhen = (d) => {
    const t = new Date(d), start = new Date(d); start.setHours(0, 0, 0, 0);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const diff = Math.round((today - start) / 864e5);
    return `${diff === 0 ? "Today" : diff === 1 ? "Yesterday" : day(d)} at ${t.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true })}`;
  };
  let showAllVersions = false;
  const closeVersionMenus = () => document.querySelectorAll(".v-menu").forEach((m) => { m.hidden = true; m.previousElementSibling.setAttribute("aria-expanded", "false"); });
  // Full-size and phone previews scale a real-width page down to fit their frame
  const fitPreviews = (root) => {
    const screens = root.querySelectorAll(".th-screen");
    const fit = () => screens.forEach((sc) => {
      const k = sc.clientWidth / Number(sc.dataset.w), f = sc.firstElementChild;
      f.style.transform = `scale(${k})`;
      f.style.height = (k ? sc.clientHeight / k : 0) + "px";
    });
    fit();
    const ro = new ResizeObserver(fit);
    screens.forEach((sc) => ro.observe(sc));
    return ro;
  };
  let previewObserver = null;
  const devicePreviews = (site, pages) => {
    const html = esc(SiteKit.documentHTML(site, pages, { thumb: true, products: store.products }));
    return `<div class="theme-stage">
      <div class="th-desktop"><div class="th-bar"><i></i><i></i><i></i><span>${esc(siteUrl())}</span></div><div class="th-screen" data-w="1280"><iframe class="th-canvas" style="width:1280px" srcdoc="${html}" title="Desktop preview" tabindex="-1" loading="lazy"></iframe></div></div>
      <div class="th-phone"><div class="th-screen" data-w="390"><iframe class="th-canvas" style="width:390px" srcdoc="${html}" title="Phone preview" tabindex="-1" loading="lazy"></iframe></div></div>
    </div>`;
  };
  const salesChart = (p) => lineChart(p.days, p.chartEnd, p.span, (from, to) => sales(inPeriod(store.orders, from, to)));
  const topProducts = (orders) => {
    if (!store.products.length) return `<p class="empty-note">No products yet. <a class="link" href="#/products" data-action="add-product">Add your first product</a></p>`;
    const sold = {};
    orders.filter((o) => o.status !== "Cancelled").forEach((o) => o.items.forEach((it) => {
      const s = sold[it.name] || (sold[it.name] = { qty: 0, revenue: 0 });
      s.qty += it.qty; s.revenue += it.qty * it.price;
    }));
    const list = store.products.map((p) => ({ p, ...(sold[p.name] || { qty: 0, revenue: 0 }) }))
      .sort((a, b) => b.revenue - a.revenue || b.qty - a.qty).slice(0, 4);
    return `<ul class="top-list">${list.map(({ p, qty, revenue }) => `<li><span class="top-img" style="background:${esc(p.color || "#eee")}">${icon("products")}</span><span class="t"><b>${esc(p.name)}</b><span>${qty} sold</span></span><span class="v">${taka(revenue)}</span></li>`).join("")}</ul>`;
  };


  const orderRows = (orders, compact = false) => orders.length ? orders.map((o) => `
    <tr>
      <td><button class="t-title" data-action="view-order" data-id="${o.id}">${orderNo(o)}</button>${compact ? "" : `<span class="sub">${o.items.map((it) => esc(it.name) + " × " + it.qty).join(", ")}</span>`}</td>
      <td><span class="t-title" style="font-weight:500">${avatar(o.customer, "sm")}${esc(o.customer)}</span></td>
      <td class="muted">${day(o.date)}</td>
      ${compact ? "" : `<td>${tag(o.payment, PAY_COLOR[o.payment] || "gray")}</td>`}
      <td class="t-right" style="font-weight:600;color:var(--ink)">${taka(o.total)}</td>
      <td>${compact ? statusTag(o.status) : `<select class="select" style="height:32px;width:auto;font-size:13px" data-action="order-status" data-id="${o.id}" data-status="${esc(o.status)}" aria-label="Order status">${Object.keys(ORDER_STATUS).map((s) => `<option${s === o.status ? " selected" : ""}>${s}</option>`).join("")}</select>`}</td>
      ${compact ? "" : `<td class="t-actions">${o.shipment ? "" : `<button class="icon-btn" data-action="ship-order" data-id="${o.id}" aria-label="Send to courier" title="Send to courier">${icon("truck")}</button>`}<button class="icon-btn" data-action="view-order" data-id="${o.id}" aria-label="View order">${icon("eye")}</button><button class="icon-btn danger" data-action="delete-order" data-id="${o.id}" aria-label="Delete order">${icon("trash")}</button></td>`}
    </tr>`).join("") : `<tr><td colspan="7" class="table-empty">No orders yet. They'll appear here as soon as customers buy.</td></tr>`;
  const orderTable = (orders, compact = false) => `<div class="table-wrap"><table class="table${compact ? "" : " t-orders"}">
      <thead><tr><th>Order</th><th>Customer</th><th>Date</th>${compact ? "" : "<th>Payment</th>"}<th class="t-right">Total</th><th>Status</th>${compact ? "" : '<th class="t-actions"></th>'}</tr></thead>
      <tbody>${orderRows(orders, compact)}</tbody></table></div>`;

  // ---------- Views ----------
  let shipTab = "All";
  let orderFilter = "All", orderSearch = "", productView = "table", productSearch = "", customerSearch = "";

  // Backups, newest first. The active one is highlighted in the brand green; each row has
  // Preview (opens it in a new tab) and a ⋯ menu with Publish, Rename and Delete.
  const versionList = () => {
    if (!store.backups.length) return `<div class="versions-empty">${icon("history")}<b>No backups yet</b><span>Click <b>Save a backup</b> to keep your website as it is now. A backup is also saved every time you publish.</span></div>`;
    const list = showAllVersions ? store.backups : store.backups.slice(0, 6), active = activeBackup();
    const rows = list.map((b) => {
      const on = b === active;
      return `<div class="version${on ? " current" : ""}">
        <span class="v-dot ${b.kind}">${icon(on ? "check" : b.kind === "publish" ? "rocket" : b.kind === "auto" ? "history" : "archive")}</span>
        <div class="v-text">
          <span class="v-title"><b>${esc(versionTitle(b))}</b>${on ? '<span class="v-badge">Active</span>' : ""}</span>
          <span class="muted small">${versionHow(b)}${named(b) ? ` · ${versionWhen(b.at)}` : ""}</span>
        </div>
        <div class="v-actions">
          <button class="btn btn-sm" data-action="preview-version" data-id="${b.id}" title="Open this backup in a new tab">${icon("external")}Preview</button>
          <div class="v-more">
            <button class="icon-btn" data-action="version-menu" data-id="${b.id}" aria-haspopup="menu" aria-expanded="false" aria-label="More options for ${esc(versionTitle(b))}" title="More options">${icon("dots")}</button>
            <div class="v-menu" role="menu" hidden>
              <button role="menuitem" data-action="publish-version" data-id="${b.id}">${icon("rocket")}<span><b>Publish</b><small>${b === currentBackup() ? "Put your website live as it is now" : "Bring this backup back and put it live"}</small></span></button>
              <button role="menuitem" data-action="rename-version" data-id="${b.id}">${icon("edit")}<span><b>Rename</b><small>Give this backup a name</small></span></button>
              <button role="menuitem" class="danger" data-action="delete-version" data-id="${b.id}">${icon("trash")}<span><b>Delete</b><small>Remove this backup for good</small></span></button>
            </div>
          </div>
        </div>
      </div>`;
    }).join("");
    const more = store.backups.length > 6 ? `<button class="versions-more" data-action="toggle-versions">${showAllVersions ? "Show fewer" : `Show all ${store.backups.length} backups`}${icon("chevronDown")}</button>` : "";
    return `<div class="versions">${rows}</div>${more}`;
  };
  // Make the website a saved version (the current website is kept first, unless it's already saved)
  const restoreVersion = (b) => {
    if (!currentBackup()) addBackup("", "auto");
    const data = JSON.parse(JSON.stringify(b.data));
    store.site = data.site; store.pages = data.pages;
    store.site.social ||= {}; store.site.seo ||= { title: "", description: "" };
    SiteKit.ensure(store.site, store.pages, { products: store.products });
    syncPayments();
    account.template = store.site.template;
    store.customized = true; touchSite(); store.currentVersion = b.id;
  };

  const routes = {
    home: {
      title: "Home",
      render: () => {
        const p = periodInfo();
        const cur = inPeriod(store.orders, p.from, p.to), prev = inPeriod(store.orders, p.prevFrom, p.prevTo);
        // Visitor numbers only go back 14 days, so compare only when the previous period fits inside them
        const visits = visitorsBetween(p.from, p.to);
        const visitsPrev = p.prevFrom >= Date.now() - 14 * 864e5 ? visitorsBetween(p.prevFrom, p.prevTo) : null;
        const vsText = `<span class="muted">${p.vs}</span>`;
        const stat = (label, value, ico, color, d) => `<div class="stat"><div class="stat-top"><span class="stat-label">${label}</span><span class="stat-ico ${color}">${icon(ico)}</span></div><div class="stat-value">${value}</div><div class="stat-delta">${d}</div></div>`;
        const curSales = sales(cur), prevSales = sales(prev);
        const ret = returning(cur, p.from), retPrev = returning(prev, p.prevFrom);
        return `<div class="page">
          ${store.published ? "" : `<div class="callout yellow"><span class="ico">${icon("rocket")}</span><div><b>Your website isn't live yet.</b> Customize it, then publish when you're ready.</div><a class="btn btn-sm btn-dark" href="#/website">Customize &amp; publish</a></div>`}
          <form class="m-search" role="search"><span class="m-search-box">${icon("search")}<input type="search" name="q" placeholder="Search orders or products" aria-label="Search orders or products"></span>
            <button type="button" class="m-filter" data-m-filter aria-label="Date range">${icon("calendar")}</button></form>
          <a class="m-banner" href="#/analytics">
            <span class="m-banner-text"><small>Total sales · ${esc(p.vs.replace(/^vs\. previous /, "last "))}</small><b>${taka(curSales)}</b><span>${cur.length} order${cur.length === 1 ? "" : "s"} · ${store.products.length} product${store.products.length === 1 ? "" : "s"}</span><em>View report →</em></span>
            <span class="m-banner-art" aria-hidden="true">${icon("barchart")}</span>
          </a>
          <div class="m-quick" aria-label="Quick actions">
            <button type="button" data-action="add-product">${icon("plus")}<span>Add product</span></button>
            <button type="button" data-action="add-order">${icon("orders")}<span>New order</span></button>
            <a href="#/website">${icon("brush")}<span>Edit website</span></a>
            <button type="button" data-action="view-store">${icon("eye")}<span>View store</span></button>
          </div>
          <div class="m-sec-head"><b>Your numbers</b><a href="#/analytics">See all</a></div>
          <div class="stats">
            ${stat("Total sales", taka(curSales), "bag", "c1", delta(curSales, prevSales) + vsText)}
            ${stat("Total orders", cur.length.toLocaleString("en-IN"), "cart", "c2", delta(cur.length, prev.length) + vsText)}
            ${stat('<span class="d-label">Online store sessions</span><span class="m-label">Store sessions</span>', visits.toLocaleString("en-IN"), "barchart", "c3", store.published || visits ? (visitsPrev ? delta(visits, visitsPrev) + vsText : '<span class="muted"><span class="d-label">Visitor counts cover the last 14 days</span><span class="m-label">Last 14 days</span></span>') : '<span class="muted">Counting starts when you publish</span>')}
            ${stat("Returning customers", ret.toFixed(1).replace(/\.0$/, "") + "%", "customers", "c4", delta(ret, retPrev, true) + vsText)}
          </div>
          <div class="home-grid">
            <div class="home-main">
              <div class="card"><div class="card-head"><span class="card-title">Sales overview</span><a class="btn" href="#/analytics">View report</a></div>
                <div class="card-body">
                  <div class="sales-top"><span class="sales-total">${taka(curSales)}</span><span class="stat-delta" style="margin:0">${delta(curSales, prevSales)}${vsText}</span>
                    <span class="legend"><span><i></i>This period</span><span><i class="prev"></i>Previous period</span></span></div>
                  ${salesChart(p)}
                </div></div>
              <div class="card m-hide"><div class="card-head"><span class="card-title">Recent orders</span><a class="link" href="#/orders">View all</a></div>
                <div class="table-wrap"><table class="orders-mini">
                  <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th></tr></thead>
                  <tbody>${store.orders.length ? store.orders.slice(0, 5).map((o) => {
                    const n = o.items.reduce((a, it) => a + it.qty, 0);
                    return `<tr><td><button class="ord" data-action="view-order" data-id="${o.id}">${orderNo(o)}</button></td><td>${esc(o.customer)}</td><td>${n} item${n === 1 ? "" : "s"}</td><td>${taka(o.total)}</td><td><span class="pill ${esc(o.status)}">${esc(o.status)}</span></td></tr>`;
                  }).join("") : `<tr><td colspan="5" class="table-empty">No orders yet. They'll appear here as soon as customers buy.</td></tr>`}</tbody>
                </table></div></div>
            </div>
            <div class="home-side">
              <div class="card m-hide"><div class="card-body" style="padding-top:20px">
                <div class="live-top"><span class="card-title">Visitors</span><span class="live-dot ${store.published ? "" : "off"}">${store.published ? "Live" : "Offline"}</span></div>
                <div class="live-value">${store.visitors.reduce((a, b) => a + b, 0).toLocaleString("en-IN")}</div>
                <div class="muted">visitors in the last 14 days</div>
                <div class="spark">${(() => { const max = Math.max(1, ...store.visitors); return store.visitors.map((v) => `<i style="height:${Math.max(7, (v / max) * 100)}%" title="${v}"></i>`).join(""); })()}</div>
              </div></div>
              <div class="card${store.products.length ? "" : " m-hide"}"><div class="card-head"><span class="card-title">Top products</span><a class="link" href="#/products">View all</a></div>
                <div class="card-body">${topProducts(cur)}</div></div>
              ${store.products.length ? "" : `<button type="button" class="m-empty-row" data-action="add-product"><span class="m-empty-ico">${icon("products")}</span><span class="m-empty-text"><b>Top products</b><span>No products yet. <em>Add your first product.</em></span></span>${icon("chevronRight")}</button>`}
              <div class="card m-hide"><div class="card-head"><a class="card-title card-title-link" href="#/marketing">Marketing${icon("chevronRight")}</a></div>
                <div class="card-body"><div class="mk-list">
                  <button class="mk-item" data-action="add-discount"><span class="mk-ico">${icon("tag")}</span><span class="t"><b>Create discount</b><span>Run a promotion to boost sales</span></span>${icon("chevronRight")}</button>
                  <a class="mk-item" href="#/marketing"><span class="mk-ico">${icon("megaphone")}</span><span class="t"><b>Connect an ad pixel</b><span>Meta, Google, TikTok and more</span></span>${icon("chevronRight")}</a>
                </div></div></div>
            </div>
          </div>
        </div>`;
      },
    },

    marketing: {
      title: "Marketing",
      render: () => {
        const mk = store.marketing;
        const added = PIXELS.filter((p) => mk.pixels[p.id]?.id);
        const logo = (p) => pixelLogo(p);
        return `${head("Marketing", "Connect your ad and analytics tools. Pick one, paste its ID, and it's added to every page of your website.",
          `${added.length || mk.headCode || mk.bodyCode ? `<button class="btn" data-action="view-code">${icon("code")}View code</button>` : ""}<button class="btn btn-primary" data-action="pixel-add">${icon("plus")}Add pixel</button>`)}
          ${added.length ? `<div class="mk-head"><b>Connected</b><span class="muted small">${added.length} of ${PIXELS.length}</span></div>
          <div class="mk-grid">${added.map((p) => {
            const px = mk.pixels[p.id];
            return `<div class="card mk-card${px.on ? "" : " paused"}">
              <div class="mk-top">${logo(p)}<span class="mk-check" title="${px.on ? "Connected" : "Paused"}">${icon(px.on ? "check" : "clock")}</span></div>
              <b>${esc(p.name)}</b>
              <span class="mk-status">${px.on ? "Connected" : "Paused — not on your website"}</span>
              <code title="${esc(p.label)}">${esc(px.id)}</code>
              <div class="mk-actions">
                <label class="switch" title="${px.on ? "Pause" : "Turn on"}"><input type="checkbox" data-action="pixel-on" data-id="${p.id}" ${px.on ? "checked" : ""} aria-label="${esc(p.name)} on"><i></i></label>
                <span class="muted small">${px.on ? "On" : "Off"}</span>
                <button class="btn btn-sm" data-action="pixel-edit" data-id="${p.id}">${icon("edit")}Edit</button>
                <button class="icon-btn danger" data-action="pixel-remove" data-id="${p.id}" aria-label="Remove ${esc(p.name)}" title="Remove">${icon("trash")}</button>
              </div>
            </div>`;
          }).join("")}</div>`
          : `<div class="card mk-empty">
              <span class="mk-empty-ico">${icon("barchart")}</span>
              <b>No pixels yet</b>
              <span class="muted">Most stores start with these:</span>
              <div class="mk-quick">${["meta", "ga4", "tiktok"].map((id) => pixelById(id)).filter(Boolean).map((p) => `<button class="mk-chip" data-action="pixel-edit" data-id="${p.id}">${logo(p)}${esc(p.name)}</button>`).join("")}</div>
              <button class="btn btn-primary" data-action="pixel-add">${icon("plus")}See all ${PIXELS.length}</button>
            </div>`}
          <details class="card mk-code"${mk.headCode || mk.bodyCode ? " open" : ""}>
            <summary><span class="card-title">Custom code<small>For any other tool, like Hotjar or a chat widget</small></span>${icon("down")}</summary>
            <form class="card-body" id="code-form">
              <p class="muted" style="margin-bottom:14px">Paste the code the service gives you. Only use code from services you trust: it runs on every page of your website.</p>
              <div class="field"><label for="head-code">Code for the &lt;head&gt; of every page</label><textarea class="textarea code" id="head-code" name="headCode" maxlength="20000" placeholder="<script>…</script>" spellcheck="false">${esc(mk.headCode)}</textarea></div>
              <div class="field"><label for="body-code">Code for the end of the &lt;body&gt;</label><textarea class="textarea code" id="body-code" name="bodyCode" maxlength="20000" placeholder="<noscript>…</noscript>" spellcheck="false">${esc(mk.bodyCode)}</textarea></div>
              <div style="display:flex;justify-content:flex-end"><button class="btn btn-primary" type="submit">Save code</button></div>
            </form>
          </details>
        </div>`;
      },
      mount: (view) => {
        view.querySelector("#code-form").addEventListener("submit", (e) => {
          e.preventDefault();
          store.marketing.headCode = e.target.elements.headCode.value.trim();
          store.marketing.bodyCode = e.target.elements.bodyCode.value.trim();
          persist();
          toast("Custom code saved");
        });
      },
    },

    discounts: {
      title: "Discounts",
      render: () => `${head("Discounts", "Codes customers type at checkout to get money off or free delivery.", `<button class="btn btn-primary" data-action="add-discount">${icon("plus")}Create discount</button>`)}
        <div class="card"><div class="table-wrap"><table class="table">
          <thead><tr><th>Code</th><th>Discount</th><th>Used</th><th>Dates</th><th>Status</th><th class="t-actions"></th></tr></thead>
          <tbody>${store.discounts.length ? store.discounts.map((d) => {
            const [st, tone] = discountState(d), used = discountUses(d);
            const rules = [d.min ? `Orders over ${taka(d.min)}` : "", d.products && d.products.length ? `${d.products.length} product${d.products.length === 1 ? "" : "s"}` : "All products", d.once ? "Once per customer" : ""].filter(Boolean).join(" · ");
            return `<tr>
            <td><span class="dc-code">${esc(d.code)}<button class="icon-btn" data-copy="${esc(d.code)}" aria-label="Copy ${esc(d.code)}" title="Copy">${icon("copy")}</button></span></td>
            <td><b class="dc-what">${discountText(d)}</b><span class="sub">${rules}</span></td>
            <td>${used}${d.limit ? ` <span class="muted">/ ${d.limit}</span>` : ""}</td>
            <td class="muted small">${d.starts || d.ends ? `${d.starts ? day(d.starts) : "Now"} → ${d.ends ? day(d.ends) : "No end"}` : "Always"}</td>
            <td><span class="dc-status"><label class="switch" title="${d.active !== false ? "Pause" : "Turn on"}"><input type="checkbox" data-action="discount-active" data-id="${d.id}" ${d.active !== false ? "checked" : ""} aria-label="Active"><i></i></label><span class="tag dot ${tone}">${st}</span></span></td>
            <td class="t-actions"><button class="icon-btn" data-action="edit-discount" data-id="${d.id}" aria-label="Edit ${esc(d.code)}" title="Edit">${icon("edit")}</button><button class="icon-btn danger" data-action="delete-discount" data-id="${d.id}" aria-label="Delete ${esc(d.code)}" title="Delete">${icon("trash")}</button></td>
          </tr>`;
          }).join("") : `<tr><td colspan="6" class="table-empty">No discounts yet. Create one to run a promotion, like EID20 for 20% off.</td></tr>`}</tbody>
        </table></div></div></div>`,
    },

    orders: {
      title: "Orders",
      render: () => {
        const tabs = ["All", ...Object.keys(ORDER_STATUS)];
        const q = orderSearch.toLowerCase();
        const list = store.orders
          .filter((o) => orderFilter === "All" || o.status === orderFilter)
          .filter((o) => !q || (o.customer + " " + o.number + " " + o.phone + " " + o.items.map((i) => i.name).join(" ")).toLowerCase().includes(q));
        return `${head("Orders", "Track every order from pending to delivered. Change a status right in the table.", `<button class="btn btn-primary" data-action="add-order">${icon("plus")}New order</button>`)}
          <div class="card">
            <div class="card-head"><div class="seg" style="margin-right:auto">${tabs.map((t) => `<button class="${t === orderFilter ? "on" : ""}" data-action="order-tab" data-tab="${t}">${t}<span>${t === "All" ? store.orders.length : store.orders.filter((o) => o.status === t).length}</span></button>`).join("")}</div>
            ${searchBox("order-search", orderSearch, "Search orders")}</div>
            ${orderTable(list)}
          </div>
        </div>`;
      },
    },

    products: {
      title: "Products",
      render: () => {
        const q = productSearch.toLowerCase();
        const list = store.products.filter((p) => !q || (p.name + " " + p.category).toLowerCase().includes(q));
        const canAdd = withinLimit(plan().products, store.products.length);
        return `${head("Products", "Everything you sell. Click a product to edit it.", `${usage("products", store.products.length, plan().products)}<button class="btn btn-primary" data-action="add-product" ${canAdd ? "" : "disabled"}>${icon("plus")}Add product</button>`)}
          ${limitCallout("products", store.products.length, plan().products)}
          <div class="card">
            <div class="card-head">
              <div class="seg" style="margin-right:auto">
                <button class="${productView === "table" ? "on" : ""}" data-action="product-view" data-view="table">${icon("list")}List</button>
                <button class="${productView === "gallery" ? "on" : ""}" data-action="product-view" data-view="gallery">${icon("grid")}Grid</button>
              </div>
              ${searchBox("product-search", productSearch, "Search products")}
            </div>
            ${productView === "table" && !matchMedia("(max-width: 760px)").matches ? `
            <div class="table-wrap"><table class="table">
              <thead><tr><th>Product</th><th>Category</th><th class="t-right">Price</th><th class="t-right">Stock</th><th>Status</th><th class="t-actions"></th></tr></thead>
              <tbody>${list.length ? list.map((p) => `
                <tr>
                  <td><button class="t-title" data-action="edit-product" data-id="${p.id}"><span class="thumb" style="background:${esc(p.color)}">${SiteKit.safeImg(p.image) ? `<img src="${esc(p.image)}" alt="">` : ""}</span><span>${esc(p.name)}${(p.options || []).length ? `<span class="sub">${p.options.map((o) => `${esc(o.name)}: ${o.values.length}`).join(" · ")}</span>` : ""}</span></button></td>
                  <td>${p.category ? tag(p.category, "brown") : '<span class="muted">—</span>'}</td>
                  <td class="t-right" style="font-weight:600;color:var(--ink)">${taka(p.price)}${p.compare > p.price ? `<span class="sub" style="text-decoration:line-through">${taka(p.compare)}</span>` : ""}</td>
                  <td class="t-right">${p.stock > 0 ? p.stock : '<span class="tag red">Out of stock</span>'}</td>
                  <td>${p.status === "draft" ? '<span class="tag dot gray">Draft</span>' : '<span class="tag dot green">Active</span>'}</td>
                  <td class="t-actions"><button class="icon-btn" data-action="edit-product" data-id="${p.id}" aria-label="Edit ${esc(p.name)}">${icon("edit")}</button><button class="icon-btn danger" data-action="delete-product" data-id="${p.id}" aria-label="Delete ${esc(p.name)}">${icon("trash")}</button></td>
                </tr>`).join("") : `<tr><td colspan="6" class="table-empty">No products yet — add your first one.</td></tr>`}</tbody>
            </table></div>` : `
            <div class="card-body"><div class="gallery">${list.map((p) => `
              <div class="g-card">
                <div class="g-cover" style="background:${esc(p.color)}">${SiteKit.safeImg(p.image) ? `<img src="${esc(p.image)}" alt="">` : ""}${p.status === "draft" ? '<span class="tag gray">Draft</span>' : p.compare > p.price ? `<span class="g-badge sale">${Math.round((1 - p.price / p.compare) * 100)}% OFF</span>` : p.badge ? `<span class="g-badge">${p.badge === "new" ? "New" : p.badge === "best" ? "Best seller" : "Sale"}</span>` : ""}</div>
                <button class="g-fab" type="button" data-action="edit-product" data-id="${p.id}" aria-label="Edit ${esc(p.name)}">${icon("edit")}</button>
                <button class="g-del" type="button" data-action="delete-product" data-id="${p.id}" aria-label="Delete ${esc(p.name)}">${icon("trash")}</button>
                <div class="g-body"><div class="g-title">${esc(p.name)}</div><div class="g-meta"><b style="color:var(--ink)">${taka(p.price)}</b>${p.category ? tag(p.category, "brown") : ""}<span class="muted small">${p.stock} in stock</span></div>
                <div class="g-actions"><button class="btn btn-sm" data-action="edit-product" data-id="${p.id}">${icon("edit")}Edit</button><button class="icon-btn danger" data-action="delete-product" data-id="${p.id}" aria-label="Delete ${esc(p.name)}">${icon("trash")}</button></div></div>
              </div>`).join("") || '<p class="muted">No products yet.</p>'}</div></div>`}
          </div>
        </div>`;
      },
    },

    categories: {
      title: "Categories",
      render: () => {
        const count = (c) => store.products.filter((p) => p.category === c.name).length;
        const noCat = store.products.filter((p) => !p.category).length;
        const pics = (c) => store.products.filter((p) => p.category === c.name && SiteKit.safeImg(p.image)).slice(0, 4).map((p) => p.image);
        return `${head("Categories", "Group your products so customers find what they want faster.", `<button class="btn btn-primary" data-action="add-category">${icon("plus")}Add category</button>`)}
          ${store.categories.length ? `<div class="cat-grid">${store.categories.map((c) => {
            const n = count(c), ph = SiteKit.safeImg(c.image) ? [c.image] : pics(c);
            return `<div class="card cat-card">
              <button type="button" class="cat-cover${ph.length > 1 ? " multi" : ""}" data-action="edit-category" data-id="${c.id}" aria-label="Edit ${esc(c.name)}">${ph.length ? ph.map((u) => `<img src="${esc(u)}" alt="">`).join("") : `<span>${esc(c.name.slice(0, 1).toUpperCase())}</span>`}</button>
              <div class="cat-body">
                <div><b>${esc(c.name)}</b><span class="muted small">${n} ${n === 1 ? "product" : "products"}</span></div>
                ${c.description ? `<p class="muted small">${esc(c.description)}</p>` : ""}
                <div class="cat-actions"><button class="btn btn-sm" data-action="edit-category" data-id="${c.id}">${icon("edit")}Edit</button><button class="icon-btn danger" data-action="delete-category" data-id="${c.id}" aria-label="Delete ${esc(c.name)}" title="Delete">${icon("trash")}</button></div>
              </div>
            </div>`;
          }).join("")}
            <button class="cat-new" data-action="add-category">${icon("plus")}<b>Add category</b><span>e.g. Men, Women, Kids</span></button>
          </div>
          ${noCat ? `<p class="muted small" style="margin-top:14px">${noCat} ${noCat === 1 ? "product has" : "products have"} no category. Open a category and tick them, or pick one when you edit a product.</p>` : ""}`
          : `<div class="card cat-empty">
              <span class="mk-empty-ico">${icon("grid")}</span>
              <b>No categories yet</b>
              <span class="muted">Start with one of these, or make your own:</span>
              <div class="mk-quick">${["Men", "Women", "Kids", "Accessories", "Shoes"].map((n) => `<button class="mk-chip" data-action="quick-category" data-name="${n}">${icon("plus")}${n}</button>`).join("")}</div>
              <button class="btn btn-primary" data-action="add-category">${icon("plus")}Add category</button>
            </div>`}
        </div>`;
      },
    },

    shipping: {
      title: "Shipping & Delivery",
      render: () => {
        const sh = shipping(), all = store.orders.filter((o) => o.shipment).sort((a, b) => new Date(b.shipment.sentAt) - new Date(a.shipment.sentAt));
        const done = (o) => /deliver/i.test(o.shipment.status) && !/progress|transit|out/i.test(o.shipment.status);
        const groups = { All: all, "On the way": all.filter((o) => !done(o) && !/cancel|return/i.test(o.shipment.status)), Delivered: all.filter(done) };
        const list = groups[shipTab] || all;
        const apiIds = Object.keys(COURIERS).filter((k) => COURIERS[k].api), manualIds = Object.keys(COURIERS).filter((k) => !COURIERS[k].api);
        const connectedN = couriers ? apiIds.filter((k) => couriers[k]).length : 0;
        const stat = (label, value, ico, c) => `<div class="stat"><div class="stat-top"><span class="stat-label">${label}</span><span class="stat-ico ${c}">${icon(ico)}</span></div><div class="stat-value">${value}</div></div>`;
        const apiCard = (id) => {
          const c = COURIERS[id], acc = couriers && couriers[id];
          return `<div class="sp-courier${acc ? " on" : ""}">
            <div class="sp-courier-top">${courierBadge(id)}<div class="sp-courier-name"><b>${esc(c.name)}</b>${sh.defaultCourier === id ? '<span class="tag green">Default</span>' : ""}</div></div>
            <p class="sp-courier-text">${acc ? `<span class="tag dot green">Connected</span><span class="muted small">${esc(acc.info || "")}</span>` : couriers == null ? '<span class="muted small">Checking…</span>' : '<span class="tag dot gray">Not connected</span>'}</p>
            ${acc ? `<button class="btn btn-sm" data-action="courier-disconnect" data-id="${id}">Disconnect</button>` : `<button class="btn btn-sm btn-primary" data-action="courier-connect" data-id="${id}">${icon("plus")}Connect</button>`}
          </div>`;
        };
        return `${head("Shipping &amp; Delivery", "Book parcels with Bangladeshi couriers, set your delivery charges and follow every parcel.")}
          <div class="stats sp-stats">
            ${stat("Couriers connected", `${connectedN}<span class="sp-of"> of ${apiIds.length}</span>`, "truck", "c1")}
            ${stat("Parcels sent", all.length, "orders", "c2")}
            ${stat("On the way", groups["On the way"].length, "clock", "c3")}
            ${stat("Delivered", groups.Delivered.length, "check", "c4")}
          </div>

          <div class="card sp-block">
            <div class="card-head"><span class="card-title">Book from Shopilier<small>Connect once with your own merchant API keys, then send any order in one click</small></span></div>
            <div class="card-body">
              <div class="sp-couriers">${apiIds.map(apiCard).join("")}</div>
              <div class="sp-manual">
                <div><b>Other couriers</b><span class="muted small">Send the parcel as usual, then add its tracking number to the order.</span></div>
                <div class="sp-chips">${manualIds.map((id) => `<span class="sp-chip">${courierBadge(id)}${esc(COURIERS[id].name)}</span>`).join("")}</div>
              </div>
              <p class="sp-note">${icon("lock")}Your API keys stay on Shopilier's server and are never shown again. Courier charges and payouts work through your own courier account as usual.</p>
            </div>
          </div>

          <div class="sp-row">
            <div class="card"><div class="card-head"><span class="card-title">Delivery charges<small>Your checkout shows these as delivery options</small></span></div>
              <div class="card-body"><form id="zones-form">
                <div class="zn-head"><span>Area</span><span>Charge (৳)</span><span>Delivery time</span><span></span></div>
                <div data-zones>${sh.zones.map((z, i) => zoneRow(z, i)).join("")}</div>
                <div class="sp-form-foot"><button type="button" class="btn btn-sm" data-zone-add>${icon("plus")}Add area</button><button type="submit" class="btn btn-primary btn-sm">Save charges</button></div>
              </form></div></div>
            <div class="card"><div class="card-head"><span class="card-title">Parcel defaults<small>Filled in when you send an order</small></span></div>
              <div class="card-body"><form id="ship-defaults">
                <div class="field"><label for="sd-courier">Default courier</label><select class="select" id="sd-courier" name="courier"><option value="">Ask each time</option>${Object.entries(COURIERS).map(([id, c]) => `<option value="${id}"${sh.defaultCourier === id ? " selected" : ""}${c.api && couriers && !couriers[id] ? " disabled" : ""}>${esc(c.name)}${c.api && couriers && !couriers[id] ? " (connect first)" : ""}</option>`).join("")}</select></div>
                <div class="field"><label for="sd-weight">Usual parcel weight (kg)</label><input class="input" id="sd-weight" name="weight" type="number" min="0.1" max="30" step="0.1" value="${esc(sh.weight)}"></div>
                <div class="sp-form-foot"><span></span><button type="submit" class="btn btn-primary btn-sm">Save defaults</button></div>
              </form></div></div>
          </div>

          <div class="card sp-block">
            <div class="card-head"><div class="seg" style="margin-right:auto">${Object.keys(groups).map((t) => `<button class="${t === shipTab ? "on" : ""}" data-action="ship-tab" data-tab="${t}">${t}<span>${groups[t].length}</span></button>`).join("")}</div>
              <a class="btn btn-sm" href="#/orders">${icon("orders")}Go to orders</a></div>
            ${list.length ? `<div class="table-wrap"><table class="table" style="min-width:760px"><thead><tr><th>Order</th><th>Customer</th><th>Courier</th><th>Tracking</th><th>Status</th><th>Sent</th><th class="t-actions"></th></tr></thead><tbody>
              ${list.map((o) => `<tr><td><button class="t-title" data-action="view-order" data-id="${o.id}">${orderNo(o)}</button></td><td>${esc(o.customer)}<span class="sub">${esc(o.phone || "")}</span></td>
                <td><span class="cr-inline">${courierBadge(o.shipment.courier)}${esc((COURIERS[o.shipment.courier] || {}).name || o.shipment.courier)}</span></td>
                <td>${o.shipment.trackUrl ? `<a class="link" href="${esc(o.shipment.trackUrl)}" target="_blank" rel="noopener">${esc(o.shipment.trackingCode)}</a>` : esc(o.shipment.trackingCode)}</td>
                <td>${shipTag(o)}</td><td class="muted">${day(o.shipment.sentAt)}</td>
                <td class="t-actions">${(COURIERS[o.shipment.courier] || {}).api ? `<button class="btn btn-sm" data-action="ship-refresh" data-id="${o.id}">${icon("history")}Update</button>` : ""}</td></tr>`).join("")}
            </tbody></table></div>`
            : `<div class="sp-empty">${icon("truck")}<b>${all.length ? "Nothing here" : "No parcels yet"}</b><span>${all.length ? "No parcels in this group right now." : "Open an order and choose <b>Send to courier</b>. Its tracking shows here."}</span></div>`}
          </div>
        </div>`;
      },
      mount: (view) => {
        if (couriers == null) loadCouriers().then(() => { if (location.hash.startsWith("#/shipping")) go(); });
        const zf = view.querySelector("#zones-form");
        zf.addEventListener("click", (e) => {
          if (e.target.closest("[data-zone-add]")) { const box = zf.querySelector("[data-zones]"); box.insertAdjacentHTML("beforeend", zoneRow({ name: "", fee: 100, days: "" }, box.children.length)); box.lastElementChild.querySelector("input").focus(); }
          const rm = e.target.closest("[data-zone-rm]"); if (rm) rm.closest(".zn-row").remove();
        });
        zf.addEventListener("submit", (e) => {
          e.preventDefault();
          const zones = [...zf.querySelectorAll(".zn-row")].map((r) => ({ name: r.querySelector("[name=zname]").value.trim().slice(0, 40), fee: Math.max(0, Math.round(Number(r.querySelector("[name=zfee]").value) || 0)), days: r.querySelector("[name=zdays]").value.trim().slice(0, 20) })).filter((z) => z.name);
          if (!zones.length) { toast("Add at least one delivery area"); return; }
          shipping().zones = zones;
          // The checkout's delivery options follow these charges
          const co = (store.pages.find((p) => p.system === "checkout")?.sections || []).find((x) => x.type === "checkout");
          if (co) co.content.delivery = zones.map((z) => ({ label: z.days ? `${z.name} (${z.days})` : z.name, fee: z.fee }));
          touchSite(); persist(); go(); toast("Delivery charges saved — your checkout shows them now");
        });
        view.querySelector("#ship-defaults").addEventListener("submit", (e) => {
          e.preventDefault();
          const d = new FormData(e.target);
          Object.assign(shipping(), { defaultCourier: COURIERS[d.get("courier")] ? d.get("courier") : "", weight: Math.min(30, Math.max(0.1, Number(d.get("weight")) || 0.5)) });
          persist(); go(); toast("Parcel defaults saved");
        });
      },
    },

    customers: {
      title: "Customers",
      render: () => {
        const q = customerSearch.toLowerCase().trim(), qPhone = normPhone(customerSearch);
        const list = store.customers.filter((c) => !q || `${c.name} ${c.email || ""} ${c.city || ""}`.toLowerCase().includes(q) || (qPhone.length >= 3 && normPhone(c.phone).includes(qPhone)));
        return `${head("Customers", "People who bought from you. Totals update automatically from your orders.", `<button class="btn btn-primary" data-action="add-customer">${icon("plus")}Add customer</button>`)}
          <div class="card"><div class="card-head"><span class="card-title">All customers<small>${store.customers.length}</small></span>${store.customers.length ? searchBox("customer-search", customerSearch, "Search name or phone") : ""}</div>
          <div class="table-wrap"><table class="table t-customers">
            <thead><tr><th>Customer</th><th>Phone</th><th>City</th><th class="t-right">Orders</th><th class="t-right">Total spent</th><th>Since</th><th class="t-actions"></th></tr></thead>
            <tbody>${list.length ? list.map((c) => { const s = customerStats(c); return `
              <tr><td><button class="t-title" data-action="edit-customer" data-id="${c.id}">${avatar(c.name)}<span>${esc(c.name)}<span class="sub">${esc(c.email || "")}</span></span></button></td><td class="muted">${esc(c.phone || "")}</td><td>${c.city ? tag(c.city, "blue") : '<span class="muted">—</span>'}</td>
              <td class="t-right">${s.count}<span class="m-label"> order${s.count === 1 ? "" : "s"}</span></td><td class="t-right" style="font-weight:600;color:var(--ink)">${taka(s.spent)}</td><td class="muted">${day(c.joined)}</td>
              <td class="t-actions"><button class="icon-btn" data-action="edit-customer" data-id="${c.id}" aria-label="Edit ${esc(c.name)}" title="Edit">${icon("edit")}</button><button class="icon-btn danger" data-action="delete-customer" data-id="${c.id}" aria-label="Delete ${esc(c.name)}" title="Delete">${icon("trash")}</button></td></tr>`; }).join("") : `<tr><td colspan="7" class="table-empty">${store.customers.length ? "No customers match." : "No customers yet."}</td></tr>`}</tbody>
          </table></div></div>
        </div>`;
      },
    },

    analytics: {
      title: "Analytics",
      render: () => {
        const days = Array.from({ length: 7 }, (_, i) => {
          const d = new Date(Date.now() - (6 - i) * 864e5);
          const v = sales(store.orders.filter((o) => new Date(o.date).toDateString() === d.toDateString()));
          return { label: d.toLocaleDateString("en-GB", { weekday: "short" }), v, text: taka(v) };
        });
        const vis = store.visitors.map((v, i) => ({ label: String(new Date(Date.now() - (13 - i) * 864e5).getDate()), v }));
        const top = {};
        store.orders.filter((o) => o.status !== "Cancelled").forEach((o) => o.items.forEach((it) => { top[it.name] = (top[it.name] || 0) + it.qty * it.price; }));
        const topList = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 5);
        const sources = [["Facebook", 46], ["Google", 24], ["Direct", 18], ["Instagram", 12]];
        const done = store.orders.filter((o) => o.status !== "Cancelled");
        const visTotal = store.visitors.reduce((a, b) => a + b, 0);
        return `${head("Analytics", "How your website and sales are doing.")}
          <div class="stats">
            <div class="stat"><div class="stat-top"><span class="stat-label">Revenue</span><span class="stat-ico c1">${icon("money")}</span></div><div class="stat-value">${taka(sales(store.orders))}</div><div class="stat-delta">All time</div></div>
            <div class="stat"><div class="stat-top"><span class="stat-label">Average order</span><span class="stat-ico c2">${icon("orders")}</span></div><div class="stat-value">${taka(done.length ? sales(done) / done.length : 0)}</div><div class="stat-delta">${done.length} ${done.length === 1 ? "order" : "orders"}</div></div>
            <div class="stat"><div class="stat-top"><span class="stat-label">Visitors · 14 days</span><span class="stat-ico c3">${icon("eye")}</span></div><div class="stat-value">${visTotal.toLocaleString("en-IN")}</div><div class="stat-delta">${visTotal ? "Sample data" : "Counting starts when you publish"}</div></div>
            <div class="stat"><div class="stat-top"><span class="stat-label">Customers</span><span class="stat-ico c4">${icon("customers")}</span></div><div class="stat-value">${store.customers.length}</div><div class="stat-delta">All time</div></div>
          </div>
          <div class="grid-2" style="margin-top:18px">
            <div class="card"><div class="card-head"><span class="card-title">Sales<small>last 7 days</small></span><span class="muted">${taka(days.reduce((a, b) => a + b.v, 0))}</span></div><div class="card-body">${bars(days)}</div></div>
            <div class="card"><div class="card-head"><span class="card-title">Visitors<small>last 14 days</small></span></div><div class="card-body">${bars(vis)}</div></div>
          </div>
          <div class="grid-2" style="margin-top:18px">
            <div class="card"><div class="card-head"><span class="card-title">Top products</span></div><div class="table-wrap"><table class="table" style="min-width:0"><thead><tr><th>Product</th><th class="t-right">Sales</th></tr></thead><tbody>${topList.map(([n, v]) => `<tr><td class="t-title">${esc(n)}</td><td class="t-right">${taka(v)}</td></tr>`).join("") || '<tr><td colspan="2" class="table-empty">No sales yet</td></tr>'}</tbody></table></div></div>
            <div class="card"><div class="card-head"><span class="card-title">Traffic sources</span>${visTotal ? '<span class="muted small">Sample data</span>' : ""}</div><div class="card-body">${!visTotal ? '<p class="muted" style="text-align:center;padding:28px 0">Where your visitors come from shows here once people visit your website.</p>' : sources.map(([n, p]) => `<div class="meter"><div class="meter-top"><span>${n}</span><span class="muted">${p}%</span></div><div class="progress"><i style="width:${p}%"></i></div></div>`).join("")}</div></div>
          </div>
        </div>`;
      },
    },

    themes: {
      title: "Themes",
      render: () => {
        const t = findTemplate(store.site.template);
        const s = store.site;
        return `${head("Themes", "", `<button class="btn" data-action="view-store">${icon("eye")}View your store</button>`)}
          <div class="card theme-card">
            ${devicePreviews(s, store.pages)}
            <div class="theme-info">
              <span class="theme-thumb" style="background:linear-gradient(135deg,${esc(s.bg)} 55%,${esc(s.accent)})"></span>
              <div class="theme-meta">
                <div class="theme-name"><b>${esc(t.name)}</b><span class="tag green">Current theme</span>${!store.published ? '<span class="tag dot yellow">Not published</span>' : unpublished() ? '<span class="tag dot yellow">Changes not published</span>' : '<span class="tag dot green">Live</span>'}</div>
                <span class="muted small">Last saved: ${stamp(store.siteSavedAt || store.publishedAt)}</span>
              </div>
              <div class="theme-btns">
                ${unpublished() ? `<button class="btn" data-action="publish">${icon("rocket")}${store.published ? "Publish changes" : "Publish"}</button>` : ""}
                <a class="btn btn-primary" href="#/website">${icon("brush")}Customize</a>
              </div>
            </div>
          </div>

          <div class="card versions-card">
            <div class="card-head"><div class="versions-title"><span class="card-title">Website backups</span><span class="muted small">Go back to an older look any time. Your products and orders never change.</span></div>
              <button class="btn" data-action="create-backup">${icon("archive")}Save a backup</button></div>
            ${versionList()}
          </div>
        </div>`;
      },
      mount: (view) => { if (previewObserver) previewObserver.disconnect(); previewObserver = fitPreviews(view); },
    },

    navigation: {
      title: "Navigation",
      render: () => {
        const rows = menuRows(), hasDd = rows.some((r) => r.child);
        let topN = 0;
        // The real header of the website, so the preview matches it exactly (with the first dropdown open)
        const doc = (o = {}) => esc(navDocHTML(o));
        const tab = navTab;
        const ddStyle = store.site.header.dropdown || "simple";
        const h = store.site.header, on = [h.search, h.account, h.cart, ...Object.values(h.buttons || {}), h.cta && h.cta.show].filter(Boolean).length;
        const tabs = [["menu", "menu", "Menu", rows.length], ["banner", "megaphone", "Banner", h.announcement.show ? "On" : "Off"], ["buttons", "cart", "Buttons", on]];
        const menuTab = `<div class="card nv-card">
            <p class="nv-hint">${icon("grip")}Drag to change the order. Drag to the right, under another item, to make a dropdown.</p>
            ${rows.length ? `<ul class="nav-list" id="nav-list">${rows.map(({ p, child }, i) => {
              const n = child ? topN : ++topN;
              const prevTop = !child && rows.slice(0, i).reverse().find((r) => !r.child);
              const hasKids = !child && rows[i + 1] && rows[i + 1].child;
              const sibs = rows.filter((r) => r.child === child && (!child || r.p.parent === p.parent));
              const si = sibs.findIndex((r) => r.p === p);
              return `
              <li class="nav-row${child ? " nav-child" : ""}" data-id="${p.id}">
                <button type="button" class="nav-handle" aria-label="Move ${esc(p.title)}: drag, or use the arrow keys (right and left put it in or out of a dropdown)" title="Drag to move">${icon("grip")}</button>
                <div class="nav-text"><b>${esc(p.title)}${hasKids ? '<span class="tag">Dropdown</span>' : ""}${!child && n > 5 ? '<span class="tag">Hidden: only 5 fit</span>' : ""}</b><span>/${esc(p.slug)}</span></div>
                <div class="v-more">
                  <button class="icon-btn" data-action="version-menu" aria-haspopup="menu" aria-expanded="false" aria-label="More options for ${esc(p.title)}" title="More options">${icon("dots")}</button>
                  <div class="v-menu" role="menu" hidden>
                    <button role="menuitem" data-action="nav-edit" data-id="${p.id}">${icon("edit")}<span><b>Edit</b><small>Change the name or link</small></span></button>
                    ${si > 0 ? `<button role="menuitem" data-action="nav-move" data-dir="-1" data-id="${p.id}">${icon("arrowUp")}<span><b>Move up</b></span></button>` : ""}
                    ${si < sibs.length - 1 ? `<button role="menuitem" data-action="nav-move" data-dir="1" data-id="${p.id}">${icon("arrowDown")}<span><b>Move down</b></span></button>` : ""}
                    ${prevTop && !hasKids ? `<button role="menuitem" data-action="nav-nest" data-id="${p.id}">${icon("nest")}<span><b>Put in a dropdown</b><small>Show it under “${esc(prevTop.p.title)}”</small></span></button>` : ""}
                    ${child ? `<button role="menuitem" data-action="nav-unnest" data-id="${p.id}">${icon("unnest")}<span><b>Take out of dropdown</b><small>Show it in the menu bar again</small></span></button>` : ""}
                    <button role="menuitem" class="danger" data-action="nav-remove" data-id="${p.id}">${icon("x")}<span><b>Remove from menu</b><small>The page itself stays</small></span></button>
                  </div>
                </div>
              </li>`;
            }).join("")}</ul>`
              : `<div class="versions-empty">${icon("menu")}<b>Your menu is empty</b><span>Click <b>Add menu item</b> to put a page in the menu.</span></div>`}
            <button type="button" class="nv-add" data-action="nav-add-item">${icon("plus")}Add menu item</button>
          </div>
          ${hasDd ? `<div class="card nv-card ms-styles">
            <p class="nv-label">Dropdown look</p>
            <div class="ms-grid">${SiteKit.DROPDOWNS.map((d) => `
              <button type="button" class="ms-card${d.id === ddStyle ? " on" : ""}" data-action="dd-style" data-id="${d.id}" aria-pressed="${d.id === ddStyle}" title="${esc(d.text)}">
                <span class="ms-shot"><iframe class="ms-frame" srcdoc="${doc({ ddStyle: d.id, menuOpen: false, ddOpenFirst: true })}" title="${esc(d.name)} preview" tabindex="-1" loading="lazy"></iframe></span>
                <span class="ms-info"><b>${esc(d.name)}</b>${d.id === ddStyle ? `<i class="ms-on">${icon("check")}</i>` : ""}</span>
              </button>`).join("")}
            </div>
          </div>` : ""}`;
        const W = 1280;
        return `${head("Navigation", "The top bar of your website: its menu, a banner and buttons.")}
          <div class="card nav-live">
            <div class="nav-live-head"><span class="nav-live-dot">Live preview</span></div>
            <div class="nav-live-frame"><div class="nav-live-inner"><iframe class="nav-frame" data-w="${W}" style="width:${W}px" srcdoc="${doc()}" title="Menu preview" tabindex="-1" scrolling="no"></iframe></div></div>
          </div>
          <div class="nv-tabs" role="tablist">${tabs.map(([id, ico, label, badge]) => `<button type="button" role="tab" aria-selected="${tab === id}" class="${tab === id ? "on" : ""}" data-nav-tab="${id}">${icon(ico)}${label}<span>${badge}</span></button>`).join("")}</div>
          <div class="nv-panel" role="tabpanel">${tab === "banner" ? navBanner() : tab === "buttons" ? navButtons() : menuTab}</div>
        </div>`;
      },
      // Changes on this page update it in place (no full redraw), so nothing jumps or flashes
      update: (view) => {
        if (!view.querySelector(".nav-live")) return false;
        const tmp = document.createElement("div");
        tmp.innerHTML = routes.navigation.render();
        view.querySelector(".nv-tabs").innerHTML = tmp.querySelector(".nv-tabs").innerHTML;
        // Style previews that didn't change keep their loaded frame
        const panel = view.querySelector(".nv-panel"), old = new Map([...panel.querySelectorAll(".ms-frame")].map((f) => [f.getAttribute("srcdoc"), f]));
        panel.innerHTML = tmp.querySelector(".nv-panel").innerHTML;
        panel.querySelectorAll(".ms-frame").forEach((f) => { const o = old.get(f.getAttribute("srcdoc")); if (o) f.replaceWith(o); });
        const nf = tmp.querySelector(".nav-frame");
        view.navPreview(nf.getAttribute("srcdoc"), Number(nf.dataset.w));
        cropStyleFrames(view);
        return true;
      },
      mount: (view) => {
        // Fit the 1280px-wide header into the card and size it to the header's height.
        // On small screens it stays readable (at least 55%) and the bar scrolls sideways.
        const box = view.querySelector(".nav-live-frame"), inner = view.querySelector(".nav-live-inner");
        let frame = view.querySelector(".nav-frame");
        const fit = (f = frame) => {
          const W = Number(f.dataset.w) || 1280;
          const k = Math.min(1, Math.max(box.clientWidth / W, 0.55)), doc = f.contentDocument;
          const h = doc && doc.body ? doc.body.scrollHeight : 76;
          f.style.width = W + "px"; f.style.transform = `scale(${k})`; f.style.height = h + "px";
          inner.style.width = W * k + "px"; inner.style.height = h * k + "px";
        };
        frame.addEventListener("load", () => fit()); fit();
        new ResizeObserver(() => fit()).observe(box);
        // A new preview loads behind the current one and takes its place when ready (no white flash)
        let latest = frame.getAttribute("srcdoc");
        view.navPreview = (html, w) => {
          if (html === latest) return;
          latest = html;
          const next = frame.cloneNode(false);
          if (w) next.dataset.w = w;
          next.style.visibility = "hidden";
          next.addEventListener("load", () => {
            if (latest !== html) { next.remove(); return; }
            fit(next); next.style.visibility = ""; frame.remove(); frame = next;
          });
          next.srcdoc = html;
          inner.appendChild(next);
        };

        // Promotional banner and header buttons save as you go
        const nx = view.querySelector(".nv-panel");
        const hset = (k, val) => { const ks = k.split("."), last = ks.pop(); ks.reduce((o, x) => (o[x] ??= {}), store.site.header)[last] = val; };
        let nt = 0;
        const refresh = () => view.navPreview(navDocHTML());
        nx.addEventListener("input", (e) => {
          const el = e.target;
          if (el.dataset.annCustom !== undefined) { hset("announcement.bg", el.value); hset("announcement.color", ""); }
          else if (el.dataset.nk && el.type !== "checkbox") hset(el.dataset.nk, el.value);
          else return;
          touchSite(); persist();
          clearTimeout(nt); nt = setTimeout(refresh, 350);
        });
        nx.addEventListener("change", (e) => {
          const el = e.target;
          if (el.type === "checkbox" && el.dataset.nk) { hset(el.dataset.nk, el.checked); touchSite(); persist(); go(); }
          else if (el.dataset.annCustom !== undefined) go();
        });
        view.querySelector(".nv-tabs").addEventListener("click", (e) => {
          const t = e.target.closest("[data-nav-tab]");
          if (t) { navTab = t.dataset.navTab; go(); }
        });
        nx.addEventListener("click", (e) => {
          const b = e.target.closest("[data-ann]");
          if (!b) return;
          const [bg, tx] = b.dataset.ann.split(",");
          hset("announcement.bg", bg); hset("announcement.color", tx);
          if (!store.site.header.announcement.show) hset("announcement.show", true);
          touchSite(); persist(); go();
        });
        cropStyleFrames(view);

        // Drag ⋮⋮ up or down to reorder, and to the right or left to put an item in or out of a dropdown
        // (mouse or touch). Arrow keys on the handle do the same. The list is redrawn after changes,
        // so these listen on the panel around it.
        const save = (list) => saveMenu([...list.querySelectorAll(".nav-row")].map((r) => ({ p: store.pages.find((p) => p.id === r.dataset.id), child: r.classList.contains("nav-child") })));
        // A top item's dropdown items move with it
        const kidsOf = (row) => { const out = []; let n = row.nextElementSibling; while (n && n.classList.contains("nav-child")) { out.push(n); n = n.nextElementSibling; } return row.classList.contains("nav-child") ? [] : out; };
        const STEP = 36;
        let drag = null;
        nx.addEventListener("pointerdown", (e) => {
          const h = e.target.closest(".nav-handle");
          if (!h || e.button > 0) return;
          e.preventDefault();
          const row = h.closest(".nav-row"), list = row.parentElement;
          drag = { list, row, kids: kidsOf(row), x: e.clientX, wasChild: row.classList.contains("nav-child"), moved: false };
          drag.kids.forEach((k) => k.classList.add("drag-hidden"));
          row.classList.add("dragging"); list.classList.add("is-dragging");
          // On the window while dragging: moving the row in the page drops the handle's pointer capture
          addEventListener("pointermove", move); addEventListener("pointerup", drop); addEventListener("pointercancel", drop);
        });
        const move = (e) => {
          if (!drag) return;
          const { list } = drag;
          const rows = [...list.querySelectorAll(".nav-row:not(.dragging):not(.drag-hidden)")];
          const before = rows.find((r) => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
          if (before !== drag.row.nextElementSibling) { list.insertBefore(drag.row, before || null); drag.moved = true; }
          // Sideways: in or out of a dropdown (not the first item, and not an item that has its own dropdown)
          const dx = e.clientX - drag.x, first = !drag.row.previousElementSibling || [...list.querySelectorAll(".nav-row:not(.drag-hidden)")][0] === drag.row;
          const child = first || drag.kids.length ? false : dx > STEP ? true : dx < -STEP ? false : drag.wasChild;
          if (child !== drag.row.classList.contains("nav-child")) { drag.row.classList.toggle("nav-child", child); drag.moved = true; }
        };
        const drop = () => {
          removeEventListener("pointermove", move); removeEventListener("pointerup", drop); removeEventListener("pointercancel", drop);
          if (!drag) return;
          const { list, row, kids, moved } = drag;
          let at = row;
          kids.forEach((k) => { k.classList.remove("drag-hidden"); at.after(k); at = k; });
          row.classList.remove("dragging"); list.classList.remove("is-dragging"); drag = null;
          if (moved) { const child = row.classList.contains("nav-child"); save(list); toast(child ? "Added to the dropdown" : "Menu saved"); }
        };
        nx.addEventListener("keydown", (e) => {
          const h = e.target.closest(".nav-handle");
          if (!h || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
          e.preventDefault();
          const row = h.closest(".nav-row"), list = row.parentElement, id = row.dataset.id, kids = kidsOf(row);
          if (e.key === "ArrowRight") { if (!row.previousElementSibling || kids.length) return; row.classList.add("nav-child"); }
          else if (e.key === "ArrowLeft") row.classList.remove("nav-child");
          else {
            const block = [row, ...kids];
            const sib = e.key === "ArrowUp" ? row.previousElementSibling : block[block.length - 1].nextElementSibling;
            if (!sib) return;
            if (e.key === "ArrowUp") block.forEach((r) => list.insertBefore(r, sib));
            else { const sibBlock = [sib, ...kidsOf(sib)]; sibBlock.forEach((r) => list.insertBefore(r, row)); }
          }
          save(list);
          view.querySelector(`.nav-row[data-id="${id}"] .nav-handle`).focus();
        });
      },
    },

    // Preferences: the website's important settings in one place. Everything saves as you type.
    preferences: {
      title: "Preferences",
      render: () => {
        const s = store.site, seo = s.seo, so = s.social, h = s.header, f = s.footer;
        const title = seo.title || s.name || "My Store", desc = seo.description || "";
        const v = (x) => esc(x ?? "");
        const text = (k, label, val, o = {}) => `<div class="field"><label for="p-${k}">${label}</label><input class="input" id="p-${k}" data-k="${k}" value="${v(val)}" maxlength="${o.max || 120}" placeholder="${v(o.ph)}"${o.type ? ` type="${o.type}"` : ""}>${o.hint ? `<span class="pf-hint">${o.hint}</span>` : ""}</div>`;
        // wide: a wide picture (the share image); otherwise square (the logo)
        const image = (k, label, val, hint, wide) => {
          const src = SiteKit.safeImg(val);
          return `<div class="field"><label>${label}</label><div class="pf-image${wide ? " wide" : " square"}">
            <span class="pf-thumb">${src ? `<img src="${esc(src)}" alt="">` : icon("image")}</span>
            <div><div class="pf-image-btns"><label class="btn btn-sm">${icon("plus")}${src ? "Replace" : "Upload"}<input type="file" accept="image/*" hidden data-upload="${k}"></label>${src ? `<button type="button" class="btn btn-sm" data-clear="${k}">Remove</button>` : ""}</div>
            <span class="pf-hint">${hint}</span></div></div></div>`;
        };
        const seg = (k, label, opts, val) => `<div class="field"><label>${label}</label><div class="pf-seg">${opts.map(([x, l, st]) => `<button type="button" class="${val === x ? "on" : ""}" data-set="${k}" data-v="${x}"${st ? ` style="${st}"` : ""}>${l}</button>`).join("")}</div></div>`;
        const color = (k, label, val) => `<label class="pf-color"><input type="color" data-k="${k}" value="${v(val)}"><span><b>${label}</b><small>${v(val)}</small></span></label>`;
        const PALETTES = [["Classic", "#ffffff", "#111111", "#111111"], ["Sand", "#f7f4f0", "#2b211a", "#8a5a3b"], ["Ocean", "#eef6fb", "#0b2a3f", "#0b6e99"], ["Forest", "#f3f7f1", "#1c3326", "#2f6b2a"], ["Berry", "#fdf3f6", "#3d1527", "#ad1a72"], ["Night", "#14141c", "#ffffff", "#ff7a59"]];
        // The first four always show; others are added with "Add social media"
        const BASE = ["facebook", "instagram", "youtube", "tiktok"];
        const shown = [...BASE, ...Object.keys(so).filter((k) => !BASE.includes(k) && SiteKit.SOCIALS[k])];
        const more = Object.keys(SiteKit.SOCIALS).filter((k) => !shown.includes(k));
        return `${head("Preferences", "Your website's important settings in one place. Changes save automatically.", `<span class="pf-saved" id="pf-saved">${icon("check")}All changes saved</span>`)}
          <form id="prefs-form" autocomplete="off" onsubmit="return false">
            <div class="pf-stack">
              <div class="card"><div class="card-head"><span class="pf-ico">${icon("store")}</span><span class="card-title">Store details<small>Header, footer and Contact section</small></span></div><div class="card-body">
                  ${text("name", "Website name", s.name, { max: 40, ph: "My Store" })}
                  ${image("header.logo", "Logo", h.logo, "Shown beside your website name in the header and footer. A square image (512 × 512) works best.")}
                  <div class="row">${text("phone", "Phone", s.phone, { max: 30, ph: "01XXX-XXXXXX" })}${text("email", "Email", s.email, { max: 120, ph: "hello@yourstore.com", type: "email" })}</div>
                  ${text("address", "Address", s.address, { max: 160, ph: "House, road, area, city" })}
              </div></div>
              <div class="card"><div class="card-head"><span class="pf-ico">${icon("globe")}</span><span class="card-title">Social media<small>Shown in your website's footer</small></span></div><div class="card-body">
                  ${shown.map((k) => `<div class="pf-social"><span class="pf-social-ico">${SiteKit.socialIcon(k)}</span><div class="field"><label for="p-${k}">${SiteKit.SOCIALS[k].name}</label><input class="input" id="p-${k}" data-k="social.${k}" type="url" maxlength="200" value="${v(so[k])}" placeholder="${SiteKit.SOCIALS[k].ph}"></div>${BASE.includes(k) ? "" : `<button type="button" class="icon-btn pf-social-x" data-remove-social="${k}" aria-label="Remove ${SiteKit.SOCIALS[k].name}" title="Remove">${icon("x")}</button>`}</div>`).join("")}
                  ${more.length ? `<div class="v-more pf-add-social"><button type="button" class="btn" data-action="version-menu" aria-haspopup="menu" aria-expanded="false">${icon("plus")}Add social media</button>
                    <div class="v-menu" role="menu" hidden>${more.map((k) => `<button type="button" role="menuitem" data-add-social="${k}"><span class="pf-menu-ico">${SiteKit.socialIcon(k)}</span><span><b>${SiteKit.SOCIALS[k].name}</b></span></button>`).join("")}</div></div>` : ""}
                  ${text("footer.copyright", "Footer copyright line", f.copyright, { max: 120, ph: `© ${new Date().getFullYear()} ${s.name || "My Store"}. All rights reserved.` })}
              </div></div>
              <div class="card"><div class="card-head"><span class="pf-ico">${icon("search")}</span><span class="card-title">Search engine listing</span></div><div class="card-body">
                  <div class="serp"><span class="serp-url">${esc(siteUrl())}</span><b class="serp-title" id="serp-title">${esc(title)}</b><span class="serp-desc" id="serp-desc">${esc(desc || "Add a description so people know what you sell.")}</span></div>
                  ${text("seo.title", "Title in Google", seo.title, { max: 70, ph: s.name || "My Store", hint: `<span data-count="seo.title">${seo.title.length}</span> of 70 characters` })}
                  <div class="field"><label for="p-desc">Description</label><textarea class="textarea" id="p-desc" data-k="seo.description" maxlength="160" placeholder="e.g. Handmade furniture delivered across Bangladesh.">${esc(seo.description)}</textarea><span class="pf-hint"><span data-count="seo.description">${seo.description.length}</span> of 160 characters</span></div>
                  ${image("seo.image", "Share image", seo.image, "Shown when your link is shared on Facebook, WhatsApp or Messenger. 1200 × 630 works best.", true)}
              </div></div>
              <div class="card"><div class="card-head"><span class="pf-ico">${icon("megaphone")}</span><span class="card-title">Promotional banner<small>A short message at the very top of every page</small></span>
                <label class="switch" style="margin-left:auto"><input type="checkbox" data-k="header.announcement.show" ${h.announcement.show ? "checked" : ""} aria-label="Show the promotional banner"><i></i></label></div><div class="card-body">
                  <div class="pf-announce-demo ${h.announcement.show ? "" : "off"}" style="${esc(SiteKit.announceStyle(h.announcement) || `background:${s.accent};color:${SiteKit.isDark(s.accent) ? "#fff" : "#111"}`)}" id="pf-announce-demo">${esc(h.announcement.text || "Your message")}${h.announcement.link ? " →" : ""}</div>
                  <div class="pf-banner-edit"><span class="muted small">Change the message, link and color in Navigation.</span><button type="button" class="btn btn-sm" data-edit-banner>${icon("edit")}Edit banner</button></div>
              </div></div>
              <div class="card"><div class="card-head"><span class="pf-ico">${icon("palette")}</span><span class="card-title">Look &amp; feel<small>Colors, fonts and buttons for your whole website</small></span></div>
                <div class="card-body pf-look">
                  <div>
                    <div class="field"><label>Color sets</label><div class="pf-palettes">${PALETTES.map(([n, bg, tx, ac]) => `<button type="button" data-palette="${bg},${tx},${ac}" class="${s.bg === bg && s.accent === ac ? "on" : ""}"><i style="background:${bg}"></i><i style="background:${ac}"></i>${n}</button>`).join("")}</div></div>
                    <div class="pf-colors">${color("bg", "Background", s.bg)}${color("text", "Text", s.text)}${color("accent", "Buttons", s.accent)}</div>
                    ${seg("headingFont", "Heading font", Object.entries(SiteKit.FONTS).map(([k, x]) => [k, x.label, `font-family:${esc(x.css)}`]), s.headingFont)}
                    ${seg("bodyFont", "Body font", Object.entries(SiteKit.FONTS).filter(([k]) => k !== "elegant").map(([k, x]) => [k, x.label, `font-family:${esc(x.css)}`]), s.bodyFont)}
                    ${seg("radius", "Button corners", [["sharp", "Square"], ["soft", "Soft"], ["round", "Round"]], s.radius)}
                    ${seg("lang", "Website language", SiteKit.LANGS, s.lang || "en")}
                    <span class="pf-hint" style="margin-top:-6px;display:block">The words your website shows on its own: Add to cart, the cart, prices and checkout totals. Your own text stays as you wrote it.</span>
                  </div>
                  <div class="pf-preview"><span class="pf-preview-label">Live preview</span><div class="th-screen" data-w="1280"><iframe class="th-canvas" style="width:1280px" id="pf-frame" srcdoc="${esc(SiteKit.documentHTML(s, store.pages, { thumb: true, page: store.pages[0], products: store.products }))}" title="Website preview" tabindex="-1"></iframe></div></div>
                </div>
              </div>
              <div class="card pf-status ${store.published ? "live" : ""}">
                <span class="pf-status-ico">${icon(store.published ? "check" : "rocket")}</span>
                <div class="pf-status-text"><b>${store.published ? "Your website is live" : "Your website isn't live yet"}</b>
                  <span>${esc(siteUrl())}${store.published ? ` · published ${stamp(store.publishedAt)}` : " · publish it to let customers visit"}</span></div>
                <div class="pf-status-btns"><button type="button" class="btn" data-action="view-store">${icon("external")}View your store</button><button type="button" class="btn btn-primary" data-action="publish">${icon("rocket")}${store.published ? "Publish changes" : "Publish website"}</button></div>
              </div>
            </div>
          </form>
        </div>`;
      },
      mount: (view) => {
        if (previewObserver) previewObserver.disconnect();
        previewObserver = fitPreviews(view);
        const form = view.querySelector("#prefs-form"), saved = view.querySelector("#pf-saved");
        const get = (o, k) => k.split(".").reduce((a, x) => (a == null ? a : a[x]), o);
        const set = (o, k, val) => { const ks = k.split("."), last = ks.pop(); ks.reduce((a, x) => (a[x] ??= {}), o)[last] = val; };
        let t = 0, pt = 0;
        const changed = (rerender) => {
          saved.classList.add("saving"); saved.lastChild.textContent = "Saving…";
          touchSite(); persist();
          clearTimeout(t); t = setTimeout(() => { saved.classList.remove("saving"); saved.lastChild.textContent = "All changes saved"; }, 900);
          if (rerender === true) { const y = document.querySelector(".scroll").scrollTop; go(); document.querySelector(".scroll").scrollTop = y; return; }
          // Refresh the live preview (after a short pause while typing; at once for a tap). The new preview loads
          // behind the old one and takes its place when ready, so it never flashes white.
          clearTimeout(pt); pt = setTimeout(() => {
            const fr = view.querySelector("#pf-frame");
            if (!fr) return;
            const next = fr.cloneNode(false);
            next.style.visibility = "hidden";
            next.addEventListener("load", () => { view.querySelectorAll("#pf-frame").forEach((x) => { if (x !== next) x.remove(); }); next.style.visibility = ""; }, { once: true });
            next.srcdoc = SiteKit.documentHTML(store.site, store.pages, { thumb: true, page: store.pages[0], products: store.products });
            fr.after(next);
          }, rerender === "now" ? 0 : 500);
        };
        // A tap on a choice marks it right where it is (the page isn't drawn again, so nothing jumps)
        const mark = (b, group) => form.querySelectorAll(group).forEach((x) => x.classList.toggle("on", x === b));
        form.addEventListener("input", (e) => {
          const el = e.target, k = el.dataset.k;
          if (!k || el.type === "checkbox") return;
          set(store.site, k, el.value);
          if (k === "phone" || k === "address") store.settings[k] = el.value;
          if (k === "seo.title" || k === "name") view.querySelector("#serp-title").textContent = store.site.seo.title || store.site.name || "My Store";
          if (k === "seo.description") view.querySelector("#serp-desc").textContent = store.site.seo.description || "Add a description so people know what you sell.";
          if (el.type === "color") el.closest(".pf-color").querySelector("small").textContent = el.value;
          view.querySelectorAll(`[data-count="${k}"]`).forEach((c) => { c.textContent = el.value.length; });
          changed(false);
        });
        form.addEventListener("change", async (e) => {
          const el = e.target;
          if (el.type === "checkbox" && el.dataset.k) {
            set(store.site, el.dataset.k, el.checked);
            if (el.dataset.k === "header.announcement.show") view.querySelector("#pf-announce-demo")?.classList.toggle("off", !el.checked);
            changed("now");
          }
          if (el.type === "color") { mark(null, ".pf-palettes button"); changed("now"); }
          if (el.dataset.upload && el.files[0]) {
            const btn = el.closest(".btn"); btn.classList.add("busy");
            try { set(store.site, el.dataset.upload, await SiteEditor.upload(el.files[0])); changed(true); toast("Image uploaded"); }
            catch (err) { toast(err.message); btn.classList.remove("busy"); }
          }
        });
        form.addEventListener("click", (e) => {
          const b = e.target.closest("button");
          if (!b) return;
          if (b.hasAttribute("data-edit-banner")) { navTab = "banner"; location.hash = "#/navigation"; return; }
          if (b.dataset.set) { set(store.site, b.dataset.set, b.dataset.v); mark(b, `[data-set="${b.dataset.set}"]`); changed("now"); }
          else if (b.dataset.palette) {
            const [bg, tx, ac] = b.dataset.palette.split(",");
            Object.assign(store.site, { bg, text: tx, accent: ac });
            mark(b, ".pf-palettes button");
            [["bg", bg], ["text", tx], ["accent", ac]].forEach(([k, val]) => { const inp = form.querySelector(`input[type=color][data-k="${k}"]`); if (inp) { inp.value = val; inp.closest(".pf-color").querySelector("small").textContent = val; } });
            changed("now");
          }
          else if (b.dataset.clear) { set(store.site, b.dataset.clear, ""); changed(true); }
          else if (b.dataset.addSocial) {
            const k = b.dataset.addSocial;
            store.site.social[k] = ""; changed(true);
            setTimeout(() => document.getElementById("p-" + k)?.focus(), 0);
          } else if (b.dataset.removeSocial) { delete store.site.social[b.dataset.removeSocial]; changed(true); }
        });
      },
    },

    // ---------- Website: the Website tab on phones. A live phone with three ways in ----------
    // Edit Nav and Edit Pages sit above the phone, Edit Sticky under it; a dotted line joins each to its part
    // of the website (the header, the page, the sticky bar)
    site: {
      title: "Website",
      render: () => {
        const mb = store.site.header.mbar || {}, look = (SiteKit.MBAR_STYLES.find((x) => x.id === mb.style) || SiteKit.MBAR_STYLES[0]).name;
        const card = (id, href, ic, label, sub, cls = "") => `<a class="wh-btn${cls}" data-wh="${id}" href="${href}"><span class="wh-btn-ico">${icon(ic)}</span><span class="wh-btn-t"><b>Edit ${label}</b><small>${esc(sub)}</small></span>${id === "sticky" ? `<span class="wh-btn-go">${icon("chevronRight")}</span>` : ""}</a>`;
        const hot = (id, label, href) => `<a class="wh-hot" data-hot="${id}" href="${href}" tabindex="-1" aria-hidden="true" title="Edit ${label}"></a>`;
        return `${wsTop("Edit Website", "#/home", true)}
          <div class="wh-stage">
            <svg class="wh-links" aria-hidden="true"></svg>
            <div class="wh-top">
              ${card("nav", "#/site-nav", "edit", "Nav", "Banner & menu", " wh-main")}
              ${card("pages", "#/site-pages", "pages", "Pages", `${store.pages.length} ${store.pages.length === 1 ? "page" : "pages"}`)}
            </div>
            <div class="wh-card">
              ${wsScreen(SiteKit.storeHTML(store.site, store.pages, { products: store.products, discounts: discountsForSite() }), 360, "wh-screen ws-site")}
              ${hot("nav", "Nav", "#/site-nav")}${hot("pages", "Pages", "#/site-pages")}${hot("sticky", "Sticky", "#/site-sticky")}
            </div>
            ${card("sticky", "#/site-sticky", "layers", "Sticky", mb.show ? look : "Off", " wh-wide")}
          </div>
        </div>`;
      },
      // Publishing or saving only updates the Publish dot; the screen stays as it is (no reload, no jump)
      update: (view) => {
        if (!view.querySelector(".wh-stage")) return false;
        view.querySelector(".ws-publish").classList.toggle("has-changes", unpublished());
        return true;
      },
      mount: (view) => {
        // Listeners go on this screen (made anew with each draw), never on #view, so they never pile up
        wsMount(view);
        const stage = view.querySelector(".wh-stage"), sc = view.querySelector(".wh-screen"), phone = view.querySelector(".wh-card"), svg = view.querySelector(".wh-links");
        // Each line: from its button to its part of the website, in its own colour, ending in a dot
        const COLORS = { nav: "#a43ad6", pages: "#2f7be8", sticky: "#f59e0b" };
        const place = () => {
          const d = sc.querySelector("iframe").contentDocument;
          const k = sc.clientWidth / 360, H = sc.clientHeight;
          if (!d || !d.body || !k) return;
          // The live website holds every page; the one on show is the one not hidden
          const shown = d.querySelector("[data-slug]:not([hidden])") || d;
          const head = shown.querySelector(".s-header"), bar = shown.querySelector(".s-mbar");
          const barOn = bar && getComputedStyle(bar).display !== "none";
          const headBot = head ? Math.min(H * 0.3, head.getBoundingClientRect().bottom * k) : H * 0.1;
          const barTop = barOn ? Math.min(H - 24, bar.getBoundingClientRect().top * k) : H - 34;
          const spots = { nav: [0, headBot], pages: [headBot, barTop], sticky: [barTop, H] };
          view.querySelectorAll(".wh-hot").forEach((a) => { const [t, b] = spots[a.dataset.hot]; a.style.top = Math.round(sc.offsetTop + t) + "px"; a.style.height = Math.max(24, Math.round(b - t)) + "px"; });

          // The lines, measured from the stage
          const S = stage.getBoundingClientRect(), P = phone.getBoundingClientRect(), sy = sc.getBoundingClientRect().top - S.top;
          const box = (id) => { const r = view.querySelector(`.wh-btn[data-wh="${id}"]`).getBoundingClientRect(); return { l: r.left - S.left, r: r.right - S.left, t: r.top - S.top, b: r.bottom - S.top, w: r.width, h: r.height }; };
          const pl = P.left - S.left, pr = P.right - S.left, pb = P.bottom - S.top;
          const nav = box("nav"), pages = box("pages"), sticky = box("sticky");
          const navY = sy + headBot * 0.55, pageY = sy + headBot + (barTop - headBot) * 0.42;
          const lines = [
            // Edit Nav: from under the button, round the left of the phone, into the header
            ["nav", `M${nav.l + 26} ${nav.b + 2}C${nav.l - 4} ${nav.b + 40} ${pl - 46} ${navY - 30} ${pl} ${navY}`, [pl, navY]],
            // Edit Pages: from under the button, down the right of the phone, into the page
            ["pages", `M${pages.r - 26} ${pages.b + 2}C${pages.r + 2} ${pages.b + 120} ${pr + 30} ${pageY - 90} ${pr} ${pageY}`, [pr, pageY]],
            // Edit Sticky: from the sticky bar, down into its button
            ["sticky", `M${pl + (pr - pl) * 0.78} ${pb}C${pl + (pr - pl) * 0.8} ${pb + 26} ${sticky.l + sticky.w * 0.72} ${sticky.t + sticky.h * 0.25} ${sticky.l + sticky.w * 0.6} ${sticky.t + sticky.h * 0.5}`, [pl + (pr - pl) * 0.78, pb]],
          ];
          svg.setAttribute("viewBox", `0 0 ${S.width} ${S.height}`);
          svg.innerHTML = lines.map(([id, path, [x, y]]) => `<g data-line="${id}" style="--c:${COLORS[id]}"><path d="${path}"/><circle cx="${x}" cy="${y}" r="5.5"/></g>`).join("");
          stage.classList.add("placed");
        };
        sc.onFit = place;
        // Pointing at a part of the phone highlights its button and line, and the other way round
        const glow = (id) => view.querySelectorAll("[data-wh], [data-hot], [data-line]").forEach((el) => el.classList.toggle("glow", !!id && (el.dataset.wh || el.dataset.hot || el.dataset.line) === id));
        stage.addEventListener("pointerover", (e) => { const el = e.target.closest("[data-wh], [data-hot]"); glow(el ? el.dataset.wh || el.dataset.hot : null); });
        stage.addEventListener("pointerleave", () => glow(null));
      },
    },

    // ---------- Website → Edit Nav: every part of the top of the website (banner, logo, icons, menu, search) ----------
    "site-nav": {
      title: "Edit Nav",
      render: () => `${wsTop("Edit Nav")}
          <div class="card ws-live mn-live" data-live="Live preview">${wsScreen(navPhoneDoc(), "auto", "mn-screen", "content")}</div>
          <div class="mn-tabs" role="tablist">${MN_TABS.map(([id, ic, label]) => `<button type="button" role="tab" data-mn-tab="${id}" class="${mnTab === id ? "on" : ""}" aria-selected="${mnTab === id}">${icon(ic)}<span>${label}</span></button>`).join("")}</div>
          <div class="mn-cards">${wsNavCard()}</div>
        </div>`,
      update: (view) => {
        if (!view.querySelector(".mn-cards")) return false;
        view.querySelectorAll("[data-mn-tab]").forEach((b) => { const on = b.dataset.mnTab === mnTab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
        view.querySelector(".mn-cards").innerHTML = wsNavCard();
        view.querySelector(".ws-publish").classList.toggle("has-changes", unpublished());
        const sc = view.querySelector(".mn-screen");
        wsSwap(sc, navPhoneDoc());
        if (sc.onFit) sc.onFit();
        return true;
      },
      mount: (view) => {
        // Listeners go on this screen (made anew with each draw), never on #view, so they never pile up
        const root = view.querySelector(".ws-page");
        wsMount(view);
        const sc = view.querySelector(".mn-screen");
        const hset = (k, val) => { const ks = k.split("."), last = ks.pop(); ks.reduce((o, x) => (o[x] ??= {}), store.site.header)[last] = val; };
        const tab = (id) => {
          if (!id || id === mnTab) return;
          mnTab = id; go();
          const t = view.querySelector(`[data-mn-tab="${id}"]`); if (t) t.scrollIntoView({ inline: "center", block: "nearest" });
        };
        // The preview: the part being edited is outlined, and tapping a part opens its tab
        const PART_CSS = "<style>body[data-part] .s-header>*{transition:outline-color .2s}body[data-part=banner] .announce,body[data-part=logo] .s-header .logo,body[data-part=buttons] .s-header .tools,body[data-part=menu] .s-header .burger,body[data-part=search] .s-header .h-search{outline:2px dashed #0e7a4b;outline-offset:3px;border-radius:10px}.s-header *{cursor:pointer}</style>";
        const hook = () => sc.querySelectorAll("iframe").forEach((f) => {
          const d = f.contentDocument;
          if (!d || !d.body) return;
          d.body.dataset.part = mnTab;
          if (d.wsParts) return;
          d.wsParts = true;
          d.head.insertAdjacentHTML("beforeend", PART_CSS);
          d.addEventListener("click", (e) => {
            const t = e.target;
            tab(t.closest(".announce") ? "banner" : t.closest(".logo") ? "logo" : t.closest(".burger, .menu") ? "menu" : t.closest(".h-search") ? "search" : t.closest(".tools") ? (t.closest(`[title="${SiteKit.tr(store.site, "Search")}"]`) ? "search" : "buttons") : null);
          });
        });
        sc.onFit = hook;
        let tt = 0;
        const later = () => { touchSite(); persist(); clearTimeout(tt); tt = setTimeout(() => wsSwap(sc, navPhoneDoc()), 300); };
        root.addEventListener("input", (e) => {
          const el = e.target;
          if (el.dataset.annCustom !== undefined) { hset("announcement.bg", el.value); hset("announcement.color", ""); later(); }
          else if (el.dataset.siteName !== undefined) { store.site.name = el.value.slice(0, 40); later(); }
          else if (el.dataset.nk && el.type !== "checkbox") { hset(el.dataset.nk, el.value); later(); }
        });
        root.addEventListener("change", async (e) => {
          const el = e.target;
          if (el.type === "checkbox" && el.dataset.nk) { hset(el.dataset.nk, el.checked); touchSite(); persist(); go(); }
          else if (el.dataset.annCustom !== undefined || el.dataset.siteName !== undefined) go();
          else if (el.dataset.logo !== undefined && el.files[0]) {
            const lab = el.closest("label"); lab.classList.add("busy");
            try { hset("logo", await SiteEditor.upload(el.files[0])); touchSite(); persist(); go(); toast("Logo uploaded"); }
            catch (err) { toast(err.message); lab.classList.remove("busy"); }
          }
        });
        root.addEventListener("click", (e) => {
          const t = e.target.closest("[data-mn-tab]");
          if (t) { tab(t.dataset.mnTab); return; }
          const c = e.target.closest("[data-ann]");
          if (c) {
            const [bg, tx] = c.dataset.ann.split(",");
            hset("announcement.bg", bg); hset("announcement.color", tx);
            if (!store.site.header.announcement.show) hset("announcement.show", true);
            touchSite(); persist(); go(); return;
          }
          if (e.target.closest("[data-logo-clear]")) { hset("logo", ""); hset("hideName", false); touchSite(); persist(); go(); return; }
          if (e.target.closest("[data-mn-add]")) {
            if (menuTopCount() >= MENU_MAX) { toast(`The menu holds ${MENU_MAX} pages. Remove one first.`); return; }
            actions["nav-add-item"]();
          }
        });
      },
    },

    // ---------- Website → Edit Pages: every page as a card; Edit opens it with the page left and its content right ----------
    "site-pages": {
      title: "Edit Pages",
      render: () => {
        const menuN = menuTopCount(), canAdd = withinLimit(plan().pages, pageCount());
        const menu = menuRows(), checkout = store.pages.filter((p) => p.system), landing = store.pages.filter((p) => !p.inNav && !p.system);
        // Each page as a card: a small live picture of the page on top (without the sticky bar, so the page shows),
        // then its name, Edit and settings
        const card = (p, kind, child) => {
          const chips = kind === "landing" ? [p.hideHeader && "No header", p.hideMbar && "No sticky bar"].filter(Boolean) : child ? ["In a dropdown"] : [];
          const n = (p.sections || []).filter((x) => !x.hidden).length;
          return `<article class="pc">
            <a class="pc-shot" href="#/website?page=${p.id}&split=1" tabindex="-1" aria-hidden="true">${wsScreen(pageDoc({ ...p, hideMbar: true }), 360, "pc-screen")}</a>
            <a class="pc-top" href="#/website?page=${p.id}&split=1"><span class="wl-ico ${kind}">${icon(kind === "checkout" ? "cart" : kind === "landing" ? "rocket" : p.locked ? "home" : "pages")}</span><span class="wl-t"><b>${esc(p.title)}</b><small>/${esc(p.slug)} · ${n} ${n === 1 ? "part" : "parts"}</small>${chips.length ? `<span class="wl-chips">${chips.map((c) => `<i>${c}</i>`).join("")}</span>` : ""}</span></a>
            <div class="pc-acts">
              <a class="btn btn-primary pc-edit" href="#/website?page=${p.id}&split=1">${icon("edit")}Edit</a>
              <button type="button" class="btn pc-set" data-wp-set="${p.id}" aria-label="Settings for ${esc(p.title)}" title="Settings">${icon("settings")}</button>
            </div>
          </article>`;
        };
        const group = (title, sub, cards, add) => `<section class="pc-group"><div class="wl-head"><div><b>${title}</b><small>${sub}</small></div></div><div class="pc-list">${cards || '<p class="wl-empty">No pages yet.</p>'}</div>${add || ""}</section>`;
        return `${wsTop("Edit Pages")}
          <p class="ws-intro">Tap Edit to change a page. <span class="wp-meter${menuN >= MENU_MAX ? " full" : ""}">${menuN}/${MENU_MAX} in menu</span></p>
          ${group("Menu pages", "Linked in your website's menu, up to " + MENU_MAX, menu.map((r) => card(r.p, "menu", r.child)).join(""),
            canAdd && menuN < MENU_MAX ? `<button type="button" class="wl-add" data-wp-add="menu">${icon("plus")}Add menu page</button>` : "")}
          ${group("Checkout page", "Where customers place their order", checkout.map((p) => card(p, "checkout")).join(""))}
          ${group("Landing pages", "Outside the menu, for ads and offers. The header or sticky bar can be hidden on them.", landing.map((p) => card(p, "landing")).join(""),
            canAdd ? `<button type="button" class="wl-add" data-wp-add="landing">${icon("plus")}Add landing page</button>` : "")}
          ${canAdd ? "" : `<p class="ws-intro">Your ${esc(plan().name)} plan allows ${plan().pages} pages.</p>`}
        </div>`;
      },
      mount: (view) => {
        // Listeners go on this screen (made anew with each draw), never on #view, so they never pile up
        const root = view.querySelector(".ws-page");
        wsMount(view);
        root.addEventListener("click", (e) => {
          const b = e.target.closest("[data-wp-set], [data-wp-add]");
          if (!b) return;
          if (b.dataset.wpAdd) wsAddPage(b.dataset.wpAdd);
          else wsPageSettings(store.pages.find((p) => p.id === b.dataset.wpSet));
        });
      },
    },

    // ---------- Website → Edit Sticky: the bar live, and a tab for each thing about it ----------
    "site-sticky": {
      title: "Edit Sticky",
      render: () => `${wsTop("Edit Sticky")}
          <div class="card ws-live wsk-live2" data-live="Live preview">${wsScreen(wskDoc(), "auto", "wsk-screen2")}</div>
          <div class="mn-tabs" role="tablist">${WSK_TABS.map(([id, ic, label]) => `<button type="button" role="tab" data-wsk-tab="${id}" class="${wskTab === id ? "on" : ""}" aria-selected="${wskTab === id}">${icon(ic)}<span>${label}</span></button>`).join("")}</div>
          <div class="mn-cards wsk">${wskCard()}</div>
        </div>`,
      update: (view) => {
        if (!view.querySelector(".wsk-screen2")) return false;
        view.querySelectorAll("[data-wsk-tab]").forEach((b) => { const on = b.dataset.wskTab === wskTab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
        view.querySelector(".mn-cards").innerHTML = wskCard();
        view.querySelector(".ws-publish").classList.toggle("has-changes", unpublished());
        const sc = view.querySelector(".wsk-screen2");
        wsSwap(sc, wskDoc());
        if (sc.onFit) sc.onFit();
        return true;
      },
      mount: (view) => {
        // Listeners go on this screen (made anew with each draw), never on #view, so they never pile up
        const root = view.querySelector(".ws-page");
        const sc = view.querySelector(".wsk-screen2");
        wsMount(view);
        const mb = () => store.site.header.mbar;
        const tab = (id) => { if (id && id !== wskTab) { wskTab = id; go(); const t = view.querySelector(`[data-wsk-tab="${id}"]`); if (t) t.scrollIntoView({ inline: "center", block: "nearest" }); } };
        // Tap the bar: its buttons open Buttons, the main button opens Main button, the rest of the bar opens Look
        sc.onFit = wsParts(sc, ".s-mbar,.s-mbar>*{cursor:pointer}body[data-part=look] .s-mbar,body[data-part=colors] .s-mbar,body[data-part=shape] .s-mbar{outline:2.5px dashed #0e7a4b;outline-offset:3px}body[data-part=buttons] .s-mbar>*:not(.mb-cta){outline:2px dashed #0e7a4b;outline-offset:1px;border-radius:12px}body[data-part=main] .s-mbar .mb-cta{outline:2.5px dashed #0e7a4b;outline-offset:3px}",
          (d) => { d.body.dataset.part = wskTab; },
          (t) => { if (!t.closest(".s-mbar")) return; tab(t.closest(".mb-cta") ? "main" : t.closest(".s-mbar > *") ? "buttons" : "look"); });
        const saved = () => { touchSite(); persist(); go(); };
        let tt = 0;
        root.addEventListener("click", (e) => {
          const t = e.target.closest("[data-wsk-tab], [data-mb-style], [data-mb-set], [data-mb-clear]");
          if (!t) return;
          if (t.dataset.wskTab) { tab(t.dataset.wskTab); return; }
          if (t.dataset.mbStyle) {
            mb().style = t.dataset.mbStyle; mb().show = true;
            if ((t.dataset.mbStyle === "buy" || t.dataset.mbStyle === "center") && !mb().cta) mb().cta = store.site.lang === "bn" ? "অর্ডার করুন" : "Order now";
            saved(); return;
          }
          if (t.dataset.mbSet) { mb()[t.dataset.mbSet] = t.dataset.v; saved(); return; }
          if (t.dataset.mbClear) { mb()[t.dataset.mbClear] = ""; saved(); }
        });
        root.addEventListener("change", (e) => {
          const el = e.target;
          if (el.dataset.mb) { mb()[el.dataset.mb] = el.checked; saved(); }
          else if (el.dataset.mbPage) { const p = store.pages.find((x) => x.id === el.dataset.mbPage); p.hideMbar = !el.checked; saved(); }
          else if (el.dataset.mbColor) saved();
        });
        // Typing and colour picking show on the bar as you go (the field you're in stays put)
        root.addEventListener("input", (e) => {
          const el = e.target, k = el.dataset.mbText || el.dataset.mbColor;
          if (!k) return;
          mb()[k] = el.dataset.mbText ? el.value.slice(0, k === "cta" ? 24 : 200) : el.value;
          touchSite(); persist();
          clearTimeout(tt); tt = setTimeout(() => { wsSwap(sc, wskDoc()); }, 300);
        });
      },
    },

    website: {
      title: "Edit website",
      render: () => '<div class="ed-root"></div>',
      mount: (view) => SiteEditor.mount(view.querySelector(".ed-root"), {
        store, account, catalog, icon, toast, confirm, dialog, touchSite, persist, syncPayments,
        publish: () => actions.publish(),
        canAddPage: () => withinLimit(plan().pages, pageCount()),
        // Add page in the editor: the same window as Pages (a page or a landing page)
        newPage: (done) => pageDialog(null, done),
        // From Website → Edit Pages on a phone: the website and its parts side by side
        ...(/[?&]split=1/.test(location.hash) && matchMedia("(max-width: 760px)").matches ? { split: true, publishLabel: () => "Publish" } : {}),
      }),
    },

    pages: {
      title: "Pages",
      render: () => {
        const lim = plan().pages, n = pageCount(), canAdd = withinLimit(lim, n);
        const meter = lim == null ? `<span class="pg-usage">${n} pages · unlimited</span>`
          : `<span class="pg-usage"><span>${n} of ${lim} pages</span><i><b style="width:${Math.min(100, (n / lim) * 100)}%"></b></i></span>`;
        return `${head("Pages", "Every page of your website. Click Edit to change what's on a page.", `${meter}<button class="btn btn-primary" data-action="add-page" ${canAdd ? "" : "disabled"}>${icon("plus")}Add page</button>`)}
          ${limitCallout("pages", n, lim)}
          <div class="pg-grid">${store.pages.map((p) => {
            const count = (p.sections || []).filter((x) => !x.hidden).length;
            return `<article class="pg-card">
              <a class="pg-thumb th-screen" data-w="1280" href="#/website?page=${p.id}" aria-label="Edit ${esc(p.title)}" tabindex="-1">
                <iframe class="th-canvas" style="width:1280px" srcdoc="${esc(SiteKit.documentHTML(store.site, store.pages, { thumb: true, page: p, products: store.products }))}" title="${esc(p.title)} preview" tabindex="-1" loading="lazy"></iframe>
              </a>
              <div class="pg-body">
                <div class="pg-name"><b>${esc(p.title)}</b>${p.system === "checkout" ? '<span class="tag">Checkout</span>' : p.locked ? '<span class="tag green">Home page</span>' : ""}</div>
                <span class="pg-link">${esc(siteUrl())}/${esc(p.slug)}</span>
                <div class="pg-meta"><span class="pg-chip ${p.inNav ? "on" : ""}">${p.system ? "Opens from the cart" : p.inNav ? "In menu" : "Not in menu"}</span><span class="pg-chip">${count} ${count === 1 ? "section" : "sections"}</span></div>
              </div>
              <div class="pg-actions">
                <a class="btn btn-sm btn-primary" href="#/website?page=${p.id}">${icon("brush")}Edit</a>
                <div class="v-more">
                  <button class="icon-btn" data-action="version-menu" aria-haspopup="menu" aria-expanded="false" aria-label="More options for ${esc(p.title)}" title="More options">${icon("dots")}</button>
                  <div class="v-menu" role="menu" hidden>
                    <button role="menuitem" data-action="page-view" data-id="${p.id}">${icon("external")}<span><b>View</b><small>Open this page in a new tab</small></span></button>
                    <button role="menuitem" data-action="nav-edit" data-id="${p.id}">${icon("edit")}<span><b>Rename</b><small>Change the name or link</small></span></button>
                    ${p.system ? "" : `<button role="menuitem" data-action="page-toggle-nav" data-id="${p.id}">${icon("menu")}<span><b>${p.inNav ? "Hide from menu" : "Show in menu"}</b><small>${p.inNav ? "The page stays, it just leaves the top menu" : "Add it to your website's top menu"}</small></span></button>`}
                    ${p.system ? `<button role="menuitem" data-action="page-reset" data-id="${p.id}">${icon("undo")}<span><b>Reset</b><small>Go back to the original checkout page</small></span></button>` : ""}
                    ${p.locked ? "" : `<button role="menuitem" class="danger" data-action="delete-page" data-id="${p.id}">${icon("trash")}<span><b>Delete</b><small>Remove this page from your website</small></span></button>`}
                  </div>
                </div>
              </div>
            </article>`;
          }).join("")}
            ${canAdd ? `<button class="pg-card pg-new" data-action="add-page">${icon("plus")}<b>Add a page</b><span>About, FAQ, Size guide…</span></button>` : ""}
          </div>
        </div>`;
      },
      mount: (view) => { if (previewObserver) previewObserver.disconnect(); previewObserver = fitPreviews(view); },
    },
  };


  // ---------- Actions ----------
  // Re-render the page, and the Settings popup when it's open
  const go = () => {
    const name = location.hash.replace(/^#\/?/, "").split("?")[0], route = routes[name];
    // Redrawing the same page keeps where you were scrolled to (only moving to another page starts at the top)
    const sc = document.querySelector(".scroll"), y = sc ? sc.scrollTop : 0;
    // Rows of chips that scroll sideways (order filters, tabs) keep their place too, so the chip you tapped doesn't jump
    const ROWS = "#view .seg, #view .mn-tabs", xs = [...document.querySelectorAll(ROWS)].map((e) => e.scrollLeft);
    if (!(route && route.update && route.update(document.getElementById("view")))) {
      rerender(); if (sc) sc.scrollTop = y;
      document.querySelectorAll(ROWS).forEach((e, i) => { if (xs[i]) e.scrollLeft = xs[i]; });
    }
    if (settingsEl) settingsEl.refresh();
  };
  let rerender;

  // A category name from a form: "" for none; a new name is added to the categories list
  const categoryFor = (name) => {
    name = String(name || "").trim().slice(0, 30);
    if (!name) return "";
    const known = store.categories.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (known) return known.name;
    store.categories.push({ id: uid("cat"), name, image: "", description: "" });
    return name;
  };
  // Add or edit a category: photo, name, description, and which products are in it
  const categoryDialog = (c) => {
    let photo = c?.image || "";
    const prods = store.products;
    dialog({
      title: c ? "Edit category" : "New category",
      submit: c ? "Save" : "Add category",
      body: `<div class="field"><label>Photo <span class="muted">(optional)</span></label><div class="cat-photo" data-photo></div><span class="pf-hint">Shown on your website's category tiles.</span></div>
        <div class="field"><label for="cat-name">Name</label><input class="input" id="cat-name" name="name" required maxlength="30" value="${esc(c?.name || "")}" placeholder="e.g. Panjabi, Saree, Shoes"></div>
        <div class="field"><label for="cat-desc">Description <span class="muted">(optional)</span></label><textarea class="textarea" id="cat-desc" name="description" rows="2" maxlength="300" placeholder="A line about this category">${esc(c?.description || "")}</textarea></div>
        <div class="field"><label>Products in this category</label>${prods.length ? `<div class="dc-prods cat-prods">${prods.map((p) => `<label><input type="checkbox" name="prod" value="${p.id}" ${c && p.category === c.name ? "checked" : ""}><span class="thumb" style="background:${esc(p.color)}">${SiteKit.safeImg(p.image) ? `<img src="${esc(p.image)}" alt="">` : ""}</span><span>${esc(p.name)}</span><span class="muted small">${p.category && (!c || p.category !== c.name) ? esc(p.category) : ""}</span></label>`).join("")}</div>` : '<p class="muted small">Add products first, then put them in categories.</p>'}</div>`,
      onOpen: (form) => {
        const box = form.querySelector("[data-photo]");
        const draw = () => { box.innerHTML = photo ? `<span class="cat-img"><img src="${esc(photo)}" alt=""></span><button type="button" class="btn btn-sm" data-photo-rm>Remove</button>` : `<label class="pd-up">${icon("image")}<span>Add photo</span><input type="file" accept="image/*" hidden data-photo-up></label>`; };
        draw();
        box.addEventListener("click", (e) => { if (e.target.closest("[data-photo-rm]")) { photo = ""; draw(); } });
        box.addEventListener("change", async (e) => {
          if (!e.target.files || !e.target.files[0]) return;
          e.target.closest(".pd-up").classList.add("busy");
          try { photo = await SiteEditor.upload(e.target.files[0]); } catch (err) { toast(err.message); }
          draw();
        });
      },
      onSubmit: (v, close, form) => {
        const name = v.name.trim().slice(0, 30);
        if (store.categories.some((x) => x !== c && x.name.toLowerCase() === name.toLowerCase())) { toast("You already have a category with this name"); return false; }
        const old = c?.name, picked = new Set([...form.querySelectorAll("input[name=prod]:checked")].map((x) => x.value));
        store.products.forEach((p) => {
          if (picked.has(p.id)) p.category = name;
          else if (old && p.category === old) p.category = "";
        });
        const data = { name, image: photo, description: v.description || "" };
        if (c) Object.assign(c, data); else store.categories.push({ id: uid("cat"), ...data });
        persist(); go(); toast(c ? "Category saved" : "Category added");
      },
    });
  };

  // Add or edit a product: photos, details, price, stock, and sizes/colors customers pick on the website
  const productDialog = (p) => {
    const colors = ["#c8a98a", "#e9e4da", "#8a6a4f", "#d9cfc4", "#b6d3ea", "#dbeddb", "#f5e0e9", "#2f2f2f"];
    let photos = (p?.images && p.images.length ? p.images : p?.image ? [p.image] : []).slice(0, 6);
    const opts = (p?.options || []).map((o) => ({ name: o.name, values: o.values.join(", ") }));
    const optRow = (o, i) => `<div class="pd-opt" data-i="${i}"><input class="input" name="opt_name_${i}" list="pd-opt-names" maxlength="20" placeholder="Size" value="${esc(o?.name || "")}"><input class="input" name="opt_vals_${i}" maxlength="200" placeholder="S, M, L, XL" value="${esc(o?.values || "")}"><button type="button" class="icon-btn danger" data-opt-rm="${i}" aria-label="Remove option" title="Remove">${icon("trash")}</button></div>`;
    dialog({
      title: p ? "Edit product" : "New product",
      size: "lg",
      submit: p ? "Save" : "Add product",
      body: `<div class="field"><label>Photos</label><div class="pd-photos" data-photos></div><span class="pf-hint">Up to 6. The first one is the main photo — click a photo to make it the main one.</span></div>
        <div class="field"><label for="pd-name">Name</label><input class="input" id="pd-name" name="name" required maxlength="80" value="${esc(p?.name || "")}" placeholder="e.g. Cotton Panjabi"></div>
        <div class="field"><label for="pd-desc">Description <span class="muted">(optional)</span></label><textarea class="textarea" id="pd-desc" name="description" rows="3" maxlength="2000" placeholder="Fabric, fit, size guide, care…">${esc(p?.description || "")}</textarea></div>
        <div class="row"><div class="field"><label for="pd-price">Price (৳)</label><input class="input" id="pd-price" name="price" type="number" min="0" step="1" required value="${esc(p?.price ?? "")}" placeholder="1500"></div>
          <div class="field"><label for="pd-compare">Price before sale (৳) <span class="muted">(optional)</span></label><input class="input" id="pd-compare" name="compare" type="number" min="0" step="1" value="${esc(p?.compare || "")}" placeholder="1800"><span class="pf-hint">Shown crossed out, with a “−17%” badge.</span></div></div>
        <div class="row"><div class="field"><label for="pd-stock">Stock</label><input class="input" id="pd-stock" name="stock" type="number" min="0" step="1" value="${esc(p?.stock ?? 10)}"></div>
          <div class="field"><label for="pd-sku">SKU <span class="muted">(optional)</span></label><input class="input" id="pd-sku" name="sku" maxlength="40" value="${esc(p?.sku || "")}" placeholder="PNJ-001"></div></div>
        <div class="row"><div class="field"><label for="pd-cat">Category</label><select class="select" id="pd-cat" name="category"><option value="">No category</option>${store.categories.map((c) => `<option ${c.name === p?.category ? "selected" : ""}>${esc(c.name)}</option>`).join("")}<option value="__new">+ New category…</option></select><input class="input" name="newcat" maxlength="30" placeholder="New category name" hidden style="margin-top:8px"></div>
          <div class="field"><label>Status</label><div class="dc-opts"><label class="dc-opt"><input type="radio" name="status" value="active" ${p?.status !== "draft" ? "checked" : ""}>${icon("eye")}<span>Active</span></label><label class="dc-opt"><input type="radio" name="status" value="draft" ${p?.status === "draft" ? "checked" : ""}>${icon("eyeOff")}<span>Draft (hidden)</span></label></div></div></div>
        <div class="field"><label for="pd-badge">Label on the website <span class="muted">(optional)</span></label><select class="select" id="pd-badge" name="badge">${[["", "No label"], ["new", "New"], ["best", "Best seller"], ["sale", "Sale"]].map(([k, l]) => `<option value="${k}" ${(p?.badge || "") === k ? "selected" : ""}>${l}</option>`).join("")}</select><span class="pf-hint">Shown on the product photo. Products with a sale price count as Sale without a label. The website's New, Best seller and Sale buttons use these.</span></div>
        <div class="field"><label>Sizes, colors and other options <span class="muted">(optional)</span></label>
          <div class="pd-opts" data-opts>${opts.map(optRow).join("")}</div>
          <datalist id="pd-opt-names"><option value="Size"><option value="Color"><option value="Material"><option value="Style"></datalist>
          <div class="pd-opt-add"><button type="button" class="btn btn-sm" data-opt-add>${icon("plus")}Add option</button><button type="button" class="btn btn-sm" data-opt-preset="Size|S, M, L, XL, XXL">Sizes S–XXL</button><button type="button" class="btn btn-sm" data-opt-preset="Color|Black, White, Red, Blue">Colors</button></div>
          <span class="pf-hint">Customers choose these on your website. Up to 2, values separated by commas.</span></div>`,
      onOpen: (form) => {
        const box = form.querySelector("[data-photos]");
        const draw = () => {
          box.innerHTML = photos.map((u, i) => `<div class="pd-photo${i ? "" : " pd-first"}"><button type="button" data-main="${i}" title="Make main photo"><img src="${esc(u)}" alt=""></button>${i ? "" : '<span class="pd-main">Main</span>'}<button type="button" class="pd-x" data-photo-rm="${i}" aria-label="Remove photo">${icon("x")}</button></div>`).join("")
            + (photos.length < 6 ? `<label class="pd-up">${icon("image")}<span>Add photos</span><input type="file" accept="image/*" multiple hidden data-photo-up></label>` : "");
        };
        draw();
        const optsBox = form.querySelector("[data-opts]");
        const optCount = () => optsBox.querySelectorAll(".pd-opt").length;
        const syncAdd = () => form.querySelectorAll("[data-opt-add],[data-opt-preset]").forEach((b) => { b.disabled = optCount() >= 2; });
        syncAdd();
        const addOpt = (name = "", values = "") => {
          if (optCount() >= 2) return;
          const i = Date.now() % 100000;
          optsBox.insertAdjacentHTML("beforeend", optRow({ name, values }, i));
          syncAdd();
          optsBox.lastElementChild.querySelector(name ? `[name=opt_vals_${i}]` : `[name=opt_name_${i}]`).focus();
        };
        form.addEventListener("click", (e) => {
          const m = e.target.closest("[data-main]"), r = e.target.closest("[data-photo-rm]"), or = e.target.closest("[data-opt-rm]"), pr = e.target.closest("[data-opt-preset]");
          if (m) { const i = +m.dataset.main; photos.unshift(...photos.splice(i, 1)); draw(); }
          else if (r) { photos.splice(+r.dataset.photoRm, 1); draw(); }
          else if (or) { or.closest(".pd-opt").remove(); syncAdd(); }
          else if (e.target.closest("[data-opt-add]")) addOpt();
          else if (pr) { const [n, vals] = pr.dataset.optPreset.split("|"); addOpt(n, vals); }
        });
        form.addEventListener("change", async (e) => {
          if (e.target.matches("[type=radio]")) form.querySelectorAll(".dc-opt").forEach((o) => o.classList.toggle("on", o.querySelector("input").checked));
          if (e.target.name === "category") { const nc = form.elements.newcat; nc.hidden = e.target.value !== "__new"; if (!nc.hidden) nc.focus(); }
          if (!e.target.matches("[data-photo-up]")) return;
          const files = [...e.target.files].slice(0, 6 - photos.length), up = e.target.closest(".pd-up");
          up.classList.add("busy");
          for (const f of files) {
            try { photos.push(await SiteEditor.upload(f)); draw(); }
            catch (err) { toast(err.message); break; }
          }
          draw();
        });
        form.querySelectorAll(".dc-opt").forEach((o) => o.classList.toggle("on", o.querySelector("input").checked));
      },
      onSubmit: (v, close, form) => {
        const price = Math.max(0, Math.floor(Number(v.price) || 0)), compare = Math.max(0, Math.floor(Number(v.compare) || 0));
        if (compare && compare <= price) { toast("The price before sale should be higher than the price"); return false; }
        const options = [...form.querySelectorAll(".pd-opt")].map((row) => {
          const [n, vals] = row.querySelectorAll("input");
          return { name: n.value.trim().slice(0, 20), values: [...new Set(vals.value.split(",").map((x) => x.trim().slice(0, 30)).filter(Boolean))].slice(0, 20) };
        }).filter((o) => o.name || o.values.length);
        if (options.some((o) => !o.name || !o.values.length)) { toast("Each option needs a name and at least one value"); return false; }
        const data = {
          name: v.name, description: v.description || "", price, compare, stock: Math.max(0, parseInt(v.stock, 10) || 0), sku: v.sku || "",
          badge: ["new", "best", "sale"].includes(v.badge) ? v.badge : "",
          category: categoryFor(v.category === "__new" ? v.newcat : v.category), status: v.status === "draft" ? "draft" : "active", images: photos.slice(0, 6), image: photos[0] || "", options,
          color: p?.color || colors[store.products.length % colors.length],
        };
        if (p) Object.assign(p, data);
        else store.products.unshift({ id: uid("p"), created: new Date().toISOString(), ...data });
        persist(); go(); toast(p ? "Product saved" : "Product added");
      },
    });
  };

  const orderDialog = () => {
    const active = store.products.filter((p) => p.status !== "draft");
    if (!active.length) { toast("Add a product first"); return; }
    if (!active.some((p) => p.stock !== 0)) { toast("All your products are sold out — add stock first"); return; }
    dialog({
      title: "New order",
      body: `<div class="row"><div class="field"><label>Customer name</label><input class="input" name="customer" required list="cust-list"><datalist id="cust-list">${store.customers.map((c) => `<option value="${esc(c.name)}">`).join("")}</datalist></div>
        <div class="field"><label>Phone</label><input class="input" name="phone" placeholder="01XXX-XXXXXX"></div></div>
        <div class="row"><div class="field"><label>Product</label><select class="select" name="product">${active.map((p) => `<option value="${p.id}"${p.stock === 0 ? " disabled" : ""}>${esc(p.name)} — ${taka(p.price)}${p.stock === 0 ? " (sold out)" : ` (${p.stock} in stock)`}</option>`).join("")}</select></div>
        <div class="field"><label>Quantity</label><input class="input" name="qty" type="number" min="1" value="1"></div></div>
        <div class="row"><div class="field"><label>Payment</label><select class="select" name="payment">${Object.values(PAYMENT_LABEL).map((l) => `<option>${l}</option>`).join("")}</select></div>
        <div class="field"><label>Status</label><select class="select" name="status">${Object.keys(ORDER_STATUS).map((s) => `<option>${s}</option>`).join("")}</select></div></div>`,
      submit: "Create order",
      onSubmit: (v) => {
        const p = store.products.find((x) => x.id === v.product);
        const qty = Math.max(1, parseInt(v.qty, 10) || 1);
        if (!p || p.stock === 0) { toast("That product is sold out"); return false; }
        if (p.stock != null && qty > p.stock) { toast(`Only ${p.stock} of ${p.name} in stock`); return false; }
        const number = Math.max(1000, ...store.orders.map((o) => o.number)) + 1;
        store.orders.unshift({ id: uid("o"), number, customer: v.customer, phone: v.phone, items: [{ name: p.name, qty, price: p.price }], total: p.price * qty, payment: v.payment, status: v.status, date: new Date().toISOString() });
        if (!store.customers.some((c) => c.name.toLowerCase() === v.customer.toLowerCase())) {
          store.customers.unshift({ id: uid("c"), name: v.customer, phone: v.phone, city: "", email: "", joined: new Date().toISOString() });
        }
        p.stock = Math.max(0, p.stock - qty);
        persist(); go(); toast("Order #" + number + " created");
      },
    });
  };

  // Add or edit a customer
  const customerDialog = (c) => dialog({
    title: c ? "Edit customer" : "New customer",
    submit: c ? "Save" : "Add customer",
    body: `<div class="field"><label>Name</label><input class="input" name="name" required maxlength="60" value="${esc(c?.name || "")}"></div>
      <div class="row"><div class="field"><label>Phone</label><input class="input" name="phone" type="tel" maxlength="20" value="${esc(c?.phone || "")}" placeholder="01XXX-XXXXXX"></div><div class="field"><label>City</label><input class="input" name="city" list="cu-cities" maxlength="40" value="${esc(c?.city || "")}"><datalist id="cu-cities">${DISTRICTS.map((d) => `<option value="${esc(d)}">`).join("")}</datalist></div></div>
      <div class="field"><label>Email</label><input class="input" type="email" name="email" maxlength="80" value="${esc(c?.email || "")}"></div>
      <div class="field"><label>Address <span class="muted">(optional)</span></label><textarea class="textarea" name="address" rows="2" maxlength="300" placeholder="House, road, area">${esc(c?.address || "")}</textarea></div>`,
    onSubmit: (v) => {
      const phone = v.phone.trim();
      if (phone && !validBDPhone(phone)) { toast("That phone number doesn't look right — it should be like 01712-345678"); return false; }
      if (phone && store.customers.some((x) => x !== c && normPhone(x.phone) === normPhone(phone))) { toast("Another customer already has this phone number"); return false; }
      const data = { name: v.name, phone, city: v.city || "", email: v.email || "", address: v.address || "" };
      if (c) Object.assign(c, data);
      else store.customers.unshift({ id: uid("c"), ...data, joined: new Date().toISOString() });
      persist(); go(); toast(c ? "Customer saved" : "Customer added");
    },
  });

  // Create or edit a discount code
  const discountDialog = (d) => {
    const prods = store.products.filter((p) => p.status !== "draft"), type = d?.type || "percent", scoped = !!(d?.products && d.products.length);
    const radio = (name, val, label, cur, extra = "") => `<label class="dc-opt"><input type="radio" name="${name}" value="${val}" ${val === cur ? "checked" : ""}>${extra}<span>${label}</span></label>`;
    dialog({
      title: d ? "Edit discount" : "Create discount",
      size: "lg",
      submit: d ? "Save" : "Create discount",
      body: `<div class="field"><label for="dc-code">Code</label><div class="dc-code-row"><input class="input" id="dc-code" name="code" required maxlength="20" placeholder="e.g. EID20" value="${esc(d?.code || "")}" style="text-transform:uppercase" autocomplete="off" spellcheck="false"><button type="button" class="btn" data-gen>${icon("sparkle")}Generate</button></div><span class="pf-hint">Customers type this at checkout. Letters and numbers only.</span></div>
        <div class="field"><label>Type</label><div class="dc-opts">${radio("type", "percent", "Percentage off", type, icon("discount"))}${radio("type", "fixed", "Taka off (৳)", type, icon("money"))}${radio("type", "shipping", "Free delivery", type, icon("truck"))}</div></div>
        <div class="row dc-value"><div class="field"><label for="dc-value" data-value-label>${type === "fixed" ? "Amount (৳)" : "Percentage (%)"}</label><input class="input" id="dc-value" name="value" type="number" min="1" step="1" placeholder="${type === "fixed" ? "200" : "20"}" value="${esc(d?.value ?? "")}"></div>
          <div class="field dc-max"><label for="dc-max">Most it can take off (৳, optional)</label><input class="input" id="dc-max" name="max" type="number" min="0" step="1" placeholder="No limit" value="${esc(d?.max || "")}"></div></div>
        <div class="field"><label for="dc-min">Minimum order (৳, optional)</label><input class="input" id="dc-min" name="min" type="number" min="0" step="1" placeholder="0" value="${esc(d?.min || "")}"></div>
        <div class="field dc-scope"><label>Works on</label><div class="dc-opts">${radio("scope", "all", "All products", scoped ? "some" : "all")}${radio("scope", "some", "Some products", scoped ? "some" : "all")}</div>
          <div class="dc-prods" ${scoped ? "" : "hidden"}>${prods.length ? prods.map((p) => `<label><input type="checkbox" name="prod" value="${p.id}" ${d?.products?.includes(p.id) ? "checked" : ""}><span>${esc(p.name)}</span><span class="muted">${taka(p.price)}</span></label>`).join("") : '<p class="muted small">Add products first.</p>'}</div></div>
        <div class="row"><div class="field"><label for="dc-limit">Total uses (optional)</label><input class="input" id="dc-limit" name="limit" type="number" min="1" step="1" placeholder="No limit" value="${esc(d?.limit || "")}"></div>
          <div class="field"><label>&nbsp;</label><label class="dc-check"><input type="checkbox" name="once" ${d?.once ? "checked" : ""}><span>One use per customer<small>Checked by phone number</small></span></label></div></div>
        <div class="row"><div class="field"><label for="dc-starts">Starts</label><input class="input" id="dc-starts" name="starts" type="date" value="${esc(d?.starts || todayISO())}"></div>
          <div class="field"><label for="dc-ends">Ends (optional)</label><input class="input" id="dc-ends" name="ends" type="date" value="${esc(d?.ends || "")}"></div></div>`,
      onOpen: (form) => {
        const sync = () => {
          const t = form.querySelector("input[name=type]:checked").value;
          form.querySelector(".dc-value").hidden = t === "shipping";
          form.querySelector(".dc-max").hidden = t !== "percent";
          form.querySelector("[data-value-label]").textContent = t === "fixed" ? "Amount (৳)" : "Percentage (%)";
          form.querySelector(".dc-scope").hidden = t === "shipping";
          form.querySelector(".dc-prods").hidden = form.querySelector("input[name=scope]:checked").value !== "some";
          form.querySelectorAll(".dc-opt").forEach((o) => o.classList.toggle("on", o.querySelector("input").checked));
        };
        form.addEventListener("change", sync); sync();
        form.querySelector("[data-gen]").addEventListener("click", () => {
          const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
          form.elements.code.value = "SAVE" + Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
        });
      },
      onSubmit: (v, close, form) => {
        const code = String(v.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (!code) { toast("Please add a code, e.g. EID20"); return false; }
        if (store.discounts.some((x) => x !== d && x.code === code)) { toast("That code already exists"); return false; }
        const value = Math.floor(Number(v.value) || 0);
        if (v.type !== "shipping" && value < 1) { toast(v.type === "fixed" ? "Please add how many Taka it takes off" : "Please add the percentage"); return false; }
        if (v.type === "percent" && value > 100) { toast("A percentage can't be more than 100"); return false; }
        const products = v.type !== "shipping" && v.scope === "some" ? [...form.querySelectorAll("input[name=prod]:checked")].map((c) => c.value) : [];
        if (v.type !== "shipping" && v.scope === "some" && !products.length) { toast("Pick at least one product, or choose All products"); return false; }
        if (v.starts && v.ends && v.ends < v.starts) { toast("The end date is before the start date"); return false; }
        const data = {
          code, type: v.type, value: v.type === "shipping" ? 0 : value, max: v.type === "percent" ? Math.max(0, Math.floor(Number(v.max) || 0)) : 0,
          min: Math.max(0, Math.floor(Number(v.min) || 0)), products, limit: Math.max(0, Math.floor(Number(v.limit) || 0)), once: !!v.once,
          starts: v.starts || "", ends: v.ends || "",
        };
        if (d) Object.assign(d, data);
        else store.discounts.unshift({ id: uid("d"), ...data, active: true, created: new Date().toISOString() });
        persist();
        if (location.hash === "#/discounts") go(); else location.hash = "#/discounts";
        toast(`Discount ${code} ${d ? "saved" : "created"}`);
      },
    });
  };

  // done(page): the website editor adds the page itself and opens it (instead of redrawing this screen)
  const pageDialog = (pg, done) => dialog({
    title: pg ? "Rename page" : "New page",
    body: `${pg ? "" : ptypeCards("page")}<div class="field"><label>Page title</label><input class="input" name="title" required maxlength="40" value="${esc(pg?.title)}" placeholder="e.g. FAQ"></div>${pg ? "" : lpProductField()}`,
    submit: pg ? "Save" : "Add page",
    onOpen: (form) => { if (!pg) ptypeSync(form); },
    onSubmit: (v) => {
      const slug = uniqueSlug(v.title, pg);
      if (pg) { pg.title = v.title; if (!pg.locked) pg.slug = slug; touchSite(); persist(); go(); toast("Page renamed"); return; }
      // A landing page stays out of the menu and opens in the editor; a page joins the menu while there's room (5 fit)
      const landing = v.ptype === "landing", full = !landing && menuTopCount() >= MENU_MAX;
      const np = { id: uid("pg"), title: v.title, slug, inNav: !landing && !full };
      if (landing) landingFor(np, v.product);
      else np.sections = SiteKit.pageSections(np, { site: store.site, products: store.products });
      store.pages.push(np);
      if (done) { done(np); toast(landing ? "Landing page created" : "Page added"); return; }
      touchSite(); persist();
      toast(landing ? "Landing page created" : full ? `Page added. The menu already has ${MENU_MAX} pages, so it's not in the menu.` : "Page added");
      if (landing) location.hash = `#/website?page=${np.id}`; else go();
    },
  });

  // An order placed on the website preview (opened from this dashboard). Prices, stock and the discount
  // are checked again here, so the website can't set them.
  // webId: an order from the live website (kept on it, so the same order is never added twice)
  const takeOrder = (o, webId = "") => {
    if (webId && store.orders.some((x) => x.webId === webId)) return 0;
    // A size/color choice only counts if it matches the product's own options
    const variant = (p, v) => {
      if (!v || !(p.options || []).length) return "";
      const parts = String(v).split(" / ").map((x) => x.split(": "));
      return parts.length === p.options.length && parts.every(([n, val], i) => p.options[i].name === n && p.options[i].values.includes(val)) ? String(v) : "";
    };
    const items = (Array.isArray(o.items) ? o.items : []).map((it) => {
      const p = store.products.find((x) => x.id === it.id && x.status !== "draft");
      return { p, qty: Math.max(1, Math.floor(Number(it.qty) || 1)), v: p ? variant(p, it.v) : "" };
    }).filter((it) => it.p);
    if (!items.length) return 0;
    const answers = (Array.isArray(o.answers) ? o.answers : []).slice(0, 20).map((a) => ({ label: String(a.label || "").slice(0, 60), type: String(a.type || ""), value: String(a.value || "").slice(0, 300) }));
    const find = (type) => (answers.find((a) => a.type === type) || {}).value || "";
    const name = (answers.find((a) => a.type === "text") || {}).value || "Website customer", phone = find("tel");
    const sub = items.reduce((a, it) => a + it.p.price * it.qty, 0);
    const co = store.pages.find((p) => p.system === "checkout"), sec = co && co.sections.find((x) => x.type === "checkout");
    const opt = sec && (sec.content.delivery || []).find((x) => x.label === o.delivery);
    const fee = opt ? Math.max(0, Number(opt.fee) || 0) : 0;
    // The code is checked again with the same rules as the website, plus one use per customer (by phone)
    const lines = items.map((it) => ({ id: it.p.id, price: it.p.price, qty: it.qty }));
    let d = o.code ? store.discounts.find((x) => x.code === String(o.code)) : null, discountNote = "";
    if (d) {
      const why = SiteKit.discountProblem({ ...d, used: discountUses(d) }, lines, Date.now())
        || (d.once && phone && store.orders.some((x) => x.status !== "Cancelled" && x.phone === phone && x.discount && x.discount.code === d.code) ? "already used by this customer" : "");
      if (why) { discountNote = `${d.code} wasn't applied: ${why.charAt(0).toLowerCase() + why.slice(1)}`; d = null; }
    }
    const off = d ? SiteKit.discountFor(d, lines, fee) : 0;
    const number = Math.max(1000, ...store.orders.map((x) => x.number)) + 1;
    store.orders.unshift({
      id: uid("o"), number, customer: name.slice(0, 60), phone: phone.slice(0, 30),
      items: items.map((it) => ({ name: it.p.name + (it.v ? ` (${it.v})` : ""), qty: it.qty, price: it.p.price, ...(it.v ? { variant: it.v } : {}) })), total: sub - off + fee,
      payment: String(o.payment || "Cash on delivery").slice(0, 40), status: "Pending", date: new Date().toISOString(),
      delivery: opt ? opt.label : "", deliveryFee: fee, discount: d ? { code: d.code, amount: off, free: d.type === "shipping" } : null, discountNote, answers, source: "website", ...(webId ? { webId } : {}),
    });
    items.forEach((it) => { if (it.p.stock != null) it.p.stock = Math.max(0, it.p.stock - it.qty); });
    // The customer: found by phone (or name), filled in with what they typed at checkout
    const address = find("textarea").slice(0, 300), city = ((answers.find((a) => /city|district|town|শহর|জেলা/i.test(a.label)) || {}).value || "").slice(0, 40);
    const known = store.customers.find((c) => (phone && normPhone(c.phone) === normPhone(phone)) || (!phone && c.name.toLowerCase() === name.toLowerCase()));
    if (known) { known.address ||= address; known.city ||= city; known.email ||= find("email").slice(0, 80); }
    else store.customers.unshift({ id: uid("c"), name: name.slice(0, 60), phone: phone.slice(0, 30), city, address, email: find("email").slice(0, 80), joined: new Date().toISOString() });
    return number;
  };
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== "shopilier-order") return;
    const number = takeOrder(e.data.order || {});
    if (!number) return;
    persist(); if (!location.hash.startsWith("#/website")) go(); toast(`🛒 New order #${number} from your website`);
  });
  // Orders placed on the live website wait on the server until this dashboard adds them (on opening it,
  // every 45 seconds, and when you come back to the tab); they're cleared there only after the store is saved
  const isDemo = document.body.classList.contains("demo");
  let syncing = false;
  const syncWebOrders = async () => {
    if (isDemo || syncing || document.hidden) return;
    syncing = true;
    try {
      const r = await fetch("/api/store/web-orders");
      if (!r.ok) return;
      const { orders = [] } = await r.json();
      if (!orders.length) return;
      const added = orders.map((w) => takeOrder(w.order || {}, w.id)).filter(Boolean);
      if (added.length && !(await saveNow())) return;
      await fetch("/api/store/web-orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: orders.map((w) => w.id) }) });
      if (added.length) {
        refreshChrome(); if (!location.hash.startsWith("#/website")) go();
        toast(added.length === 1 ? `🛒 New order #${added[0]} from your website` : `🛒 ${added.length} new orders from your website`);
      }
    } catch (err) { /* offline: try again later */ } finally { syncing = false; }
  };
  syncWebOrders();
  setInterval(syncWebOrders, 45000);
  document.addEventListener("visibilitychange", syncWebOrders);

  const pixelById = (id) => PIXELS.find((p) => p.id === id);
  // ---------- Chat with the Shopilier team ----------
  // The chat button sits at the bottom right; unread replies show as a badge on it
  let inbox = null;
  const chatFab = document.getElementById("chat-fab"), chatPanel = document.getElementById("chat-panel"), chatRoot = document.getElementById("chat-root");
  const setMsgBadge = (n) => { unreadReplies = n || 0; document.getElementById("msg-count").textContent = n ? (n > 9 ? "9+" : n) : ""; refreshChrome(); };
  const checkMessages = () => (hasSupport() ? ShopilierInbox.unread("user").then(setMsgBadge) : Promise.resolve(setMsgBadge(0)));
  checkMessages();
  setInterval(() => { if (chatPanel.hidden) checkMessages(); }, 60000);
  const openChat = () => {
    toggleMenu(false);
    chatPanel.hidden = false;
    chatFab.setAttribute("aria-expanded", "true");
    document.body.classList.add("chat-open");
    // A plan without support (none today) sees what the chat is and how to get it
    if (!hasSupport()) {
      chatRoot.innerHTML = `<div class="chat-locked"><span class="chat-locked-ico">${icon("lock")}</span>
        <b>Support chat comes with the paid plans</b>
        <p>On Starter, Business and Pro you can message the Shopilier team right here and get help with your store, your website or billing.</p>
        <button class="btn btn-primary" type="button" data-settings="billing">See plans from ৳${PLANS.starter.price}/month</button>
        <button class="link" type="button" data-settings="help">Open the Help Center</button></div>`;
    } else if (!inbox) inbox = ShopilierInbox(chatRoot, { mode: "user", onUnread: setMsgBadge });
    chatPanel.querySelector("#chat-close").focus();
  };
  // Closing clears the inbox, which also stops it checking for new replies
  const closeChat = () => {
    chatPanel.hidden = true;
    chatFab.setAttribute("aria-expanded", "false");
    document.body.classList.remove("chat-open");
    chatRoot.innerHTML = ""; inbox = null;
    checkMessages();
    chatFab.focus();
  };
  chatFab.addEventListener("click", () => (chatPanel.hidden ? openChat() : closeChat()));
  document.getElementById("chat-close").addEventListener("click", closeChat);
  document.getElementById("chat-new").addEventListener("click", () => { if (!inbox) openChat(); if (inbox) inbox.newMessage(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !chatPanel.hidden && !document.querySelector(".overlay")) closeChat(); });

  const actions = {
    "open-chat": () => { if (settingsEl) settingsEl.close(); openChat(); },
    "pixel-edit": (el) => {
      const p = pixelById(el.dataset.id), px = store.marketing.pixels[p.id];
      dialog({
        title: (px?.id ? "Edit " : "Connect ") + p.name,
        body: `<div class="mk-connect-head">${pixelLogo(p)}<p class="muted">${esc(p.covers)}.</p></div>
          <div class="field"><label for="px-id">${esc(p.label)}</label><input class="input" id="px-id" name="id" required placeholder="${esc(p.placeholder)}" value="${esc(px?.id || "")}" autocomplete="off" spellcheck="false"></div>
          <p class="muted small" style="margin:-6px 0 14px">Where to find it: ${esc(p.where)}</p>`,
        submit: px?.id ? "Save" : "Connect",
        onSubmit: (v) => {
          const id = normalizePixelId(p, v.id);
          if (!p.pattern.test(id)) { toast(`That doesn't look like a ${p.label} — it should look like ${p.placeholder}`); return false; }
          store.marketing.pixels[p.id] = { id, on: true };
          persist(); go(); toast(p.name + (px?.id ? " saved" : " connected"));
        },
      });
    },
    // Pick a platform, then connect it
    "pixel-add": () => {
      const mk = store.marketing, left = PIXELS.filter((p) => !mk.pixels[p.id]?.id);
      if (!left.length) { toast("All pixels are connected"); return; }
      const d = dialog({
        title: "Add a pixel", submit: "", size: "lg",
        body: `<p class="muted" style="margin-bottom:14px">Which one do you want to connect?</p>
          <div class="mk-pick">${left.map((p) => `<button type="button" class="mk-pick-item" data-pick="${p.id}">${pixelLogo(p)}<span><b>${esc(p.name)}</b><small>${esc(p.covers)}</small></span>${icon("chevronRight")}</button>`).join("")}</div>`,
        onOpen: (form) => form.addEventListener("click", (e) => {
          const b = e.target.closest("[data-pick]");
          if (!b) return;
          d.close();
          actions["pixel-edit"]({ dataset: { id: b.dataset.pick } });
        }),
      });
    },
    "pixel-remove": async (el) => {
      const p = pixelById(el.dataset.id);
      if (await confirm(`Remove ${p.name}?`, "Its code will be taken off your website.", "Remove")) { delete store.marketing.pixels[p.id]; persist(); go(); toast(p.name + " removed"); }
    },
    "view-code": () => {
      const code = trackingCode(store.marketing);
      dialog({
        title: "Code added to your website",
        size: "lg",
        submit: "",
        body: !code.head && !code.body ? `<p class="muted" style="padding-bottom:14px">Nothing yet. Connect a pixel or add custom code first.</p>`
          : `<p class="muted" style="margin-bottom:10px">This goes in the &lt;head&gt; of every page:</p><pre class="code-view">${esc(code.head || "—")}</pre>
             <p class="muted" style="margin:14px 0 10px">And this at the end of the &lt;body&gt;:</p><pre class="code-view" style="margin-bottom:14px">${esc(code.body || "—")}</pre>`,
      });
    },
    "add-discount": () => discountDialog(),
    "edit-discount": (el) => discountDialog(store.discounts.find((x) => x.id === el.dataset.id)),
    "delete-discount": async (el) => {
      const d = store.discounts.find((x) => x.id === el.dataset.id);
      if (await confirm("Delete discount?", `${d.code} will stop working.`)) { store.discounts = store.discounts.filter((x) => x !== d); persist(); go(); }
    },
    "add-product": () => {
      if (!withinLimit(plan().products, store.products.length)) { toast(`Your ${plan().name} plan allows ${plan().products} products — upgrade to add more`); return; }
      productDialog(null);
    },
    "edit-product": (el) => productDialog(store.products.find((p) => p.id === el.dataset.id)),
    "delete-product": async (el) => {
      const p = store.products.find((x) => x.id === el.dataset.id);
      if (await confirm("Delete product?", `“${p.name}” will be removed from your store.`)) { store.products = store.products.filter((x) => x !== p); persist(); go(); toast("Product deleted"); }
    },
    "product-view": (el) => { productView = el.dataset.view; go(); },
    "order-tab": (el) => { orderFilter = el.dataset.tab; go(); },
    "add-order": orderDialog,
    "view-order": (el) => {
      const o = store.orders.find((x) => x.id === el.dataset.id);
      dialog({
        title: "Order " + orderNo(o), submit: "",
        body: `<p>${tag(o.status, ORDER_STATUS[o.status])} <span class="muted small">${day(o.date)}</span></p>
          <div class="divider"></div><p><b>${esc(o.customer)}</b><br><span class="muted">${esc(o.phone || "No phone")}</span>${o.source === "website" ? ' <span class="tag">From your website</span>' : ""}</p>
          ${(o.answers || []).length ? `<dl class="order-answers">${o.answers.map((a) => `<div><dt>${esc(a.label)}</dt><dd>${esc(a.value)}</dd></div>`).join("")}</dl>` : ""}
          <div class="divider"></div>
          ${o.items.map((it) => `<div class="order-line"><span>${esc(it.name)} × ${it.qty}</span><span>${taka(it.price * it.qty)}</span></div>`).join("")}
          ${o.discount ? `<div class="order-line muted"><span>${o.discount.free ? "Free delivery" : "Discount"} (${esc(o.discount.code)})</span><span>−${taka(o.discount.amount)}</span></div>` : ""}
          ${o.discountNote ? `<p class="muted small" style="margin:6px 0">${esc(o.discountNote)}</p>` : ""}
          ${o.delivery ? `<div class="order-line muted"><span>Delivery · ${esc(o.delivery)}</span><span>${taka(o.deliveryFee || 0)}</span></div>` : ""}
          <div class="divider"></div><div class="order-line" style="font-weight:600"><span>Total · ${esc(o.payment)}</span><span>${taka(o.total)}</span></div>
          <div class="ship-box">${o.shipment ? `<div class="ship-line"><span class="cr-inline">${courierBadge(o.shipment.courier)}<b>${esc((COURIERS[o.shipment.courier] || {}).name || o.shipment.courier)}</b></span>${shipTag(o)}</div>
              <p class="muted small">Tracking ${o.shipment.trackUrl ? `<a class="link" href="${esc(o.shipment.trackUrl)}" target="_blank" rel="noopener">${esc(o.shipment.trackingCode)}</a>` : `<b>${esc(o.shipment.trackingCode)}</b>`} · sent ${day(o.shipment.sentAt)}</p>
              ${(COURIERS[o.shipment.courier] || {}).api ? `<button type="button" class="btn btn-sm" data-action="ship-refresh" data-id="${o.id}">${icon("history")}Update status</button>` : ""}`
            : `<div class="ship-line"><span><b>Delivery</b><br><span class="muted small">Not sent to a courier yet</span></span><button type="button" class="btn btn-primary btn-sm" data-action="ship-order" data-id="${o.id}">${icon("truck")}Send to courier</button></div>`}</div>`,
      });
    },
    "courier-connect": (el) => {
      const id = el.dataset.id, c = COURIERS[id];
      dialog({
        title: "Connect " + c.name, submit: "Connect",
        body: `<p class="muted small" style="margin-bottom:12px">Find these in the <b>${esc(c.where)}</b>. Shopilier checks them with ${esc(c.name)} before saving.</p>
          ${COURIER_FIELDS[id].map(([k, l]) => `<div class="field"><label for="cr-${k}">${esc(l)}</label><input class="input" id="cr-${k}" name="${k}" ${/password|secret|token|key/i.test(k) ? 'type="password"' : ""} autocomplete="off" required></div>`).join("")}`,
        onSubmit: (v, close, form) => {
          const btn = form.querySelector("[type=submit]"); btn.disabled = true; btn.textContent = "Checking…";
          courierApi("PUT", "/" + id, v).then((acc) => {
            couriers = { ...(couriers || {}), [id]: acc };
            if (!shipping().defaultCourier) { shipping().defaultCourier = id; persist(); }
            close(); go(); toast(c.name + " connected");
          }).catch((err) => { btn.disabled = false; btn.textContent = "Connect"; toast(err.message); });
          return false;
        },
      });
    },
    "courier-disconnect": async (el) => {
      const id = el.dataset.id, c = COURIERS[id];
      if (!(await confirm(`Disconnect ${c.name}?`, "Your saved API keys are deleted. Parcels you've already sent keep their tracking numbers.", "Disconnect"))) return;
      try { await courierApi("DELETE", "/" + id); delete couriers[id]; if (shipping().defaultCourier === id) { shipping().defaultCourier = ""; persist(); } go(); toast(c.name + " disconnected"); } catch (err) { toast(err.message); }
    },
    "ship-tab": (el) => { shipTab = el.dataset.tab; go(); },
    "courier-default": (el) => { shipping().defaultCourier = el.dataset.id; persist(); go(); toast(COURIERS[el.dataset.id].name + " is now your default courier"); },
    "ship-order": async (el) => {
      const o = store.orders.find((x) => x.id === el.dataset.id);
      if (!o) return;
      document.querySelectorAll(".overlay").forEach((x) => x.remove());
      await loadCouriers();
      const sh = shipping(), connected = Object.keys(COURIERS).filter((k) => COURIERS[k].api && couriers[k]);
      const first = COURIERS[sh.defaultCourier] && (!COURIERS[sh.defaultCourier].api || couriers[sh.defaultCourier]) ? sh.defaultCourier : connected[0] || "paperfly";
      const cod = /cash/i.test(o.payment || "") ? o.total : 0;
      dialog({
        title: "Send " + orderNo(o) + " to a courier", submit: "Send parcel",
        body: `<div class="field"><label for="sp-courier">Courier</label><select class="select" id="sp-courier" name="courier">
            ${connected.length ? `<optgroup label="Book with the courier's API">${connected.map((k) => `<option value="${k}"${k === first ? " selected" : ""}>${esc(COURIERS[k].name)}</option>`).join("")}</optgroup>` : ""}
            <optgroup label="Add the tracking number yourself">${Object.keys(COURIERS).filter((k) => !COURIERS[k].api || !couriers[k]).map((k) => `<option value="${k}"${k === first ? " selected" : ""}>${esc(COURIERS[k].name)}</option>`).join("")}</optgroup></select>
            ${connected.length ? "" : '<span class="pf-hint">Connect Steadfast, Pathao or RedX in <a href="#/shipping">Shipping &amp; Delivery</a> to book parcels from here.</span>'}</div>
          <div class="row"><div class="field"><label for="sp-name">Customer</label><input class="input" id="sp-name" name="name" required maxlength="100" value="${esc(o.customer)}"></div>
            <div class="field"><label for="sp-phone">Mobile</label><input class="input" id="sp-phone" name="phone" required maxlength="20" value="${esc(o.phone || "")}" placeholder="01XXXXXXXXX"></div></div>
          <div class="field"><label for="sp-address">Full address</label><textarea class="textarea" id="sp-address" name="address" rows="2" required maxlength="250">${esc(orderAddress(o))}</textarea></div>
          <div data-sp-area></div>
          <div class="row"><div class="field"><label for="sp-cod">Cash to collect (৳)</label><input class="input" id="sp-cod" name="cod" type="number" min="0" step="1" value="${cod}"><span class="pf-hint">0 if the customer already paid.</span></div>
            <div class="field"><label for="sp-weight">Weight (kg)</label><input class="input" id="sp-weight" name="weight" type="number" min="0.1" max="30" step="0.1" value="${esc(sh.weight)}"></div></div>
          <div class="field" data-sp-manual><label for="sp-track">Tracking number</label><input class="input" id="sp-track" name="tracking" maxlength="60" placeholder="From the courier's receipt or panel"></div>
          <div class="field"><label for="sp-note">Note for the rider <span class="muted">(optional)</span></label><input class="input" id="sp-note" name="note" maxlength="200" placeholder="e.g. Call before delivery"></div>`,
        onOpen: (form) => {
          const area = form.querySelector("[data-sp-area]"), manual = form.querySelector("[data-sp-manual]");
          const list = async (id, kind, parent = "") => (await courierApi("GET", `/${id}/options?kind=${kind}${parent ? "&parent=" + parent : ""}`)).options;
          const opts = (l, ph) => `<option value="">${ph}</option>` + l.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join("");
          const sync = async () => {
            const id = form.elements.courier.value, api = COURIERS[id].api && couriers[id];
            manual.hidden = !!api; form.elements.tracking.required = !api;
            area.innerHTML = "";
            try {
              if (api && id === "pathao") {
                area.innerHTML = `<div class="row"><div class="field"><label for="sp-city">City</label><select class="select" id="sp-city" name="city" required><option value="">Loading…</option></select></div><div class="field"><label for="sp-zone">Zone</label><select class="select" id="sp-zone" name="zone" required><option value="">Choose the city first</option></select></div></div>`;
                form.elements.city.innerHTML = opts(await list("pathao", "cities"), "Choose a city");
                form.elements.city.addEventListener("change", async () => { form.elements.zone.innerHTML = '<option value="">Loading…</option>'; form.elements.zone.innerHTML = opts(form.elements.city.value ? await list("pathao", "zones", form.elements.city.value) : [], "Choose a zone"); });
              } else if (api && id === "redx") {
                area.innerHTML = `<div class="field"><label for="sp-area">Delivery area</label><select class="select" id="sp-area" name="area" required><option value="">Loading…</option></select></div>`;
                form.elements.area.innerHTML = opts(await list("redx", "areas"), "Choose the area");
              }
            } catch (err) { toast(err.message); }
          };
          form.elements.courier.addEventListener("change", sync); sync();
        },
        onSubmit: (v, close, form) => {
          const id = v.courier, c = COURIERS[id], done = (shipment) => {
            o.shipment = shipment;
            if (o.status === "Pending" || o.status === "Paid") o.status = "Shipped";
            persist(); close(); go(); toast(`${orderNo(o)} sent with ${c.name}`);
          };
          if (!(c.api && couriers[id])) {
            if (!v.tracking) { toast("Enter the tracking number"); return false; }
            done({ courier: id, consignmentId: v.tracking, trackingCode: v.tracking, status: "Sent", trackUrl: "", sentAt: new Date().toISOString(), manual: true });
            return false;
          }
          const areaSel = form.elements.area;
          const btn = form.querySelector("[type=submit]"); btn.disabled = true; btn.textContent = "Booking…";
          courierApi("POST", `/${id}/parcel`, {
            invoice: "SHP-" + o.number, name: v.name, phone: v.phone, address: v.address, cod: v.cod, weight: v.weight, note: v.note,
            items: o.items.reduce((a, it) => a + it.qty, 0), description: o.items.map((it) => `${it.name} × ${it.qty}`).join(", ").slice(0, 200),
            city: v.city, zone: v.zone, area: v.area, areaName: areaSel ? areaSel.options[areaSel.selectedIndex]?.text : "",
          }).then(done).catch((err) => { btn.disabled = false; btn.textContent = "Send parcel"; toast(err.message); });
          return false;
        },
      });
    },
    "ship-refresh": async (el) => {
      const o = store.orders.find((x) => x.id === el.dataset.id);
      if (!o || !o.shipment) return;
      el.disabled = true;
      try {
        const d = await courierApi("GET", `/${o.shipment.courier}/parcel/${encodeURIComponent(o.shipment.consignmentId)}`);
        o.shipment.status = d.status; o.shipment.checkedAt = d.checkedAt;
        if (/delivered/i.test(d.status) && o.status !== "Cancelled") o.status = "Delivered";
        persist(); go(); toast(`${orderNo(o)}: ${d.status}`);
      } catch (err) { el.disabled = false; toast(err.message); }
    },
    "delete-order": async (el) => {
      const o = store.orders.find((x) => x.id === el.dataset.id);
      if (await confirm("Delete order?", `Order ${orderNo(o)} from ${o.customer} will be deleted.`)) { store.orders = store.orders.filter((x) => x !== o); persist(); go(); toast("Order deleted"); }
    },
    "staff-add": () => staffDialog(),
    "staff-edit": (el) => staffDialog(store.staff.find((m) => m.id === el.dataset.id)),
    "staff-remove": async (el) => {
      const m = store.staff.find((x) => x.id === el.dataset.id);
      if (await confirm(`Remove ${m.name}?`, "They won't be able to open your store any more.", "Remove")) { store.staff = store.staff.filter((x) => x !== m); persist(); go(); toast(m.name + " removed"); }
    },
    "add-category": () => categoryDialog(),
    "edit-category": (el) => categoryDialog(store.categories.find((c) => c.id === el.dataset.id)),
    "quick-category": (el) => { categoryFor(el.dataset.name); persist(); go(); toast(el.dataset.name + " added"); },
    "delete-category": async (el) => {
      const c = store.categories.find((x) => x.id === el.dataset.id), n = store.products.filter((p) => p.category === c.name).length;
      if (!(await confirm(`Delete ${c.name}?`, n ? `Its ${n} ${n === 1 ? "product stays" : "products stay"}, just without a category.` : "This category will be removed."))) return;
      store.products.forEach((p) => { if (p.category === c.name) p.category = ""; });
      store.categories = store.categories.filter((x) => x !== c); persist(); go(); toast(c.name + " deleted");
    },
    "add-customer": () => customerDialog(),
    "edit-customer": (el) => customerDialog(store.customers.find((x) => x.id === el.dataset.id)),
    "delete-customer": async (el) => {
      const c = store.customers.find((x) => x.id === el.dataset.id);
      if (await confirm("Delete customer?", `${c.name} will be removed from your customer list. Their past orders stay.`)) { store.customers = store.customers.filter((x) => x !== c); persist(); go(); }
    },
    "publish": () => {
      store.published = true; store.publishedAt = new Date().toISOString();
      // Only keep a copy when this exact website isn't saved already
      if (!currentBackup()) addBackup("Published version", "publish");
      store.liveVersion = currentBackup()?.id || null;
      persist(); if (location.hash !== "#/website") go(); toast("🚀 Website published");
    },
    // Custom Website: changes to the design go through the Shopilier team (the support chat)
    "cw-request": () => { document.querySelector(".settings-overlay [data-close]")?.click(); const fab = document.getElementById("chat-fab"); if (fab) fab.click(); else toast("Message the Shopilier team from the chat button"); },
    "view-store": () => {
      // The real website, at its live address, once it's published; before that (and in the demo) a preview
      if (!isDemo && store.published && store.settings.subdomain) { window.open(liveUrl(), "_blank", "noopener"); return; }
      if (!isDemo && !store.published) toast("Your website isn't live yet — this is a preview. Publish it to open it for customers.");
      const html = SiteKit.storeHTML(store.site, store.pages, { products: store.products, discounts: discountsForSite(), tracking: trackingCode(store.marketing) });
      window.open(URL.createObjectURL(new Blob([html], { type: "text/html" })), "_blank");
    },
    "create-backup": () => dialog({
      title: "Save a backup of your website",
      body: `<p class="muted" style="margin-bottom:14px">Keeps your website exactly as it looks now, so you can come back to it later.</p>
        <div class="field"><label>Name (optional, the date is used if you leave it empty)</label><input class="input" name="name" maxlength="60" placeholder="e.g. Before Eid sale changes"></div>`,
      submit: "Save backup",
      onSubmit: (v) => {
        const same = currentBackup();
        if (same && same.kind === "manual") { toast(`Already saved as “${versionTitle(same)}”`); return; }
        // An automatic copy of this exact website becomes the named backup instead of a duplicate
        if (same) store.backups = store.backups.filter((x) => x !== same);
        addBackup(v.name || "", "manual"); persist(); go(); toast("Backup saved");
      },
    }),
    // Opens the saved version as a website in a new tab, with a bar saying what it is
    "preview-version": (el) => {
      const b = store.backups.find((x) => x.id === el.dataset.id);
      const data = JSON.parse(JSON.stringify(b.data));
      SiteKit.ensure(data.site, data.pages, { products: store.products });
      const bar = `<div style="position:sticky;top:0;z-index:100;display:flex;justify-content:center;gap:8px;padding:10px 16px;background:#0e7a4b;color:#fff;font:600 14px/1.4 Inter,system-ui,sans-serif">Preview of the backup “${esc(versionTitle(b))}”. This is a backup, not your live website.</div>`;
      const html = SiteKit.storeHTML(data.site, data.pages, { products: store.products, discounts: discountsForSite(), tracking: trackingCode(store.marketing) }).replace(/<body([^>]*)>/, (m) => m + bar);
      window.open(URL.createObjectURL(new Blob([html], { type: "text/html" })), "_blank");
    },
    "version-menu": (el) => {
      const menu = el.nextElementSibling, open = menu.hidden;
      closeVersionMenus();
      menu.hidden = !open; el.setAttribute("aria-expanded", String(open));
      menu.classList.remove("up");
      // Open upwards when there's no room below but there is above
      if (open) {
        const box = document.querySelector(".scroll").getBoundingClientRect(), m = menu.getBoundingClientRect(), b = el.getBoundingClientRect();
        if (m.bottom > box.bottom - 8 && b.top - box.top > m.height + 8) menu.classList.add("up");
      }
      if (open) menu.querySelector("button").focus();
    },
    "publish-version": async (el) => {
      closeVersionMenus();
      const b = store.backups.find((x) => x.id === el.dataset.id), cur = b === currentBackup();
      const ok = await confirm(cur ? "Publish your website?" : "Publish this backup?",
        cur ? "Your website goes live exactly as it is now." : `Your website will change back to “${versionTitle(b)}” (${versionWhen(b.at)}) and go live. Your current website stays in this list, so you can switch back.`, "Publish");
      if (!ok) return;
      if (!cur) restoreVersion(b);
      actions.publish();
    },
    "rename-version": (el) => {
      closeVersionMenus();
      const b = store.backups.find((x) => x.id === el.dataset.id);
      dialog({
        title: "Rename",
        body: `<div class="field"><label>Backup name</label><input class="input" name="name" maxlength="60" value="${esc(named(b))}" placeholder="${esc(versionTitle({ at: b.at }))}"></div>
          <p class="muted small" style="margin:-6px 0 14px">Leave it empty to show the date instead.</p>`,
        submit: "Save",
        onSubmit: (v) => { b.title = v.name; if (!v.name && b.kind === "manual") b.name = ""; persist(); go(); toast(v.name ? "Backup renamed" : "Name removed"); },
      });
    },
    "delete-version": async (el) => {
      closeVersionMenus();
      const b = store.backups.find((x) => x.id === el.dataset.id);
      if (await confirm("Delete this backup?", `“${versionTitle(b)}” (${versionWhen(b.at)}) will be deleted. You can't undo this.`)) {
        store.backups = store.backups.filter((x) => x !== b);
        if (store.currentVersion === b.id) store.currentVersion = null;
        // (if another saved version has the same content, it shows as Current instead)
        persist(); go(); toast("Backup deleted");
      }
    },
    "toggle-versions": () => { showAllVersions = !showAllVersions; go(); },
    // Move an item past its neighbour at the same level (a top item takes its dropdown with it)
    "nav-move": (el) => {
      closeVersionMenus();
      const rows = menuRows(), dir = Number(el.dataset.dir);
      const blocks = [];
      rows.forEach((r) => { if (r.child) blocks[blocks.length - 1].kids.push(r); else blocks.push({ row: r, kids: [] }); });
      const row = rows.find((r) => r.p.id === el.dataset.id);
      if (row.child) {
        const b = blocks.find((x) => x.kids.includes(row)), i = b.kids.indexOf(row), j = i + dir;
        if (j < 0 || j >= b.kids.length) return;
        [b.kids[i], b.kids[j]] = [b.kids[j], b.kids[i]];
      } else {
        const i = blocks.findIndex((x) => x.row === row), j = i + dir;
        if (j < 0 || j >= blocks.length) return;
        [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
      }
      saveMenu(blocks.flatMap((b) => [b.row, ...b.kids]));
    },
    "nav-nest": (el) => {
      closeVersionMenus();
      const rows = menuRows(), row = rows.find((r) => r.p.id === el.dataset.id);
      row.child = true; saveMenu(rows);
      const parent = store.pages.find((p) => p.id === row.p.parent);
      toast(`${row.p.title} is now in the “${parent ? parent.title : ""}” dropdown`);
    },
    "nav-unnest": (el) => {
      closeVersionMenus();
      const rows = menuRows(), i = rows.findIndex((r) => r.p.id === el.dataset.id), row = rows[i];
      // It goes right after its dropdown, so the items below it stay in the dropdown
      rows.splice(i, 1);
      let at = i;
      while (rows[at] && rows[at].child) at++;
      row.child = false; rows.splice(at, 0, row);
      saveMenu(rows); toast(row.p.title + " is back in the menu bar");
    },
    "dd-style": (el) => {
      store.site.header.dropdown = el.dataset.id; touchSite(); persist(); go();
      toast((SiteKit.DROPDOWNS.find((d) => d.id === el.dataset.id) || {}).name + " dropdown style is in use");
    },
    "nav-remove": (el) => {
      closeVersionMenus();
      const pg = store.pages.find((p) => p.id === el.dataset.id);
      // Its dropdown items go to the menu bar
      pg.inNav = false; delete pg.parent;
      store.pages.forEach((p) => { if (p.parent === pg.id) delete p.parent; });
      touchSite(); persist(); go(); toast(pg.title + " removed from the menu");
    },
    // Edit a menu item: its name and its link (the home page always stays at /)
    "nav-edit": (el) => {
      closeVersionMenus();
      const pg = store.pages.find((p) => p.id === el.dataset.id);
      dialog({
        title: "Edit menu item",
        body: `<div class="field"><label>Name</label><input class="input" name="title" required maxlength="40" value="${esc(pg.title)}"></div>
          <div class="field"><label>Link</label><div class="slug-field"><span>${esc(siteUrl())}/</span><input class="input" name="slug" maxlength="60" value="${esc(pg.slug)}" ${pg.locked ? `disabled title="${pg.system ? "The checkout page always stays at /checkout" : "The home page always stays at /"}"` : 'placeholder="about-us"'} spellcheck="false" autocomplete="off"></div>
          <p class="muted small" style="margin-top:6px">${pg.locked ? (pg.system ? "The checkout page's link can't change." : "The home page's link can't change.") : "Use lowercase letters, numbers and dashes."}</p></div>`,
        submit: "Save",
        onSubmit: (v) => {
          if (!pg.locked) {
            const slug = slugify(v.slug);
            if (!slug) { toast("Please add a link, e.g. about-us"); return false; }
            if (RESERVED_SLUGS.includes(slug) && !store.pages.some((p) => p !== pg && p.slug === slug)) { toast(`/${slug} is used by Shopilier — please pick another link`); return false; }
            if (slugTaken(slug, pg)) { toast(`Another page already uses /${slug}`); return false; }
            pg.slug = slug;
          }
          pg.title = v.title; touchSite(); persist(); go(); toast("Menu item saved");
        },
      });
    },
    // Put a hidden page in the menu, or make a new page for it
    "nav-add-item": () => {
      const hidden = store.pages.filter((p) => !p.inNav && !p.system), canNew = withinLimit(plan().pages, pageCount());
      if (!hidden.length && !canNew) { toast(`Your ${plan().name} plan allows ${plan().pages} pages — upgrade to add more`); return; }
      dialog({
        title: "Add menu item",
        body: `${hidden.length ? `<label class="add-choice"><input type="radio" name="kind" value="page" checked><span><b>A page you already have</b>
            <select class="select" name="page">${hidden.map((p) => `<option value="${p.id}">${esc(p.title)} (/${esc(p.slug)})</option>`).join("")}</select></span></label>` : ""}
          ${canNew ? `<label class="add-choice"><input type="radio" name="kind" value="new" ${hidden.length ? "" : "checked"}><span><b>A new page</b>
            <input class="input" name="title" maxlength="40" placeholder="Page name, e.g. FAQ"></span></label>` : ""}`,
        submit: "Add to menu",
        onSubmit: (v) => {
          let pg;
          if (v.kind === "new") {
            if (!v.title) { toast("Please give the new page a name"); return false; }
            pg = { id: uid("pg"), title: v.title, slug: uniqueSlug(v.title), inNav: true };
            pg.sections = SiteKit.pageSections(pg, { site: store.site, products: store.products });
          } else pg = store.pages.find((p) => p.id === v.page);
          pg.inNav = true; delete pg.parent;
          // New items go to the end of the menu
          const menu = store.pages.filter((p) => p.inNav && p !== pg);
          store.pages = [...menu, pg, ...store.pages.filter((p) => !p.inNav)];
          touchSite(); persist(); go(); toast(pg.title + " added to the menu");
        },
        onOpen: (form) => {
          // Typing a new page name picks "A new page"
          const t = form.querySelector('input[name="title"]');
          if (t) t.addEventListener("focus", () => { form.querySelector('input[value="new"]').checked = true; });
          const sel = form.querySelector('select[name="page"]');
          if (sel) sel.addEventListener("focus", () => { form.querySelector('input[value="page"]').checked = true; });
        },
      });
    },
    "add-page": () => {
      if (!withinLimit(plan().pages, pageCount())) { toast(`Your ${plan().name} plan allows ${plan().pages} pages — upgrade to add more`); return; }
      pageDialog(null);
    },
    "edit-page": (el) => pageDialog(store.pages.find((p) => p.id === el.dataset.id)),
    "page-view": (el) => {
      closeVersionMenus();
      const html = SiteKit.storeHTML(store.site, store.pages, { products: store.products, discounts: discountsForSite(), tracking: trackingCode(store.marketing), start: el.dataset.id });
      window.open(URL.createObjectURL(new Blob([html], { type: "text/html" })), "_blank");
    },
    "page-toggle-nav": (el) => {
      closeVersionMenus();
      const pg = store.pages.find((p) => p.id === el.dataset.id);
      pg.inNav = !pg.inNav; delete pg.parent; store.pages.forEach((x) => { if (x.parent === pg.id) delete x.parent; }); touchSite(); persist(); go(); toast(pg.title + (pg.inNav ? " is now in the menu" : " was hidden from the menu"));
    },
    // The Checkout page can't be deleted, only put back to how it started
    "page-reset": async (el) => {
      closeVersionMenus();
      const pg = store.pages.find((x) => x.id === el.dataset.id);
      if (!(await confirm("Reset checkout page?", "Your changes to the checkout page will be undone and it goes back to the original design. Your website's colors and fonts stay.", "Reset"))) return;
      pg.sections = SiteKit.pageSections(pg, { site: store.site, products: store.products });
      touchSite(); persist(); go(); toast("Checkout page reset");
    },
    "delete-page": async (el) => {
      closeVersionMenus();
      const pg = store.pages.find((x) => x.id === el.dataset.id);
      if (pg.locked) return;
      if (await confirm("Delete page?", `The “${pg.title}” page will be removed from your website.`)) { store.pages = store.pages.filter((x) => x !== pg); touchSite(); persist(); go(); }
    },
    "save-subdomain": async () => {
      const input = document.getElementById("s-sub"), msg = document.getElementById("s-sub-msg");
      const name = input.value.trim().toLowerCase().replace(/\.shopilier\.com$/, "").replace(/\s+/g, "-");
      if (name === store.settings.subdomain) { toast("That's already your address"); return; }
      const say = (t, bad) => { msg.textContent = t; msg.classList.toggle("bad", !!bad); };
      if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(name) || name.length < 3 || name.length > 40) { say("Use 3–40 English letters, numbers or hyphens (not at the start or end).", true); return; }
      say("Checking…");
      let ok = true, reason = "";
      if (!isDemo) {
        try { const r = await fetch("/api/subdomain?name=" + encodeURIComponent(name)); const d = await r.json(); ok = !!d.available; reason = d.reason || d.error || ""; }
        catch (err) { say("Couldn't check that name. Check your connection and try again.", true); return; }
      }
      if (!ok) { say(reason || "That name isn't available.", true); return; }
      store.settings.subdomain = name; persist(); refreshChrome();
      const box = document.querySelector(".settings .s-content"); if (box) box.innerHTML = settingsTab.domain();
      toast(`Your website's address is now ${name}.shopilier.com`);
    },
    "connect-domain": () => {
      if (!plan().domain) { toast("Custom domains come with Starter and up — upgrade to connect yours"); return; }
      const v = document.getElementById("s-domain").value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
      if (v && !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(v)) { toast("That doesn't look like a domain — try www.yourbusiness.com"); return; }
      store.settings.domain = v; store.settings.domainStatus = v ? "pending" : "";
      persist(); go(); toast(v ? "Domain saved — waiting for DNS" : "Custom domain removed");
    },
    "change-plan": () => {
      if (isCustom()) { toast("Your Custom Website plan is managed by the Shopilier team — message us to change it"); return; }
      const planOptions = Object.entries(PLANS).map(([id, p]) => `<option value="${id}"${id === account.plan ? " selected" : ""}>${p.name} — ${p.price ? taka(p.price) + "/month" : "free"}</option>`).join("");
      dialog({
        title: "Change plan",
        body: `<div class="field"><label>Plan</label><select class="select" name="plan">${planOptions}</select></div>
          <div class="field"><label>Billing</label><select class="select" name="billing"><option value="monthly">Monthly</option><option value="yearly"${account.billing === "yearly" ? " selected" : ""}>Yearly (free custom domain on Business &amp; Pro)</option></select></div>`,
        submit: "Update plan",
        onSubmit: (v) => { const from = account.plan, fromBilling = account.billing; account.plan = v.plan; account.billing = v.billing; if (from !== v.plan || fromBilling !== v.billing) recordPlan(from); persist(); go(); toast(`Plan updated to ${PLANS[v.plan].name}`); },
      });
    },
    "set-plan": (el) => { if (isCustom()) { toast("Your Custom Website plan is managed by the Shopilier team — message us to change it"); return; } const from = account.plan; account.plan = el.dataset.plan; recordPlan(from); persist(); go(); toast("Plan updated to " + PLANS[account.plan].name); },
    "reset-all": async () => {
      if (!(await confirm("Reset store?", "All products, orders, customers, pages and website changes will be deleted.", "Reset store"))) return;
      const fresh = seedStore();
      Object.keys(store).forEach((k) => delete store[k]);
      Object.assign(store, fresh);
      await saveNow(); location.reload();
    },
  };

  // ---------- Billing history ----------
  // Every plan start and change, newest first. Nothing is charged until online payment is connected.
  const planAmount = () => { const pl = plan(); return pl.oneTime ? pl.price : account.billing === "yearly" ? pl.price * 12 : pl.price; };
  const billingHistory = () => {
    store.billing ||= [];
    if (!store.billing.length) store.billing.push({ id: uid("tx"), invoice: "INV-0001", date: account.createdAt || new Date().toISOString(), plan: account.plan, billing: account.billing, amount: planAmount(), status: "Not charged", text: "Plan started" });
    return [...store.billing].sort((a, b) => new Date(b.date) - new Date(a.date));
  };
  const recordPlan = (from) => {
    billingHistory();
    const n = store.billing.length + 1;
    store.billing.push({ id: uid("tx"), invoice: "INV-" + String(n).padStart(4, "0"), date: new Date().toISOString(), plan: account.plan, billing: account.billing, amount: planAmount(), status: "Not charged",
      text: from && from !== account.plan ? `Changed from ${(planOf(from) || { name: from }).name} to ${plan().name}` : `Billing changed to ${account.billing === "yearly" ? "yearly" : "monthly"}` });
  };

  // Plan & billing for a Custom Website account: what's included, and the payment history
  const customBilling = () => {
    const tx = billingHistory();
    return `<h2>Plan &amp; billing</h2><p class="muted">Your Custom Website, what comes with it, and every billing change.</p>
      <div class="bl-current cw-bl">
        <div class="bl-current-top">
          <div><span class="tag orange">${esc(CUSTOM.name)}</span>
            <div class="bl-price">${taka(CUSTOM.price)}<span>/one payment</span></div>
            <p class="muted small">Designed and looked after by the Shopilier team · unlimited pages, products and staff</p></div>
          <button class="btn btn-primary" type="button" data-action="cw-request">${icon("chat")}Message the team</button>
        </div>
        <ul class="cw-incl">${["Free domain", "3 months free hosting", "1 year free support", "Unlimited free revisions"].map((t) => `<li>${icon("check")}${t}</li>`).join("")}</ul>
      </div>
      <div class="bl-tx">
        <div class="bl-tx-head"><b>Transactions</b><span class="muted small">${tx.length} ${tx.length === 1 ? "entry" : "entries"}</span></div>
        <div class="table-wrap"><table class="table bl-table"><thead><tr><th>Date</th><th>Invoice</th><th>Description</th><th class="t-right">Amount</th><th>Status</th></tr></thead>
          <tbody>${tx.map((t) => `<tr><td class="muted">${day(t.date)}</td><td class="t-title">${esc(t.invoice)}</td><td>${esc(t.text)}<span class="sub">${esc(planOf(t.plan) ? planOf(t.plan).name : t.plan)}</span></td><td class="t-right" style="font-weight:600;color:var(--ink)">${taka(t.amount)}</td><td>${t.status === "Paid" ? '<span class="tag dot green">Paid</span>' : t.status === "Due" ? '<span class="tag dot yellow">Due</span>' : '<span class="tag dot gray">Not charged</span>'}</td></tr>`).join("")}</tbody></table></div>
        <p class="muted small bl-tx-note">The Shopilier team marks your Custom Website payment once it's received.</p>
      </div>`;
  };

  // ---------- Settings popup ----------
  const SETTINGS_TABS = [
    ["general", "General", "store"],
    ["billing", "Plan & billing", "billing"],
    ["domain", "Domain", "globe"],
    ["payments", "Payments", "money"],
    ["staff", "Staff & permissions", "customers"],
    ["notifications", "Notifications", "bellRing"],
    ["security", "Account & security", "lock"],
    ["help", "Help Center", "help"],
  ];
  // ---------- Staff ----------
  // What staff can open. The owner can always do everything.
  const STAFF_AREAS = [["orders", "Orders"], ["products", "Products & categories"], ["customers", "Customers"], ["analytics", "Analytics"], ["marketing", "Marketing"], ["discounts", "Discounts"], ["store", "Online Store (website)"], ["settings", "Settings"]];
  const STAFF_ROLES = {
    admin: { name: "Admin", text: "Everything, except plan & billing and staff", perms: ["orders", "products", "customers", "analytics", "marketing", "discounts", "store", "settings"] },
    manager: { name: "Manager", text: "Runs the shop: orders, products, customers, discounts", perms: ["orders", "products", "customers", "analytics", "discounts"] },
    staff: { name: "Order handler", text: "Only orders and customers", perms: ["orders", "customers"] },
    custom: { name: "Custom", text: "Pick exactly what they can open", perms: [] },
  };
  // How many staff a plan allows (null = unlimited)
  const staffLimit = () => (plan().staff === undefined ? 1 : plan().staff);
  const staffDialog = (m) => {
    const role = m?.role || "manager";
    dialog({
      title: m ? "Edit staff member" : "Add staff member",
      size: "lg",
      submit: m ? "Save" : "Add staff",
      body: `<div class="row"><div class="field"><label for="st-name">Name</label><input class="input" id="st-name" name="name" required maxlength="60" value="${esc(m?.name || "")}" placeholder="e.g. Sabbir"></div>
          <div class="field"><label for="st-email">Email</label><input class="input" id="st-email" name="email" type="email" required maxlength="80" value="${esc(m?.email || "")}" placeholder="name@email.com"></div></div>
        <div class="field"><label>What they can do</label><div class="st-roles">${Object.entries(STAFF_ROLES).map(([k, r]) => `<label class="st-role${k === role ? " on" : ""}"><input type="radio" name="role" value="${k}" ${k === role ? "checked" : ""}><b>${r.name}</b><small>${r.text}</small></label>`).join("")}</div></div>
        <div class="field"><label>Pages they can open</label><div class="st-perms">${STAFF_AREAS.map(([k, l]) => `<label><input type="checkbox" name="perm" value="${k}" ${(m ? m.perms : STAFF_ROLES[role].perms).includes(k) ? "checked" : ""}><span>${l}</span></label>`).join("")}</div>
          <span class="pf-hint">Choosing a role ticks these for you. Change any tick to make it Custom.</span></div>`,
      onOpen: (form) => form.addEventListener("change", (e) => {
        if (e.target.name === "role") {
          const r = STAFF_ROLES[e.target.value];
          if (e.target.value !== "custom") form.querySelectorAll("input[name=perm]").forEach((c) => { c.checked = r.perms.includes(c.value); });
        } else if (e.target.name === "perm") form.querySelector("input[name=role][value=custom]").checked = true;
        form.querySelectorAll(".st-role").forEach((l) => l.classList.toggle("on", l.querySelector("input").checked));
      }),
      onSubmit: (v, close, form) => {
        const email = v.email.trim().toLowerCase();
        if (email === String(account.email).toLowerCase()) { toast("That's your own email — you're the owner already"); return false; }
        if (store.staff.some((x) => x !== m && x.email === email)) { toast("Someone with this email is already on your staff"); return false; }
        const perms = [...form.querySelectorAll("input[name=perm]:checked")].map((c) => c.value);
        if (!perms.length) { toast("Tick at least one page they can open"); return false; }
        const data = { name: v.name.trim(), email, role: v.role, perms };
        if (m) Object.assign(m, data); else store.staff.push({ id: uid("st"), ...data, status: "invited", invited: new Date().toISOString() });
        persist(); go(); toast(m ? "Saved" : `${data.name} added to your staff`);
      },
    });
  };
  const settingsTab = {
    general: () => `<form data-form="general">
        <h2>General</h2><p class="muted">Your store details. Customers see these on your website.</p>
        <div class="row">
          <div class="field"><label for="s-business">Store name</label><input class="input" id="s-business" name="business" required maxlength="80" value="${esc(account.business)}"></div>
          <div class="field"><label for="s-owner">Your name</label><input class="input" id="s-owner" name="owner" required maxlength="80" value="${esc(account.name)}"></div>
          <div class="field"><label for="s-email">Account email</label><input class="input" id="s-email" name="email" type="email" required value="${esc(account.email)}"></div>
          <div class="field"><label for="s-phone">Store phone</label><input class="input" id="s-phone" name="phone" maxlength="30" value="${esc(store.settings.phone)}"></div>
        </div>
        <div class="field"><label for="s-address">Store address</label><input class="input" id="s-address" name="address" maxlength="160" value="${esc(store.settings.address)}"></div>
        <div class="row">
          <div class="field"><label>Currency</label><input class="input" value="Bangladeshi Taka (৳)" disabled></div>
          <div class="field"><label>Time zone</label><input class="input" value="Asia/Dhaka (GMT+6)" disabled></div>
        </div>
        <div class="s-foot"><button class="btn btn-primary" type="submit">Save</button></div>
      </form>`,
    billing: () => {
      if (isCustom()) return customBilling();
      const p = plan(), yearly = account.billing === "yearly";
      const meter = ([n, used, lim]) => `<div class="bl-meter"><div class="meter-top"><span>${n}</span><span class="muted">${used} of ${limitText(lim)}</span></div>
        <div class="progress"><i style="width:${lim == null ? 4 : Math.min(100, (used / lim) * 100)}%;${lim != null && used >= lim ? "background:var(--danger)" : ""}"></i></div></div>`;
      const feats = (pl) => [["Pages", pl.pages], ["Products", pl.products], ["Staff accounts", pl.staff]].map(([n, v]) => `<li>${icon("check")}<span><b>${limitText(v)}</b> ${n.toLowerCase()}</span></li>`).join("");
      const tx = billingHistory();
      return `<h2>Plan &amp; billing</h2><p class="muted">Your plan, how much of it you're using, and every billing change.</p>
        <div class="bl-current">
          <div class="bl-current-top">
            <div><span class="tag green">${esc(p.name)} plan</span>
              <div class="bl-price">${yearly ? taka(p.price * 12) : taka(p.price)}<span>/${yearly ? "year" : "month"}</span></div>
              <p class="muted small">${yearly ? "Billed yearly" : "Billed monthly"}${hasFreeDomain() ? " · includes a free custom domain" : ""}</p>
              ${!account.freeUntil ? "" : new Date(account.freeUntil).getUTCFullYear() >= 9999
                ? `<p class="bl-free">${icon("gift")}<span><b>Free for life</b> — a gift from the Shopilier team. You never pay for this plan.</span></p>`
                : `<p class="bl-free">${icon("gift")}<span><b>Free until ${day(account.freeUntil)}</b> — a gift from the Shopilier team. Your plan is paid from then on.</span></p>`}</div>
            <button class="btn btn-primary" type="button" data-action="change-plan">Change plan</button>
          </div>
          <div class="bl-meters">${[["Pages", pageCount(), p.pages], ["Products", store.products.length, p.products], ["Staff", (store.staff || []).length, p.staff]].map(meter).join("")}</div>
        </div>
        <div class="bl-plans">${Object.entries(PLANS).map(([id, pl]) => `<div class="bl-plan${id === account.plan ? " on" : ""}">
            <div class="bl-plan-head"><b>${esc(pl.name)}</b>${id === account.plan ? '<span class="tag green">Current</span>' : ""}</div>
            <p class="muted small">${esc(pl.blurb || "")}</p>
            <div class="bl-plan-price">${taka(pl.price)}<span>/month</span></div>
            <ul class="bl-feats">${feats(pl)}</ul>
            ${id === account.plan ? '<button class="btn" type="button" disabled>Your plan</button>' : `<button class="btn ${pl.price > p.price ? "btn-primary" : ""}" type="button" data-action="set-plan" data-plan="${id}">${pl.price > p.price ? "Upgrade" : "Switch"} to ${esc(pl.name)}</button>`}
          </div>`).join("")}</div>
        <div class="bl-tx">
          <div class="bl-tx-head"><b>Transactions</b><span class="muted small">${tx.length} ${tx.length === 1 ? "entry" : "entries"}</span></div>
          ${tx.length ? `<div class="table-wrap"><table class="table bl-table"><thead><tr><th>Date</th><th>Invoice</th><th>Description</th><th class="t-right">Amount</th><th>Status</th></tr></thead>
            <tbody>${tx.map((t) => `<tr><td class="muted">${day(t.date)}</td><td class="t-title">${esc(t.invoice)}</td><td>${esc(t.text)}<span class="sub">${esc(planOf(t.plan) ? planOf(t.plan).name : t.plan)} · ${t.plan === "custom" ? "One payment" : t.billing === "yearly" ? "Yearly" : "Monthly"}</span></td><td class="t-right" style="font-weight:600;color:var(--ink)">${taka(t.amount)}</td><td>${t.status === "Paid" ? '<span class="tag dot green">Paid</span>' : t.status === "Due" ? '<span class="tag dot yellow">Due</span>' : '<span class="tag dot gray">Not charged</span>'}</td></tr>`).join("")}</tbody></table></div>`
            : '<p class="muted" style="padding:18px">No transactions yet.</p>'}
          <p class="muted small bl-tx-note">Online payment for plans isn't connected yet, so changes take effect straight away and nothing is charged. Payments will show here as Paid once it is.</p>
        </div>`;
    },
    domain: () => {
      const st = store.settings, freeDomain = hasFreeDomain();
      return `<h2>Domain</h2><p class="muted">Where customers find your website.</p>
        <div class="s-card">
          <b>Free sub-domain</b><p class="muted small" style="margin:4px 0 12px">Your website's free address. Change it any time; your old address stops working.</p>
          <div class="sub-row">
            <label class="sub-field"><input class="input" id="s-sub" value="${esc(st.subdomain)}" maxlength="40" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Sub-domain"><span>.shopilier.com</span></label>
            <button type="button" class="btn btn-primary" data-action="save-subdomain">Save</button>
          </div>
          <p class="sub-msg muted small" id="s-sub-msg">${store.published ? `Live now at <a class="link" href="${esc(liveUrl())}" target="_blank" rel="noopener">${esc(liveUrl().replace(/^https?:\/\//, ""))}</a>` : "Publish your website to open it at this address."}</p>
        </div>
        ${freeDomain ? `<div class="callout green"><span class="ico">${icon("gift")}</span><div><b>Your yearly ${esc(plan().name)} plan includes a free custom domain.</b></div></div>` : ""}
        ${plan().domain ? "" : `<div class="callout blue"><span class="ico">${icon("globe")}</span><div><b>Your own domain (like www.yourbusiness.com) comes with Starter and up.</b> Until then your website lives at ${esc(st.subdomain)}.shopilier.com. <button type="button" class="link st-up" data-tab="billing">Upgrade to connect a domain</button>.</div></div>`}
        <div class="s-card"${plan().domain ? "" : ' style="opacity:.55;pointer-events:none" aria-disabled="true"'}>
          <div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
            <div class="field" style="flex:1;margin:0;min-width:200px"><label for="s-domain">Custom domain</label><input class="input" id="s-domain" placeholder="www.yourbusiness.com" value="${esc(st.domain)}"></div>
            <button type="button" class="btn btn-primary" data-action="connect-domain">${st.domain ? "Update" : "Connect"}</button>
          </div>
          ${st.domain ? `<p style="margin-top:10px">${st.domainStatus === "connected" ? '<span class="tag dot green">Connected</span>' : '<span class="tag dot yellow">Waiting for DNS</span>'} <span class="muted small">${esc(st.domain)}</span></p>` : ""}
        </div>`;
    },
    payments: () => `<form data-form="payments">
        <h2>Payments</h2><p class="muted">Choose how customers can pay you.</p>
        <div class="s-card" style="padding-top:4px;padding-bottom:4px">${Object.entries(PAYMENT_LABEL).map(([k, l]) => `<div class="set-row"><span>${l}</span><label class="switch"><input type="checkbox" name="pay_${k}" ${store.settings.payments[k] ? "checked" : ""} aria-label="${l}"><i></i></label></div>`).join("")}</div>
        <p class="muted small" style="margin-top:10px">Want Rocket, Upay or bank transfer, or to show payment instructions? Add them on the <a class="link" href="#/website?page=${esc((store.pages.find((p) => p.system === "checkout") || {}).id || "")}" data-close>Checkout page</a>.</p>
        <div class="s-foot"><button class="btn btn-primary" type="submit">Save</button></div>
      </form>`,
    staff: () => {
      const lim = staffLimit(), n = store.staff.length, can = lim == null || n < lim;
      const row = (m) => `<div class="st-row">${avatar(m.name)}<span class="st-who"><b>${esc(m.name)}</b><small>${esc(m.email)}</small></span>
          <span class="st-meta"><span class="tag ${m.role === "admin" ? "purple" : m.role === "custom" ? "gray" : "blue"}">${esc((STAFF_ROLES[m.role] || STAFF_ROLES.custom).name)}</span><span class="tag dot yellow">Invite pending</span></span>
          <button class="icon-btn" data-action="staff-edit" data-id="${m.id}" aria-label="Edit ${esc(m.name)}" title="Edit">${icon("edit")}</button><button class="icon-btn danger" data-action="staff-remove" data-id="${m.id}" aria-label="Remove ${esc(m.name)}" title="Remove">${icon("trash")}</button>
          <span class="st-perm-list">${m.perms.map((k) => (STAFF_AREAS.find((a) => a[0] === k) || [k, k])[1]).join(" · ")}</span></div>`;
      return `<div>
        <div class="st-head"><div><h2>Staff &amp; permissions</h2><p class="muted">Let people help run your store, and choose what each one can open.</p></div>
          <button class="btn btn-primary" data-action="staff-add" ${can ? "" : "disabled"}>${icon("plus")}Add staff</button></div>
        <div class="s-card st-list">
          <div class="st-row">${avatar(account.name)}<span class="st-who"><b>${esc(account.name)} <span class="muted">(you)</span></b><small>${esc(account.email)}</small></span><span class="st-meta"><span class="tag green">Owner</span></span><span class="st-perm-list">Everything, including plan &amp; billing and staff</span></div>
          ${store.staff.map(row).join("")}
        </div>
        <p class="muted small" style="margin-top:10px">${lim == null ? `${n} staff · unlimited on your plan` : `${n} of ${lim} staff on your ${esc(plan().name)} plan`}${can ? "" : ' — <button type="button" class="link st-up" data-tab="billing">upgrade for more</button>'}.</p>
        <div class="callout blue" style="margin-top:14px"><span class="ico">${icon("info")}</span><div>Staff sign-in is being set up. Until then, people you add are saved here with what they can do, and they'll get their invite email as soon as it's ready.</div></div>
      </div>`;
    },
    notifications: () => `<form data-form="notifications">
        <h2>Notifications</h2><p class="muted">What we tell you about, and where.</p>
        <div class="s-card" style="padding-top:4px;padding-bottom:4px">
          <div class="set-row"><span>Email me when a new order arrives<small>Sent to ${esc(account.email)}</small></span><label class="switch"><input type="checkbox" name="orderEmails" ${store.settings.orderEmails ? "checked" : ""} aria-label="Order emails"><i></i></label></div>
          <div class="set-row"><span>Email me when a product is running out<small>When stock drops to 3 or fewer</small></span><label class="switch"><input type="checkbox" name="stockEmails" ${store.settings.stockEmails ? "checked" : ""} aria-label="Low stock emails"><i></i></label></div>
        </div>
        <div class="s-foot"><button class="btn btn-primary" type="submit">Save</button></div>
      </form>`,
    security: () => `<form data-form="password">
        <h2>Account &amp; security</h2><p class="muted">Signed in as <b>${esc(account.email)}</b>.</p>
        <div class="s-card">
          <b>${account.hasPassword ? "Change password" : "Set a password"}</b>
          <p class="muted small" style="margin:2px 0 12px">${account.hasPassword ? "You'll stay signed in here. Other devices are signed out." : "You sign in with Google. Add a password to sign in with your email too."}</p>
          ${account.hasPassword ? `<div class="field"><label for="s-cur">Current password</label><input class="input" id="s-cur" name="current" type="password" required autocomplete="current-password"></div>` : ""}
          <div class="field"><label for="s-new">New password</label><input class="input" id="s-new" name="password" type="password" minlength="8" required autocomplete="new-password" placeholder="At least 8 characters"></div>
          <button class="btn btn-primary" type="submit">${account.hasPassword ? "Change password" : "Set password"}</button>
        </div>
      </form>
      <div class="s-card danger">
        <b>Reset store</b>
        <p class="muted small" style="margin:2px 0 12px">Deletes all products, orders, customers, pages and website changes. Your account stays.</p>
        <button class="btn btn-danger" type="button" data-action="reset-all">Reset store</button>
      </div>`,
  };

  settingsTab.help = () => `<h2>Help Center</h2><p class="muted">Answers to common questions.</p>
      <div class="s-card help-list">
        ${[
          ["How do I add a product?", "Go to Products and click Add product. Give it a name, price and stock, then save."],
          ["How do I change how my website looks?", "Open Online Store → Themes and click Customize. Click any part of your website to edit it, add sections, and preview it on desktop, tablet and mobile."],
          ["How do I publish my website?", "In the website editor, click Publish website. Your site goes live at your free sub-domain (yourstore.shopilier.com)."],
          ["Can I go back to an earlier version of my website?", "Yes. Online Store → Themes → Website backups. Click Save a backup any time; a backup is also saved every time you publish. Click Preview to look at a backup, or ⋯ → Publish to bring it back."],
          ["Can I use my own domain?", "Yes, on every plan. Open Settings → Domain and add your domain. Yearly Business and Pro plans include a free domain."],
          ["How do I record an order from Facebook or phone?", "Go to Orders and click New order. Stock goes down automatically."],
          ["How do I change my plan?", "Open Settings → Plan & billing and choose Switch next to the plan you want."],
          ["How do I contact the Shopilier team?", "Click the green chat button at the bottom right of your dashboard. Pick what it's about (a question, a complaint, billing or a website problem) and we'll reply right there."],
        ].map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}
      </div>
      ${hasSupport() ? `<div class="s-card help-chat"><div><b>Still need help?</b><p class="muted small">Send a message to the Shopilier team.</p></div><button class="btn btn-primary" type="button" data-action="open-chat">${icon("chat")}Chat with us</button></div>`
        : `<div class="s-card help-chat"><div><b>Need help from a person?</b><p class="muted small">Support chat with the Shopilier team comes with Starter and up.</p></div><button class="btn btn-primary" type="button" data-tab="billing">${icon("chat")}See plans</button></div>`}`;

  let settingsEl = null;
  const openSettings = (tab = "general") => {
    if (!settingsTab[tab]) tab = "general";
    toggleMenu(false);
    if (settingsEl) settingsEl.remove();
    const prevFocus = document.activeElement;
    const wrap = document.createElement("div");
    wrap.className = "overlay settings-overlay";
    wrap.innerHTML = `<div class="dialog settings" role="dialog" aria-modal="true" aria-label="Settings">
        <aside class="s-nav"><div class="s-title">Settings</div>${SETTINGS_TABS.map(([id, label, ico]) => `<button type="button" data-tab="${id}">${icon(ico)}${label}</button>`).join("")}</aside>
        <section class="s-body"><button type="button" class="icon-btn s-close" data-close aria-label="Close settings">${icon("x")}</button><div class="s-content"></div></section>
      </div>`;
    const content = wrap.querySelector(".s-content");
    const show = (name) => {
      tab = name;
      wrap.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === name));
      content.innerHTML = settingsTab[name]();
    };
    const close = () => { wrap.remove(); settingsEl = null; document.removeEventListener("keydown", onKey, true); rerender(); if (prevFocus) prevFocus.focus(); };
    // Capture Escape first so a dialog opened on top (e.g. Change plan) closes on its own
    const onKey = (e) => { if (e.key === "Escape" && !document.querySelector(".overlay:not(.settings-overlay)")) close(); };
    document.addEventListener("keydown", onKey, true);
    wrap.addEventListener("click", async (e) => {
      if (e.target === wrap || e.target.closest("[data-close]")) return close();
      const t = e.target.closest("[data-tab]");
      if (t) return show(t.dataset.tab);
      const a = e.target.closest("[data-action]");
      if (a && actions[a.dataset.action]) { e.preventDefault(); await actions[a.dataset.action](a); }
    });
    wrap.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target, d = new FormData(f);
      if (f.dataset.form === "general") {
        const oldName = account.business;
        account.business = d.get("business").trim() || account.business;
        // A website still named after the store follows the new store name
        if (store.site.name === oldName) store.site.name = account.business;
        account.name = d.get("owner").trim() || account.name;
        account.email = d.get("email").trim() || account.email;
        store.settings.phone = d.get("phone").trim();
        store.settings.address = d.get("address").trim();
        // the same details Preferences shows on the website
        store.site.phone = store.settings.phone; store.site.address = store.settings.address; touchSite();
      } else if (f.dataset.form === "payments") {
        const list = checkoutPays();
        Object.entries(PAYMENT_LABEL).forEach(([k, l]) => {
          const on = (store.settings.payments[k] = f.elements["pay_" + k].checked);
          if (!list) return;
          const i = hasPay(list, k);
          if (on && i < 0) list.push({ label: store.site.lang === "bn" ? SiteKit.PAYMENTS_BN[k] : l, info: "" });
          if (!on && i >= 0) list.splice(i, 1);
        });
        touchSite();
      } else if (f.dataset.form === "notifications") {
        store.settings.orderEmails = f.elements.orderEmails.checked;
        store.settings.stockEmails = f.elements.stockEmails.checked;
      } else if (f.dataset.form === "password") {
        const btn = f.querySelector("[type=submit]");
        btn.disabled = true;
        const res = await fetch("/api/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ current: d.get("current") || "", password: d.get("password") }) });
        const data = await res.json().catch(() => ({}));
        btn.disabled = false;
        if (!res.ok) { toast(data.error || "Couldn't change your password."); return; }
        account.hasPassword = true;
        show("security");
        toast("Password saved");
        return;
      }
      persist();
      const ok = await saveNow();
      show(tab);
      if (ok) toast("Settings saved");
    });
    wrap.refresh = () => show(tab);
    wrap.close = close;
    document.body.appendChild(wrap);
    settingsEl = wrap;
    show(tab);
    wrap.querySelector(`[data-tab="${tab}"]`).focus();
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-settings]");
    if (!b) return;
    e.preventDefault();
    document.querySelector(".app").classList.remove("nav-open");
    if (!chatPanel.hidden) closeChat();
    openSettings(b.dataset.settings);
  });
  // Old links like #/settings or #/billing open the popup
  // and #/help opens its Settings section; #/messages opens the chat
  const settingsFromHash = () => {
    const m = /^#\/(settings|billing|help|messages)$/.exec(location.hash);
    if (!m) return false;
    history.replaceState(null, "", "#/home");
    if (m[1] === "messages") openChat();
    else openSettings(m[1] === "settings" ? "general" : m[1]);
    return true;
  };
  window.addEventListener("hashchange", settingsFromHash);

  // Phones and tablets: Back closes what's open on top (a window, Settings, the Account sheet, the chat) instead of
  // leaving the page under it. Opening one adds a step to the history; closing it another way takes the step back.
  if (matchMedia("(max-width: 1024px)").matches) {
    const sheet = document.getElementById("more-sheet");
    const top = () => [...document.querySelectorAll(".overlay")].pop() || (sheet && !sheet.hidden && "sheet") || (!chatPanel.hidden && "chat") || null;
    let step = false;
    const sync = () => {
      const open = !!top();
      if (open && !step) { history.pushState({ shLayer: 1 }, "", location.href); step = true; }
      // Closed another way: take the step back, unless the tap also opened another page (a link in the sheet)
      else if (!open && step) { step = false; setTimeout(() => { if (!top() && history.state && history.state.shLayer) history.back(); }, 60); }
    };
    addEventListener("popstate", () => {
      if (!step) return;
      step = false;
      const t = top();
      if (t === "sheet") setMore(false);
      else if (t === "chat") closeChat();
      else if (t) { const x = t.querySelector("[data-close]"); if (x) x.click(); else t.remove(); }
      // Something still open under it (a window over Settings) gets its own step again
      setTimeout(sync, 0);
    });
    const watch = new MutationObserver(sync);
    watch.observe(document.body, { childList: true });
    [sheet, chatPanel].forEach((el) => { if (el) watch.observe(el, { attributes: true, attributeFilter: ["hidden"] }); });
  }

  // Send to courier / Update status from inside the order popup
  document.addEventListener("click", (e) => {
    const el = e.target.closest('.overlay [data-action="ship-order"], .overlay [data-action="ship-refresh"]');
    if (!el) return;
    e.preventDefault();
    if (el.dataset.action === "ship-refresh") el.closest(".overlay").remove();
    actions[el.dataset.action](el);
  });
  const view = document.getElementById("view");
  view.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (!el || el.tagName === "SELECT" || el.tagName === "INPUT") return;
    const fn = actions[el.dataset.action];
    if (fn) { e.preventDefault(); fn(el); }
  });
  // Phones: a tap anywhere on an order card opens the order, and on a product card edits the product
  view.addEventListener("click", (e) => {
    if (!matchMedia("(max-width: 760px)").matches || e.target.closest("button, a, select, input, textarea, label, [data-action]")) return;
    const card = e.target.closest(".t-orders tbody tr, .g-card");
    const b = card && card.querySelector('[data-action="view-order"], [data-action="edit-product"]');
    if (b) actions[b.dataset.action](b);
  });
  // Copy a discount code
  view.addEventListener("click", (e) => {
    const b = e.target.closest("[data-copy]");
    if (!b) return;
    (navigator.clipboard ? navigator.clipboard.writeText(b.dataset.copy) : Promise.reject()).then(() => toast(b.dataset.copy + " copied"), () => toast("Couldn't copy — select the code instead"));
  });
  view.addEventListener("change", (e) => {
    const el = e.target;
    if (el.dataset.action === "pixel-on") {
      const p = pixelById(el.dataset.id);
      store.marketing.pixels[p.id].on = el.checked; persist(); go(); toast(`${p.name} ${el.checked ? "is active" : "is paused"}`);
    }
    if (el.dataset.action === "discount-active") {
      const d = store.discounts.find((x) => x.id === el.dataset.id);
      d.active = el.checked; persist(); toast(`${d.code} ${d.active ? "is active" : "is paused"}`);
    }
    if (el.dataset.action === "order-status") {
      const o = store.orders.find((x) => x.id === el.dataset.id);
      o.status = el.value; persist(); go(); toast(`Order #${o.number} marked ${o.status}`);
    }
    if (el.dataset.action === "page-nav") {
      const pg = store.pages.find((x) => x.id === el.dataset.id);
      pg.inNav = el.checked; touchSite(); persist();
    }
  });
  view.addEventListener("input", (e) => {
    const el = e.target;
    if (el.dataset.action === "order-search" || el.dataset.action === "product-search" || el.dataset.action === "customer-search") {
      if (el.dataset.action === "order-search") orderSearch = el.value; else if (el.dataset.action === "customer-search") customerSearch = el.value; else productSearch = el.value;
      const pos = el.selectionStart;
      go();
      const again = view.querySelector(`[data-action="${el.dataset.action}"]`);
      again.focus(); again.setSelectionRange(pos, pos);
    }
  });

  // Top bar search: products when it matches one, otherwise orders
  document.getElementById("top-search").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const q = e.target.value.trim();
    const isProduct = q && store.products.some((p) => p.name.toLowerCase().includes(q.toLowerCase()));
    if (isProduct) { productSearch = q; location.hash = "#/products"; } else { orderSearch = q; orderFilter = "All"; location.hash = "#/orders"; }
    if (location.hash === (isProduct ? "#/products" : "#/orders")) go();
  });

  // ---------- Home date filters (top bar) ----------
  // Two dropdowns: a preset range (list with a tick) and a month picker (months in a grid by year)
  const filters = document.getElementById("top-filters"), ddRange = document.getElementById("dd-range"), ddMonth = document.getElementById("dd-month");
  const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const paintFilters = () => {
    const d = new Date(), pm = period.month;
    ddRange.querySelector(".dd-label").textContent = pm ? "Date range" : RANGES.find(([n]) => n === period.days)[1];
    ddMonth.querySelector(".dd-label").textContent = pm ? monthName(pm.y, pm.m) : "Month";
    ddRange.classList.toggle("on", !pm); ddMonth.classList.toggle("on", !!pm);
    ddRange.querySelector(".dd-menu").innerHTML = RANGES.map(([n, l]) => {
      const on = !pm && period.days === n;
      return `<button type="button" class="dd-item${on ? " on" : ""}" role="option" aria-selected="${on}" data-range="${n}"><span>${l}</span>${on ? icon("check") : ""}</button>`;
    }).join("");
    // The last 12 months, grouped by year (newest year first)
    const months = Array.from({ length: 12 }, (_, i) => { const t = new Date(d.getFullYear(), d.getMonth() - i, 1); return { y: t.getFullYear(), m: t.getMonth() }; });
    const years = [...new Set(months.map((x) => x.y))];
    ddMonth.querySelector(".dd-menu").innerHTML = years.map((y) => `<div class="dd-year">${y}</div><div class="dd-grid">${months.filter((x) => x.y === y).sort((a, b) => a.m - b.m).map(({ m }) => {
      const on = !!pm && pm.y === y && pm.m === m;
      return `<button type="button" class="dd-month${on ? " on" : ""}${y === d.getFullYear() && m === d.getMonth() ? " now" : ""}" role="option" aria-selected="${on}" aria-label="${monthName(y, m)}" data-month="${y}-${m}">${SHORT[m]}</button>`;
    }).join("")}</div>`).join("") + (pm ? `<button type="button" class="dd-clear" data-month="">Clear month · back to last 30 days</button>` : "");
  };
  const closeDropdowns = (except) => [ddRange, ddMonth].forEach((dd) => {
    if (dd === except) return;
    dd.querySelector(".dd-menu").hidden = true; dd.querySelector(".top-select").setAttribute("aria-expanded", "false");
  });
  [ddRange, ddMonth].forEach((dd) => {
    const btn = dd.querySelector(".top-select"), menu = dd.querySelector(".dd-menu");
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = menu.hidden;
      closeDropdowns(dd); toggleMenu(false); if (bellMenu) bellMenu.hidden = true;
      menu.hidden = !open; btn.setAttribute("aria-expanded", String(open));
      if (open) (menu.querySelector(".on") || menu.querySelector("button")).focus();
    });
    menu.addEventListener("click", (e) => {
      const it = e.target.closest("[data-range], [data-month]");
      if (!it) return;
      if (it.dataset.range) period = { days: Number(it.dataset.range) };
      else if (!it.dataset.month) period = { days: 30 };
      else { const [y, m] = it.dataset.month.split("-").map(Number); period = { month: { y, m } }; }
      closeDropdowns(); paintFilters(); go(); btn.focus();
    });
    // Arrow keys move between options; Escape closes
    menu.addEventListener("keydown", (e) => {
      const items = [...menu.querySelectorAll("button")], i = items.indexOf(document.activeElement);
      const step = { ArrowDown: dd === ddMonth ? 3 : 1, ArrowUp: dd === ddMonth ? -3 : -1, ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (step) { e.preventDefault(); items[Math.max(0, Math.min(items.length - 1, i + step))].focus(); }
      if (e.key === "Escape") { e.stopPropagation(); closeDropdowns(); btn.focus(); }
    });
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".dd")) closeDropdowns(); });
  paintFilters();

  // ⋯ menus in the version list close on a click elsewhere or Escape
  document.addEventListener("click", (e) => { if (!e.target.closest(".v-more")) closeVersionMenus(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeVersionMenus(); });

  // ---------- Notifications (bell) ----------
  const bellBtn = document.getElementById("bell");
  bellMenu = document.getElementById("bell-menu");
  paintBell = () => {
    const pending = store.orders.filter((o) => o.status === "Pending"), low = lowStock();
    const items = [
      ...pending.slice(0, 5).map((o) => `<a class="bell-item" href="#/orders" data-close-bell><span class="bell-ico c2">${icon("cart")}</span><span><b>New order ${orderNo(o)} is pending</b><small>${esc(o.customer)} · ${taka(o.total)} · ${day(o.date)}</small></span></a>`),
      ...low.slice(0, 5).map((p) => `<a class="bell-item" href="#/products" data-close-bell><span class="bell-ico c4">${icon("alert")}</span><span><b>${esc(p.name)} ${p.stock ? `has ${p.stock} left` : "is sold out"}</b><small>Update the stock in Products</small></span></a>`),
      unreadReplies ? `<button class="bell-item" type="button" data-bell-chat><span class="bell-ico c1">${icon("chat")}</span><span><b>${unreadReplies} new ${unreadReplies === 1 ? "reply" : "replies"} from the Shopilier team</b><small>Open the chat to read</small></span></button>` : "",
      store.published ? "" : `<a class="bell-item" href="#/website" data-close-bell><span class="bell-ico c3">${icon("rocket")}</span><span><b>Your website isn't live yet</b><small>Customize it, then publish</small></span></a>`,
    ].filter(Boolean);
    const more = pending.length > 5 ? `<a class="bell-more" href="#/orders" data-close-bell>See all ${pending.length} pending orders</a>` : "";
    bellMenu.innerHTML = `<div class="bell-head"><b>Notifications</b>${items.length ? `<span class="muted small">${pending.length + low.length + (unreadReplies ? 1 : 0) + (store.published ? 0 : 1)}</span>` : ""}</div>
      ${items.length ? `<div class="bell-list">${items.join("")}</div>${more}` : `<div class="bell-empty">${icon("check")}<b>You're all caught up</b><span>New orders, low stock and replies show up here.</span></div>`}`;
  };
  const toggleBell = (open) => {
    if (open) { toggleMenu(false); closeDropdowns(); paintBell(); }
    bellMenu.hidden = !open; bellBtn.setAttribute("aria-expanded", String(open));
  };
  bellBtn.addEventListener("click", (e) => { e.stopPropagation(); toggleBell(bellMenu.hidden); });
  bellMenu.addEventListener("click", (e) => {
    if (e.target.closest("[data-bell-chat]")) { toggleBell(false); openChat(); }
    else if (e.target.closest("[data-close-bell]")) toggleBell(false);
  });
  document.addEventListener("click", (e) => { if (!bellMenu.hidden && !e.target.closest(".bell-wrap")) toggleBell(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !bellMenu.hidden) { toggleBell(false); bellBtn.focus(); } });

  // Online Store in the sidebar opens and closes its own menu (Themes, Pages, Navigation, Preferences)
  const STORE_ROUTES = ["site", "site-nav", "site-pages", "site-sticky", "themes", "pages", "navigation", "preferences", "website"];
  const storeToggle = document.getElementById("store-toggle"), storeSub = document.getElementById("store-sub");
  const setStoreOpen = (open) => { storeSub.hidden = !open; storeToggle.setAttribute("aria-expanded", String(open)); };
  storeToggle.addEventListener("click", () => {
    const open = storeSub.hidden;
    setStoreOpen(open);
    if (open && !STORE_ROUTES.includes(location.hash.replace(/^#\/?/, ""))) location.hash = "#/themes";
  });
  const afterRender = (route) => {
    filters.hidden = route !== "home";
    document.body.classList.toggle("on-home", route === "home");
    const inStore = STORE_ROUTES.includes(route);
    if (inStore) setStoreOpen(true);
    storeToggle.classList.toggle("in", inStore);
    // The customizer belongs to Themes
    if (route === "website") document.querySelector('[data-route="themes"]').classList.add("on");
    // Edit Nav, Edit Pages and Edit Sticky belong to Edit website
    if (route.startsWith("site-")) document.querySelectorAll('[data-route="site"]').forEach((a) => a.classList.add("on"));
    paintTabs();
    // Website screens on phones: their own top bar takes the place of the dashboard's
    document.body.classList.toggle("ws-mode", route === "site" || route.startsWith("site-"));
    // On phones table rows show as cards, with each value labelled by its column
    document.querySelectorAll("#view .table").forEach((t) => {
      const heads = [...t.querySelectorAll("thead th")].map((th) => th.textContent.trim());
      t.querySelectorAll("tbody tr").forEach((tr) => [...tr.children].forEach((td, i) => { if (heads[i] && !td.hasAttribute("colspan")) td.dataset.label = heads[i]; }));
    });
  };

  // "View website" (top bar, profile menu, Account sheet): the real website in a new tab
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-visit]")) return;
    toggleMenu(false); setMore(false);
    actions["view-store"]();
  });

  hydrateIcons();
  refreshChrome();
  const startHash = /^#\/(settings|billing|help|messages)$/.exec(location.hash);
  if (startHash) history.replaceState(null, "", "#/home");
  // Edit Website and its three screens are for phones only. On tablets and computers their links open the
  // pages that do the same job there (Themes, Navigation, Pages, the editor's sticky bar).
  const PHONE_ONLY = { site: "#/themes", "site-nav": "#/navigation", "site-pages": "#/pages", "site-sticky": "#/website?section=mbar" };
  const isPhone = () => matchMedia("(max-width: 760px)").matches;
  const offPhone = () => { const to = PHONE_ONLY[curRoute()]; if (!to || isPhone()) return false; history.replaceState(null, "", to); setTimeout(() => rerender()); return true; };
  Object.keys(PHONE_ONLY).forEach((k) => {
    const r = routes[k], render = r.render, mount = r.mount, update = r.update;
    r.render = () => (offPhone() ? "" : render());
    r.mount = (view) => { if (view.querySelector(".ws-page")) mount(view); };
    if (update) r.update = (view) => (offPhone() ? true : update(view));
  });
  matchMedia("(max-width: 760px)").addEventListener("change", offPhone);
  // Custom Website: every screen that changes the website (themes, the editor, pages, navigation, preferences)
  // shows that the design is protected by the developer instead. The server keeps the design as well.
  const customLocked = () => `${head("Website design", "")}
      <div class="card cw-lock">
        <div class="cw-lock-main">
          <span class="cw-lock-ico">${icon("shield")}</span>
          <div class="cw-lock-text">
            <span class="tag orange">Custom Website</span>
            <h2>Website design is protected by your developer</h2>
            <p>Your website is designed and looked after by the Shopilier team. To keep it safe, its design, pages, menu and look can't be changed from the dashboard. Need something changed? Send us a message — revisions are free and unlimited.</p>
            <div class="cw-lock-btns">
              <button type="button" class="btn btn-primary" data-action="cw-request">${icon("chat")}Request a change</button>
              <button type="button" class="btn" data-action="view-store">${icon("external")}View your website</button>
            </div>
          </div>
        </div>
        <div class="cw-lock-grid">
          <div><b>Included with your plan</b><ul>${["Free domain", "3 months free hosting", "1 year free support", "Unlimited free revisions"].map((t) => `<li>${icon("check")}${t}</li>`).join("")}</ul></div>
          <div><b>Everything else is yours to run</b><ul class="cw-lock-links">${[["orders", "Orders"], ["products", "Products"], ["customers", "Customers"], ["discounts", "Discounts"], ["shipping", "Shipping & Delivery"], ["marketing", "Marketing"]].map(([r, l]) => `<li><a href="#/${r}">${icon("chevronRight")}${l}</a></li>`).join("")}</ul></div>
        </div>
      </div>
      ${store.site && store.pages && store.pages.length ? `<div class="card cw-lock-preview"><div class="card-head"><span class="card-title">Your website</span><span class="muted small">${esc(siteUrl())}</span></div><div class="card-body">${devicePreviews(store.site, store.pages)}</div></div>` : ""}
    </div>`;
  WEBSITE_ROUTES.forEach((name) => {
    const r = routes[name];
    if (!r) return;
    const { render, mount } = r;
    r.render = (...a) => (isCustom() ? customLocked() : render(...a));
    r.mount = (view) => {
      if (!isCustom()) return mount && mount(view);
      if (previewObserver) previewObserver.disconnect();
      previewObserver = fitPreviews(view);
    };
  });
  // The Website tab and its menu go to the locked screen too (the editor's own bars stay hidden)
  if (isCustom()) document.body.classList.add("is-custom-site");
  rerender = router(routes, "home", afterRender);
  if (startHash) { if (startHash[1] === "messages") openChat(); else openSettings(startHash[1] === "settings" ? "general" : startHash[1]); }
};
