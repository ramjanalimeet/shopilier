import { api, json, readJson } from "@/lib/http";
import { requestOf, saveRequest } from "@/lib/custom-requests";

// Orders from the Custom Website page's form (they show in the master dashboard under User interaction → Custom website)
export const POST = api(async (request, env) => {
  const body = await readJson(request);
  // A hidden field people never see: bots that fill in every box are told "thanks" and nothing is saved
  if (String(body.website ?? "").trim()) return json({ ok: true });
  const checked = requestOf(body);
  if ("error" in checked) return json({ error: checked.error }, 400);
  await saveRequest(env, checked.row);
  return json({ ok: true });
}, { limit: true });
