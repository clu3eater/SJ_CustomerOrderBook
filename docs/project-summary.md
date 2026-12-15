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
6. **Each morning, you open Today:** type in today's metal rates from the rate board, then see what's due today, what's late, what's ready to collect and who owes money.

## What's in it

| Part | What it does |
|---|---|
| **Today** | Today's metal rates at the top, with how much each moved since the last rate. Then what's due today and tomorrow, what's late, what's ready to collect (with what each customer said when you last called), who owes money. A big **New order** button |
| **Metal rates** | Each morning you or your staff type today's rate for each metal from the rate board (no internet needed). Each metal's rate is written its own way: gold per 10 g, silver per kg. You can add a metal type (Platinum, Gold 20K…) in Settings, and hide one you no longer use. Every rate keeps who typed it and when |
| **New order** | Customer (mobile + name), the salesperson who sold it (one tap; it starts as whoever is signed in), items (what it is, metal, the rate it was booked at, rough weight, size, photo), delivery date, karigar, estimated amount, URD and advance. **URD** is old gold or silver the customer gives in exchange: you type the amount agreed, and it counts as paid, like the advance; the app doesn't value the metal. What it is and the karigar are picked from a list, or typed when they aren't on it: the new name joins the list once the order is saved. A photo taken on the iPad is kept with its order and backed up with it. The booking rate fills in from today's rate and can be changed; it's only a record: the app doesn't work out the price |
| **Order** | The steps as a big progress bar, one tap to move on, or back one to fix a mistake. On hold. The money: total, URD, paid, due. Add a payment (URD too) or give money back. Who sold it and who entered it. Hand over: the final price and the last payment, then Delivered, in one step. **Note the call:** when it's ready and you've called the customer, note what they said ("No answer", "Will come with her husband") and the day they said they'd come; the newest note shows on the order and on Today, and turns amber if that day passes and they haven't come. Who did what and when |
| **Orders** | One search box (mobile, name or order number) and simple filters |
| **Customers** | Their orders, with the newest call note on each open one, and what they owe |
| **Karigars** | Which orders each karigar has now, and which are late |
| **Staff** | Each person signs in with their name and a 4-digit PIN |
| **Backups** | Automatic and locked (encrypted), every hour, kept on the shop PC. Tested every week by restoring one. You see "Backups OK" on Today |
| **Old orders** | Before go-live, the orders that are already open are entered with the same New order screen, from any device. The owner switches on **Entering old orders** in Settings: each order then starts at the step it has reached, and its advance shows as paid before go-live. The owner switches it off on the go-live day |

## Who can do what

| | Staff | Owner |
|---|---|---|
| New orders, steps, payments, assign karigar, edit details (the salesperson too) | Yes | Yes |
| Type today's metal rates | Yes | Yes |
| Add a new karigar or item name by typing it on an order | Yes | Yes |
| Cancel an order, undo a payment, reopen a delivered order | No | Yes |
| Staff, PINs, metal types, change or remove karigars, backups | No | Yes |

## Where it runs

- **Your shop PC** (Windows 10 Pro) keeps all the data and runs the app.
  - It's on during shop hours and plugged into the UPS.
  - Its disk is locked with Windows' BitLocker, so a stolen PC doesn't give away your customers' details. The key that unlocks it goes in the sealed envelope with the backup password.
  - **Each morning, someone clicks "Start order book"** on its desktop. It doesn't start by itself when the PC is switched on. It stops by itself when the PC shuts down. (Windows' "Fast startup" is switched off for this, so the PC takes a few seconds longer to start.)
  - It stays on Windows 10. We sign it up for Microsoft's free security updates, which run until 12 October 2027.
- **Your other 2 PCs** open the app from a desktop icon, and **your iPad** from its home screen.
  - Each is set up once at installation to trust your shop PC, so the connection is private. Nobody has to do it again.
- **No internet needed** to use it. The shop PC's internet is used only for remote updates, which you approve each time. Backups stay on the shop PC.
- **If the shop PC is off, or the order book hasn't been started on it,** the other devices can't use the app.

## How it looks

- **Name and logo:** the app is called **SJ Order Book**. Your swan logo is its icon on the computers, the iPad and in the browser, and sits at the top of the menu with "Shahane Jewellers" under the name.
- **Colours:** a deep maroon menu down the side, like the cloth cover of the old order book, and white cards on a light grey page. Maroon also marks the main buttons and urgent orders. Today's rate sits beside the Today title like a printed price board, each rise in green and each fall in red. Light and dark versions.
- **Order numbers** show only on the order itself, in search, and right after saving a new order (to write on the slip). Everywhere else orders go by the customer's name.
- **Style:** plain and calm: each part of a screen sits in its own white card, with big clear numbers for money and dates, and nothing decorative to get in the way. One clear font, stored in the app, so no internet is needed.
- **Easy to read:** large enough to read at the counter, with big buttons on the iPad. Late orders always say how late in words ("6 days late"), never only a colour.

## Not included

- Billing, invoices, GST bills, printing.
- Price calculation, and rates fetched from the internet.
- Old gold valuation (URD is recorded as the amount agreed).
- Karigar metal accounts.
- Design catalogue.
- WhatsApp/SMS, Hindi/Marathi, stock.

Some of these can be added **after go-live, only if you ask**.

## Accuracy

- **Weights and money:** weights are exact to 0.001 g, and money is exact to the paisa.
- **Order numbers never skip,** even after a power cut, so a missing number always means something is wrong.
- **Payments are never changed or deleted.** A mistake is undone with a new entry, so the history is always complete.
- **A payment can't be saved twice,** even if the button is pressed twice.
