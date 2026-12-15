# JCOMS — project reference

**A simple order book for a jewellery shop's owner and staff** (PRD v2.0). The shop is **Shahane Jewellers** and the app is called **SJ Order Book** (D40); JCOMS is only the code name (folders, services, packages, environment variables). Customers never see it: they get a handwritten slip, and staff enter the order from it. Development started on 11 Dec 2026. **Current milestone and status: [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md).**

> **Easy before complete.** The user's standing direction: think like the shop owner and staff. Every screen must work without training. Prefer fewer fields, fewer taps and fewer features. When in doubt, leave it out and list it under "later, only if asked" (PRD §8).

**Where it runs:**
- **This laptop** is the developer's machine and stands in for the shop PC during development. Nothing here runs for real.
- **The shop:** the app gets installed on the shop's own PC later (milestone M5). That PC runs **Windows 10 Pro** (D41; D14 had said Home):
  - still never rely on Windows 11 or Pro-only features (BitLocker, Remote Desktop, Group Policy, Hyper-V) or winget being present, so the app would run the same on a Home PC. BitLocker is only switched on by hand at Visit 3;
  - test anything Windows-specific on a Windows 10 setup (the test VM is Home, which covers Pro).
- **Devices:** 3 PCs and 1 iPad.
- **Internet:** the shop has it, but it's used only for owner-approved remote updates. Backups stay on the shop PC (D34).
- **Shop-only work** is listed in DEVELOPMENT_PLAN.md under "Work at the shop". If a task can only be done there, add it to that list and tell the user.

## Where things are

| File | What it is |
|---|---|
| [docs/PRD.md](docs/PRD.md) | **The spec (v2.0).** Requirements with IDs, screens, roles, open questions, decision log |
| [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md) | Milestones M0–M5, status checklist, shop visits, setup choices, definition of done |
| [docs/project-summary.md](docs/project-summary.md) | One-page agreed scope, written for the shop owner |
| [docs/brand/sj-logo-original.png](docs/brand/sj-logo-original.png) | The shop's logo as the owner gave it. `node scripts/brand-icons.mjs` makes every icon and the menu's swan (`apps/web/src/assets/sj-mark.png`) from it, in headless Edge |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | **The look** (D27, D36): colour tokens, layout rules, type, icons, step pills, shared parts, words |
| [prototype/design-system.html](prototype/design-system.html) | The design system as a page: palette, parts and every screen in light and dark. Published as a private artifact. **Still shows D28's Swiss look**, not D36 |
| [docs/JCOMS-shop-setup-guide.pdf](docs/JCOMS-shop-setup-guide.pdf) | The printed guide for Visit 3: installing at the shop, step by step, with the daily card and sign-off sheet. Source [docs/shop-setup-guide.html](docs/shop-setup-guide.html); keep the two in step: `node scripts/print-guide.mjs` reprints it in headless Edge |
| [docs/technical-discovery-review.md](docs/technical-discovery-review.md) | Background only, mostly superseded. Don't treat it as current |
| `Jewellery_Order_Management_Client_Review_v2.pdf` | The original wish list, since cut down by D20–D24. Read it with `pdftotext -layout` |
| [prototype/index.html](prototype/index.html) | Clickable demo of the simple order book (PRD v2.0), one file, same as the published artifact. **Still in the earlier charcoal-and-brass look with IBM Plex**, not D28 |

**Precedence:** PRD decision log (§12) → PRD → project-summary.md → PDF → review.

## Rules that never bend

- **Not included:** billing, bill numbers, printing, rates fetched from the internet, price calculator, old gold valuation, karigar metal tracking, design catalogue, customer messages, Hindi/Marathi, stock. Don't propose these back unless the user asks.
- **Roles:** Owner and Staff only. Staff sign in with name + 4-digit PIN.
- **Steps:**
  - Booked → With karigar → Ready → Delivered, plus On hold and Cancelled;
  - back one step to correct a mistake;
  - Late is a flag, not a step.
