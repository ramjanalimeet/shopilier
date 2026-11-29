"use client";
// The interactive parts of the Custom Website page: the WhatsApp button (number from the master dashboard's
// Settings → Website), "এই রকম চাই" on the samples, and the order form / call booking with its WhatsApp card.
// Orders and bookings go to /api/custom-website and show in the master dashboard (User interaction → Custom website).
import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { postJson } from "@/lib/client-api";

const WA_TEXT = "আসসালামু আলাইকুম! আমি Shopilier এর Custom Website (৳9,070) নিয়ে জানতে চাই।";
const TIMES: Record<string, string> = { "10:00": "সকাল ১০টা", "11:00": "সকাল ১১টা", "12:00": "দুপুর ১২টা", "15:00": "বিকেল ৩টা", "16:00": "বিকেল ৪টা", "17:00": "বিকেল ৫টা", "20:00": "রাত ৮টা", "21:00": "রাত ৯টা" };
const TYPES: [string, string][] = [["ecommerce", "ই-কমার্স / অনলাইন শপ"], ["business", "ব্যবসা / কোম্পানি ওয়েবসাইট"], ["landing", "ল্যান্ডিং পেজ (এক প্রোডাক্ট)"], ["portfolio", "পোর্টফোলিও / ব্যক্তিগত"], ["other", "অন্য কিছু"]];
const VIA: [string, string][] = [["whatsapp", "WhatsApp কল"], ["phone", "ফোন কল"], ["meet", "Google Meet"]];

const WaIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.5 14.4c-.3-.1-1.8-.9-2-1s-.5-.1-.7.1-.8 1-.9 1.2-.3.2-.6.1a8.2 8.2 0 0 1-4.1-3.6c-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6a1.1 1.1 0 0 0-.8.4 3.4 3.4 0 0 0-1 2.5 5.9 5.9 0 0 0 1.2 3.1 13.5 13.5 0 0 0 5.2 4.6c1.9.8 2.7.9 3.6.7a3.1 3.1 0 0 0 2-1.4 2.5 2.5 0 0 0 .2-1.4c-.1-.2-.3-.3-.6-.4zM12 21.8a9.8 9.8 0 0 1-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.8 9.8 0 1 1 12 21.8zM12 0a12 12 0 0 0-10.3 18.1L0 24l6.1-1.6A12 12 0 1 0 12 0z" /></svg>;
const Ico = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;

