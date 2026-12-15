# JCOMS — Design system

**v2.0 · 14 December 2026** · Decisions D27 (Tailwind CSS v4 + shadcn/ui, restyled) and D36 (the maroon binding: a deep maroon menu, like the cloth cover of a bahi-khata, and white cards on a stone-grey page; it replaced D28's Swiss look). Covers the screens in [PRD.md](PRD.md) v2.0.

| | |
|---|---|
| **Visual reference** | The running app and its design page (below). The artifact "JCOMS Swiss style options", page "Your reference style", holds the soft-card mock-ups D36 started from; since then the white panel became the maroon binding, and initials, icon tiles and money bars were taken out. [prototype/design-system.html](../prototype/design-system.html) still shows the D28 Swiss look and is out of date |
| **In code** | `apps/web/src/styles/` (tokens), `apps/web/src/components/` (parts), and the development-only page at `http://localhost:5173/#/design` |
| **Changing it** | Change the token or the part here and in code in the same change. A new decision about the look goes in the PRD decision log and project-summary.md |

## 1. Principles

1. **Easy before complete.** A new staff member uses every screen without training. Fewer fields, fewer taps, plain words.
2. **A maroon binding, white pages.** The menu is deep maroon, like the cloth cover of the shop's old order book; the screen is a stone-grey page with white cards on it, without edges or shadows. Maroon is the one strong colour. Order on the page comes from size, weight and space, not from boxes, icons or badges.
3. **Numbers you can trust.** Money and weights are always formatted the same way (₹1,13,300.50; 10.456 g), in equal-width figures, right-aligned in columns.
4. **Calm all day.** No gradients, textures or moving decoration, and nothing added only to fill space: no initials avatars, no icons in tinted squares, no progress bars, no greeting. Shadows only under things that float (menus, dialogs, search results). Motion only confirms what the user did.
5. **Never by colour alone.** Every step has its name; Late is always said in words ("6 days late").

## 2. Colour

### The palette

| Name | Hex | Main job |
|---|---|---|
| Maroon | `#800000` | The one strong colour on the page: main buttons, the selected filter, the current step, Urgent |
| Binding | `#5E0B10` | The menu on a PC and the top bar on the iPad and phone; the browser bar |
| Brick | `#B5524A` | Marks only: finished steps and their line |
| Stone | `#EDEDEA` | The page |
| White | `#FFFFFF` | Cards, fields, dialogs |
| Mist | `#E2E1DD` | Lines between rows and between Today's figures |
| Ink | `#1A1918` | Text |

### Tokens

Every colour in the app is one of these. Each is a `light-dark()` pair in `tokens.css`.

| Token | Light | Dark | Use |
|---|---|---|---|
| `page` | `#EDEDEA` | `#121111` | The page the cards sit on |
| `surface` | `#FFFFFF` | `#1C1B1B` | Cards, fields, dialogs |
| `surface-2` | `#F5F5F3` | `#262424` | Hover, notes, the save bar, Booked pill |
| `rule` | `#E2E1DD` | `#353232` | Row dividers, the lines between Today's figures (decorative only) |
| `field-border` | `#878480` | `#85807E` | Edges of inputs and choice chips |
| `ink` | `#1A1918` | `#F2F0EE` | Text |
| `ink-2` | `#5C5956` | `#B4AEAB` | Secondary text, labels, hints |
| `binding` | `#5E0B10` | `#3B1115` | The menu and the top bar; the browser bar (`theme-color`) |
| `binding-hi` | `#741219` | `#571A1F` | The current menu item, and a menu item under the pointer |
| `on-binding` | `#FBF3F2` | `#F6ECEB` | Names on the binding: the current item, the logo, the person; the New order button's fill |
| `binding-ink-2` | `#DDBDBB` | `#D1B2AF` | The other menu items, the role, "Connected" |
| `brand` | `#800000` | `#B2463D` | Main buttons, current menu item, selected filter and chip, Urgent, the logo |
| `brand-hover` | `#660000` | `#963830` | Main button under the pointer |
| `on-brand` | `#FFFFFF` | `#FFFFFF` | Text on `brand` and `brand-hover` |
| `brand-ink` | `#800000` | `#F2A097` | Maroon as text: "See all", the With karigar pill, the money due total |
| `brand-tint` | 10% `brand` on `surface` | same | The With karigar pill |
| `mark` | `#B5524A` | `#D9776C` | Finished steps and their line |
| `success` | `#2D6A3E` | `#8CC7A3` | Fully paid, Ready, Delivered, Connected, Backups OK |
| `on-success` | `#FFFFFF` | `#141112` | Text on solid `success` (the Delivered pill) |
| `success-tint`, `warning-tint`, `danger-tint` | 12% / 12% / 10% of the colour on `surface` | same | Pills and notes |
| `warning` | `#8A5A0B` | `#E2B15C` | On hold, money still due at hand-over |
| `danger` | `#B3261E` | `#F2877A` | Late, Refund due, errors, Cancel order, Undo; with `danger-tint`, "Can't reach the shop PC" |
| `focus` | `#800000` | `#F2A097` | The focus ring |
| `step-current` | `#800000` | `#D9776C` | The current step's circle |
| `shade` | `#1A1918` | `#000000` | What the menu shadow and the scrim are mixed from |

### Contrast (WCAG 2.1 AA)

Checked by `apps/web/src/styles/tokens.test.ts` on every `npm run check`.

| Pair | Light | Dark | Needed |
|---|---|---|---|
| `ink` on page / surface / surface-2 | 14.97 / 17.56 / 16.08 | 16.58 / 15.12 / 13.58 | 4.5 |
| `ink-2` on the same | 5.93 / 6.96 / 6.37 | 8.60 / 7.84 / 7.05 | 4.5 |
| `success`, `warning`, `danger`, `brand-ink` on page or surface (lowest) | 5.05 | 6.97 | 4.5 |
| `field-border` on surface / page | 3.72 / 3.17 | 4.41 / 4.84 | 3 |
| `on-brand` on `brand` / `brand-hover` (main button) | 10.95 / 13.42 | 5.47 / 7.23 | 4.5 |
| `brand` on page / surface (selected filter, main button edge) | 9.33 / 10.95 | 3.44 / 3.14 | 3 |
| `on-binding` / `binding-ink-2` on `binding` (the menu) | 12.54 / 7.88 | 14.19 / 8.38 | 4.5 |
| `on-binding` / `binding-ink-2` on `binding-hi` (current item, hover) | 10.42 / 6.55 | 11.52 / 6.80 | 4.5 |
| `binding` on `on-binding` (New order button) | 12.54 | 14.19 | 4.5 |
| `on-success` on `success` (Delivered pill) | 6.48 | 9.67 | 4.5 |
| `warning` / `brand-ink` / `success` / `danger` on their tints (pills, offline notice) | 4.99 / 8.99 / 5.44 / 5.54 | 6.91 / 7.78 / 6.97 / 5.94 | 4.5 |
| `mark` and `step-current` on surface (lowest, circles) | 4.92 | 5.57 | 3 |

Fields and choice chips always sit on a white card, where `field-border` reaches 3.72; never put one straight on the page.

### Rules

- **Maroon is the only strong colour.** Everything else is ink, white, grey and mist; green, amber and red appear only in pills and notes that mean something.
- **Maroon as text uses `brand-ink`.** `brand` itself is too dark to read in dark mode, so dark mode uses a lighter brick red.
- **The binding has its own text colours.** On the maroon menu and top bar, use `on-binding` for names and the current item and `binding-ink-2` for the rest; never `ink`, `brand` or a status colour, except the offline notice (`danger` on `danger-tint`).
- **Late red sits close to maroon.** Late is therefore always words ("6 days late"): red semibold words on Today's rows, the `clock-alert` icon and the words in tables and on the order page; never a pill, never red colour on its own. Urgent is the only solid maroon tag; With karigar is a pale maroon pill.
- **Links are `ink` text, underlined.** Hover turns them `brand-ink`.
- **No opacity on text.** Faded text drops below 4.5:1; use `ink-2` instead.
- **Status colours mean one thing each:** `success` = done, paid or connected, `warning` = paused or still owing, `danger` = late, refund or destructive. Never decoration.
- **No raw colours in components.** Use the token names (Tailwind classes such as `bg-surface`, `text-ink-2`, `border-rule`). A test fails the build on a hex value, `rgb()` or a Tailwind palette class like `bg-red-500` outside `tokens.css`.

## 3. Layout rules

1. **The frame.** On a PC a 256 px maroon menu runs the full height on the left; on the iPad and phone the same maroon is a bar across the top. The screen is the stone-grey page beside or under it, at most 1360 px wide; there is no panel around it.
2. **Cards, not boxes in boxes.** Each section is a white card (14 px corners, no edge, no shadow) with its heading inside: 18 px semibold, a short grey hint beside it, an action (like "Edit details" or "See all") on the right. A card never holds another card; rows inside a card are split by 1 px `rule` lines.
3. **Spacing** comes only from the 4 px scale: 4 · 8 · 12 · 16 · 20 · 24 · 28 · 36. Cards are 20 px apart and padded 20 px (16 px on a phone); the page has 36 px of margin on a PC, 24 px on the iPad and 12 px on a phone.
4. **Flush left.** Nothing is centred except the sign-in box and the PIN pad. Numbers are right-aligned in tables and money.
5. **Corners:** buttons, fields, notes and menu items 10 px; cards 14 px; dialogs and the sign-in box 20 px; pills, filters and choice chips fully round.
6. **Shadows only on floating layers:** menus, dialogs, search results and toasts (`shadow-menu`). Dialogs also get a scrim (`shade` at 40%).
7. **Hierarchy from size and weight.** Page title 34 px bold, Today's figures up to 40 px bold, card headings 18 px semibold, body 15 px.
8. **Figures in one strip.** Today's four figures share one white strip, split by 1 px `rule` lines (StatRow): in each cell the label, the big number and one line of detail ("Oldest 6 days late", "₹49,000 to take"). A cell that opens a list shows a small arrow in its corner, and the whole cell is the link. Late's number is red when there are any; Money due is maroon. Two to a row on a phone.
9. **Today** opens with its title and the date, and today's rate beside them, straight on the page (RateStrip; under them on narrower screens), then the figure strip, then Late and Due today or tomorrow on the left and Ready to collect and Money due on the right. Its rows (OrderRow) show the customer's name and Urgent, then what it is and where it is now ("with Ramesh Soni", "not sent yet"), and one thing on the right for that list: how late in red words, Today or Tomorrow, the mobile to tap and call, or the amount owed. Money due ends with a 2 px ink line and the total in maroon. An empty list that is good news gets a green tick.
10. **Motion:** 120 ms changes of colour and opacity; buttons sink to 98% while pressed. None when the device asks for reduced motion.
11. **Touch:** at least 44 px targets on the iPad (coarse pointer); 16 px inputs so the iPad doesn't zoom.

## 4. Type

**Bricolage Grotesque**, one family, stored in the app (`@fontsource-variable/bricolage-grotesque`, the file with the weight and optical-size axes), so no internet is needed. Its text sizes are calm and open; its large sizes get tighter, more characterful shapes, which gives titles and Today's figures a face of their own without a second font. It has the ₹ sign and equal-width figures. There is no monospace face; order numbers use the same font with equal-width figures.

| Style | Size / line | Weight | Notes |
|---|---|---|---|
| `title` | 34 / 38 | 700 | Page titles. Tracking −0.025em |
| `figure` | 34 / 38 | 650 | Big figures, money due. Equal-width figures. Today's strip grows them to 40 px on a wide screen |
| `heading` | 18 / 24 | 650 | Card headings, dialog titles. Tracking −0.01em |
| `body` | 15 / 22 | 400 | Text and tables |
| `input` | 16 / 24 | 400 | Every input and select |
| `label` | 13 / 18 | 600 | Field labels; sentence case, no tracking |
| `small` | 13 / 18 | 500 | Hints, chips, dates under steps. Never smaller than 13 px |

Equal-width figures (`tabular-nums`) are on for every amount, weight, date, mobile and order number: `<Money>`, `<Weight>`, number columns, inputs and big figures. Not on the whole page: a tabular set also widens punctuation, so hyphens and full stops would sit in wide gaps.

## 5. Shape, layers, breakpoints

| Thing | Value |
|---|---|
| Radius | `rounded-control` 10 px (buttons, fields, notes, menu items) · `rounded-card` 14 px · `rounded-panel` 20 px (dialogs, sign-in) · `rounded-full` (pills, filters, chips) |
| Lines | Cards have no edge · 1 px `rule` between rows and between Today's figures · 1 px `field-border` on inputs and choice chips |
| Shadow | `shadow-menu` on menus, dialogs, search results and toasts only |
| Focus ring | 2 px solid `focus` (maroon in light, light coral in dark), offset 2 px |
| Layers (z) | sticky header 10 · search results and menus 40 · dialog 50 · toast 60 |
| Breakpoints | under 600 px phone · 600–999 px iPad held upright · 1000 px and up PCs and the iPad held sideways |
| Heights | buttons and inputs 40 px with a mouse, 44 px on touch; the big buttons (Save order) 52 px |

## 6. Icons

**Lucide** (`lucide-react`), stroke 1.5, 18 px, `currentColor`. An icon always sits next to its word. Search, close and theme are the only icon-only buttons, and they carry an `aria-label`.

| Where | Icon | Where | Icon |
|---|---|---|---|
| Today | `calendar-check` | Send to karigar | `hammer` |
| Orders | `clipboard-list` | Mark Ready | `circle-check` |
| Customers | `users` | Hand over to customer | `package-check` |
| Karigars | `hammer` | Back one step | `undo-2` |
| Settings | `settings` | Put on hold / Resume | `circle-pause` / `circle-play` |
| New order | `plus` | Cancel order | `circle-x` |
| Search | `search` | Reopen | `rotate-ccw` |
| Add payment | `indian-rupee` | Late | `clock-alert` |
| Money back | `hand-coins` | Call the customer | `phone` |
| Photo | `camera` | History | `history` |
| Connected / not connected | `wifi` / `wifi-off` | Backups | `database-backup` |
| Switch staff | `users-round` | Edit | `pencil` |

## 7. Steps, chips and Late

The codes come from `packages/domain` (`STEPS`, `STATUS_LABEL`); the screen never invents its own.

Each step is a round pill with its name in semibold; no dot.

| Step | Pill look (name always shown) |
|---|---|
| Booked | `ink-2` on `surface-2` |
| With karigar | `brand-ink` on `brand-tint` (pale maroon) |
| Ready | `success` on `success-tint` |
| Delivered | `on-success` on solid `success` |
| On hold | `warning` on `warning-tint` |
| Cancelled | `ink-2` on `surface-2`, struck through |

**Late** is a flag, not a step (`isOverdue`). In tables and on the order page it shows beside the chip as `clock-alert` + "2 days late" in `danger`, weight 500, and the delivery date cell turns `danger` too. On Today's rows it is the words alone, in `danger` semibold, on the right.

**Urgent** is the one solid maroon tag (`UrgentTag`: `on-brand` on `brand`, 13 px semibold), beside the customer's name while the order is open.

**The step tracker** (order page) has four equal columns: Booked, With karigar, Ready, Delivered. Each has a 28 px circle joined to the next by a line, then its name and, once reached, its date (and the karigar's name under With karigar).
- **Done:** a `mark` (brick) circle with a tick; the line after it is brick too.
- **Current:** a `step-current` circle with a white dot, name in 600 weight, `aria-current="step"`.
- **Still to come:** an empty `rule` ring and an `ink-2` name.
- **On hold:** the current circle turns amber with a pause sign (a shape change, not only a colour), and the On hold pill shows.
- **Cancelled:** every circle is an empty ring.

The bar is information only; the buttons under it do the work.

## 8. The app frame

| Width | Frame |
|---|---|
| 1000 px and up | A 256 px maroon menu (`binding`), full height, sticky: the logo (the shop's gold swan straight on the maroon, "SJ Order Book / Shahane Jewellers", D40), a light **New order** button (`on-binding` with `binding` text, F2), the search box (`/` focuses it; it turns white while you type), then Today, Orders, Customers, Karigars and, for the owner, Settings, with no group names. At the foot, above a hairline: the signed-in person's name and role with **Switch**, then "Connected" and the theme menu. The screen is the grey page beside it |
| 600–999 px | A maroon top bar in three rows: the logo, the connection, the person (tap to switch) and the theme button; the screens as a row of items; the search box and New order. One column below; on the order page Money comes first |
| under 600 px | As above, with the connection and the person shown as icons only; Today's figures two to a row |

- **Current screen:** `binding-hi` behind `on-binding` text in 600 weight, plus a 3 px light bar on its left edge in the PC menu.
- **"Can't reach the shop PC":** a `danger`-tinted band across the top of the page with `wifi-off`, and the connection line in the menu turns into a `danger` pill. Every save button is disabled with the reason, and unsaved entries are kept.
- **Owner-only buttons** are not shown to staff at all (AUTH-3), never shown disabled.

## 9. Shared parts

shadcn/ui parts live in `components/ui/` (restyled: soft corners, no edges on cards and dialogs, tokens only, shadows only on floating layers). JCOMS parts live in `components/jcoms/`; the frame lives in `components/shell/`.

| Part | What it's for | Variants and states | Accessibility | Used on |
|---|---|---|---|---|
| **Button** | Every action | `primary` (brand), `secondary` (outline), `quiet` (text only), `danger` (danger outline); sizes `md`, `big`. States: hover, pressed, focus, disabled with reason, busy ("Saving…", locked) | Real `<button>`; busy sets `aria-busy`; the icon is `aria-hidden` | All |
| **Input, Textarea** | Text fields | default, focus, error, disabled | Visible `<label>` above; the error text sits under the field and is linked with `aria-describedby`; `aria-invalid` | New order, edit details, payments |
| **Select** (native) | Metal | default, focus, disabled | Native `<select>`: it shows the iPad picker, which Radix Select handles badly on touch. Controlled when its options load later (the metals), or it shows the first one | New order, details |
| **ComboField** (pick or type) | "What" on an item, and the karigar (New order, Edit details, Send to karigar) | closed, list open, "Add …" row for a new name, new name (hint under the field), error | cmdk combobox: arrow keys move, Enter picks, Esc closes the list (not a dialog) and puts back what was there; leaving the field keeps what was typed | New order, details, order |
| **Choice chips** | One choice from a few: how it was paid, Money in / Money back, delivery quick pick | unselected, selected (brand fill), focus | `radiogroup` with arrow keys | Payments, New order |
| **Checkbox** | Urgent | off, on, focus | Label on the same line | New order, details |
| **Dialog / Sheet** | Switch staff, PIN | open, closing | Focus trapped, Esc closes, focus returns to the button that opened it | Frame |
| **Confirm** (AlertDialog) | Cancel order, Undo payment | — | Says what happens; the buttons name the action ("Yes, cancel it" / "Keep the order") | Order |
| **Command** | Search results under the search box | empty, results, no match | Combobox with arrow keys; Enter opens | Frame |
| **Toast** | "Payment saved", "Order saved" | success, error | `role="status"`; disappears after 4 s, stays while hovered | After saves |
| **Table** | Orders, Customers, Karigars, Staff | row hover, row selected, empty row | `<th scope>`; a whole row opens with Enter | Lists |
| **Money**, **Weight** | Show an amount or a weight | normal, negative (true minus), large | Plain text | Everywhere |
| **MoneyInput**, **WeightInput**, **MobileInput** | Type money, grams, a mobile number | see §10 | see §10 | New order, payments, hand-over |
| **StepChip**, **LateFlag** | A step's name; the Late flag | see §7 | Text, never colour alone | Lists, order |
| **StepBar** | The steps on the order page | see §7 | `<ol>` with `aria-current="step"` | Order |
| **Section** | A white card with its heading, a hint and an optional action ("Edit details", "See all") | — | The heading is an `h2` | All |
| **StatFigure**, **StatRow** | A big figure with its label and one line of detail; StatRow puts them in one strip split by hairlines | normal, danger (Late count > 0), strong (maroon: Money due); with a link, a small arrow in the corner | The whole cell is one link | Today, Customer, Karigar |
| **RateStrip** | Today's metal rates beside Today's title, straight on the grey page like a printed price board, with no card: a small label column ("Today's rate", "Set 10:05 by Asha", **Change**), then a column per shown metal with a 1 px `rule` line on its left: the name, the rate (22 px bold) and its unit ("/10 g", "/kg"), and one line under it: the change as an arrow and the amount, green up (`success`) and red down (`danger`), or "No change", "First rate", "Last set Sun 13 Dec" | set today (**Change** as a maroon text link), partly set, not set today (the last rates in grey, the primary **Set today's rate** button), none yet; Change and the button are off while the shop PC can't be reached. It arranges itself by its own width (a container query): the label beside the rates from 860 px, above them below that; the rates in one row from 700 px, else two by two (never 3 + 1) | The arrow's direction says up or down as well as its colour, and screen readers hear "Up" or "Down"; Change is at least 44 px high on touch | Today |
| **Set today's rates** (dialog) | One money field per shown metal, its unit inside the field, the last rate filled in and named under it ("Last: ₹78,100 on Sun 13 Dec") | — | Labels are the metal names; the first field is focused | Today |
| **Booking rate** (RateField) | An item's booking rate: a MoneyInput with the metal's unit inside ("/10 g"), filled from today's rate | today's rate ("Today's rate" under it), changed ("Today's rate is ₹71,900 per 10 g"), not set today ("Today's rate isn't set yet. Type it, or leave it empty."), empty | — | New order, details |
| **BackupNote** | The owner's backup line: "Backups OK, last copy …" quiet in small grey type, or a danger Note on top of Today that opens Settings | ok, warning | — | Today, Settings |
| **MoneySummary** | Estimate or final amount, URD (only when there is any), Paid (the rest), Due / Refund due / Fully paid | due, with URD, refund due (settled amounts only), fully paid, nothing owed, no estimate ("Set at hand-over"), paid over the estimate | — | Order |
| **PaymentList** | Payments, with undone ones struck through and labelled "undone" | normal, undone | Undo is a text button for the owner only | Order |
| **HistoryList** | Who did what and when | — | Newest first | Order |
| **OrderRow** | One order in a short list: name and Urgent, what it is and where it is now, and one thing on the right (how late, Today or Tomorrow, the mobile, the amount owed) | late, soon, ready (the mobile is its own link to call), due | The whole row is one link | Today, Karigar |
| **UrgentTag** | "Urgent" beside an open order's name | — | Text | Lists, Today |
| **Wordmark** | The logo (D40): the gold swan from the shop's logo (`src/assets/sj-mark.png`) and "SJ Order Book" with "Shahane Jewellers" under it; the iPad and phone top bar leaves out the second line | on the binding (the swan straight on the maroon), on the page (sign-in: the swan in a `binding` square) | The swan has empty alt text: the name beside it says it | Frame, sign-in |
| **Note** | One-line message under the step bar: "Call Priya on 98200 12345 to collect.", with an optional small button at its right (**Note the call**), which drops under the words when narrow | info, warning, danger; with an action | `role="status"` when it changes | Order |
| **LastNote**, **NoteLine** (STA-7) | The newest call note on an open order: the day they'll come first, in bold ("Coming Thu 17 Dec", "Coming today"), then what they said. LastNote sits under the step bar's Note with "Last note, Tue 15 Dec, 16:16 · Asha"; NoteLine is one small grey line under an order in a list, "Today: Coming Thu 17 Dec · Will bring the old chain", cut short with "…", never widening a table column | coming, passed ("Was coming Mon 14 Dec" in amber), words only, day only | The icon is hidden from screen readers; the words carry it | Order, Today (not Money due), Orders, Customer |
| **Note the call** (dialog) | "What they said" (one line, up to 200 letters) and "Coming on (optional)": a date with quick picks Today, Tomorrow, In 2 days, In a week. Either is enough. Titled **Add a note** on an order that isn't Ready | empty (one of the two is needed), saving | Labels on both fields; the quick picks are one group | Order |
| **FilterChips** | Open, Late, Ready, Due this week, On hold, Delivered, Cancelled, All, each with its count | unselected, selected | `aria-pressed` | Orders |
| **EmptyState** | "Nothing late." | — | Plain sentence | All lists |
| **PinPad**, **StaffTiles** | Sign in and switch staff | entering, wrong PIN | Digits typed on a keyboard work; Backspace deletes; Esc cancels | Frame |
| **ConnectionStatus**, **OfflineBanner**, **BackupStatus** | Is the shop PC reachable; backups | ok, warning | `role="status"` | Frame, Today (owner), Settings |
| **PhotoPicker** | Add a photo from the iPad camera or a file | empty, with photo, remove | Button labelled "Add photo" | New order |

## 10. Specs for the custom inputs

### MoneyInput

| | |
|---|---|
| Looks | ₹ shown at the start of the field (not part of the text); text right-aligned, equal-width figures, 16 px |
| Keyboard | `inputmode="decimal"`; no minus: refunds are entered as "Money back", never as a negative |
| Accepts | "1,13,300.50", "113300.5", "₹ 500", "500"; spaces and commas are ignored (`parseRupees`) |
| On leaving the field | Rewritten the Indian way: "1,13,300.50" (no paise shown when there are none) |
| Empty | Allowed when the field is optional (estimate, advance); the value is then *nothing*, not 0 |
| Wrong | More than 2 decimals or letters: "Enter an amount like 12,500 or 12,500.50." Shown under the field; the save button explains what's wrong |
| Value | `Paise`, a whole number, never a float |

### WeightInput

| | |
|---|---|
| Looks | "g" shown at the end; right-aligned, equal-width figures |
| Keyboard | `inputmode="decimal"` |
| Accepts | "10", "10.5", "10.456"; up to 3 decimals (`parseGrams`) |
| On leaving the field | Shown with all 3 decimals: "10.500" (weights are never shortened) |
| Wrong | "Enter grams with up to 3 decimals, like 10.456." |
| Value | `Mg`, a whole number of milligrams |

### MobileInput

| | |
|---|---|
| Keyboard | `inputmode="numeric"`, `autocomplete="tel-national"` |
| Accepts | 10 digits; spaces, dashes and a leading +91 or 0 are removed |
| Shows | "98200 12345" |
| At 10 digits | Looks up the customer: a known customer fills in the name and shows "Known customer · 2 open orders · owes ₹18,400" under the field; an unknown number shows "New customer. They are saved with the order." |
| Wrong | "Enter the 10-digit mobile number." |

### StepBar and step buttons

The main button under the bar always names the next action:
- Booked: **Send to Ramesh** (or "Send to karigar" with a karigar picker);
- With karigar: **Mark Ready**;
- Ready: **Hand over to customer**, which opens the hand-over form: final amount, taking now, how, then **Mark Delivered**.

Secondary buttons: **Back one step**, **Put on hold** (or **Resume**), and for the owner **Cancel order** or **Reopen**. **Cancel order** sits at the far end of the row, away from the main button, so a quick tap on the iPad can't hit it by mistake. A form's way out is **Back without saving**, never a bare "Cancel", which staff could read as cancelling the order.

## 11. Words

**Order numbers are shown only where they matter:** on the order's own page ("Order 1003" under the name), in search results (to find the number written on a slip) and in the message after New order is saved (so it can be written on the slip). Lists, Today, dialogs and messages name the customer instead.

**Voice:** plain shop English, short sentences, the words staff already say. Sentence case everywhere. Buttons start with a verb and say what happens.

| Use | Not |
|---|---|
| Delivery date | Promised date, due date |
| Due (money), Refund due, Fully paid | Balance, outstanding, credit |
| Advance, Payment, Money back | Deposit, transaction, refund entry |
| Undo (a payment) | Delete, reverse, void |
| Late | Overdue |
| Karigar | Craftsman, vendor, assignee |
| Salesperson (who sold it) | Sales rep, assigned to, handled by |
| URD (old gold or silver taken in exchange, at the amount agreed) | Old gold, exchange, trade-in |
| Note the call, Add a note, Coming Thu 17 Dec, Was coming … | Follow-up, log call, remark, ETA, visit date |
| Hand over to customer | Complete, close, fulfil |
| Save order, Save payment, Mark Ready | Submit, OK, Confirm |
| Today's rate, Booking rate | Market rate, live rate, locked rate |
| per gram, per 10 g, per kg (in a field: /g, /10 g, /kg) | per tola, /10gm, ₹/g |

- **Errors** say what to do: "Enter the 10-digit mobile number." "Choose a karigar first." Never "Invalid input" or "Error occurred".
- **Empty lists** say what's true, plainly: "Nothing late." "Nobody owes money." "No orders here."
- **Confirmations** name the action and its effect: "Cancel this order? Payments stay on record. If you give money back, add it under Money as Money back." Buttons: "Yes, cancel it" / "Keep the order". Never "Are you sure?".
- **Offline:** "Can't reach the shop PC. Saving is paused until it's back. Nothing you've typed is lost."
- **Numbers:** ₹ with Indian grouping (₹1,13,300); grams with 3 decimals (10.456 g); dates as "Thu 11 Dec", with the year only when it isn't this year; times as "10:05". Mobiles as "98200 12345".

## 12. In code

```
apps/web/
  index.html        icons, the browser-bar colour, and the saved theme applied before the first paint
  public/           icon-192.png, icon-512.png (swan on a maroon tile with rounded corners), icon-maskable-512.png,
                    apple-touch-icon.png (full square), favicon-32.png, favicon-64.png: all made from
                    docs/brand/sj-logo-original.png by scripts/brand-icons.mjs (D40); never edit them by hand
  src/
    styles/
      index.css     the entry: Tailwind, then the four files below
      fonts.css     Bricolage Grotesque from @fontsource-variable/bricolage-grotesque (weight and optical-size axes), stored in the app
      tokens.css    every colour as light-dark(), plus tints, control heights, layers, motion
      theme.css     Tailwind v4: its palette, radii, shadows and type sizes switched off; our colours,
                    corners, menu shadow, type scale (text-title … text-small) and breakpoints (tablet: 600, pc: 1000) switched on
      base.css      element defaults, focus ring, 16 px fields, reduced motion
      tokens.test.ts          the contrast matrix, both themes
      no-raw-colours.test.ts  no hex, rgb() or palette class outside tokens.css
    lib/            cn (class merging), contrast, theme, use-hash (mobile numbers: normaliseMobile and formatMobile in @jcoms/domain)
    components/
      ui/           Button, Field, Input, Select (native), ComboField, Checkbox, ChoiceChips, Dialog, Confirm, Toaster, Table
      jcoms/        Money, Weight, MoneyInput, WeightInput, MobileInput, StepChip, UrgentTag, LateFlag, StepBar,
                    Section, PageHeader, StatFigure, StatRow, MoneySummary, Note, EmptyState, FilterChips, Wordmark
      shell/        AppShell (the binding: menu or top bar, ConnectionStatus, OfflineBanner), ThemeMenu, useConnection
    design/         the development-only reference page: http://localhost:5173/#/design
```

- **Built in M2:** the order form parts (`order-form.tsx`), OrderTable (the OrderRow part, as table rows: `order-table.tsx`), PhotoPicker and PhotoThumb (`photo-picker.tsx`), and the order page's history and payment lists, inline in `screens/order-screen.tsx` until a second screen needs them.
- **Metal rates (D39):** RateStrip and the Set today's rates dialog (`components/jcoms/rate-strip.tsx`), the booking rate (`RateField` in `order-form.tsx`), and the Metals card in Settings (`screens/settings-screen.tsx`).
- **Built in M4:** Command as the search box in the top bar (`components/shell/search-box.tsx`, on cmdk), OrderRow as short rows for Today and the karigar page (`components/jcoms/order-rows.tsx`); OrderTable gained a Karigar column for the Orders screen.
- **Not built yet; each comes with its screen:** BackupStatus (M5).
- **Imports** use the `@/` alias for `src/`.
- **Theme:** `data-theme="light" | "dark"` on `<html>`, or no attribute to follow the device. ThemeMenu saves the choice on each device (`jcoms-theme` in localStorage). The `dark:` variant follows the same rule, but tokens switch by themselves, so it is rarely needed.
- **Tailwind classes** use the token names: `bg-page`, `bg-surface`, `text-ink-2`, `border-rule`, `border-field`, `bg-brand`, `bg-binding`, `text-on-binding`, `text-danger`. Spacing uses Tailwind's 4 px scale (`p-4` = 16 px), which matches §3. Sizes that are tokens: `h-(--control-h)`, `h-(--field-h)`, `z-(--z-dialog)`.
- **Name clash to avoid:** a colour can't share a name with a type size. shadcn's `input` colour is left out for that reason (`text-input` is the 16 px size); field edges use `border-field`.
- **Tabular figures** only on numbers (see §4): `<Money>`, `<Weight>`, numeric table cells and inputs already carry them.
- **Adding a shadcn part:** add it (by hand or `npx shadcn add`), then restyle it: our corners (`rounded-control`, `rounded-card`, `rounded-panel`), `shadow-menu` only if it floats, tokens only. The no-raw-colour test catches leftovers.
- **The design page is development-only:** `main.tsx` loads it only when `import.meta.env.DEV`, so the production build leaves it out. Check with `npm run build`, then search `dist/` for "Every token and part".

## 13. Checks at the end of each milestone

- **Accessibility:** the design:accessibility-review skill on the new screens; a keyboard-only pass; 200% zoom; both themes.
- **Design:** a design:design-critique of the new screens against this document and the reference page.
- **Pre-delivery checklist:** ui-ux-pro-max's checklist (touch targets, focus, contrast, reduced motion, no emoji icons).
- **Leftovers:** `npm run check` (includes the token tests).
