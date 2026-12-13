# JCOMS — Design system

**v1.0 · 11 December 2026** · Decisions D27 (Tailwind CSS v4 + shadcn/ui, restyled) and D28 (Royal Burgundy palette, Swiss modernism). Covers the screens in [PRD.md](PRD.md) v2.0.

| | |
|---|---|
| **Visual reference** | [prototype/design-system.html](../prototype/design-system.html), published as the private artifact "JCOMS design system" (palette, parts and every screen, light and dark) |
| **In code** | `apps/web/src/styles/` (tokens), `apps/web/src/components/` (parts), and the development-only page at `http://localhost:5173/#/design` |
| **Changing it** | Change the token or the part here and in code in the same change. A new decision about the look goes in the PRD decision log and project-summary.md |

## 1. Principles

1. **Easy before complete.** A new staff member uses every screen without training. Fewer fields, fewer taps, plain words.
2. **Swiss modernism.** A strict grid, flush-left text, lines instead of boxes, square corners, one typeface, one strong colour. The order on the page comes from size, weight and space, not decoration.
3. **Numbers you can trust.** Money and weights are always formatted the same way (₹1,13,300.50; 10.456 g), in equal-width figures, right-aligned in columns.
4. **Calm all day.** No shadows, gradients, textures or moving decoration. Motion only confirms what the user did.
5. **Never by colour alone.** Every step has its name; Late always has its icon and its words.

## 2. Colour

### The palette

| Name | Hex | Main job |
|---|---|---|
| Oxblood | `#542C36` | The one strong colour: menu, main buttons, the current step |
| Warm ivory | `#F8F4ED` | Page background |
| Porcelain | `#FDFBF7` | Tables, forms, dialogs |
| Antique gold | `#AD9363` | "You are here" on the menu; focus ring in dark mode |
| Stone | `#DDD3CA` | Thin dividing lines |
| Ink | `#292522` | Text |

### Tokens

Every colour in the app is one of these. Each is a `light-dark()` pair in `tokens.css`; *palette* marks a value taken straight from the palette.

| Token | Light | Dark | Use |
|---|---|---|---|
| `page` | `#F8F4ED` *palette* | `#171413` | Page background |
| `surface` | `#FDFBF7` *palette* | `#1F1B1A` | Tables, forms, dialogs |
| `surface-2` | `#EFE8DF` | `#2A2523` | Hover, selected row, quiet fills |
| `rule` | `#DDD3CA` *palette* | `#3A3431` | Hairline dividers (decorative only) |
| `field-border` | `#8E847C` | `#7D736C` | Edges of inputs, outline buttons and chips |
| `ink` | `#292522` *palette* | `#F3EEE6` | Text; the 2 px section rule |
| `ink-2` | `#625A54` | `#B3A99F` | Secondary text, labels, hints |
| `brand` | `#542C36` *palette* | `#9C5466` | Main buttons, the current step, selected filter, focus ring (light) |
| `brand-hover` | `#45232C` | `#8A4657` | Main button under the pointer (darker in both themes, so its text keeps its contrast) |
| `on-brand` | `#FDFBF7` | `#FFFFFF` | Text on `brand` and `brand-hover` |
| `sidebar` | `#542C36` *palette* | `#2B161C` | The menu |
| `sidebar-current` | `#45232C` | `#3D2028` | Background of the menu item you are on, and menu hover |
| `sidebar-ink` | `#F8F4ED` | `#F3EEE6` | Menu text |
| `sidebar-ink-2` | `#CDB9BE` | `#C2AEB3` | Menu secondary text |
| `gold` | `#AD9363` *palette* | `#C9AF7E` | The "you are here" bar on the menu; focus ring and current step in dark |
| `gold-ink` | `#7A6438` | `#D4BC8E` | Gold used as text |
| `success` | `#2F5E45` | `#8CC7A3` | Fully paid, Ready, Delivered, Backups OK |
| `on-success` | `#FDFBF7` | `#171413` | Text on solid `success` (the Delivered chip). White on the dark-mode green would be only 1.94:1 |
| `warning` | `#8A5A0B` | `#E2B15C` | On hold, money still due at hand-over |
| `danger` | `#B3261E` | `#F2877A` | Late, Refund due, errors, Cancel order, Undo |

