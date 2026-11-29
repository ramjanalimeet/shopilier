-- Shopilier accounts. Apply with:
--   npx wrangler d1 execute shopiliar-db --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  business TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'ecommerce', -- always ecommerce (online stores only)
  plan TEXT NOT NULL DEFAULT 'starter',            -- starter, business, pro or custom (Custom Website, set from the master dashboard; old rows may still say free)
  billing TEXT NOT NULL DEFAULT 'monthly',
  template TEXT NOT NULL DEFAULT 'luxe-store',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

-- The whole store dashboard (site, products, orders, pages, settings) as JSON.
CREATE TABLE IF NOT EXISTS stores (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
-- Finds a store by its free sub-domain (<name>.shopilier.com) without reading every store
CREATE INDEX IF NOT EXISTS stores_subdomain ON stores(json_extract(data, '$.settings.subdomain'));

-- Added after launch. On a database created before this column existed, run once:
--   ALTER TABLE users ADD COLUMN category TEXT NOT NULL DEFAULT 'ecommerce';

-- Support messages between users and the Shopilier team
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'question',   -- question, complaint, billing or website
  status TEXT NOT NULL DEFAULT 'open',     -- open or closed
  admin_unread INTEGER NOT NULL DEFAULT 0,
  user_unread INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS conversations_user ON conversations(user_id);
CREATE INDEX IF NOT EXISTS conversations_updated ON conversations(updated_at);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender TEXT NOT NULL,                    -- user or admin
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_conversation ON messages(conversation_id, created_at);

-- Images uploaded in the website editor. The Worker also creates this table on first upload.
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,                      -- image/webp, image/jpeg, image/png or image/gif
  data BLOB NOT NULL,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS media_user ON media(user_id);

-- Shopilier's own settings (key "settings") and template designs from the master dashboard's builder
-- (key "design:<template id>"). Created on first use too, so no manual step is needed.
CREATE TABLE IF NOT EXISTS platform (
  key TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Photos uploaded in the template builder, served at /media/t<id>. Created on first upload too.
CREATE TABLE IF NOT EXISTS template_media (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  data BLOB NOT NULL,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

-- Each store's courier accounts (Steadfast, Pathao, RedX API keys), used only on the server. Created on first use too.
CREATE TABLE IF NOT EXISTS courier_accounts (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  courier TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, courier)
);

-- User interaction in the master dashboard. The Worker also creates these tables on first use.
-- Sign-up leads: what people typed on the sign-up page's last step before they created (or didn't create) an account
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  business TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  plan TEXT NOT NULL DEFAULT '',
  billing TEXT NOT NULL DEFAULT '',
  template TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'waiting',  -- waiting, contacted or converted (signed up)
  note TEXT NOT NULL DEFAULT '',
  reminded_at TEXT,
  user_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS leads_updated ON leads(updated_at);
-- Sign-in activity: each sign-in and new account, with the device and country (no IP addresses)
CREATE TABLE IF NOT EXISTS signins (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  method TEXT NOT NULL,                    -- password, google, signup or google-signup
  device TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS signins_created ON signins(created_at);
-- Every automatic email: sent, failed or not sent (email not connected)
CREATE TABLE IF NOT EXISTS email_log (
  id TEXT PRIMARY KEY,
  to_email TEXT NOT NULL,
  kind TEXT NOT NULL,                      -- welcome, signin, password or reminder
  subject TEXT NOT NULL,
  status TEXT NOT NULL,                    -- sent, failed or skipped
  error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS email_log_created ON email_log(created_at);

-- Emails proved by Google sign-in (src/lib/google.ts). Created on first use too.
CREATE TABLE IF NOT EXISTS verified_emails (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  verified_at TEXT NOT NULL
);

-- Custom Website (/custom-website): orders and free call bookings, shown in the master dashboard
-- (User interaction → Custom website). The Worker also creates this table on first use.
CREATE TABLE IF NOT EXISTS custom_requests (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,                      -- order or booking
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  business TEXT NOT NULL DEFAULT '',
  website_type TEXT NOT NULL DEFAULT '',   -- ecommerce, business, landing, portfolio or other (orders)
  reference TEXT NOT NULL DEFAULT '',      -- the sample design they liked (orders)
  details TEXT NOT NULL DEFAULT '',
  call_via TEXT NOT NULL DEFAULT '',       -- whatsapp, phone or meet (bookings)
  date TEXT NOT NULL DEFAULT '',           -- YYYY-MM-DD, Bangladesh time (bookings)
  time TEXT NOT NULL DEFAULT '',           -- HH:MM (bookings)
  status TEXT NOT NULL DEFAULT 'new',      -- new, contacted, confirmed, paid or cancelled
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS custom_requests_updated ON custom_requests(updated_at);
CREATE INDEX IF NOT EXISTS custom_requests_slot ON custom_requests(date, time);
