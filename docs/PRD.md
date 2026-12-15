# JCOMS — Product Requirements

**v2.0 · 11 December 2026** · Replaces v1.0. Simplified on the owner's direction (D20–D24): the app is the shop's order book on screen, and nothing more.

| | |
|---|---|
| **Status** | Agreed scope. The one open question is in [§11](#11-open-questions). |
| **Owner of this document** | The developer. Update it whenever a decision changes. |
| **Sources** | [project-summary.md](project-summary.md) (one page for the shop owner), [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md), `Jewellery_Order_Management_Client_Review_v2.pdf` (the original wish list, now cut down by D20–D24), [technical-discovery-review.md](technical-discovery-review.md) (background, mostly superseded), [prototype/index.html](../prototype/index.html) (the clickable demo of this scope, in the earlier look), [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) (the look and the shared screen parts). |
| **Precedence** | Decision log ([§12](#12-decision-log)) → this PRD → project-summary.md → the PDF → the review. |

## 1. What it is

**The shop's order book, on the shop's computers and iPad.** Staff use it to:
- write down a new order;
- move it along as the work happens;
- see what's due, what's late and what's ready;
- see which karigar has it;
- see how much the customer still owes.

It is **not** a billing system:
- the customer gets the handwritten slip, as today;
- final bills stay outside the app;
- there's no printing at all.

> **Guiding rule: easy before complete.** A new staff member must be able to use every screen without training. If a feature needs explaining, it's too complicated: simplify it or leave it out.

## 2. How it fits the shop day

1. **The customer orders.** Staff write the paper slip as today, take any advance, and hand the slip over.
2. **Staff enter the order** in the app from the slip, in under a minute.
3. **As the work happens,** anyone taps the next step: *With karigar → Ready → Delivered*. Every device sees it straight away.
4. **When it's Ready,** the app shows the customer's mobile number so someone can call them.
5. **The customer comes back with the slip.** Staff search the customer's mobile number or name, see the money due, take the balance and tap *Delivered*.
6. **Each morning,** someone types today's metal rates on Today, from the shop's rate board, and the owner sees what's due, what's late, what's ready, and who owes money.

## 3. Users and signing in

| Role | Can do |
|---|---|
| **Staff** | Everything day to day: new orders, steps, payments, assign a karigar, edit order details, type today's metal rates |
| **Owner** | Everything staff can, plus the owner-only actions below |

**Owner-only actions:**
- cancel an order;
- undo a payment;
- reopen a delivered or cancelled order;
- manage staff and karigars;
- manage the metal types (RATE-1);
- see backups.

- **Signing in:** tap your name and enter a 4-digit PIN. The device stays signed in, and switching to another staff member takes two taps.
- **History:** everything saved records who did it and when.
- **No Accountant role (D23).** The owner can add anyone as Staff.

## 4. Screens

| Screen | What's on it |
|---|---|
| **Today** | Today's metal rates at the top (RATE-2), then Due today and tomorrow · Late · Ready to collect (with the newest call note) · Money due. A big **New order** button |
| **New order** | One page: customer, salesperson, items, delivery date, karigar, amount, URD and advance |
| **Order** | The steps as a big progress bar (one tap to move on), which karigar has it, money (total / URD / paid / due), add payment, **Note the call** and the newest note, history |
| **Orders** | A search box plus filters: Open, Late, Ready, Due this week, On hold, Delivered, Cancelled, All |
| **Customer** | Name, mobile, notes, their orders, total they owe |
| **Karigars** | The karigar list; each one shows the orders they have now, with late ones highlighted |
| **Settings** (owner) | Staff and PINs, metal types, karigar list, backup status |

## 5. Requirements

Priority: **Must** (needed for go-live), **Should**, **Could**.

### 5.1 New order

| ID | Requirement | Priority |
|---|---|---|
| ORD-1 | Fields: customer (mobile + name), delivery date, Urgent yes/no, karigar (optional, can be set later), notes. The app gives each order its own number. There is no slip number field (D25). The staff member who entered the order is recorded automatically; the salesperson who sold it is picked (ORD-8). | Must |
| ORD-2 | One or more items: what it is, picked from the list (Ring, Chain, Necklace, Bangles, Earrings, Mangalsutra, Bracelet, Pendant, Anklet) or typed. A typed name that isn't on the list joins it for every device once the order is saved; one that is, ignoring capitals and spaces, is that name (D38). Then the metal (from the owner's list, RATE-1), the rate it was booked at (RATE-3), approximate weight in grams (optional), size (optional), notes, photo (optional, from the iPad camera). | Must |
| ORD-3 | Money: the estimated total as written on the slip, URD taken (PAY-8), and the advance with how it was paid. All optional (a repair may have no advance). | Must |
| ORD-4 | Typing a known customer's mobile number fills in the name and shows their open orders. A new number creates the customer. A customer picked this way keeps their saved name: a new order never renames them, because families share numbers. | Must |
| ORD-5 | Entering an order from a slip takes **under a minute**. | Must |
| ORD-6 | Order details can be edited later (everything except the customer and payments); each edit is recorded in the history with what it was and what it is now. Once an order is delivered or cancelled, only the owner can edit it. | Must |
| ORD-7 | Order numbers start at 1001 and run on with **no gaps**: a failed save or a power cut never skips a number, and an order never changes its number (D30). | Must |
| ORD-8 | **Salesperson:** each order records the staff member who sold it (D42). New order shows everyone on the staff list as one-tap choices, starting with whoever is signed in, so the owner can enter a slip for someone else. It can be changed in Edit details, and the history says "Salesperson: Kiran". The order page shows it under Details, beside who entered it. Someone removed from the staff list stays on the orders they sold but can't be picked for new ones. Orders saved before this have the person who entered them. | Must |

### 5.2 Steps

| ID | Requirement | Priority |
|---|---|---|
| STA-1 | Steps: **Booked → With karigar → Ready → Delivered**, shown as a big progress bar on the order. | Must |
| STA-2 | One tap moves to the next step. Moving to *With karigar* asks which karigar if none is set: one from the list, or a new name typed, which joins the list (KAR-1). *Ready* shows the customer's mobile to call. *Delivered* opens the hand-over form (PAY-3). | Must |
| STA-3 | A step can go back one, to correct a mistake. Going back from *Delivered* is owner-only. | Must |
| STA-4 | **On hold** (remembers the step it was at) and **Cancelled** (owner-only; the owner can reopen it). | Must |
| STA-5 | **Late** shows automatically when the delivery date has passed and the order isn't delivered or cancelled. It's a flag, not a step. | Must |
| STA-6 | Every change appears on every device straight away and is kept in the order's history with who and when. If two devices tap a step at the same moment, the order moves once and the other device is told "Someone just moved this order to …". | Must |
| STA-7 | **Note the call** (D44): after calling a customer whose order is *Ready*, staff note what they said ("No answer", "Will bring the old chain"), the day they said they'd come (today, tomorrow, in 2 days, in a week, or any date up to a year ahead), or both. Any open order can take a note (*Add a note* under History). Notes go in the order's history with who and when, and are never changed; a newer one takes over. The newest shows under "Call … to collect" on the order, and under the order on Today and in the order lists (not under Money due), with the day it was written: "Today: Coming Thu 17 Dec · Will bring the old chain". Once that day has passed and the order is still open, it reads "Was coming …" in amber. | Must |

### 5.3 Money

| ID | Requirement | Priority |
|---|---|---|
| PAY-1 | Add a payment at any time: amount, how it was paid (Cash, UPI, Card, Bank, URD), optional reference number. | Must |
| PAY-2 | **Due = total − paid**, worked out automatically. The total is the final amount if entered, otherwise the estimate. With no estimate and no final amount yet, the order says Due "Set at hand-over". | Must |
| PAY-3 | At delivery, a final amount can be entered if it differs from the estimate. **Hand over to customer** asks for the final amount (empty: the estimate stands), the money taken now (it starts at what is due) and how, then **Mark Delivered** saves all of it at once. Money may still be due after delivery; it stays on the order until paid. The final amount can be corrected later in Edit details (by the owner once delivered). | Must |
| PAY-4 | Payments are **never edited or deleted**. The owner can undo a wrong one; it stays visible, struck through, labelled "undone by …". An undo can't itself be undone: enter the payment again instead. | Must |
| PAY-5 | A payment can't be saved twice, even on a double tap or slow Wi-Fi. | Must |
| PAY-6 | Money given back (e.g. on a cancelled order) is entered as a refund. If the customer paid more than the total, the order shows **Refund due**, but only once the total is settled (cancelled, or a final amount set); paying more than an estimate shows "Paid over the estimate" instead. Money back can't be more than was paid on the order. A cancelled order takes no new payments; the owner reopens it first. | Must |
| PAY-7 | The app is the shop's only record of advances and dues. | Must |
| PAY-8 | **URD:** old gold or silver a customer gives in exchange counts as paid, at the amount agreed with the customer (D43). The app doesn't value the metal (D24). New order takes URD and the advance as two amounts, the advance with how it was paid (Cash, UPI, Card, Bank); each is saved as its own payment, and the history says "URD ₹20,000". A later payment, or the money taken at the hand-over, can be URD too. The order's Money shows URD on its own line between the estimate and Paid, so Estimate − URD − Paid = Due. While entering old orders, URD already taken is marked "paid before go-live" like the advance. | Must |

### 5.4 Today, search and lists

| ID | Requirement | Priority |
|---|---|---|
| TOD-1 | Today shows: due today and tomorrow, late, ready to collect, money due. Each line opens the order. *Late* is any open order past its delivery date (on hold too). *Due today or tomorrow* leaves out ready ones, which are under *Ready to collect* with the mobile to call and the newest call note (STA-7). *Money due* shows the total and the five who owe most; a refund due on a cancelled order doesn't reduce it. The figures on top open the matching filter. | Must |
| TOD-2 | The **New order** button is on every screen (F2 on the PCs). | Must |
| SRCH-1 | One search box on every screen: mobile number, name or order number. Digits find order numbers that start with them (the exact number first) and, from 3 digits, mobiles that contain them (spaces ignored); anything else finds names that contain it, from 2 letters. Arrow keys and Enter open a result; **/** jumps to the box on the PCs. | Must |
| LIST-1 | The order list has filters (Open, Late, Ready, Due this week, On hold, Delivered, Cancelled, All) and is sorted by delivery date: the nearest first for work in hand, the latest first for Delivered, Cancelled and All. Each filter shows its count. *Due this week* is open orders due in the next 7 days. A list shows up to 200; search finds the rest. | Must |

### 5.5 Customers and karigars

| ID | Requirement | Priority |
|---|---|---|
| CUS-1 | Customer: name, mobile, notes (e.g. ring size). Created from the New order screen. | Must |
| CUS-2 | The customer page shows their orders and the total they owe. | Must |
| CUS-3 | Warn when a mobile number already belongs to another customer (families share numbers, so it's allowed after the warning). The New order screen lists the names on that number to tap; typing another name makes a new customer. | Should |
| KAR-1 | Karigars: name and phone (optional), changed and removed by the owner; staff see the list. The owner adds them on the Karigars screen, and anyone entering an order can add one by typing a new name where the karigar is picked (New order, Edit details, Send to karigar): saving adds them to the list, with no phone (D38). Two karigars on the list can't share a name: a typed name already on the list, ignoring capitals, is that karigar. A removed karigar stays on the orders they had but can't be picked for new ones. | Must |
| KAR-2 | The karigar page shows the orders they have now, with late ones highlighted. "Have now" is *With karigar*, or on hold while with them; orders booked for them but not sent yet are not on it. A karigar's name on the Karigars screen opens it. | Must |

### 5.6 Staff and history

| ID | Requirement | Priority |
|---|---|---|
| AUTH-1 | The owner adds and removes staff and sets their PINs. On a new shop PC the first person to open the app becomes the owner; that can only be done on the shop PC itself. Removed staff can't sign in, but their name stays on what they saved. | Must |
| AUTH-2 | Sign in with name + 4-digit PIN; switch staff in two taps; the device stays signed in. After 5 wrong PINs in a row the name is locked for 5 minutes; a new PIN from the owner unlocks it at once. | Must |
| AUTH-3 | Staff don't see owner-only buttons. | Must |
| AUTH-4 | If the owner forgets their PIN, an administrator on the shop PC sets a new one with "Reset owner PIN" from the install package. It also unlocks the owner and signs them out on every device. There is no reset from the screens. The shop PC's everyday Windows account is a standard user, and the owner keeps the administrator password, so staff can't run it. | Must |
| AUD-1 | Every order keeps a simple history: what changed, who, when. | Must |

### 5.7 Backups

The owner sees one line on Today; nobody else has to think about backups.

| ID | Requirement | Priority |
|---|---|---|
| BAK-1 | Automatic backup every hour while the app is running, when it starts (if the last copy is over an hour old) and when it is stopped (D31: the app stops when Windows shuts down). | Must |
| BAK-2 | Encrypted backups kept on the shop PC only, in a folder of their own; no online copy (D34). A USB drive can be added later as a second place with one setting. | Must |
| BAK-3 | Restore is tested automatically every week: the latest copy is restored into a spare database and checked. | Must |
| BAK-4 | The owner's Today screen shows "Backups OK" with the time of the last copy, or a warning if the last copy is more than 2 hours old while the app runs, or a backup or the weekly restore test failed. | Must |
| BAK-5 | The owner keeps the backup password written down and sealed. | Must |

### 5.8 Go-live: old orders

There are about 8–10 new orders a day, so roughly 100–300 will be open at go-live.

| ID | Requirement | Priority |
|---|---|---|
| MIG-1 | The old orders (already open in the paper book at go-live) are entered with the normal New order screen, plus two extra fields: the step it's at now (Booked, With karigar or Ready; With karigar needs the karigar), and the advance already paid (marked "paid before go-live"). The owner switches **Entering old orders** on in Settings before go-live and off on the go-live day (D37); while it's on, New order on every device shows the two fields and a note saying so. The history says "Entered as an old order, at With karigar". An order whose form was opened before the switch went off is refused and started again. | Must |
| MIG-2 | Entry can start a few days before go-live, from all 4 devices at once. | Should |

### 5.9 Metal rates

| ID | Requirement | Priority |
|---|---|---|
| RATE-1 | **Metal types.** The owner keeps the list in Settings: a name, and how its rate is written (per gram, per 10 g or per kg). It starts with Gold 24K, Gold 22K and Gold 18K (per 10 g) and Silver (per kg). Two metals can't share a name. A metal no longer used is hidden, not deleted: new items can't pick it, and orders that have it keep it. At least one metal stays shown. | Must |
| RATE-2 | **Today's rate.** Each morning, the owner or a staff member types each metal's rate from the shop's rate board, in one form on Today (D39); no internet. Today shows the rates at the top, with the change since the last rate and who set them when. Until they're set, it shows the last rates, marked as such. A correction later in the day is a new rate; the latest one counts. | Must |
| RATE-3 | **Booking rate.** Each item on a new order records the rate it was booked at, in its metal's way of writing it. It's filled in from today's rate for that metal, and can be changed, typed when today's isn't set, or left empty. It isn't filled in while entering old orders (MIG-1). The order page shows "Booked at ₹71,900 per 10 g". It is a record only: no price is worked out from it (D24). | Must |
| RATE-4 | Every rate is kept with who set it and when. Rates are never changed or deleted; PostgreSQL refuses it, as for payments. | Must |

## 6. Rules behind the scenes

Nobody sees these, and the code never breaks them.

1. **Weights are exact to 0.001 g; money is exact to the paisa.** No floating-point numbers anywhere.
2. **Payments are never edited or deleted.** Undo is a new entry.
3. **A payment can't be saved twice.**
4. **Times** are stored in UTC, dates are in Indian time, and only the shop PC's clock is used.

## 7. Not included

| Not included | Instead |
|---|---|
| Billing, invoices, GST bills, bill numbers | Billing stays outside the app (D20) |
| Printing of any kind | The customer gets the handwritten slip (D5, D20) |
| Rates fetched from the internet | Today's rates are typed each morning from the shop's rate board (D39) |
| Price calculator | Staff work out the estimate as they do today |
| Old gold valuation | URD (old gold or silver taken in exchange) is a payment at the amount agreed (PAY-8) |
| Karigar metal issued/returned, labour payments | Later, only if asked |
| Design catalogue | Later, only if asked |
| Messages to customers (WhatsApp/SMS) | Staff call from the number shown (D5) |
| Hindi/Marathi | English only (D10) |
| Stock / inventory | — |
| Accountant role | Owner and Staff only (D23) |

## 8. Later, only if the shop asks (after go-live)

Each would be a small milestone of its own:
- **Simple reports:** orders per month, orders per salesperson, a list of money due with Excel export, karigar workload.
- **URD details:** the weight and purity of the old metal taken in, beside its amount.
- **Call reminders:** a list of customers to call again (no answer, or a day they said they'd come that has passed), and sorting Ready to collect by that day.
- **Karigar metal tracking:** metal issued and returned, and labour payments.
- **Price calculator** and **old gold valuation**.
- **Design catalogue.**

## 9. Where it runs

- **The shop PC (main computer)** holds all the data and runs the app.
  - It runs **Windows 10 Pro** (D41). The app still relies on nothing that only Windows 11 or Pro has, so it would run the same on a Home PC.
  - It's on during shop hours and plugged into the UPS. **The app is started by hand** each morning with the "Start order book" icon on its desktop, not when Windows starts (D31). It stops by itself when Windows shuts down; the installer switches off Windows' Fast startup so that "Shut down" really stops it (D35).
- **Devices (D15):** the main PC plus 2 other PCs, which use the app installed from Microsoft Edge; and 1 iPad, which uses it from the home screen. There's no desktop app (D7).
- **No internet needed to use the app.** The shop PC's internet is used only for remote updates, and the owner approves each remote session (D18, D34). The remote-access tool is still to be chosen (Q19).
- **If the shop PC is off, or the app hasn't been started on it, the other devices can't use the app.** They show "Can't reach the shop PC" and keep any unsaved entry.

**Quality:**
- **Speed:** instant with years of orders (~3,000 a year, D19).
- **Input:** works by touch on the iPad (buttons at least 44 px) and by keyboard on the PCs.
- **Display:** light and dark themes; readable contrast (WCAG AA); meaning never shown by colour alone.

## 10. Technology and data

| Part | Choice | Decision |
|---|---|---|
| Screens | One web app: React + TypeScript (Vite), for the PCs and the iPad | — |
| Look | Tailwind CSS v4 + shadcn/ui, restyled to the JCOMS design system ([DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)); Lucide icons; Bricolage Grotesque, stored locally | D27, D36 |
| Server | TypeScript, Node.js + Fastify, on the shop PC as a Windows service, started by hand | D1, D31 |
| Database | PostgreSQL on the shop PC; queries with Kysely | D1, D4 |
| Live updates | Server-Sent Events | D2 |
| HTTPS | The shop's own certificate, made on the shop PC; each device trusts it once | D29 |
| Shared rules | `packages/domain`: money, weights, steps, dues, dates, used by both the server and the screens | — |

**Records:**
- staff;
- customers;
- karigars;
- orders;
- order items, each with the rate it was booked at;
- metal types, and the rates typed each day (insert-only);
- photos: one per item, kept in PostgreSQL (D32);
- payments (insert-only);
- order history, step changes included (insert-only);
- settings (added when first needed);
- platform tables: signed-in devices (sessions), duplicate-save keys.

PostgreSQL itself refuses any change or deletion of payments and history, and checks that an undo exactly reverses one payment, once. There is no live-update outbox: one server process sends each change to the devices after saving it, and a device that reconnects reloads what it shows.

## 11. Open questions

| # | Question | Needed for |
|---|---|---|
| Q19 | Which remote-access tool for owner-approved updates and support? Quick Assist (built into Windows, a code each time) is the simplest that fits D18. | The first remote update (until then, updates are put in at the shop from a USB stick) |

## 12. Decision log

| # | Date | Decision |
|---|---|---|
| D1 | 2026-12-10 | Server in TypeScript + Fastify + Kysely. Rust dropped |
| D2 | 2026-12-10 | Live updates with Server-Sent Events, not WebSockets. **Since v2.0:** no outbox; the one server process sends each change after saving it, and a device that reconnects reloads (§10) |
| D4 | 2026-12-10 | Weights exact to 0.001 g, money to the paisa; never floating point |
| D5 | 2026-12-10 | Internal tool only. No printing, no customer documents or messages |
| D6 | 2026-12-10 | The PDF's requirements approved as written. **Since cut down by D20–D24** |
| D7 | 2026-12-10 | No Tauri/Electron. PCs install the web app from Edge; only the shop PC gets an installer |
| D8 | 2026-12-10 | No dedicated server: the shop's existing PC, on in shop hours, off at night |
| D9 | 2026-12-10 | The shop PC runs on the existing UPS |
| D10 | 2026-12-10 | English only |
| D11 | 2026-12-10 | ~~Order stores the bill reference and final amount~~. **Superseded by D20**: no bill reference; the final amount stays |
| D12 | 2026-12-10 | Payments are recorded in the app |
| D13 | 2026-12-10 | Phased delivery. **Since D24:** one simple release, then extras only if asked |
| D14 | 2026-12-11 | ~~The shop PC runs Windows 10 Home~~. **Corrected by D41:** it runs Windows 10 Pro |
| D15 | 2026-12-11 | Devices: 3 PCs (the main shop PC + 2 others) and 1 iPad |
| D16 | 2026-12-11 | The billing software (ACME Pro) doesn't record advances, so advances and dues live only in this app. **The app has no link to billing (D20)** |
| D17 | 2026-12-11 | Backups: three encrypted copies (PC, USB drive, daily online); the owner is responsible. **Changed by D34** |
| D18 | 2026-12-11 | The shop PC has internet, used only for the online backup and owner-approved remote updates. **Since D34: only for remote updates** |
| D19 | 2026-12-11 | Volume: about 8–10 new orders a day |
| D20 | 2026-12-11 | **A simple order book, not a billing system.** The customer gets the handwritten slip; staff enter the order from it. No bill numbers or billing link |
| D21 | 2026-12-11 | **Steps: Booked → With karigar → Ready → Delivered**, plus On hold and Cancelled. A step can go back one to correct a mistake. (Design approved, Quality check and Returned removed) |
| D22 | 2026-12-11 | *(Replaced by D39.)* **No daily rates and no rate lock** in the app |
| D23 | 2026-12-11 | **Two roles: Owner and Staff.** Staff sign in with name + 4-digit PIN |
| D24 | 2026-12-11 | Price calculator, old gold valuation, karigar metal tracking, design catalogue and reports: **only if the shop asks, after go-live** |
| D25 | 2026-12-11 | **No slip number** in the app. Orders are found by the customer's mobile number, name or the app's order number |
| D26 | 2026-12-11 | **"Assigned to" means the karigar.** The staff member who entered the order is recorded automatically, but orders aren't assigned to staff. **Since D42:** each order also names the salesperson who sold it |
| D27 | 2026-12-11 | **Styling: Tailwind CSS v4 + shadcn/ui**, fully restyled (Radix underneath, Lucide icons). The design tokens are CSS variables; a development-only reference page in the app; no Figma library. Replaces the "plain CSS" option that was still to be confirmed |
| D30 | 2026-12-12 | **Order numbers with no gaps** (ORD-7). The laptop checks showed that a plain database counter jumps after a power cut (1001, then 1034), which an owner could read as deleted orders. The number now comes from a counter moved on inside the same save |
| D29 | 2026-12-12 | **HTTPS with the shop's own certificate.** The shop PC makes its own certificate authority once, limited to its own and private network addresses; each PC and the iPad trusts it once at set-up. The server certificate renews itself from it, so devices never need setting up again. Needed for installing from Edge and the iPad home screen |
| D28 | 2026-12-11 | *(Replaced by D36.)* **The look: the "Royal Burgundy" palette in a Swiss-modernist style.** Oxblood, warm ivory, porcelain, antique gold, stone and ink; a strict grid, lines instead of boxes, square corners, one typeface (Inter). Chosen by the developer, to be shown to the owner. Details in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) |

| D31 | 2026-12-12 | **The app is started by hand on the shop PC, not when Windows starts.** A "Start order book" icon on its desktop starts the database and then the server, with no administrator password. Both stop cleanly when Windows shuts down. If the server crashes while running, it still restarts itself. Until someone starts it, the other devices show "Can't reach the shop PC". Asked for by the developer |
| D32 | 2026-12-12 | **Item photos are kept in the database,** one per item, shrunk on the iPad to at most 1600 px (about 300 KB) before they are sent. The one backup then holds every photo with its order, and a photo is saved or lost together with its order. About 1 GB a year at 10 photos a day |
| D33 | 2026-12-13 | **The shop PC stays on Windows 10** (Q18; Pro, not Home: D41): no upgrade to Windows 11 and no new PC planned. It is enrolled in Microsoft's free Extended Security Updates at Visit 3 (version 22H2), which give security fixes until 12 Oct 2027. After that the owner accepts the risk, or revisits this; moving to a new PC stays a routine job (install, then restore the latest backup) |
| D34 | 2026-12-13 | **Backups only on the shop PC, no online copy** (replaces D17's three copies). Encrypted, every hour and at stop, with a weekly restore test. The owner accepts that a dead disk, theft or fire would lose the data together with its backups; a USB drive can be added later as a second place with one setting |
| D35 | 2026-12-14 | **Windows' Fast startup is switched off on the shop PC** (by the installer; uninstall puts it back). With it on, Windows 10's "Shut down" hibernates the services instead of stopping them, so the order book would be running again at the next power-on, against D31, and the copy at stop wouldn't be made. The PC takes a few seconds longer to start. Asked for by the developer |
| D36 | 2026-12-14 | **The look: the maroon binding**, replacing D28's Swiss style. A deep maroon menu down the left on a PC (a bar across the top on the iPad and phone), like the cloth cover of the shop's old order book; the screen is a stone-grey page with white cards on it, without edges or shadows. Today's four figures in one strip split by hairlines; step names as plain pills; Urgent the only solid maroon tag; Late said in red words ("6 days late"); the steps on the order page as a track of circles. No initials avatars, icon tiles, progress bars or greeting. Maroon (`#800000`, the binding `#5E0B10`) is the one strong colour, Bricolage Grotesque (stored in the app) the one font; rounded corners; shadows only on menus and dialogs. Order numbers show only on the order page, in search results and in the message after saving a new order. Chosen by the developer from a reference dashboard of soft cards, after trying strict Swiss Modernism and Corporate Modernism, then made plainer so it doesn't look like a template; to be shown to the owner. Details in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) |
| D37 | 2026-12-14 | **The go-live switch is called "Entering old orders"** (MIG-1), no longer "Entering the paper book". Staff still write every new order in the paper book first, to work out the amount with the customer, so "paper book" on screen read as the daily work. Only the words changed: the code still calls it `paperBook`. Asked for by the developer |
| D38 | 2026-12-14 | **What an item is, and the karigar, can be typed as well as picked** (ORD-2, KAR-1). A name not on the list joins it when the order is saved, on every device. So anyone entering an order, staff too, can add a karigar (name only); changing and removing karigars stays with the owner. The item list is the usual items plus every name used on an order, so "Other" is gone; a typed name that matches one on the list, ignoring capitals and spaces, is that one. A misspelt item name leaves the list once no order uses it (correct it in Edit details). Asked for by the developer |
| D39 | 2026-12-14 | **Daily metal rates, and a booking rate on each item** (RATE-1…4), replacing D22. Each morning the owner or staff type today's rate for each metal from the shop's rate board; Today shows them at the top, with the change since the last rate. No internet: D18 is unchanged. Each metal's rate is written its own way (gold per 10 g, silver per kg), and the owner can add metal types in Settings. Each item on a new order records the rate it was booked at, filled in from today's rate and changeable. Recorded only: no price is worked out from it (the price calculator stays out, D24). Asked for by the developer |
| D40 | 2026-12-14 | **The app is called SJ Order Book, with Shahane Jewellers' swan logo.** The shop's logo (a gold swan "S" with a "j", kept in `docs/brand/`) is the app's icon on the PCs, the iPad and in the browser tab, and sits beside the name in the menu and on the sign-in screen, with "Shahane Jewellers" under the name. JCOMS stays only as the code name: folders, Windows services, the firewall rule, the install package's file name and, for now, the name of the shop certificate. Asked for by the developer, with the shop's logo |
| D41 | 2026-12-15 | **The shop PC runs Windows 10 Pro, not Home** (corrects D14, noted at Visit 1). The app doesn't change: it still relies on nothing that only Pro has, so it would run the same on a Home PC, and the installer tested on a Home PC covers Pro. Changes at Visit 3: confirm the edition with `winver`; **BitLocker** replaces Device encryption, so a stolen PC doesn't give away customer details, and its recovery key is sealed in the envelope with the backup password (without the key, a PC that asks for it after a BIOS update or a hardware change loses its data and the backups on the same disk, D34); the free security updates (D33) need a PC not joined to a company domain or managed by an IT company, enrolled from an administrator account. Remote Desktop and Group Policy stay unused: Remote Desktop doesn't let the owner approve each session (D18), and active hours already keep restarts out of shop hours. Reported by the developer |
| D42 | 2026-12-15 | **Each order names its salesperson** (ORD-8): the staff member who sold it, picked on New order from the staff list, starting with whoever is signed in, and changeable in Edit details. It isn't always the person typing the slip in. Shown on the order page only; no list filter or report until asked (§8). Asked for by the shop after seeing the app |
| D43 | 2026-12-15 | **URD on New order** (PAY-8): old gold or silver taken in exchange is typed as its own amount beside the advance, and both count as paid. "URD" replaces the payment method "Old gold" everywhere (the saved payments keep their method). Only the amount agreed is recorded: no weight, purity or valuation (D24; weight and purity listed in §8). The order's Money shows URD on its own line. Asked for by the shop after seeing the app |
| D44 | 2026-12-15 | **Note the call** (STA-7): when an order is Ready and staff call the customer, they note what the customer said, the day they'll come, or both, on the order itself, not the customer page, since the call is about one order. One button beside "Call … to collect", one short text and an optional day with quick picks. Notes are history lines (kind `note`, migration 0010): insert-only, with who and when, never edited. The newest shows on the order, on Today's Ready to collect and in the order lists, including the customer page's. No reminders or call lists until asked (§8). Asked for by the shop after seeing the app |

(D3, print templates, was superseded by D5.) Add new decisions here and in [project-summary.md](project-summary.md).
