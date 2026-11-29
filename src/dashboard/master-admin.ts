// @ts-nocheck — ported as-is from the original dashboard script; types can be tightened over time.
import { Dash } from "./dash";
import { ShopilierInbox } from "./inbox";
import { SiteEditor } from "./editor";
import { SiteKit } from "./site";

// Shopilier master dashboard (/master-admin): users, templates, payments and plans. start() runs once the shell is on the page.
export const start = () => {
  const { esc, taka, uid, day, daysAgo, avatar, tag, load, save, remove, toast, dialog, confirm, router, bars, icon, hydrateIcons, siteHTML, limitText, CATEGORIES } = Dash;
  const KEY = "shopiliar.master";

  // ---------- Data ----------
  // Users come from the database (/master-admin/api/users). Plans, templates, settings, payments and the
  // activity log are kept in this browser. Nothing is made up: a new browser starts with no users or payments.
  const DATA_VERSION = 2;
  const fresh = () => ({
    v: DATA_VERSION, plans: Dash.PLANS(), templates: Dash.TEMPLATES().map((t) => ({ ...t, uses: 0 })), users: [], payments: [], activity: [],
  });
  const db = load(KEY, fresh);
  // Plans were restructured (the Free plan was retired and the limits changed): data saved by an older version gets the new plans
  if (!db.plans || db.plans.free || !db.plans.starter) db.plans = Dash.PLANS();
  // Custom Website (one payment, made by the team) sits with the other plans
  if (!db.plans.custom) db.plans.custom = Dash.CUSTOM_PLAN();
  // Starter went from ৳149 to ৳249: a browser still showing the old price gets the new one
  if (db.plans.starter.price === 149) db.plans.starter.price = 249;
  // Older versions filled this browser with sample users, invoices and activity: clear them once
  if (db.v !== DATA_VERSION) {
    Object.assign(db, { v: DATA_VERSION, users: [], payments: [], activity: [] });
    db.templates = (db.templates && db.templates.length ? db.templates : Dash.TEMPLATES()).map((t) => ({ ...t, uses: 0 }));
  }
  // How many users are on each template, from the real user list
  const countUses = () => db.templates.forEach((t) => { t.uses = db.users.filter((u) => u.template === t.id).length; });
  // Real users from the database. What only this dashboard knows (suspended or not) stays as it was.
  const loadUsers = async () => {
    try {
      const res = await fetch("/master-admin/api/users");
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Couldn't load users.");
      const { users } = await res.json();
      const before = new Map(db.users.map((u) => [u.id, u]));
      db.users = users.map((u) => ({
        id: u.id, name: u.name, business: u.business || u.name, email: u.email, phone: "", plan: db.plans[u.plan] ? u.plan : "starter",
        billing: u.billing === "yearly" ? "yearly" : "monthly", status: (before.get(u.id) || {}).status || "active", joined: u.joined, template: u.template || "",
        username: u.username || "", addedBy: u.addedBy || "", freeUntil: u.freeUntil || "",
        site: "", products: null, published: null,
      }));
      countUses(); persist(); if (rerender) go();
    } catch (err) { toast(err.message || "Couldn't load users."); }
  };
  const log = (text) => { db.activity.unshift({ id: uid("a"), date: new Date().toISOString(), text }); db.activity = db.activity.slice(0, 60); };
  const persist = () => { save(KEY, db); chrome(); };
  const chrome = () => {
    document.getElementById("count-users").textContent = db.users.length;
    document.getElementById("count-templates").textContent = db.templates.length;
    const due = db.payments.filter((p) => p.status !== "Paid").length;
    document.getElementById("count-due").textContent = due || "";
    document.getElementById("bell-count").textContent = due ? (due > 9 ? "9+" : due) : "";
  };
  // Profile menu in the top bar
  const profileBtn = document.getElementById("profile-btn");
  const profileMenu = document.getElementById("profile-menu");
  const toggleMenu = (open) => { profileMenu.hidden = !open; profileBtn.setAttribute("aria-expanded", String(open)); };
  profileBtn.addEventListener("click", (e) => { e.stopPropagation(); toggleMenu(profileMenu.hidden); });
  document.addEventListener("click", (e) => { if (!profileMenu.hidden && !e.target.closest(".profile")) toggleMenu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !profileMenu.hidden) { toggleMenu(false); profileBtn.focus(); } });

  // ---------- Helpers ----------
  const PLAN_COLOR = { starter: "green", business: "blue", pro: "purple", custom: "orange" };
  const PAY_COLOR = { Paid: "green", Due: "yellow", Failed: "red" };
  const planName = (id) => (db.plans[id] || { name: id }).name;
  // Custom Website is paid once, so it isn't part of the monthly income
  const oneTime = (id) => !!db.plans[id]?.oneTime;
  // Free months given from Users (Add user or Edit details): the plan costs nothing until freeUntil
  const isFree = (u) => !!u.freeUntil && new Date(u.freeUntil).getTime() > Date.now();
  const FREE_OPTIONS = [[0, "None", "Pays from today"], [1, "1 month", "then paid"], [2, "2 months", "then paid"], [3, "3 months", "then paid"],
    [6, "6 months", "then paid"], [12, "1 year", "then paid"], [-1, "Lifetime", "Never pays"]];
  // Free time as cards to click, instead of a long dropdown. keep: Edit details adds "Keep as it is" first.
  const freePicker = (keep) => `<fieldset class="ft"><legend>Free time</legend><div class="ft-grid">
      ${keep ? `<label class="ft-opt"><input type="radio" name="freeMonths" value="" checked><span><b>Keep</b><small>${esc(keep)}</small></span></label>` : ""}
      ${FREE_OPTIONS.filter(([n]) => !(keep && n === 0 && keep === "No free time")).map(([n, l, sub]) => `<label class="ft-opt${n < 0 ? " life" : ""}"><input type="radio" name="freeMonths" value="${n}"${!keep && n === 0 ? " checked" : ""}>
        <span><b>${n < 0 ? icon("gift") : ""}${keep && n === 0 ? "End now" : l}</b><small>${keep && n === 0 ? "Pays from today" : sub}</small></span></label>`).join("")}
    </div></fieldset>`;
  const lifetime = (u) => !!u.freeUntil && new Date(u.freeUntil).getUTCFullYear() >= 9999;
  const freeText = (u) => lifetime(u) ? "free for life" : `free until ${day(u.freeUntil)}`;
  const monthly = (u) => u.status === "active" && !oneTime(u.plan) && !isFree(u) ? (db.plans[u.plan]?.price || 0) : 0;
  const priceText = (p) => (p.oneTime ? `${taka(p.price)} once` : p.price ? `${taka(p.price)}/mo` : "free");
  const mrr = () => db.users.reduce((s, u) => s + monthly(u), 0);
  const userById = (id) => db.users.find((u) => u.id === id);
  const head = (title, desc, actions = "") => `<div class="page"><div class="page-head"><div><h1>${title}</h1><p>${desc}</p></div><div class="page-actions">${actions}</div></div>`;
  const planTag = (id) => tag(planName(id), PLAN_COLOR[id] || "gray");
  const searchBox = (action, value, label) => `<label class="box-search">${icon("search")}<input data-action="${action}" value="${esc(value)}" placeholder="${label}" aria-label="${label}"></label>`;
  const tplCover = (t) => `<div class="g-cover" style="background:linear-gradient(135deg,${esc(t.bg)} 0%,${esc(t.bg)} 55%,${esc(t.accent)} 160%);color:${esc(t.text)}"><span class="g-name">${esc(t.name)}</span>${t.status === "published" ? '<span class="tag dot green">Published</span>' : '<span class="tag dot gray">Draft</span>'}</div>`;
  const ago = (d) => {
    const m = Math.round((Date.now() - new Date(d)) / 6e4);
    return m < 60 ? `${Math.max(1, m)}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
  };

  let userTab = "All", userSearch = "", tplTab = "All", payTab = "All";

  // ---------- User interaction: data from the database ----------
  // Unfinished sign-ups, sign-in activity and email automation are loaded when their page opens (and again
  // after 30 seconds), then the page draws itself again with what came back.
  const ix = { leads: null, emails: null, custom: null, at: {}, leadTab: "all", leadSearch: "", logTab: "all", setupOpen: false, cwTab: "all", cwSearch: "" };
  const getJson = async (url, opts) => {
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Couldn't load. Check your connection.");
    return data;
  };
  const sendJson = (url, method, body) => getJson(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  const fresh30 = (k) => ix[k] && Date.now() - (ix.at[k] || 0) < 30000;
  // Sidebar counts: Sign-ins shows people not contacted yet, Leads shows new Custom Website orders
  const leadBadge = () => { const n = (ix.leads || []).filter((l) => l.status === "waiting").length; document.getElementById("count-signins").textContent = n || ""; };
  const loadIx = async (k, url, pick, page) => {
    try {
      const data = await getJson(url);
      ix[k] = pick(data); ix.at[k] = Date.now();
      if (k === "leads") leadBadge();
      if (k === "custom") customBadge();
      // Draw the page again when its data arrives
      if (location.hash.replace(/^#\/?/, "").split("?")[0] === page) go();
    } catch (err) { toast(err.message); }
  };
  const loadLeads = () => loadIx("leads", "/master-admin/api/leads", (d) => d.leads, "signins");
  const loadEmails = () => loadIx("emails", "/master-admin/api/emails", (d) => d, "emails");
  const loadCustom = () => loadIx("custom", "/master-admin/api/custom-requests", (d) => d.requests, "leads");
  const customBadge = () => { const n = (ix.custom || []).filter((r) => r.status === "new").length; document.getElementById("count-leads").textContent = n || ""; };
  const cut = (t, n) => (t.length > n ? t.slice(0, n - 1) + "…" : t);
  const loadingCard = (text) => `<div class="card"><div class="card-body muted">${text}</div></div>`;
  const tplName = (id) => (db.templates.find((t) => t.id === id) || {}).name || "";
  // A Bangladeshi mobile number as WhatsApp wants it (8801XXXXXXXXX)
  const waNumber = (phone) => {
    let d = String(phone || "").replace(/\D/g, "");
    if (/^01\d{9}$/.test(d)) d = "88" + d;
    return d.length >= 10 ? d : "";
  };
  const LEAD_STATUS = { waiting: ["Waiting", "yellow"], contacted: ["Contacted", "blue"], converted: ["Signed up", "green"] };
  const leadMail = (l) => `mailto:${encodeURIComponent(l.email)}?subject=${encodeURIComponent("Your Shopilier store")}&body=${encodeURIComponent(`Hi ${l.name || "there"},\n\nI'm from Shopilier. I saw you started creating your online store${l.business ? ` for ${l.business}` : ""} but didn't finish. Can I help with anything?\n\n`)}`;
  const leadWa = (l) => `https://wa.me/${waNumber(l.phone)}?text=${encodeURIComponent(`Assalamu Alaikum ${l.name || ""}! Shopilier theke bolchi. Apni online store toiri shuru korechilen${l.business ? ` (${l.business})` : ""}, kono help lagbe?`)}`;
  const EMAIL_KINDS = {
    welcome: ["Welcome email", "Sent right after someone creates an account (email and password, or Google).", "sparkle"],
    signin: ["New sign-in alert", "Sent each time someone signs in to their account, with the time, device and country, so they spot a sign-in that wasn't them.", "lock"],
    password: ["Password changed", "Sent when someone changes their password from their dashboard.", "shield"],
    reminder: ["Finish your sign-up reminder", "Sent once to people in Leads & sign-ins who didn't create their account after the wait you choose.", "clock"],
  };
  const DEFAULT_EMAILS = {
    welcome: { subject: "Welcome to Shopilier, {name}!", body: "Hi {name},\n\nThank you for joining Shopilier. Your store {business} is ready on the {plan} plan.\n\nOpen your dashboard to add your first products and publish your website. If you get stuck, just reply to this email and we'll help." },
    signin: { subject: "New sign-in to your Shopilier account", body: "Hi {name},\n\nYour Shopilier account ({email}) was just signed in to.\n\nWhen: {time}\nDevice: {device}\nWhere: {location}\n\nIf this was you, there's nothing to do. If it wasn't, change your password right away from your dashboard (Settings → Password)." },
    password: { subject: "Your Shopilier password was changed", body: "Hi {name},\n\nThe password for your Shopilier account ({email}) was changed on {time} from {device}.\n\nIf you didn't do this, reply to this email straight away and we'll secure your account." },
    reminder: { subject: "Your Shopilier store is almost ready, {name}", body: "Hi {name},\n\nYou started creating your online store on Shopilier but didn't finish. It only takes a minute, and everything is free until online payments are switched on.\n\nPick up where you left off with the button below. Questions? Just reply to this email." },
  };
  const when = (d) => `${day(d)}, ${new Date(d).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" })}`;
  let range = 30; // days shown on Overview
  const inPeriod = (list, key, from, to) => list.filter((x) => { const t = new Date(x[key]).getTime(); return t >= from && t < to; });
  const paid = (list) => list.filter((p) => p.status === "Paid").reduce((s, p) => s + p.amount, 0);
  const statusPill = (u) => u.status === "active" ? '<span class="pill Paid">Active</span>' : '<span class="pill Cancelled">Suspended</span>';

  // ---------- User interaction: Leads and Sign-ins share one look ----------
  // Stat cards on top, then a card with tabs + search and one row per person: who, how to reach them, what they
  // wanted, where things stand, and buttons to reply (WhatsApp first, since that's how people answer here).
  // Slim stat cards: icon, number, then label and hint, so the list below gets the room
  const metric = (label, value, hint, tone, ico) => `<div class="lx-stat ${tone}" title="${esc(hint)}"><span class="lx-stat-ico">${icon(ico)}</span><b>${value}</b><span class="lx-stat-t"><small>${label}</small><em>${hint}</em></span></div>`;
  const chips = (list, cur, action) => `<div class="lx-tabs" role="group">${list.map(([t, l, n]) => `<button type="button" class="lx-tab${t === cur ? " on" : ""}" data-action="${action}" data-tab="${t}" aria-pressed="${t === cur}">${l}${n == null ? "" : `<span>${n}</span>`}</button>`).join("")}</div>`;
  const emptyState = (ico, title, text, extra = "") => `<div class="ix-empty"><span class="ix-empty-ico">${icon(ico)}</span><b>${title}</b><p>${text}</p>${extra}</div>`;
  const pillTag = (label, tone) => `<span class="lx-pill ${tone}">${label}</span>`;
  const contactPills = (phone, email) => `<div class="lx-contact">
      ${phone ? `<a class="lx-chip" href="tel:${esc(phone)}" title="Call">${icon("phone")}${esc(phone)}</a>` : ""}
      ${email ? `<a class="lx-chip" href="mailto:${esc(email)}" title="Email">${icon("mail")}<span>${esc(email)}</span></a>` : ""}
      ${!phone && !email ? '<span class="muted small">No contact yet</span>' : ""}</div>`;
  // Clicking anywhere on a row (not on its links or buttons) opens Update for that person
  const lxRow = ({ who, sub, contact, what, status, at, acts, tone, open, id }) => `<article class="lx-row ${tone || ""}" data-open="${open}" data-id="${id}" title="Click to update">
      <div class="lx-who">${avatar(who)}<span><b>${esc(who)}</b><small>${esc(sub)}</small></span></div>
      ${contact}
      <div class="lx-what">${what}</div>
      <div class="lx-state">${status}<small title="${esc(when(at))}">${ago(at)}</small></div>
      <div class="lx-acts">${acts}</div>
    </article>`;
  const lxList = (rows, head) => `<div class="lx-list"><div class="lx-head"><span>${head[0]}</span><span>Contact</span><span>${head[1]}</span><span>Status</span><span></span></div>${rows}</div>`;
  const waBtn = (href, name) => `<a class="btn btn-sm lx-wa" href="${href}" target="_blank" rel="noopener" aria-label="WhatsApp ${esc(name)}">${icon("chat")}WhatsApp</a>`;

  // Sign-ins: people who started signing up (picked a plan, typed their details) but never finished.
  // Saved from the sign-up page's last step; anyone who finishes later drops off this list.
  const signinsBody = () => {
    if (!ix.leads) return '<div class="ix-loading">Loading…</div>';
    const open = ix.leads.filter((l) => l.status !== "converted");
    const done = ix.leads.filter((l) => l.status === "converted").length;
    const count = (st) => open.filter((l) => l.status === st).length;
    const filters = [["waiting", "Not contacted", count("waiting")], ["contacted", "Contacted", count("contacted")], ["all", "All", open.length]];
    const show = filters.some(([k]) => k === ix.leadTab) ? ix.leadTab : "all";
    const q = ix.leadSearch.toLowerCase();
    const list = open.filter((l) => show === "all" || l.status === show).filter((l) => !q || (l.name + l.business + l.email + l.phone).toLowerCase().includes(q));
    const week = Date.now() - 7 * 864e5;
    const row = (l) => lxRow({
      open: "lead-edit", id: l.id,
      who: l.name || l.email.split("@")[0], sub: l.business || "No business name", tone: l.status === "waiting" ? "hot" : "",
      contact: contactPills(l.phone, l.email),
      what: `<div class="lx-tags">${l.plan ? planTag(l.plan) : ""}${l.billing ? `<span class="lx-soft">${l.billing === "yearly" ? "Yearly" : "Monthly"}</span>` : ""}${tplName(l.template) ? `<span class="lx-soft">${icon("layout")}${esc(tplName(l.template))}</span>` : ""}${!l.plan && !tplName(l.template) ? '<span class="muted small">Didn\'t pick a plan</span>' : ""}</div>
        ${l.reminded_at ? `<small class="lx-sub">${icon("send")}Reminder sent ${ago(l.reminded_at)}</small>` : ""}
        ${l.note ? `<small class="lx-note" title="${esc(l.note)}">${icon("edit")}${esc(cut(l.note, 60))}</small>` : ""}`,
      status: l.status === "contacted" ? pillTag("Contacted", "blue") : pillTag("Not contacted", "amber"),
      at: l.updated_at,
      acts: `${waNumber(l.phone) ? waBtn(leadWa(l), l.name || l.email) : ""}
        <a class="icon-btn" href="${leadMail(l)}" title="Write an email" aria-label="Email ${esc(l.email)}">${icon("mail")}</a>
        <button class="btn btn-sm" data-action="lead-edit" data-id="${l.id}">${icon("edit")}Update</button>
        ${menuBtn("lead-menu", l.id, l.name || l.email)}`,
    });
    const body = !open.length
      ? emptyState("cart", "No one is stuck right now", "When someone picks a plan on the sign-up page but leaves before creating their account, they show up here with their mobile number and email.",
        `<a class="btn btn-sm" href="/signup" target="_blank" rel="noopener">${icon("external")}See the sign-up page</a>`)
      : !list.length ? emptyState("search", "Nobody here", q ? "No one matches your search." : "No one with this status.")
      : lxList(list.map(row).join(""), ["Person", "What they wanted"]);
    return `<div class="lx-stats">
        ${metric("Not contacted", count("waiting"), "Reach out to them first", "amber", "alert")}
        ${metric("Contacted", count("contacted"), "You already reached out", "blue", "chat")}
        ${metric("New this week", open.filter((l) => new Date(l.created_at).getTime() >= week).length, "Last 7 days", "purple", "calendar")}
        ${metric("Came back", done, "Finished signing up later", "green", "check")}
      </div>
      <div class="card lx-panel">
        <div class="lx-toolbar">${chips(filters, show, "lead-tab")}${searchBox("lead-search", ix.leadSearch, "Search name, email, mobile")}</div>
        ${body}
        <div class="ix-foot">${icon("info")}<span>Saved from the sign-up page's last step as people type. Message them on WhatsApp, then press <b>Update</b> to mark them contacted and keep a note.</span></div>
      </div>`;
  };

  // ---------- Leads: orders from the Custom Website page's form ----------
  const CW_STATUS = { new: ["New", "amber"], contacted: ["Contacted", "blue"], paid: ["Paid · customer", "green"], cancelled: ["Cancelled", "gray"] };
  const cwWa = (r) => `https://wa.me/${waNumber(r.phone)}?text=${encodeURIComponent(`Assalamu Alaikum ${r.name}! Shopilier theke bolchi. Apnar Custom Website order peyechi, details niye kotha bolte chai.`)}`;
  const customBody = () => {
    if (!ix.custom) return '<div class="ix-loading">Loading…</div>';
    const all = ix.custom, count = (st) => all.filter((r) => r.status === st).length;
    const filters = [["new", "New", count("new")], ["contacted", "Contacted", count("contacted")], ["paid", "Customers", count("paid")], ["cancelled", "Cancelled", count("cancelled")], ["all", "All", all.length]];
    const show = filters.some(([k]) => k === ix.cwTab) ? ix.cwTab : "all";
    const q = ix.cwSearch.toLowerCase();
    const list = all.filter((r) => show === "all" || r.status === show)
      .filter((r) => !q || (r.name + r.business + r.phone + r.email + r.details).toLowerCase().includes(q));
    const row = (r) => { const [label, tone] = CW_STATUS[r.status] || CW_STATUS.new; return lxRow({
      open: "cw-edit", id: r.id,
      who: r.name, sub: r.business || "No business name", tone: r.status === "new" ? "hot" : "",
      contact: contactPills(r.phone, r.email),
      what: `${r.details ? `<p class="lx-msg" title="${esc(r.details)}">${esc(r.details)}</p>` : '<span class="muted small">No message</span>'}
        ${r.note ? `<small class="lx-note" title="${esc(r.note)}">${icon("edit")}${esc(cut(r.note, 60))}</small>` : ""}`,
      status: pillTag(label, tone), at: r.created_at,
      acts: `${waNumber(r.phone) ? waBtn(cwWa(r), r.name) : ""}
        <a class="icon-btn" href="tel:${esc(r.phone)}" title="Call" aria-label="Call ${esc(r.name)}">${icon("phone")}</a>
        <button class="btn btn-sm" data-action="cw-edit" data-id="${r.id}">${icon("edit")}Update</button>
        ${menuBtn("cw-menu", r.id, r.name)}`,
    }); };
    const body = !all.length
      ? emptyState("globe", "No leads yet", "Everyone who sends the form on the Custom Website page shows up here, newest first.",
        `<a class="btn btn-sm" href="/custom-website" target="_blank" rel="noopener">${icon("external")}See the Custom Website page</a>`)
      : !list.length ? emptyState("search", "Nothing here", q ? "No one matches your search." : "Nothing with this status yet.")
      : lxList(list.map(row).join(""), ["Person", "Their message"]);
    const sold = count("paid");
    return `<div class="lx-stats">
        ${metric("New", count("new"), "Waiting for your reply", "amber", "bell")}
        ${metric("Contacted", count("contacted"), "You reached out", "blue", "chat")}
        ${metric("Customers", sold, `${taka(sold * (db.plans.custom?.price || 9070))} sold`, "green", "money")}
        ${metric("All leads", all.length, "From the form", "purple", "globe")}
      </div>
      <div class="card lx-panel">
        <div class="lx-toolbar">${chips(filters, show, "cw-tab")}${searchBox("cw-search", ix.cwSearch, "Search name, mobile, business")}</div>
        ${body}
        <div class="ix-foot">${icon("info")}<span>When someone pays, mark them <b>Paid · customer</b>, then put their account on <b>Custom Website</b> in <b>Users → Edit details</b>.</span></div>
      </div>`;
  };
  // ---------- Add user (Users page): an account made here, who signs in with their email or username ----------
  const signinUrl = () => `${location.origin}/signin`;
  const loginText = (u, password) => `Shopilier login\n${signinUrl()}\n${u.username ? `Username: ${u.username}\n` : ""}Email: ${u.email}${password ? `\nPassword: ${password}` : ""}`;
  const genPassword = () => {
    const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789", n = new Uint32Array(12);
    crypto.getRandomValues(n);
    return Array.from(n, (x) => abc[x % abc.length]).join("");
  };
  const slugName = (t) => t.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "").slice(0, 24);
  const USERNAME_RE = /^[a-z0-9](?:[a-z0-9._-]{1,28})[a-z0-9]$/;
  // The password field with Generate and Copy buttons beside it
  // Plan as cards to click (Add user and Edit details)
  const planPicker = (cur) => `<fieldset class="ft"><legend>Plan</legend><div class="ft-grid ft-plans">
      ${Object.keys(db.plans).map((id) => { const p = db.plans[id]; return `<label class="ft-opt"><input type="radio" name="plan" value="${id}"${id === cur ? " checked" : ""}>
        <span><b>${esc(p.name)}</b><em>${taka(p.price)}</em><small>${p.oneTime ? "one payment" : "per month"}</small></span></label>`; }).join("")}
    </div></fieldset>`;
  // The password field: an eye to show or hide it, and Generate beside it
  const pwField = (label, hint, required) => `<div class="field"><label for="acct-password">${label}</label>
      <div class="acct-pw"><span class="acct-pw-in"><input class="input" id="acct-password" name="password" type="password" minlength="8" maxlength="200" autocomplete="new-password"${required ? " required" : ""} placeholder="At least 8 characters">
        <button type="button" class="acct-eye" data-eye aria-label="Show password" aria-pressed="false" title="Show password">${icon("eye")}</button></span>
      <button type="button" class="btn" data-gen>${icon("refresh")}Generate</button></div><small class="acct-hint">${hint}</small></div>`;
  const wirePw = (form) => {
    const input = form.elements.password, eye = form.querySelector("[data-eye]");
    const show = (on) => {
      input.type = on ? "text" : "password";
      eye.innerHTML = icon(on ? "eyeOff" : "eye");
      eye.setAttribute("aria-pressed", String(on));
      eye.setAttribute("aria-label", on ? "Hide password" : "Show password"); eye.title = eye.getAttribute("aria-label");
    };
    eye.addEventListener("click", () => { show(input.type === "password"); input.focus(); });
    form.querySelector("[data-gen]").addEventListener("click", () => { input.value = genPassword(); show(true); input.focus(); });
  };
  // After saving: the details to send them, with one Copy button
  const showLogin = (u, password, title) => {
    const text = loginText(u, password);
    dialog({
      title, submit: "",
      body: `<div class="acct-done">
          <span class="acct-done-ico">${icon("check")}</span>
          <p>Send these details to <b>${esc(u.name)}</b>. ${password ? "The password can't be shown again after you close this." : ""}</p>
          <dl class="acct-creds">
            <dt>Sign-in page</dt><dd>${esc(signinUrl())}</dd>
            ${u.username ? `<dt>Username</dt><dd>${esc(u.username)}</dd>` : ""}
            <dt>Email</dt><dd>${esc(u.email)}</dd>
            ${password ? `<dt>Password</dt><dd><code>${esc(password)}</code></dd>` : ""}
          </dl>
          <button type="button" class="btn btn-primary btn-block" data-copy>${icon("copy")}Copy login details</button>
        </div>`,
      onOpen: (form) => form.querySelector("[data-copy]").addEventListener("click", (e) => {
        navigator.clipboard.writeText(text).then(() => { e.currentTarget.innerHTML = `${icon("check")}Copied`; toast("Login details copied"); }, () => toast("Couldn't copy. Select the text instead."));
      }),
    });
  };
  const addAccount = () => {
    const plans = Object.keys(db.plans);
    dialog({
      title: "Add user", submit: "Create user",
      body: `<p class="muted small" style="margin-bottom:14px">They can sign in right away with their email or username and this password.</p>
        <div class="row">
          <div class="field"><label for="acct-name">Full name</label><input class="input" id="acct-name" name="name" maxlength="80" required placeholder="Rahim Uddin"></div>
          <div class="field"><label for="acct-business">Business name <span class="muted">(optional)</span></label><input class="input" id="acct-business" name="business" maxlength="80" placeholder="Rahim Fashion"></div>
        </div>
        <div class="field"><label for="acct-email">Email</label><input class="input" id="acct-email" name="email" type="email" maxlength="254" required autocomplete="off" placeholder="rahim@example.com"></div>
        <div class="field"><label for="acct-username">Username</label><div class="acct-at"><span>@</span><input class="input" id="acct-username" name="username" maxlength="30" required autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="rahim.fashion"></div>
          <small class="acct-hint">3–30 characters: letters, numbers, dots, dashes and underscores.</small></div>
        ${pwField("Password", "Press Generate for a strong password, or type your own.", true)}
        ${planPicker("starter")}
        ${freePicker()}
        <p class="ft-note" id="acct-free-note" aria-live="polite"></p>`,
      onOpen: (form) => {
        wirePw(form);
        const user = form.elements.username;
        let typed = false;
        user.addEventListener("input", () => { typed = true; user.value = user.value.toLowerCase().replace(/\s+/g, ""); });
        // Suggest a username from the business (or name) until they type one
        const suggest = () => { if (!typed) user.value = slugName(form.elements.business.value || form.elements.name.value); };
        form.elements.name.addEventListener("input", suggest);
        form.elements.business.addEventListener("input", suggest);
        // "Free until 29 Feb 2027, then ৳249/month"
        const note = form.querySelector("#acct-free-note");
        const freeNote = () => {
          const n = Number(form.elements.freeMonths.value), p = db.plans[form.elements.plan.value];
          const end = new Date(); end.setMonth(end.getMonth() + n);
          note.innerHTML = p.oneTime ? "Custom Website is one payment; free time doesn't change it." : n < 0 ? "<b>Free for life</b> — this account never pays." : n ? `Free until <b>${day(end.toISOString())}</b>, then ${priceText(p)}.` : `Pays ${priceText(p)} from today.`;
        };
        form.addEventListener("change", (e) => { if (e.target.name === "freeMonths" || e.target.name === "plan") freeNote(); }); freeNote();
      },
      onSubmit: (v, close, form) => {
        const username = v.username.toLowerCase().replace(/^@/, "");
        if (!v.name) { toast("Enter their name"); return false; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) { toast("Enter a valid email"); return false; }
        if (!USERNAME_RE.test(username)) { toast("Username: 3–30 letters, numbers, dots, dashes or underscores"); return false; }
        if ((v.password || "").length < 8) { toast("The password needs at least 8 characters"); return false; }
        const btn = form.querySelector("[type=submit]"); btn.disabled = true; btn.textContent = "Creating…";
        sendJson("/master-admin/api/users", "POST", { name: v.name, business: v.business, email: v.email, username, password: v.password, plan: v.plan, freeMonths: Number(v.freeMonths) })
          .then(({ user: u }) => {
            close();
            db.users.unshift({ id: u.id, name: u.name, business: u.business, email: u.email, phone: "", plan: db.plans[u.plan] ? u.plan : "starter", billing: u.billing, status: "active",
              joined: u.joined, template: u.template, username: u.username, addedBy: "admin", freeUntil: u.freeUntil || "", site: "", products: null, published: null });
            log(`${u.name} (@${u.username}) was added${u.freeUntil ? ` (${freeText(u)})` : ""}`); countUses(); persist(); go();
            showLogin(u, v.password, "User created");
          })
          .catch((err) => { btn.disabled = false; btn.textContent = "Create user"; toast(err.message); });
        return false;
      },
    });
  };
  // Change the username or set a new password (which signs them out everywhere)
  const editLogin = (u) => {
    dialog({
      title: `Login for ${u.name}`, submit: "Save",
      body: `<div class="field"><label for="acct-username">Username</label><div class="acct-at"><span>@</span><input class="input" id="acct-username" name="username" maxlength="30" required autocomplete="off" spellcheck="false" autocapitalize="none" value="${esc(u.username || slugName(u.business || u.name))}"></div></div>
        ${pwField("New password", "Leave empty to keep the current password. A new password signs them out on every device.", false)}`,
      onOpen: wirePw,
      onSubmit: (v, close, form) => {
        const username = v.username.toLowerCase().replace(/^@/, "");
        if (!USERNAME_RE.test(username)) { toast("Username: 3–30 letters, numbers, dots, dashes or underscores"); return false; }
        if (v.password && v.password.length < 8) { toast("The password needs at least 8 characters"); return false; }
        const body = { username }; if (v.password) body.password = v.password;
        const btn = form.querySelector("[type=submit]"); btn.disabled = true;
        apiUser("PATCH", u.id, body).then(() => {
          close();
          u.username = username; persist(); go();
          log(`The login for ${u.name} was updated`);
          if (v.password) showLogin(u, v.password, "Login updated"); else toast("Username saved");
        }).catch((err) => { btn.disabled = false; toast(err.message); });
        return false;
      },
    });
  };

  // ---------- Email automation: the parts of the page ----------
  const verifiedDomains = () => (ix.emails.connected.domains || []).filter((d) => d.status === "verified").map((d) => d.name);
  const emailSteps = () => {
    const { settings: st, connected: c, log: sent } = ix.emails;
    const domains = c.domains, verified = verifiedDomains();
    return [
      { key: "account", done: c.key, title: "Create your free Resend account",
        text: "Resend is the service that delivers Shopilier's emails. The free plan sends up to 3,000 emails a month — enough to start.",
        body: `<a class="btn btn-sm" href="https://resend.com/signup" target="_blank" rel="noopener">${icon("external")}Open Resend</a>` },
      { key: "domain", done: c.key && (domains === null || verified.length > 0), title: "Add your domain and verify it",
        text: "In Resend open <b>Domains → Add domain</b> and type your domain (for example <b>shopilier.com</b>). If the domain is on Cloudflare, press <b>Auto configure</b> and Resend adds the records for you. Wait until it says <b>Verified</b> (usually a few minutes).",
        body: `<a class="btn btn-sm" href="https://resend.com/domains" target="_blank" rel="noopener">${icon("external")}Open Domains in Resend</a>
          ${domains && domains.length ? `<div class="em-domains">${domains.map((d) => `<span class="em-domain ${d.status === "verified" ? "ok" : "wait"}">${icon(d.status === "verified" ? "check" : "clock")}${esc(d.name)}<small>${d.status === "verified" ? "Verified" : esc(d.status.replace(/_/g, " "))}</small></span>`).join("")}</div>`
            : c.key && domains ? '<p class="em-hint warn">No domains in Resend yet. Add one, then come back and refresh this page.</p>' : ""}` },
      { key: "key", done: c.key && c.keyOk, title: "Connect Resend with your API key",
        text: "In Resend open <b>API Keys → Create API key</b>, choose <b>Full access</b>, copy the key (it starts with <code>re_</code>) and paste it here.",
        body: c.key ? `<div class="em-connected">${icon(c.keyOk ? "check" : "alert")}<span>${c.keyOk ? "Connected" : esc(c.keyError || "This key doesn't work any more")} · key ending <b>••••${esc(c.last4)}</b>${c.source === "secret" ? " (set as the Worker secret RESEND_API_KEY)" : ""}</span>
            ${c.source === "dashboard" ? `<button type="button" class="btn btn-sm" data-action="email-disconnect">Disconnect</button>` : ""}</div>`
          : `<div class="em-inline"><input class="input" type="password" id="em-key" placeholder="re_xxxxxxxx" autocomplete="off" spellcheck="false" aria-label="Resend API key">
            <button type="button" class="btn btn-primary" data-action="email-connect">${icon("link")}Connect</button></div>
            <a class="em-link" href="https://resend.com/api-keys" target="_blank" rel="noopener">${icon("external")}Open API Keys in Resend</a>` },
      { key: "sender", done: !!st.fromEmail, title: "Choose who the emails come from",
        text: "People see this name and address in their inbox. Replies can go to your support email.",
        body: `<form class="em-sender" id="em-sender">
            <div class="field"><label for="em-from-name">From name</label><input class="input" id="em-from-name" name="fromName" maxlength="60" value="${esc(st.fromName)}" placeholder="Shopilier"></div>
            <div class="field"><label for="em-from-user">Sender email</label>${verified.length
              ? `<div class="em-addr"><input class="input" id="em-from-user" name="fromUser" value="${esc(st.fromEmail.split("@")[0] || "hello")}" placeholder="hello"><span>@</span>
                <select class="select" name="fromDomain" aria-label="Domain">${verified.map((d) => `<option${st.fromEmail.endsWith("@" + d) ? " selected" : ""}>${esc(d)}</option>`).join("")}</select></div>`
              : `<input class="input" id="em-from-user" name="fromEmail" type="email" value="${esc(st.fromEmail)}" placeholder="hello@yourdomain.com">
                 <small class="em-hint">${c.key && domains !== null ? "Verify a domain in Resend first — the sender email must be on it." : "Use an address on the domain you verified in Resend."}</small>`}</div>
            <div class="field"><label for="em-reply">Replies go to <span class="muted">(optional)</span></label><input class="input" id="em-reply" name="replyTo" type="email" value="${esc(st.replyTo)}" placeholder="support@shopilier.com"></div>
            <div><button type="submit" class="btn btn-primary">${icon("check")}Save sender</button></div>
          </form>` },
      { key: "test", done: sent.some((m) => m.status === "sent"), title: "Send yourself a test email",
        text: "Check that everything works: we send the welcome email to you, with sample details.",
        body: `<div class="em-inline"><input class="input" type="email" id="em-test-to" placeholder="you@example.com" value="${esc((() => { try { return localStorage.getItem("shopiliar.testEmail") || ""; } catch { return ""; } })())}" aria-label="Send the test to">
            <button type="button" class="btn" data-action="email-test-quick">${icon("send")}Send test</button></div>` },
    ];
  };
  const emailSetup = () => {
    const steps = emailSteps(), doneAll = ix.emails.connected.ready && steps.every((x) => x.done);
    const current = steps.findIndex((x) => !x.done);
    const open = !doneAll || ix.setupOpen;
    const done = steps.filter((x) => x.done).length;
    return `<div class="card em-setup${doneAll ? " is-done" : ""}">
      <div class="em-setup-head">
        <span class="em-setup-ico">${icon(doneAll ? "check" : "rocket")}</span>
        <span class="em-setup-t"><b>${doneAll ? "Email sending is set up" : "Set up email sending"}</b><small>${doneAll ? `Emails go out from ${esc(ix.emails.settings.fromName)} &lt;${esc(ix.emails.settings.fromEmail)}&gt;.` : `${done} of ${steps.length} steps done — takes about 10 minutes, once.`}</small></span>
        ${doneAll ? `<button type="button" class="btn btn-sm" data-action="email-setup-toggle">${open ? "Hide steps" : "Change setup"}</button>` : `<span class="em-progress" aria-hidden="true"><i style="width:${(done / steps.length) * 100}%"></i></span>`}
      </div>
      ${open ? `<ol class="em-steps">${steps.map((x, i) => `<li class="em-step ${x.done ? "done" : i === current ? "now" : "todo"}">
          <span class="em-num">${x.done ? icon("check") : i + 1}</span>
          <div class="em-step-main"><b>${x.title}</b><p>${x.text}</p>${x.done && x.key === "account" ? "" : `<div class="em-step-body">${x.body}</div>`}</div>
        </li>`).join("")}</ol>` : ""}
    </div>`;
  };
  const emailAutos = () => {
    const st = ix.emails.settings;
    const when = { welcome: "Right after someone creates an account", signin: "Every time someone signs in — so they notice a sign-in that wasn't them", password: "When someone changes their password", reminder: `Once, ${(() => { const h = st.reminder.hours; return h < 24 ? `${h} hour${h > 1 ? "s" : ""}` : `${h / 24} day${h > 24 ? "s" : ""}`; })()} after someone stops before creating their account` };
    return `<div class="card em-autos">
      <div class="card-head"><span class="card-title">Automatic emails</span><span class="muted small">Switch each one on or off. Press Edit to change the words.</span></div>
      ${["welcome", "signin", "password", "reminder"].map((k) => { const [title, , ic] = EMAIL_KINDS[k], a = st[k]; return `<div class="em-auto${a.on ? "" : " off"}">
        <span class="em-auto-ico">${icon(ic)}</span>
        <span class="em-auto-t"><b>${title}</b><small>${when[k]}</small><em>“${esc(cut(a.subject.replace(/\{name\}/g, "Akash"), 70))}”</em></span>
        <span class="em-auto-state">${a.on ? "On" : "Off"}</span>
        <label class="switch" title="${a.on ? "Switch off" : "Switch on"}"><input type="checkbox" data-email-toggle="${k}" ${a.on ? "checked" : ""} aria-label="${title}"><i></i></label>
        <button type="button" class="btn btn-sm" data-action="email-edit" data-kind="${k}">${icon("edit")}Edit</button>
      </div>`; }).join("")}
    </div>`;
  };
  const emailLog = () => {
    const sent = ix.emails.log, f = ix.logTab || "all";
    const STATUS = { sent: ["Sent", "green"], failed: ["Failed", "red"], skipped: ["Not sent", "gray"] };
    const list = sent.filter((m) => f === "all" || m.status === f);
    const filters = [["all", "All", sent.length], ["sent", "Sent", sent.filter((m) => m.status === "sent").length], ["skipped", "Not sent", sent.filter((m) => m.status === "skipped").length], ["failed", "Failed", sent.filter((m) => m.status === "failed").length]];
    return `<div class="card ix-panel em-log">
      <div class="em-log-head"><span class="card-title">Sent emails</span>${chips(filters, f, "log-tab")}</div>
      ${!sent.length ? emptyState("mail", "No emails yet", "Every automatic email shows here — sent, failed, or not sent because email isn't set up yet.")
        : !list.length ? emptyState("search", "Nothing here", "No emails with this status.")
        : `<div class="table-wrap"><table class="table ix-table" style="min-width:780px">
          <thead><tr><th>To</th><th>Email</th><th>Status</th><th>When</th></tr></thead>
          <tbody>${list.map((m) => { const [l, col] = STATUS[m.status] || STATUS.skipped; return `<tr>
            <td><span class="ix-d">${esc(m.to_email)}</span><span class="sub">${esc(cut(m.subject, 60))}</span></td>
            <td>${esc((EMAIL_KINDS[m.kind] || [m.kind])[0])}</td>
            <td><span class="tag dot ${col}">${l}</span>${m.error ? `<span class="sub">${esc(cut(m.error, 70))}</span>` : ""}</td>
            <td class="muted">${ago(m.created_at)}<span class="sub">${when(m.created_at)}</span></td></tr>`; }).join("")}</tbody></table></div>`}
    </div>`;
  };
  // Saves the email settings (the whole set, with a change applied) and draws the page again
  const saveEmails = async (change) => {
    const st = JSON.parse(JSON.stringify(ix.emails.settings));
    change(st);
    const data = await sendJson("/master-admin/api/emails", "PUT", st);
    ix.emails = data; ix.at.emails = Date.now(); go();
    return data;
  };

  // ---------- Views ----------
  const routes = {
    overview: {
      title: "Overview",
      render: () => {
        const now = Date.now(), span = range * 864e5;
        const vs = `<span class="muted">vs. previous ${range} days</span>`;
        const stat = (label, value, ico, color, d) => `<div class="stat"><div class="stat-top"><span class="stat-label">${label}</span><span class="stat-ico ${color}">${icon(ico)}</span></div><div class="stat-value">${value}</div><div class="stat-delta">${d}</div></div>`;
        const curPay = inPeriod(db.payments, "date", now - span, now), prevPay = inPeriod(db.payments, "date", now - 2 * span, now - span);
        const curUsers = inPeriod(db.users, "joined", now - span, now).length, prevUsers = inPeriod(db.users, "joined", now - 2 * span, now - span).length;
        const active = db.users.filter((u) => u.status === "active");
        const live = active.filter((u) => u.published).length;
        const due = db.payments.filter((p) => p.status !== "Paid");
        const byPlan = Object.keys(db.plans).map((id) => [id, db.users.filter((u) => u.plan === id).length]);
        const topTpl = [...db.templates].sort((a, b) => b.uses - a.uses).slice(0, 4);
        return `${head("Welcome back, Admin", "Here's how Shopilier is doing.",
          `<label class="range">${icon("calendar")}<select data-action="range" aria-label="Date range">${[7, 30, 90].map((d) => `<option value="${d}"${d === range ? " selected" : ""}>Last ${d} days</option>`).join("")}</select>${icon("chevronDown")}</label>
           <a class="btn btn-primary" href="#/users">${icon("customers")}See users</a>`)}
          ${due.length ? `<div class="callout yellow"><span class="ico">${icon("alert")}</span><div><b>${due.length} invoice${due.length > 1 ? "s" : ""} need attention</b> · ${taka(due.reduce((s, p) => s + p.amount, 0))} unpaid</div><a class="btn btn-sm btn-dark" href="#/payments">Review</a></div>` : ""}
          <div class="stats">
            ${stat("Revenue collected", taka(paid(curPay)), "money", "c1", Dash.delta(paid(curPay), paid(prevPay)) + vs)}
            ${stat("New users", curUsers, "customers", "c2", Dash.delta(curUsers, prevUsers) + vs)}
            ${stat("Monthly recurring", taka(mrr()), "barchart", "c3", `<span class="muted">${taka(mrr() * 12)} a year</span>`)}
            ${stat("Live websites", live, "globe", "c4", `<span class="muted">${active.length} active accounts</span>`)}
          </div>
          <div class="home-grid">
            <div class="home-main">
              <div class="card"><div class="card-head"><span class="card-title">Revenue</span><a class="btn" href="#/payments">View payments</a></div>
                <div class="card-body">
                  <div class="sales-top"><span class="sales-total">${taka(paid(curPay))}</span><span class="stat-delta" style="margin:0">${Dash.delta(paid(curPay), paid(prevPay))}${vs}</span>
                    <span class="legend"><span><i></i>This period</span><span><i class="prev"></i>Previous period</span></span></div>
                  ${Dash.lineChart(range, now, span, (from, to) => paid(inPeriod(db.payments, "date", from, to)))}
                </div></div>
              <div class="card"><div class="card-head"><span class="card-title">Newest users</span><a class="link" href="#/users">View all</a></div>
                <div class="table-wrap"><table class="orders-mini">
                  <thead><tr><th>Business</th><th>Owner</th><th>Plan</th><th>Status</th><th>Joined</th></tr></thead>
                  <tbody>${[...db.users].sort((a, b) => new Date(b.joined) - new Date(a.joined)).slice(0, 6).map((u) => `<tr>
                    <td><button class="ord" data-action="open-user" data-id="${u.id}">${esc(u.business)}</button></td><td>${esc(u.name)}</td><td>${planTag(u.plan)}</td><td>${statusPill(u)}</td><td>${day(u.joined)}</td></tr>`).join("")}</tbody>
                </table></div></div>
            </div>
            <div class="home-side">
              <div class="card"><div class="card-head"><span class="card-title">Users by plan</span><a class="link" href="#/plans">Plans</a></div>
                <div class="card-body">${byPlan.map(([id, n]) => `<div class="meter"><div class="meter-top"><span>${planTag(id)}</span><span class="muted">${n} users · ${taka(n * db.plans[id].price)}${oneTime(id) ? " once" : "/mo"}</span></div><div class="progress"><i style="width:${(n / Math.max(1, db.users.length)) * 100}%"></i></div></div>`).join("")}</div></div>
              <div class="card"><div class="card-head"><span class="card-title">Most used templates</span><a class="link" href="#/templates">Manage</a></div>
                <div class="card-body"><ul class="top-list">${topTpl.map((t) => `<li><span class="top-img" style="background:linear-gradient(135deg,${esc(t.bg)} 50%,${esc(t.accent)} 50%)"></span><span class="t"><b>${esc(t.name)}</b><span>${esc(t.category)}</span></span><span class="v">${t.uses} sites</span></li>`).join("")}</ul></div></div>
              <div class="card"><div class="card-head"><span class="card-title">Recent activity</span><a class="link" href="#/activity">All</a></div>
                <div class="card-body" style="padding-top:4px;padding-bottom:8px"><ul class="feed">${db.activity.slice(0, 5).map((a) => `<li><span class="fdot"></span><span>${esc(a.text)}</span><time>${ago(a.date)}</time></li>`).join("")}</ul></div></div>
            </div>
          </div>
        </div>`;
      },
    },

    messages: {
      title: "Messages",
      render: () => `${head("Messages", "Every conversation with your users — questions, complaints and billing. Replies show up in their dashboard.", `<button class="btn btn-primary" data-action="new-message">${icon("plus")}New message</button>`)}
        <div id="inbox-root"></div></div>`,
      mount: (view) => { inbox = ShopilierInbox(view.querySelector("#inbox-root"), { mode: "admin", onUnread: setMsgBadge }); },
    },

    users: {
      title: "Users",
      render: () => {
        const tabs = ["All", ...Object.keys(db.plans), "free", "suspended"];
        const label = (t) => t === "All" ? "All" : t === "suspended" ? "Suspended" : t === "free" ? "Free time" : planName(t);
        const inTab = (u, t) => t === "All" || (t === "suspended" ? u.status === "suspended" : t === "free" ? isFree(u) : u.plan === t);
        const count = (t) => db.users.filter((u) => inTab(u, t)).length;
        const q = userSearch.toLowerCase();
        const list = db.users
          .filter((u) => inTab(u, userTab))
          .filter((u) => !q || (u.name + u.business + u.email + u.site + (u.username || "")).toLowerCase().includes(q));
        return `${head("Users", "Everyone on Shopilier. Add a user with an email, username and password, or use the ⋯ menu to edit, suspend or delete one.",
          `<button class="btn btn-primary" data-action="acct-add">${icon("userPlus")}Add user</button>`)}
          <div class="card">
            <div class="card-head"><div class="seg" style="margin-right:auto">${tabs.map((t) => `<button class="${t === userTab ? "on" : ""}" data-action="user-tab" data-tab="${t}">${label(t)}<span>${count(t)}</span></button>`).join("")}</div>
              ${searchBox("user-search", userSearch, "Search users")}</div>
            <div class="table-wrap"><table class="table" style="min-width:960px">
              <thead><tr><th>Business</th><th>Plan</th><th>Website</th><th>Status</th><th>Joined</th><th class="t-right">Pays / month</th><th class="t-actions"></th></tr></thead>
              <tbody>${list.length ? list.map((u) => `
                <tr>
                  <td><button class="t-title" data-action="open-user" data-id="${u.id}">${avatar(u.business)}<span>${esc(u.business)}<span class="sub">${esc(u.name)} · ${esc(u.email)}${u.username ? ` · <span class="acct-handle">@${esc(u.username)}</span>` : ""}</span></span></button></td>
                  <td>${planTag(u.plan)} <span class="muted small">${oneTime(u.plan) ? "Made by the team" : u.billing === "yearly" ? "Yearly" : "Monthly"}</span></td>
                  <td><span class="small">${esc(u.site || "—")}</span>${u.published == null ? "" : `<span class="sub">${u.published ? "Live" : "Not published"}</span>`}</td>
                  <td>${u.status === "active" ? '<span class="tag dot green">Active</span>' : '<span class="tag dot red">Suspended</span>'}</td>
                  <td class="muted">${day(u.joined)}</td>
                  <td class="t-right" style="font-weight:600;color:var(--ink)">${oneTime(u.plan) ? `${taka(db.plans[u.plan].price)}<span class="sub">one payment</span>`
                    : isFree(u) ? `<span class="tag green">${lifetime(u) ? "Free for life" : "Free"}</span><span class="sub">${lifetime(u) ? "never pays" : `until ${day(u.freeUntil)}, then ${taka(db.plans[u.plan]?.price || 0)}`}</span>` : taka(monthly(u))}</td>
                  <td class="t-actions"><button class="icon-btn row-more" data-action="user-menu" data-row-menu data-id="${u.id}" aria-haspopup="menu" aria-expanded="false" aria-label="More actions for ${esc(u.business)}" title="More actions">${icon("dots")}</button></td>
                </tr>`).join("") : `<tr><td colspan="7" class="table-empty">No users match.</td></tr>`}</tbody>
            </table></div>
          </div>
        </div>`;
      },
    },

    templates: {
      title: "Templates",
      render: () => {
        const tabs = ["All", "published", "draft"];
        const label = { All: "All", published: "Published", draft: "Drafts" };
        const list = db.templates.filter((t) => tplTab === "All" || t.status === tplTab);
        return `${head("Templates", "Design each template's website with the visual builder (Design), change its name and colors (Details), and publish it. New stores start from the saved design.", `<button class="btn btn-primary" data-action="new-template">${icon("plus")}New template</button>`)}
          <div style="margin-bottom:16px"><div class="seg">${tabs.map((t) => `<button class="${t === tplTab ? "on" : ""}" data-action="tpl-tab" data-tab="${t}">${label[t]}<span>${t === "All" ? db.templates.length : db.templates.filter((x) => x.status === t).length}</span></button>`).join("")}</div></div>
          <div class="gallery">${list.map((t) => `
            <div class="g-card">
              ${tplCover(t)}
              <div class="g-body">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span class="g-title">${esc(t.name)}</span><span class="muted small">${t.uses} sites</span></div>
                <div class="g-meta">${tag(t.category, "brown")}${tag(t.layout === "center" ? "Centered" : t.layout === "bleed" ? "Full-width" : t.layout === "story" ? "Big headline with slides" : "Side by side", "gray")}</div>
                <div class="muted small">${esc(t.desc)}</div>
                <div class="g-actions">
                  <a class="btn btn-sm btn-primary" href="#/design?t=${encodeURIComponent(t.id)}">${icon("brush")}Design</a>
                  <button class="btn btn-sm" data-action="edit-template" data-id="${t.id}">${icon("edit")}Details</button>
                  <button class="btn btn-sm" data-action="toggle-template" data-id="${t.id}">${t.status === "published" ? "Unpublish" : "Publish"}</button>
                  <button class="icon-btn" data-action="duplicate-template" data-id="${t.id}" aria-label="Duplicate ${esc(t.name)}" title="Duplicate">${icon("copy")}</button>
                  <button class="icon-btn danger" data-action="delete-template" data-id="${t.id}" aria-label="Delete ${esc(t.name)}" title="Delete">${icon("trash")}</button>
                </div>
              </div>
            </div>`).join("")}
            <button class="g-new" data-action="new-template"><span>${icon("plus")}</span>New template</button>
          </div>
        </div>`;
      },
    },

    payments: {
      title: "Payments",
      render: () => {
        const tabs = ["All", "Paid", "Due", "Failed"];
        const list = db.payments.filter((p) => payTab === "All" || p.status === payTab).sort((a, b) => new Date(b.date) - new Date(a.date));
        const sum = (st) => db.payments.filter((p) => p.status === st).reduce((s, p) => s + p.amount, 0);
        return `${head("Payments", "Subscription invoices from your users.")}
          <div class="stats" style="grid-template-columns:repeat(3,1fr)">
            <div class="stat"><div class="stat-top"><span class="stat-label">Collected</span><span class="stat-ico c2">${icon("check")}</span></div><div class="stat-value">${taka(sum("Paid"))}</div></div>
            <div class="stat"><div class="stat-top"><span class="stat-label">Due</span><span class="stat-ico c3">${icon("clock")}</span></div><div class="stat-value">${taka(sum("Due"))}</div></div>
            <div class="stat"><div class="stat-top"><span class="stat-label">Failed</span><span class="stat-ico c4">${icon("alert")}</span></div><div class="stat-value">${taka(sum("Failed"))}</div></div>
          </div>
          <div class="card" style="margin-top:18px">
            <div class="card-head"><div class="seg" style="margin-right:auto">${tabs.map((t) => `<button class="${t === payTab ? "on" : ""}" data-action="pay-tab" data-tab="${t}">${t}<span>${t === "All" ? db.payments.length : db.payments.filter((p) => p.status === t).length}</span></button>`).join("")}</div></div>
            <div class="table-wrap"><table class="table">
              <thead><tr><th>Invoice</th><th>Business</th><th>Plan</th><th>Method</th><th>Date</th><th class="t-right">Amount</th><th>Status</th><th class="t-actions"></th></tr></thead>
              <tbody>${list.map((p) => { const u = userById(p.user); return `
                <tr><td class="t-title">${esc(p.invoice)}</td><td>${esc(u ? u.business : "Deleted user")}</td><td>${planTag(p.plan)} <span class="muted small">${p.billing === "yearly" ? "Yearly" : "Monthly"}</span></td>
                <td>${esc(p.method)}</td><td class="muted">${day(p.date)}</td><td class="t-right" style="font-weight:600;color:var(--ink)">${taka(p.amount)}</td><td><span class="tag dot ${PAY_COLOR[p.status]}">${esc(p.status)}</span></td>
                <td class="t-actions">${p.status === "Paid" ? "" : `<button class="btn btn-sm" data-action="mark-paid" data-id="${p.id}">Mark paid</button>`}</td></tr>`; }).join("") || `<tr><td colspan="8" class="table-empty">No invoices.</td></tr>`}</tbody>
            </table></div>
            <div class="card-foot muted small">Invoices show here once bKash, Nagad or card payments are connected.</div>
          </div>
        </div>`;
      },
    },

    plans: {
      title: "Plans & pricing",
      render: () => `${head("Plans & pricing", "Change plan prices and limits. Leave a limit empty for Unlimited.")}
        <form id="plans-form">
          <div class="gallery" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">${Object.entries(db.plans).map(([id, p]) => `
            <div class="card"><div class="card-head"><span class="card-title">${esc(p.name)}</span>${planTag(id)}</div><div class="card-body">
              <div class="field"><label>${p.oneTime ? "Price, one payment (৳)" : "Price per month (৳)"}</label><input class="input" name="${id}_price" type="number" min="0" value="${p.price}"></div>
              ${p.oneTime ? `<ul class="cw-plan-incl">${["Website designed by the team", "Free domain", "3 months free hosting", "1 year free support", "Unlimited free revisions", "Unlimited pages, products & staff"].map((t) => `<li>${icon("check")}${t}</li>`).join("")}</ul>
                <p class="muted small" style="margin:10px 0 6px">Put a customer on this plan from <b>Users → Edit details</b>. Their dashboard works as usual, but the website design is locked (protected by the developer).</p>`
              : `<div class="row">
                <div class="field"><label>Pages</label><input class="input" name="${id}_pages" type="number" min="1" value="${p.pages ?? ""}" placeholder="Unlimited"></div>
                <div class="field"><label>Products</label><input class="input" name="${id}_products" type="number" min="1" value="${p.products ?? ""}" placeholder="Unlimited"></div>
              </div>`}
              <p class="muted small">${db.users.filter((u) => u.plan === id).length} users on this plan</p>
            </div></div>`).join("")}</div>
          <div class="callout" style="margin-top:18px"><span class="ico">${icon("gift")}</span><div>Every plan includes a free website and CMS access. Free stays on its shopilier.com address with no support chat; the paid plans add a custom domain, support and staff (Starter 1, Business 5, Pro unlimited). Yearly Business and Pro plans include a free custom domain.</div></div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><span class="muted small">The public Pricing page is part of the website code, so update it too when you change prices.</span><button class="btn btn-primary" type="submit">Save prices &amp; limits</button></div>
        </form>
      </div>`,
      mount: (view) => view.querySelector("#plans-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const d = new FormData(e.target);
        Object.keys(db.plans).forEach((id) => {
          const num = (k) => { const v = String(d.get(`${id}_${k}`)).trim(); return v === "" ? null : Math.max(0, Number(v)); };
          db.plans[id].price = num("price") ?? 0;
          if (db.plans[id].oneTime) return;
          db.plans[id].pages = num("pages");
          db.plans[id].products = num("products");
        });
        log("Plan prices and limits were updated");
        persist(); toast("Plans saved");
      }),
    },

    // The template builder: the same visual editor store owners use, on a template's own design.
    // Designs are saved in the database; new stores on the template start from them.
    design: {
      title: "Template builder",
      render: () => '<div class="ed-root"><p class="muted" style="padding:28px">Opening the template builder…</p></div>',
      mount: async (view) => {
        const id = new URLSearchParams(location.hash.split("?")[1] || "").get("t");
        const t = db.templates.find((x) => x.id === id);
        if (!t) { location.hash = "#/templates"; return; }
        let saved = null;
        try {
          const r = await fetch(`/master-admin/api/templates/${encodeURIComponent(t.id)}/design`);
          const data = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(data.error || "Couldn't load the saved design.");
          saved = data.design;
        } catch (err) { toast(err.message); }
        const root = view.querySelector(".ed-root");
        if (!root || !root.isConnected) return;
        root.innerHTML = "";
        // Sample products to design with: the template's own, or a few placeholders
        const samples = SiteKit.sampleProducts(t.id);
        const products = samples.length ? samples : ["Sample product", "Best seller", "New arrival", "On sale"].map((name, i) => ({
          id: "sample" + (i + 1), name, price: [1200, 1800, 950, 1500][i], compare: i === 3 ? 2000 : 0, stock: 20, status: "active", category: "", color: "#e9ebee", image: "", images: [], options: [],
        }));
        const fresh = () => {
          const site = SiteKit.applyStarter({ name: t.name, template: t.id, layout: t.layout, bg: t.bg, text: t.text, accent: t.accent, headline: t.headline, sub: t.sub, cta: t.cta,
            phone: "01700-000000", email: "hello@example.com", address: "Dhaka, Bangladesh", social: {} }, t.id);
          const pages = SiteKit.starterPages(t.id) || [["Home", ""], ["Shop", "shop"], ["About", "about"], ["Contact", "contact"]].map(([title, slug]) => ({ id: uid("pg"), title, slug, inNav: true, ...(slug ? {} : { locked: true }) }));
          return { site, pages };
        };
        const start = saved || fresh();
        const store = { site: start.site, pages: start.pages, products, published: !!saved, customized: true };
        let timer = 0, saving = Promise.resolve(), lastSaved = saved ? "Saved" : "";
        const save = (announce) => {
          clearTimeout(timer); timer = 0;
          saving = saving.then(async () => {
            const res = await fetch(`/master-admin/api/templates/${encodeURIComponent(t.id)}/design`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ site: store.site, pages: store.pages }) });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Couldn't save the template.");
            store.published = true; lastSaved = "Saved";
            if (announce) { log(`The ${t.name} template design was saved`); persist(); toast(`${t.name} saved. New stores on this template start from this design.`); }
          }).catch((err) => toast(err.message));
          return saving;
        };
        // Save a moment after each change, and right away when leaving the builder
        const flush = () => { if (timer) save(false); };
        window.addEventListener("hashchange", flush, { once: true });
        window.addEventListener("pagehide", flush, { once: true });
        SiteEditor.mount(root, {
          store, account: { plan: "pro", business: t.name, email: "" }, catalog: db.templates, icon, toast, confirm, dialog,
          touchSite: () => {}, syncPayments: () => {},
          persist: () => { lastSaved = ""; clearTimeout(timer); timer = setTimeout(() => save(false), 1200); },
          publish: () => save(true), publishLabel: () => "Save template",
          canAddPage: () => true, uploadUrl: "/master-admin/api/upload",
        });
        // A bar above the editor: which template this is, and a way back to its built-in design
        const bar = document.createElement("div");
        bar.className = "tb-bar";
        bar.innerHTML = `<a class="btn btn-sm" href="#/templates">${icon("arrowLeft")}Templates</a><b>${esc(t.name)}</b><span class="muted small">${saved ? "Editing the saved design" : "Starting from the built-in design"}</span>
          <button type="button" class="btn btn-sm" data-tb-reset${saved ? "" : " hidden"}>${icon("history")}Back to built-in design</button>`;
        root.prepend(bar);
        bar.querySelector("[data-tb-reset]").addEventListener("click", async () => {
          if (!(await confirm("Go back to the built-in design?", `The saved ${t.name} design is removed. New stores will start from the template's built-in design again.`, "Remove saved design"))) return;
          clearTimeout(timer); timer = 0;
          const r = await fetch(`/master-admin/api/templates/${encodeURIComponent(t.id)}/design`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: "{}" });
          if (!r.ok) { toast("Couldn't remove the saved design."); return; }
          log(`The ${t.name} template went back to its built-in design`); persist(); toast("Back to the built-in design");
          go();
        });
      },
    },

    // ---------- User interaction ----------
    // Leads: everyone who sent the Custom Website page's form
    leads: {
      title: "Leads",
      render: () => `<div class="page lx-page">${customBody()}</div>`,
      mount: () => { if (!fresh30("custom")) loadCustom(); },
    },

    // Sign-ins: people who tried to sign up for a plan but left before finishing
    signins: {
      title: "Sign-ins",
      render: () => `<div class="page lx-page">${signinsBody()}</div>`,
      mount: () => { if (!fresh30("leads")) loadLeads(); },
    },

    // Email automation, made for a first-time setup: a numbered checklist (Resend account, domain, API key pasted
    // right here, sender, test email), then the four automatic emails (switch + Edit with a live preview), then
    // every email sent. Data from /master-admin/api/emails; the Resend key itself never comes back to the browser.
    emails: {
      title: "Email automation",
      render: () => {
        const ready = ix.emails?.connected.ready;
        const pill = !ix.emails ? "" : ready ? `<span class="em-pill on">${icon("check")}Emails are on</span>` : `<span class="em-pill off">${icon("clock")}Not set up yet</span>`;
        const intro = head("Email automation", "Emails that go out by themselves, like a welcome email after sign-up or an alert when someone signs in.", pill);
        if (!ix.emails) return `${intro}${loadingCard("Loading email automation…")}</div>`;
        return `${intro}${emailSetup()}${emailAutos()}${emailLog()}</div>`;
      },
      mount: () => { if (!fresh30("emails")) loadEmails(); },
    },

    activity: {
      title: "Activity",
      render: () => `${head("Activity", "Everything that happened across Shopilier, newest first.")}
        <div class="card"><div class="card-body" style="padding-top:4px;padding-bottom:4px"><ul class="feed">${db.activity.map((a) => `<li><span class="fdot"></span><span>${esc(a.text)}</span><time>${day(a.date)}</time></li>`).join("") || '<li class="muted">Nothing yet.</li>'}</ul></div></div>
      </div>`,
    },

  };

  // ---------- Users: changes saved to the database ----------
  const apiUser = async (method, id, body) => {
    const res = await fetch(`/master-admin/api/users/${encodeURIComponent(id)}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Couldn't save. Check your connection.");
    return data;
  };
  // The ⋯ menu on a user's row: a small menu by the button (kept on the page, so the table doesn't clip it)
  // Used by Users, Leads and Sign-ins, so destructive actions (Delete, Remove) sit behind one more click.
  const closeUserMenu = () => {
    document.querySelectorAll(".row-menu").forEach((m) => m.remove());
    document.querySelectorAll('[data-row-menu][aria-expanded="true"]').forEach((b) => b.setAttribute("aria-expanded", "false"));
  };
  const menuItem = (act, ico, title, sub, danger) => `<button type="button" role="menuitem"${danger ? ' class="danger"' : ""} data-do="${act}">${icon(ico)}<span><b>${title}</b><small>${sub}</small></span></button>`;
  const openRowMenu = (btn, html) => {
    const wasOpen = btn.getAttribute("aria-expanded") === "true";
    closeUserMenu();
    if (wasOpen) return;
    const id = btn.dataset.id;
    const m = document.createElement("div");
    m.className = "v-menu row-menu"; m.setAttribute("role", "menu");
    m.innerHTML = html;
    document.body.appendChild(m);
    const r = btn.getBoundingClientRect(), h = m.offsetHeight;
    const below = r.bottom + 6 + h < innerHeight - 8;
    m.style.cssText = `position:fixed;right:${Math.max(8, innerWidth - r.right)}px;top:${below ? r.bottom + 6 : Math.max(8, r.top - 6 - h)}px`;
    btn.setAttribute("aria-expanded", "true");
    m.addEventListener("click", (e) => {
      const it = e.target.closest("[data-do]");
      if (!it) return;
      closeUserMenu();
      actions[it.dataset.do]({ dataset: { id } });
    });
    m.querySelector("button").focus();
  };
  const menuBtn = (action, id, label) => `<button class="icon-btn row-more" data-action="${action}" data-row-menu data-id="${id}" aria-haspopup="menu" aria-expanded="false" aria-label="More actions for ${esc(label)}" title="More actions">${icon("dots")}</button>`;
  // Leads: the ⋯ menu on a Custom Website order
  const cwMenu = (btn) => {
    const r = (ix.custom || []).find((x) => x.id === btn.dataset.id);
    if (!r) return;
    openRowMenu(btn, `${menuItem("cw-edit", "edit", "Update status &amp; note", "New, contacted, paid or cancelled")}
      ${menuItem("copy-phone", "copy", "Copy mobile number", esc(r.phone))}
      ${menuItem("cw-delete", "trash", "Remove lead", "Deletes this order from the list", true)}`);
  };
  // Sign-ins: the ⋯ menu on someone who didn't finish signing up
  const leadMenu = (btn) => {
    const l = (ix.leads || []).find((x) => x.id === btn.dataset.id);
    if (!l) return;
    openRowMenu(btn, `${menuItem("lead-edit", "edit", "Update status &amp; note", "Not contacted or contacted")}
      ${menuItem("lead-remind", "send", "Send reminder email", l.reminded_at ? `Last sent ${ago(l.reminded_at)}` : "The “finish your sign-up” email")}
      ${menuItem("lead-delete", "trash", "Remove from the list", "They come back if they type again", true)}`);
  };
  const userMenu = (btn) => {
    const u = userById(btn.dataset.id);
    if (!u) return;
    openRowMenu(btn, `<button type="button" role="menuitem" data-do="open-user">${icon("edit")}<span><b>Edit details</b><small>Name, email, plan, template and free time</small></span></button>
      <button type="button" role="menuitem" data-do="acct-edit">${icon("key")}<span><b>Username &amp; password</b><small>${u.username ? "@" + esc(u.username) : "Let them sign in with a username"}</small></span></button>
      <button type="button" role="menuitem" data-do="toggle-user">${icon(u.status === "active" ? "lock" : "check")}<span><b>${u.status === "active" ? "Suspend" : "Activate"}</b><small>${u.status === "active" ? "Mark this account as suspended" : "Mark this account as active"}</small></span></button>
      <button type="button" role="menuitem" class="danger" data-do="delete-user">${icon("trash")}<span><b>Delete user</b><small>Removes the account and website</small></span></button>`);
  };
  document.addEventListener("click", (e) => { if (!e.target.closest(".row-menu, [data-row-menu]")) closeUserMenu(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeUserMenu(); });
  window.addEventListener("hashchange", closeUserMenu);
  document.addEventListener("scroll", closeUserMenu, true);

  // ---------- Settings (a popup from the sidebar) ----------
  // Shopilier's website details, the admin team and payment details, saved in the database (/master-admin/api/settings)
  const ROLES = [["owner", "Owner"], ["admin", "Admin"], ["support", "Support"], ["finance", "Finance"]];
  const openSettings = async (tab = "website") => {
    let s;
    try {
      const res = await fetch("/master-admin/api/settings");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't load settings.");
      s = data.settings;
    } catch (err) { toast(err.message); return; }
    const staff = s.staff.map((x) => ({ ...x }));
    const v = (x) => esc(x ?? "");
    const field = (name, label, val, o = {}) => `<div class="field"><label for="st-${name}">${label}</label><input class="input" id="st-${name}" name="${name}" value="${v(val)}"${o.type ? ` type="${o.type}"` : ""} placeholder="${v(o.ph)}"${o.max ? ` maxlength="${o.max}"` : ""}></div>`;
    const sw = (name, label, hint, on) => `<div class="set-row"><span>${label}<small>${hint}</small></span><label class="switch"><input type="checkbox" name="${name}" ${on ? "checked" : ""} aria-label="${label}"><i></i></label></div>`;
    const pay = (k, label) => { const m = s.payments[k]; return `<div class="st-pay">
        <div class="set-row"><span><b>${label}</b><small>Customers can pay their plan with ${label}</small></span><label class="switch"><input type="checkbox" name="pay_${k}_on" ${m.on ? "checked" : ""} aria-label="Accept ${label}"><i></i></label></div>
        <div class="row">${field(`pay_${k}_number`, `${label} number`, m.number, { ph: "01XXX-XXXXXX", max: 30 })}
          <div class="field"><label for="st-pay_${k}_type">Account type</label><select class="select" id="st-pay_${k}_type" name="pay_${k}_type">${[["merchant", "Merchant"], ["personal", "Personal"], ["agent", "Agent"]].map(([x, l]) => `<option value="${x}"${m.type === x ? " selected" : ""}>${l}</option>`).join("")}</select></div></div></div>`; };
    const staffRows = () => staff.length ? staff.map((x, i) => `<div class="st-staff">
        <span class="st-ava">${esc((x.name || "?").slice(0, 1).toUpperCase())}</span>
        <span class="st-who"><b>${esc(x.name)}</b><small>${esc(x.email)}</small></span>
        <select class="select" data-staff-role="${i}" aria-label="Role of ${esc(x.name)}">${ROLES.map(([r, l]) => `<option value="${r}"${x.role === r ? " selected" : ""}>${l}</option>`).join("")}</select>
        <button type="button" class="icon-btn danger" data-staff-rm="${i}" aria-label="Remove ${esc(x.name)}" title="Remove">${icon("trash")}</button></div>`).join("")
      : '<p class="muted small" style="padding:6px 0">No team members yet. Add the people who help run Shopilier.</p>';
    const TABS = [["website", "Website", "globe"], ["staff", "Staff", "customers"], ["payments", "Payments", "money"], ["advanced", "Advanced", "settings"]];
    const d = dialog({
      title: "Settings", size: "lg", submit: "Save settings",
      body: `<div class="st-tabs" role="tablist">${TABS.map(([k, l, ic]) => `<button type="button" role="tab" data-st-tab="${k}" class="${k === tab ? "on" : ""}" aria-selected="${k === tab}">${icon(ic)}${l}</button>`).join("")}</div>
        <div class="st-panel" data-st-panel="website"${tab === "website" ? "" : " hidden"}>
          <p class="st-intro">Shopilier's details. The contact and social links show on the website's footer and Contact page.</p>
          <div class="row">${field("company", "Company name", s.company, { max: 80 })}${field("supportEmail", "Support email", s.supportEmail, { type: "email" })}</div>
          <div class="row">${field("supportPhone", "Support phone", s.supportPhone, { ph: "01XXX-XXXXXX" })}${field("whatsapp", "WhatsApp", s.whatsapp, { ph: "01XXX-XXXXXX" })}</div>
          ${field("address", "Address", s.address, { max: 200 })}
          <h4 class="st-sub">Social links</h4>
          <div class="row">${field("facebook", "Facebook", s.social.facebook, { type: "url", ph: "https://facebook.com/…" })}${field("youtube", "YouTube", s.social.youtube, { type: "url", ph: "https://youtube.com/@…" })}</div>
          <div class="row">${field("tiktok", "TikTok", s.social.tiktok, { type: "url", ph: "https://tiktok.com/@…" })}${field("instagram", "Instagram", s.social.instagram, { type: "url", ph: "https://instagram.com/…" })}</div>
          <h4 class="st-sub">Platform</h4>
          ${sw("signups", "Allow new sign-ups", "Turn off to pause new accounts. Existing users still sign in.", s.signups)}
          ${sw("maintenance", "Maintenance notice", "Shows a message at the top of every store dashboard.", s.maintenance)}
          ${field("maintenanceText", "Notice text", s.maintenanceText, { max: 200 })}
        </div>
        <div class="st-panel" data-st-panel="staff"${tab === "staff" ? "" : " hidden"}>
          <p class="st-intro">The people who run Shopilier with you. Also add each email to Cloudflare Access for <b>/master-admin*</b>, which is what lets them open this dashboard.</p>
          <div class="st-staff-list" data-staff-list>${staffRows()}</div>
          <div class="st-staff-add"><input class="input" data-new="name" placeholder="Name" maxlength="80" aria-label="New member's name"><input class="input" data-new="email" type="email" placeholder="email@example.com" aria-label="New member's email">
            <select class="select" data-new="role" aria-label="New member's role">${ROLES.map(([r, l]) => `<option value="${r}"${r === "support" ? " selected" : ""}>${l}</option>`).join("")}</select>
            <button type="button" class="btn" data-staff-add>${icon("plus")}Add</button></div>
        </div>
        <div class="st-panel" data-st-panel="payments"${tab === "payments" ? "" : " hidden"}>
          <p class="st-intro">Where store owners send money for their plan. Online payment isn't connected yet, so these are the details your team gives out and checks.</p>
          ${pay("bkash", "bKash")}${pay("nagad", "Nagad")}${pay("rocket", "Rocket")}
          <div class="st-pay"><div class="set-row"><span><b>Bank transfer</b><small>Account name, number, bank and branch</small></span><label class="switch"><input type="checkbox" name="bank_on" ${s.payments.bank.on ? "checked" : ""} aria-label="Accept bank transfer"><i></i></label></div>
            <div class="field"><label for="st-bank">Bank details</label><textarea class="textarea" id="st-bank" name="bank_details" rows="3" maxlength="500" placeholder="Account name, account number, bank, branch">${v(s.payments.bank.details)}</textarea></div></div>
          <div class="row">${field("invoicePrefix", "Invoice number prefix", s.payments.invoicePrefix, { ph: "INV-", max: 10 })}${field("payNote", "Payment note", s.payments.note, { ph: "e.g. Write your store name in the reference", max: 300 })}</div>
        </div>
        <div class="st-panel" data-st-panel="advanced"${tab === "advanced" ? "" : " hidden"}>
          <div class="callout red" style="margin-bottom:14px"><span class="ico">${icon("shield")}</span><div><b>Keep this dashboard private.</b> In Cloudflare, open your <b>shopiliar</b> project → <b>Access</b> and allow only your team's emails for <b>/master-admin*</b>.</div></div>
          <div class="set-row"><span>Reset this browser's data<small>Templates, plans and payments kept in this browser go back to the start. Users and settings stay in the database.</small></span><button type="button" class="btn btn-danger" data-action-reset>Reset data</button></div>
        </div>`,
      onOpen: (form) => {
        form.classList.add("st-dialog");
        form.addEventListener("click", (e) => {
          const t = e.target.closest("[data-st-tab]");
          if (t) {
            form.querySelectorAll("[data-st-tab]").forEach((b) => { b.classList.toggle("on", b === t); b.setAttribute("aria-selected", String(b === t)); });
            form.querySelectorAll("[data-st-panel]").forEach((p) => { p.hidden = p.dataset.stPanel !== t.dataset.stTab; });
            return;
          }
          const rm = e.target.closest("[data-staff-rm]");
          if (rm) { staff.splice(Number(rm.dataset.staffRm), 1); form.querySelector("[data-staff-list]").innerHTML = staffRows(); return; }
          if (e.target.closest("[data-staff-add]")) {
            const get = (k) => form.querySelector(`[data-new="${k}"]`);
            const name = get("name").value.trim(), email = get("email").value.trim().toLowerCase();
            if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast("Enter a name and a valid email"); return; }
            if (staff.some((x) => x.email === email)) { toast("That email is already on the team"); return; }
            staff.push({ id: uid("st"), name, email, role: get("role").value });
            get("name").value = ""; get("email").value = "";
            form.querySelector("[data-staff-list]").innerHTML = staffRows(); get("name").focus();
            return;
          }
          if (e.target.closest("[data-action-reset]")) { d.close(); actions["reset-all"](); }
        });
        form.addEventListener("change", (e) => { const r = e.target.closest("[data-staff-role]"); if (r) staff[Number(r.dataset.staffRole)].role = r.value; });
        // Enter in the "add member" boxes adds the member instead of saving the whole form
        form.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.closest("[data-new]")) { e.preventDefault(); form.querySelector("[data-staff-add]").click(); } });
      },
      onSubmit: (val, close, form) => {
        const el = form.elements, num = (k) => ({ on: el[`pay_${k}_on`].checked, number: val[`pay_${k}_number`], type: val[`pay_${k}_type`] });
        const body = {
          company: val.company, supportEmail: val.supportEmail, supportPhone: val.supportPhone, whatsapp: val.whatsapp, address: val.address,
          social: { facebook: val.facebook, youtube: val.youtube, tiktok: val.tiktok, instagram: val.instagram },
          signups: el.signups.checked, maintenance: el.maintenance.checked, maintenanceText: val.maintenanceText, staff,
          payments: { bkash: num("bkash"), nagad: num("nagad"), rocket: num("rocket"), bank: { on: el.bank_on.checked, details: val.bank_details }, invoicePrefix: val.invoicePrefix, note: val.payNote },
        };
        const btn = form.querySelector("[type=submit]"); btn.disabled = true;
        fetch("/master-admin/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
          .then(async (res) => { const data = await res.json().catch(() => ({})); if (!res.ok) throw new Error(data.error || "Couldn't save settings."); return data; })
          .then(() => { log("Settings were updated"); persist(); close(); toast("Settings saved"); })
          .catch((err) => { btn.disabled = false; toast(err.message); });
        return false;
      },
    });
  };
  // Settings opens as a popup from the sidebar and the profile menu, wherever you are
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href="#/settings"]');
    if (!a) return;
    e.preventDefault();
    profileMenu.hidden = true;
    openSettings();
  });

  // ---------- Dialogs ----------
  let rerender;
  const go = () => rerender();

  const userDialog = (u) => dialog({
    title: u ? u.business : "New user",
    body: `${u ? `<p class="muted small" style="margin-bottom:12px">Joined ${day(u.joined)}${u.site ? ` · ${esc(u.site)}` : ""}${u.products == null ? "" : ` · ${u.products} products`}${u.published == null ? "" : ` · ${u.published ? "website live" : "website not published"}`}</p>` : ""}
      <div class="row"><div class="field"><label>Owner name</label><input class="input" name="name" required value="${esc(u?.name)}"></div>
      <div class="field"><label>Business name</label><input class="input" name="business" required value="${esc(u?.business)}"></div></div>
      <div class="row"><div class="field"><label>Email</label><input class="input" type="email" name="email" required value="${esc(u?.email)}"></div>
      <div class="field"><label>Phone</label><input class="input" name="phone" value="${esc(u?.phone)}"></div></div>
      ${pwField("New password", "Leave empty to keep their current password. A new one signs them out on every device.", false)}
      ${planPicker(u?.plan || "starter")}
      <div class="row" style="margin-top:14px"><div class="field"><label>Billing</label><select class="select" name="billing"><option value="monthly">Monthly</option><option value="yearly"${u?.billing === "yearly" ? " selected" : ""}>Yearly</option></select></div>
      <div class="field"><label>Status</label><select class="select" name="status"><option value="active">Active</option><option value="suspended"${u?.status === "suspended" ? " selected" : ""}>Suspended</option></select></div></div>
      <div class="field"><label>Template</label><select class="select" name="template">${db.templates.map((t) => `<option value="${t.id}"${u?.template === t.id ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select></div>
      ${freePicker(u && isFree(u) ? (lifetime(u) ? "Free for life" : `Free until ${day(u.freeUntil)}`) : "No free time")}
      <p class="ft-note">New free time starts from today.</p>`,
    submit: u ? "Save changes" : "Add user",
    onOpen: wirePw,
    onSubmit: (v) => {
      if (!u) return;
      if (v.password && v.password.length < 8) { toast("The new password needs at least 8 characters"); return false; }
      const body = { name: v.name, business: v.business, email: v.email, plan: v.plan, billing: v.billing, template: v.template };
      if (v.freeMonths !== "") body.freeMonths = Number(v.freeMonths);
      if (v.password) body.password = v.password;
      apiUser("PATCH", u.id, body).then((res) => {
        if (u.plan !== res.user.plan) log(`${u.business} moved from ${planName(u.plan)} to ${planName(res.user.plan)}`);
        if (body.freeMonths !== undefined) log(res.user.freeUntil ? `${u.business} is now ${freeText(res.user)}` : `${u.business}'s free time ended`);
        Object.assign(u, res.user, { phone: v.phone, status: v.status });
        countUses(); persist(); go();
        if (v.password) { log(`The password for ${u.business} was changed`); showLogin(u, v.password, "Password changed"); } else toast("User updated");
      }).catch((err) => toast(err.message));
    },
  });

  const templateDialog = (t) => {
    const draft = t ? { ...t } : {
      id: "", name: "", category: CATEGORIES[0], desc: "", layout: "split", bg: "#ffffff", text: "#111111", accent: "#2383e2",
      headline: "Your headline goes here", sub: "A short line that explains what this business does.", cta: "Get Started", status: "draft", uses: 0,
    };
    const preview = () => siteHTML({ ...draft, name: draft.name || "Template name", font: "modern" }, [
      { name: "Product one", price: 1200, color: draft.accent }, { name: "Product two", price: 2400, color: draft.bg === "#ffffff" ? "#e9e4da" : draft.bg }, { name: "Product three", price: 900, color: "#d9cfc4" },
    ]);
    const d = dialog({
      title: t ? `Customize ${t.name}` : "New template",
      size: "lg",
      body: `<div style="display:grid;grid-template-columns:260px 1fr;gap:18px" class="tpl-editor">
        <div>
          <div class="field"><label>Name</label><input class="input" name="name" required maxlength="40" value="${esc(draft.name)}"></div>
          <div class="field"><label>Category</label><select class="select" name="category">${CATEGORIES.map((c) => `<option${c === draft.category ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
          <div class="field"><label>Description</label><textarea class="textarea" name="desc" maxlength="160" style="min-height:60px">${esc(draft.desc)}</textarea></div>
          <div class="field"><label>Layout</label><select class="select" name="layout"><option value="split">Text + picture side by side</option><option value="center"${draft.layout === "center" ? " selected" : ""}>Centered</option><option value="bleed"${draft.layout === "bleed" ? " selected" : ""}>Full-width picture</option><option value="story"${draft.layout === "story" ? " selected" : ""}>Big headline with slides</option></select></div>
          <div class="row" style="grid-template-columns:1fr 1fr 1fr"><div class="field"><label>Background</label><input class="input" type="color" name="bg" value="${esc(draft.bg)}" style="padding:2px"></div>
          <div class="field"><label>Text</label><input class="input" type="color" name="text" value="${esc(draft.text)}" style="padding:2px"></div>
          <div class="field"><label>Accent</label><input class="input" type="color" name="accent" value="${esc(draft.accent)}" style="padding:2px"></div></div>
          <div class="field"><label>Default headline</label><input class="input" name="headline" maxlength="80" value="${esc(draft.headline)}"></div>
          <div class="field"><label>Default description</label><input class="input" name="sub" maxlength="160" value="${esc(draft.sub)}"></div>
          <div class="field"><label>Default button</label><input class="input" name="cta" maxlength="30" value="${esc(draft.cta)}"></div>
          <label class="check"><input type="checkbox" name="published" ${draft.status === "published" ? "checked" : ""}> Published (users can choose it)</label>
        </div>
        <div><div class="muted small" style="margin-bottom:6px">Live preview</div><div class="sp-frame" id="tpl-preview">${preview()}</div></div>
      </div>`,
      submit: t ? "Save template" : "Create template",
      onOpen: (form) => {
        if (window.innerWidth < 760) form.querySelector(".tpl-editor").style.gridTemplateColumns = "1fr";
        const sync = () => {
          ["name", "category", "desc", "layout", "bg", "text", "accent", "headline", "sub", "cta"].forEach((k) => { draft[k] = form.elements[k].value; });
          form.querySelector("#tpl-preview").innerHTML = preview();
        };
        form.addEventListener("input", sync);
        form.addEventListener("change", sync);
      },
      onSubmit: (v) => {
        const data = { name: v.name, category: v.category, desc: v.desc, layout: v.layout, bg: v.bg, text: v.text, accent: v.accent, headline: v.headline, sub: v.sub, cta: v.cta, status: v.published ? "published" : "draft" };
        if (t) { Object.assign(t, data); log(`Template “${t.name}” was updated`); }
        else {
          let id = v.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "template";
          while (db.templates.some((x) => x.id === id)) id += "-2";
          db.templates.unshift({ id, ...data, uses: 0, created: new Date().toISOString() });
          log(`New template “${v.name}” was created`);
        }
        persist(); go(); toast(t ? "Template saved" : "Template created");
      },
    });
    return d;
  };

  // ---------- Actions ----------
  // Support messages from real users (stored in D1, unlike the sample data above)
  let inbox = null;
  const setMsgBadge = (n) => { document.getElementById("msg-count").textContent = n || ""; };
  ShopilierInbox.unread("admin").then(setMsgBadge);
  setInterval(() => { if (location.hash !== "#/messages") ShopilierInbox.unread("admin").then(setMsgBadge); }, 60000);

  const actions = {
    "new-message": () => inbox && inbox.newMessage(),
    "user-tab": (el) => { userTab = el.dataset.tab; go(); },
    "open-user": (el) => userDialog(userById(el.dataset.id)),
    "acct-add": () => addAccount(),
    "acct-edit": (el) => { const u = userById(el.dataset.id); if (u) editLogin(u); },
    "user-menu": (el) => userMenu(el),
    "cw-menu": (el) => cwMenu(el),
    "lead-menu": (el) => leadMenu(el),
    "copy-phone": (el) => {
      const r = (ix.custom || []).find((x) => x.id === el.dataset.id);
      if (r) navigator.clipboard.writeText(r.phone).then(() => toast("Mobile number copied"), () => toast("Couldn't copy"));
    },
    "toggle-user": (el) => {
      const u = userById(el.dataset.id);
      u.status = u.status === "active" ? "suspended" : "active";
      log(`${u.business} was ${u.status === "active" ? "re-activated" : "suspended"}`);
      persist(); go(); toast(`${u.business} ${u.status === "active" ? "activated" : "suspended"}`);
    },
    // Deleting asks for the business name to be typed, then removes the account and everything in it
    "delete-user": (el) => {
      const u = userById(el.dataset.id);
      if (!u) return;
      dialog({
        title: "Delete user?", submit: "Delete user", danger: true,
        body: `<p class="muted">${esc(u.business)} (${esc(u.email)}) will be deleted with their website, products, orders, photos and messages. This can't be undone.</p>
          <div class="field" style="margin-top:14px"><label for="del-confirm">Type <b>${esc(u.business)}</b> to confirm</label>
          <input class="input" id="del-confirm" name="confirm" autocomplete="off" spellcheck="false" placeholder="${esc(u.business)}"></div>`,
        onOpen: (form) => {
          const input = form.elements.confirm, btn = form.querySelector("[type=submit]");
          const sync = () => { btn.disabled = input.value.trim() !== u.business.trim(); };
          input.addEventListener("input", sync); sync();
        },
        onSubmit: (v) => {
          if (v.confirm !== u.business.trim()) { toast("Type the business name exactly"); return false; }
          apiUser("DELETE", u.id, { confirm: v.confirm }).then(() => {
            db.users = db.users.filter((x) => x !== u);
            log(`${u.business} was deleted`); countUses(); persist(); go(); toast(`${u.business} was deleted`);
          }).catch((err) => toast(err.message));
        },
      });
    },
    "tpl-tab": (el) => { tplTab = el.dataset.tab; go(); },
    "new-template": () => templateDialog(null),
    "edit-template": (el) => templateDialog(db.templates.find((t) => t.id === el.dataset.id)),
    "toggle-template": (el) => {
      const t = db.templates.find((x) => x.id === el.dataset.id);
      t.status = t.status === "published" ? "draft" : "published";
      log(`Template “${t.name}” was ${t.status === "published" ? "published" : "unpublished"}`);
      persist(); go(); toast(`${t.name} ${t.status === "published" ? "is now available to users" : "is hidden from users"}`);
    },
    "duplicate-template": (el) => {
      const t = db.templates.find((x) => x.id === el.dataset.id);
      let id = t.id + "-copy";
      while (db.templates.some((x) => x.id === id)) id += "-2";
      const copy = { ...t, id, name: t.name + " (copy)", status: "draft", uses: 0, created: new Date().toISOString() };
      db.templates.splice(db.templates.indexOf(t) + 1, 0, copy);
      log(`Template “${t.name}” was duplicated`); persist(); go(); toast("Copy created as a draft");
    },
    "delete-template": async (el) => {
      const t = db.templates.find((x) => x.id === el.dataset.id);
      const using = db.users.filter((u) => u.template === t.id).length;
      if (db.templates.length === 1) { toast("Keep at least one template"); return; }
      if (!(await confirm("Delete template?", `“${t.name}” will be deleted.${using ? ` ${using} user${using > 1 ? "s" : ""} on it will keep their current design.` : ""}`))) return;
      db.templates = db.templates.filter((x) => x !== t);
      log(`Template “${t.name}” was deleted`); persist(); go(); toast("Template deleted");
    },
    "pay-tab": (el) => { payTab = el.dataset.tab; go(); },
    "lead-tab": (el) => { ix.leadTab = el.dataset.tab; go(); },
    "lead-remind": async (el) => {
      const l = (ix.leads || []).find((x) => x.id === el.dataset.id);
      if (!l) return;
      el.disabled = true;
      try {
        const data = await sendJson(`/master-admin/api/leads/${encodeURIComponent(l.id)}/remind`, "POST");
        Object.assign(l, data.lead); toast(`Reminder sent to ${l.email}`); go();
      } catch (err) { el.disabled = false; toast(err.message); }
    },
    "lead-edit": (el) => {
      const l = (ix.leads || []).find((x) => x.id === el.dataset.id);
      if (!l) return;
      dialog({
        title: l.name || l.email, submit: "Save",
        body: `<p class="muted small" style="margin-bottom:12px">${esc(l.email)}${l.phone ? ` · ${esc(l.phone)}` : ""} · first seen ${day(l.created_at)}</p>
          <div class="field"><label for="ld-status">Status</label><select class="select" id="ld-status" name="status">${Object.entries(LEAD_STATUS).map(([k, [lab]]) => `<option value="${k}"${l.status === k ? " selected" : ""}>${lab}</option>`).join("")}</select></div>
          <div class="field"><label for="ld-note">Note</label><textarea class="textarea" id="ld-note" name="note" rows="4" maxlength="1000" placeholder="e.g. Called on Sunday, wants to start next week">${esc(l.note || "")}</textarea></div>`,
        onSubmit: (v, close, form) => {
          const btn = form.querySelector("[type=submit]"); btn.disabled = true;
          sendJson(`/master-admin/api/leads/${encodeURIComponent(l.id)}`, "PATCH", { status: v.status, note: v.note })
            .then((data) => { Object.assign(l, data.lead); leadBadge(); close(); go(); toast("Saved"); })
            .catch((err) => { btn.disabled = false; toast(err.message); });
          return false;
        },
      });
    },
    "lead-delete": async (el) => {
      const l = (ix.leads || []).find((x) => x.id === el.dataset.id);
      if (!l || !(await confirm("Remove from the list?", `${l.email} will be removed from Sign-ins. If they type their details again, they come back.`, "Remove"))) return;
      try {
        await sendJson(`/master-admin/api/leads/${encodeURIComponent(l.id)}`, "DELETE");
        ix.leads = ix.leads.filter((x) => x !== l); leadBadge(); go(); toast("Removed");
      } catch (err) { toast(err.message); }
    },
    "cw-tab": (el) => { ix.cwTab = el.dataset.tab; go(); },
    "cw-edit": (el) => {
      const r = (ix.custom || []).find((x) => x.id === el.dataset.id);
      if (!r) return;
      dialog({
        title: r.name, submit: "Save",
        body: `<p class="muted small" style="margin-bottom:12px">${esc(r.phone)}${r.business ? ` · ${esc(r.business)}` : ""} · received ${day(r.created_at)}</p>
          ${r.details ? `<div class="cw-detail">${esc(r.details)}</div>` : ""}
          <div class="field"><label for="cw-status">Status</label><select class="select" id="cw-status" name="status">${Object.entries(CW_STATUS).map(([k, [lab]]) => `<option value="${k}"${r.status === k ? " selected" : ""}>${lab}</option>`).join("")}</select></div>
          <div class="field"><label for="cw-note">Note</label><textarea class="textarea" id="cw-note" name="note" rows="4" maxlength="1000" placeholder="e.g. Wants a dark theme, sent bKash number">${esc(r.note || "")}</textarea></div>`,
        onSubmit: (v, close, form) => {
          const btn = form.querySelector("[type=submit]"); btn.disabled = true;
          sendJson(`/master-admin/api/custom-requests/${encodeURIComponent(r.id)}`, "PATCH", { status: v.status, note: v.note })
            .then((data) => {
              if (r.status !== data.request.status) log(`Custom Website: ${r.name} is now ${(CW_STATUS[data.request.status] || [data.request.status])[0]}`);
              Object.assign(r, data.request); customBadge(); persist(); close(); go(); toast("Saved");
            })
            .catch((err) => { btn.disabled = false; toast(err.message); });
          return false;
        },
      });
    },
    "cw-delete": async (el) => {
      const r = (ix.custom || []).find((x) => x.id === el.dataset.id);
      if (!r || !(await confirm("Remove this lead?", `${r.name}'s Custom Website order will be deleted. This can't be undone.`, "Remove lead"))) return;
      try {
        await sendJson(`/master-admin/api/custom-requests/${encodeURIComponent(r.id)}`, "DELETE");
        ix.custom = ix.custom.filter((x) => x !== r); customBadge(); go(); toast("Removed");
      } catch (err) { toast(err.message); }
    },
    "log-tab": (el) => { ix.logTab = el.dataset.tab; go(); },
    "email-setup-toggle": () => { ix.setupOpen = !ix.setupOpen; go(); },
    "email-connect": async (el) => {
      const input = view.querySelector("#em-key"), key = input.value.trim();
      if (!key) { toast("Paste your Resend API key first"); input.focus(); return; }
      el.disabled = true; el.textContent = "Checking…";
      try {
        ix.emails = await sendJson("/master-admin/api/emails/connect", "POST", { key }); ix.at.emails = Date.now();
        log("Resend was connected for email automation"); persist(); go(); toast("Resend connected");
      } catch (err) { toast(err.message); go(); }
    },
    "email-disconnect": async () => {
      if (!(await confirm("Disconnect Resend?", "Automatic emails stop going out until you connect a key again. Your email settings stay.", "Disconnect"))) return;
      try { ix.emails = await sendJson("/master-admin/api/emails/connect", "DELETE"); ix.at.emails = Date.now(); go(); toast("Resend disconnected"); } catch (err) { toast(err.message); }
    },
    "email-test-quick": async (el) => {
      const to = view.querySelector("#em-test-to").value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { toast("Type the email to send the test to"); return; }
      try { localStorage.setItem("shopiliar.testEmail", to); } catch { /* fine */ }
      el.disabled = true;
      try { await sendJson("/master-admin/api/emails/test", "POST", { kind: "welcome", to }); toast(`Test sent to ${to} — check your inbox`); }
      catch (err) { toast(err.message); }
      ix.at.emails = 0; loadEmails();
    },
    // The editor: subject and message on the left, the email as people will see it on the right
    "email-edit": (el) => {
      const kind = el.dataset.kind, [title, desc] = EMAIL_KINDS[kind], a = ix.emails.settings[kind];
      const VARS = kind === "signin" || kind === "password" ? ["name", "business", "plan", "email", "time", "device", "location"] : ["name", "business", "plan", "email"];
      let timer = 0, lastFocus = null;
      dialog({
        title, size: "lg", submit: "Save email",
        body: `<p class="muted small" style="margin:-4px 0 14px">${desc}</p>
          <div class="em-editor">
            <div class="em-editor-form">
              ${kind === "reminder" ? `<div class="field"><label for="ed-hours">Send after</label><select class="select" id="ed-hours" name="hours">${[1, 3, 6, 12, 24, 48, 72].map((h) => `<option value="${h}"${a.hours === h ? " selected" : ""}>${h < 24 ? `${h} hour${h > 1 ? "s" : ""}` : `${h / 24} day${h > 24 ? "s" : ""}`}</option>`).join("")}</select></div>` : ""}
              <div class="field"><label for="ed-subject">Subject</label><input class="input" id="ed-subject" name="subject" maxlength="150" value="${esc(a.subject)}"></div>
              <div class="field"><label for="ed-body">Message</label><textarea class="textarea" id="ed-body" name="body" rows="11" maxlength="3000">${esc(a.body)}</textarea></div>
              <div class="em-vars"><span class="muted small">Add details:</span>${VARS.map((v) => `<button type="button" class="em-var" data-var="${v}">{${v}}</button>`).join("")}</div>
              <button type="button" class="link-btn em-reset" data-reset>Use the original text</button>
            </div>
            <div class="em-editor-preview"><div class="em-prev-bar"><span class="muted small">Preview</span><b id="ed-prev-subject"></b></div><iframe id="ed-prev" title="Email preview" sandbox=""></iframe></div>
          </div>`,
        onOpen: (form) => {
          const subj = form.elements.subject, body = form.elements.body;
          const preview = () => {
            clearTimeout(timer);
            timer = setTimeout(async () => {
              try {
                const r = await sendJson("/master-admin/api/emails/preview", "POST", { kind, subject: subj.value, body: body.value });
                const fr = form.querySelector("#ed-prev"); if (!fr) return;
                fr.srcdoc = r.html; form.querySelector("#ed-prev-subject").textContent = r.subject;
              } catch { /* the preview waits for the next change */ }
            }, 250);
          };
          [subj, body].forEach((x) => x.addEventListener("focus", () => { lastFocus = x; }));
          form.addEventListener("input", preview);
          form.addEventListener("click", (e) => {
            const v = e.target.closest("[data-var]");
            if (v) {
              const t = lastFocus || body, s0 = t.selectionStart ?? t.value.length, s1 = t.selectionEnd ?? s0, ins = `{${v.dataset.var}}`;
              t.value = t.value.slice(0, s0) + ins + t.value.slice(s1); t.focus(); t.setSelectionRange(s0 + ins.length, s0 + ins.length); preview();
            }
            if (e.target.closest("[data-reset]")) { subj.value = DEFAULT_EMAILS[kind].subject; body.value = DEFAULT_EMAILS[kind].body; preview(); }
          });
          preview();
        },
        onSubmit: (v, close, form) => {
          const btn = form.querySelector("[type=submit]"); btn.disabled = true;
          saveEmails((st) => { Object.assign(st[kind], { subject: v.subject, body: v.body }); if (kind === "reminder") st.reminder.hours = Number(v.hours); })
            .then(() => { log(`The "${title}" email was edited`); persist(); close(); toast("Email saved"); })
            .catch((err) => { btn.disabled = false; toast(err.message); });
          return false;
        },
      });
    },
    "mark-paid": (el) => {
      const p = db.payments.find((x) => x.id === el.dataset.id);
      p.status = "Paid"; const u = userById(p.user);
      log(`Payment ${p.invoice} from ${u ? u.business : "a user"} was marked paid`); persist(); go(); toast(p.invoice + " marked paid");
    },
    "reset-all": async () => {
      if (!(await confirm("Reset all data?", "Templates, plans, payments and settings in this browser go back to the start. Users are loaded again from the database.", "Reset data"))) return;
      remove(KEY); location.reload();
    },
  };

  const view = document.getElementById("view");
  view.addEventListener("click", (e) => {
    const row = e.target.closest(".lx-row[data-open]");
    if (row && !e.target.closest("a, button, input")) { actions[row.dataset.open]({ dataset: { id: row.dataset.id } }); return; }
    const el = e.target.closest("[data-action]");
    if (!el || el.tagName === "INPUT") return;
    const fn = actions[el.dataset.action];
    if (fn) { e.preventDefault(); fn(el); }
  });
  view.addEventListener("change", (e) => {
    const tg = e.target.closest("[data-email-toggle]");
    if (tg) {
      const k = tg.dataset.emailToggle, on = tg.checked, name = EMAIL_KINDS[k][0];
      saveEmails((st) => { st[k].on = on; }).then(() => { log(`"${name}" was switched ${on ? "on" : "off"}`); persist(); toast(`${name} ${on ? "on" : "off"}`); })
        .catch((err) => { toast(err.message); go(); });
      return;
    }
    if (e.target.dataset.action === "range") { range = Number(e.target.value); go(); }
  });
  // Email automation: Save sender
  view.addEventListener("submit", (e) => {
    if (e.target.id !== "em-sender") return;
    e.preventDefault();
    const f = e.target.elements, btn = e.target.querySelector("[type=submit]");
    const fromEmail = f.fromDomain ? `${f.fromUser.value.trim().toLowerCase()}@${f.fromDomain.value}` : f.fromEmail.value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail)) { toast("Type a sender email, like hello@yourdomain.com"); return; }
    btn.disabled = true;
    saveEmails((st) => { st.fromName = f.fromName.value.trim(); st.fromEmail = fromEmail; st.replyTo = f.replyTo.value.trim(); })
      .then(() => { log("The email sender was updated"); persist(); toast("Sender saved"); })
      .catch((err) => { btn.disabled = false; toast(err.message); });
  });
  view.addEventListener("input", (e) => {
    const act = e.target.dataset.action;
    if (act !== "user-search" && act !== "lead-search" && act !== "cw-search") return;
    if (act === "user-search") userSearch = e.target.value; else if (act === "cw-search") ix.cwSearch = e.target.value; else ix.leadSearch = e.target.value;
    const pos = e.target.selectionStart;
    go();
    const again = view.querySelector(`[data-action="${act}"]`);
    again.focus(); again.setSelectionRange(pos, pos);
  });

  document.getElementById("top-search").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    userSearch = e.target.value.trim(); userTab = "All";
    if (location.hash === "#/users") go(); else location.hash = "#/users";
  });

  hydrateIcons();
  countUses();
  save(KEY, db);
  chrome();
  if (location.hash === "#/settings") { history.replaceState(null, "", "#/overview"); setTimeout(() => openSettings(), 0); }
  // Old addresses: Custom website is now Leads, Leads & sign-ins is now Sign-ins
  const legacy = { "#/custom": "#/leads", "#/people": "#/signins", "#/people?tab=signins": "#/signins" };
  const fixHash = () => { if (legacy[location.hash]) history.replaceState(null, "", legacy[location.hash]); };
  fixHash();
  window.addEventListener("hashchange", () => { if (legacy[location.hash]) { fixHash(); go(); } });
  rerender = router(routes, "overview");
  loadUsers();
  // The Sign-ins count in the sidebar (people not contacted yet)
  if (!location.hash.startsWith("#/signins")) loadLeads();
  // The Leads count in the sidebar (new Custom Website orders)
  if (!location.hash.startsWith("#/leads")) loadCustom();
};