// Shopilier's WhatsApp number, as wa.me wants it, from the master dashboard's settings (one request per page)
let waPromise: Promise<string> | null = null;
const loadWa = () => (waPromise ||= fetch("/api/platform").then((r) => (r.ok ? r.json() : {})).then((p: { whatsapp?: string }) => {
  let d = String(p.whatsapp || "").replace(/\D/g, "");
  if (d.startsWith("0")) d = "88" + d;
  return d.length >= 10 ? d : "";
}).catch(() => ""));
const waLink = (num: string, text = WA_TEXT) => `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
function useWhatsApp() {
  const [num, setNum] = useState("");
  useEffect(() => { let on = true; loadWa().then((n) => { if (on) setNum(n); }); return () => { on = false; }; }, []);
  return num;
}

/** "WhatsApp এ কথা বলুন": hidden until the number is known (it's set in the master dashboard). */
export function WhatsAppButton({ className = "", label = "WhatsApp" }: { className?: string; label?: string }) {
  const num = useWhatsApp();
  if (!num) return null;
  return <a className={"btn btn-lg cw-wa " + className} href={waLink(num)} target="_blank" rel="noopener"><WaIcon />{label}</a>;
}

/** On a sample website: picks it as the reference in the order form and scrolls there. */
export function PickDesign({ name }: { name: string }) {
  return (
    <button type="button" className="cw-pick" onClick={() => {
      window.dispatchEvent(new CustomEvent("cw-pick", { detail: name }));
      document.getElementById("order")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }}>এই রকম চাই</button>
  );
}

type Slots = { today: string; days: number; slots: string[]; taken: string[] };
type Done = { kind: "order" | "booking"; name: string; when?: string };

const addDays = (date: string, n: number) => new Date(Date.parse(date + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const dayLabel = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d + "T00:00:00Z").toLocaleDateString("bn-BD", { timeZone: "UTC", ...o });
// The hour in Bangladesh now, to grey out today's times that have passed
const dhakaHour = () => new Date(Date.now() + 6 * 3600e3).getUTCHours();

export function CustomContact({ price }: { price: string }) {
  const [tab, setTab] = useState<"order" | "booking">("order");
  const [reference, setReference] = useState("");
  const [slots, setSlots] = useState<Slots | null>(null);
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [via, setVia] = useState("whatsapp");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const wa = useWhatsApp();

  const loadSlots = useCallback(() => fetch("/api/custom-website").then((r) => (r.ok ? (r.json() as Promise<Slots>) : null)).then((s: Slots | null) => { if (s) setSlots(s); }).catch(() => {}), []);
  useEffect(() => { loadSlots(); }, [loadSlots]);

  // #order and #book (the page's buttons) open the matching tab, even when clicked twice
  useEffect(() => {
    const fromHash = () => { if (location.hash === "#book") setTab("booking"); else if (location.hash === "#order") setTab("order"); };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.('a[href="#book"], a[href="#order"]');
      if (a) { setTab(a.getAttribute("href") === "#book" ? "booking" : "order"); setDone(null); }
    };
    const onPick = (e: Event) => { setReference(String((e as CustomEvent).detail || "")); setTab("order"); setDone(null); };
    fromHash();
    addEventListener("hashchange", fromHash);
    document.addEventListener("click", onClick);
    addEventListener("cw-pick", onPick);
    return () => { removeEventListener("hashchange", fromHash); document.removeEventListener("click", onClick); removeEventListener("cw-pick", onPick); };
  }, []);

  // The days a call can be booked: from today, Fridays off
  const days = useMemo(() => {
    if (!slots) return [];
    const list: string[] = [];
    for (let i = 0; i <= slots.days && list.length < 14; i++) {
      const d = addDays(slots.today, i);
      if (new Date(d + "T00:00:00Z").getUTCDay() !== 5) list.push(d);
    }
    return list;
  }, [slots]);
  const timeOpen = (d: string, t: string) => !!slots && !slots.taken.includes(`${d} ${t}`) && !(d === slots.today && Number(t.slice(0, 2)) <= dhakaHour());
  const dayOpen = (d: string) => !!slots && slots.slots.some((t) => timeOpen(d, t));
  useEffect(() => { if (!day && days.length) setDay(days.find(dayOpen) || days[0]); }, [days]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (time && day && !timeOpen(day, time)) setTime(""); }, [day, slots]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), val = (k: string) => String(f.get(k) || "").trim();
    setError("");
    if (!val("name")) { setError("আপনার নাম লিখুন।"); return; }
    if (val("phone").replace(/\D/g, "").length < 10) { setError("সঠিক মোবাইল নম্বর লিখুন (যেমন 01XXXXXXXXX)।"); return; }
    if (tab === "booking" && (!day || !time)) { setError("কলের জন্য একটি দিন ও সময় বেছে নিন।"); return; }
    setBusy(true);
    try {
      await postJson("/api/custom-website", {
        kind: tab, name: val("name"), phone: val("phone"), email: val("email"), business: val("business"), websiteType: val("websiteType"),
        reference: val("reference"), details: val("details"), website: val("website"), date: day, time, callVia: via,
      });
      setDone({ kind: tab, name: val("name"), when: tab === "booking" ? `${dayLabel(day, { weekday: "long", day: "numeric", month: "long" })}, ${TIMES[time] || time}` : undefined });
      setReference(""); setTime("");
      if (tab === "booking") loadSlots();
    } catch (err) {
      setError((err as Error).message);
      if (tab === "booking") loadSlots();
    } finally { setBusy(false); }
  };

  const field = (name: string, label: string, props: Record<string, unknown> = {}, opt = false) => (
    <div className="field"><label htmlFor={`cw-${tab}-${name}`}>{label}{opt && <span className="cw-opt"> (ঐচ্ছিক)</span>}</label><input id={`cw-${tab}-${name}`} name={name} {...props} /></div>
  );

  return (
    <div className="cw-contact">
      <span id="order" className="cw-anchor" /><span id="book" className="cw-anchor" />
      <div className="cw-form-card">
        <div className="cw-tabs" role="tablist" aria-label="কীভাবে শুরু করবেন">
          <button type="button" role="tab" aria-selected={tab === "order"} className={tab === "order" ? "on" : undefined} onClick={() => { setTab("order"); setDone(null); setError(""); }}>
            <Ico><path d="M6 2h9l5 5v15H6z" /><path d="M14 2v6h6M9 13h8M9 17h5" /></Ico>অর্ডার ফর্ম</button>
          <button type="button" role="tab" aria-selected={tab === "booking"} className={tab === "booking" ? "on" : undefined} onClick={() => { setTab("booking"); setDone(null); setError(""); }}>
            <Ico><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></Ico>ফ্রি কল বুক করুন</button>
        </div>

        {done ? (
          <div className="cw-done" role="status">
            <span className="cw-done-ico"><Ico><path d="M4 12.5l5 5L20 6.5" /></Ico></span>
            <h3>ধন্যবাদ, {done.name}!</h3>
            {done.kind === "booking"
              ? <p>আপনার কল বুক হয়েছে: <b>{done.when}</b>। নির্ধারিত সময়ে আমাদের টিম আপনাকে কল করবে।</p>
              : <p>আপনার অর্ডার আমরা পেয়েছি। আমাদের টিম খুব শিগগিরই আপনার সাথে যোগাযোগ করবে।</p>}
            <div className="cw-done-acts">
              {wa && <a className="btn cw-wa" href={waLink(wa, done.kind === "booking" ? `আসসালামু আলাইকুম! আমি ${done.name}, Custom Website এর জন্য কল বুক করেছি (${done.when})।` : `আসসালামু আলাইকুম! আমি ${done.name}, Custom Website এর অর্ডার দিয়েছি।`)} target="_blank" rel="noopener"><WaIcon />WhatsApp এ জানান</a>}
              <button type="button" className="btn btn-outline" onClick={() => setDone(null)}>আরেকটি পাঠান</button>
            </div>
          </div>
        ) : (
          <form className="cw-form" onSubmit={submit} noValidate key={tab}>
            <p className="cw-form-intro">{tab === "order"
              ? <>আপনার তথ্য দিন — আমরা কল করে বিস্তারিত জেনে কাজ শুরু করব। মোট খরচ <b>৳{price}</b>, এককালীন।</>
              : <>১৫–২০ মিনিটের একটি ফ্রি কলে আপনার ব্যবসা ও পছন্দ নিয়ে কথা বলব। কোনো চার্জ নেই, কোনো বাধ্যবাধকতা নেই।</>}</p>
            <div className="cw-row">
              {field("name", "আপনার নাম", { required: true, autoComplete: "name", maxLength: 80, placeholder: "যেমন: রাকিব হাসান" })}
              {field("phone", "মোবাইল / WhatsApp নম্বর", { required: true, type: "tel", autoComplete: "tel", inputMode: "tel", maxLength: 30, placeholder: "01XXXXXXXXX" })}
            </div>
            <div className="cw-row">
              {field("business", "ব্যবসার নাম", { maxLength: 80, placeholder: "যেমন: Dhaka Threads", autoComplete: "organization" }, true)}
              {field("email", "ইমেইল", { type: "email", autoComplete: "email", maxLength: 254, placeholder: "you@example.com" }, true)}
            </div>

            {tab === "order" ? (
              <>
                <div className="cw-row">
                  <div className="field"><label htmlFor="cw-type">কী ধরনের ওয়েবসাইট?</label>
                    <select id="cw-type" name="websiteType" defaultValue="ecommerce">{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
                  <div className="field"><label htmlFor="cw-ref">পছন্দের ডিজাইন<span className="cw-opt"> (ঐচ্ছিক)</span></label>
                    <input id="cw-ref" name="reference" maxLength={80} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="স্যাম্পল থেকে বেছে নিন বা লিংক দিন" /></div>
                </div>
                <div className="field"><label htmlFor="cw-details">আপনার ওয়েবসাইট সম্পর্কে বলুন<span className="cw-opt"> (ঐচ্ছিক)</span></label>
                  <textarea id="cw-details" name="details" rows={4} maxLength={2000} placeholder="কী বিক্রি করেন, কোন রঙ পছন্দ, কোন ওয়েবসাইট ভালো লাগে…" /></div>
              </>
            ) : (
              <>
                <div className="field"><span className="cw-label">কীভাবে কথা বলবেন?</span>
                  <div className="cw-chipset" role="radiogroup" aria-label="কীভাবে কথা বলবেন">
                    {VIA.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={via === v} className={"cw-chip" + (via === v ? " on" : "")} onClick={() => setVia(v)}>{l}</button>)}
                  </div></div>
                <div className="field"><span className="cw-label">দিন বেছে নিন</span>
                  {!slots ? <div className="cw-slots-loading">সময়সূচি লোড হচ্ছে…</div> : (
                    <div className="cw-days" role="radiogroup" aria-label="দিন">
                      {days.map((d) => {
                        const open = dayOpen(d);
                        return (
                          <button key={d} type="button" role="radio" aria-checked={day === d} disabled={!open} className={"cw-day" + (day === d ? " on" : "")} onClick={() => setDay(d)}>
                            <small>{d === slots.today ? "আজ" : dayLabel(d, { weekday: "short" })}</small><b>{dayLabel(d, { day: "numeric" })}</b><small>{dayLabel(d, { month: "short" })}</small>
                          </button>
                        );
                      })}
                    </div>
                  )}</div>
                {slots && day && (
                  <div className="field"><span className="cw-label">সময় বেছে নিন <span className="cw-opt">(বাংলাদেশ সময়)</span></span>
                    <div className="cw-times" role="radiogroup" aria-label="সময়">
                      {slots.slots.map((t) => {
                        const open = timeOpen(day, t);
                        return <button key={t} type="button" role="radio" aria-checked={time === t} disabled={!open} className={"cw-time" + (time === t ? " on" : "")} onClick={() => setTime(t)} title={open ? undefined : "এই সময়টি খালি নেই"}>{TIMES[t] || t}</button>;
                      })}
                    </div></div>
                )}
                <div className="field"><label htmlFor="cw-topic">কী নিয়ে কথা বলতে চান?<span className="cw-opt"> (ঐচ্ছিক)</span></label>
                  <textarea id="cw-topic" name="details" rows={3} maxLength={2000} placeholder="যেমন: আমার কাপড়ের ব্যবসার জন্য ওয়েবসাইট চাই" /></div>
              </>
            )}
            {/* Left empty by people; bots fill it in */}
            <div className="cw-hp" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
            {error && <p className="cw-error" role="alert">{error}</p>}
            <button className="btn btn-dark btn-block btn-lg" type="submit" disabled={busy}>
              {busy ? "পাঠানো হচ্ছে…" : tab === "order" ? `অর্ডার করুন — ৳${price}` : time && day ? `কল বুক করুন — ${dayLabel(day, { day: "numeric", month: "short" })}, ${TIMES[time]}` : "কল বুক করুন"}
            </button>
            <p className="cw-note">{tab === "order" ? "এখন কোনো পেমেন্ট লাগবে না — কথা বলে নিশ্চিত হওয়ার পর পেমেন্ট।" : "বুক করার পর আপনার নম্বরে আমরা নিশ্চিত করে জানাব।"}</p>
          </form>
        )}
      </div>

      <aside className="cw-side">
        <div className="cw-wa-card">
          <span className="cw-wa-card-ico"><WaIcon /></span>
          <h3>WhatsApp এ সরাসরি কথা বলুন</h3>
          <p>প্রশ্ন আছে? ছবি বা পছন্দের ওয়েবসাইটের লিংক পাঠান — আমরা দ্রুত উত্তর দিই।</p>
          {wa ? <a className="btn btn-light btn-block" href={waLink(wa)} target="_blank" rel="noopener"><WaIcon />মেসেজ পাঠান</a>
            : <a className="btn btn-light btn-block" href="/contact">যোগাযোগ করুন</a>}
        </div>
        <div className="cw-sum">
          <div className="cw-sum-top"><span>Custom Website</span><b><span className="tk">৳</span>{price}</b></div>
          <ul>{["ফ্রি ডোমেইন", "৩ মাস ফ্রি হোস্টিং", "১ বছর ফ্রি সাপোর্ট", "আনলিমিটেড ফ্রি রিভিশন", "Shopilier ড্যাশবোর্ড"].map((t) => <li key={t}><Ico><path d="M4 12.5l5 5L20 6.5" /></Ico>{t}</li>)}</ul>
        </div>
      </aside>
    </div>
  );
}
