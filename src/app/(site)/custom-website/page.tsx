import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/custom.css";
import SiteFooter from "@/components/site/SiteFooter";
import { CustomContact, PickDesign, WhatsAppButton } from "@/components/site/CustomWebsite";
import { CUSTOM_WEBSITE } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Custom Website — Shopilier",
  description: "A website designed for your brand by the Shopilier team for ৳9,070: free domain, 3 months free hosting, 1 year free support and unlimited free revisions, with the Shopilier dashboard to run your store.",
};

const I = ({ d }: { d: ReactNode }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const Check = () => <I d={<path d="M4 12.5l5 5L20 6.5" />} />;
const ICONS = {
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
  server: <><rect x="3" y="4" width="18" height="7" rx="2" /><rect x="3" y="13" width="18" height="7" rx="2" /><path d="M7 7.5h.01M7 16.5h.01" /></>,
  support: <><path d="M4 13v-1a8 8 0 0 1 16 0v1" /><rect x="3" y="13" width="4" height="6" rx="1.5" /><rect x="17" y="13" width="4" height="6" rx="1.5" /><path d="M19 19c0 1.5-2 2.5-5 2.5" /></>,
  refresh: <><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5M3 21v-5h5" /></>,
  shield: <><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" /><path d="M9 12l2 2 4-4" /></>,
  phone: <><rect x="7" y="2" width="10" height="20" rx="2.5" /><path d="M11 18h2" /></>,
  bolt: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>,
  cart: <><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /><path d="M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.6L21 7H6" /></>,
  layout: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 21V9" /></>,
  brush: <><path d="M14 4l6 6-8.5 8.5a3 3 0 0 1-2.1.9H6v-3.4a3 3 0 0 1 .9-2.1z" /><path d="M12 6l6 6" /></>,
  chart: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
};

const PERKS: [keyof typeof ICONS, string, string][] = [
  ["globe", "ফ্রি ডোমেইন", "আপনার ব্র্যান্ডের নামে নিজস্ব ডোমেইন — www.yourbrand.com — কোনো আলাদা খরচ ছাড়াই।"],
  ["server", "৩ মাস ফ্রি হোস্টিং", "দ্রুত ও নিরাপদ সার্ভারে আপনার ওয়েবসাইট প্রথম ৩ মাস একদম ফ্রি চলবে।"],
  ["support", "১ বছর ফ্রি সাপোর্ট", "যেকোনো সমস্যা বা প্রশ্নে পুরো এক বছর আমাদের টিম আপনার পাশে আছে।"],
  ["refresh", "আনলিমিটেড ফ্রি রিভিশন", "ডিজাইন মনের মতো না হওয়া পর্যন্ত যতবার খুশি পরিবর্তন — কোনো বাড়তি চার্জ নেই।"],
];
const EXTRAS: [keyof typeof ICONS, string][] = [
  ["brush", "আপনার ব্র্যান্ডের রঙ, লোগো ও স্টাইলে ইউনিক ডিজাইন"], ["phone", "মোবাইল, ট্যাবলেট ও কম্পিউটারে সুন্দর দেখায়"],
  ["bolt", "দ্রুত লোড হয়, কাস্টমার অপেক্ষা করে না"], ["search", "গুগলে খুঁজে পাওয়ার জন্য বেসিক SEO সেটআপ"],
  ["cart", "অর্ডার, ক্যাশ অন ডেলিভারি, বিকাশ ও নগদ চেকআউট"], ["chart", "অর্ডার ও বিক্রির হিসাব রাখার পূর্ণ ড্যাশবোর্ড"],
];
const YOU = ["অর্ডার ও কাস্টমার", "প্রোডাক্ট ও স্টক", "ক্যাটাগরি ও ডিসকাউন্ট", "শিপিং ও কুরিয়ার", "অ্যানালিটিক্স ও মার্কেটিং"];
const DEV = ["ওয়েবসাইটের ডিজাইন ও লেআউট", "পেজ, মেনু ও সেকশন", "রঙ, ফন্ট ও ছবি", "আপনার চাওয়া যেকোনো পরিবর্তন", "নিরাপত্তা ও আপডেট"];

type Sample = { id: string; name: string; brand: string; folder: string; accent: string; headline: string; cta: string; products: string[] };
const SAMPLES: Sample[] = [
  { id: "luxe-store", name: "ফ্যাশন ও পোশাক", brand: "Shotiq", folder: "fashion", accent: "#0b5b35", headline: "আপনার স্টাইলের সাথে আপনার গল্প", cta: "কেনাকাটা করুন", products: ["p-oversized", "p-urban-graphic", "p-premium-cotton"] },
  { id: "saas-landing", name: "ইলেকট্রনিক্স ও গ্যাজেট", brand: "GadgetBari", folder: "electronics", accent: "#2f5bea", headline: "প্রতিদিনের জীবনে স্মার্ট গ্যাজেট", cta: "এখনই কিনুন", products: ["p-headphones", "p-watch", "p-phone"] },
  { id: "mia-personal", name: "বিউটি ও কসমেটিকস", brand: "Glow", folder: "beauty", accent: "#c25b6e", headline: "আপনার ত্বকের যত্নে প্রকৃতির ছোঁয়া", cta: "এখনই কিনুন", products: ["p-serum", "p-cream", "p-lip"] },
  { id: "bistro-restaurant", name: "গ্রোসারি ও খাবার", brand: "Fresh Bazar", folder: "grocery", accent: "#1f8a3b", headline: "তাজা বাজার, আপনার দরজায়", cta: "বাজার শুরু করুন", products: ["p-mango", "p-rice", "p-milk"] },
  { id: "growify-agency", name: "হোম ও ফার্নিচার", brand: "Lume Home", folder: "home", accent: "#8a5a35", headline: "আপনার ঘর, আপনার গল্প", cta: "কালেকশন দেখুন", products: ["p-velvet-sofa", "p-lamp", "p-accent-chair"] },
  { id: "nova-portfolio", name: "জুয়েলারি ও এক্সেসরিজ", brand: "Rupkotha", folder: "jewelry", accent: "#a8823b", headline: "প্রতিটি মুহূর্ত হোক স্মরণীয়", cta: "কালেকশন দেখুন", products: ["p-diamond-ring", "p-pearl", "p-heart"] },
];
const STEPS: [string, string][] = [
  ["কল বুক বা অর্ডার করুন", "ফর্ম পূরণ করুন, কল বুক করুন বা WhatsApp এ মেসেজ দিন — আমরা আপনার ব্যবসা ও পছন্দ বুঝে নেব।"],
  ["ডিজাইন তৈরি", "আমাদের ডেভেলপার আপনার ব্র্যান্ডের জন্য নিজস্ব ডিজাইন বানাবে এবং আপনাকে দেখাবে।"],
  ["আনলিমিটেড রিভিশন", "যা বদলাতে চান বলুন — মনের মতো না হওয়া পর্যন্ত আমরা ফ্রিতে ঠিক করে দেব।"],
  ["লাইভ ও ড্যাশবোর্ড", "ডোমেইনে ওয়েবসাইট লাইভ হবে, আর আপনি ড্যাশবোর্ড থেকে অর্ডার ও প্রোডাক্ট চালাবেন।"],
];
const FAQ: [string, string][] = [
  ["৳9,070 এ কী কী পাচ্ছি?", "আপনার ব্র্যান্ডের জন্য নিজস্ব ডিজাইনের ওয়েবসাইট, ফ্রি ডোমেইন, ৩ মাস ফ্রি হোস্টিং, ১ বছর ফ্রি সাপোর্ট, আনলিমিটেড ফ্রি রিভিশন, আর অর্ডার-প্রোডাক্ট চালানোর জন্য Shopilier এর পূর্ণ ড্যাশবোর্ড।"],
  ["এটা কি এককালীন পেমেন্ট?", "হ্যাঁ, ওয়েবসাইট তৈরির জন্য ৳9,070 একবারই দিতে হবে। ৩ মাস ফ্রি হোস্টিং শেষ হলে হোস্টিং চালু রাখার খরচ আমাদের টিম আগেই আপনাকে জানিয়ে দেবে।"],
  ["ওয়েবসাইটের ডিজাইন কি আমি নিজে বদলাতে পারব?", "ডিজাইন আমাদের ডেভেলপার সামলায়, তাই ড্যাশবোর্ডে ডিজাইন সেকশনটি সুরক্ষিত থাকে — ভুল করে কিছু ভেঙে যাওয়ার ভয় নেই। যা বদলাতে চান ড্যাশবোর্ডের চ্যাট বা WhatsApp এ বললেই আমরা ফ্রিতে করে দেব।"],
  ["আমি ড্যাশবোর্ড থেকে কী কী করতে পারব?", "অর্ডার, প্রোডাক্ট, স্টক, কাস্টমার, ক্যাটাগরি, ডিসকাউন্ট, শিপিং-কুরিয়ার, অ্যানালিটিক্স আর মার্কেটিং — ব্যবসার সবকিছু আপনি নিজেই চালাবেন।"],
  ["আনলিমিটেড রিভিশন মানে কী?", "ডিজাইন চলাকালীন ও লাইভ হওয়ার পরেও সাপোর্টের সময়ে যতবার খুশি পরিবর্তন চাইতে পারবেন — রঙ, লেখা, ছবি, সেকশন, যেকোনো কিছু।"],
  ["কীভাবে শুরু করব?", "নিচের ফর্মে অর্ডার দিন, একটি ফ্রি কল বুক করুন অথবা WhatsApp এ মেসেজ দিন। আমাদের টিম যোগাযোগ করে বাকি সব বুঝিয়ে দেবে।"],
];

const Browser = ({ s, className = "" }: { s: Sample; className?: string }) => (
  <div className={"cw-browser " + className} style={{ ["--ac" as string]: s.accent }}>
    <div className="cw-bar"><i /><i /><i /><span>{s.brand.toLowerCase().replace(/\s+/g, "")}.com</span></div>
    <div className="cw-site">
      <div className="cw-nav"><b>{s.brand}</b><span>হোম</span><span>শপ</span><span>অফার</span><em /></div>
      <div className="cw-hero" style={{ backgroundImage: `url(/assets/templates/${s.folder}/hero-1.webp)` }}>
        <div className="cw-hero-text bn"><strong>{s.headline}</strong><span>{s.cta}</span></div>
      </div>
      <div className="cw-prods">{s.products.map((p) => <span key={p} style={{ backgroundImage: `url(/assets/templates/${s.folder}/${p}.webp)` }} />)}</div>
    </div>
  </div>
);

export default function CustomWebsitePage() {
  const price = CUSTOM_WEBSITE.price.toLocaleString("en-US");
  return (
    <>
      <main className="cw-page bn">
        {/* Hero: the offer on the left, two sample websites on the right */}
        <section className="container cw-hero-wrap">
          <div className="cw-hero-copy">
            <span className="pill"><i />কাস্টম ওয়েবসাইট · Custom Website</span>
            <h1>আপনার ব্র্যান্ডের জন্য <span className="gradient-text">নিজস্ব ডিজাইনের</span> ওয়েবসাইট</h1>
            <p className="cw-lead">টেমপ্লেট নয় — আপনার ব্যবসার জন্য আলাদা করে বানানো প্রফেশনাল ওয়েবসাইট। ডিজাইন করবে আমাদের ডেভেলপার, আর ব্যবসা চালাবেন আপনি Shopilier ড্যাশবোর্ড থেকে।</p>
            <div className="cw-price-row">
              <span className="cw-price"><span className="tk">৳</span>{price}</span>
              <span className="cw-price-note"><b>এককালীন</b>সব কিছু সহ</span>
            </div>
            <div className="cw-ctas">
              <a className="btn btn-dark btn-lg" href="#order">অর্ডার করুন</a>
              <a className="btn btn-outline btn-lg" href="#book">ফ্রি কল বুক করুন</a>
              <WhatsAppButton className="cw-wa-btn" />
            </div>
            <ul className="cw-chips">
              {PERKS.map(([, t]) => <li key={t}><Check />{t}</li>)}
            </ul>
          </div>
          <div className="cw-hero-art" aria-hidden="true">
            <Browser s={SAMPLES[0]} className="cw-b1" />
            <Browser s={SAMPLES[5]} className="cw-b2" />
            <div className="cw-float cw-f1"><span className="cw-f-ico"><I d={ICONS.refresh} /></span><span><b>আনলিমিটেড রিভিশন</b><small>মনের মতো না হওয়া পর্যন্ত</small></span></div>
            <div className="cw-float cw-f2"><span className="cw-f-ico"><I d={ICONS.shield} /></span><span><b>ডেভেলপার দ্বারা সুরক্ষিত</b><small>ডিজাইন থাকবে নিরাপদ</small></span></div>
          </div>
        </section>

        {/* What's included */}
        <section className="container cw-section">
          <div className="cw-head">
            <span className="cw-eyebrow">যা যা পাচ্ছেন</span>
            <h2>৳{price} এ একটি পূর্ণ ওয়েবসাইট প্যাকেজ</h2>
            <p>ডোমেইন, হোস্টিং, সাপোর্ট আর রিভিশন — সব একসাথে, আলাদা কোনো ঝামেলা ছাড়াই।</p>
          </div>
          <div className="cw-perks">
            {PERKS.map(([ic, t, d], i) => (
              <div key={t} className="cw-perk"><span className="cw-perk-n">0{i + 1}</span><span className="cw-perk-ico"><I d={ICONS[ic]} /></span><h3>{t}</h3><p>{d}</p></div>
            ))}
          </div>
          <ul className="cw-extras">{EXTRAS.map(([ic, t]) => <li key={t}><span><I d={ICONS[ic]} /></span>{t}</li>)}</ul>
        </section>

        {/* Price card + who does what */}
        <section className="container cw-section cw-deal">
          <article className="cw-pcard">
            <span className="cw-pcard-tag">এককালীন পেমেন্ট</span>
            <h3>Custom Website</h3>
            <p className="cw-pcard-sub">আপনার ব্র্যান্ডের জন্য আলাদা করে বানানো</p>
            <div className="cw-pcard-price"><span className="tk">৳</span><strong>{price}</strong><span>/একবার</span></div>
            <ul>
              {["নিজস্ব ডিজাইনের ওয়েবসাইট", "ফ্রি ডোমেইন", "৩ মাস ফ্রি হোস্টিং", "১ বছর ফ্রি সাপোর্ট", "আনলিমিটেড ফ্রি রিভিশন", "Shopilier এর পূর্ণ ড্যাশবোর্ড"].map((t) => <li key={t}><Check />{t}</li>)}
            </ul>
            <a className="btn btn-light btn-block" href="#order">এখনই অর্ডার করুন</a>
            <a className="cw-pcard-link" href="#book">আগে কথা বলতে চান? ফ্রি কল বুক করুন →</a>
          </article>
          <div className="cw-split">
            <h2>ব্যবসা চালাবেন আপনি, <span className="gradient-text">ডিজাইন সামলাবে আমাদের ডেভেলপার</span></h2>
            <p>আপনি পাবেন Shopilier এর সেই একই শক্তিশালী ড্যাশবোর্ড। শুধু ওয়েবসাইট ডিজাইন সেকশনটি ডেভেলপার দ্বারা সুরক্ষিত থাকবে — তাই ভুল করে কিছু নষ্ট হওয়ার ভয় নেই, আর যেকোনো পরিবর্তন আমরাই করে দেব।</p>
            <div className="cw-roles">
              <div className="cw-role"><b><span className="cw-role-dot" />আপনার ড্যাশবোর্ডে</b><ul>{YOU.map((t) => <li key={t}><Check />{t}</li>)}</ul></div>
              <div className="cw-role cw-role-dev"><b><span className="cw-role-ico"><I d={ICONS.shield} /></span>ডেভেলপার দ্বারা সুরক্ষিত</b><ul>{DEV.map((t) => <li key={t}><Check />{t}</li>)}</ul></div>
            </div>
          </div>
        </section>

        {/* Sample websites */}
        <section className="container cw-section" id="samples">
          <div className="cw-head">
            <span className="cw-eyebrow">স্যাম্পল ওয়েবসাইট</span>
            <h2>আমাদের কিছু ডিজাইন দেখুন</h2>
            <p>পছন্দের স্টাইলটি বেছে নিন — আমরা সেটিকে আপনার ব্র্যান্ডের মতো করে সাজিয়ে দেব।</p>
          </div>
          <div className="cw-samples">
            {SAMPLES.map((s) => (
              <article key={s.id} className="cw-sample">
                <Browser s={s} />
                <div className="cw-sample-foot">
                  <span><b>{s.brand}</b><small>{s.name}</small></span>
                  <span className="cw-sample-acts">
                    <a className="cw-live" href={`/templates/preview/${s.id}`} target="_blank" rel="noopener">লাইভ দেখুন</a>
                    <PickDesign name={`${s.brand} (${s.name})`} />
                  </span>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section className="container cw-section">
          <div className="cw-head">
            <span className="cw-eyebrow">কীভাবে কাজ করে</span>
            <h2>৪টি সহজ ধাপে আপনার ওয়েবসাইট</h2>
          </div>
          <ol className="cw-steps">
            {STEPS.map(([t, d], i) => <li key={t}><span className="cw-step-n">{i + 1}</span><h3>{t}</h3><p>{d}</p></li>)}
          </ol>
        </section>

        {/* Order, book a call, WhatsApp */}
        <section className="container cw-section" id="contact">
          <div className="cw-head">
            <span className="cw-eyebrow">শুরু করুন</span>
            <h2>অর্ডার দিন অথবা ফ্রি কল বুক করুন</h2>
            <p>ফর্ম পূরণের পর আমাদের টিম দ্রুত আপনার সাথে যোগাযোগ করবে। চাইলে সরাসরি WhatsApp এও কথা বলতে পারেন।</p>
          </div>
          <CustomContact price={price} />
        </section>

        <section className="faq cw-faq">
          <h2>সাধারণ প্রশ্ন</h2>
          {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
