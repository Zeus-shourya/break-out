# Break Out Snooker Club, Sonipat

Table clocks, snacks, bills and the owner's monthly accounts for five tables. Built 22 Dec 2026. Live at https://zeus-shourya.github.io/break-out/ Plain HTML, CSS and JavaScript in `docs/`; no build step, works with no internet.

| Page | What it does |
|---|---|
| `#/` | Tables 1 to 5: start frame, end frame, final bill, today's sales |
| `#/t/2` | One table: clock, frames (tap one to correct its time or amount), snacks with price |
| `#/t/2/bill` | Final bill: discount, cash / UPI / pay later, print, WhatsApp |
| `#/bills` | Bills of any day, and money still to collect |
| `#/owner` | Behind the owner's PIN: sales − expenses = profit for any month, Excel file, print on one sheet, backup |
| `#/owner/settings` | Rates (by time or fixed per frame, each table its own), snack prices, club phone, day end, PIN, backup |

`?demo` is a sample club with made-up numbers and its own storage. It never touches the real bills.

## Good to know
- Everything is saved in one browser on one device (IndexedDB `break-out`). A phone and a counter PC do not share data. The address counts too: the same page opened from a folder, from localhost and from a website are three separate stores.
- Minutes are counted on the wall clock, so 8:00 to 8:42 is always 42 minutes. The least is 1 minute.
- A running frame uses the current rate; an ended frame and an old bill keep theirs.
- Sales count on the day the bill is made, also when it is paid later.
- Cancelled tables and deleted bills are listed on the owner page. Deleting a bill needs the PIN.
- The PIN keeps staff out of the owner page. It is not encryption. A forgotten PIN opens with the 6-digit code shown once when the PIN was made.
- After changing files in `docs/`, raise `V` in `sw.js`.

## Run
`serve.ps1` serves `docs/` on port 4691.
