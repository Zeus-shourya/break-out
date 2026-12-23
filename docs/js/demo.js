/* The sample club at ?demo. It has its own storage, so it never touches the real bills. All names and numbers are made up. */
'use strict';
window.demoFill = async BO => {
  let r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, one = a => a[Math.floor(rnd() * a.length)], int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const S = BO.fresh(), M = BO.MIN, now = Date.now(), who = ['Rahul', 'Vikas', 'Sandeep', 'Aman', 'Deepak', 'Mohit', '', '', '', ''], P = { Chips: 20, Kurkure: 20, Cigarette: 20, 'Cold drink': 40, Water: 20, Tea: 15, 'Plain Maggi': 60, 'Aloo patties': 25, 'French fries': 60 }, bills = [];
  S.set.dv = 3; /* raise it, and the check in app.js, when the sample changes: old samples are then made again */ S.set.rateOk = true; S.set.items.forEach(i => { i.p = P[i.n] ?? i.p; });
  const frame = (s, m) => ({ s, e: s + m * M, mins: m, mode: 'time', rate: 180, amt: m * 3, own: false, p: ['', ''] }), rival = a => one(who.filter(x => x && x !== a)), snacks = n => { const o = {}; for (let i = 0; i < n; i++) { const k = one(Object.keys(P)); o[k] = (o[k] || 0) + int(1, 2); } return Object.entries(o).map(([n, q]) => ({ n, p: P[n], q })); };
  const today = BO.today(), first = BO.shiftMonth(today.slice(0, 7), -1) + '-01';
  for (let k = first; k <= today; k = BO.shiftDay(k, 1)) {
    const [y, mo, d] = k.split('-').map(Number), wd = new Date(y, mo - 1, d).getDay(), open = new Date(y, mo - 1, d, 12).getTime(), free = {}; BO.TABLES.forEach(t => { free[t] = open + int(0, 150) * M; });
    for (let i = int(6, 9) + (wd % 6 ? 0 : 5); i--;) {
      const t = one([1, 1, 2, 2, 3, 3, 4, 5]); let at = free[t]; const fr = []; for (let n = int(1, 4); n--;) { const m = int(14, 38); fr.push(frame(at, m)); at += m * M; }
      if (at > now - 5 * 3600e3 * (k === today ? .3 : 0) || at > now) continue;
      free[t] = at + int(8, 70) * M; const items = snacks(int(0, 3)), time = BO.sum(fr, f => f.amt), snack = BO.sum(items, x => x.p * x.q), a = one(who), b = a && rival(a), name = a && `${a} and ${b}`, due = name && rnd() < .035; if (a) for (const x of items) if (rnd() < .7) x.by = one([a, b]); if (a) for (const f of fr) { f.p = [a, b]; if (rnd() < .92) f.w = int(0, 1); }
      bills.push({ t, name, phone: '', at: at + 2 * M, frames: fr, items, time, snack, less: 0, total: time + snack, pay: due ? 'due' : rnd() < .55 ? 'upi' : 'cash', paidAt: due ? 0 : at + 2 * M });
    }
  }
  bills.sort((a, b) => a.at - b.at).forEach((b, i) => { b.no = i + 1; }); S.seq = bills.length + 1;
  const exp = [['05', 'Rent', 18000, ''], ['07', 'Staff salary', 9000, 'Counter'], ['09', 'Electricity', 6400, ''], ['03', 'Snacks stock', 1850, 'Chips and Kurkure'], ['12', 'Cigarettes stock', 2400, ''], ['16', 'Snacks stock', 1620, 'Cold drinks'], ['18', 'Table repair', 900, 'Table 3 pocket'], ['20', 'Internet', 599, '']];
  for (const mo of [first.slice(0, 7), today.slice(0, 7)]) for (const [d, cat, amt, note] of exp) if (`${mo}-${d}` <= today) S.exp.push({ id: S.xseq++, d: `${mo}-${d}`, cat, amt, note });
  const live = (t, p, fs, items, run, w = []) => { let at = now - (fs.reduce((a, b) => a + b, 0) + run) * M; const o = at, L = { opened: o, name: '', phone: '', less: 0, no: 0, p, frames: [], items: items.map(([n, q, by]) => ({ id: S.xseq++, n, p: P[n], q, ...(by && { by }) })) }; for (const m of fs) { const f = frame(at, m); f.p = [...p]; if (w[L.frames.length] >= 0) f.w = w[L.frames.length]; f.amt = Math.max(1, Math.floor(f.e / M) - Math.floor(f.s / M)) * 3; L.frames.push(f); at = f.e; } if (run > 0) L.frames.push({ s: at - 17000, e: 0 }); S.live[t] = L; };
  live(1, ['Rahul', 'Vikas', 'Sandeep'], [24, 31], [['Kurkure', 2], ['Plain Maggi', 1, 'Vikas'], ['Cold drink', 1, 'Rahul']], 18, [0, 2]); live(2, ['', ''], [], [], 6); live(4, ['Mohit', 'Aman'], [27, 22], [['Chips', 1, 'Aman'], ['Cold drink', 2, 'Mohit']], 0, [1]);
  await BO.replace(S, bills);
};
