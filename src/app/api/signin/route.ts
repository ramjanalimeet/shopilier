import { publicAccount, UserRow, withSession } from "@/lib/auth";
import { hashPassword, safeEqual, unb64 } from "@/lib/crypto";
import { api, clean, json, readJson } from "@/lib/http";
import { recordSignin } from "@/lib/growth";
import { cleanUsername, ensureUsernames } from "@/lib/usernames";

// Email or username (accounts the team made in the master dashboard have a username too)
const findUser = async (env: CloudflareEnv, login: string) => {
  if (login.includes("@")) return env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(login).first<UserRow>();
  const username = cleanUsername(login);
  if (!username) return null;
  try {
    await ensureUsernames(env);
    return await env.DB.prepare("SELECT * FROM users WHERE username = ?").bind(username).first<UserRow>();
  } catch (err) {
    console.error(err);
    return null;
  }
};

export const POST = api(async (request, env, url) => {
  const body = await readJson(request);
  const login = clean(body.email ?? body.login, 254).toLowerCase();
  const password = String(body.password || "").slice(0, 200);
  const row = await findUser(env, login);
  // Hash even when the email is unknown so response time doesn't reveal which emails exist
  const salt = row?.password_salt ? unb64(row.password_salt) : new Uint8Array(16);
  const hash = await hashPassword(password, salt);
  if (row && !row.password_hash) return json({ error: "This account signs in with Google. Use Continue with Google." }, 401);
  if (!row || !safeEqual(hash, row.password_hash)) return json({ error: "Wrong email/username or password." }, 401);

  await env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at < ?").bind(row.id, Date.now()).run();
  // Logged for Sign-in activity, and the owner gets a "new sign-in" email (after the response)
  recordSignin(env, request, row, "password", url.origin);
  return withSession(env, row.id, body.remember === true, json({ account: publicAccount(row) }), request);
}, { limit: true });