### Contrast (WCAG 2.1 AA)

Checked by `apps/web/src/styles/tokens.test.ts` on every `npm run check`.

| Pair | Light | Dark | Needed |
|---|---|---|---|
| `ink` on page / surface / surface-2 | 13.86 / 14.70 / 12.50 | 15.87 / 14.78 / 13.11 | 4.5 |
| `ink-2` on the same | 6.16 / 6.53 / 5.56 | 7.93 / 7.39 / 6.55 | 4.5 |
| `success`, `warning`, `danger`, `gold-ink` (lowest) | 4.66 | 6.14 | 4.5 |
| `field-border` on surface | 3.54 | 3.69 | 3 |
| `on-brand` on `brand` / `brand-hover` (main button) | 11.35 / 13.28 | 5.42 / 6.79 | 4.5 |
| `on-success` on `success` (Delivered chip) | 7.24 | 9.44 | 4.5 |
| `warning` on its 12% tint (On hold chip) | 4.86 | 6.86 | 4.5 |
| `sidebar-ink` on `sidebar-current` | 12.52 | 12.67 | 4.5 |
| `sidebar-ink` / `sidebar-ink-2` on `sidebar` | 10.70 / 6.30 | 14.73 / 8.10 | 4.5 |
| `gold` bar on `sidebar` | 3.98 | 8.03 | 3 |

### Rules

- **Oxblood is the only strong colour.** Everything else on a screen is ink, ivory, porcelain and stone. A screen with three coloured things on it is wrong.
- **Antique gold is too faint on light backgrounds** (2.85:1 on porcelain). In light mode it appears only on the Oxblood menu. Gold as text uses `gold-ink`.
- **Late red sits close to Oxblood** (1.79:1 apart). Late is therefore always the `clock-alert` icon plus words ("2 days late"), never a red colour on its own.
- **Links are `ink` text with a 2 px `brand` underline.** `brand` as text fails in dark mode (3.38:1 on the page), so it is never used for words.
- **No opacity on text.** Faded text drops below 4.5:1 on `brand`; use `ink-2` or a lighter weight instead.
- **Status colours mean one thing each:** `success` = done or paid, `warning` = paused or still owing, `danger` = late, refund or destructive. Never use them for decoration.
- **No raw colours in components.** Use the token names (Tailwind classes such as `bg-surface`, `text-ink-2`, `border-field`). A test fails the build on a hex value, `rgb()` or a Tailwind palette class like `bg-red-500` outside `tokens.css`.

## 3. Swiss rules

1. **Grid.** PCs: 12 columns, 24 px gutters, content up to 1240 px. iPad held upright: 8 columns, 16 px gutters. Phone: 4 columns.
2. **Spacing** comes only from the 4 px scale: 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64.
3. **Flush left, ragged right.** Nothing is centred except the PIN pad. Numbers are right-aligned in tables and money panels.
4. **Lines, not boxes.** A section opens with a **2 px Ink rule**, its label sits under the rule, and the content follows. Rows are separated by 1 px Stone hairlines. Forms and tables sit on Porcelain without borders.
5. **Square corners (0 px)** everywhere: buttons, inputs, chips, dialogs. The only round things are status dots.
6. **No shadows, gradients or textures.** Floating layers (menus, dialogs, search results) get a 1 px Ink border, and dialogs a flat scrim (Ink at 40%).
7. **Hierarchy from size and weight.** Page title 32 px bold, figures 32 px semibold, section labels 13 px semibold, body 15 px. Colour is not a hierarchy tool.
8. **Big numbers.** KPI figures and the money due are large, set flush left, with a small label underneath.
9. **Motion:** 120 ms changes of colour and opacity only. None when the device asks for reduced motion.
10. **Touch:** at least 44 px targets on the iPad (coarse pointer); 16 px inputs so the iPad doesn't zoom.

