/* Break Out Snooker Club: the data and the sums. No screen code here.
   Everything is kept in this browser (IndexedDB): one small "core" record and one record per bill. */
'use strict';
const BO = (() => {
  const TABLES = [1, 2, 3, 4, 5];
  const CATS = ['Rent', 'Electricity', 'Staff salary', 'Snacks stock', 'Cigarettes stock', 'Table repair', 'Cloth and chalk', 'Internet', 'Other'];
  const DEMO = new URLSearchParams(location.search).has('demo');
  /* The counter is in charge. The owner's own phone keeps a copy in a separate store: it can look at everything and enter expenses. */
  const ROLE = 'break-out-role', PHONE = !DEMO && (() => { try { return localStorage.getItem(ROLE) === 'phone'; } catch (e) { return false; } })();
  const DB = DEMO ? 'break-out-demo' : PHONE ? 'break-out-phone' : 'break-out';
  const MIN = 60000;

  /* The club's menu board. A club that started before it was put in gets it once; after that the owner's own changes stay. */
  const MENU = { Burger: 60, 'Cheese burger': 70, 'Plain Maggi': 60, 'Veg Maggi': 80, 'Egg Maggi': 100, Omelette: 80, 'Half fry': 80, 'Aloo patties': 25, 'Veg patties': 45, 'French fries': 60, 'Masala fries': 80, 'Peri peri fries': 80, 'Nimbu lemon': 25, Shake: 0 };
  const withMenu = core => {
    const set = core.set; if (set.menu) return core; set.menu = 1; set.items ||= [];
    for (const [n, p] of Object.entries(MENU)) { const i = set.items.find(x => x.n.toLowerCase() === n.toLowerCase()); if (i) { i.g = 'food'; i.p ||= p; } else set.items.push({ n, p, g: 'food' }); }
    return core;
  };
  /* The club charges ₹3 a minute (kept as an hourly rate). A club that still has the first sample, ₹240 an hour, is put right once. */
  const RATE = 180;
  const withRate = core => {
    const set = core.set; if (set.rv) return core; set.rv = 1;
    for (const t of TABLES) if (set.rate[t].h === 240) set.rate[t].h = RATE;
    if (set.mode === 'time') set.rateOk = true; return core;
  };
  const withPlayers = core => { for (const L of Object.values(core.live)) { L.p ||= ['', '']; for (const f of L.frames) if (f.e) f.p ||= ['', '']; } return core; };
  const fresh = () => withMenu({
    v: 1, seq: 1, xseq: 1,
    set: {
      name: 'Break Out Snooker Club', place: 'Sonipat', phone: '',
      mode: 'time', rate: Object.fromEntries(TABLES.map(t => [t, { h: RATE, f: 100 }])), rateOk: true, rv: 1, dayEnd: 5,
      items: ['Chips', 'Kurkure', 'Cigarette', 'Cold drink', 'Water', 'Tea'].map(n => ({ n, p: 0 })),
      pin: '', rec: '',
    },
    live: {}, exp: [], log: [], backupAt: 0, epoch: 0,
  });

  let S = fresh(), bills = new Map(), db = null, touched = null, before = null;
  const bus = 'BroadcastChannel' in window ? new BroadcastChannel(DB) : null;
  const listeners = [], tell = w => listeners.forEach(f => f(w));
  /* a phone shows the counter's time, also when one of the two clocks is wrong */
  let skew = 0; const now = () => Date.now() + skew;
  const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => (b % 36).toString(36)).join('') + Date.now().toString(36).slice(-4);
  const tidy = core => { core.epoch ||= 0; for (const e of core.exp) { if (typeof e.id === 'number') e.id = 'c' + e.id; e.u ||= 1; } return withPlayers(withRate(withMenu(core))); };

  /* ---------- storage ---------- */
  const open = () => new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('bills', { keyPath: 'no' }); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const all = (store, key) => new Promise((ok, no) => { const q = db.transaction(store).objectStore(store), r = key ? q.get(key) : q.getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  async function load() {
    db ||= await open();
    const [core, list] = await Promise.all([all('kv', 'core'), all('bills')]);
    if (core) S = tidy(core);
    bills = new Map(list.map(b => [b.no, b]));
    return !!core;
  }
  function save(nos = []) {
    return new Promise((ok, no) => {
      const tx = db.transaction(['kv', 'bills'], 'readwrite');
      tx.objectStore('kv').put(S, 'core');
      const st = tx.objectStore('bills');
      for (const n of nos) bills.has(n) ? st.put(bills.get(n)) : st.delete(n);
      tx.oncomplete = () => { bus?.postMessage(1); tell('saved'); ok(); };
      tx.onerror = tx.onabort = () => no(tx.error);
    }).catch(e => { console.error(e); tell('unsaved'); });
  }
  if (bus) bus.onmessage = async () => { await load(); tell('other'); tell('saved'); };
  const kv = { get: k => all('kv', k), set: (k, v) => new Promise((ok, no) => { const tx = db.transaction('kv', 'readwrite'); v === null ? tx.objectStore('kv').delete(k) : tx.objectStore('kv').put(v, k); tx.oncomplete = () => ok(); tx.onerror = () => no(tx.error); }) };

  /* Every change goes through act(), so each one can be undone once. */
  function act(fn) {
    before = structuredClone(S); touched = new Map();
    const out = fn(S), was = new Map(before.exp.map(e => [e.id, e]));
    const exp = S.exp.filter(e => JSON.stringify(e) !== JSON.stringify(was.get(e.id))).map(e => [e.id, was.get(e.id) || null]);
    const undo = { core: before, bills: touched, exp };
    save([...touched.keys()]);
    return { out, undo };
  }
  const touch = no => { if (!touched.has(no)) touched.set(no, bills.has(no) ? structuredClone(bills.get(no)) : null); };
  const putBill = b => { touch(b.no); bills.set(b.no, b); };
  const delBill = no => { touch(no); bills.delete(no); };
  function undo(u) {
    /* expenses may have come from the owner's phone in between, so only the ones this step changed go back */
    const exp = S.exp.map(e => { const x = u.exp.find(y => y[0] === e.id); return !x ? e : x[1] ? { ...x[1], u: now() } : { ...e, del: 1, u: now() }; });
    if (!PHONE) S = u.core; S.exp = exp;
    for (const [no, b] of u.bills) b ? bills.set(no, b) : bills.delete(no);
    return save([...u.bills.keys()]);
  }

  /* ---------- time ---------- */
  const p2 = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  /* The club day: bills made after midnight belong to the evening before, until dayEnd. */
  const dayOf = ts => ymd(new Date(ts - S.set.dayEnd * 3600000));
  const today = () => dayOf(now());
  const shiftDay = (k, n) => { const [y, m, d] = k.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
  const shiftMonth = (k, n) => { const [y, m] = k.split('-').map(Number); return ymd(new Date(y, m - 1 + n, 1)).slice(0, 7); };
  const daysIn = k => { const [y, m] = k.split('-').map(Number); return new Date(y, m, 0).getDate(); };

  /* ---------- frames and money ---------- */
  const running = L => { const f = L && L.frames[L.frames.length - 1]; return f && !f.e ? f : null; };
  /* Minutes are counted on the wall clock, so 8:00 to 8:42 on the bill is always 42 minutes. */
  const mins = (f, at = now()) => Math.max(1, Math.floor((f.e || at) / MIN) - Math.floor(f.s / MIN));
  const price = (mode, rate, m) => mode === 'frame' ? rate : Math.round(rate * m / 60);
  const rateFor = t => S.set.mode === 'frame' ? S.set.rate[t].f : S.set.rate[t].h;
  const amt = (f, t, at) => f.e ? f.amt : price(S.set.mode, rateFor(t), mins(f, at));
  function totals(t, now) {
    const L = S.live[t]; if (!L) return { time: 0, snack: 0, sum: 0, mins: 0 };
    const time = L.frames.reduce((a, f) => a + amt(f, t, now), 0), snack = L.items.reduce((a, i) => a + i.p * i.q, 0);
    return { time, snack, sum: time + snack, mins: L.frames.reduce((a, f) => a + mins(f, now), 0) };
  }
  /* The players at a table: two places, and more if needed (L.p). A frame keeps the names it was played with (f.p) and who won it (f.w, a place in f.p), so players can come and go in between. */
  const tag = (p, i) => p?.[i] || `Player ${i + 1}`, wonBy = f => f.w >= 0 ? tag(f.p, f.w) : '', roster = L => L.p.filter((n, i) => n || i < 2);
  const wins = frames => { const m = new Map(); for (const f of frames) if (wonBy(f)) f.p.forEach((_, i) => m.set(tag(f.p, i), (m.get(tag(f.p, i)) || 0) + (f.w === i ? 1 : 0))); return m; };
  const nameOf = L => { const a = L.p.filter(Boolean); return L.name || [a.slice(0, -1).join(', '), ...a.slice(-1)].filter(Boolean).join(' and '); };
  const setWin = (t, i, w) => act(s => { const f = s.live[t].frames[i]; if (w === null) delete f.w; else f.w = w; });
  /* old: the same person, so the frames already played get the new name too. Someone added late can still be marked as the winner of those. */
  const setPlayer = (t, i, n, old) => act(s => {
    const L = s.live[t], was = L.p[i]; L.p[i] = n; if (!old || !n) return;
    for (const f of L.frames) if (f.e && !f.p.includes(n)) { const k = was ? f.p.indexOf(was) : i < 2 && !f.p[i] ? i : i < 2 ? -1 : f.p.length; if (k >= 0) f.p[k] = n; }
    if (was) for (const x of L.items) if (x.by === was) x.by = n;
  });
  const addPlace = t => act(s => { s.live[t].p.push(''); }), dropPlace = (t, i) => act(s => { s.live[t].p.splice(i, 1); });
  const start = (t, p, at = Date.now()) => act(s => {
    const L = s.live[t] ||= { opened: at, name: '', phone: '', less: 0, no: 0, p: p || ['', ''], frames: [], items: [] };
    if (!running(L)) L.frames.push({ s: at, e: 0 });
  });
  const stop = (f, t, at) => { f.e = at; f.mode = S.set.mode; f.rate = rateFor(t); f.amt = price(f.mode, f.rate, mins(f)); f.own = false; f.p = roster(S.live[t]); };
  const end = (t, again, at = Date.now()) => act(s => {
    const L = s.live[t], f = running(L); if (!f) return;
    stop(f, t, at); if (again) L.frames.push({ s: at, e: 0 });
  });
  /* by: the player who ordered it, empty for the whole table */
  function addItem(t, n, p, q, by = '') {
    n = n.trim().slice(0, 40);
    return act(s => {
      const L = s.live[t], same = L.items.find(i => i.n.toLowerCase() === n.toLowerCase() && i.p === p && (i.by || '') === by);
      if (same) same.q += q; else L.items.push({ id: s.xseq++, n, p, q, ...(by && { by }) });
      const known = s.set.items.find(i => i.n.toLowerCase() === n.toLowerCase());
      /* a snack remembers its last price; the menu board keeps its own, which is changed in the settings */
      if (!known) s.set.items.push({ n, p }); else if (!known.g || !known.p) known.p = p;
    });
  }
  const foodBy = items => { const m = new Map(); for (const i of items) m.set(i.by || '', (m.get(i.by || '') || 0) + i.p * i.q); return m; };
  const billNo = t => { const L = S.live[t]; if (!L.no) act(s => { s.live[t].no = s.seq++; }); return S.live[t].no; };
  function closeBill(t, pay) {
    return act(s => {
      const L = s.live[t], now = Date.now(), open = running(L); if (open) stop(open, t, now); if (!L.no) L.no = s.seq++;
      const x = totals(t, now), less = Math.min(L.less || 0, x.sum);
      const b = {
        no: L.no, t, name: nameOf(L), phone: L.phone, at: now,
        frames: L.frames.map(f => ({ s: f.s, e: f.e, mins: mins(f), mode: f.mode, rate: f.rate, amt: f.amt, p: f.p, ...(wonBy(f) && { w: f.w }) })),
        items: L.items.map(({ n, p, q, by }) => ({ n, p, q, ...(by && { by }) })),
        time: x.time, snack: x.snack, less, total: x.sum - less, pay, paidAt: pay === 'due' ? 0 : now,
      };
      putBill(b); delete s.live[t]; return b;
    });
  }

  /* ---------- reports ---------- */
  const list = () => [...bills.values()].sort((a, b) => b.no - a.no);
  const sum = (a, f) => a.reduce((n, x) => n + f(x), 0);
  const isDue = b => !b.paidAt;
  function split(bs) {
    return {
      n: bs.length, total: sum(bs, b => b.total), time: sum(bs, b => b.time), snack: sum(bs, b => b.snack), less: sum(bs, b => b.less),
      cash: sum(bs.filter(b => !isDue(b) && b.pay === 'cash'), b => b.total), upi: sum(bs.filter(b => !isDue(b) && b.pay === 'upi'), b => b.total), due: sum(bs.filter(isDue), b => b.total),
    };
  }
  function day(k) {
    const bs = list().filter(b => dayOf(b.at) === k);
    const old = list().filter(b => b.paidAt && dayOf(b.paidAt) === k && dayOf(b.at) !== k);
    return { ...split(bs), bills: bs, old };
  }
  function month(k) {
    const bs = list().filter(b => dayOf(b.at).startsWith(k)), exp = S.exp.filter(e => !e.del && e.d.startsWith(k));
    const x = split(bs), spent = sum(exp, e => e.amt);
    const days = Array.from({ length: daysIn(k) }, (_, i) => { const d = `${k}-${p2(i + 1)}`; return { d, sales: 0, n: 0, spent: sum(exp.filter(e => e.d === d), e => e.amt) }; });
    for (const b of bs) { const d = days[Number(dayOf(b.at).slice(8)) - 1]; d.sales += b.total; d.n++; }
    const tables = TABLES.map(t => { const y = bs.filter(b => b.t === t); return { t, time: sum(y, b => b.time), mins: sum(y, b => sum(b.frames, f => f.mins)), frames: sum(y, b => b.frames.length) }; });
    const old = list().filter(b => b.paidAt && dayOf(b.paidAt).startsWith(k) && !dayOf(b.at).startsWith(k));
    return { ...x, k, bills: bs, exp, spent, profit: x.total - spent, days, tables, old: sum(old, b => b.total), log: S.log.filter(l => dayOf(l.t).startsWith(k)) };
  }

  /* ---------- owner PIN: keeps staff out of the owner page. It is a door lock, not encryption. ---------- */
  function hash(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (const c of 'break-out:' + s) { const x = c.charCodeAt(0); a = Math.imul(a ^ x, 2654435761); b = Math.imul(b ^ x, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (b >>> 0).toString(36) + (a >>> 0).toString(36); }
  const setPin = pin => { const code = String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000); act(s => { s.set.pin = hash(pin); s.set.rec = hash(code); }); return code; };
  const pinOk = v => hash(v) === S.set.pin, recOk = v => hash(v) === S.set.rec;

  const addExp = e => act(s => { s.exp.push({ id: uid(), u: now(), ...e }); });
  const delExp = id => act(s => { const e = s.exp.find(x => x.id === id); s.exp[s.exp.indexOf(e)] = { ...e, del: 1, u: now() }; });

  /* ---------- what the counter and the owner's phone compare (js/link.js carries it) ---------- */
  function fnv(s) { let a = 2166136261, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36).slice(-3); }
  function byDay() { const m = new Map(); for (const b of list()) { const d = dayOf(b.at); m.has(d) ? m.get(d).push(b) : m.set(d, [b]); } return m; }
  const dayHash = bs => fnv([...bs].sort((a, b) => a.no - b.no).map(b => [b.no, b.t, b.at, b.total, b.pay, b.paidAt, b.name, b.phone].join('|')).join('\n'));
  const digest = () => Object.fromEntries([...byDay()].map(([d, bs]) => [d, dayHash(bs)]));
  const expHash = () => fnv(S.exp.filter(e => e.u > S.epoch).map(e => e.id + e.u + (e.del || '')).sort().join());
  /* two lists of expenses become one: the later change of each entry wins, and entries from before a clean start are dropped */
  function mergeExp(list, epoch = 0) {
    const m = new Map(S.exp.map(e => [e.id, e])); let changed = false; if (epoch > S.epoch) { S.epoch = epoch; changed = true; }
    for (const e of list) { const o = m.get(e.id); if (e.u > S.epoch && (!o || e.u > o.u || (e.u === o.u && (e.del || 0) > (o.del || 0)))) { m.set(e.id, e); changed = true; } }
    const old = now() - 100 * 864e5; if (changed) { S.exp = [...m.values()].filter(e => e.u > S.epoch && !(e.del && e.u < old)); save(); } return changed;
  }
  /* on the phone only: take over the counter's picture */
  async function takeCore(core, days) {
    const exp = S.exp, epoch = core.epoch || 0; S = { ...fresh(), ...withPlayers(core), exp: exp.filter(e => e.u > epoch) };
    const gone = []; for (const [d, bs] of byDay()) if (!days[d]) for (const b of bs) { bills.delete(b.no); gone.push(b.no); }
    await save(gone);
  }
  async function takeDay(d, bs) {
    const nos = new Set(bs.map(b => b.no)); for (const b of list()) if (dayOf(b.at) === d && !nos.has(b.no)) { bills.delete(b.no); nos.add(b.no); }
    for (const b of bs) bills.set(b.no, b); await save([...nos]);
  }

  /* ---------- backup ---------- */
  const backup = () => ({ app: 'break-out', at: Date.now(), core: S, bills: list() });
  function valid(d) { return d && d.app === 'break-out' && d.core?.v === 1 && d.core.set?.rate && Array.isArray(d.core.exp) && Array.isArray(d.bills) && d.bills.every(b => Number.isInteger(b.no) && Array.isArray(b.frames) && Array.isArray(b.items)); }
  async function replace(core, bs) {
    S = tidy(core); S.epoch = now(); S.exp = S.exp.filter(e => !e.del).map(e => ({ ...e, u: S.epoch + 1 })); bills = new Map(bs.map(b => [b.no, b]));
    await new Promise((ok, no) => { const tx = db.transaction('bills', 'readwrite'); tx.objectStore('bills').clear(); tx.oncomplete = ok; tx.onerror = () => no(tx.error); });
    await save([...bills.keys()]);
  }

  return {
    TABLES, CATS, DEMO, MIN, fresh, load, save, act, undo, putBill, delBill, ymd, dayOf, today, shiftDay, shiftMonth, daysIn, running, mins, price, rateFor, amt, totals,
    tag, wonBy, wins, nameOf, setWin, setPlayer, addPlace, dropPlace, roster, foodBy, start, end, addItem, billNo, closeBill, list, isDue, day, month, setPin, pinOk, recOk, backup, valid, replace, sum,
    PHONE, ROLE, now, uid, kv, tell, addExp, delExp, byDay, dayHash, digest, expHash, mergeExp, takeCore, takeDay, setSkew: ms => { skew = Math.abs(ms) > 3000 ? ms : 0; }, get exp() { return S.exp.filter(e => !e.del); },
    get S() { return S; }, bill: no => bills.get(no), on: f => listeners.push(f),
  };
})();
