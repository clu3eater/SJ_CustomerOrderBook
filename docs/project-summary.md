# JCOMS — What's Final

**Version 2.0 · 11 December 2026.** This page is the agreed scope in one page, for the shop. The details are in [PRD.md](PRD.md). The long `technical-discovery-review.md` is background only.

## What it is

**Your order book, on your computers and iPad.** It is simple on purpose:
- write down an order;
- move it along as the work happens;
- see what's due, what's late and what's ready;
- see which karigar has it;
- see how much the customer still owes.

- Customers never see it. They get the **handwritten slip**, as today.
- It is **not** a billing system: final bills stay outside the app.
- **No printing. English only.**

## How a day works

1. **A customer orders.** Staff write the slip, take the advance and hand the slip over.
2. **Staff enter the order** from the slip, in under a minute.
3. **As the work happens,** anyone taps the next step: **Booked → With karigar → Ready → Delivered**. Every device updates straight away.
4. **When it's Ready,** the app shows the customer's number to call.
5. **The customer comes back with the slip.** Search their mobile number or name, see what's due, take the balance, tap Delivered.
6. **Each morning, you open Today:** due today, late, ready to collect, money due.

## What's in it

| Part | What it does |
|---|---|
| **Today** | What's due today and tomorrow, what's late, what's ready to collect, who owes money. A big **New order** button |
| **New order** | Customer (mobile + name), items (what it is, metal, rough weight, size, photo), delivery date, karigar, estimated amount, advance. A photo taken on the iPad is kept with its order and backed up with it |
| **Order** | The steps as a big progress bar, one tap to move on, or back one to fix a mistake. On hold. The money: total, paid, due. Add a payment or give money back. Hand over: the final price and the last payment, then Delivered, in one step. Who did what and when |
| **Orders** | One search box (mobile, name or order number) and simple filters |
| **Customers** | Their orders and what they owe |
| **Karigars** | Which orders each karigar has now, and which are late |
| **Staff** | Each person signs in with their name and a 4-digit PIN |
| **Backups** | Automatic and locked (encrypted), every hour, kept on the shop PC. Tested every week by restoring one. You see "Backups OK" on Today |
| **Old orders** | Before go-live, the open orders from the paper book are entered with the same New order screen, from any device. The owner switches on **Entering the paper book** in Settings: each order then starts at the step it has reached, and its advance shows as paid before go-live. The owner switches it off on the go-live day |

## Who can do what

| | Staff | Owner |
|---|---|---|
| New orders, steps, payments, assign karigar, edit details | Yes | Yes |
| Cancel an order, undo a payment, reopen a delivered order | No | Yes |
| Staff, PINs, karigar list, backups | No | Yes |

## Where it runs

- **Your shop PC** (Windows 10 Home) keeps all the data and runs the app.
  - It's on during shop hours and plugged into the UPS.
  - **Each morning, someone clicks "Start order book"** on its desktop. It doesn't start by itself when the PC is switched on. It stops by itself when the PC shuts down. (Windows' "Fast startup" is switched off for this, so the PC takes a few seconds longer to start.)
  - It stays on Windows 10. We sign it up for Microsoft's free security updates, which run until 12 October 2027.
- **Your other 2 PCs** open the app from a desktop icon, and **your iPad** from its home screen.
  - Each is set up once at installation to trust your shop PC, so the connection is private. Nobody has to do it again.
- **No internet needed** to use it. The shop PC's internet is used only for remote updates, which you approve each time. Backups stay on the shop PC.
- **If the shop PC is off, or the order book hasn't been started on it,** the other devices can't use the app.

## How it looks

- **Colours:** a deep burgundy menu, warm ivory pages and a touch of antique gold to show where you are. Light and dark versions.
- **Style:** clean, calm and orderly, with big clear numbers for money and dates, and nothing decorative to get in the way.
- **Easy to read:** large enough to read at the counter, with big buttons on the iPad. Late orders are always marked with words and a sign, not only a colour.

## Not included

- Billing, invoices, GST bills, printing.
- Gold rates and price calculation.
- Old gold valuation.
- Karigar metal accounts.
- Design catalogue.
- WhatsApp/SMS, Hindi/Marathi, stock.

Some of these can be added **after go-live, only if you ask**.

## Accuracy

- **Weights and money:** weights are exact to 0.001 g, and money is exact to the paisa.
- **Order numbers never skip,** even after a power cut, so a missing number always means something is wrong.
- **Payments are never changed or deleted.** A mistake is undone with a new entry, so the history is always complete.
- **A payment can't be saved twice,** even if the button is pressed twice.
