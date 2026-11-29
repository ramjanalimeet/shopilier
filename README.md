# Shopilier

Shopilier — create your online store. A [Next.js](https://nextjs.org) app (App Router, TypeScript) deployed to
Cloudflare Workers with [OpenNext](https://opennext.js.org/cloudflare), backed by the D1 database `shopiliar-db`.

```
npm install
npm run db:local      # creates the tables in a local D1 database (once)
npm run dev           # http://localhost:3000 with the same bindings as production
```

`npm run dev` runs `next dev` with wrangler's local bindings (D1, the sign-in rate limiter). Workers AI only runs on
Cloudflare: "Create with AI" uses its simple rules locally unless you run `wrangler login` and start with
`NEXT_DEV_REMOTE_BINDINGS=1 npm run dev`. Secrets for local development go in `.dev.vars` (see `.dev.vars.example`).

## Layout
- `src/app/(site)/` — the public website: home, templates, pricing, demo, resources, contact, privacy, sign in and
  the step-by-step sign-up. Server components with small client components for the interactive parts
  (`src/components/site/`). Addresses that don't exist show the home page with a 404 status.
- `src/app/(admin)/admin/` — the store owner dashboard. The page checks the session cookie on the server and sends
  visitors to `/signin?next=…` otherwise.
- `src/app/(demo-app)/demo/app/` — the live demo: the same dashboard on a sample store kept in the browser.
- `src/app/(master)/master-admin/` — the business owner dashboard (protected with Cloudflare Access).
- `src/app/api/`, `src/app/master-admin/api/`, `src/app/media/` — the account API as route handlers (below).
- `src/lib/` — server code shared by the API: sessions and passwords (`auth.ts`, `crypto.ts`), request guards
  (`http.ts`), account rules (`plans.ts`), support messages, Cloudflare Access token checks, Create with AI, media.
- `src/lib/catalog.ts` — plans and the template catalog as visitors see them (sign-up, pricing).
- `src/dashboard/` — the dashboards themselves (see below).
- `src/styles/` — the stylesheets, imported by the layouts and pages that need them.
- `public/assets/` — images and the storefront renderer's stylesheet (`site.css`, loaded inside the preview frame).

Each section has its own root layout (`RootHtml`), so the dashboards get their own `<body>` classes and fonts and
never share the website's header. Google Fonts load as normal stylesheets, so each page paints once in the right
fonts (the dashboards fetch only the ৳ sign from the Bengali font, in its own small request).

## Dashboards
The store dashboard (`/admin`), the live demo and the master dashboard are TypeScript modules in `src/dashboard/`,
bundled by Next.js. React renders each dashboard's shell (`src/components/dash/`), icons included, so nothing moves when the
dashboard starts; `AdminApp`, `DemoApp` and `MasterApp` ship the matching bundle with the page and call its
`start()` once the page has hydrated. The dashboard then takes over the shell (`#view`, the chat panel).

| Module | What it is |
|---|---|
| `dash.ts` | Shared helpers, icons, `Dash.PLANS()` and `Dash.TEMPLATES()` |
| `admin-app.ts` | The store owner dashboard: orders, products, customers, analytics, marketing, discounts, settings |
| `editor.ts`, `site.ts` | The website editor and the storefront renderer (`public/assets/site.css` is loaded inside the preview frame) |
| `inbox.ts` | Chat with the Shopilier team |
| `password.ts` | Show/hide password fields in the dashboard |
| `demo.ts` | Stands in for the account API on `/demo/app` (sample store in `localStorage`, `shopilier.demo`) |
| `master-admin.ts` | The master dashboard (its data still lives in the browser) |
| `*.entry.ts` | One entry per page: `start()` runs the pieces in the order they must run (`demo.ts` before the dashboard) |

### Template starter websites
A template can bring a whole website in its own language (`STARTERS` in `site.ts`): its pages in menu order, the
sections on each, the header, footer and Checkout text. **Fashion & Clothing** (`luxe-store`) is the first: a Bangla
T-shirt store with a big headline and photo slides, a feature strip, collection tiles, products with New / Best seller /
Sale buttons, a promo card, "Why us" cards and a newsletter bar. New stores on that template start from it, and
"Reset page" in the editor goes back to it. Its look lives in `public/assets/site.css` under `.theme-fashion`, and empty
photos show the size to upload (1920 × 800, 400 × 400, 600 × 600) in the editor and previews.

**Every other template has its own starter website too**, all in Bangla, with sample products and free stock photos
in `public/assets/templates/<folder>/` (about 3 MB in all, Unsplash licence, free for commercial use):
Electronics & Gadgets (`saas-landing`), Beauty & Cosmetics (`mia-personal`), Grocery & Food (`bistro-restaurant`),
Home & Furniture (`growify-agency`) and Jewelry & Accessories (`nova-portfolio`) are full stores (Home with a hero,
an offer badge, collections, products, an offer card, why us, reviews and newsletter, plus Shop, New, Offers and Contact).
The three Single Product templates (`writely-blog` backpack, `fixly-services` tool kit, `launchly-landing` earbuds) are
one-page shops: the product big at the top, why it's worth it, its story, the versions to pick, reviews, FAQ and a final
banner; their "অর্ডার করুন" buttons link to `#order`, which scrolls to the products. All templates share the store
design in `site.css` (`.theme-store`) and add their own look (`.theme-tech`, `.theme-beauty`, `.theme-grocery`,
`.theme-home`, `.theme-jewel`, `.theme-single` with `.theme-trail`, `.theme-kit`, `.theme-launch`). Two Bangla fonts
give some of them character: Tiro Bangla (beauty, jewelry) and Baloo Da 2 (grocery).

Store owners change all of it from the dashboard: every text, photo, slide, button and label in the website editor,
the layout from each section's Layout menu, product labels on the product form, and the website's own words (Add to
cart, the cart, prices) with **Website language** in Preferences. `/templates/preview/<id>` serves the real storefront
on sample products; the Templates page shows it in the card and in the Preview popup.

The starter's photos are free stock photos from Unsplash and Pexels (both licences allow commercial use without
credit), cropped and saved as WebP in `public/assets/templates/fashion/` (about 520 KB for all 17). New stores start
with them on the hero slides, collection tiles, promo card and About page, and the demo store's sample products use
them too; owners replace any of them from the editor. `safeImg` accepts `/assets/templates/…` addresses for this.

These modules were ported from the original dashboard scripts and are marked `@ts-nocheck`: they run as written,
with every feature intact (orders, products, the website editor with desktop/tablet/phone previews, versions and
backups, publishing, image uploads, plan limits, the support chat, "Reset demo"), and their types can be tightened
piece by piece.

## Plans
Defined in `src/lib/catalog.ts` (sign-up and pricing), mirrored in `Dash.PLANS()` (`public/assets/dash.js`, the
dashboards) and enforced by the API (`src/lib/plans.ts`):

| Plan | Price | Pages | Products | Staff | Custom domain | Support |
|---|---|---|---|---|---|---|
| Starter | ৳149/mo | 10 | 10 | 2 | Yes | Chat |
| Business | ৳549/mo | Unlimited | 100+ | 10+ | Yes, free with yearly | Chat |
| Pro | ৳2,499/mo | Unlimited | Unlimited | Unlimited | Yes, free with yearly | Chat |

Every plan includes a free sub-domain (yourstore.shopilier.com). Accounts that never picked a plan start on Starter;
accounts still on the retired Free plan are treated as Starter.

### Custom Website (৳9,070, one payment)
`/custom-website` sells a website designed by the Shopilier team: free domain, 3 months free hosting, 1 year free
support and unlimited free revisions. The page has sample designs, an order form, a free call booking (8 times a day,
Fridays off, 3 weeks ahead; a booked time can't be taken twice) and a WhatsApp button that uses the number from the
master dashboard (Settings → Website → WhatsApp; the button stays hidden until it's set). Orders and bookings are saved
in `custom_requests` (`src/lib/custom-requests.ts`, `/api/custom-website`) and handled in the master dashboard under
**User interaction → Custom website** (status, note, call time, WhatsApp/call buttons).

When a customer has paid, put their account on the **Custom Website** plan (`custom`) in Users → Edit details. Only the
master dashboard can do that; sign-up and the store dashboard can't pick it or leave it. Their dashboard works as usual,
but every website screen (Themes, the editor, Pages, Navigation, Preferences) shows "Website design is protected by
your developer", and `/api/store` keeps the saved website (`DESIGN_KEYS` in `plans.ts`) whatever the dashboard sends.

## Accounts and the API
Accounts, sessions and each user's store live in D1 (tables in `schema.sql`). Route handlers:

- `POST /api/signup`, `POST /api/signin`, `POST /api/signout` — passwords hashed with PBKDF2, session in an HttpOnly
  cookie, 10 attempts/min per IP (the `AUTH_LIMITER` rate limit binding)
- `GET /api/me` — the signed-in account and its store
- `GET /api/accounts`, `POST /api/accounts/switch` — the store switcher. Each store is its own account with its own plan.
  Signing in or signing up while signed in keeps the earlier store on this device (its session token in the HttpOnly
  `shopiliar_accounts` cookie, up to 5), and signing out of one store moves to the next one still signed in.
- `PUT /api/store` — saves the store dashboard and account details
- `POST /api/password` — change (or set) the password; signs out every other device
- `GET /api/messages`, `POST /api/messages`, `GET|POST /api/messages/<id>` — support conversations
- `POST /api/ai/site` — Create with AI (Workers AI, the `AI` binding, with simple rules as a fallback)
- `GET /api/couriers`, `PUT|DELETE /api/couriers/<steadfast|pathao|redx>` (connect with the store's own API keys, checked
  with the courier first and kept only on the server in `courier_accounts`), `POST /api/couriers/<id>/parcel` (book a parcel
  for an order), `GET /api/couriers/<id>/parcel/<consignment>` (its status) and `GET /api/couriers/<id>/options` (Pathao
  cities and zones, RedX areas) — Shipping & Delivery in the store dashboard. `COURIER_BASE_<ID>` can point a courier at
  another address for testing.
- `POST /api/upload`, `GET /media/<id>` — images uploaded in the website editor (JPG/PNG/WebP/GIF up to 1.5 MB,
  300 per account, stored in the D1 `media` table, which is created on first upload)
- `GET /api/auth/google`, `GET /api/auth/google/callback` — "Continue with Google". Create an OAuth client
  (Web application) in Google Cloud with the redirect URI `https://<your site>/api/auth/google/callback`, then run
  `npx wrangler secret put GOOGLE_CLIENT_ID` and `npx wrangler secret put GOOGLE_CLIENT_SECRET`
- `/master-admin/api/users` (list), `/master-admin/api/users/<id>` (PATCH edits a user; DELETE removes the account and
  everything in it, and needs the business name sent as `confirm`), `/master-admin/api/settings` (the Settings popup:
  website details, staff, payment details, the sign-up and maintenance switches), `/master-admin/api/templates/<id>/design`
  (the template builder) and `/master-admin/api/upload` (its photos) — the master dashboard's API. `GET /api/platform` and
  `GET /api/templates/<id>/design` are the public reads: the footer and Contact page use the first, new stores the second.
- `/master-admin/api/conversations…` — support messages in the master dashboard. Cloudflare Access
  guards `/master-admin`, and these handlers verify the signed Access token (`ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` in
  `wrangler.jsonc`). Locally, `ACCESS_DEV_BYPASS=1` in `.dev.vars` lets you open it without Access.
- User interaction in the master dashboard (`src/lib/growth.ts`): `POST /api/leads` saves what visitors type on the
  sign-up page's last step (name, business, email, mobile number); `/master-admin/api/leads…` and
  `/master-admin/api/signins` fill **Leads & sign-ins** (`#/people`), one list of everyone who didn't finish signing up
  (status, note, "Send reminder"), every new account and every sign-in; and
  `/master-admin/api/emails…` is **Email automation** (welcome, new sign-in, password changed and a reminder to finish
  signing up, each with its own switch and text, plus "Send a test" and the log of sent emails). Sign-up, sign-in,
  Google and password changes record the activity and send the matching email after the response. Emails go out
  through [Resend](https://resend.com). Email automation walks through the setup step by step: make a Resend account,
  verify a domain, paste the API key on the page (`/master-admin/api/emails/connect` checks it with Resend and keeps it
  in D1; it is never sent back to the browser, and a `RESEND_API_KEY` Worker secret wins when both exist), pick the
  sender from the verified domains, and send a test. Until then nothing is sent and each email is logged as "Not sent".
  Each email has an editor with a live preview (`/master-admin/api/emails/preview`). The automatic reminder goes out after sign-ups, sign-ins and new leads, and whenever
  Leads & sign-ins is opened (there is no scheduled job).

Writes must come from this site (the `Origin` header is checked) and send JSON, except image uploads.

## Get started (sign-up)
`/signup` (`src/components/site/StartFlow.tsx`) walks new users through: pick a template or **Create with AI** →
plan → account, then opens their dashboard. Links from Pricing (`?plan=&billing=`) and Templates (`?template=`) skip
the steps already chosen. Text written with AI is handed to the new dashboard through `sessionStorage`. Online
payment isn't connected yet; the plan starts without charging.

## Speed
Marketing pages are prerendered at build time. Fonts load as one stylesheet per page (so the page paints once, in the
right fonts), the video player and its poster only load when someone reaches for a play button, the demo page's frame
loads the dashboard on its own, and `/admin` preloads `/api/me` alongside its scripts. `public/_headers` keeps images
for a day while the storefront stylesheet in `public/assets` is revalidated on every load (so a deploy never pairs a
new page with an old file); Next.js build output, dashboards included, carries a hash in its name and is kept for good. The old
`.html` addresses redirect to the clean URLs.

## Deploying
```
npm run preview       # builds with OpenNext and runs the Worker locally (wrangler dev)
npm run deploy        # builds and deploys to Cloudflare Workers (see wrangler.jsonc)
npm run db:remote     # applies schema.sql to the production database
```

The Worker is built in two steps: `npx opennextjs-cloudflare build` turns the Next.js app into
`.open-next/worker.js` and `.open-next/assets`, then `npx opennextjs-cloudflare deploy` (or `npx wrangler deploy`,
which hands over to it) uploads them. A deploy without the build step stops with "Open Next build not found".

**Cloudflare Workers Builds** (the GitHub connection that deploys `main`) works with its default settings
(no build command, deploy command `npx wrangler deploy`): on that runner, `scripts/postinstall.mjs` builds the
Worker right after `npm install`, and the committed `.env` (`OPEN_NEXT_DEPLOY=true`, read by wrangler) makes
`wrangler deploy` upload that build directly instead of handing over to `opennextjs-cloudflare deploy`, which would
first open a remote session with Cloudflare to check caches this app doesn't use. You can also set the dashboard's
Build command to `npx opennextjs-cloudflare build`; both ways work.

Build-time packages (`next`, `@opennextjs/cloudflare`, `wrangler`, `typescript`, the type packages) are regular
dependencies, so the build works even where development dependencies aren't installed.

After changing `wrangler.jsonc`, run `npm run cf-typegen` to refresh `cloudflare-env.d.ts`.

## Store sub-domains
Every store's website opens at `<name>.shopilier.com`. `worker.ts` (the Worker entry in `wrangler.jsonc`) looks at
the address before Next.js sees the request (`src/lib/store-host.ts`):
- `<name>.shopilier.com/<page>` is served from `/s/<name>/<page>`. The checkout's order API (`/api/shop/…`), uploaded
  photos (`/media/…`) and static files pass through unchanged.
- `shopilier.com/s/<name>/…` redirects to `<name>.shopilier.com/…`. A store website runs its owner's own code
  (Marketing → custom code), so it never opens on the main site, where the sign-in cookie lives.
- `www.shopilier.com` redirects to `shopilier.com`.
- Any other address (workers.dev, localhost, `next dev`) is unchanged, so `/s/<name>` keeps working while developing.

The domain comes from `STORE_DOMAIN` in `wrangler.jsonc`. Cloudflare needs two things on the `shopilier.com` zone:
a Worker route `*.shopilier.com/*` → `shopiliar`, and a proxied wildcard DNS record (`AAAA *` → `100::`, orange cloud).
The free Universal SSL certificate already covers `*.shopilier.com`.

A store's first save checks its suggested sub-domain: if another store has it (or it breaks the rules), the server
picks a free one close to it (`name-2`, `name-3`, …) and the dashboard switches to it. Later changes must be free
(`/api/subdomain` checks first). After pulling this change, run `npm run db:remote` once to add the
`stores_subdomain` index.

## Photos (R2)
Photos uploaded in the website editor and the template builder are stored in the R2 bucket `shopilier-media`
(binding `MEDIA`), under `media/<user id>/<id>` and `template/<id>`. D1 keeps one row per photo (owner, type,
size) with an empty `data` column, which keeps the 300-photo limit per account working. Photos uploaded before R2
still have their bytes in D1 and keep loading from there. `/media/<id>` serves both. Deleting a user in the master
dashboard also deletes their photos from R2.

Before the first deploy with this binding: Cloudflare dashboard → R2 → enable R2 (asks for a payment method; the
free allowance is 10 GB stored, 1 million uploads and 10 million reads a month) → Create bucket `shopilier-media`.
A deploy fails while the bucket doesn't exist.
