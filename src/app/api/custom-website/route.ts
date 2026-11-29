import { api, json, readJson } from "@/lib/http";
import { BOOK_DAYS, SLOTS, dhakaNow, requestOf, saveRequest, takenSlots } from "@/lib/custom-requests";

// The Custom Website page: which call times are already booked, and orders / call bookings from its forms
// (they show in the master dashboard under User interaction → Custom website).
export const GET = api(async (_request, env) => {
  const res = json({ today: dhakaNow().date, days: BOOK_DAYS, slots: SLOTS, taken: await takenSlots(env) });
  res.headers.set("Cache-Control", "no-store");
  return res;
});

export const POST = api(async (request, env) => {
  const body = await readJson(request);
  // A hidden field people never see: bots that fill in every box are told "thanks" and nothing is saved
  if (String(body.website ?? "").trim()) return json({ ok: true });
  const checked = requestOf(body);
  if ("error" in checked) return json({ error: checked.error }, 400);
  const saved = await saveRequest(env, checked.row);
  if ("error" in saved) return json({ error: saved.error }, 409);
  return json({ ok: true });
}, { limit: true });
