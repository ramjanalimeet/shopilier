// Custom Website (/custom-website): orders sent from the page's form, for the master dashboard
// (User interaction → Custom website). The table is created on first use, like the others.
import { clean } from "./platform-clean";

export const CUSTOM_PRICE = 9070;
// new → contacted → paid (became a customer), or cancelled
export const STATUSES = ["new", "contacted", "paid", "cancelled"] as const;

let ready = false;
export const ensureCustom = async (env: CloudflareEnv) => {
  if (ready) return;
  await env.DB.batch([
    // kind is always "order" (the column is kept for tables created when the page also booked calls)
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS custom_requests (id TEXT PRIMARY KEY, kind TEXT NOT NULL DEFAULT 'order', name TEXT NOT NULL, phone TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '', business TEXT NOT NULL DEFAULT '', details TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new', note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS custom_requests_updated ON custom_requests(updated_at)"),
  ]);
  ready = true;
};

const phoneOf = (v: unknown) => clean(v, 30).replace(/[^\d+\-\s]/g, "");

/** An order from the page, checked. Returns an error to show instead when something is missing or wrong. */
export function requestOf(body: Record<string, unknown>): { error: string } | { row: Record<string, string> } {
  const name = clean(body.name, 80), phone = phoneOf(body.phone);
  if (!name) return { error: "আপনার নাম লিখুন।" };
  if (phone.replace(/\D/g, "").length < 10) return { error: "সঠিক মোবাইল নম্বর লিখুন।" };
  return { row: { name, phone, business: clean(body.business, 80), details: clean(body.details, 2000) } };
}

export async function saveRequest(env: CloudflareEnv, row: Record<string, string>) {
  await ensureCustom(env);
  const id = "cr_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16), now = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO custom_requests (id, kind, name, phone, business, details, status, note, created_at, updated_at)
    VALUES (?, 'order', ?, ?, ?, ?, 'new', '', ?, ?)`)
    .bind(id, row.name, row.phone, row.business, row.details, now, now).run();
  return { id };
}
