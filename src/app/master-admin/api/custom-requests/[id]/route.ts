import { adminApi } from "@/lib/admin-api";
import { STATUSES, ensureCustom, slotProblem } from "@/lib/custom-requests";
import { clean, json, readJson } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };
type Row = { id: string; kind: string; status: string; note: string; date: string; time: string };

// Change a request's status, note, or (for a call) its day and time
export const PATCH = (request: Request, ctx: Ctx) => adminApi(async (req, env) => {
  const { id } = await ctx.params;
  await ensureCustom(env);
  const body = await readJson(req);
  const row = await env.DB.prepare("SELECT * FROM custom_requests WHERE id = ?").bind(id).first<Row>();
  if (!row) return json({ error: "Not found." }, 404);
  const status = (STATUSES as readonly string[]).includes(String(body.status)) ? String(body.status) : row.status;
  const note = "note" in body ? clean(body.note, 1000) : row.note;
  let { date, time } = row;
  if (row.kind === "booking" && ("date" in body || "time" in body)) {
    const d = clean(body.date ?? date, 10), t = clean(body.time ?? time, 5);
    if (d !== date || t !== time) {
      const problem = slotProblem(d, t);
      if (problem) return json({ error: problem }, 400);
      const taken = await env.DB.prepare("SELECT 1 FROM custom_requests WHERE kind = 'booking' AND status != 'cancelled' AND date = ? AND time = ? AND id != ?").bind(d, t, id).first();
      if (taken) return json({ error: "Another call is booked at that time." }, 409);
      date = d; time = t;
    }
  }
  await env.DB.prepare("UPDATE custom_requests SET status = ?, note = ?, date = ?, time = ?, updated_at = ? WHERE id = ?")
    .bind(status, note, date, time, new Date().toISOString(), id).run();
  return json({ request: await env.DB.prepare("SELECT * FROM custom_requests WHERE id = ?").bind(id).first() });
})(request);

export const DELETE = (request: Request, ctx: Ctx) => adminApi(async (_req, env) => {
  const { id } = await ctx.params;
  await ensureCustom(env);
  await env.DB.prepare("DELETE FROM custom_requests WHERE id = ?").bind(id).run();
  return json({ ok: true });
})(request);
