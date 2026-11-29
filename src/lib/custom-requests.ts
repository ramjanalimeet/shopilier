// Custom Website (/custom-website): orders and call bookings sent from the page, for the master dashboard
// (User interaction → Custom website). The table is created on first use, like the others.
import { clean } from "./platform-clean";

export const CUSTOM_PRICE = 9070;
export type Kind = "order" | "booking";
// new → contacted → confirmed (call or order agreed) → paid (became a customer), or cancelled
export const STATUSES = ["new", "contacted", "confirmed", "paid", "cancelled"] as const;
export const WEBSITE_TYPES = ["ecommerce", "business", "landing", "portfolio", "other"] as const;
export const CALL_VIA = ["whatsapp", "phone", "meet"] as const;
// Times a call can be booked (Bangladesh time), every day but Friday, up to 21 days ahead
export const SLOTS = ["10:00", "11:00", "12:00", "15:00", "16:00", "17:00", "20:00", "21:00"] as const;
export const BOOK_DAYS = 21;

let ready = false;
export const ensureCustom = async (env: CloudflareEnv) => {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS custom_requests (id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '', business TEXT NOT NULL DEFAULT '', website_type TEXT NOT NULL DEFAULT '', reference TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '', call_via TEXT NOT NULL DEFAULT '', date TEXT NOT NULL DEFAULT '', time TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new', note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS custom_requests_updated ON custom_requests(updated_at)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS custom_requests_slot ON custom_requests(date, time)"),
  ]);
  ready = true;
};

/** Today's date in Bangladesh (UTC+6), as YYYY-MM-DD, and the hour there now. */
export const dhakaNow = () => {
  const d = new Date(Date.now() + 6 * 3600e3);
  return { date: d.toISOString().slice(0, 10), hour: d.getUTCHours() };
};
const addDays = (date: string, n: number) => new Date(Date.parse(date + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const isFriday = (date: string) => new Date(date + "T00:00:00Z").getUTCDay() === 5;

/** Why this date and time can't be booked ("" when it can). Taken slots are checked separately. */
export const slotProblem = (date: string, time: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + "T00:00:00Z"))) return "Pick a day for the call.";
  if (!(SLOTS as readonly string[]).includes(time)) return "Pick a time for the call.";
  const now = dhakaNow();
  if (date < now.date || date > addDays(now.date, BOOK_DAYS)) return "Pick a day in the next three weeks.";
  if (isFriday(date)) return "We don't take calls on Fridays. Please pick another day.";
  if (date === now.date && Number(time.slice(0, 2)) <= now.hour) return "That time has passed. Please pick a later time.";
  return "";
};

/** Booked times from today on (only the day and time, nothing about who booked). */
export async function takenSlots(env: CloudflareEnv) {
  await ensureCustom(env);
  const { results } = await env.DB.prepare("SELECT date, time FROM custom_requests WHERE kind = 'booking' AND status != 'cancelled' AND date >= ?")
    .bind(dhakaNow().date).all<{ date: string; time: string }>();
  return (results || []).map((r) => `${r.date} ${r.time}`);
}

const pick = <T extends string>(list: readonly T[], v: unknown): T | "" => ((list as readonly string[]).includes(String(v)) ? (String(v) as T) : "");
const phoneOf = (v: unknown) => clean(v, 30).replace(/[^\d+\-\s]/g, "");
const emailOf = (v: unknown) => { const s = clean(v, 254).toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : ""; };

/** A request from the page, checked. Returns an error to show instead when something is missing or wrong. */
export function requestOf(body: Record<string, unknown>): { error: string } | { row: Record<string, string> } {
  const kind: Kind = body.kind === "booking" ? "booking" : "order";
  const name = clean(body.name, 80), phone = phoneOf(body.phone);
  if (!name) return { error: "Please write your name." };
  if (phone.replace(/\D/g, "").length < 10) return { error: "Please write a mobile number we can reach you on." };
  const row: Record<string, string> = {
    kind, name, phone, email: emailOf(body.email), business: clean(body.business, 80),
    website_type: pick(WEBSITE_TYPES, body.websiteType), reference: clean(body.reference, 80), details: clean(body.details, 2000),
    call_via: kind === "booking" ? pick(CALL_VIA, body.callVia) || "whatsapp" : "", date: "", time: "",
  };
  if (kind === "booking") {
    const date = clean(body.date, 10), time = clean(body.time, 5), problem = slotProblem(date, time);
    if (problem) return { error: problem };
    row.date = date; row.time = time;
  }
  return { row };
}

export async function saveRequest(env: CloudflareEnv, row: Record<string, string>) {
  await ensureCustom(env);
  if (row.kind === "booking") {
    const taken = await env.DB.prepare("SELECT 1 FROM custom_requests WHERE kind = 'booking' AND status != 'cancelled' AND date = ? AND time = ?").bind(row.date, row.time).first();
    if (taken) return { error: "Someone just booked that time. Please pick another one." };
  }
  const id = "cr_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16), now = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO custom_requests (id, kind, name, phone, email, business, website_type, reference, details, call_via, date, time, status, note, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', '', ?, ?)`)
    .bind(id, row.kind, row.name, row.phone, row.email, row.business, row.website_type, row.reference, row.details, row.call_via, row.date, row.time, now, now).run();
  return { id };
}
