"use client";
// The interactive parts of the Custom Website page: the WhatsApp button (number from the master dashboard's
// Settings → Website) and the order form with its WhatsApp card. Orders go to /api/custom-website and show in the
// master dashboard (User interaction → Custom website).
import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { postJson } from "@/lib/client-api";

const WA_TEXT = "আসসালামু আলাইকুম! আমি Shopilier এর Custom Website (৳9,070) নিয়ে জানতে চাই।";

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

/** The WhatsApp button: hidden until the number is known (it's set in the master dashboard). */
export function WhatsAppButton({ className = "", label = "WhatsApp" }: { className?: string; label?: string }) {
  const num = useWhatsApp();
  if (!num) return null;
  return <a className={"btn btn-lg cw-wa " + className} href={waLink(num)} target="_blank" rel="noopener"><WaIcon />{label}</a>;
}

export function CustomContact({ price }: { price: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const wa = useWhatsApp();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form), val = (k: string) => String(f.get(k) || "").trim();
    setError("");
    if (!val("name")) { setError("আপনার নাম লিখুন।"); return; }
    if (val("phone").replace(/\D/g, "").length < 10) { setError("সঠিক মোবাইল নম্বর লিখুন (যেমন 01XXXXXXXXX)।"); return; }
    setBusy(true);
    try {
      await postJson("/api/custom-website", { name: val("name"), phone: val("phone"), business: val("business"), details: val("details"), website: val("website") });
      setDone(val("name")); form.reset();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="cw-contact">
      <span id="order" className="cw-anchor" />
      <div className="cw-form-card">
        {done ? (
          <div className="cw-done" role="status">
            <span className="cw-done-ico"><Ico><path d="M4 12.5l5 5L20 6.5" /></Ico></span>
            <h3>ধন্যবাদ, {done}!</h3>
            <p>আপনার অর্ডার আমরা পেয়েছি। আমাদের টিম খুব শিগগিরই আপনার সাথে যোগাযোগ করবে।</p>
            <div className="cw-done-acts">
              {wa && <a className="btn cw-wa" href={waLink(wa, `আসসালামু আলাইকুম! আমি ${done}, Custom Website এর অর্ডার দিয়েছি।`)} target="_blank" rel="noopener"><WaIcon />WhatsApp এ জানান</a>}
              <button type="button" className="btn btn-outline" onClick={() => setDone("")}>আরেকটি পাঠান</button>
            </div>
          </div>
        ) : (
          <form className="cw-form" onSubmit={submit} noValidate>
            <h3 className="cw-form-title">অর্ডার ফর্ম</h3>
            <p className="cw-form-intro">নাম ও মোবাইল নম্বর দিন — আমরা কল করে বিস্তারিত জেনে কাজ শুরু করব।</p>
            <div className="cw-row">
              <div className="field"><label htmlFor="cw-name">আপনার নাম</label><input id="cw-name" name="name" required autoComplete="name" maxLength={80} placeholder="যেমন: রাকিব হাসান" /></div>
              <div className="field"><label htmlFor="cw-phone">মোবাইল / WhatsApp নম্বর</label><input id="cw-phone" name="phone" required type="tel" autoComplete="tel" inputMode="tel" maxLength={30} placeholder="01XXXXXXXXX" /></div>
            </div>
            <div className="field"><label htmlFor="cw-business">ব্যবসার নাম<span className="cw-opt"> (ঐচ্ছিক)</span></label><input id="cw-business" name="business" maxLength={80} autoComplete="organization" placeholder="যেমন: Dhaka Threads" /></div>
            <div className="field"><label htmlFor="cw-details">কেমন ওয়েবসাইট চান?<span className="cw-opt"> (ঐচ্ছিক)</span></label>
              <textarea id="cw-details" name="details" rows={3} maxLength={2000} placeholder="কী বিক্রি করেন, কোন রঙ বা কোন ওয়েবসাইট ভালো লাগে…" /></div>
            {/* Left empty by people; bots fill it in */}
            <div className="cw-hp" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
            {error && <p className="cw-error" role="alert">{error}</p>}
            <button className="btn btn-dark btn-block btn-lg" type="submit" disabled={busy}>{busy ? "পাঠানো হচ্ছে…" : `অর্ডার করুন — ৳${price}`}</button>
            <p className="cw-note">এখন কোনো পেমেন্ট লাগবে না — কথা বলে নিশ্চিত হওয়ার পর পেমেন্ট।</p>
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
