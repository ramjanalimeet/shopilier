import { adminApi } from "@/lib/admin-api";
import { ensureCustom } from "@/lib/custom-requests";
import { json } from "@/lib/http";

// Custom Website orders and call bookings for the master dashboard, newest first
export const GET = adminApi(async (_request, env) => {
  await ensureCustom(env);
  const { results } = await env.DB.prepare("SELECT * FROM custom_requests ORDER BY created_at DESC LIMIT 500").all();
  return json({ requests: results });
});
