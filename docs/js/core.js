/* Break Out Snooker Club: the data and the sums. No screen code here.
   Everything is kept in this browser (IndexedDB): one small "core" record and one record per bill. */
'use strict';
const BO = (() => {
  const TABLES = [1, 2, 3, 4, 5];
  const CATS = ['Rent', 'Electricity', 'Staff salary', 'Snacks stock', 'Cigarettes stock', 'Table repair', 'Cloth and chalk', 'Internet', 'Other'];
  const DEMO = new URLSearchParams(location.search).has('demo');
  const DB = DEMO ? 'break-out-demo' : 'break-out';
  const MIN = 60000;

  const fresh = () => ({
    v: 1, seq: 1, xseq: 1,
    set: {
      name: 'Break Out Snooker Club', place: 'Sonipat', phone: '',
      mode: 'time', rate: Object.fromEntries(TABLES.map(t => [t, { h: 240, f: 100 }])), rateOk: false, dayEnd: 5,
      items: ['Chips', 'Kurkure', 'Cigarette', 'Cold drink', 'Water', 'Tea'].map(n => ({ n, p: 0 })),
      pin: '', rec: '',
    },
    live: {}, exp: [], log: [], backupAt: 0,
  });

  let S = fresh(), bills = new Map(), db = null, touched = null, before = null;
  const bus = 'BroadcastChannel' in window ? new BroadcastChannel(DB) : null;
  const listeners = [];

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
    if (core) S = core;
    bills = new Map(list.map(b => [b.no, b]));
    return !!core;
  }
  function save(nos = []) {
    return new Promise((ok, no) => {
      const tx = db.transaction(['kv', 'bills'], 'readwrite');
      tx.objectStore('kv').put(S, 'core');
      const st = tx.objectStore('bills');
      for (const n of nos) bills.has(n) ? st.put(bills.get(n)) : st.delete(n);
      tx.oncomplete = () => { bus?.postMessage(1); ok(); };
      tx.onerror = tx.onabort = () => no(tx.error);
    }).catch(e => { console.error(e); listeners.forEach(f => f('unsaved')); });
  }
  if (bus) bus.onmessage = async () => { await load(); listeners.forEach(f => f('other')); };

  /* Every change goes through act(), so each one can be undone once. */
  function act(fn) {
    before = structuredClone(S); touched = new Map();
    const out = fn(S);
    const undo = { core: before, bills: touched };
    save([...touched.keys()]);
    return { out, undo };
  }
  const touch = no => { if (!touched.has(no)) touched.set(no, bills.has(no) ? structuredClone(bills.get(no)) : null); };
  const putBill = b => { touch(b.no); bills.set(b.no, b); };
  const delBill = no => { touch(no); bills.delete(no); };
  function undo(u) {
    S = u.core;
    for (const [no, b] of u.bills) b ? bills.set(no, b) : bills.delete(no);
    return save([...u.bills.keys()]);
  }

  /* ---------- time ---------- */
  const p2 = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  /* The club day: bills made after midnight belong to the evening before, until dayEnd. */
  const dayOf = ts => ymd(new Date(ts - S.set.dayEnd * 3600000));
  const today = () => dayOf(Date.now());
  const shiftDay = (k, n) => { const [y, m, d] = k.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
  const shiftMonth = (k, n) => { const [y, m] = k.split('-').map(Number); return ymd(new Date(y, m - 1 + n, 1)).slice(0, 7); };
  const daysIn = k => { const [y, m] = k.split('-').map(Number); return new Date(y, m, 0).getDate(); };

  /* ---------- frames and money ---------- */
  const running = L => { const f = L && L.frames[L.frames.length - 1]; return f && !f.e ? f : null; };
  /* Minutes are counted on the wall clock, so 8:00 to 8:42 on the bill is always 42 minutes. */
  const mins = (f, now = Date.now()) => Math.max(1, Math.floor((f.e || now) / MIN) - Math.floor(f.s / MIN));
  const price = (mode, rate, m) => mode === 'frame' ? rate : Math.round(rate * m / 60);
  const rateFor = t => S.set.mode === 'frame' ? S.set.rate[t].f : S.set.rate[t].h;
  const amt = (f, t, now) => f.e ? f.amt : price(S.set.mode, rateFor(t), mins(f, now));
  function totals(t, now) {
    const L = S.live[t]; if (!L) return { time: 0, snack: 0, sum: 0, mins: 0 };
    const time = L.frames.reduce((a, f) => a + amt(f, t, now), 0), snack = L.items.reduce((a, i) => a + i.p * i.q, 0);
    return { time, snack, sum: time + snack, mins: L.frames.reduce((a, f) => a + mins(f, now), 0) };
  }
  const start = (t, at = Date.now()) => act(s => {
    const L = s.live[t] ||= { opened: at, name: '', phone: '', less: 0, no: 0, frames: [], items: [] };
    if (!running(L)) L.frames.push({ s: at, e: 0 });
  });
  const stop = (f, t, at) => { f.e = at; f.mode = S.set.mode; f.rate = rateFor(t); f.amt = price(f.mode, f.rate, mins(f)); f.own = false; };
  const end = (t, again, at = Date.now()) => act(s => {
    const L = s.live[t], f = running(L); if (!f) return;
    stop(f, t, at); if (again) L.frames.push({ s: at, e: 0 });
  });
  function addItem(t, n, p, q) {
    n = n.trim().slice(0, 40);
    return act(s => {
      const L = s.live[t], same = L.items.find(i => i.n.toLowerCase() === n.toLowerCase() && i.p === p);
      if (same) same.q += q; else L.items.push({ id: s.xseq++, n, p, q });
      const known = s.set.items.find(i => i.n.toLowerCase() === n.toLowerCase());
      if (known) known.p = p; else s.set.items.push({ n, p });
    });
  }
  const billNo = t => { const L = S.live[t]; if (!L.no) act(s => { s.live[t].no = s.seq++; }); return S.live[t].no; };
  function closeBill(t, pay) {
    return act(s => {
      const L = s.live[t], now = Date.now(), open = running(L); if (open) stop(open, t, now); if (!L.no) L.no = s.seq++;
      const x = totals(t, now), less = Math.min(L.less || 0, x.sum);
      const b = {
        no: L.no, t, name: L.name, phone: L.phone, at: now,
        frames: L.frames.map(f => ({ s: f.s, e: f.e, mins: mins(f), mode: f.mode, rate: f.rate, amt: f.amt })),
        items: L.items.map(({ n, p, q }) => ({ n, p, q })),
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
    const bs = list().filter(b => dayOf(b.at).startsWith(k)), exp = S.exp.filter(e => e.d.startsWith(k));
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

  /* ---------- backup ---------- */
  const backup = () => ({ app: 'break-out', at: Date.now(), core: S, bills: list() });
  function valid(d) { return d && d.app === 'break-out' && d.core?.v === 1 && d.core.set?.rate && Array.isArray(d.core.exp) && Array.isArray(d.bills) && d.bills.every(b => Number.isInteger(b.no) && Array.isArray(b.frames) && Array.isArray(b.items)); }
  async function replace(core, bs) {
    S = core; bills = new Map(bs.map(b => [b.no, b]));
    await new Promise((ok, no) => { const tx = db.transaction('bills', 'readwrite'); tx.objectStore('bills').clear(); tx.oncomplete = ok; tx.onerror = () => no(tx.error); });
    await save([...bills.keys()]);
  }

  return {
    TABLES, CATS, DEMO, MIN, fresh, load, save, act, undo, putBill, delBill, ymd, dayOf, today, shiftDay, shiftMonth, daysIn, running, mins, price, rateFor, amt, totals,
    start, end, addItem, billNo, closeBill, list, isDue, day, month, setPin, pinOk, recOk, backup, valid, replace, sum,
    get S() { return S; }, bill: no => bills.get(no), on: f => listeners.push(f),
  };
})();
