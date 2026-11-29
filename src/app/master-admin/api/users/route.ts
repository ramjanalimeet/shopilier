import { adminApi } from "@/lib/admin-api";
import { b64, hashPassword, randomBytes } from "@/lib/crypto";
import { clean, json, readJson } from "@/lib/http";
import { CATEGORY, DEFAULT_PLAN, EMAIL, isAnyPlan, templateOf } from "@/lib/plans";
import { cleanUsername, ensureUsernames, freeMonthsOf, freeUntilFrom, USERNAME } from "@/lib/usernames";

type Row = { id: string; name: string; email: string; business: string; category: string; plan: string; billing: string; template: string; created_at: string; username: string | null; added_by: string | null; free_until: string | null };

export const GET = adminApi(async (_request, env) => {
  await ensureUsernames(env);
  const { results } = await env.DB.prepare("SELECT id, name, email, business, category, plan, billing, template, created_at, username, added_by, free_until FROM users ORDER BY created_at DESC LIMIT 500").all<Row>();
  return json({ users: results.map((u) => ({ id: u.id, name: u.name, email: u.email, business: u.business, category: u.category, plan: u.plan, billing: u.billing, template: u.template, joined: u.created_at, username: u.username || "", addedBy: u.added_by || "", freeUntil: u.free_until || "" })) });
});

// Custom users: the team creates an account with an email, a username and a password.
// The person then signs in at /signin with either their email or their username.
export const POST = adminApi(async (request, env) => {
  await ensureUsernames(env);
  const b = await readJson(request);
  const name = clean(b.name, 80);
  const email = clean(b.email, 254).toLowerCase();
  const username = cleanUsername(b.username);
  const password = String(b.password || "");
  if (!name) return json({ error: "Please enter the person's name." }, 400);
  if (!EMAIL.test(email)) return json({ error: "Please enter a valid email." }, 400);
  if (!USERNAME.test(username)) return json({ error: "Username: 3–30 characters, only letters, numbers, dots, dashes and underscores." }, 400);
  if (password.length < 8 || password.length > 200) return json({ error: "Password must be at least 8 characters." }, 400);

  const taken = await env.DB.prepare("SELECT email, username FROM users WHERE email = ? OR username = ?").bind(email, username).first<{ email: string; username: string | null }>();
  if (taken) return json({ error: taken.email === email ? "An account with this email already exists." : "This username is taken. Try another one." }, 409);

  const salt = randomBytes(16);
  const user = {
    id: crypto.randomUUID(),
    email,
    name,
    username,
    business: clean(b.business, 80) || name + "'s Store",
    plan: isAnyPlan(b.plan) ? b.plan : DEFAULT_PLAN,
    billing: b.billing === "yearly" ? "yearly" : "monthly",
    template: templateOf(b.template),
    free_until: freeUntilFrom(freeMonthsOf(b.freeMonths) ?? 0),
    created_at: new Date().toISOString(),
  };
  try {
    await env.DB.prepare(
      "INSERT INTO users (id, email, name, business, password_hash, password_salt, category, plan, billing, template, created_at, username, added_by, free_until) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin', ?)"
    ).bind(user.id, user.email, user.name, user.business, await hashPassword(password, salt), b64(salt), CATEGORY, user.plan, user.billing, user.template, user.created_at, user.username, user.free_until).run();
  } catch (err) {
    if (String(err).includes("UNIQUE")) return json({ error: "This email or username was just taken. Try another one." }, 409);
    throw err;
  }
  const { created_at, free_until, ...rest } = user;
  return json({ user: { ...rest, category: CATEGORY, joined: created_at, addedBy: "admin", freeUntil: free_until || "" } }, 201);
});
