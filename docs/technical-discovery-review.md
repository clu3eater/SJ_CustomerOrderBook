# JCOMS — Technical Discovery & Architecture Review

**Jewellery Customer Order Management System** · Review v0.4 · 10 December 2026
**Status:** Background only. **What is final now lives in [project-summary.md](project-summary.md)**; where the two differ, the summary wins. No code has been written or initialized.

**Inputs reviewed**

- `Jewellery_Order_Management_Client_Review_v2.pdf`: the client requirements review, v0.2 (12 pages, 5 wireframes).
- The project brief (shop-LAN deployment, iPad PWA, proposed stack). It supersedes the PDF on deployment.

**Legend**

| Tag | Meaning |
|---|---|
| [PDF] | Stated in the requirements PDF |
| [Brief] | Stated in the project brief |
| [Assumption] | My assumption; must be validated |
| [Rec] | My recommendation |
| [Verify] | Needs confirmation from the client, their CA (chartered accountant), or a prototype |

> **Update (v0.3):** the owner has confirmed the PDF's requirements as approved, so no separate client sign-off is needed (D6). The PDF still leaves some business *rules* open (rate lock, making charges, exchange valuation…). Those will be asked directly, one module at a time, just before that module is built.

### Decision log

| # | Date | Decision | By |
|---|---|---|---|
| D1 | 2026-12-10 | Backend: **TypeScript + Fastify + Kysely**. Rust/Axum dropped: the owner has never used Rust, and TypeScript is far easier to read and fix later | Owner |
| D2 | 2026-12-10 | Real-time updates via **SSE + outbox**, not WebSockets | Owner |
| D3 | 2026-12-10 | ~~Documents via HTML/CSS print templates~~: **superseded by D5** (no printing in scope) | — |
| D4 | 2026-12-10 | ~~Integer paise/mg~~ **Revised:** weights stored as exact decimals to 0.001 g (PostgreSQL `NUMERIC`, 3 places), money as exact decimals to the paisa (2 places); never floating point | Owner |
| D5 | 2026-12-10 | **Internal tool only, for the owner and staff.** No printing, no customer documents, no customer messaging | Owner |
| D6 | 2026-12-10 | PDF requirements treated as **approved**; no separate client sign-off | Owner |
| D7 | 2026-12-10 | **No Tauri/Electron.** Windows PCs install the web app from Microsoft Edge (own window, desktop icon). Only the host PC gets an installer | Follows from D5 |
| D8 | 2026-12-10 | **There is no dedicated server.** The host is the owner's existing shop Windows PC, **on during shop hours and off at night** | Owner |
| D9 | 2026-12-10 | The shop **already has a UPS**; the host PC runs on it | Owner |
| D10 | 2026-12-10 | **English only.** No Hindi/Marathi; i18next and Devanagari fonts are removed from the stack | Owner |
| D11 | 2026-12-10 | **Final bills stay outside the app** (other billing software, sometimes by hand). The order stores the bill reference (software bill no. or handwritten book/page) and the final amount. The app's price calculator is for **estimates** | Owner |
| D12 | 2026-12-10 | The app **records payments**: advance, part payments, balance due | Owner |
| D13 | 2026-12-10 | **Phased delivery:** Phase 1 order tracking, then Phase 2 | Owner |

---

## Scope update (v0.3), 10 December 2026

**This section overrides anything below that conflicts with it.** Sections A–J and the appendices are the v0.2 review, kept for reference.

### What changed

- The app is an **internal tool**: the owner and staff record orders and check their status and details. Customers never see it and never receive anything from it.
- **No printing** of any kind.
- The PDF's requirements are approved as written.
- The host is the shop PC that is already on during shop hours.

### Removed from scope

| PDF item | Status |
|---|---|
| Billing & printing: booking slips, advance/payment receipts, quotations, karigar job cards, final invoices, exchange receipts, delivery acknowledgments, customer statements | **Removed** (D5) |
| Document branding; A4/A5/thermal printing; PDF export of documents | **Removed** (D5) |
| WhatsApp/SMS messages to customers | **Removed** (D5) |

### Removed from the architecture

- **Desktop shell:** the Tauri/Electron shell (C.2) is gone. Windows PCs use the Edge-installed web app (D7).
- **Printing:** HTML print templates, pdfmake, server-side PDF, printing prototype P1 and the "print at counter" relay (C.3, E.6) are gone.
- **Invoicing tables:** GST invoice tables, gap-free invoice series, credit notes and the print log (F.2, F.6) are gone. Order and payment numbers stay, but gaps in them no longer matter.
- **Document extras:** the "DUPLICATE" watermark, terms & conditions on slips, delivery signature capture and click-to-WhatsApp (H.1, H.2) are gone.
- **Languages:** English only (D10). i18next, the Devanagari fonts and cross-script search are gone.
- **Final billing:** final GST billing stays in the shop's billing software (D11). The app does not calculate final invoices.

### Unchanged

- Customers.
- Orders with items, photos and status history.
- Daily metal rates; pricing.
- Payment records (advance, part payments, balance).
- Old-metal exchange records.
- Karigar jobs and the metal ledger.
- Design catalogue.
- In-app reminders; on-screen reports.
- Users, roles and audit log.
- Live updates across PCs and iPads; iPad PWA; HTTPS on the LAN; backups.

### Changed because the host PC is off at night

- **Backups:** hourly during shop hours, plus a final backup when the PC shuts down. If a shutdown is missed, a backup runs at the next start-up. The offsite copy uploads during the day.
- **Restore test:** the weekly automatic restore test runs in the background during shop hours.
- **Nothing runs overnight.** Reminders are calculated when the app is opened.
- **Power cuts:** the shop's UPS covers them (D9). The host PC must stay plugged into it.

### Owner answers (resolved)

1. **Final bills:** made in other billing software, sometimes by hand. The order stores the bill reference and final amount (D11).
2. **Payments:** recorded in the app (D12).
3. **Phasing:** phased (D13).

**Still to ask when building the payments part:** does the billing software also record advances? If it does, we must decide where advances are entered, so staff don't type them twice.

The business rules in B.2 (rates, making charges, exchange, karigar metal…) will be asked one module at a time. Where shops commonly differ, the rule becomes a setting instead of hard-coded behaviour.

### Revised plan [Rec]

| Phase | Contents | Estimate |
|---|---|---|
| **Phase 1: order tracking** | Prototypes (iPad app + HTTPS, host services, live updates, backup/restore); users & roles; customers; daily rates; orders with items, photos and status history; advances and balance due; Today screen and search; live updates on all devices; backups | **~4 months** |
| **Phase 2: the rest** | Karigar jobs and metal ledger; old-metal exchange; automatic estimate calculator; design catalogue; reports | **~2–3 months** |

The estimate assumes one experienced full-time developer. The total is ~6–7 months, down from ~8–9.

### Risks after this change

Printing was the biggest risk, and it is gone. The remaining risks:

1. The host PC is switched off by mistake during the day. The UPS covers power cuts.
2. Business rules are not yet written down.
3. The orders currently open in the paper book must be entered on go-live day.

---

## Executive summary

