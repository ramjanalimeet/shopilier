import { adminApi } from "@/lib/admin-api";
import { clean, json, readJson } from "@/lib/http";
import { deleteUserImages } from "@/lib/media";
import { EMAIL, isAnyPlan, templateOf } from "@/lib/plans";
import { b64, hashPassword, randomBytes } from "@/lib/crypto";
import { cleanUsername, ensureUsernames, freeMonthsOf, freeUntilFrom, USERNAME } from "@/lib/usernames";

type Row = { id: string; name: string; email: string; business: string; plan: string; billing: string; template: string; username: string | null; free_until: string | null };

// Change a user's name, business, email, plan, billing or template, their username or password, and free months
// (freeMonths: 0 ends the free time now, 1–12 makes the plan free for that many months from today).
// A new password signs them out everywhere.
export const PATCH = async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  return adminApi(async (req, env) => {
    await ensureUsernames(env);
    const user = await env.DB.prepare("SELECT id, name, email, business, plan, billing, template, username, free_until FROM users WHERE id = ?").bind(id).first<Row>();
    if (!user) return json({ error: "User not found." }, 404);
    const b = await readJson(req);
    const next = {
      name: clean(b.name, 80) || user.name,
      business: clean(b.business, 80) || user.business,
      email: clean(b.email, 254).toLowerCase() || user.email,
      plan: isAnyPlan(b.plan) ? b.plan : user.plan,
      billing: b.billing === "yearly" || b.billing === "monthly" ? b.billing : user.billing,
      template: templateOf(b.template, user.template),
      username: b.username === undefined ? user.username || "" : cleanUsername(b.username),
      freeUntil: b.freeMonths === undefined || freeMonthsOf(b.freeMonths) === null ? user.free_until || "" : freeUntilFrom(freeMonthsOf(b.freeMonths) as number) || "",
    };
    const password = b.password === undefined ? "" : String(b.password);
    if (!EMAIL.test(next.email)) return json({ error: "Please enter a valid email." }, 400);
    if (next.email !== user.email) {
      const taken = await env.DB.prepare("SELECT 1 FROM users WHERE email = ? AND id != ?").bind(next.email, id).first();
      if (taken) return json({ error: "That email is already used by another account." }, 409);
    }
    if (next.username && !USERNAME.test(next.username)) return json({ error: "Username: 3–30 characters, only letters, numbers, dots, dashes and underscores." }, 400);
    if (next.username && next.username !== user.username) {
      const taken = await env.DB.prepare("SELECT 1 FROM users WHERE username = ? AND id != ?").bind(next.username, id).first();
      if (taken) return json({ error: "This username is taken. Try another one." }, 409);
    }
    if (password && (password.length < 8 || password.length > 200)) return json({ error: "Password must be at least 8 characters." }, 400);
    const db = env.DB;
    const writes = [db.prepare("UPDATE users SET name = ?, business = ?, email = ?, plan = ?, billing = ?, template = ?, username = ?, free_until = ? WHERE id = ?")
      .bind(next.name, next.business, next.email, next.plan, next.billing, next.template, next.username || null, next.freeUntil || null, id)];
    if (password) {
      const salt = randomBytes(16);
      writes.push(db.prepare("UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?").bind(await hashPassword(password, salt), b64(salt), id));
      writes.push(db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id));
    }
    await db.batch(writes);
    return json({ user: { id, ...next } });
  })(request);
};

// Delete a user and everything that belongs to them: website, sessions, photos and support messages.
// The dashboard asks for the business name to be typed first; the same name must be sent here.
export const DELETE = async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  return adminApi(async (req, env) => {
    const user = await env.DB.prepare("SELECT id, business FROM users WHERE id = ?").bind(id).first<{ id: string; business: string }>();
    if (!user) return json({ error: "User not found." }, 404);
    const b = await readJson(req);
    if (String(b.confirm ?? "").trim() !== user.business.trim()) return json({ error: "Type the business name exactly to delete this user." }, 400);
    const db = env.DB;
    await db.batch([
      db.prepare("DELETE FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE user_id = ?)").bind(id),
      db.prepare("DELETE FROM conversations WHERE user_id = ?").bind(id),
      db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id),
      db.prepare("DELETE FROM stores WHERE user_id = ?").bind(id),
      db.prepare("DELETE FROM users WHERE id = ?").bind(id),
    ]);
    // Photos live in a table that only exists once someone has uploaded one
    try { await db.prepare("DELETE FROM media WHERE user_id = ?").bind(id).run(); } catch { /* no media table yet */ }
    try { await db.prepare("DELETE FROM verified_emails WHERE user_id = ?").bind(id).run(); } catch { /* no table yet */ }
    try { await deleteUserImages(env, id); } catch (err) { console.error(err); }
    return json({ ok: true });
  })(request);
};