## 4. Type

**Inter**, one family, stored in the app (`@fontsource-variable/inter`), so no internet is needed. It is the free Swiss grotesque: neutral like Helvetica, with equal-width figures and a Display optical size for large text. There is no monospace face; order numbers use Inter with equal-width figures.

| Style | Size / line | Weight | Notes |
|---|---|---|---|
| `title` | 32 / 36 | 700 | Page titles. Tracking −0.02em, optical size Display |
| `figure` | 32 / 36 | 600 | KPI figures, money due. Equal-width figures |
| `heading` | 18 / 24 | 600 | Dialog titles, customer name in lists |
| `body` | 15 / 22 | 400 | Text and tables |
| `input` | 16 / 24 | 400 | Every input and select |
| `label` | 13 / 18 | 600 | Section labels under the 2 px rule; sentence case, no tracking |
| `small` | 13 / 18 | 500 | Hints, chips, dates under steps. Never smaller than 13 px |

Equal-width figures (`tabular-nums`) are on for every amount, weight, date, mobile and order number: `<Money>`, `<Weight>`, number columns, inputs and big figures. Not on the whole page: Inter's tabular set also widens hyphens, so "Swiss-modernist" would read "Swiss - modernist".

## 5. Shape, layers, breakpoints

| Thing | Value |
|---|---|
| Radius | 0 (status dots are the only circles) |
| Lines | 1 px `rule` between rows · 1 px `field-border` on inputs · 2 px `ink` opening a section · 3 px `gold` / `brand` for "current" |
| Focus ring | 2 px solid `brand` (light) or `gold` (dark), offset 2 px |
| Layers (z) | sticky header 10 · search results and menus 40 · dialog 50 · toast 60 |
| Breakpoints | under 600 px phone · 600–999 px iPad held upright · 1000 px and up PCs and the iPad held sideways |
| Heights | buttons and inputs 40 px with a mouse, 44 px on touch; the big buttons (New order, Save order) 52 px |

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

| Step | Chip look (name always shown) |
|---|---|
| Booked | `ink-2` text, 1 px `field-border` outline |
| With karigar | `ink` text on `surface-2` fill |
| Ready | `success` text, 1 px `success` outline |
| Delivered | `on-success` text on solid `success` |
| On hold | `warning` text on a `warning` tint (12%) |
| Cancelled | `ink-2` text, dashed outline, struck through |

**Late** is a flag, not a step (`isOverdue`). It shows beside the chip as `clock-alert` + "2 days late" in `danger`, weight 500. In lists, the delivery date cell turns `danger` too.