1. **The scope is sound, but bigger than it looks.** The PDF's 17 record types become ~45 tables. The difficulty is not CRUD. It is five areas full of business rules: **pricing and rate locks, the payment ledger, old-metal exchange, karigar fine-metal reconciliation, and gap-free GST invoicing.** Each needs client and accountant decisions before the schema is designed.
2. **Nothing is client-approved yet.** Run one structured workshop using the questionnaire in [Appendix B](#appendix-b--client-questionnaire) before Milestone 1.
3. **Keep** React/TS/Vite, Tailwind, TanStack Query/Table, React Hook Form + Zod, i18next, PostgreSQL, the modular monolith, Argon2id, and a PWA for iPad.
4. **Backend: TypeScript + Fastify (decided, D1).** The app is heavy on CRUD and business rules, not compute. With one language, the same pricing engine and validation schemas drive both the instant on-screen estimate and the authoritative server check. Section C.1 sets out the trade.
5. **Windows client: change Tauri's role.** Make it a *thin shell that loads the UI from the host*, not an app with its own bundled copy of the frontend. Every device then always runs the same version as the server. Whether the shell is needed at all is a **printing** question, to be settled by a prototype. An Edge-installed PWA is the zero-cost fallback. Use Electron only if WebView2 printing fails that prototype.
6. **Replace pdfmake.** It very likely mis-renders Hindi/Marathi conjuncts because it does no complex-script shaping [Verify]. Use **HTML/CSS print templates rendered by the browser engine** for every document (A4, A5, 80 mm). Browser engines shape Devanagari correctly, and one template system then covers screen preview, print and PDF.
7. **Replace WebSockets with Server-Sent Events (SSE) fed by a database outbox.** Clients only need one-way "something changed" signals. SSE has built-in reconnect and resume.
8. **HTTPS on the LAN: use a private certificate authority (CA) generated on the host.** Install its root certificate once per device; the server renews its own certificate automatically. A public certificate would tie name resolution to the internet, which conflicts with the "no internet needed" requirement.
9. **Money and weight as integers:** paise, milligrams, fineness in parts per thousand (916), percentages in basis points. Store rates **exactly as quoted, with their unit** (per g, per 10 g, per kg) **and side** (selling vs buying).
10. **Top risks:**
    - **Printing:** iPad printing and one-click counter printing.
    - **The host PC:** it is a single point of failure.
    - **Undefined business rules:** rate lock, tax treatment of exchange, cancellations.
    - **Cash and PAN compliance.**
    - **Go-live migration:** moving open paper orders, with their advances, into the system.
11. **Do not build offline sync.** Spend the effort on making the host resilient (UPS, verified backups, a standby PC). Offline writes on client devices would conflict with gap-free invoice numbers, rate locks and cash limits.
12. **Realistic timeline:** about **8–9 months to go-live** for one experienced full-time developer. That includes 3 weeks of prototypes and a parallel-run pilot.

---

## A. Project understanding

### A.1 The business

- **What the shop is.** A walk-in jewellery shop dealing in gold and silver, with a large share of **made-to-order** work. Today it runs on a handwritten order book, calculator arithmetic, and (I assume) a separate karigar notebook [Assumption].
- **How a price is built.** A sale price has several parts:
  - **metal value:** weight × the day's rate for that purity;
  - **making charges** and **wastage** (value addition);
  - **stones**;
  - **tax**;
  - less any **advance** and any **old-gold exchange credit**.
- **Where margin hides.** Margin comes from making charges, wastage, the buy/sell rate spread, and how much wastage karigars are allowed. That makes **rate integrity** and **karigar metal reconciliation** business-critical, not optional admin features. A 0.5 g discrepancy per job adds up quickly.
- **What goes wrong with paper.** Disputes over what rate was promised, what advance was paid, and what weight was handed to the karigar. The system's core value is **making every rupee and every milligram traceable.**

### A.2 Users

| Role | Device | What they do | What they need most |
|---|---|---|---|
| Owner | Counter PC, possibly iPad | Sets daily rates; approves discounts, cancellations and refunds; reads reports; responsible for backups | To trust the numbers; to approve from whichever device is nearby |
| Counter staff / salesperson | Counter PC; iPad on the floor | Bookings, showing designs, taking payments, deliveries | Speed, few steps, little training; possibly a Hindi/Marathi UI [Verify] |
| Accountant | PC, possibly part-time | Payment records, reconciliation, tax data, exports | Exact figures, exports, read access |
| Karigar (goldsmith) | **Not an app user** | Receives job cards and metal; returns items | A clear printed job card, possibly in Marathi/Hindi [Verify] |
| Customer | **Not an app user** | Receives slips, receipts, invoices | Clear, trustworthy documents; later WhatsApp |

### A.3 Core workflow as I understand it

```
Customer walks in
 └─ find customer by mobile, or create
     └─ book order: 1..n items (design or photo, metal & purity, est. weight, size, stones, engraving)
         ├─ rate basis: lock now  |  rate on delivery day        [rules to be confirmed]
         ├─ estimate (metal + wastage + making + stones + tax)
         ├─ advance (cash / UPI / card / bank / old-gold exchange)
         └─ print: booking slip + advance receipt
 └─ design approval (photo/sketch sign-off)
 └─ karigar job: job card, metal issued (weight + purity)
 └─ karigar returns item (+ unused metal / scrap) → reconcile weight
 └─ QC & final weighing → hallmarking / HUID (where applicable) → READY → tell customer
 └─ final price on actual weight → final invoice → collect balance
 └─ deliver → delivery acknowledgment

Side flows: repairs · modifications · cancellations & refunds · karigar payments ·
            daily rate entry · day-end cash/collection check
```

### A.4 Deployment as understood

The deployment follows the brief, which supersedes the PDF.

- **The host.** One Windows PC on the shop LAN runs PostgreSQL, the backend, file storage, UI hosting and real-time events.
- **Clients.** Other Windows PCs and iPads connect over Wi-Fi or Ethernet.
- **No internet dependency.** The internet is not needed for daily work.
- **Host down means the system is down.** You have accepted this.

### A.5 Business-level success criteria (proposed)

- A trained staff member books a one-item order with an advance in **under 2 minutes**.
- Any customer balance, or any karigar's metal balance, can be **explained line by line**.
- **Zero** duplicate payments, zero gaps in invoice numbers, and zero silent edits to financial records.
- After a host restart or Wi-Fi drop, clients **recover on their own within ~30 seconds** and lose nothing.
- A **full restore from the offsite backup onto a different PC** has been demonstrated before go-live.

---

## B. Requirement gap analysis

### B.1 Inconsistencies inside the PDF

| # | Where | Issue | Proposal |
|---|---|---|---|
| 1 | p.4 vs Wireframe 03 | Two different stage lists (7 stages vs 5) | Define one canonical item-level state machine (F.4) |
| 2 | p.4 "advance received" as a stage | A payment is a financial fact, not a workflow stage | Remove it from stages; show "Advance pending" as a badge [Rec] |
| 3 | p.4 "Overdue" | Listed as a status; the PDF itself suggests a flag | Make it a derived flag: due date passed and not delivered [Rec] |
| 4 | p.3 vs Wireframes 02/03 | Example total is ₹1,13,300 incl. tax, but the wireframes show ₹1,10,000 as "final total" (pre-tax) | Every total on screen and paper must say **incl./excl. GST** |
| 5 | Wireframe 01 vs p.11 | Rates are edited "in Settings", but the navigation list has "Metal Rates" as a top-level module | Rates are a **daily** operation: give them a top-level page and keep today's rates visible in the header |
| 6 | Wireframe sidebars vs p.11 | Sidebars omit Metal Rates and Reminders | Fix in the revised IA (G.2) |
| 7 | p.3 | Platinum appears as a metal, but rates and exchange cover only gold and silver | Either support platinum fully or drop it [Verify] |
| 8 | p.2 vs p.5 | "Exchange" is an order type on p.2 but an *adjustment against an order* on p.5 | Exchange is a **form of payment (tender)** on an order. A standalone old-metal purchase is a separate question [Rec, Verify] |
| 9 | p.12 vs Brief | PDF assumes one Windows PC, "offline-first"; the brief requires a LAN host with multiple PCs and iPads | Brief wins. Reword as "works without internet". Issue a PDF v0.3 so the client signs the **real** architecture |
| 10 | p.11 | "Light and dark modes" | Dark mode roughly doubles visual QA. I recommend deferring it, **but it is in the PDF, so the client must agree** |
| 11 | p.8 | The permission matrix lacks: refunds, payment reversal, reprints, seeing karigar costs, issuing metal, data export, backdating, edits after invoicing | Expand to ~30 permission codes (D.3) |
| 12 | p.7 | A "profit report" is required, but no cost model exists (no inventory, no metal cost) | Define what "cost" means or defer the report (B.2) |
| 13 | p.9 | Windows 10/11 compatibility | Fine for client PCs: consumer security updates for Windows 10 now run to **Oct 2027** after Microsoft's extension. The **host** should run Windows 11 [Rec] |

### B.2 Missing rules and features

Priority: **Blocking** = needed before the schema or pricing engine is designed. **Pre-module** = needed before that module is built. **Later** = can wait.

**Pricing & rates**

| Priority | Question / gap |
|---|---|
| Blocking | **Rate sides:** is there a separate *buying* rate for old gold (lower than selling)? Per purity? |
| Blocking | **Rate unit:** how do staff quote rates: per g, per 10 g (gold), per kg (silver)? Does anyone still use tola? |
| Blocking | **Rate lock policy:** is there a minimum advance to lock? How many days is a lock valid? What if the customer delays pickup? Is "lower of booking or delivery rate" offered? Can an advance buy a fixed **weight** of gold ("gold booking")? |
| Blocking | **Wastage:** % of weight charged at the metal rate, or a money amount? On net or gross weight? |
| Blocking | **Making charges:** per gram on net or gross? % of metal value, or of metal + wastage? Per piece? |
| Blocking | **Discounts:** on making charges only, or on the total? Maximum staff discount without owner approval? |
| Blocking | **Stones:** carats or grams? Customer-supplied stones? Is stone weight deducted from gross? Diamonds with certificates? |
| Blocking | **Tax** [Verify CA]: GST rate per component and per order type (sale of goods vs repair/job-work *service*); HSN/SAC codes; CGST+SGST vs IGST; GST on advances for services; **whether old-gold exchange reduces the taxable value or is only a means of payment** |
| Blocking | **Rounding:** weight precision (0.001 g?); where amounts are rounded; invoice round-off to the nearest rupee? |
| Pre-module | **Estimate vs final:** if the final price exceeds the estimate by more than X%, must the customer re-approve? |
| Pre-module | **Other charges:** hallmarking fee, certification, packaging, polishing |

**Orders**

| Priority | Question / gap |
|---|---|
| Blocking | **"New" vs "custom":** does the shop also sell **ready-made stock** at the counter? If so, that is a counter-sale flow and pulls inventory into scope. This is the biggest scope question |
| Blocking | **Customer-supplied metal:** customer gives their own gold to be made into new jewellery (custody, not a sale) |
| Blocking | **Item-level vs order-level status.** Can a 3-item order be **partially delivered and partially invoiced**? |
| Pre-module | **Repairs:** intake receipt with description, weight, photos and condition; return weight; repair charge; metal added |
| Pre-module | **Modifications after booking:** re-estimate, re-approval, effect on the rate lock; what "modification requested" means |
| Pre-module | **"Returned":** a sales return after delivery (needs a credit note), or rework sent back from QC? |
| Pre-module | **Hallmarking:** is "sent to hallmarking centre" a real step? HUID per piece; which items are exempt [Verify] |
| Pre-module | **Occasion date** (e.g. wedding) kept separately from the promised delivery date; order placed *for someone else* (wearer/recipient) |
| Pre-module | Order and invoice number formats; financial-year reset (April–March) |

**Payments & compliance**

| Priority | Question / gap |
|---|---|
| Blocking | **Cheque** payments? **Split tender** (part cash, part UPI) on one receipt? |
| Blocking | **Overpayment:** refund it, or hold it as customer credit (an on-account balance)? |
| Blocking | **Cancellation policy:** forfeiture %, recovery of rate difference, who approves refunds, refund method |
| Blocking | **Cash limit** [Verify CA]: s.269ST of the Income-tax Act bars receiving ₹2 lakh or more in cash from one person in a day, for one transaction, or for one event. An order with several cash instalments is plausibly *one transaction*. The system should track cumulative cash **per order and per customer per day** and block or warn |
| Blocking | **PAN** for purchases above ₹2 lakh (Rule 114B) [Verify CA]; no full Aadhaar numbers stored |
| Pre-module | **Delivery on credit** (balance still outstanding)? Who may allow it? |
| Pre-module | **Day-end check:** cash count and collections by tender |
| Later | **PMLA:** obligations for dealers in precious metals on large cash transactions [Verify CA] |

**Old-metal exchange**

| Priority | Question / gap |
|---|---|
| Blocking | **Valuation formula:** tested fineness × fine-gold buying rate, or declared karat × karat rate? Deductions (melting loss %, stones, impurities)? |
| Blocking | Can the shop **buy old gold for cash** with no new order? This is a different flow with cash-payout compliance |
| Pre-module | Test method (touchstone/XRF), who tested it, and photos |
| Later | What happens to the old metal (melted, sent to refiner, issued to a karigar). This is inventory, so out of scope for now, but record its custody trail |

**Karigars**

| Priority | Question / gap |
|---|---|
| Pre-module | **Accounting basis:** a running **fine-weight ledger per karigar** across all jobs (not just per job), as goldsmith dealings usually work [Assumption] |
| Pre-module | Allowed wastage per karigar or job type; who approves excess |
| Pre-module | Multiple jobs per item (casting → setting → polishing)? Karigar's own metal? |
| Pre-module | Labour basis (per g, per piece, fixed); payment cycle; advances to karigars |

**Documents & printing**

| Priority | Question / gap |
|---|---|
| Blocking | **Exact printers:** models; connection (USB, LAN, Wi-Fi, Bluetooth); thermal width (58/80 mm). Needed for the printing prototype |
| Pre-module | Which document goes on which paper; copies (original/duplicate); signatures |
| Pre-module | **Terms & conditions** text on slips (rate lock and cancellation terms). This is the shop's legal protection |
| Pre-module | Invoice format approved by the CA; GSTIN; whether e-invoicing applies (turnover threshold) [Verify CA] |
| Pre-module | Language of printed documents (English/Hindi/Marathi) |

**Customers & privacy**

| Priority | Question / gap |
|---|---|
| Pre-module | Mandatory fields; duplicate rule (families share mobiles; one person has two) |
| Pre-module | Measurement types and units (Indian ring sizes; bangle sizes 2-4, 2-6…) |
| Pre-module | **DPDP Act 2023 / DPDP Rules 2025:** consent for messaging, retention, breach handling [Verify with counsel] |

**Operations**

| Priority | Question / gap |
|---|---|
| Blocking | Number of PCs and iPads; which PC is the host; can the client buy or allocate a suitable host + UPS? |
| Blocking | **Go-live migration:** import existing customers? **Open orders with advances already paid** must be entered with opening balances, without issuing new receipts |
| Pre-module | Backup destination; **who owns the cloud account** (the shop, not the developer); who is responsible |
| Pre-module | Who at the shop is "the IT person"? Support model: remote-access tool, response times, update schedule (commercial terms) |
| Pre-module | Approval rights (the PDF asks this): refunds, rate changes, order corrections |
| Pre-module | UI language per user? Customer names typed in English or Devanagari? Search across scripts? |

### B.3 Edge cases the design must handle

- **A wrong rate is entered, and orders are locked on it.** The owner corrects the rate. The system lists the affected locked orders; the owner decides per order, and the decision is audited. Never recalculate silently.
- **The same payment arrives twice:** double-click, two devices, or a network timeout followed by a retry. See D.7.
- **Payment recorded against the wrong order:** reverse it and re-enter it; never edit it.
- **Final weight lower than the estimate**, leaving an excess advance: refund it or hold it as credit.
- **Order cancelled after metal was issued to a karigar:** cancel the job and record the metal's return.
- **Customer never collects** (abandoned order): retention and forfeiture policy.
- **Order collected by a family member:** record who collected it and capture their signature.
- **Mobile numbers:** two customers share one, or one customer has two. Merge customers without losing history.
- **Host clock is wrong** (e.g. a failed CMOS battery). If the host's clock is earlier than the last recorded transaction, warn and block financial writes.
- **Invoice printed, then the printer jams:** a reprint is marked "DUPLICATE", or the owner allows one re-issue of the original.
- **A backup is restored:** transactions after the backup are gone. There must be a documented paper reconciliation procedure.
- **Financial-year boundary:** an invoice issued at 23:59 on 31 March belongs to the old year; business dates use Indian time (IST).
- **iPad photo issues:** HEIC format, 4–8 MB images, camera permission denied.
- **A staff member leaves with a logged-in iPad:** revoke the device remotely.

---

## C. Technology stack evaluation

### C.0 Verdict table

| Area | Technology | Verdict | Reason |
|---|---|---|---|
| Frontend | React + TypeScript + Vite | **Keep** | Mature; one codebase for both platforms; large talent pool |
| | Tailwind CSS | **Keep** | Design tokens as CSS variables; consistent spacing |
| | shadcn/ui | **Keep, as a starting point only** | Accessible Radix-based components copied into the repo. Restyle them to our tokens. The "generic look" risk comes from design discipline, not from the library |
| | TanStack Query | **Keep** | The core of real-time cache invalidation and refetch on reconnect |
| | TanStack Table | **Keep** | Headless; suits dense tables. Add TanStack Virtual only if a list needs it |
| | Zustand | **Optional** | Server state lives in TanStack Query. Possibly needed only to persist order-entry drafts. Add when a real need appears |
| | React Router | **Keep** | SPA routing. TanStack Router is a reasonable alternative but not worth switching to |
| | React Hook Form + Zod | **Keep** | With a TS backend, the same Zod schemas validate on both sides |
| | Recharts | **Defer** | The v1 dashboard needs queues and counts, not charts. Add it with analytics in Release 2 |
| | Lucide React | **Keep** | |
| | i18next (react-i18next) | **Keep** | Plus `Intl` with `en-IN` formatting (1,45,000). Self-host Devanagari fonts (no internet) |
| iPad | PWA + vite-plugin-pwa | **Keep** | Manifest + service worker that caches only the app shell. Do **not** cache API data in v1 |
| Windows | Tauri 2 | **Change role; final decision after the printing prototype** | A thin shell that loads the host URL. Its jobs: silent printing, host setup/discovery, certificate trust at install, auto-start |
| | Electron | **Fallback only** | Mature silent-print API, but heavier and needs frequent Chromium updates. Use only if Tauri printing fails the prototype |
| | Edge-installed PWA | **Add as baseline and fallback** | Zero packaging; updates come from the host |
| | NSIS / MSI | **Keep, mainly for the host installer** | The *host* installer is the critical one; the client shell is tiny |
| Backend | Rust + Axum + Tokio | **Replaced by TypeScript + Fastify (decided, D1)** | See C.1 |
| | REST | **Keep** | Versioned `/api/v1`, OpenAPI generated from schemas |
| | WebSockets | **Replace with SSE** | One-way invalidation is all we need; see D.6 |
| Database | PostgreSQL | **Keep** | Use **v18** now (mature). **v19** came out 19 Nov 2026; adopt it after a few minor releases |
| | SQLx | **Replaced by Kysely** (follows D1) | Kysely is a typed SQL builder with explicit transactions and `FOR UPDATE`; no ORM magic |
| | Version-controlled migrations | **Keep** | Plain forward-only SQL, applied automatically on upgrade **after an automatic backup** |
| | SQLite (alternative) | **Considered, rejected** | Simpler to operate, but weaker for future cloud/multi-branch use. PostgreSQL on Windows is a solved problem |
| Documents | pdfmake | **Replace** | Devanagari shaping risk. Use HTML/CSS print templates (C.3) |
| | ExcelJS | **Keep** | Generate exports on the server |
| | Printing integration | **Add a design** | Browser print as the baseline; native silent print through the shell; raw ESC/POS optional |
| Security | Argon2id | **Keep** | |
| | RBAC | **Keep** | Permission codes fixed in code; roles configurable by the owner |
| | Session management | **Keep: server-side sessions** | Session rows in PostgreSQL + `HttpOnly; Secure; SameSite=Strict` cookie. **Not JWT**: revocation must be instant |
| | HTTPS | **Keep: private CA** | E.4 |
| | Audit logs | **Keep** | Written in the same transaction as the change; insert-only |
| | — | **Add** | Device enrollment, PIN quick-switch with auto-lock, owner-override approvals, login rate limiting |
| Tooling | pnpm workspaces, Git, GitHub, Vitest | **Keep** | |
| | — | **Add** | Playwright end-to-end tests; Biome or ESLint+Prettier; GitHub Actions (CI + Windows build); a throwaway PostgreSQL for integration tests |
| | Rust testing tools | **Not needed (D1)** | Only a little Rust remains, and only if the Tauri shell is built |
| Future cloud | Ubuntu LTS, Docker Compose, Caddy/Nginx, S3-compatible storage, VPN, encrypted backups | **Defer all** | Prefer Caddy (automatic TLS) when the time comes. A VPN such as WireGuard/Tailscale could give the owner remote access **before** any cloud move |

### C.1 Backend: Rust + Axum vs TypeScript + Fastify vs NestJS

| Criterion | Rust + Axum + SQLx | TS + Fastify + Kysely | TS + NestJS |
|---|---|---|---|
| Development speed on a CRUD- and rule-heavy app (~45 tables, ~150 endpoints) | Slowest unless you are already fluent | Fast | Fast once set up, but more ceremony (DI, decorators, modules) |
| Sharing code with the React frontend | Needs codegen (OpenAPI or ts-rs). The pricing engine is written twice, or compiled to WASM | **Directly shared:** Zod schemas, enums, money/weight types, **pricing engine** | Same as Fastify, but its idiom (class-validator) differs from the frontend's Zod |
| Compile-time correctness | **Strongest:** SQLx checks SQL against the schema at build time; exhaustive enums | Good with strict TS and Kysely types; validation happens at runtime | Same as Fastify |
| Performance | Far beyond need | Far beyond need | Beyond need |
| Footprint on the host | ~20–40 MB RAM, one `.exe` | ~100–150 MB RAM; `node.exe` + one bundled JS file | Heavier |
| Running as a Windows service | Native (`windows-service` crate) | Via a service wrapper such as WinSW | Same |
| Documents / Excel ecosystem | rust_xlsxwriter is good; PDF options are weaker | ExcelJS; headless Chromium for PDF later | Same |
| Hiring and handover | Small pool for small-business contract work | Very large pool | Large |
| Long-term maintenance | Very stable dependencies | npm churn; needs dependency discipline (lockfile, few deps) | Framework lock-in |

**Verdict: Fastify + TypeScript. Decided (D1).** The deciding argument: the shop's biggest daily risk is *the estimate on screen disagreeing with the invoice*. With one language, the frontend and backend run **the same pricing module**. The UI previews instantly, and the server recomputes authoritatively with identical code. Development speed and handover are the next most important factors. Rust's strengths (single binary, low memory, compile-time SQL) are real but matter less at one shop with under 10 devices.

**Why the Rust condition no longer applies:** Rust would have been kept only if you already wrote production Rust. You confirmed you don't, and learning it during a commercial build would put the schedule at risk. **Either way, integrity comes from PostgreSQL constraints, transactions and tests, not from the language.**

**NestJS vs Fastify:** NestJS's module/DI structure helps larger teams. For one or two developers it adds ceremony without adding safety. Fastify plugins already give clean module encapsulation for a modular monolith.

### C.2 Windows client: Tauri vs Electron vs installable PWA

| Criterion | Edge-installed PWA | Tauri 2 thin shell (loads host URL) | Electron thin shell |
|---|---|---|---|
| Install | "Install app" in Edge (or deployed by script) | NSIS installer, a few MB | Installer of 100+ MB |
| Updates | Automatic from the host | UI updates from the host; the shell rarely changes | UI from the host; **Electron itself** needs regular Chromium security updates |
| Print with dialog | Yes (Edge remembers the last printer) | Yes | Yes |
| **Silent print to a named printer** | Only via the `--kiosk-printing` launch flag, and only to the default printer [Verify] | Possible through **WebView2's print API, which accepts a `PrinterName`**. It must be reached from Rust (`with_webview` + `webview2-com`), which is **not yet proven** [Verify in prototype] | **Mature:** `webContents.print({ silent, deviceName })` |
| Host discovery/config, trusting the CA at install | Manual | Built in (mDNS discovery, settings screen) | Built in |
| Development effort | Lowest | Medium (small amount of Rust and COM code) | Low–medium; needs security hardening for remote content |

**Verdict [Rec]:**

- **Development (M1–M5):** use the Edge-installed PWA. No packaging work.
- **Printing prototype (M0):** decide whether counter staff need **one-click printing to different printers** (e.g. thermal for receipts, A4 for invoices). If yes, build the **Tauri thin shell**. If its WebView2 printing fails, use **Electron** as the thin shell instead.
- **In every case:** the UI is served by the host, never bundled into a client app. That eliminates client/server version skew and per-PC updates. For a shop without IT staff, this is the most valuable maintenance decision in the whole review.

### C.3 Documents and printing pipeline

1. **One template system.** Each document is a React print view with `@page` sizes for A4, A5, 80 mm and 58 mm. Browser engines (Chromium on Windows, WebKit on iPad) **shape Devanagari correctly**. Many PDF libraries without a HarfBuzz-class shaper break conjuncts and matras. I could not confirm pdfmake's behaviour, so the prototype includes a 10-minute pdfmake test with Marathi text before it is ruled out.
2. **Immutable data.** The server returns a document snapshot (e.g. invoice JSON) with a `template_version`, so a reprint years later looks identical.
3. **Printing.**
   - **Windows:** print dialog, or silent through the shell.
   - **Thermal:** through the printer's Windows driver. The browser sends rendered graphics, so **Hindi/Marathi works on thermal too**.
   - **iPad:** AirPrint through the system dialog. I found **no authoritative documentation on `window.print()` inside an iOS home-screen web app**, and there are reports of it being blocked, so it is **prototype item #1**. Fallback: open the document in Safari's view, or the share sheet.
4. **PDF.** Windows "Save as PDF" in v1. Server-side PDF (headless Chromium or Edge) is **deferred** until WhatsApp sharing needs it.
5. **Raw ESC/POS** to LAN thermal printers (TCP 9100) from the backend: **optional**. It is fast and dialog-free, but it is English-only unless rendered as a raster image.

### C.4 Long-term operating costs (approximate, recurring)

| Item | Needed when | Note |
|---|---|---|
| UPS for host (and router) | Day 1 | One-time hardware. Mandatory; see E.1 |
| Offsite backup storage | Day 1 | Tens of GB; low cost on S3-compatible storage [Verify current pricing] |
| Code-signing certificate | When distributing installers | Without it, Windows SmartScreen warns on install. Annual cost |
| Standby PC (optional) | Recommended | Can be an existing shop PC |
| Apple developer account | **Not needed** | PWA only |
| WhatsApp Business API | Only when approved | Per-message pricing plus template approval. Click-to-chat links (H.2) cost nothing |
| PostgreSQL, Tauri, Node, all libraries | — | Free / open source |

---

## D. Architecture recommendation

### D.1 System view

```
                     Shop LAN — staff Wi-Fi/Ethernet (no client isolation; customers on a separate guest SSID)
 ┌──────────────────────────────┐        ┌──────────────────────────────┐
 │ Counter PCs (Windows)        │        │ iPads (Safari PWA)           │
 │ Tauri thin shell  or         │        │ standalone, app-shell SW     │
 │ Edge-installed PWA           │        │ camera, AirPrint             │
 │ → loads https://<host>:8443  │        │ → https://<host>:8443        │
 └──────────────┬───────────────┘        └───────────────┬──────────────┘
                │   HTTPS (private CA)  ·  REST /api/v1  ·  SSE /api/v1/events
                └───────────────────────┬─────────────────┘
                                        ▼
 ┌───────────────────────────────────────────────────────────────────────────┐
 │ HOST PC — Windows 11, wired, fixed IP (DHCP reservation), UPS, no sleep    │
 │                                                                           │
 │  jcoms-server  (Windows service · automatic start · restart on failure)   │
 │   ├─ TLS (own certificate, auto-renewed from local CA)                    │
 │   ├─ static web app  (SPA + manifest + service worker)                    │
 │   ├─ REST API  — modules: identity · customers · rates · orders ·         │
 │   │              payments · exchange · karigar · invoicing · documents ·  │
 │   │              catalogue · reminders · reports · admin                  │
 │   ├─ SSE stream  ← events outbox (LISTEN/NOTIFY + replay by id)           │
 │   ├─ scheduler   — reminders · backups · cert renewal · restore checks    │
 │   └─ file store  — D:\JCOMS\files (content-addressed, thumbnails)         │
 │                                                                           │
 │  PostgreSQL 18  (Windows service · listens on 127.0.0.1 only)             │
 │                                                                           │
 │  Backups: pg_dump + files → encrypted snapshots → local disk/USB          │
 │                                              → offsite when internet up   │
 └───────────────────────────────────────────────────────────────────────────┘
```

### D.2 Repository layout (pnpm monorepo)

```
apps/
  web/          React SPA (served by the server; same build for Windows & iPad)
  server/       Fastify modular monolith (TypeScript)
  shell/        Tauri thin shell (only if the printing prototype requires it)
  host-setup/   Host installer: PostgreSQL, services, CA, firewall rule, backup config
packages/
  domain/       Zod schemas, enums, money/weight types, PRICING ENGINE (pure), state machines
  print/        Document templates (A4/A5/80mm/58mm) used by web
docs/           This review, ADRs, runbooks
```

### D.3 Backend structure

- **Modules** match business capabilities (list in D.1). Each module owns its tables, routes, services and queries. A module calls another module **only through its service interface**, never by touching its tables.
- **Layers inside a module:**
  - route (HTTP + validation);
  - service (business rules, owns the transaction);
  - queries (Kysely);
  - pure domain functions (pricing, state transitions, ledger maths) that are unit-tested without a database.
- **No generic "repository" layer** over a query builder; it adds indirection without safety.
- **Platform layer:** DB pool and transaction helper, idempotency, outbox/events, auth and permission guard, audit writer, file store, clock (server time only), i18n for server-generated text.
- **Authorization:** every route declares a permission code (e.g. `payment.receive`, `payment.reverse`, `order.cancel`, `rate.set`, `discount.approve`, `karigar.cost.view`, `report.profit.view`, `export.data`, `document.reprint`, `backup.restore`). Roles are bundles of codes. **Owner override:** a restricted action can be approved on the spot by the owner entering their PIN on the staff member's device. The approval is recorded with both users.

### D.4 Frontend structure

```
web/src/
  app/            shell, routing, providers, auth/lock screen, connection banner
  design-system/  tokens, primitives (restyled shadcn), composites (MoneyInput, WeightInput…)
  features/       orders/ customers/ payments/ karigar/ rates/ catalogue/ reports/ admin/
                  each: api.ts (TanStack Query hooks) · routes · components · forms
  lib/            api client (idempotency keys), SSE client, formatting (en-IN), i18n
```

### D.5 A financial mutation, end to end

```
UI form (draft auto-saved locally, Idempotency-Key = UUID created with the form)
  → POST /api/v1/orders/{id}/receipts   [cookie session, permission payment.receive]
    BEGIN
      idempotency check (same key → return stored response; same key + different body → 422)
      SELECT order … FOR UPDATE                     ← serializes concurrent payments
      validate: order open, amount > 0, overpayment rule, cash-limit rule, tender refs unique
      allocate receipt_no from number_series (row lock, gap-free)
      INSERT receipt + tenders; INSERT audit_log; INSERT events(outbox)
      store idempotency response
    COMMIT → NOTIFY
  → SSE pushes {topic:"order", id, version} to all devices → their TanStack Query refetches
  → UI shows receipt, offers print
```

### D.6 Real-time design (SSE + outbox)

- Every mutation inserts a row into `events` (a sequence id plus topic, entity id and version) **inside the same transaction**. Events never fire for rolled-back changes and are never lost after a commit.
- After commit, `NOTIFY` wakes the SSE broadcaster, which streams to connected clients. **Payloads carry IDs only.** Clients refetch through permission-checked REST, so no data leaks to a user without access.
- **Reconnect:** the browser's `EventSource` reconnects automatically and sends `Last-Event-ID`. The server replays events since that id (kept for about 24 h). If the id is too old, the server sends `reset` and the client invalidates **all** queries.
- **iPad sleep/wake:** on `visibilitychange`/`pageshow`, force a reconnect and refetch active queries.
- **Status banner:** *Connected* · *Reconnecting…* · *Offline: changes are disabled; your draft is kept*.
- Serve over **HTTP/2** so long-lived streams don't use up the browser's per-host connection limit.

### D.7 Five layers of duplicate prevention

1. **UI:** the submit button disables while a request is in flight.
2. **Client:** an `Idempotency-Key` per form instance, stored with the draft so it survives a reload.
3. **Server:** an idempotency table, written in the same transaction, replays the original response on retry.
4. **Database:** `UNIQUE(idempotency_key)` on receipts, and a partial unique index on (method, reference) for UPI, card and bank references.
5. **Business rule:** the same amount on the same order within N minutes asks for confirmation.

### D.8 Concurrency

- **Edits** (orders, items, customers) use a `version` column. A stale save gets HTTP 409, and the UI offers "reload and reapply".
- **Financial operations** take row locks (`SELECT … FOR UPDATE`) inside a transaction. Default isolation (read committed) plus explicit locks is enough at this scale.

### D.9 Updates and versioning

- The host upgrade runs as one guarded sequence: automatic backup → stop service → replace files → run migrations → start → health check → **automatic rollback** (previous files plus the pre-upgrade backup) on failure.
- Clients pick up the new UI automatically. The service worker detects the new version and shows "Update ready — reload". The API rejects incompatible client versions with a clear message.

### D.10 Rules that keep the cloud move cheap later

- No Windows-specific code outside a small `platform/windows` adapter (service control, printer listing).
- All configuration comes from environment/config files.
- File storage sits behind an interface (local disk now, S3-compatible later).
- TLS termination can move to Caddy without changing the app.
- A `store_id` exists on business tables from day one: one row now, branches later. **Invoice series are per store**, because a branch in another state has its own GSTIN.
- **UUIDv7 primary keys** (built into PostgreSQL 18): sortable, and safe to merge across branches or a future cloud.

> **Tension to discuss:** a cloud-hosted primary makes the shop depend on the internet, which contradicts "internet not required". The likely future shape is **LAN host stays primary, cloud holds a replica/backup and serves the owner's remote read access.** That shape is achievable from this design.

### D.11 Offline capability: evaluation

| Tier | What | Recommendation |
|---|---|---|
| T0 | Clear disconnected state; drafts kept locally; app shell loads without the host | **v1** |
| T1 | Read-only cache of recent orders and customers for lookup during an outage | Later, cheap |
| T2 | Queued offline writes for **non-financial** actions (notes, status updates) | Later, if outages prove frequent |
| T3 | Offline financial writes (payments, invoices, rate locks) | **Avoid.** Conflicts with gap-free numbering, rate locks and cash limits. Invest in host resilience instead |

---

## E. Deployment feasibility

### E.1 Host PC

**No dedicated server hardware is needed.** In this document, "host" or "server" means one ordinary Windows PC in the shop. It runs the database and backend in the background, and staff can keep using it normally.

**Better, if the budget allows [Rec]:** a small **dedicated mini PC** (entry-level, SSD, 8–16 GB RAM, Windows 11 Pro), placed next to the router on the UPS and used for nothing else. Nobody switches it off by mistake, nobody browses or installs software on it, and replacing it is cheap.

A **cloud server is not suggested for v1**: the shop would then need the internet all the time, which the brief rules out.

**Verdict: feasible.** Proposed baseline [Rec]:

- **OS and hardware:** Windows 11 (Pro preferred for BitLocker, Remote Desktop and update control; Home works with caveats). SSD (256 GB+), 16 GB RAM (8 GB minimum).
- **Power and network:** **wired** Ethernet to the router; a **UPS** with USB signalling so the PC shuts down cleanly on long power cuts.
- **Settings:**
  - sleep and hibernate disabled;
  - Windows Update **active hours** set to shop hours;
  - antivirus exclusions for the PostgreSQL data directory;
  - staff use a standard (non-admin) Windows account.
- **Encryption:** disk encryption (BitLocker, or Device Encryption on Home). **If the host is stolen in a burglary, customer data must not walk out readable, and the business must survive from offsite backups.**

### E.2 Automatic start and recovery

**Verdict: feasible.**

- **Services:** PostgreSQL and jcoms-server are Windows services set to *Automatic (Delayed Start)* with restart-on-failure. The server waits for PostgreSQL with exponential backoff and exposes `/health`.
- **Crash safety:** PostgreSQL's write-ahead log guarantees committed transactions survive power loss. The UPS protects against file-system damage.
- **Prototype:** pull the power cord mid-transaction, 20 times. Expect zero partial writes and an automatic return to service.

### E.3 Network addressing and discovery

**Verdict: feasible, with one hard rule.**

- **The hard rule:** an installed PWA is tied to its **origin** (scheme + host + port). If the host's address changes, every iPad must reinstall. So: a **DHCP reservation** on the router, or a static IP outside the DHCP range if the ISP router is locked down.
- **Discovery:** use the IP as the origin. mDNS (`jcoms.local`) is optional, and the Tauri shell can use it for discovery.
- **Windows setup:** the network profile must be **Private**; one inbound firewall rule for the app port, Private profile only.
- **Wi-Fi:** the staff network must not have AP/client isolation. Customers go on a separate guest SSID.
- **Onboarding:** a host page shows a **QR code** linking an iPad to the setup page (CA profile + install instructions).

### E.4 Local HTTPS

**Verdict: feasible, with a one-time manual step per iPad.**

- **At install,** the host creates a private root CA (10-year validity, key stored encrypted and **included in backups**) and issues the server certificate. The certificate carries the **IP SAN** (and optionally `jcoms.local`) with server-auth usage.
- **Renewal:** the server certificate is reissued automatically at **≤397 days**. Apple documents that its 398-day limit does **not** apply to user-installed roots. Whether the older 825-day iOS rule applies to private roots is unclear, so staying under 397 days sidesteps both.
- **Windows:** the installer imports the root into *Trusted Root Certification Authorities*. Edge and WebView2 trust it immediately.
- **iPad:**
  1. Open the setup page.
  2. Download the profile.
  3. Install it under Settings → General → VPN & Device Management.
  4. Enable it under Settings → General → About → **Certificate Trust Settings**.
- **Risk:** if the CA key is lost (host reinstalled without a backup), every device must re-trust a new CA. That is why the key belongs in the backups.
- **Rejected alternative:** a public domain + Let's Encrypt (DNS-01) with the DNS record pointing at a LAN IP. iPads would then need internet DNS (or a router that supports local DNS records) to reach the host. That breaks offline operation.

### E.5 iPad PWA

**Verdict: feasible; printing is the open risk.**

- Installed via Safari → Share → Add to Home Screen. Runs standalone with its own cookie and storage space, separate from Safari, so users log in once inside the app.
- **Camera:** `<input type="file" accept="image/*" capture>` works. Compress on the device; accept HEIC on the server.
- **Backgrounding:** iOS suspends background web apps, so the SSE connection drops and reconnects on resume (D.6).
- **Notifications:** web push on iOS travels through Apple's servers, so it needs internet. **v1 uses in-app reminders only.**
- **Prototype on the client's actual iPadOS version:** install, certificate trust, camera, printing, sleep/wake reconnect, and the service-worker update flow.

### E.6 Printing: the highest-risk area

The prototype matrix (fill it in with the client's actual printers):

| Document | Typical paper | Windows counter | iPad |
|---|---|---|---|
| Booking slip, advance receipt, estimate | 80 mm thermal or A5 | Driver print, ideally silent | AirPrint? [Verify] |
| Job card (karigar) | A5 / 80 mm | Driver print | Optional |
| Final invoice, delivery acknowledgment | A4 / A5, 2 copies | Driver print, copy count | AirPrint [Verify] |
| Customer statement, reports | A4 | Dialog print / Save as PDF | Share sheet |

**Pass criteria:**

- correct Hindi and Marathi rendering on every printer;
- one click (or two, at most) for counter documents;
- correct margins on A5 and 80 mm;
- reprints say "DUPLICATE".

**"Print at counter" relay [Rec, to prototype]**

iPads can only print to printers that support **AirPrint**. Most receipt (thermal) printers and USB printers don't.

So add a **"Print at counter"** button:

1. The iPad asks the server to print.
2. The desktop app on the counter PC picks up the job through the same SSE stream.
3. It prints silently on that PC's printer.

It uses the same HTML templates and needs no AirPrint. It depends on the Tauri thin shell running on the counter PC. **If the client wants receipts printed from iPads, that strengthens the case for building the shell.**

**If the shop hasn't bought printers yet [Rec]**

- One **A4 laser printer with Ethernet/Wi-Fi and AirPrint**. Every PC and iPad can print to it directly.
- One **80 mm thermal receipt printer with an Ethernet (LAN) port** and a Windows driver. Avoid USB-only or Bluetooth-only models.

Check AirPrint and Windows driver support for the exact model before buying.

### E.7 Reconnection

**Verdict: feasible.** Design in D.6.

- **Prototype:**
  - restart the host during use;
  - switch the iPad's Wi-Fi off and on;
  - sleep the iPad for 30 minutes.
- **Pass:** all devices show current data within ~30 seconds, with no manual refresh.

### E.8 Backup and disaster recovery

**Verdict: feasible. This is where most small-business systems actually fail.**

| Layer | Design [Rec] |
|---|---|
| Database | `pg_dump` (custom format) hourly in shop hours + nightly |
| Files | Included in the same snapshot run |
| Tool | **restic**: encrypted, deduplicated snapshots; a single Windows binary |
| Destinations | (1) a second disk or rotated USB drive; (2) offsite S3-compatible or cloud storage **in the shop's own account**, uploaded whenever internet is available |
| Retention | Hourly for 48 h, daily for 30 days, monthly for 12+ months; financial records kept as long as the CA advises |
| Before upgrades | Automatic backup before every migration |
| Verification | **Weekly automatic restore** into a scratch database, plus integrity checks (row counts, balance totals, sequence continuity). The result shows on the owner's dashboard |
| Visibility | Banner when the last offsite backup is older than 48 h |
| Keys | The restic password and CA key are sealed with the owner (escrow with the developer optional). **Lose the key and you lose the backups** |
| Targets | RPO (maximum data loss) ≤ 1 h local / ≤ 24 h offsite. RTO (time to recover) ≤ 2 h to a replacement PC [Verify with client] |
| Runbook | New PC → install → restore → move the DHCP reservation to the new PC → clients reconnect unchanged |
| Optional | A **warm standby**: a second PC restores the nightly backup automatically, so it can be promoted within minutes |
| Deferred | Point-in-time recovery via WAL archiving |

### E.9 Future private cloud

**Verdict: feasible if D.10 is followed.**

- **The move:** `pg_dump`/restore to managed or self-hosted PostgreSQL; files to S3-compatible storage; Caddy for TLS.
- **The real work:** the **hybrid question** (LAN primary vs cloud primary) and remote-access security, not the code.

### E.10 What to prototype before full development (Milestone 0)

| # | Prototype | Pass criteria |
|---|---|---|
| P1 | **Printing matrix** (E.6) on the real printers, including iPad standalone-mode printing and a Marathi document. Also pdfmake vs HTML print | Every document prints correctly; decides Tauri vs PWA |
| P2 | **iPad PWA + private CA** on the client's iPad | Installs, trusts the CA, survives a reboot, camera works |
| P3 | **Host services:** PostgreSQL + a stub server as services; reboot; power-pull test | Comes back automatically; no partial writes |
| P4 | **SSE reconnect** across host restart and iPad sleep | Fresh data within 30 s |
| P5 | **Backup → restore to a second PC** (DB + files + CA key) | Restored system works; devices reconnect |
| P6 | **Pricing engine** against 20 worked examples **from the client and their CA** | Every paisa matches |

---

## F. Database design

### F.1 Conventions

| Concern | Rule [Rec] |
|---|---|
| Primary keys | `uuid` (UUIDv7). Human-readable numbers (ORD-…, INV/…) are separate columns |
| Money | `BIGINT` **paise**. Never float. Never mix rupees and paise |
| Weight | `BIGINT` **milligrams** (0.001 g). A 32-bit int overflows at ~2.1 kg, and silver orders can exceed that |
| Purity | `SMALLINT` fineness ‰ (916, 750, 585, 925, 999); the label (22K) is separate |
| Percentages | `INTEGER` basis points (12.5% = 1250) |
| Rates | `BIGINT` paise **+ `per_grams` (1, 10, 1000) + `side` (sell/buy)**, exactly as quoted. ₹1,50,123/kg isn't representable in paise per gram |
| Time | `timestamptz` (UTC). The business date is derived in `Asia/Kolkata`. **Server clock only** |
| Branch readiness | `store_id` on business tables |
| Edits | `version` column on editable aggregates |
| Deletion | No hard deletes of business data: deactivate, cancel, reverse or merge |
| Enumerations | `text` + `CHECK` constraints (easier to evolve than PostgreSQL enums) |
| Integrity | `CHECK` for non-negative amounts, `net ≤ gross`, valid fineness range; foreign keys everywhere; link tables instead of polymorphic references |

### F.2 Core entities

**Identity, administration, platform**

| Table | Purpose / key constraints |
|---|---|
| `stores` | Shop identity: legal name, GSTIN, state code, address, FY start. One row now |
| `users` | Username (unique), name, Argon2id password hash, PIN hash, role, language, active flag |
| `roles`, `role_permissions` | Configurable roles; permission codes defined in code |
| `devices` | Enrolled PCs/iPads: enrolled by/at, revoked at, last seen |
| `sessions` | Server-side sessions: token hash, user, device, expiry, revoked |
| `approvals` | Owner overrides: action, entity, requester, approver, reason |
| `settings` | Typed key/value per store |
| `number_series` | Gap-free counters: PK (store, series, fiscal_year), prefix, next_value |
| `audit_log` | Append-only: who, device, action, entity, before/after JSON, reason, request id |
| `events` | Outbox for real-time: bigserial id, topic, entity id, version |
| `idempotency_keys` | Key, user, route, request hash, stored response |
| `files` | sha256, MIME type, size, path, dimensions, thumbnail; referenced through link tables |

**Customers & catalogue**

| Table | Purpose / key constraints |
|---|---|
| `customers` | customer_no (unique), name, **normalized mobile** (indexed, *not* unique), alt mobile, email, address, PAN (restricted permission, masked in the UI), notes, preferences JSON, `merged_into_id` |
| `customer_measurements` | Customer, wearer name, kind (ring/bangle/chain/neck…), value + unit, measured at/by |
| `categories` | Ring, chain, … (translated names), default HSN |
| `designs`, `design_images` | design_code (unique), category, metal/purity, estimated gross/net weight, specs JSON, active flag; ordered images |

**Metals & rates**

| Table | Purpose / key constraints |
|---|---|
| `metals`, `purities` | Gold/silver/platinum; `UNIQUE(metal, fineness)` |
| `metal_rates` | **Append-only.** Store, purity, side (sell/buy), rate_paise, per_grams, effective_at, entered_by, reason, `corrects_rate_id`. A correction is a new row, never an update |

**Orders**

| Table | Purpose / key constraints |
|---|---|
| `orders` | order_no, store, customer, type, priority, occasion type/date, booked_at, promised date, rate basis, salesperson, **rollup status**, cancellation fields, version |
| `order_items` | Line no, category, design (optional), purity, quantity, size/length, **estimated and final** gross/stone/net mg, engraving, instructions, **item status**, version |
| `order_item_stones` | Type, pieces, weight + unit (ct/g), supplied by (shop/customer), charge mode, rate, amount |
| `order_item_pieces` | One row per piece: HUID (unique when present), hallmarked at |
| `rate_locks` | Item/order, **copied rate values** (not just a reference), locked at/by, locked weight (if booking by weight), valid until, released at |
| `price_calculations` | **Append-only snapshots:** estimate or final, inputs JSON, rule version, each component in paise, tax breakdown, total |
| `order_status_events` | Append-only: order/item, from → to, at, by, device, note |
| `order_revisions` | Modification history: revision no, diff JSON, reason, by |
| `custody_items` | Repair or customer-supplied metal intake: description, declared metal/fineness, gross mg, photos, received/returned at/by, return weight |
| `order_files` | Link to `files`: kind = reference / sketch / approval / final photo |

**Payments & exchange**

| Table | Purpose / key constraints |
|---|---|
| `receipts` | receipt_no (gap-free), store, customer, order (optional for on-account), **direction in/out**, purpose (advance/instalment/final/refund/on-account), total, at, by, `idempotency_key UNIQUE`, `reverses_receipt_id UNIQUE`. **Never updated** |
| `receipt_tenders` | Method (cash/UPI/card/bank/cheque/exchange_credit/customer_credit), amount > 0, reference, exchange id. Partial unique index on (method, reference). Σ tenders = receipt total (deferred constraint trigger) |
| `metal_exchanges` | exchange_no, customer, order, received at/by, status, total value |
| `metal_exchange_lines` | Description, declared purity, gross mg, stone/other deductions, net mg, **tested fineness**, test method, tested by, **fine mg**, **buy-side** rate snapshot, deduction bps, value |

**Karigars**

| Table | Purpose / key constraints |
|---|---|
| `karigars` | Code, name, phone, speciality, active flag, opening fine balance per metal |
| `karigar_jobs` | job_no, karigar, order item, parent job (for multi-stage work), job type, issued at, due date, instructions, status, labour basis/rate/amount, allowed wastage bps, closed at/by |
| `metal_movements` | **Append-only ledger:** karigar, job, direction issue/receive, material (raw/finished/scrap/dust), metal, fineness, gross mg, **fine mg = gross × fineness / 1000**, at, by |
| `karigar_payments` | Amount, method, reference, at, by, idempotency key, reverses id |

**Invoicing, documents, reminders**

| Table | Purpose / key constraints |
|---|---|
| `invoices` | invoice_no (gap-free per store/series/FY), order, **customer snapshot**, issued at/by, status (issued/cancelled), taxable, tax, round-off, total, template version. **Immutable once issued** |
| `invoice_lines` | Snapshot per item: description, HSN, purity, gross/net, rate, components, tax rate and amounts, HUIDs |
| `credit_notes`, `credit_note_lines` | Returns and post-invoice corrections. **Never edit an invoice** |
| `document_prints` | Document type and id, original/duplicate, at, by, device, printer |
| `reminder_states` | Per-user snooze/dismiss. Reminders themselves are **computed by queries**, not stored |
| `message_log` | Later: WhatsApp/SMS sends, with a consent reference |

### F.3 Relationships (simplified)

```
customers ─< orders ─< order_items ─< order_item_stones
    │          │           ├─< order_item_pieces (HUID)
    │          │           ├─< price_calculations
    │          │           ├─< rate_locks
    │          │           ├─< karigar_jobs >─ karigars ─< metal_movements
    │          │           └─> designs ─< design_images ─> files
    │          ├─< order_status_events      ├─< order_revisions
    │          ├─< receipts ─< receipt_tenders ─> metal_exchanges ─< metal_exchange_lines
    │          ├─< invoices ─< invoice_lines      └─< credit_notes
    │          └─< custody_items
    └─< customer_measurements

metals ─< purities ─< metal_rates          stores ─< number_series
```

### F.4 Item status machine (proposal, to confirm with client)

```
booked → design_pending → design_approved → in_manufacture → qc → hallmarking* → ready → delivered
   └──────────────── on_hold (remembers where to resume) ───────────────────┘
any state before delivered → cancelled   (approval required)
delivered → returned                     (only via credit note)
* optional per item / per shop practice
```

**Order status** is a rollup of its items: booked → in progress → partly ready → ready → partly delivered → delivered (or cancelled). **Overdue** is a computed flag. Transitions are enforced in one place (`packages/domain`), and every change writes `order_status_events`.

### F.5 Pricing engine (integer arithmetic; formula to be confirmed)

```
net_mg        = gross_mg − stone_mg
wastage_mg    = round(net_mg × wastage_bps / 10 000)                 (if weight-based)
metal_paise   = round((net_mg + wastage_mg) × rate_paise / (per_grams × 1 000))
making_paise  = fixed  |  round(net_mg × making_paise_per_g / 1 000)  |  round(metal_paise × making_bps / 10 000)
taxable_paise = metal + making + stones + other − discount
tax_paise     = per configured rule (e.g. CGST + SGST), rounded per line
invoice_total = Σ lines + round-off line (to ₹1, if the CA agrees)
balance_due   = invoice_total − Σ receipts(in) + Σ receipts(out)
```

- **Rounding:** one rounding per component. The rounding mode is the accountant's call.
- **Overflow safety:** intermediate products stay well within 64-bit integers, and the engine uses `BigInt` for them anyway.
- **Check against the PDF example:**
  - 10.000 g × ₹10,000/g → 10 000 mg × 1 000 000 paise / 1 000 = ₹1,00,000;
  - making 1000 bps → ₹10,000;
  - tax 300 bps on ₹1,10,000 → ₹3,300;
  - total ₹1,13,300.
  
  This matches the PDF exactly.

### F.6 Gap-free numbering

PostgreSQL sequences leave gaps on rollback, which is unacceptable for GST invoices. Rule 46 requires a consecutive serial number, unique per financial year, of at most 16 characters [Verify CA].

Instead, inside the business transaction:

```sql
UPDATE number_series SET next_value = next_value + 1
 WHERE store_id = $1 AND series = 'INV' AND fiscal_year = '2026-27'
 RETURNING next_value - 1;
```

The row lock serializes allocation, and a rollback releases the number. Example format: `INV/26-27/00123` (15 chars). Receipts and credit notes use the same mechanism. Orders and jobs can too, even though gaps there are harmless.

### F.7 Enforced immutability

- **Database privileges:** the application's database role has **no UPDATE/DELETE** on `receipts`, `receipt_tenders`, `metal_movements`, `order_status_events`, `price_calculations`, `audit_log`, `metal_rates` or `invoice_lines`.
- **Invoices:** only the status column of `invoices` may change, through a single function that also creates the credit note.
- **Migrations:** run under a separate role.

### F.8 Transaction boundaries

| Operation | One transaction covers | Locks | Idempotent |
|---|---|---|---|
| Create order | Customer (if new) + order + items + estimate + rate lock + optional advance receipt + numbers + audit + event | Series rows | Yes (form key) |
| Receive payment / refund | Receipt + tenders + cash-limit check + audit + event | Order row, series row | Yes |
| Reverse payment | New opposite receipt linked to the original + approval + audit | Order row | Yes |
| Value & apply exchange | Exchange + lines + exchange-credit tender on the order | Order row | Yes |
| Enter daily rates | All purities/sides for the day + sanity check + audit | — | Yes |
| Issue/receive metal | Movement rows + job status + audit | Job row | Yes |
| Close karigar job | Reconciliation + labour charge + status + approval if over the wastage allowance | Job row | Yes |
| Finalize & invoice | Final weights + final price + invoice and lines + number + item status | Order row, series row | Yes |
| Deliver | Delivery status, which requires balance = 0 or an override + acknowledgment | Order row | Yes |
| Cancel order | Status + job cancellations + refund (separate receipt) + approval | Order row | Yes |

### F.9 Hard rules and integrity risks

| Risk | Safeguard |
|---|---|
| **Rate typo** (₹12,500 vs ₹1,25,000; per g vs per 10 g) | Rates show the unit explicitly. A change of more than X% from the previous day requires typed confirmation. A dashboard blocker appears if today's rates aren't entered |
| Weight typo (10.5 vs 105 g) | Plausibility bounds per category; confirm when outside them |
| Wrong fineness on exchange | Common values offered as choices; free entry needs a note |
| Estimate ≠ invoice | One pricing engine; the invoice is built from the final calculation snapshot |
| Backdating | Restricted permission; always audited |
| Customer deletion | Not allowed; merge instead, which keeps history |
| Duplicate/edited payments | D.7 + F.7 |
| Concurrent payment on one order | Row lock |
| Restore overwrites newer data | Restore is an owner-only host action with a typed confirmation, and the system shows exactly what will be lost |
| Fraudulent reprints | Every print is logged; reprints are watermarked "DUPLICATE" |
| Karigar metal leakage | Fine-weight ledger; job closure over the allowance needs approval; monthly balance statement per karigar |

### F.10 Volume and search

- **Volume:** ~20 orders/day → ~6 000 orders and ~15 000 items a year. Ten years is trivial for PostgreSQL.
- **Photo storage** dominates: an estimated 3–6 GB a year after compression.
- **Indexes:** normalized mobile; `pg_trgm` trigram indexes on names for fuzzy search and duplicate detection; order/invoice numbers; HUID; payment references.
- **Cross-script search** (typing "Sharma" finds "शर्मा"): defer unless the client needs it.

---

## G. UI/UX recommendations

### G.1 Visual direction: "Touchstone"

**Concept.** A jeweller tests gold by drawing it across a black **touchstone** (*kasauti*) and reading the streak. The app's job is the same: **verification and trust**. The direction borrows exactly two things from that act:

- a dark, quiet, matte base;
- a single precise **brass streak** that marks what is current, selected or verified.

Nothing else is decorative. Product photos are the only imagery.

**Palette.** Contrast is approximate, against the paper colour #F6F3EC.

| Token | Hex | Role | Contrast |
|---|---|---|---|
| `paper` | #F6F3EC | App background (warm ivory) | — |
| `surface` | #FFFDF8 | Tables, panels | — |
| `ink` | #1D1C1A | Primary text | ≈15:1 |
| `ink-2` | #57534C | Secondary text | ≈6.9:1 |
| `rule` | #E2DCCF | Hairlines, table rules | decorative |
| `touchstone` | #1F2326 | Sidebar, primary buttons | — |
| `brass` | #B08D45 | The streak **on dark** surfaces | ≈5:1 on touchstone |
| `brass-line` | #9A7A35 | Indicators on light surfaces (non-text) | ≈3.6:1 |
| `brass-ink` | #7D5F22 | Brass-coloured **text** on light surfaces | ≈5:1 |
| `forest` | #2E5A44 | Settled / paid / delivered | ≈7:1 |
| `amber` | #8A5A00 | Warnings, on hold | ≈5.3:1 |
| `vermilion` | #A8382A | Overdue, errors, destructive actions | ≈5.8:1 |

The brief's instinct (ivory, charcoal, muted brass, restrained green) survives intact. The change is a **rule for using gold**: brass marks state and is never decoration.

**Typography**

- **UI:** IBM Plex Sans + IBM Plex Sans Devanagari, a coherent family with first-class Devanagari.
- **Codes** (order numbers, HUIDs, UTRs): IBM Plex Mono, so they can be read aloud and matched easily.
- **Numbers:** tabular figures for every amount and weight, right-aligned.
- **Sizes and weights:** base 14 px on desktop, 16 px on touch; scale 12/13/14/16/20/24; weights 400/500/600. **No oversized hero text.**
- **Fonts are self-hosted** (offline). Verify tabular-figure support in the chosen font files.
- **Printed documents:** a serif with Devanagari coverage may be used for the shop name only (candidates to test: Noto Serif + Noto Serif Devanagari).

**Shape and density**

- 4 px spacing grid; radius 4 px on controls and 6 px on panels; 1 px hairlines; shadows only on overlays.
- Table rows 36 px with a mouse, 44 px on touch, switched automatically by `pointer: coarse`.

**Motion.** 120–160 ms, only to confirm a state change. No decorative animation.

**The streak motif.** A 3 × 16 px brass bar marks:

- the active navigation item;
- the current step in the status timeline;
- the focused table row;
- the rule under the shop name on printed documents.

**Status chips** combine shape, text and colour, never colour alone:

| Chip | Style |
|---|---|
| Booked | Neutral outline |
| In manufacture | Ink |
| QC | Amber outline |
| Ready | Forest outline |
| Delivered | Forest filled |
| On hold | Amber |
| Cancelled | Grey, struck through |
| Overdue | Vermilion dot + text |

**Formatting**

- Money: `₹1,45,000.00` (Indian digit grouping).
- Weight: always 3 decimals + unit (`10.500 g`).
- Purity: `22K · 916`.
- Every total says **incl. GST** or **excl. GST**.

**Alternative considered: "Bahi-khata ledger"** (the merchant's red-bound ledger). It is culturally rich, but red as the brand colour collides with error semantics. Its ruled-ledger layout is still a good fit for **printed statements**.

### G.2 Navigation architecture

**Sidebar** (desktop); collapses to an icon rail in iPad portrait:

| Item | Contents |
|---|---|
| **Today** | Replaces "Dashboard"; action-oriented (G.4) |
| **Orders** | |
| **Customers** | |
| **Karigars** | Jobs + metal ledger |
| **Collections** | Payments, day-end |
| **Catalogue** | |
| **Rates** | |
| **Reports** | |
| **Admin** | Users, roles, devices, settings, backups, audit |

**Header**, always visible:

- global search;
- **today's rates** (22K/24K/silver; amber if not yet entered);
- connection indicator;
- reminders;
- current user, with quick switch and lock.

**Keyboard-first, Tally-style.** Indian counter staff are used to function keys:

| Key | Action |
|---|---|
| F2 | New order |
| F3 / Ctrl+K | Search (order no, mobile, name, HUID, UTR) |
| F4 | Receive payment (in an order) |
| F6 | Rates |
| Ctrl+S | Save |
| Ctrl+P | Print |
| Esc | Close |
| `?` | Shortcut sheet |

### G.3 Screen hierarchy

```
Today
Orders ─ list (saved views: Due this week · Ready · Overdue · On hold)
       ─ New order (booking)
       ─ Order workspace ─ Items · Timeline · Payments · Karigar jobs · Exchange · Files · Documents · History
Customers ─ list ─ Customer profile (orders, ledger, measurements, files)
Karigars ─ jobs board/list ─ Job (issue/receive, reconcile) ─ Karigar ledger (fine-weight balance)
Collections ─ receipts list ─ Day-end summary
Catalogue ─ grid ─ Design (images, specs, "Create order from design")
Rates ─ today's entry ─ history
Reports ─ grouped report list ─ report view (filters, print, Excel/PDF)
Admin ─ users & roles · devices · store & documents · backups · audit log
```

### G.4 Improvements to the supplied wireframes

**Dashboard → "Today"**

- Replace the four large KPI cards with a **compact KPI strip**.
- Below it, **action queues**:
  - *To deliver today*
  - *Overdue*
  - *Ready, customer not yet informed*
  - *Karigar jobs due*
  - *Balances to collect*
  - *Rates not entered* (a blocker)
- Every row is clickable straight into the order.

**Booking (Wireframe 02)**

- Lead with the **mobile number**. Matching customers appear instantly, showing their order count and outstanding balance.
- Items become an **editable line grid**; Enter adds an item.
- A **live price breakdown** shows the rate used, with its time and who entered it.
- **Advance capture** supports split tenders.
- **Save & print slip** (Ctrl+S). The draft auto-saves, so an iPad reload loses nothing.
- **Occasion date** is captured alongside the promised date.

```
┌ New order ─────────────────────────────────────────────────── Draft saved 10:42 ┐
│ Customer [ 98xxxxxx12 ▾ ] Customer A · 4 orders · ₹0 due          [Change]      │
│ Occasion [Wedding ▾] [14 Feb 2027]   Promise [05 Feb 2027]   Priority [Normal ▾] │
├ Items ──────────────────────────────────────────────────────────────────────────┤
│ # Category Design  Metal·Purity  Est.gross  Stones    Size   Making   Est.(excl)│
│ 1 Ring     D-0142  Gold 22K·916  10.000 g   0.250 ct  16     12 %     ₹ …       │
│ 2 Chain    photo   Gold 22K·916  25.000 g   —         20 in  ₹450/g   ₹ …       │
│ [+ Add item  ↵]                                                                 │
├ Rate & estimate ─────────────────────────┬ Advance ─────────────────────────────┤
│ Basis  ● Lock today   ○ Rate at delivery │ Cash [        ]                      │
│ 22K sell ₹ …/10 g · 09:12 · Owner        │ UPI  [ 25,000 ]  Ref [UTR ……… ]      │
│ Metal … Making … Stones … GST …          │ Card [        ]                      │
│ Estimate (incl. GST)        ₹ 1,13,300   │ Balance after advance   ₹ 88,300     │
└──────────────────────────────────────────┴──────────── [Save & print slip ^S] ─┘
```

**Order details (Wireframe 03) → Order workspace**

- **Status per item** (items can sit with different karigars).
- A sticky **money panel**: estimate/invoice, paid, exchange credit, **balance due**.
- **State-aware actions:** only valid next steps are shown.
- History and audit sit one tab away.

```
ORD-26-00123 · Customer A · 98xxxxxx12 · Wedding 14 Feb · Promise 05 Feb (in 3 days)
┌ Items ─────────────────────────────────────────────┐ ┌ Money (incl. GST) ──────┐
│ 1 Ring 22K   est 10.000 g   ▌In manufacture         │ │ Estimate     ₹ 1,13,300 │
│   Karigar A · due 01 Feb · issued 10.500 g          │ │ Paid         ₹   25,000 │
│ 2 Chain 22K  final 24.870 g ▌Ready · HUID ••••23    │ │ Exchange     ₹        0 │
└─────────────────────────────────────────────────────┘ │ Balance due  ₹   88,300 │
 Timeline · Payments · Karigar jobs · Exchange · Files  └─────────────────────────┘
 [Receive payment F4]  [Advance status ▾]  [Print ▾]
```

**Karigar jobs (Wireframe 04)**

- Issue and receive become **ledger entries** that show gross **and fine** weight.
- Reconciliation shows the difference vs the allowed wastage. Closing a job that is over the allowance needs approval.
- The karigar's running balance is always visible.

**Order list (Wireframe 05)**

- **Saved views** instead of KPI cards.
- Columns: order no, customer + mobile, item summary, promise date (relative: "in 2 days"), status chip, **balance due**.
- Dense rows; sortable; the filter is focused with `/`.

**New screens**

- **Rates:** today vs yesterday with % change; confirmation for large jumps.
- **Day-end:** collections by tender vs counted cash.
- **Lock screen:** PIN user switching.

### G.5 Design system before screens

1. **Tokens:** colour, type, spacing, radius, elevation, density; light theme first, dark-ready variables.
2. **Primitives:** restyled shadcn/Radix components.
3. **Domain composites:**
   - `MoneyInput` (₹, en-IN grouping, paise-safe)
   - `WeightInput` (3 decimals, mg-safe)
   - `PurityPicker`
   - `RateChip`
   - `StatusChip`
   - `Timeline`
   - `LedgerTable`
   - `TenderSplit`
   - `ApprovalDialog` (owner PIN)
   - `ConnectionBanner`
   - `PrintFrame`
4. **Patterns:** list page, workspace page, form with live summary.
5. **States, defined once and reused everywhere:**
   - loading (skeleton rows, not spinners);
   - empty (says what to do next);
   - error (what happened + what to do);
   - **disconnected** (mutations disabled, drafts kept);
   - **conflict** (reload and reapply).
6. **Living style page** inside the app (`/dev/design`). Storybook is optional later.
7. **Touch:** 44 px targets on coarse pointers; no hover-only actions; iPad landscape shows list + detail side by side.
8. **Accessibility:** WCAG 2.1 AA contrast; a visible focus ring (ink outline + brass streak); no colour-only meaning.

---

## H. Additional ideas

### H.1 Business-critical (recommend in Release 1)

1. **Day-end collection summary** by tender, with a cash count.
2. **Rate safeguards:** "today's rates not entered" blocker; large-change confirmation; explicit units.
3. **Custody intake** for repairs and customer-supplied metal: weight, photos and a printed receipt. This prevents the most common dispute.
4. **Owner PIN override** for discounts, cancellations, refunds and backdating, on any device.
5. **"DUPLICATE" watermark** and print log for every reprint.
6. **Cash-limit and PAN prompts** (s.269ST / Rule 114B) [Verify CA].
7. **Go-live migration tool:** import customers, and enter **open orders with opening advances** without generating new receipts. Then a 2-week **parallel run**.
8. **Backup health on the dashboard** plus the weekly automatic restore test.
9. **Karigar fine-weight ledger** with a monthly statement.
10. **Delivery signature capture** on iPad (customer or collecting relative) on the delivery acknowledgment.
11. **Occasion date** tracking and sorting.
12. **Draft auto-save** on booking.
13. **Full data export** (Excel/CSV) for the owner. It builds trust and protects the client from lock-in.
14. **Terms & conditions** printed on booking slips (rate lock, cancellation).

### H.2 Optional (later, only if the client wants them)

- **Click-to-WhatsApp:** a `wa.me` link with a prefilled message ("Your order ORD-… is ready"), opened on the device. No API, no cost, no consent infrastructure beyond the customer's own chat.
- **QR code on booking slips:** scan with the iPad to open the order.
- **Customer presentation mode** on the iPad: browse the catalogue without exposing other customers' data.
- **Sales register / GST data export** in the accountant's format (Tally import format, if they use Tally).
- **Owner remote access** (read-only) via a WireGuard/Tailscale-style VPN.
- **"Lower of booking or delivery rate"** price protection, if the shop offers it.

### H.3 Deliberately not recommended now

- Inventory and stock management.
- Gold savings schemes (monthly instalment plans): likely to be requested, but a module in its own right.
- Accounting integration.
- Customer portal.
- Generic offline sync.
- Multi-branch UI.
- AI features.

The architecture leaves room for each of them.

---

## I. Development roadmap

Assumptions: one experienced full-time developer; the client is available weekly for decisions; real printers and iPads are available for prototypes. Durations are estimates, not commitments.

| Milestone | Weeks | Deliverables | Depends on | Testing | Acceptance |
|---|---|---|---|---|---|
| **M0 Discovery closure & prototypes** | 3 | Client workshop (App. B); **PDF v0.3 signed**; ADRs for stack decisions; P1–P6 prototype report | This review | Prototypes on real hardware | Blocking questions answered; prototype pass criteria met or alternatives chosen |
| **M1 Foundations** | 4 | Monorepo, CI, Windows host install v0 (PostgreSQL + service + CA), migrations, auth/sessions/devices/PIN lock, permission guard, audit, number series, idempotency, outbox/SSE, file store, i18n scaffold, **design tokens + core components**, app shell, connection banner, **local backup + restore script** | M0 | Unit + integration (real PostgreSQL); kill-process tests | Login on Windows + iPad over HTTPS; every mutation audited; permissions enforced server-side (tests) |
| **M2 Customers, rates, pricing** | 3 | Customers (dedup, merge, measurements); rates (sides, units, history, safeguards); **pricing engine** | M1 | Golden tests: **client's/CA's worked examples**; property tests (rounding, no overflow) | CA signs off the calculation examples |
| **M3 Orders & tracking** | 5 | Booking flow, multi-item, attachments (iPad camera), rate locks, item state machine, revisions, booking slip/estimate print, Today screen v1, in-app reminders | M2 | E2E booking (Playwright); concurrency conflict tests | 1-item booking < 2 min; live updates across devices |
| **M4 Payments & exchange** | 4 | Receipts with split tenders, reversals/refunds, balances, receipt printing, old-metal exchange + receipt, cash-limit rules, day-end summary | M3 | **Fault injection:** drop network mid-payment, double submit, retry storms; ledger property tests | Zero duplicates under fault tests; balances reconcile |
| **M5 Karigar & manufacturing** | 3 | Karigars, jobs (multi-stage), job cards, fine-weight ledger, reconciliation with approvals, labour and karigar payments | M3 | Ledger tests vs hand-calculated sample month | Matches the shop's own reconciliation for a sample period |
| **M6 Final billing & documents** | 3 | Final weights/HUID, final pricing, **gap-free invoices**, credit notes, delivery acknowledgment, statements, quotation; A4/A5/80 mm templates; duplicate marking | M4, M5 | Numbering under concurrency; print tests on real printers | CA approves the invoice format; numbering gap-free |
| **M7 Reports, catalogue, admin** | 4 | Reports with filters + Excel/PDF; design catalogue + order-from-design; role editor; backup UI + offsite + restore verification; **Hindi/Marathi translations** | M6 | Report totals cross-checked against the ledger | Owner and accountant accept the reports |
| **M8 Hardening, migration, pilot** | 4 | Data import, open-order migration, installer polish, runbooks (install, update, restore, DR), staff training, **2-week parallel run**, go-live | M7 | DR drill: restore offsite backup onto another PC; security review | Parallel run matches paper; DR drill passes; go-live sign-off |

**Total: ~33 weeks, plus ~15% contingency, which gives ~8–9 months.**

**Release scope [Rec]**

| Release | Contents |
|---|---|
| **R1 (go-live)** | M0–M6, plus the essential reports inside modules (pending, deliveries due, outstanding, day collections, karigar balances), backup with offsite copy, English UI (plus Hindi/Marathi if the client marks it essential) |
| **R2** | Catalogue polish, analytics and charts, profit report (once the cost model is defined), dark mode, WhatsApp links |

If the client needs Marathi from day one, move the translations into R1. The i18n infrastructure exists from M1 either way.

---

## J. Final recommendation

### J.1 Recommended stack

| Layer | Choice |
|---|---|
| UI | React + TypeScript + Vite · Tailwind · shadcn/ui (restyled, owned) · TanStack Query/Table · React Router · React Hook Form + Zod · i18next · Lucide · vite-plugin-pwa |
| Shared | `packages/domain`: Zod schemas, money/weight types, **pricing engine**, state machines |
| Windows client | Edge-installed PWA → **Tauri 2 thin shell (loads host URL)** if the printing prototype needs silent multi-printer printing; Electron as the fallback shell |
| iPad | Safari PWA (home-screen install) |
| Backend | **TypeScript + Fastify + Kysely** (decided, D1) |
| Real-time | **SSE + outbox** (replaces WebSockets) |
| Database | **PostgreSQL 18** (re-evaluate 19 at go-live); integer money/weights; UUIDv7 |
| Documents | **HTML/CSS print templates** (replaces pdfmake); ExcelJS server-side; headless-browser PDF deferred |
| Security | Argon2id · server-side sessions · RBAC permission codes · device enrollment · PIN lock/switch · owner override · private-CA HTTPS · insert-only audit |
| Operations | Windows services (auto-start, restart on failure) · restic encrypted backups (local + offsite) · weekly automatic restore test · guarded upgrades with rollback |
| Tooling | pnpm · Git/GitHub + Actions · Vitest · Playwright · Biome/ESLint |

### J.2 Position summary

| | |
|---|---|
| **I agree with** | The modular monolith; PostgreSQL; React/TS; one shared frontend; PWA for iPad; backend-authoritative rules; integer/fixed-precision money; append-only financial records; LAN-first with a cloud path; designing the design system before screens; deferring cloud, WhatsApp and inventory |
| **I disagree with** | Rust as the default backend for this team size and app type (conditional; C.1). Tauri as a *bundled* app (it should be a thin shell, if needed at all). pdfmake (Devanagari risk). WebSockets (SSE is a better fit). Dark mode in v1 (needs client consent to defer) |
| **I would change** | The status model (item-level states, overdue as a flag, payments not stages). Exchange becomes a tender, not an order type. Rates gain side + unit. Rates move out of Settings. Dashboard → "Today" queues |
| **I would simplify** | No Zustand unless needed; no charts in v1; no generic repository layer; no Docker on the shop PC; no offline sync; no NestJS |
| **I would add** | Device enrollment, PIN lock, owner override; idempotency + outbox; gap-free invoice series; karigar fine-weight ledger; custody intake; day-end summary; cash-limit/PAN prompts; backup verification; go-live migration tooling; Playwright + fault-injection tests; `store_id`; UPS and DHCP-reservation requirements |
| **I would defer** | Cloud deployment, WhatsApp/SMS API, server-side PDF, analytics charts, dark mode, cross-script search, PITR, multi-branch UI, inventory, savings schemes |

### J.3 Decisions needed

**Yours (developer)**

1. ~~Backend language~~: **decided**, Fastify + TypeScript (D1).
2. ~~SSE instead of WebSockets~~: **accepted** (D2).
3. ~~HTML print templates instead of pdfmake~~: **accepted** (D3); still checked with Marathi text in P1.
4. ~~Integer units, UUIDv7, `store_id`~~: **accepted** (D4).
5. Approve the M0 prototype plan. Collect the printer details (E.6) and the iPad model and iPadOS version from the client.
6. Host machine: an existing shop PC, or a dedicated mini PC (E.1).

**The client's**

1. Sign a **revised PDF v0.3** reflecting the LAN + iPad architecture and the answers in Appendix B.
2. All **Blocking** business rules in B.2 (pricing, rate lock, exchange, cancellations, ready-made stock, partial delivery).
3. Printers, paper sizes, document list and languages.
4. Host PC (Windows 11, SSD, UPS, wired) and router access for the DHCP reservation.
5. Backup destination (in **their** account) and the person responsible.
6. Permission matrix + approval rights; R1 module scope; dark-mode deferral; data migration scope.

**Their CA's**

GST rates and HSN/SAC per order type, invoice format and numbering, exchange tax treatment, rounding, advance-receipt treatment, cash/PAN/PMLA rules, e-invoicing applicability.

---

## Appendix A — Traceability: PDF items not kept as-is

Every PDF requirement not listed here is **kept as written**. Nothing has been silently removed.

| PDF ref | Requirement | Proposed treatment |
|---|---|---|
| p.2 Order type | "Exchange" as an order type | Exchange becomes a tender on any order (+ possibly a standalone purchase) [Verify] |
| p.3 Item details | Platinum | Keep **only if** platinum rates/exchange are added; else remove [Verify] |
| p.3 Metal rates | Daily rate entry | Add rate **side** (sell/buy) and **unit** |
| p.4 Order stages | "Advance received", "final billing & delivery" as stages | Payment is a badge; billing and delivery are separate events; item-level states (F.4) |
| p.4 Other statuses | Overdue as a status | Derived flag (the PDF itself suggests this) |
| p.4 Methods | Payment methods | Add cheque [Verify] and split tender |
| p.5 Metal tracking | Per-job reconciliation | Also a per-karigar running fine-weight ledger |
| p.6 Document branding | PDF export | Windows "Save as PDF" in v1; server-side PDF deferred |
| p.6 Optional messages | WhatsApp/SMS | Deferred; click-to-WhatsApp links offered as a cheap interim |
| p.7 Profit report | Revenue less recorded costs | Deferred to R2 until the cost model is defined |
| p.8 Permission matrix | 10 permissions | Expanded to ~30 codes; owner PIN override added |
| p.9 Offline operation | "Single-store local setup" | Superseded by the LAN host design (works without internet) |
| p.9 Compatibility | Windows 10 and 11 | Clients: both. Host: Windows 11 recommended |
| p.11 Navigation | Rates under Settings (wireframe) | Rates top-level + header chip |
| p.11 Appearance | Light and dark modes | Light in R1; dark mode deferred to R2 **with client consent** |
| p.12 Initial assumptions | Windows desktop, offline-first, one store | Superseded by the brief: LAN, Windows + iPad, one store (branch-ready data model) |

---

## Appendix B — Client questionnaire

*Written for the shop owner, in plain language. Bring it to the workshop. Your answers decide how the software calculates and records things, so "it depends" answers are useful. Please tell us what it depends on.*

**About your shop and devices**

1. How many computers and iPads will use the system? Which computer can stay switched on all day as the "main" one?
2. Is there a UPS for that computer and for the internet router?
3. Which printers do you have? For each one: is it a small roll (receipt) printer or a normal paper printer? What is the brand and model (a photo of the label is enough)? How is it connected (USB cable to a computer, network cable to the router, Wi-Fi or Bluetooth)? Which computer is it attached to? Which papers should come out of it? If you haven't bought printers yet, tell us and we'll suggest models that work with both the computers and the iPads.
4. Do you have a separate Wi-Fi for customers?

**Orders**

5. Do you also sell ready-made jewellery from the showroom, or does this system only cover made-to-order and repair work?
6. Can one order have items that are ready at different times? Do you ever deliver part of an order?
7. For repairs: do you weigh and photograph the customer's item when you receive it, and give them a receipt?
8. Do customers sometimes give their own gold to be made into new jewellery (not selling it to you)?
9. Do you send items for hallmarking? At what point, and how long does it take?
10. Do you need to record a wedding or function date separately from the delivery date?

**Rates and pricing**

11. How do you quote gold and silver rates: per gram, per 10 grams, per kg? Do you use a different (lower) rate when buying old gold?
12. When you "lock" a rate at booking: is there a minimum advance? Does the lock expire? What happens if the customer collects late?
13. Do you ever convert an advance into a fixed weight of gold?
14. How do you calculate wastage: a percentage of weight, or an amount?
15. How do you calculate making charges: per gram, a percentage, or a fixed amount? On net or gross weight?
16. Who may give discounts, and on what: making charges only, or the total?
17. How do you charge for stones (per carat, per piece)? Do customers bring their own stones?
18. If the final price is higher than the estimate, do you ask the customer before delivering? Above what difference?

**Payments**

19. Which payment methods do you accept: cash, UPI, card, bank transfer, cheque? Can one payment be split (part cash, part UPI)?
20. If a customer pays more than the final amount: do you refund it or keep it as credit for next time?
21. If an order is cancelled: how much of the advance is returned? Who approves this?
22. Do you ever deliver jewellery before the full amount is paid?
23. Do you do a cash count at closing time?

**Old gold exchange**

24. How do you value old gold: tested purity × rate? What deductions do you apply?
25. How do you test purity (touchstone, karat meter)? Who does it?
26. Do you also buy old gold for cash, without a new order?

**Karigars**

27. How do you give metal to karigars, and how do you settle accounts with them (by pure-gold weight)?
28. How much wastage do you allow a karigar? Who approves extra?
29. Does one item go to more than one karigar (e.g. making, then stone setting)?
30. How do you pay karigars: per gram, per piece? How often?

**Documents, language, staff**

31. Which documents do you want to print? Please share any current formats or samples.
32. What terms and conditions should appear on booking slips and receipts?
33. Which language should staff see on screen? Which language for printed slips and invoices?
34. Who are the staff users and what should each be allowed to do? Who approves refunds, rate changes and corrections?

**Data, backup, rollout**

35. Do you want to bring in existing customers and open orders from your books? Roughly how many open orders do you have right now?
36. Where should backups be stored outside the shop, and who will own that account?
37. Which modules must work on day one, and which can come in a second phase?
38. Can your accountant review the invoice format, tax and rounding rules with us?

**For the accountant (CA)**

39. Applicable GST rates and HSN/SAC for jewellery sales, making charges, repairs and job work. GST on advances.
40. Does old gold exchange reduce the taxable value, or is it treated only as a means of payment?
41. Invoice numbering format and rounding (per line, per invoice, round-off to the nearest rupee?).
42. Cash-limit (s.269ST), PAN (Rule 114B) and PMLA obligations relevant to this shop; e-invoicing applicability.

---

## Appendix C — Glossary

| Term | Meaning |
|---|---|
| Karigar | Goldsmith / artisan who manufactures the jewellery |
| Fineness / purity | Parts per thousand of pure metal: 22K = 916, 18K = 750, 14K = 585; silver 925 |
| Tunch | Purity % agreed in karigar dealings |
| Fine weight | Gross weight × fineness / 1000; the pure-metal equivalent used to settle karigar accounts |
| Gross / stone / net weight | Total weight / weight of stones / metal weight (gross − stones) |
| Wastage (VA) | Metal loss in making, charged to the customer as extra weight or an amount |
| Making charges | Labour charge billed to the customer (fixed, per gram, or %) |
| HUID | 6-character hallmark unique ID per piece under BIS hallmarking |
| Rate lock | Fixing the metal rate at booking instead of at delivery |
| Tender | A method used to pay (cash, UPI, exchange credit…). One receipt can have several |
| Idempotency key | Unique id per submission, so a retried request is never recorded twice |
| Outbox | Events stored in the same DB transaction as the change, then broadcast |
| SSE | Server-Sent Events: one-way server → browser stream with automatic reconnect |
| Private CA | A certificate authority created for the shop, trusted only by the shop's devices |

---

## Sources checked for this review

- Apple — About upcoming limits on trusted certificates (398-day rule; user-added roots exempt): https://support.apple.com/en-qa/102028
- Apple Developer Forums — reports on `window.print()` behaviour in iOS web apps: https://developer.apple.com/forums/thread/22911 , https://developer.apple.com/forums/thread/87624
- Can I use — `window.print`: https://caniuse.com/mdn-api_window_print
- Microsoft — WebView2 printing how-to: https://learn.microsoft.com/microsoft-edge/webview2/how-to/print
- Microsoft — `CoreWebView2.PrintAsync` (silent print, `PrinterName`): https://learn.microsoft.com/en-us/dotnet/api/microsoft.web.webview2.core.corewebview2.printasync
- Tauri 2 — capability reference (remote URLs): https://v2.tauri.app/reference/acl/capability/
- PostgreSQL 19 release notes (released 2026-11-19): https://www.postgresql.org/docs/19/release-19.html
- Windows 10 consumer ESU extended to Oct 2027: https://www.bleepingcomputer.com/news/microsoft/microsoft-quietly-extends-free-windows-10-esu-support-to-october-2027/
- Devanagari shaping failures in PDF libraries without a shaper: https://github.com/py-pdf/fpdf2/issues/365 , https://groups.google.com/g/pdfium/c/pwtg4PBZekU , https://www.github.com/dompdf/dompdf/issues/2855
- W3C Devanagari layout requirements: https://www.w3.org/TR/deva-lreq/

Statements marked [Verify] were **not** confirmed by these sources. That includes iPad standalone printing, pdfmake's Devanagari behaviour, Tauri access to WebView2 printing, Edge kiosk printing, and all Indian tax/compliance rules. They are prototype items or questions for the CA.
