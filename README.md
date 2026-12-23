# Break Out Snooker Club, Sonipat

Table clocks, snacks, bills and the owner's monthly accounts for five tables. Built 22 Dec 2026. Live at https://zeus-shourya.github.io/break-out/ Plain HTML, CSS and JavaScript in `docs/`; no build step, works with no internet.

| Page | What it does |
|---|---|
| `#/` | Tables 1 to 5: Start frame, Food, End frame, who won, Bill, and today's sales |
| `#/t/2` | One table: the players, the clock with End frame, and the bill so far. Tap a line of the bill to correct it |
| `#/t/2/food` | Pick who ordered, then every tap on an item adds one |
| `#/t/2/bill` | The bill, closed with one tap: Cash, UPI or Pay later. Discount, name and mobile are folded away |
| `#/bills` | Bills of any day, and money still to collect |
| `#/owner` | Behind the owner's PIN: sales − expenses = profit for any month. The rest is under "More details" (Excel, print) |
| `#/owner/settings` | One closed line for each thing: table price, food and prices, owner's phone, name on the bill, day end, PIN, backup |

The screens are kept extremely simple on purpose (the owner asked for that): a few big buttons, one step at a time, everything rare folded away. Think twice before adding a button.

`?demo` is a sample club with made-up numbers and its own storage. It never touches the real bills.

## Good to know
- Everything is saved in the counter's browser (IndexedDB `break-out`). The address counts too: the same page opened from a folder, from localhost and from a website are three separate stores.
- Minutes are counted on the wall clock, so 8:00 to 8:42 is always 42 minutes. The least is 1 minute.
- Each frame keeps the names it was played with (`f.p`) and its winner (`f.w`, the place in `f.p`). When a name changes after frames were played, the counter asks whether it is a new player or a correction. The bill's customer name is the players until another name is typed.
- A running frame uses the current rate; an ended frame and an old bill keep theirs.
- Sales count on the day the bill is made, also when it is paid later.
- Cancelled tables and deleted bills are listed on the owner page. Deleting a bill needs the PIN.
- The PIN keeps staff out of the owner page. It is not encryption. A forgotten PIN opens with the 6-digit code shown once when the PIN was made.
- A snack remembers the last price typed. The food menu keeps its own prices, which only the settings change. The menu board (`MENU` in `core.js`) is put in once; items the owner removes do not come back.
- After changing files in `docs/`, raise `V` in `sw.js`. Pages that are already open notice it and update themselves when nobody is in the middle of something.

## The owner's phone
Owner, Settings, Owner's phone, "Connect a phone" shows a QR code. The phone that opens it sees tables, bills and profit live and can enter expenses; tables, bills and rates are changed on the counter only.

- `docs/js/link.js` carries it. Messages are sealed (AES-GCM) with a key that only the QR code holds, and travel over two free public MQTT services (EMQX and HiveMQ). They can be read by nobody in between, but there is no guarantee that a free service is always up. For a guarantee, run your own broker and change `RELAY`.
- The phone keeps its own full copy (IndexedDB `break-out-phone`). With the counter off it shows the last picture, which the services hold for up to 8 days. Both sides compare day by day and fetch what is missing.
- An expense entered while the counter is off reaches it when it is on again. "Disconnect all phones" throws the key away.

## Run
`serve.ps1` serves `docs/` on port 4691.
