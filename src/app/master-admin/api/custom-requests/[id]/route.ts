import { adminApi } from "@/lib/admin-api";
import { STATUSES, ensureCustom } from "@/lib/custom-requests";
import { clean, json, readJson } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };
type Row = { id: string; status: string; note: string };

// Change an order's status or note
export const PATCH = (request: Request, ctx: Ctx) => adminApi(async (req, env) => {
  const { id } = await ctx.params;
  await ensureCustom(env);
  const body = await readJson(req);
  const row = await env.DB.prepare("SELECT id, status, note FROM custom_requests WHERE id = ?").bind(id).first<Row>();
  if (!row) return json({ error: "Not found." }, 404);
  const status = (STATUSES as readonly string[]).includes(String(body.status)) ? String(body.status) : row.status;
  const note = "note" in body ? clean(body.note, 1000) : row.note;
  await env.DB.prepare("UPDATE custom_requests SET status = ?, note = ?, updated_at = ? WHERE id = ?").bind(status, note, new Date().toISOString(), id).run();
  return json({ request: await env.DB.prepare("SELECT * FROM custom_requests WHERE id = ?").bind(id).first() });
})(request);

export const DELETE = (request: Request, ctx: Ctx) => adminApi(async (_req, env) => {
  const { id } = await ctx.params;
  await ensureCustom(env);
  await env.DB.prepare("DELETE FROM custom_requests WHERE id = ?").bind(id).run();
  return json({ ok: true });
})(request);
