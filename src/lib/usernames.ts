// Accounts the team creates in the master dashboard (Users → Add user): a username, so the person can sign in
// with their email or username plus the password the team chose, and free months (free_until) before they pay.
// The columns are added on first use, so an existing database needs no manual step.

/** 3–30 characters: lowercase letters, numbers, dots, dashes and underscores. */
export const USERNAME = /^[a-z0-9](?:[a-z0-9._-]{1,28})[a-z0-9]$/;

export const cleanUsername = (v: unknown) => String(v ?? "").trim().toLowerCase().replace(/^@/, "").slice(0, 30);

let ready: Promise<void> | null = null;

/** Free for life is kept as a date that never comes. */
export const LIFETIME = "9999-12-31T00:00:00.000Z";
/** Free months the team can give: 0 (pays from today), 1 up to 24, or -1 for free for life. */
export const freeMonthsOf = (v: unknown) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= -1 && n <= 24 ? n : null; };
/** The date the free time ends, n months from today (null for none, LIFETIME for -1). */
export const freeUntilFrom = (months: number) => {
  if (!months) return null;
  if (months < 0) return LIFETIME;
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString();
};

/** Adds users.username (unique), users.added_by ("admin" for accounts made in the master dashboard) and
 *  users.free_until (ISO date: the plan is free until then, paid after). */
export const ensureUsernames = (env: CloudflareEnv) => {
  if (!ready) {
    ready = (async () => {
      const cols = await env.DB.prepare("PRAGMA table_info(users)").all<{ name: string }>();
      const have = new Set(cols.results.map((c) => c.name));
      if (!have.has("username")) await env.DB.prepare("ALTER TABLE users ADD COLUMN username TEXT").run();
      if (!have.has("added_by")) await env.DB.prepare("ALTER TABLE users ADD COLUMN added_by TEXT").run();
      if (!have.has("free_until")) await env.DB.prepare("ALTER TABLE users ADD COLUMN free_until TEXT").run();
      await env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS users_username ON users(username)").run();
    })().catch((err) => { ready = null; throw err; });
  }
  return ready;
};