- **No desktop app** (D7). PCs install the web app from Edge; only the shop PC gets an installer.
- **Weights exact to 0.001 g, money to the paisa, never floating point.**
- **Payments are never edited or deleted;** undo is a new entry. A payment can't be saved twice.

## Stack (decided)

React + TypeScript web app (PWA) · Tailwind CSS v4 + shadcn/ui, restyled (D27) · TanStack Query · React Hook Form + Zod (Zod in `packages/domain`) · Node.js + Fastify · PostgreSQL + Kysely · Server-Sent Events · runs on the shop's Windows PC as Windows services (PostgreSQL via `pg_ctl register`, the server via WinSW), **started by hand, never with Windows** (D31), no internet needed. Backups with restic (M5).

## Code

- npm workspaces:
  - `packages/domain`: shared rules, pure functions with tests;
  - `apps/server`: Fastify;
  - `apps/web`: React + Vite.
- **Commands:**
  - `npm run check` (types + tests) must pass before every commit;
  - `npm run dev:server` serves port 4000;
  - `npm run dev:web` serves port 5173 and proxies `/api`;
  - `npm run dev:ipad` is the same, open to other devices on the Wi-Fi (http://<laptop address>:5173), for trying the screens on the iPad. Plain http, so save keys come from `newSaveKey()` (`lib/random-id.ts`), which works without HTTPS;
  - `npm run shop` builds the screens and runs the app like the shop PC: HTTPS on https://localhost:4443, settings in `apps/server/laptop-shop.env`;
  - `npm run tools` fetches WinSW, restic, the shop's Node.js (26.14.0) and Microsoft's Visual C++ runtime installer (14.44, which PostgreSQL's programs need: a fresh Windows 10 lacks `vcruntime140.dll`) into `data/tools` (pinned versions, SHA-256 checked);
  - `npm run package` makes the shop PC's install package `dist/shop/JCOMS-<date>-<commit>.zip` (test builds from uncommitted changes add `-changed-<hhmm>`): the server bundled by esbuild into `app/server/*.mjs` (no node_modules), the built screens, PostgreSQL's programs, Node.js, WinSW, restic, the Visual C++ runtime installer (run silently first), and `scripts/shop/*.mjs` (the installer: `setup.mjs`, which hands over to `update.mjs` on a PC that already has the order book; `start.mjs` behind the desktop icon "Start order book"; `uninstall.mjs`; `owner-pin.mjs` behind "Reset owner PIN.cmd" (AUTH-4); shared parts in `common.mjs`; they use only Node's own modules). An update makes a backup copy first, swaps the program (the old one kept in `C:\Program Files\JCOMS.previous` until it succeeds), updates the tables, checks the new version answers, and rolls everything back by itself otherwise; `--test-fail copied|migrated|started` fails on purpose to try that. The installer switches Windows' Fast startup off (D35) and uninstall puts it back. Service starts go through `startService()`, which waits until Windows says the database runs before starting the order book. On the shop PC the program goes to `C:\Program Files\JCOMS`, the data (database, certificates, backups, logs, `settings.env`) to `C:\ProgramData\JCOMS`, closed to everyone but Windows, administrators and Network Service; HTTPS on port 443;
  - `npm run backup -- init|now|check|list|restore` (`apps/server/src/backup/cli.ts`) with the `npm run shop` settings: backups into `data/backups` (git-ignored; set up on this laptop on 13 Dec 2026, its password in `data/backups/password.txt`). `db:setup` also makes the spare databases `jcoms_restore_check` and `jcoms_test_restore_check`;
  - `npm run service -- plan|install|start|stop|status|test|uninstall` (`scripts/service.mjs`): PostgreSQL (`jcoms-postgresql`) and the server (`jcoms-server`, WinSW, https://localhost:4443) as Windows services under Network Service, manual start (D31): starting the server starts PostgreSQL first, and signed-in users may start and stop both without administrator rights. Install, test and uninstall need an administrator terminal. While installed, `db:start`/`db:stop` and the power-cut check refuse and say why;
  - `npm run checks` runs the laptop checks in `scripts/laptop-checks.mjs` (Edge via its DevTools protocol, power cut while saving, backup → restore) on port 4444 and throwaway databases; `-- trust` adds the shop certificate to this Windows user's trusted roots.
- **Server pieces** (`apps/server/src/`):
  - `tls/certificates.ts`: the shop's own CA (D29), name-constrained to localhost and private addresses; the server certificate is reissued at start-up when near its end date or missing an address. Certificates live in `JCOMS_TLS_DIR` (`data/tls` on the laptop); a CA whose key is lost is never silently replaced;
  - `live.ts`: SSE on `/api/v1/live` with `hello` (a new `serverId` each start), `ping` every 15 s and `publish()`; the screens' side is `apps/web/src/lib/live.ts`, which reloads after every reconnect;
  - `auth/`: sign-in (AUTH-1…4). PINs hashed with scrypt (`pins.ts`); sessions in an HttpOnly, SameSite=Strict cookie `jcoms_session`, the database keeps only the token's SHA-256 (`sessions.ts`); routes and the `requireStaff`/`requireOwner` pre-handlers in `routes.ts`. Owner set-up (`POST /api/v1/setup`) only from the shop PC itself (loopback) and only while there are no staff. A forgotten owner PIN is reset only by an administrator on the shop PC (`owner-pin.ts`, run by `owner-pin-cli.ts`, bundled as `owner-pin.mjs`; the PIN comes in on stdin): it unlocks the owner and signs them out everywhere. Errors are `{ error, message }`;
  - `saves.ts`: **every save goes through `app.save(request, reply, work)`** after `requireStaff`/`requireOwner`. It needs the `Idempotency-Key` header (a UUID; the screens use `useSaveKey()` in `apps/web/src/lib/save-key.ts` and `api(…, { saveKey })`), runs `work({ tx, staff, now, history, changed })` in one transaction, replays the stored answer for a repeated key, refuses a reused key (422), and after commit publishes `changed` with the topics. Throw `Refused` to refuse with a reason (nothing saved, key unused). Order history only through `history()`. Topics map to queries in `apps/web/src/lib/topics.ts`; keys older than 30 days are deleted at start and daily;
  - `orders/`: `routes.ts` has karigars (KAR-1), the "What" list (`GET /item-names`: the usual items, then every name used on an order, `itemNames()` in `packages/domain/src/names.ts`), new order (one save: customer if new, a karigar typed as new (`newKarigar`, added by `addKarigar`, D38), order with its salesperson (`salespersonId`, null meaning whoever saves it, checked by `checkSalesperson`; ORD-8, D42), items with typed names matched to the list (`withKnownNames`), URD and advance as two payments (`urd` with `URD_METHOD`; PAY-8, D43), history), the latest orders, one order for the order page, step taps (`POST /orders/:no/step` with `from`, the step the screen showed: a mismatch is refused with `order_moved`), notes (`POST /orders/:no/notes`, STA-7, D44: what the customer said when called and the day they'll come, either is enough, only on an open order; saved as an `order_history` line of kind `note`, migration 0010) and edits (`PUT /orders/:no`, items matched by id). Owner-only steps (cancel, reopen, back from Delivered) and edits of closed orders are checked here. Refusals that belong to a field carry its `path`, and the screens put the message under it. `customers.ts`: customers by mobile (ORD-4) or latest, the customer page, Change details. `photos.ts` (D32): `POST /photos` takes a JPEG (not a save: a repeat only leaves a spare), the order's save joins it to its item with `attachPhoto`, unused ones are cleared daily. `payments.ts` (PAY-1…7): Add payment and Money back (`POST /orders/:no/payments`, never more back than was paid, none in on a cancelled order), the owner's undo (`POST /orders/:no/payments/:id/undo`) and the hand-over (`POST /orders/:no/hand-over`: final amount, taking now and Delivered in one save, with `from` like a step tap). `finding.ts` (M4, reads only): `GET /orders?show=` with every filter's count (LIST-1), `GET /today` (TOD-1), `GET /search?q=` (SRCH-1, what the box means is `searchFor()` in `packages/domain/src/lists.ts`) and `GET /karigars/:id` (KAR-2). `queries.ts`: the order and customer rows with what is due and the newest note (`lastNote`), sorted by `orderBy`;
  - `settings.ts`: shop settings in the `settings` table (migration 0005), read by everyone (`GET /api/v1/settings`), changed by the owner; topic `settings`. The first is **Entering old orders** (MIG-1, D37; the code keeps the old name `paperBook`, `PUT /settings/paper-book`): while it's on, New order sends `paperBook: true` and `stepNow`, the order starts at that step with `from_paper_book`, and its advance is saved `before_go_live`;
  - `rates.ts` (RATE-1…4, D39, migration 0008): metal types in `metals` (ids `g24`, `g22`, `g18`, `silver`, then `m5`…; each with its rate unit `1g`/`10g`/`1kg`; hidden, never deleted; `GET/POST /metals`, `PUT /metals/:id`, owner only, topic `metals`) and the rates typed each day in `metal_rates` (insert-only, like payments; `POST /rates` by any staff, skipping a metal whose rate is unchanged; `GET /rates` is the board for Today: each shown metal's rate today and its last one before today; topic `rates`). `order_items.metal` refers to `metals`; `checkMetals()` refuses an unknown metal, and a hidden one on a new item. Each item keeps its booking rate (`rate`, `rate_unit`): a record only, no price is worked out. The units and `rateChange()` are in `packages/domain/src/metals.ts`;
  - `backup/` (BAK-1…4, D34): `backup.ts` does the work (pg_dump with the records counted from the same snapshot, restic into `JCOMS_BACKUP_DIR` = `repo/` + `password.txt` + `work/`; the weekly restore test into the spare database `<name>_restore_check`, which it empties first; restores take only the backed-up folder, as `id:/C/…/work`, because restic otherwise brings back folder permissions that block deleting); `backups.ts` schedules them (start, hourly, weekly test, at stop) and records each in `backup_runs` for the owner's status (`GET /api/v1/backups`, topic `backups`); `cli.ts` is `npm run backup -- init|now|check|list|restore`. Off unless `JCOMS_BACKUP_DIR`, `JCOMS_RESTIC` and `JCOMS_PG_BIN` are all set (they are in `laptop-shop.env` and the service); the tests need `npm run tools`;
  - `main.ts` opens `JCOMS_DATABASE_URL` at start (waits up to a minute) and refuses to start while migrations are pending. Without that variable it runs without sign-in and saving (warns).
- **Development database** (laptop only; `scripts/db.mjs`):
  - portable PostgreSQL 18.7 from the official EDB zip, all inside the git-ignored `data/`: binaries in `data/pg18/`, cluster in `data/pgdata/`, log in `data/postgres.log`;
  - `npm run db:setup` once (idempotent), then `db:start` / `db:stop` / `db:status` / `db:psql`; `npm run db:migrate` applies migrations;
  - listens on 127.0.0.1:**5433**; databases `jcoms` and `jcoms_test` (role `jcoms`); URLs and generated passwords in `data/dev.env`, which the server's dev, migrate and test scripts load;
  - database tests need it running (`npm run db:start`); they skip on a PC without `data/dev.env`, and they wipe only a database whose name ends in `_test`. The server's test files run one at a time (`apps/server/vitest.config.ts`) because they share `jcoms_test`;
  - the Edge checks need it too, since the server opens the database at start.
- **Database code** (`apps/server/src/db/`):
  - `schema.ts` (Kysely types) mirrors the migrations; change both together. Migrations are listed in `migrate.ts`; never edit one that has run at the shop, add a new one;
  - Kysely 0.29: `Migrator` comes from `kysely/migration`, not `kysely`;
  - order numbers come from the `counters` row `order_no`, moved on by a trigger inside the insert, so they never skip (ORD-7, D30, migration 0002); an order can't change its number (`JC003`). Never insert `order_no` yourself;
  - PostgreSQL enforces the money rules itself: `payments` and `order_history` are insert-only (error `JC001`); an undo must reverse its payment exactly, once (`JC002`, unique `reverses_payment_id`).
- **Money and weights in code:**
  - stored as branded whole numbers `Paise` and `Mg`;
  - the database uses `NUMERIC`; convert with `paiseFromDecimal`/`paiseToDecimal` and `gramsFromDecimal`/`gramsToDecimal`;
  - `numeric(12,2)` and `numeric(9,3)` round anything finer on the way in, so the server validates input with `parseRupees`/`parseGrams` before saving;
  - DATE columns come back as `'YYYY-MM-DD'` text (`connect.ts`), never a JS Date.
- **The look** (docs/DESIGN_SYSTEM.md):
  - colours only through the tokens in `apps/web/src/styles/tokens.css`, never raw hex or Tailwind palette classes in components (a test checks this);
  - show amounts and weights only through `<Money>` and `<Weight>`;
  - the maroon binding (D36): a maroon menu on a PC and a maroon top bar below 1000 px (`bg-binding`, text `text-on-binding`/`text-binding-ink-2`), then a grey page with white cards without edges (`Section`), no panel; one font, Bricolage Grotesque (`styles/fonts.css`); corners only `rounded-control`/`rounded-card`/`rounded-panel`/`rounded-full`, `shadow-menu` only on menus and dialogs, maroon the only strong colour (maroon text is `text-brand-ink`), Urgent (`UrgentTag`) the only solid maroon tag; no avatars, icon tiles or progress bars; order numbers only on the order page, in search results and in the New order message. The menu holds the search box on a PC (`useWide()`, `lib/use-wide.ts`), the top bar below 1000 px;
  - screens are in `apps/web/src/screens/`, picked by `lib/route.ts` from the address (`#new`, `#orders?show=late`, `#orders/1001`, `#orders/1001/edit`, `#customers/12`, `#karigars/3`); every list of orders has a query key starting `'orders'` (`orderKeys` in `lib/orders.ts`), so any change reloads them all; the search box is `components/shell/search-box.tsx` (cmdk); order data hooks and types in `lib/orders.ts`; the order form parts New order and Edit details share in `components/jcoms/order-form.tsx` (its `RateField` fills an item's booking rate from today's rate when `autoRate`, on New order but not while entering old orders; the metal is a controlled `<select>`, since the metals load after the form starts); metals and today's rates come from `lib/rates.ts`, shown beside Today's title, straight on the page, by `components/jcoms/rate-strip.tsx` (with the Set today's rate dialog), and the owner manages metals in Settings; "What" and the karigar are `ComboField`s (`components/ui/combo-field.tsx`, on cmdk: pick or type a new name, D38), also in Send to karigar; the salesperson is `SalespersonField` (chips of the sign-in list, `useSignInList()`; New order presets whoever is signed in); history lines in shop words in `lib/history.ts`; call notes (STA-7): `NoteDialog` in `screens/order-note.tsx` (opened by **Note the call** in the Ready line, an `action` of `Note`, or **Add a note** under History), the newest shown by `LastNote` on the order and `NoteLine` in `OrderRows` (not in `due` mode) and `OrderTable` (`components/jcoms/order-note.tsx`), their words in `lib/notes.ts`; the order page's Money section, Add payment, Undo and the hand-over form in `screens/order-money.tsx`, what is due in `orderMoney()` (`lib/orders.ts`, which also gives the URD part of what was paid for `MoneySummary`'s own URD line); photos are shrunk and sent by `lib/photo.ts` and picked with `PhotoPicker` (a form with pickers is wrapped in `PhotoSending` and saves with `SaveButton`, which waits for them);
  - parts are in `apps/web/src/components/` (`ui/` restyled shadcn, `jcoms/` our own, `shell/` the frame); imports use `@/` for `src/`; every part in every state is on the dev-only page http://localhost:5173/#/design.
- **Order steps:** change only through `applyStatus()`, with the actions `advance`, `back`, `hold`, `resume`, `cancel` and `reopen`. The codes are snake_case, e.g. `with_karigar`. Owner-only checks happen in the server, not in `domain`.
- **Tooling quirks:**
  - TypeScript is 7.x (native `tsc`);
  - npm gates install scripts (esbuild's postinstall is not approved, and builds work without it);
  - `npm install`/`npm ls` crash with "Cannot read properties of null (reading 'edgesOut' / 'location')" when the shell calls the drive `D:\` but the workspace links in `node_modules/@jcoms` point to `d:\` (VS Code's terminal). Run npm with the same drive-letter case the links were made with, e.g. from VS Code's terminal; `npm run` is not affected;
  - `@peculiar/x509` needs `import 'reflect-metadata'` before it loads (done at the top of `tls/certificates.ts`);
  - Vitest returns CSS files as "" unless `test.css` is on (it is, in `apps/web/vite.config.ts`), which the style tests need;
  - a Tailwind colour must not share a name with a type size: `text-input` is the 16 px size, so there is no `input` colour.

## Prototype and artifact

- `prototype/index.html` is published as the artifact **"Jewellery order book"**:
  - slug `6f82d29b-2939-4930-bb16-768b0db4fac1`;
  - https://claude.ai/artifact/EmeoKX8CA9WYSagKnUfhLL
- The artifact is **public**. Republish with `shared_live: "public"` and `artifact_title: "Jewellery order book"`, and tell the user that the change is live for anyone with the link.
- Keep the file and the artifact in sync: edit the file, then republish it.
- Structure (simple order book, since 11 Dec 2026):
  - vanilla JS; state `st` in localStorage `jcoms-demo-v3`; `seed()` sample data with dates relative to today; `fromV2()` converts data saved by the older demo (`jcoms-demo-v2`);
  - views `vToday`, `vOrders`, `vOrder`, `vNew`, `vCustomers`, `vCustomer`, `vKarigars`, `vKarigar`, `vSetup`, plus the `vSwitch` PIN dialog;
  - `nextState()` mirrors `applyStatus()` in `packages/domain`; money in paise and weights in mg, never floats;
  - `render()` redraws, `act()` handles every `data-a` action;
  - demo PINs: Owner 1111, Asha 2222, Kiran 3333; the "Connected" pill pretends the shop PC is off.
- `prototype/design-system.html` is published as the artifact **"JCOMS design system"**:
  - slug `ccb27d97-fe95-43e5-88b1-4c5cafde62bc`;
  - https://claude.ai/artifact/SH4Ssw652Xkh7UJEEYPvmH
  - **private** (owner only); republish with `publish_files` after editing the file, with no `shared_live`. If the user shares it, ask for its new read mode first;
  - one file, static: sample orders in `O`, tokens in `TOK` (contrast worked out on the page), mock-ups drawn by `shell()` inside `.frame` elements that use container queries, so a narrow frame shows the iPad and phone layouts;
  - keep its colours equal to `docs/DESIGN_SYSTEM.md` and, once it exists, `apps/web/src/styles/tokens.css`.

## Working habits

- When a decision is made or changed, update the PRD decision log **and** project-summary.md in the same change.
- When an open question is answered, move it out of PRD §11 into the relevant requirement.
- New requirements get an ID in the PRD (e.g. `PAY-8`).