**The step bar** (order page) has four equal columns: Booked, With karigar, Ready, Delivered. Each has a 4 px bar on top, its name and, once reached, its date (and the karigar's name under With karigar).
- **Done:** an `ink` bar.
- **Current:** a `brand` bar (`gold` in dark), name in 600 weight, `aria-current="step"`.
- **Still to come:** a `rule` bar and `ink-2` name.
- **On hold:** the current step's bar turns `warning` and dashed (in dark mode amber and gold are close, so the shape changes too), and the On hold chip shows.
- **Cancelled:** every bar is `rule`.

The bar is information only; the buttons under it do the work.

## 8. The app frame

| Width | Frame |
|---|---|
| 1000 px and up | 232 px Oxblood menu on the left: "JCOMS / Order book", a New order button (porcelain on oxblood), the screens with icons, and at the bottom the signed-in name with Switch. A header on porcelain holds the search box (`/` focuses it), the connection status and the user menu (theme: Light, Dark, Automatic) |
| 600–999 px | The menu becomes an Oxblood bar across the top with the screens in one row; search and New order sit under it. One column; on the order page the Money section comes first |
| under 600 px | As above; tables turn into stacked rows with the column name beside each value |

- **Current screen:** a 3 px gold bar on the left of its menu item and the text in 600 weight. At the top-bar sizes the bar sits under the item.
- **"Can't reach the shop PC":** a full-width `danger`-tinted band under the header with `wifi-off`. Every save button is disabled with the reason, and unsaved entries are kept.
- **Owner-only buttons** are not shown to staff at all (AUTH-3), never shown disabled.

## 9. Shared parts

shadcn/ui parts live in `components/ui/` (restyled: square, flat, tokens only). JCOMS parts live in `components/jcoms/`; the frame lives in `components/shell/`.

| Part | What it's for | Variants and states | Accessibility | Used on |
|---|---|---|---|---|
| **Button** | Every action | `primary` (brand), `secondary` (outline), `quiet` (text only), `danger` (danger outline); sizes `md`, `big`. States: hover, pressed, focus, disabled with reason, busy ("Saving…", locked) | Real `<button>`; busy sets `aria-busy`; the icon is `aria-hidden` | All |
| **Input, Textarea** | Text fields | default, focus, error, disabled | Visible `<label>` above; the error text sits under the field and is linked with `aria-describedby`; `aria-invalid` | New order, edit details, payments |
| **Select** (native) | Metal, karigar | default, focus, disabled | Native `<select>`: it shows the iPad picker, which Radix Select handles badly on touch | New order, details |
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
| **Section** | The 2 px rule, label and optional action ("Edit") | — | The label is a heading (`h2`) | All |
| **StatFigure** | Big figure with its label | normal, warning, danger (Late count > 0) | The figure and label read as one link | Today, Customer |
| **BackupNote** | The owner's backup line: "Backups OK, last copy …" quiet in small grey type, or a danger Note on top of Today that opens Settings | ok, warning | — | Today, Settings |
| **MoneySummary** | Estimate or final amount, Paid, Due / Refund due / Fully paid | due, refund due (settled amounts only), fully paid, nothing owed, no estimate ("Set at hand-over"), paid over the estimate | — | Order |
| **PaymentList** | Payments, with undone ones struck through and labelled "undone" | normal, undone | Undo is a text button for the owner only | Order |
| **HistoryList** | Who did what and when | — | Newest first | Order |
| **OrderRow** | One order in a list: name, order no., items, delivery date, chip, money due | late, ready (shows the mobile) | The whole row is one link | Today, Customer, Karigar |
| **Note** | One-line message under the step bar: "Call Priya on 98200 12345 to collect." | info, warning, danger | `role="status"` when it changes | Order |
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

**Voice:** plain shop English, short sentences, the words staff already say. Sentence case everywhere. Buttons start with a verb and say what happens.

| Use | Not |
|---|---|
| Delivery date | Promised date, due date |
| Due (money), Refund due, Fully paid | Balance, outstanding, credit |
| Advance, Payment, Money back | Deposit, transaction, refund entry |
| Undo (a payment) | Delete, reverse, void |
| Late | Overdue |
| Karigar | Craftsman, vendor, assignee |
| Hand over to customer | Complete, close, fulfil |
| Save order, Save payment, Mark Ready | Submit, OK, Confirm |

- **Errors** say what to do: "Enter the 10-digit mobile number." "Choose a karigar first." Never "Invalid input" or "Error occurred".
- **Empty lists** say what's true, plainly: "Nothing late." "Nobody owes money." "No orders here."
- **Confirmations** name the action and its effect: "Cancel this order? Payments stay on record. If you give money back, add it under Money as Money back." Buttons: "Yes, cancel it" / "Keep the order". Never "Are you sure?".
- **Offline:** "Can't reach the shop PC. Saving is paused until it's back. Nothing you've typed is lost."
- **Numbers:** ₹ with Indian grouping (₹1,13,300); grams with 3 decimals (10.456 g); dates as "Thu 11 Dec", with the year only when it isn't this year; times as "10:05". Mobiles as "98200 12345".

## 12. In code

```
apps/web/
  index.html        icons, the browser-bar colour, and the saved theme applied before the first paint
  public/           icon.svg (oxblood square, gold ring), icon-192.png, icon-512.png, apple-touch-icon.png
  src/
    styles/
      index.css     the entry: Tailwind, then the four files below
      fonts.css     Inter from @fontsource-variable/inter (weight and optical-size axes), stored in the app
      tokens.css    every colour as light-dark(), plus tints, control heights, layers, motion
      theme.css     Tailwind v4: its palette, radii, shadows and type sizes switched off; our colours,
                    type scale (text-title … text-small) and breakpoints (tablet: 600, pc: 1000) switched on
      base.css      element defaults, focus ring, 16 px fields, reduced motion
      tokens.test.ts          the contrast matrix, both themes
      no-raw-colours.test.ts  no hex, rgb() or palette class outside tokens.css
    lib/            cn (class merging), contrast, theme, use-hash (mobile numbers: normaliseMobile and formatMobile in @jcoms/domain)
    components/
      ui/           Button, Field, Input, Select (native), Checkbox, ChoiceChips, Dialog, Confirm, Toaster, Table
      jcoms/        Money, Weight, MoneyInput, WeightInput, MobileInput, StepChip, LateFlag, StepBar,
                    Section, PageHeader, StatFigure, StatRow, MoneySummary, Note, EmptyState, FilterChips
      shell/        AppShell (menu, header, ConnectionStatus, OfflineBanner), ThemeMenu, useConnection
    design/         the development-only reference page: http://localhost:5173/#/design
```

- **Built in M2:** the order form parts (`order-form.tsx`), OrderTable (the OrderRow part, as table rows: `order-table.tsx`), PhotoPicker and PhotoThumb (`photo-picker.tsx`), and the order page's history and payment lists, inline in `screens/order-screen.tsx` until a second screen needs them.
- **Built in M4:** Command as the search box in the top bar (`components/shell/search-box.tsx`, on cmdk), OrderRow as short rows for Today and the karigar page (`components/jcoms/order-rows.tsx`); OrderTable gained a Karigar column for the Orders screen.
- **Not built yet; each comes with its screen:** BackupStatus (M5).
- **Imports** use the `@/` alias for `src/`.
- **Theme:** `data-theme="light" | "dark"` on `<html>`, or no attribute to follow the device. ThemeMenu saves the choice on each device (`jcoms-theme` in localStorage). The `dark:` variant follows the same rule, but tokens switch by themselves, so it is rarely needed.
- **Tailwind classes** use the token names: `bg-page`, `bg-surface`, `text-ink-2`, `border-rule`, `border-field`, `bg-brand`, `text-danger`. Spacing uses Tailwind's 4 px scale (`p-4` = 16 px), which matches §3. Sizes that are tokens: `h-(--control-h)`, `h-(--field-h)`, `z-(--z-dialog)`.
- **Name clash to avoid:** a colour can't share a name with a type size. shadcn's `input` colour is left out for that reason (`text-input` is the 16 px size); field edges use `border-field`.
- **Tabular figures** only on numbers (see §4): `<Money>`, `<Weight>`, numeric table cells and inputs already carry them.
- **Adding a shadcn part:** add it (by hand or `npx shadcn add`), then restyle it: square corners, no shadow, tokens only. The no-raw-colour test catches leftovers.
- **The design page is development-only:** `main.tsx` loads it only when `import.meta.env.DEV`, so the production build leaves it out. Check with `npm run build`, then search `dist/` for "Every token and part".

## 13. Checks at the end of each milestone

- **Accessibility:** the design:accessibility-review skill on the new screens; a keyboard-only pass; 200% zoom; both themes.
- **Design:** a design:design-critique of the new screens against this document and the reference page.
- **Pre-delivery checklist:** ui-ux-pro-max's checklist (touch targets, focus, contrast, reduced motion, no emoji icons).
- **Leftovers:** `npm run check` (includes the token tests).
