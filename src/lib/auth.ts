import { cookies } from "next/headers";
import { b64, hashPassword, randomBytes, sha256, unb64 } from "./crypto";
import { getCookie } from "./http";
import { CATEGORY, currentPlan } from "./plans";

export const SESSION_COOKIE = "shopiliar_session";
// Other stores signed in on this device (their session tokens, "."-separated), for the store switcher
export const ACCOUNTS_COOKIE = "shopiliar_accounts";
export const MAX_ACCOUNTS = 5;
export const REMEMBER_DAYS = 30;
export const SESSION_HOURS = 24; // "Remember me" unticked

export type UserRow = {
  id: string;
  email: string;
  name: string;
  business: string;
  password_hash: string;
  password_salt: string;
  category: string;
  plan: string;
  billing: string;
  template: string;
  created_at: string;
  free_until?: string | null; // added on first use (see lib/usernames)
};

/** The signed-in user for a session token, or null. */
export async function userForToken(token: string | null | undefined, env: CloudflareEnv) {
  if (!token) return null;
  return env.DB.prepare(
    "SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ? AND sessions.expires_at > ?"
  ).bind(await sha256(token), Date.now()).first<UserRow>();
}

/** The signed-in user behind an API request. */
export const currentUser = (request: Request, env: CloudflareEnv) => userForToken(getCookie(request, SESSION_COOKIE), env);

/** The signed-in user while rendering a page (server components). */
export async function currentUserFromCookies(env: CloudflareEnv) {
  const jar = await cookies();
  return userForToken(jar.get(SESSION_COOKIE)?.value, env);
}

/** The other stores' session tokens saved on this device. */
export const otherTokens = (request: Request) => (getCookie(request, ACCOUNTS_COOKIE) || "").split(".").filter((t) => /^[\w-]{20,80}$/.test(t)).slice(0, MAX_ACCOUNTS);
export const setOtherTokens = (res: Response, tokens: string[]) => {
  const list = [...new Set(tokens.filter(Boolean))].slice(0, MAX_ACCOUNTS);
  res.headers.append("Set-Cookie", list.length
    ? `${ACCOUNTS_COOKIE}=${list.join(".")}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${REMEMBER_DAYS * 86400}`
    : `${ACCOUNTS_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
  return res;
};
export const setSessionCookie = (res: Response, token: string) => {
  res.headers.append("Set-Cookie", `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${REMEMBER_DAYS * 86400}`);
  return res;
};

/** Starts a session for the user and sets its cookie on the response. With the request, the store that was
 *  signed in before stays on this device's store switcher (signing in to a second store doesn't sign out the first). */
export async function withSession(env: CloudflareEnv, userId: string, remember: boolean, res: Response, request?: Request) {
  if (request) {
    const before = getCookie(request, SESSION_COOKIE);
    if (before) setOtherTokens(res, [before, ...otherTokens(request)]);
  }
  const token = b64(randomBytes(32));
  const ttl = remember ? REMEMBER_DAYS * 864e5 : SESSION_HOURS * 36e5;
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(await sha256(token), userId, Date.now() + ttl).run();
  // Without "remember me" the cookie ends with the browser session
  const maxAge = remember ? `; Max-Age=${ttl / 1000}` : "";
  res.headers.append("Set-Cookie", `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax${maxAge}`);
  return res;
}

export const clearSessionCookie = (res: Response) => {
  res.headers.append("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
  return res;
};

export const publicAccount = (u: Omit<UserRow, "id" | "password_salt"> & { password_hash?: string }) => ({
  name: u.name, business: u.business, email: u.email, category: CATEGORY, plan: currentPlan(u.plan), billing: u.billing, template: u.template, createdAt: u.created_at,
  hasPassword: !!u.password_hash,
  // Free months the Shopilier team gave: the plan costs nothing until this date
  freeUntil: u.free_until && new Date(u.free_until).getTime() > Date.now() ? u.free_until : "",
});

export const verifyPassword = async (password: string, row: Pick<UserRow, "password_hash" | "password_salt">) =>
  hashPassword(password, unb64(row.password_salt));
