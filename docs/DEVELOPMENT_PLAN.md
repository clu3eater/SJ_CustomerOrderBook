# JCOMS — Development plan

**v2.0 · 11 December 2026** · Builds what [PRD.md](PRD.md) v2.0 specifies: the simple order book. Requirement IDs (e.g. `PAY-5`) point there.

## How we build

1. **Easy before complete.** Every screen is checked against one question: could a new staff member use it without training? If not, simplify it before adding anything.
2. **Thin slices, end to end.** Each milestone ends with something working from the database to the screen that can be shown to the owner.
3. **Rules before screens.** The rules for steps, money due, weights and dates live in `packages/domain`, are unit-tested, and are shared by the server and the screens.
4. **Build on the laptop, install at the shop.** All development and most testing happen on the developer's laptop, which stands in for the shop PC. The shop's own PC, network and iPad are used on planned visits (see [Work at the shop](#work-at-the-shop)).
5. **Nothing about money is ever edited or deleted.** Payments and step changes are insert-only from the first database migration.

## Code layout

```
package.json            npm workspaces; root scripts
tsconfig.base.json      strict TypeScript settings shared by every package
packages/
  domain/               shared rules: money, weights, metals, steps, money due, dates  (+ tests)
apps/
  server/               Fastify API on the shop PC; also serves the built screens       (+ tests)
    src/db/             Kysely schema types, migrations, database tests
    src/tls/            the shop's own HTTPS certificates (D29)
    src/live.ts         live updates (Server-Sent Events)
    laptop-shop.env     settings for `npm run shop`
  web/                  React screens for the PCs and the iPad (Vite)
docs/                   PRD, plan, summary, design system, background review
prototype/              the clickable demo (index.html; simple order book, earlier look)
                        and the design-system page (design-system.html)
scripts/db.mjs          development database on the laptop (portable PostgreSQL 18 in data/)
scripts/laptop-checks.mjs  the M0 checks (`npm run checks`), to repeat on the Windows 10 test machine in M5
scripts/tools.mjs       WinSW, restic, Node.js and the Visual C++ runtime, pinned versions and checksums (`npm run tools`)
scripts/service.mjs     PostgreSQL and the server as Windows services (`npm run service`)
data/                   git-ignored: PostgreSQL binaries, the dev cluster, dev.env, the shop certificates (tls/),
                        tools/ (WinSW, restic), service/ (WinSW settings and logs)
```

Added later: `scripts/package.mjs` and `scripts/shop/` (the shop PC installer, M5), Playwright end-to-end tests (M2).

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install everything (first time, or after pulling changes) |
| `npm run dev:server` | Start the server on http://127.0.0.1:4000, restarting on changes |
| `npm run dev:web` | Start the screens on http://localhost:5173 (passes `/api` to the server) |
| `npm test` | Run all tests |
| `npm run typecheck` | Check types in every package |
| `npm run check` | Types + tests. **Must pass before every commit** |
| `npm run build` | Production build of the screens |
| `npm run shop` | Build the screens and run the app the way the shop PC will: HTTPS on https://localhost:4443 with the shop certificate (made in `data/tls` on first start) |
| `npm run checks` | The laptop checks: certificate, Edge install, live updates through a forced stop, power cut while saving, backup → restore. Needs `npm run db:start`. `-- edge` or `-- database` runs one part; `-- trust` / `-- untrust` adds or removes the shop certificate on this PC |

| `npm run tools` | Download WinSW, restic, the shop's Node.js and Microsoft's Visual C++ runtime installer into `data/tools`, checked against their published checksums |
| `npm run package` | Make the shop PC's install package `dist/shop/JCOMS-<date>-<commit>.zip` (about 100 MB): the bundled server, the screens, PostgreSQL, Node.js, WinSW, restic and the installer in `scripts/shop/`. Needs `db:setup` and `tools` first |
| `npm run service -- plan` | What installing the Windows services would do. `install`, `test` and `uninstall` need an administrator terminal; `start`, `stop` and `status` don't. The services never start with Windows (D31) |

Run the two `dev` commands in two terminals.

## Milestones: one simple release (~13 weeks ≈ 3 months)

Estimates assume one developer working full-time. Weeks are working weeks.

| # | Weeks | What gets built | Done when | Settle first |
|---|---|---|---|---|
| **M0** Setup and checks | 2 | ✅ Repository, tooling, shared rules, server and screen skeletons, development database, Visit 1; HTTPS, Edge install, live updates through a restart, forced stop, backup → restore; server and PostgreSQL as Windows services, started by hand (D31) | The laptop runs the app the way the shop PC will | — |
| **M1** Foundations | 3 | Database; staff sign-in with name + PIN, owner/staff permissions (AUTH-1…3); order history (AUD-1); protection against saving twice; live updates; the app frame built from the design system ([DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)): menu, search box, "can't reach the shop PC" banner, light/dark | Two devices signed in as different people see each other's changes live; staff don't see owner-only buttons | — |
| **M2** Orders and steps | 3 | New order with items and iPad photos (ORD-1…7); customers created from it (CUS-1…3); karigar list (KAR-1); the order page with the step bar, back one step, on hold, cancel (STA-1…6) | A staff member enters an order from a slip in under a minute; a step tapped on the iPad shows on the PCs straight away | — |
| **M3** Money | 2 | Payments, undo, refunds, money due, final amount at delivery (PAY-1…7) | Double taps and Wi-Fi drops never save a payment twice; any order's money due can be explained line by line | — |
| **M4** Today and finding things | 1 | Today screen (TOD-1…2), search (SRCH-1), order filters (LIST-1), karigar page (KAR-2) | The owner can run the day from the Today screen | — |
| **M5** Install, backups, go-live | 2 + pilot | Backups (BAK-1…5); shop PC installer and safe updates, **tested on a Windows 10 Home VM**, including a "Start order book" desktop icon that works without an administrator password and nothing starting with Windows (D31); entering the open paper orders (MIG-1…2); staff training; a short time alongside the paper book | A backup restored onto a different PC works; the paper book is retired | Q19 (remote-access tool), by Visit 3 |

**After go-live, only if the shop asks** (PRD §8): simple reports, karigar metal tracking, price calculator, old gold valuation, design catalogue. Each one is a small milestone of its own.

## Status

**Now: M5, go-live.** M0 finished 12 Dec 2026, M1, M2 (apart from timing a slip entry on the iPad), M3 and M4 (apart from the owner trying a day on Today) on 12 Dec 2026. M5's software (backups, paper book entry, the shop PC installer, safe updates) was built and tested on a Windows 10 Home VM by 14 Dec 2026. **Next: Visit 2 and Visit 3 at the shop.**

- [x] Git repository, npm workspaces, strict TypeScript, Vitest
- [x] `packages/domain`: money (paise), weights (mg), metals and item types, order steps (including back one step), money due, Indian business dates. 78 tests, including the PDF's worked example
- [x] `apps/server`: Fastify with a health check that reports the shop date. 2 tests
- [x] `apps/web`: screen skeleton with the prototype's colours, menu and connection indicator
- [x] Shop Visit 1, 11 Dec 2026
- [x] Scope simplified to the plain order book (PRD v2.0, D20–D24)
- [x] Design system decided: Royal Burgundy palette, Swiss modernism, Tailwind + shadcn/ui (D27, D28). See [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)
- [x] Look changed to soft cards in maroon (D36, 14 Dec 2026), built into every screen. Still to show the owner at Visit 2
- [x] Design-system page with every screen in light and dark, checked for contrast and keyboard use, published as the private artifact "JCOMS design system" ([prototype/design-system.html](../prototype/design-system.html))
- [x] Design foundations in `apps/web`: tokens, Inter stored locally, Tailwind + shadcn/ui, the shared parts, the app frame, the app icon, the `#/design` reference page, and the contrast and no-raw-colour tests. Parts that belong to one screen come with it (DESIGN_SYSTEM.md §12)
- [ ] Show the design-system page to the owner
- [x] Development database on the laptop: portable PostgreSQL 18.7 in `data/` (`npm run db:setup`, `db:start`, `db:stop`), 11 Dec 2026
- [x] First schema (migration `0001-initial`): staff, sessions, customers, karigars, orders, items, payments and order history (both insert-only, enforced by PostgreSQL), save keys. 12 database tests
- [x] Laptop checks (`npm run checks`), 12 Dec 2026:
  - HTTPS with the shop's own certificate (D29); the server serves the built screens itself;
  - Edge can install the app (manifest, icons, HTTPS);
  - live updates (SSE): after a forced stop the screen shows "Can't reach the shop PC" within about 5 s, and after the restart it reconnects by itself and reloads its data. A PC that loses power without closing the connection is noticed within 40 s;
  - PostgreSQL stopped by force while saving: every confirmed save is kept, a half-done one disappears whole, and it recovers by itself;
  - backup → restore (`pg_dump`/`pg_restore`) gives an identical copy whose payments and history still refuse changes. The encrypted backups themselves (BAK-1…5) were built in M5.
- [x] Shop certificate trusted on the laptop and the app installed from Edge by hand, 12 Dec 2026. `npm run checks -- edge` passes with no workaround: padlock, no warning
- [x] Tools and libraries, 12 Dec 2026: WinSW 2.14.2 and restic 0.20.0 (`npm run tools`, checksums verified); TanStack Query (wired: everything reloads after a reconnect), React Hook Form, Zod
- [x] Order numbers with no gaps (ORD-7, D30), brought forward from M2 after the power-cut check showed the old numbering jumping: migration `0002-order-numbers`
- [x] Server and PostgreSQL as Windows services (`npm run service`), 12 Dec 2026: installed from an administrator terminal, both ran under Network Service and the server answered over HTTPS; the forced-stop test killed the server and WinSW had it back in about 8 s; uninstall removed both. Then changed to **started by hand** (D31): neither starts with Windows; `npm run service -- start` / `stop` work without administrator rights, and starting the server starts PostgreSQL first. Stopping both without administrator rights worked on 12 Dec 2026. **Still to check:** starting without administrator rights; otherwise on the Windows 10 VM in M5
- [x] Prototype simplified to PRD v2.0 and republished (11 Dec 2026). Still in the earlier look, not D28

**M1 progress:**

- [x] Staff, PINs and signing in (AUTH-1, AUTH-2), 12 Dec 2026:
  - the first person on a new shop PC sets up the owner, on the shop PC only;
  - the owner adds staff, sets new PINs and removes staff in Settings;
  - sign in by tapping a name and typing the PIN; Switch in the menu (or the name in the header on the iPad);
  - PINs stored scrambled (scrypt); 5 wrong PINs lock the name for 5 minutes;
  - the device stays signed in (a cookie holding a random token; the database keeps only its hash);
  - checked in Edge: setup, add staff, sign in, wrong PIN, switch, staff without Settings, iPad width, dark.
- [x] One save pipeline for every save from now on (`apps/server/src/saves.ts`), 12 Dec 2026, used by the staff list first:
  - **no double saves:** each save carries a save key; a repeat (double tap, retry after a Wi-Fi drop, two copies at the same moment) gets the first answer back and saves nothing;
  - **one transaction:** the change, its order history (AUD-1: what, who, when) and the key are saved together or not at all; a refused save leaves nothing;
  - **live updates:** after a save every device is told what changed and reloads just that. Checked in Edge with two devices: a new staff member appears on the other device's sign-in screen in about 0.2 s, and a removed one is signed out of their device straight away, without a reload.
- [x] Owner-only actions checked on the server (AUTH-3): `requireOwner`, used by the staff list; each owner-only action in M2–M3 uses the same check
- [x] The order history list on the order page (HistoryList), done with the order page in M2

**M2 progress:**

- [x] Karigars (KAR-1), 12 Dec 2026: the owner adds, changes and removes them on the Karigars screen; staff see the list without those buttons. Two karigars on the list can't share a name (migration `0003-karigar-names`); a removed one stays on their orders
- [x] New order (ORD-1…4, ORD-7), 12 Dec 2026: mobile first, then the name, items (what, metal, rough weight, size, notes), delivery date with quick picks (1 week, 2 weeks, 1 month), Urgent, karigar, the estimate and the advance with how it was paid. One save makes the customer if new, the order with its number, the items, the advance as a payment and the history. F2 opens it from anywhere
- [x] Known customers (ORD-4, CUS-3): 10 digits fill in the name with "Known customer · 1 open order · owes ₹22,000"; a number shared by a family lists the names to tap, or a new name makes a new customer
- [x] The order page (STA-1…6), 12 Dec 2026: the step bar with dates and the karigar, one line saying what to do next (Late, call to collect, on hold), the step buttons (Send to karigar, Mark Ready, Hand over to customer showing the money due, Back one step, Put on hold, Resume; Cancel order and Reopen for the owner), items, money, details and the history in shop words
- [x] Edit details (ORD-6): items, delivery date, Urgent, karigar, notes and estimate; each change goes in the history as "Delivery date Sat 19 Dec → Sat 26 Dec; Items changed". Items keep their id, ready for photos
- [x] Orders screen: the latest 50 orders, newest first, so any order can be opened on any device. Filters and search come in M4
- [x] Checked in Edge with two devices, 12 Dec 2026: an order entered on the iPad width; "Send to karigar" tapped there showed on the PC in about 0.2 s without a reload; both tapping Mark Ready at once moved it once, and the second was told "Someone just moved this order to Ready"; staff don't see Cancel order
- [x] Photos on items (ORD-2, D32), 12 Dec 2026: "Add photo" opens the iPad camera or library; the photo is shrunk to at most 1600 px and sent while the rest is typed (Save waits for it), then joins its item when the order is saved. Kept in PostgreSQL (migration `0004-photos`), so the backup holds them; ones never saved are cleared after a day. Tap a photo on the order page to see it large. Checked in Edge: a 3000 × 2000 picture went up as 1600 × 1067
- [x] Customers (CUS-1, CUS-2), 12 Dec 2026: the Customers screen lists the latest; the customer page shows their open orders, what they owe, all their orders, and notes such as ring size; Change details corrects the name, mobile or notes; New order for them fills in their number and picks them. The order page links to it
- [ ] Time a real slip entry on the iPad: under a minute (ORD-5). `npm run dev:ipad` makes the screens reachable from the iPad over the Wi-Fi for this

**M3 progress:**

- [x] Payments (PAY-1, PAY-2, PAY-5), 12 Dec 2026: **Add payment** on the order page (amount, how, optional reference); the money due follows straight away on every device. A double tap or a retry saves it once
- [x] Undo (PAY-4): the owner's **Undo** adds a reversing entry; the payment stays, struck through, "undone by Owner". Payments refuse changes in PostgreSQL itself
- [x] Money back (PAY-6): **Money in / Money back** in the same dialog; a cancelled order shows **Refund due** and only **Money back**, never more than was paid
- [x] Hand over to customer (STA-2, PAY-3): under the step bar, the final amount, taking now (follows what is due), how, and a line saying what is left; **Mark Delivered** saves it all at once. The owner corrects the final amount in Edit details; the history says "Handed over, final amount ₹34,500" and "Final amount ₹34,500 → ₹34,000"
- [x] Checked in Edge with two devices, 12 Dec 2026: a payment added on the iPad width showed on the PC at once without a reload; the owner's Undo struck it through on both; Asha never saw Undo; the hand-over took the last ₹24,500 and marked Delivered; ₹10,001 back on a cancelled order with ₹10,000 paid was refused under the amount
- [ ] Show the money on a real order to the owner (Visit 2): any order's due explained line by line

**M4 progress:**

- [x] Today (TOD-1), 12 Dec 2026: four figures (Late, Due today or tomorrow, Ready to collect, Money due on N orders) over four lists whose rows open the order; Late and Ready open the matching filter. Follows changes from other devices live
- [x] Orders with filters (LIST-1): Open, Late, Ready, Due this week, On hold, Delivered, Cancelled, All, each with its count, sorted by delivery date, with a Karigar column. The filter is in the address (`#orders?show=late`)
- [x] Search (SRCH-1): one box in the top bar of every screen; order number, part of a mobile or part of a name; arrow keys and Enter open a result, Esc clears, `/` jumps to it
- [x] Karigar page (KAR-2): from the Karigars list; the orders with them now, late ones first under their own heading
- [x] Checked in Edge with two devices, 12 Dec 2026: a late order entered on the iPad showed on the owner's Today about 0.3 s later without a reload; the Late filter, search by name, number and part of a mobile ("90799 971"), Enter and Esc, and the karigar page with its two late orders
- [ ] The owner runs a day from the Today screen (Visit 2 or the pilot)

**M5 progress:**

- [x] Entering old orders (MIG-1, MIG-2), 13 Dec 2026, called "Entering the paper book" until 14 Dec (D37): the owner's switch in Settings; while it's on, New order on every device shows a note, **Step now** (Booked, With karigar, Ready) and "Advance already paid", which is marked "paid before go-live". Switching it off refuses forms still open from before
- [x] Pick or type (D38), 14 Dec 2026: on New order, Edit details and Send to karigar, "What" and the karigar are picked from a list or typed; a new name joins the list with the save, so staff can add karigars. "Other" is gone from the items. Migration 0007 lets an item be any name up to 30 letters. Checked in a headless Edge against a throwaway server: the whole list on a tap, "Add …" for a new name, a name typed in another case becomes the listed one, the new names on both lists after saving, and Esc closes only the list in the Send to karigar box
- [x] Owner PIN reset (AUTH-4), 14 Dec 2026: "Reset owner PIN.cmd" in the package (administrator) asks for the new PIN twice, starts the order book if needed, and has the installed server's `owner-pin.mjs` save it: the owner unlocked and signed out everywhere. Tests in `auth.test.ts`, and the bundled command tried on the laptop against the test database (a bad PIN refused, the owner reset, their sessions ended)
- [ ] On the Windows 10 VM, follow the guide's "Everyday account without administrator rights" step (a Shop admin account, the everyday one made Standard User), then try "Reset owner PIN.cmd" and an update from the everyday account: Windows should ask for the Shop admin password
- [x] Metal rates (RATE-1…4, D39), 14 Dec 2026: the owner's metal types in Settings (add one with how its rate is written, per gram, per 10 g or per kg; hide one no longer used), today's rates typed by anyone on Today and shown at the top with the change since the last rate, and each item's booking rate filled in from today's rate on New order (not while entering old orders), shown on the order page. Migration 0008; rates are insert-only. Tests in `rates.test.ts`; checked in a headless Edge at PC, iPad and phone sizes, light and dark, which also caught the Metal list showing Gold 24K while the form held 22K (fixed: the list is now controlled)
- [ ] Show the rate strip and the booking rate to the owner (Visit 2): does the shop write gold per 10 g and silver per kg, and which metals does it need?
- [x] Asked for by the shop after seeing the app, built 15 Dec 2026:
  - **Salesperson** (ORD-8, D42): one-tap choices of the staff list on New order and Edit details, starting with whoever is signed in; shown under Details on the order page; a change goes in the history. Migration `0009-salesperson` gives older orders the person who entered them, and fills it in for any order saved without one;
  - **URD** (PAY-8, D43): New order's Money takes URD (old gold or silver taken in exchange) apart from the advance, saved as two payments; the method "Old gold" is now called URD (its id stays `old_gold`); the order's Money shows URD on its own line;
  - **Note the call** (STA-7, D44): a button beside "Call … to collect" on a Ready order (and *Add a note* under History on any open order) takes what the customer said and the day they'll come (quick picks Today, Tomorrow, In 2 days, In a week). Notes are history lines of kind `note` (migration `0010-order-notes`); the newest shows on the order, under each order on Today (not Money due), in the order list and on the customer page, amber once the day has passed.
  - Tests in `orders.test.ts`, `paper-book.test.ts`, `db.test.ts` and the domain and history tests. Checked in a headless Edge against the throwaway test database: the order page's Money (Estimate ₹1,00,000, URD ₹20,000, Paid ₹5,000, Due ₹75,000), the history ("URD ₹20,000"), Details (Salesperson Asha, entered by Owner), New order at PC and iPad widths, and Edit details with Asha picked
  - Note the call: tests in `orders.test.ts` (both notes kept, the newest on Today, refusals, none once delivered), the domain, history and `notes.test.ts`. Checked in a headless Edge at PC, iPad and phone sizes: the order page with the button and the newest note, the dialog (with the "write what they said, or pick the day" refusal), Today, the order list and the customer page; this caught a long note hiding the day (the day now comes first) and the note widening the customer page's table on a phone (fixed)
- [ ] Show the salesperson, URD and Note the call to the owner and staff before go-live: is "URD taken" the shop's word, does every salesperson have a name on the staff list, and is one note per call enough?
- [x] An order with an advance and no estimate no longer says "Refund due": Due reads "Set at hand-over" until a final amount is set; Refund due only once the amount is settled (PAY-2, PAY-6)
- [x] Checked in Edge with two devices, 13 Dec 2026: the owner switched it on and the iPad's New order changed straight away without a reload; With karigar without a karigar was refused under the karigar field; the order saved at With karigar, Late, with "Entered from the paper book, at With karigar" and "Advance ₹8,000, Cash, paid before go-live"; switched off, New order went back to normal
- [x] Backups on the shop PC (BAK-1…4, D34), 13 Dec 2026: `pg_dump` of the database, with its records counted from the same moment, kept encrypted by restic in one folder (`JCOMS_BACKUP_DIR`) with the shop certificates. At start if the last copy is over an hour old, every hour, and at stop (capped at 15 s). Every week the latest copy is restored into a spare database (`…_restore_check`) and its records counted against the copy; old copies thinned to hourly for 2 days, daily for 2 months, weekly for a year, then monthly. The owner sees "Backups OK, last copy …" on Today and in Settings (with Back up now), or a warning on top of Today when a copy failed, is over 2 hours old or the weekly check failed
- [x] `npm run backup -- init | now | check | list | restore`: `init` makes the repository and prints the password to write down (BAK-5); `restore` puts a copy into an **empty** database only, and the certificates back if the PC has none, for moving to a new PC
- [x] Tried on the laptop, 13 Dec 2026: set up, a copy of the development database, the restore test matched, and a restore into an empty spare database brought back the same 8 orders and 14 payments and the certificates; a second restore into the now-full database was refused
- [ ] The copy at stop when **Windows shuts down**: WinSW passes on the stop, but Windows gives services only a few seconds then. Check on the Windows 10 VM; the hourly copies are the main guarantee
- [x] Copies under the service's own Network Service account: the copy at start ran on the VM, 14 Dec 2026 (the owner's Settings showed "Backups OK, last copy Mon 14 Dec, 09:51")
- [ ] The weekly restore test under Network Service (Visit 3, or leave the VM running a week)
- [x] Windows 10 Home test machine `SHOP` in VirtualBox 7.2.22 on the laptop (disk on D:), 13 Dec 2026. VirtualBox only runs at normal speed with the laptop's own hypervisor off, so for these tests **Memory integrity is switched off**, virtualization-based security is off (`EnableVirtualizationBasedSecurity` = 0 under `HKLM\SYSTEM\CurrentControlSet\Control\DeviceGuard`, was 1) and `bcdedit /set hypervisorlaunchtype off` is set
- [ ] **After the VM tests:** switch Memory integrity back on (Windows Security → Device security → Core isolation), and in an administrator terminal run `bcdedit /set hypervisorlaunchtype auto` and `reg add "HKLM\SYSTEM\CurrentControlSet\Control\DeviceGuard" /v EnableVirtualizationBasedSecurity /t REG_DWORD /d 1 /f`, then restart the laptop
- [x] Shop PC installer (`npm run package`, `scripts/shop/`), tested on the Windows 10 Home 22H2 VM, 14 Dec 2026: "Install order book.cmd" asked for administrator rights once and set everything up. Then, as an ordinary user without administrator rights:
  - both services under Network Service, started by hand, the server depending on the database; the database on 127.0.0.1:5433 only, the order book on port 443;
  - the shop certificate trusted by Windows (checked without skipping verification), the data folder closed to the user;
  - the user stopped both services; the desktop icon "Start order book" started them again and opened Edge at https://localhost with the padlock, and the owner set-up worked.
- [x] Found by the VM test: PostgreSQL's programs need Microsoft's Visual C++ runtime (`vcruntime140.dll`, `vcruntime140_1.dll`, `msvcp140.dll`), which a fresh Windows 10 lacks, so initdb couldn't start. The package now carries Microsoft's signed installer (14.44, pinned in `npm run tools`) and the installer runs it silently first
- [x] **Fast startup** (on by default in Windows 10) makes "Shut down" hibernate the services instead of stopping them, so the order book would be running again at the next power-on (against D31). Decided 14 Dec 2026 (D35): the installer switches it off and remembers the setting; uninstall puts it back. The VM can't hibernate, so check at Visit 3 that a Shut down and power-on leaves the order book stopped
- [x] Safe updates (`scripts/shop/update.mjs`), 14 Dec 2026: the new package's "Install order book.cmd" updates a PC that already has the order book. A backup copy first (by the installed version, its id kept); both services stopped; the old program moved aside to `C:\Program Files\JCOMS.previous`; the new one copied in; the tables updated (one transaction); the order book started and checked to answer with the new version. Anything failing after the move puts the old program back, and the database too from that copy if the tables had changed
- [x] Tested on the VM, 14 Dec 2026, with `--test-fail copied | migrated | started` (fails on purpose at that point): all three rolled back by themselves, the old version answering with the owner's account intact, the second one also putting the database back from its copy; then the real update ran in about 30 s. Test builds now carry the build time in their version (`…-changed-1013`), so an update can tell them apart
- [x] Uninstall and a fresh install on the VM, 14 Dec 2026: uninstall removed both services, the firewall rule, the icon, the certificate's trust and the program, kept the data and put Fast startup back on; installing again over the kept data was refused; uninstall with `--delete-data` removed the data; a fresh install then ran with √ marks and a straight password box. The Visual C++ runtime is skipped when Windows already has that version or a newer one
- [x] Found by the VM test: an update whose new version never started (the VM was slow then; Windows recorded no reason). The roll-back worked for real. Starting a service is now checked and retried: the database first, until Windows says it runs, then the order book; a refusal shows Windows' reason. The desktop icon starts them the same way
- [x] The update test again with that change, 14 Dec 2026: two roll-backs on purpose and the real update passed, the test owner intact each time. In the third run the VM froze for minutes (VirtualBox's log: "VT-x is not available", so it ran in its slow fallback mode the whole time); the new database had started, but the wait ran out, and the update rolled back safely. Every wait now looks once more before it gives up, as a frozen PC's clock jumps past the deadline

## Work at the shop

The laptop is for development only; the app never runs for real on it. These are the things that **can only be done at the shop**. Everything else is done on the laptop.

### Visit 1 — Site check ✅ done 11 Dec 2026

Everything checked out. Findings:
- **Shop PC:** noted as Windows 10 Home; on 15 Dec 2026 the developer learned it is **Windows 10 Pro** (D41). What that changes is under [Windows 10 Pro on the shop PC](#windows-10-pro-on-the-shop-pc).
- **Devices:** 3 PCs (the main one + 2 others) and 1 iPad.
- **Internet:** the shop PC has internet (D18).
- **Orders:** about 8–10 new orders a day. That means roughly 100–300 open at go-live, if orders take 2–4 weeks.
- **Billing:** ACME Pro. The app has no link to it (D20).

### Visit 2 — Demo (after M3, optional but recommended, about 1 hour)

Show the working app on the laptop to the owner and staff. Let them enter an order from a real slip, move it along, and take a payment. Anything that confuses them gets simplified before go-live.

**Asked for after seeing the app** (reported 15 Dec 2026, built the same day; see M5 progress): the salesperson on each order (D42), URD beside the advance (D43), and a note after calling a customer whose order is ready (D44).

### Visit 3 — Install and go-live (M5, about half a day, plus data entry)

The official set-up. Nothing from the laptop or the test VM goes to the shop: the installer starts the shop PC fresh, with an empty database (orders from 1001), its own certificate and its own backup password. The laptop stays the place where updates are built. Printed step by step, with checkboxes, a daily card and a sign-off sheet: [JCOMS-shop-setup-guide.pdf](JCOMS-shop-setup-guide.pdf) (source [shop-setup-guide.html](shop-setup-guide.html); print it again with headless Edge after changing it).

**Before going:**
- Build the package from a commit: `npm run package` gives `dist/shop/JCOMS-<date>-<commit>.zip`, with no `-changed` in its name. Copy it to a USB stick.
- Bring the shop PC's Windows administrator password, the router's login, an envelope for the backup password and the BitLocker recovery key, the iPad's passcode and the karigar list.
- Agree with the owner whether this is the real start or a trial. Order numbers never skip, so test orders use up numbers; to start again empty, uninstall with `--delete-data` and install again (about 15 minutes, and a new backup password).
- Best with the owner there, on a day the shop is closed or 2–3 hours before opening. Visit 2 can be the first hour of the same day.

**At the shop:**

1. **The shop PC first:** check it is Windows 10 Pro (D41) on 22H2 and enrol it in the free security updates (ESU, D33), from an administrator account; a PC joined to a company domain or managed by an IT company isn't offered them. Reserve its current address on the router (DHCP reservation), so the other devices always find it at the same address; set its network to **Private**; set Windows Update's active hours over shop hours; turn on **BitLocker** (if the PC has a TPM) and put its printed recovery key in the envelope. Last, add a **Shop admin** account (administrator, password kept by the owner) and make the everyday account a **Standard User**, so only the owner can install, update or reset the owner's PIN (AUTH-4).
2. **Install:** unzip the package onto the desktop, double-click "Install order book.cmd", type the Shop admin password. Write the backup password on paper, seal it in the envelope with the BitLocker key and give it to the owner (BAK-5). Note the address it gives for the other devices (`https://<address>/`) and the certificate code it shows. The server's certificate always includes the PC's current addresses, so no address needs typing in.
3. **The owner:** double-click "Start order book"; in Edge, set up the owner and their PIN. This only works on the shop PC itself.
4. **The other 2 PCs:** in Edge, open `https://<address>/shop-certificate.crt` (Edge warns the first time: Advanced → Continue). Open the file → Install Certificate → Current User → Trusted Root Certification Authorities. Check its Thumbprint (Details tab) starts with the code from step 2. Close Edge completely, open `https://<address>/` and check the padlock, then ⋯ → Apps → Install this site as an app (D7).
5. **The iPad,** on the shop's normal Wi-Fi (not a guest network, which keeps devices apart): in Safari, open `https://<address>/shop-certificate.crt` (Show Details → visit this website), allow the profile; Settings → Profile Downloaded → Install; Settings → General → About → Certificate Trust Settings → turn the JCOMS certificate on. Then open `https://<address>/` → Share → Add to Home Screen.
6. **People and lists:** the owner adds the staff with their PINs, and the karigars; checks the metal types in Settings and types today's rates on Today. Sign in once on every device. Enter one order on the iPad and check it appears on the PCs straight away; time a real slip entry (under a minute, ORD-5).
7. **Checks before leaving:** the owner's Settings shows "Backups OK"; Shut down the shop PC and switch it on again: the order book must stay stopped until "Start order book" is clicked (D35); show the owner and staff the morning routine: the shop PC's icon first, then the other devices work (D31).
8. **The old orders** (open in the paper book): the owner turns on Settings → "Start entering old orders" (MIG-1). Roughly 100–300 orders at under a minute each is about 2–5 hours of typing: share it across all 4 devices over a few days, then switch it off.
9. **Run alongside the paper book** for a short time (the pilot), then stop the paper book.
10. **After the first week** (remotely or on the next visit): the weekly restore test has passed under the service's account (BAK-3), shown in the owner's Settings.

### Windows 10 Pro on the shop PC

Visit 1 noted Windows 10 Home; the PC turned out to run **Pro** (D41, 15 Dec 2026). Pro has everything Home has, so nothing built or tested changes. The app still relies on no Pro-only feature, so it would run the same on a Home PC (a replacement PC, say).

| What | Effect on the plan |
|---|---|
| **Security updates end 12 Oct 2027.** Only with the free consumer ESU enrolment, and only on version 22H2 | Go-live is around March–April 2027, so the PC would lose updates about 6 months later. **Decided (D33):** it stays on Windows 10. At Visit 3, make sure the PC is on 22H2 and enrolled in ESU. Pro qualifies, but enrolment is offered only from an administrator account, and not on a PC joined to a company domain (Active Directory or Microsoft Entra) or managed by an IT company (MDM), which Pro PCs set up by a vendor sometimes are |
| **PostgreSQL 18's installer is officially tested on Windows Server only** | It is expected to work on desktop Windows, but we test it ourselves. The shop installer sets up PostgreSQL from its zip files and registers it as a service, so it doesn't depend on the official installer's checks |
| **Node.js** | The installer bundles one fixed Node.js version, chosen after testing it on Windows 10. The code works on Node 24 or newer |
| **BitLocker** | Turned on at Visit 3, so a stolen PC doesn't give away customer details (it needs a TPM; without one it stays off). Its recovery key is printed and sealed in the envelope with the backup password: if Windows ever asks for it (after a BIOS update or a hardware change) and nobody has it, the data and the backups on the same disk are lost (D34). Backups are encrypted either way |
| **Remote Desktop and Group Policy** are there, but unused | Remote Desktop doesn't let the owner approve each session (D18) and would open the PC to the internet; remote support uses a separate remote-access tool (see Updates below). Windows Update is kept out of shop hours with active hours, which Home has too |
| **Testing before Visit 3** | The laptop runs Windows 11, so in M5 the installer was tested on a **Windows 10 Home 22H2 virtual machine** (VirtualBox). Home has everything the installer uses, so that covers Pro |

### Updates after go-live

The shop PC has internet (D18), so updates and support can be done **remotely**:
- **The tool:** a remote-access tool, set so the owner approves each session (no unattended access). Still to choose (Q19); not needed to install. Until it is chosen, updates are put in at the shop from a USB stick, the same way.
- **The update itself:** the update runs the installer's safe update procedure: automatic backup first, then automatic roll-back if anything fails.
- **The app stays offline:** it never needs the internet itself.

## Choices made while setting up

Say if you want any changed.

| Choice | Why |
|---|---|
| **npm workspaces**, not pnpm | Comes with Node; nothing extra to install |
| **Vitest** for tests | Fast, works with TypeScript and Vite without setup |
| **Money and weights in code** as whole paise and milligrams | Exact. The database stores `NUMERIC` (D4); converters in `domain` turn one into the other with no rounding |
| **Step codes** `booked`, `with_karigar`, `ready`, `delivered`, `on_hold`, `cancelled` | PRD STA-1…4 (D21) |
| **Node 24 or newer** | The laptop has Node 26 |
| **Tailwind CSS v4 + shadcn/ui**, restyled to the design system (D27) | shadcn's Radix parts handle keyboard and focus correctly for dialogs, menus and search; any future developer will know it. The colours and sizes live in CSS variables, so the look is changed in one place |
| **@fastify/static** to serve the built screens | Fastify's own plugin. One address for the screens and the API, so no cross-site settings are needed |
| **@peculiar/x509** (with `reflect-metadata`) for the shop certificate (D29) | Makes certificates with Node's own cryptography, so the shop PC needs no OpenSSL or extra programs. The name limits are added by our own code and proven by a test |
| **TanStack Query** for server data on the screens | Loading, caching and reloading in one place; live updates just tell it what changed, and a reconnect reloads everything |
| **React Hook Form + Zod** for forms | Handles the New order form's list of items without re-drawing on every key; Zod lives in `packages/domain` so the screens and the server check input with the same rules |
| **Kysely migrations** | Already in use; listed in code (`migrate.ts`), so the shop build has nothing to find on disk |
| **restic** 0.20.0 for backups (BAK-1…5, M5) | One program for encrypted, checked backups on the shop PC (D34); restores are easy to test |
| **WinSW** 2.14.2 (self-contained build) to run the server as a Windows service | Windows 10 has no built-in way to run Node.js as a service; WinSW restarts it if it fails and keeps rolling logs. PostgreSQL uses its own `pg_ctl register` |

Confirmed 12 Dec 2026 (the four that were "to confirm at the start of M1").

## Definition of done (every feature)

- **No training needed:** a new staff member could use it. Fewer fields and fewer taps beat more options.
- **PRD matches the code:** it has a requirement ID in the PRD, and the PRD says the same thing as the code.
- **Rules are tested:** any rule lives in `packages/domain` with tests.
- **Server is tested:** the main path **and** the owner/staff permission check.
- **Works everywhere:** mouse and keyboard on a PC, touch at iPad width, light and dark themes.
- **Looks right:** built from the parts and colours in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), with no colours typed straight into a screen. Checked with the keyboard alone and at 200% zoom.
- **Checks pass:** `npm run check`.
- **Decisions recorded:** if a decision changed, the PRD decision log and project-summary.md are updated in the same change.

## Risks to watch

| Risk | What we do |
|---|---|
| The app grows complicated again | Every new request is checked against "easy before complete"; extras wait until after go-live (PRD §8) |
| The shop PC is switched off by mistake during the day | Clear "can't reach the shop PC" banner; unsaved entries are kept; staff told at go-live |
| Nobody starts the order book in the morning, or after a power cut (D31) | One "Start order book" icon on the shop PC's desktop, shown to everyone at go-live; the "can't reach the shop PC" banner on the other devices is the reminder |
| Open orders in the paper book at go-live | Entered with the normal New order screen over a few days before go-live |
| The iPad certificate setup confuses staff | Done once by the developer at Visit 3; a one-page guide with screenshots |
| The shop PC's Windows 10 loses security updates in Oct 2027 Decided to stay (D33); the installer and backup/restore make moving to a new PC a routine job if that changes |
