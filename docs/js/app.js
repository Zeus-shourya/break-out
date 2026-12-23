/* Break Out Snooker Club: the screens. Pages are #/ (tables), #/t/2, #/t/2/food, #/t/2/bill, #/bills, #/bill/12, #/owner, #/owner/settings.
   On the owner's own phone (PH) the tables and bills are for looking only; expenses can be entered there too. */
'use strict';
(() => {
  const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const num = n => Math.abs(n).toLocaleString('en-IN'), rs = n => `${n < 0 ? '\u2212' : ''}₹${num(n)}`;
  const int = v => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 ? Math.min(n, 9999999) : NaN; };
  const p2 = n => String(n).padStart(2, '0'), many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const clock = ts => new Date(ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
  const dt = (k, o) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d || 1).toLocaleDateString('en-IN', o); };
  const date = k => dt(k, { day: 'numeric', month: 'short', year: 'numeric' }), monthName = k => dt(k, { month: 'long', year: 'numeric' });
  const run = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600); return `${h ? h + ':' + p2(Math.floor(s / 60) % 60) : Math.floor(s / 60)}:${p2(s % 60)}`; };
  const dur = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
  const perTime = () => BO.S.set.mode === 'time';
  const rateText = t => perTime() ? `${perMin(BO.S.set.rate[t].h)} a minute` : `${rs(BO.S.set.rate[t].f)} a frame`;
  const ball = (t, c = '') => `<span class="ball b${t} ${c}">${t}</span>`;
  const back = (href, text) => `<a class="back" href="${href}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6"/></svg>${text}</a>`;
  const PH = BO.PHONE, ago = ts => BO.ymd(new Date(ts)) === BO.ymd(new Date()) ? clock(ts) : `${date(BO.ymd(new Date(ts)))}, ${clock(ts)}`;
  const ui = { route: '', qr: false, day: '', month: '', owner: BO.DEMO, tries: 0, lockTill: 0, code: '', pl: ['', ''], by: '', from: '#/', open: {}, rates: false };

  /* ---------- messages, undo, questions ---------- */
  let toastT = 0, lastUndo = null;
  function toast(text, undo) {
    clearTimeout(toastT); lastUndo = undo || null; const el = $('#toast');
    el.innerHTML = `<span>${esc(text)}</span>${undo ? '<button data-a="undo">Undo</button>' : ''}`; el.classList.add('on');
    toastT = setTimeout(() => { el.classList.remove('on'); lastUndo = null; }, undo ? 9000 : 4000);
  }
  const did = (r, text) => { render(); if (text) toast(text, r.undo); else { lastUndo = null; $('#toast').classList.remove('on'); } return r.out; };
  function ask({ title, body = '', ok = 'OK', danger, cancel = 'Cancel', extra = '', onOpen, check }) {
    return new Promise(done => {
      const d = $('#dlg');
      d.innerHTML = `<form method="dialog" novalidate><h2>${esc(title)}</h2>${body}<p class="err" role="alert"></p><div class="row"><button class="btn ${danger ? 'bad' : 'main'}" value="ok">${esc(ok)}</button>${cancel ? `<button type="button" class="btn" data-x="">${esc(cancel)}</button>` : ''}${extra}</div></form>`;
      const f = $('form', d), fin = v => { d.onclose = null; d.close(); done(v); };
      f.onsubmit = e => { e.preventDefault(); const v = Object.fromEntries(new FormData(f)); const bad = check?.(v, f); if (bad) { $('.err', d).textContent = bad; return; } fin(v); };
      $$('[data-x]', d).forEach(b => b.onclick = () => fin(b.dataset.x || null));
      d.onclose = () => { if (!d.open) done(null); }; d.showModal(); onOpen?.(f);
      ($('[autofocus]', f) || $('.btn', f)).focus();
    });
  }
  const pinBox = (n, label, len = 4) => `<label class="fl">${label}<input name="${n}" type="password" inputmode="numeric" autocomplete="off" maxlength="${len}" ${n === 'pin' ? 'autofocus' : ''}></label>`;
  function pinCheck(v) {
    if (Date.now() < ui.lockTill) return `Too many tries. Wait ${Math.ceil((ui.lockTill - Date.now()) / 1000)} seconds.`;
    if (BO.pinOk(v)) { ui.tries = 0; return ''; }
    if (++ui.tries >= 5) { ui.tries = 0; ui.lockTill = Date.now() + 30000; }
    return 'That PIN is not right.';
  }
  const ownerOk = async why => BO.DEMO || ui.owner || !BO.S.set.pin || !!await ask({ title: 'Owner PIN', body: `<p>${esc(why)}</p>${pinBox('pin', 'PIN')}`, check: v => pinCheck(v.pin) });

  /* a part that stays closed until somebody needs it */
  const more = (id, title, val, body) => `<details class="more" id="${id}" ${ui.open[id] ? 'open' : ''}><summary><span>${title}</span>${val ? `<small>${val}</small>` : ''}</summary><div class="mb">${body}</div></details>`;

  /* ---------- two players, and who won ---------- */
  const score = (L, i) => BO.wins(L.frames).get(BO.tag(L.p, i)) || 0, wonText = f => BO.wonBy(f) ? `${BO.wonBy(f)} won` : '', pick = (f, k) => BO.tag(f.p, k) + (f.w === k ? ' won' : '');
  const versus = L => { const p = BO.roster(L), [a, b] = p; if (!p.some(Boolean)) return esc(L.name); if (p.length > 2) return p.map((_, i) => `<span>${esc(BO.tag(p, i))}${BO.wins(L.frames).size ? ` <b>${BO.wins(L.frames).get(BO.tag(p, i)) || 0}</b>` : ''}${i < p.length - 1 ? ',' : ''}</span>`).join(' '); return BO.wins(L.frames).size ? `${esc(BO.tag(L.p, 0))} <b>${score(L, 0)}–${score(L, 1)}</b> ${esc(BO.tag(L.p, 1))}` : a && b ? `${esc(a)} v ${esc(b)}` : esc(a || b); };
  const wbtn = (t, i, k) => { const f = BO.S.live[t].frames[i]; return `<button id="win${t}-${i}-${k}" data-a="win" data-t="${t}" data-i="${i}" data-w="${k}" aria-pressed="${f.w === k}">${esc(pick(f, k))}</button>`; };
  const who = (t, i) => `<div class="won" role="group" aria-label="Who won frame ${i + 1}?">${BO.S.live[t].frames[i].p.map((_, k) => wbtn(t, i, k)).join('')}</div>`;
  const tally = frames => [...BO.wins(frames)].map(([n, w]) => `${n} won ${w}`).join(', ');
  const plInput = (i, t, v) => `<label><span class="vh">Name of player ${i + 1}</span><input id="pl${i}" value="${esc(v)}" placeholder="Player ${i + 1} name" maxlength="24" autocomplete="off" ${t ? `data-c="player" data-t="${t}" data-i="${i}"` : ''}></label>`;
  /* two players stand on both sides of the score; three or more each get a line with their own number */
  const addBtn = (t, p) => p.length < 8 ? `<button class="lnk addp" data-a="addpl" data-t="${t}">Add a player</button>` : '';
  function players(t, L) {
    const p = L ? L.p : ui.pl, many = p.length > 2, inp = i => plInput(i, L ? t : 0, p[i]), won = i => `<b>${score(L, i)}</b>`;
    return `<div class="pls ${many ? 'many' : ''} ${L ? '' : 'free'}">${many ? p.map((n, i) => `<div>${inp(i)}${L ? won(i) : ''}<button class="x" data-a="rmpl" data-t="${t}" data-i="${i}" aria-label="Remove ${esc(BO.tag(p, i))}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15"/></svg></button></div>`).join('') : `${inp(0)}${L ? `<p class="score" role="group" aria-label="Frames won">${won(0)}<i>–</i>${won(1)}</p>` : '<i>v</i>'}${inp(1)}`}</div>${L ? '' : addBtn(t, p)}`;
  }
  const sameName = p => { const a = p.filter(Boolean).map(n => n.toLowerCase()); return new Set(a).size < a.length; };
  /* A tap that leaves a name box must still land on its button, so the page is drawn again only after that tap. */
  let press = 0; addEventListener('pointerdown', () => { press = Date.now(); }, true); addEventListener('click', () => setTimeout(() => { press = 0; }));
  function settle(fn) { if (!press || Date.now() - press > 1500) { fn(); return; } let done = false; const go = () => { if (!done) { done = true; removeEventListener('click', late); fn(); } }, late = () => setTimeout(go); addEventListener('click', late); setTimeout(go, 600); }

  /* ---------- who had what ---------- */
  const eaters = L => BO.roster(L).map((_, i, p) => BO.tag(p, i)), byOrder = items => { const k = [...BO.foodBy(items).keys()]; return [...items].sort((a, b) => k.indexOf(a.by || '') - k.indexOf(b.by || '')); };
  const foodText = items => items.some(i => i.by) ? `Food and snacks: ${[...BO.foodBy(items)].map(([n, v]) => `${n || 'whole table'} ${rs(v)}`).join(', ')}` : '';

  /* ---------- tables ---------- */
  function card(t) {
    const L = BO.S.live[t], f = BO.running(L), x = BO.totals(t), n = L?.frames.length || 0, vs = L && (versus(L) || (PH ? '' : '<u>Add names</u>')), last = L?.frames[n - 1];
    const top = `<a class="tap" href="#/t/${t}" aria-label="Open table ${t}"></a><div class="baulk">${ball(t)}</div>`;
    if (!L) return `<section class="tb off">${top}<div class="in"><h2>Table ${t}</h2><p class="st">Free</p><p class="sub">${rateText(t)}</p></div>${PH ? '' : `<div class="act"><button class="btn line" id="go${t}" data-a="start" data-t="${t}">Start frame</button></div>`}</section>`;
    if (f) return `<section class="tb lit">${top}<div class="in"><h2>Table ${t}</h2><p class="vs">${vs}</p><p class="clk" data-clk="${f.s}">${run(BO.now() - f.s)}</p><p class="sub">Frame ${n}, <i>from </i>${clock(f.s)}</p></div><div class="act"><p class="amt" data-sum="${t}">${rs(x.sum)}</p>${PH ? '' : `<a class="btn line" href="#/t/${t}/food">Food</a><button class="btn main" id="go${t}" data-a="end" data-t="${t}">End frame</button>`}</div></section>`;
    return `<section class="tb rest">${top}<div class="in"><h2>Table ${t}</h2><p class="vs">${vs}</p>${n && !PH && !BO.wonBy(last) ? `<p class="wq">Who won frame ${n}?</p>${who(t, n - 1)}` : `<p class="st">${n ? `Frame ${n} ended` : 'No frame yet'}</p><p class="sub">${n ? `${esc(wonText(last)) || many(n, 'frame')}, ${dur(x.mins)}` : ''}</p>`}</div><div class="act"><p class="amt">${rs(x.sum)}</p>${PH ? '' : `<button class="btn line" data-a="start" data-t="${t}">Frame ${n + 1}</button><a class="btn main" href="#/t/${t}/bill">Bill</a>`}</div></section>`;
  }
  function vTables() {
    const d = BO.day(BO.today()), live = BO.TABLES.filter(t => BO.S.live[t]), r = BO.S.set.rate;
    const same = new Set(BO.TABLES.map(rateText)).size === 1;
    return `${BO.S.set.rateOk || BO.DEMO || PH ? '' : `<div class="note"><p>The rate is only a sample: ${same ? rateText(1) : 'different for each table'}. Put in your own rate before the first real bill.</p><a class="btn" href="#/owner/settings">Set the rate</a></div>`}
    <div class="hall">${BO.TABLES.map(card).join('')}
    <section class="day"><h2>Today</h2><p class="big">${rs(d.total)}</p><dl><div><dt>Cash</dt><dd>${rs(d.cash)}</dd></div><div><dt>UPI</dt><dd>${rs(d.upi)}</dd></div><div><dt>Not paid</dt><dd>${rs(d.due)}</dd></div></dl><p class="sub">${many(d.n, 'bill')} made. ${live.length ? `${many(live.length, 'table')} still open.` : 'All tables are free.'}</p></section></div>`;
  }

  /* ---------- one table ---------- */
  function vTable(t) {
    const L = BO.S.live[t], f = BO.running(L), n = L?.frames.length || 0, x = BO.totals(t), last = L?.frames[n - 1];
    const head = `<div class="top">${back('#/', 'Tables')}<nav class="hop" aria-label="Go to table">${BO.TABLES.map(k => { const M = BO.S.live[k]; return `<a href="#/t/${k}" class="${k === t ? 'on' : ''}" ${k === t ? 'aria-current="page"' : ''} aria-label="Table ${k}${BO.running(M) ? ', playing' : M ? ', open' : ', free'}">${ball(k)}<i class="${BO.running(M) ? 'play' : M ? 'open' : ''}"></i></a>`; }).join('')}</nav></div>`;
    if (!L) return `${head}<h1>Table ${t}</h1><div class="felt off"><p class="ft">This table is free</p><p class="sub">${rateText(t)}</p>${PH ? '' : `${players(t)}<div class="row"><button class="btn main xl" id="startbig" data-a="start" data-t="${t}">Start frame 1</button></div><p class="sub">You can write the names later too.</p>`}</div>`;
    if (PH) return `${head}<div class="cols"><div><h1>Table ${t}</h1>${versus(L) ? `<p class="vs big2">${versus(L)}</p>` : ''}${f ? `<div class="felt gap"><p class="ft">Frame ${n}</p><p class="clk huge" data-clk="${f.s}">${run(BO.now() - f.s)}</p><p class="fa"><b data-famt="${t}">${rs(BO.amt(f, t))}</b> for this frame</p><p class="sub">Started ${clock(f.s)}, ${rateText(t)}</p></div>` : `<div class="felt rest gap"><p class="ft">${n ? `Frame ${n} ended at ${clock(last.e)}` : 'No frame is running'}</p><p class="fa">${n ? `<b>${rs(last.amt)}</b> for ${dur(BO.mins(last))}${wonText(last) ? `. ${esc(wonText(last))}` : ''}` : ''}</p></div>`}</div><div><h2 class="first">Bill so far</h2><table class="grid"><tbody>${L.frames.map((r, i) => `<tr><td>Frame ${i + 1}, ${clock(r.s)} to ${r.e ? clock(r.e) : 'now'}${r.e && wonText(r) ? `<small>${esc(wonText(r))}</small>` : ''}</td><td ${r.e ? '' : `data-famt="${t}"`}>${rs(BO.amt(r, t))}</td></tr>`).join('')}${L.items.map(i => `<tr><td>${esc(i.n)}, ${i.q} × ${rs(i.p)}${i.by ? `<small>${esc(i.by)}</small>` : ''}</td><td>${rs(i.p * i.q)}</td></tr>`).join('')}</tbody><tfoot><tr><th>Total</th><td data-sum="${t}">${rs(x.sum)}</td></tr></tfoot></table></div></div>`;
    const panel = f ? `<div class="felt"><p class="ft">Frame ${n}</p><div class="now"><p class="clk huge" data-clk="${f.s}">${run(BO.now() - f.s)}</p><b data-famt="${t}">${rs(BO.amt(f, t))}</b></div><button class="btn main xl full" id="endf" data-a="end" data-t="${t}">End frame</button></div>`
      : `<div class="felt rest"><p class="ft">${n ? `Frame ${n} ended` : 'No frame is running'}</p>${n ? `<p class="fa"><b>${rs(last.amt)}</b> for ${dur(BO.mins(last))}</p><p class="wq">Who won?</p>${who(t, n - 1)}` : ''}<button class="btn main xl full" id="endf" data-a="start" data-t="${t}">Start frame ${n + 1}</button></div>`;
    const frames = L.frames.map((r, i) => `<li><button class="ln" data-a="fix" data-t="${t}" data-i="${i}"><span>Frame ${i + 1}<small>${clock(r.s)} to ${r.e ? clock(r.e) : 'now'}, <span data-fmin="${r.e ? '' : t}">${dur(BO.mins(r))}</span>${wonText(r) ? `<br>${esc(wonText(r))}` : ''}</small></span><b ${r.e ? '' : `data-famt="${t}"`}>${rs(BO.amt(r, t))}</b></button></li>`).join('');
    const food = byOrder(L.items).map(i => `<li><button class="ln" data-a="fixitem" data-t="${t}" data-id="${i.id}"><span>${esc(i.n)}${i.q > 1 ? ` × ${i.q}` : ''}<small>${esc(i.by || 'Whole table')}</small></span><b>${rs(i.p * i.q)}</b></button></li>`).join('');
    return `${head}<div class="cols"><div><div class="hd tight"><h1>Table ${t}</h1>${addBtn(t, L.p)}</div>${players(t, L)}${panel}</div>
      <div><h2 class="first">Bill so far</h2><ul class="lns">${frames}${food}</ul><p class="lt"><span>Total</span><b data-sum="${t}">${rs(x.sum)}</b></p><p class="hint">Something wrong? Tap that line to correct it.</p>
      <button class="lnk dim" data-a="cancel" data-t="${t}">Cancel this table without a bill</button></div></div>
      <div class="bar"><a class="btn line" id="food" href="#/t/${t}/food">Add food</a><button class="btn main" id="bill" data-a="bill" data-t="${t}">Bill <span data-sum="${t}">${rs(x.sum)}</span></button></div>`;
  }

  /* ---------- food: pick who ordered, then every tap on an item adds one ---------- */
  function vFood(t) {
    const L = BO.S.live[t]; if (PH || !L) { location.replace(`#/t/${t}`); return ''; }
    const names = eaters(L), sums = BO.foodBy(L.items); if (!names.includes(ui.by)) ui.by = '';
    const got = n => BO.sum(L.items.filter(i => i.n === n && (i.by || '') === ui.by), i => i.q);
    const tiles = food => BO.S.set.items.map((i, j) => { if (!!i.g !== food) return ''; const q = got(i.n); return `<div class="tl ${q ? 'on' : ''}"><button data-a="add" data-t="${t}" data-i="${j}">${esc(i.n)}<small>${i.p ? rs(i.p) : 'Add price'}</small></button>${q ? `<p><button data-a="less1" data-t="${t}" data-i="${j}" aria-label="One less ${esc(i.n)}">−</button><b>${q}</b></p>` : ''}</div>`; }).join('');
    return `<div class="top">${back(ui.from, ui.from === '#/' ? 'Tables' : `Table ${t}`)}</div><h1>Food for table ${t}</h1>
      <div class="forbar"><p>Who ordered?</p><div class="by" role="group" aria-label="Who ordered?">${['', ...names].map((n, i) => `<button id="by${i}" data-a="by" data-i="${i}" aria-pressed="${ui.by === n}">${esc(n || 'Whole table')}${sums.get(n) ? ` <small>${rs(sums.get(n))}</small>` : ''}</button>`).join('')}</div></div>
      <h2>Snacks</h2><div class="tiles">${tiles(false)}<div class="tl"><button data-a="add" data-t="${t}" data-i="-1">Something else<small>Type it in</small></button></div></div>${tiles(true) ? `<h2>Food menu</h2><div class="tiles">${tiles(true)}</div>` : ''}
      <div class="bar"><p><small>${esc(ui.by || 'Whole table')}</small><b>${rs(sums.get(ui.by) || 0)}</b></p><a class="btn main" id="done" href="${ui.from}">Done</a></div>`;
  }
  async function addFood(t, j) {
    let { n, p } = BO.S.set.items[j] || {};
    if (!p) { const v = await ask({ title: n ? `Price of ${n}?` : 'What did they take?', ok: 'Add', body: `${n ? '' : '<label class="fl">Name<input name="n" maxlength="40" autocomplete="off" autofocus></label>'}<label class="fl">Price<span class="rs"><input name="p" type="number" inputmode="numeric" min="0" step="1" ${n ? 'autofocus' : ''}></span></label>${n ? '<p class="hint">It is remembered for next time.</p>' : ''}`, check: v => !n && !v.n.trim() ? 'Write what it is.' : v.p === '' || Number.isNaN(int(v.p)) ? 'Write the price.' : '' }); if (!v || !BO.S.live[t]) return; n ||= v.n.trim(); p = int(v.p); }
    did(BO.addItem(t, n, p, 1, ui.by));
  }
  async function fixItem(t, id) {
    const it = BO.S.live[t].items.find(i => i.id === id), names = [...new Set(['', ...eaters(BO.S.live[t]), it.by || ''])];
    const v = await ask({ title: it.n, ok: 'Save', extra: '<button type="button" class="lnk dim" data-x="del">Remove from the bill</button>', body: `<div class="two"><label class="fl">How many<input name="q" type="number" inputmode="numeric" min="1" max="99" step="1" value="${it.q}" autofocus></label><label class="fl">Price of one<span class="rs"><input name="p" type="number" inputmode="numeric" min="0" step="1" value="${it.p}"></span></label></div><label class="fl">Who ordered?<select name="by">${names.map(n => `<option value="${esc(n)}" ${n === (it.by || '') ? 'selected' : ''}>${esc(n || 'Whole table')}</option>`).join('')}</select></label>`, check: v => !(int(v.q) > 0) ? 'How many? Write 1 or more.' : v.p === '' || Number.isNaN(int(v.p)) ? 'Write the price.' : '' });
    if (!v || !BO.S.live[t]) return;
    did(BO.act(s => { const L = s.live[t]; if (v === 'del') L.items = L.items.filter(i => i.id !== id); else { const x = L.items.find(i => i.id === id); x.q = Math.min(99, int(v.q)); x.p = int(v.p); if (v.by) x.by = v.by; else delete x.by; } }), v === 'del' ? `${it.n} removed` : `${it.n} changed`);
  }

  /* ---------- the bill ---------- */
  const PAY = { cash: 'Paid by cash', upi: 'Paid by UPI', due: 'Not paid yet' };
  const paidText = b => b.pay === 'due' && b.paidAt ? 'Paid' : b.paidAt || b.pay === 'due' ? PAY[b.pay] : 'Not paid yet';
  function slip(b, open) {
    const s = BO.S.set;
    return `<article class="slip" id="slip"><header><h2>${esc(s.name)}</h2><p>${esc([s.place, s.phone].filter(Boolean).join(', '))}</p></header>
      <p class="meta"><span>Bill ${b.no}</span><span>Table ${b.t}</span><span>${date(BO.ymd(new Date(b.at)))}</span></p>${b.name ? `<p class="meta"><span id="slipname">${esc(b.name)}</span></p>` : '<p class="meta"><span id="slipname"></span></p>'}
      <table><tbody>${b.frames.map((f, i) => `<tr><td>Frame ${i + 1}<small>${clock(f.s)} to ${clock(f.e)}, ${dur(f.mins)}${wonText(f) ? `<br>${esc(wonText(f))}` : ''}</small></td><td>${rs(f.amt)}</td></tr>`).join('')}${byOrder(b.items).map(i => `<tr><td>${esc(i.n)}<small>${i.q} × ${rs(i.p)}${i.by ? `, ${esc(i.by)}` : ''}</small></td><td>${rs(i.p * i.q)}</td></tr>`).join('')}</tbody>
      <tfoot><tr class="less" ${b.less ? '' : 'hidden'}><td>Less</td><td id="slipless">−${rs(b.less)}</td></tr><tr class="sum"><td>Total</td><td id="sliptotal">${rs(b.total)}</td></tr></tfoot></table>
      ${tally(b.frames) ? `<p class="tally">${esc(tally(b.frames))}</p>` : ''}${foodText(b.items) ? `<p class="tally fd">${esc(foodText(b.items))}</p>` : ''}<p class="end">${open ? 'Thank you for playing' : `${paidText(b)}. Thank you for playing`}</p></article>`;
  }
  function draft(t) {
    const L = BO.S.live[t], x = BO.totals(t), less = Math.min(L.less || 0, x.sum);
    return { no: BO.billNo(t), t, name: BO.nameOf(L), phone: L.phone, at: Date.now(), frames: L.frames.map(f => ({ ...f, mins: BO.mins(f) })), items: L.items, time: x.time, snack: x.snack, less, total: x.sum - less, pay: '', paidAt: 0 };
  }
  const share = '<div class="row"><button type="button" class="btn" data-a="print">Print</button><button type="button" class="btn" data-a="wa">Send on WhatsApp</button></div>';
  function vBill(t) {
    const L = BO.S.live[t]; if (PH || !L || BO.running(L)) { location.replace(`#/t/${t}`); return ''; }
    const b = draft(t), n = L.frames.length, ask = n && !BO.wonBy(L.frames[n - 1]) ? `<p class="wq">Who won frame ${n}?</p>${who(t, n - 1)}` : '';
    return `<div class="top">${back(`#/t/${t}`, `Table ${t}`)}</div><div class="cols billv"><div>${slip(b, true)}</div><div class="pane"><h1>Bill for table ${t}</h1><p class="big" id="bigtotal">${rs(b.total)}</p>${ask}<p class="wq">How did they pay?</p>
      <div class="pays"><button class="btn main xl" data-a="pay" data-t="${t}" data-by="cash">Cash</button><button class="btn main xl" data-a="pay" data-t="${t}" data-by="upi">UPI</button><button class="btn xl" data-a="pay" data-t="${t}" data-by="due">Pay later</button></div>
      ${more('mbill', 'Discount, name or mobile', '', `<label class="fl">Less (discount)<span class="rs"><input value="${L.less || ''}" type="number" inputmode="numeric" min="0" step="1" data-c="less" data-t="${t}" id="bless"></span></label><label class="fl">Name on the bill<input value="${esc(b.name)}" maxlength="120" autocomplete="off" data-c="name" data-t="${t}" id="bname"></label><label class="fl">Mobile for WhatsApp<input value="${esc(L.phone)}" type="tel" inputmode="tel" maxlength="14" autocomplete="off" data-c="phone" data-t="${t}" id="bphone"></label>`)}</div></div>`;
  }
  function vSaved(no) {
    const b = BO.bill(no); if (!b) return `<div class="top">${back('#/bills', 'Bills')}</div><p class="hint">Bill ${no} is not here. It may have been deleted.</p>`;
    return `<div class="top">${back('#/bills', 'Bills')}</div><div class="cols billv"><div>${slip(b)}</div><div class="pane"><h1>Bill ${b.no}</h1><p class="big">${rs(b.total)}</p><p>${BO.isDue(b) ? `Not paid yet${b.name ? ` by ${esc(b.name)}` : ''}.` : `${paidText(b)}, ${date(BO.ymd(new Date(b.paidAt)))} at ${clock(b.paidAt)}.`}</p>
      ${BO.isDue(b) && !PH ? `<div class="row"><button class="btn main" data-a="paid" data-no="${no}" data-by="cash">Paid by cash</button><button class="btn main" data-a="paid" data-no="${no}" data-by="upi">Paid by UPI</button></div>` : ''}${BO.isDue(b) && !PH ? '' : '<a class="btn main xl full" href="#/">Back to tables</a>'}${share}${PH ? '' : `<button class="lnk dim" data-a="delbill" data-no="${no}">Delete this bill</button>`}</div></div>`;
  }
  function waText(b) {
    const s = BO.S.set;
    return [`*${s.name}*${s.place ? ', ' + s.place : ''}`, `Bill ${b.no}, Table ${b.t}, ${date(BO.ymd(new Date(b.at)))}`, '', ...b.frames.map((f, i) => `Frame ${i + 1}: ${clock(f.s)} to ${clock(f.e)}, ${dur(f.mins)}, ₹${num(f.amt)}${wonText(f) ? `, ${wonText(f)}` : ''}`), ...byOrder(b.items).map(i => `${i.n}${i.by ? ` (${i.by})` : ''}: ${i.q} × ₹${num(i.p)} = ₹${num(i.p * i.q)}`), ...(b.less ? [`Less: ₹${num(b.less)}`] : []), '', ...[tally(b.frames), foodText(b.items)].filter(Boolean), `*Total: ₹${num(b.total)}*`, 'Thank you for playing'].join('\n');
  }

  /* ---------- bills of a day ---------- */
  const billRow = (b, showDay) => `<li><a class="bl" href="#/bill/${b.no}">${ball(b.t, 's')}<span class="n">Bill ${b.no}${b.name ? `, ${esc(b.name)}` : ''}<small>${showDay ? date(BO.dayOf(b.at)) + ', ' : ''}${clock(b.at)}, ${b.frames.length ? many(b.frames.length, 'frame') : 'no frames'}${b.items.length ? ' and snacks' : ''}</small></span><span class="tag ${BO.isDue(b) ? 'due' : ''}">${BO.isDue(b) ? 'Not paid' : b.pay === 'upi' ? 'UPI' : 'Cash'}</span><b>${rs(b.total)}</b></a></li>`;
  function vBills() {
    const now = BO.today(), k = ui.day || now, d = BO.day(k), due = BO.list().filter(BO.isDue);
    return `<div class="hd"><h1>Bills</h1><div class="pick"><button data-a="day" data-d="-1" aria-label="Day before">‹</button><label><span class="vh">Day</span><input type="date" value="${k}" max="${now}" data-c="day"></label><button data-a="day" data-d="1" aria-label="Day after" ${k >= now ? 'disabled' : ''}>›</button></div></div>
      <div class="cols"><div><dl class="stats"><div><dt>${k === now ? 'Sales today' : 'Sales'}</dt><dd>${rs(d.total)}</dd></div><div><dt>Cash</dt><dd>${rs(d.cash)}</dd></div><div><dt>UPI</dt><dd>${rs(d.upi)}</dd></div><div><dt>Not paid</dt><dd>${rs(d.due)}</dd></div></dl>
      ${d.bills.length ? `<ul class="bls">${d.bills.map(b => billRow(b)).join('')}</ul>` : `<p class="hint">No bills on ${date(k)}. A bill comes here when you close a table.</p>`}
      ${d.old.length ? `<h2>Older bills paid this day</h2><ul class="bls">${d.old.map(b => billRow(b, 1)).join('')}</ul>` : ''}${BO.S.set.dayEnd ? `<p class="hint">Bills made before ${BO.S.set.dayEnd} AM count in the evening before.</p>` : ''}</div>
      <div><h2 class="first">Money to collect: ${rs(BO.sum(due, b => b.total))}</h2>${due.length ? `<ul class="bls">${due.map(b => billRow(b, 1)).join('')}</ul>` : '<p class="hint">Nobody owes you anything.</p>'}</div></div>`;
  }

  /* ---------- owner ---------- */
  function vJoin(k) {
    if (Link.info().role === 'main') return `<div class="lock"><h1>This is the counter</h1><p>Open this link on the owner's phone instead.</p><a class="btn" href="#/">Back to tables</a></div>`;
    return `<div class="lock"><h1>Owner's phone</h1>${k ? `<p>Connect this phone to the counter. You will see the tables, bills and profit here, and you can enter expenses.</p>${!PH && BO.list().length ? `<p class="hint">This device has ${many(BO.list().length, 'bill')} of its own. They stay saved, but are hidden while it is the owner's phone.</p>` : ''}<button class="btn main xl" data-a="join" data-k="${esc(k)}">Connect this phone</button><p class="hint">On an iPhone, add this page to the Home Screen first, open it from there, and paste the link: Owner, then "This is the owner's phone".</p>` : `<p>On the counter, open Owner, then Settings, then Owner's phone. Scan the code with this phone's camera, or paste the link here.</p><form data-f="join" novalidate><label class="fl">Link from the counter<input name="k" autocomplete="off" autocapitalize="off" spellcheck="false" id="jk"></label><p class="err" role="alert"></p><button class="btn main xl">Connect this phone</button></form>`}</div>`;
  }
  const wait = () => `<div class="lock" id="wait"><h1>Waiting for the counter</h1><p>Open the system on the counter device and keep it on the internet. Everything appears here by itself, usually within a few seconds.</p><button class="lnk dim" data-a="leave">Disconnect this phone</button></div>`;
  function status() {
    const i = Link.info(), el = $('#link'); if (i.role !== 'phone') { el.hidden = true; return; } el.hidden = false; el.className = i.live ? 'on' : '';
    el.innerHTML = i.bye ? `<span>The counter has disconnected this phone. What you see is from ${i.seen ? ago(i.seen) : 'before'}.</span>` : i.live ? `<span>Live from the counter${i.gaps ? '. Older bills are still coming in' : ''}${i.wait ? '. Sending your expenses' : ''}</span>` : `<span>${i.up ? 'The counter is off or not on the internet' : 'This phone is not connected right now'}${i.seen ? `. Showing ${ago(i.seen)}` : ''}${i.gaps ? '. Some bills will come when it is on again' : ''}${i.wait ? '. Your new expenses reach it then too' : ''}</span>`;
  }
  function vPhone() {
    const i = Link.info();
    if (PH) return `<h2 class="first">This phone</h2><p>${i.live ? 'Connected to the counter.' : 'Not hearing from the counter right now.'} Tables, bills and rates are changed on the counter. Expenses can be entered on both.</p><div class="row"><button class="btn" data-a="leave">Disconnect this phone</button></div>`;
    const far = !Link.can || !location.protocol.startsWith('https');
    if (i.role !== 'main') return `<p class="hint">See the tables, sales and profit on your own phone while the staff use this device. You can enter expenses from there too.</p>${far ? '<p class="hint">This works from the online address of the system, not from this copy.</p>' : ''}<div class="row"><button class="btn main" data-a="link" ${Link.can ? '' : 'disabled'}>Connect a phone</button></div>`;
    return `<p id="lstate">${phones(i)}</p>${ui.qr ? `<div class="qrbox">${QR.qrSVG(Link.url(), 230, { label: 'Code that connects the owner\'s phone' })}<p>Scan this with your phone's camera and open the link. Anyone who scans it can see the sales, so do not share it or leave it on the screen.</p></div><div class="row"><button class="btn" data-a="copylink">Copy the link</button><button class="btn" data-a="qr">Hide the code</button></div>` : `<div class="row"><button class="btn main" data-a="qr">Show the code</button></div>`}<div class="row"><button class="lnk dim" data-a="cut">Disconnect all phones</button></div>`;
  }
  const phones = i => i.phones.length ? `${many(i.phones.length, 'phone')} connected, last opened ${ago(Math.max(...i.phones))}.${i.up ? '' : ' This device is not on the internet right now.'}` : i.up ? 'Ready. No phone has connected yet.' : 'Connecting to the internet.';
  function vLock() {
    if (PH && !BO.S.set.pin) return wait();
    if (!BO.S.set.pin) return `<div class="lock"><h1>Owner page</h1><p>Sales, expenses and profit for the month. Choose a 4-digit PIN so only you can open it.</p><form data-f="newpin" novalidate>${pinBox('pin', 'New PIN')}${pinBox('pin2', 'Same PIN again')}<p class="err" role="alert"></p><button class="btn main xl">Save PIN and open</button></form>${Link.can ? '<a class="lnk dim" href="#/join">This is the owner\'s phone, not the counter</a>' : ''}</div>`;
    return `<div class="lock"><h1>Owner page</h1><p>Enter ${PH ? 'the PIN from the counter' : 'your PIN'} to see sales, expenses and profit.</p><form data-f="unlock" novalidate>${pinBox('pin', 'PIN')}<p class="err" role="alert"></p><button class="btn main xl">Open</button></form><button class="lnk dim" data-a="forgot">Forgot the PIN?</button></div>`;
  }
  const ownerHead = on => `<div class="hd own"><nav class="tabs"><a href="#/owner" class="${on === 'm' ? 'on' : ''}">Month</a><a href="#/owner/settings" class="${on === 's' ? 'on' : ''}">Settings</a></nav>${BO.DEMO ? '' : '<button class="btn" data-a="lock">Lock</button>'}</div>${ui.code ? `<div class="note"><p>Your PIN is saved. If you ever forget it, this code opens the page: <b class="code">${ui.code}</b> Write it down now. It is shown only once.</p><button class="btn" data-a="codeok">I wrote it down</button></div>` : ''}`;
  function chart(m) {
    const W = Math.max(620, Math.min(1300, $('#app').clientWidth - (innerWidth > 640 ? 56 : 28))), H = 240, l = 52, b = 24, top = 22, iw = W - l - 4, ih = H - b - top, max = Math.max(...m.days.map(d => d.sales));
    if (!max) return '<p class="hint">The chart starts with the first bill of the month.</p>';
    const step = [100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000, 1e6].find(s => max / s <= 4) || max, hi = Math.ceil(max / step) * step, slot = iw / m.days.length, w = Math.min(24, slot - 4), y = v => top + ih - v / hi * ih, best = m.days.findIndex(d => d.sales === max);
    const bar = (d, i) => { const x = l + i * slot + (slot - w) / 2, h = Math.max(1, top + ih - y(d.sales)), r = Math.min(4, h, w / 2); return `<g class="col" data-tip="${esc(`${date(d.d)}|${rs(d.sales)}|${many(d.n, 'bill')}`)}"><rect class="hit" x="${l + i * slot}" y="${top}" width="${slot}" height="${ih}"/>${d.sales ? `<path d="M${x} ${top + ih}v${-(h - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>` : ''}</g>`; };
    return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sales for each day of ${monthName(m.k)}. Best day ${date(m.days[best].d)}, ${rs(max)}.">${Array.from({ length: Math.round(hi / step) + 1 }, (_, i) => i * step).map(v => `<line x1="${l}" x2="${W - 4}" y1="${y(v)}" y2="${y(v)}"/><text x="${l - 8}" y="${y(v) + 4}" text-anchor="end">${v.toLocaleString('en-IN')}</text>`).join('')}${m.days.map(bar).join('')}${m.days.map((d, i) => i === 0 || (i + 1) % 5 === 0 ? `<text x="${l + i * slot + slot / 2}" y="${H - 6}" text-anchor="middle">${i + 1}</text>` : '').join('')}<text class="cap" x="${Math.min(W - 30, Math.max(l + 24, l + best * slot + slot / 2))}" y="${y(max) - 7}" text-anchor="middle">${rs(max)}</text></svg><div class="tip" hidden></div></div>
      <details><summary>See every day as a list</summary><table class="grid"><thead><tr><th>Day</th><th>Bills</th><th>Sales</th><th>Expenses</th></tr></thead><tbody>${m.days.filter(d => d.sales || d.spent).map(d => `<tr><td>${date(d.d)}</td><td>${d.n}</td><td>${rs(d.sales)}</td><td>${rs(d.spent)}</td></tr>`).join('')}</tbody></table></details>`;
  }
  function vMonth() {
    const now = BO.today().slice(0, 7), k = ui.month || now, m = BO.month(k), prev = BO.month(BO.shiftMonth(k, -1)), cur = k === now, live = BO.TABLES.filter(t => BO.S.live[t]).length;
    const tmax = Math.max(1, ...m.tables.map(t => t.time)), cats = [...new Set(m.exp.map(e => e.cat))].map(c => ({ c, l: m.exp.filter(e => e.cat === c).sort((a, b) => a.d < b.d ? -1 : 1) })).sort((a, b) => BO.sum(b.l, e => e.amt) - BO.sum(a.l, e => e.amt));
    const word = m.profit < 0 ? 'Loss' : 'Profit', days = (Date.now() - BO.S.backupAt) / 864e5;
    return `${ownerHead('m')}<p class="ponly">${esc([BO.S.set.name, BO.S.set.place].filter(Boolean).join(', '))}</p><div class="hd"><h1>${monthName(k)}</h1><div class="pick"><button data-a="month" data-d="-1" aria-label="Month before">‹</button><button data-a="month" data-d="1" aria-label="Month after" ${cur ? 'disabled' : ''}>›</button></div></div>
      <div class="eq"><div><p>Sales</p><b>${rs(m.total)}</b></div><i>−</i><div><p>Expenses</p><b>${rs(m.spent)}</b></div><i>=</i><div class="res ${m.profit < 0 ? 'loss' : ''}"><p>${word}${cur ? ' so far' : ''}</p><b>${rs(m.profit)}</b></div></div>
      <p class="hint">${m.due ? `${rs(m.due)} is not paid yet. ` : ''}${prev.n || prev.spent ? `${monthName(prev.k)}: ${prev.profit < 0 ? 'loss' : 'profit'} ${rs(Math.abs(prev.profit))}.` : ''}</p>
      <div class="xp"><h2 class="first"><span class="noprint">Add an expense</span><span class="ponly">Expenses</span></h2><form class="exp noprint" data-f="exp" novalidate><label class="fl">For<select name="cat" id="xcat">${BO.CATS.map(c => `<option ${c === ui.cat ? 'selected' : ''}>${c}</option>`).join('')}</select></label><label class="fl">Amount<span class="rs"><input name="amt" id="xamt" type="number" inputmode="numeric" min="1" step="1"></span></label>${more('mexp', 'Other date, or a note', '', `<label class="fl">Date<input name="d" id="xd" type="date" value="${cur ? BO.ymd(new Date()) : `${k}-${p2(BO.daysIn(k))}`}" min="${k}-01" max="${k}-${p2(BO.daysIn(k))}"></label><label class="fl">Note<input name="note" id="xnote" maxlength="60" autocomplete="off" placeholder="Paid to, or what for"></label>`)}<p class="err" role="alert"></p><button class="btn main">Add expense</button></form>
        ${cats.length ? `<table class="grid ex">${cats.map(({ c, l }) => l.length === 1 ? `<tbody><tr class="ch one"><th>${esc(c)}<small>${dt(l[0].d, { day: 'numeric', month: 'short' })}${l[0].note ? `, ${esc(l[0].note)}` : ''}</small></th><td>${rs(l[0].amt)}</td><td class="noprint"><button class="lnk dim" data-a="delexp" data-id="${l[0].id}" aria-label="Remove ${esc(c)} ${rs(l[0].amt)}">Remove</button></td></tr></tbody>` : `<tbody><tr class="ch"><th>${esc(c)}</th><td>${rs(BO.sum(l, e => e.amt))}</td><td></td></tr>${l.map(e => `<tr><td>${dt(e.d, { day: 'numeric', month: 'short' })}${e.note ? `, ${esc(e.note)}` : ''}</td><td>${rs(e.amt)}</td><td class="noprint"><button class="lnk dim" data-a="delexp" data-id="${e.id}" aria-label="Remove ${esc(c)} ${rs(e.amt)}">Remove</button></td></tr>`).join('')}</tbody>`).join('')}<tfoot><tr><th>All expenses</th><td>${rs(m.spent)}</td><td></td></tr></tfoot></table>` : `<p class="hint">No expenses for ${monthName(k)} yet. Add rent, electricity, salaries and the stock you bought.</p>`}</div>
      ${more('mall', 'More details', '', `<div class="cols own2"><div><h2 class="first">Where sales came from</h2><table class="grid"><tbody><tr><td>Table time</td><td>${rs(m.time)}</td></tr><tr><td>Snacks and other</td><td>${rs(m.snack)}</td></tr>${m.less ? `<tr><td>Less (discounts)</td><td>−${rs(m.less)}</td></tr>` : ''}</tbody><tfoot><tr><th>Sales, ${many(m.n, 'bill')}</th><td>${rs(m.total)}</td></tr></tfoot></table>${m.old ? `<p class="hint">${rs(m.old)} also came in this month from older bills.</p>` : ''}${cur && live ? `<p class="hint">${many(live, 'open table')} will count when the bill is closed.</p>` : ''}
        <h2>How it was paid</h2><table class="grid"><tbody><tr><td>Cash</td><td>${rs(m.cash)}</td></tr><tr><td>UPI</td><td>${rs(m.upi)}</td></tr><tr><td>Not paid yet</td><td>${rs(m.due)}</td></tr></tbody></table></div>
        <div><h2 class="first">Table time by table</h2><ul class="tbars">${m.tables.map(t => `<li>${ball(t.t, 's')}<span class="track"><i style="width:${(t.time / tmax * 100).toFixed(1)}%"></i></span><b>${rs(t.time)}</b><small>${many(t.frames, 'frame')}, ${dur(t.mins)}</small></li>`).join('')}</ul></div></div>
      <h2>Sales day by day</h2>${chart(m)}
      ${m.log.length ? `<h2>Cancelled tables and deleted bills</h2><table class="grid"><tbody>${m.log.map(l => `<tr><td>${date(BO.dayOf(l.t))}, ${clock(l.t)}. ${esc(l.text)}</td><td>${rs(l.amt)}</td></tr>`).join('')}</tbody></table>` : ''}
      <div class="row noprint foot"><button class="btn" data-a="csv">Download for Excel</button><button class="btn" data-a="print">Print this page</button></div>`)}
      ${days > 7 && !PH && !BO.DEMO && BO.list().length ? `<div class="note noprint keep"><p>${BO.S.backupAt ? `Last backup: ${date(BO.ymd(new Date(BO.S.backupAt)))}.` : 'No backup saved yet.'} Save one every week, so no bill is ever lost.</p><button class="btn" data-a="backup">Save a backup</button></div>` : ''}`;
  }
  function vSettings() {
    if (PH) return `${ownerHead('s')}<h1>Settings</h1><div class="cols"><div>${vPhone()}</div><div><h2 class="first">Rates now</h2><table class="grid"><tbody>${BO.TABLES.map(t => `<tr><td>Table ${t}</td><td>${rateText(t)}</td></tr>`).join('')}</tbody></table></div></div>`;
    const s = BO.S.set, time = perTime(), same = new Set(BO.TABLES.map(rateText)).size === 1;
    const allRates = `<fieldset class="seg"><legend>How do you charge?</legend><label><input type="radio" name="mode" value="time" data-c="mode" ${time ? 'checked' : ''}><span>By time</span></label><label><input type="radio" name="mode" value="frame" data-c="mode" ${time ? '' : 'checked'}><span>Fixed per frame</span></label></fieldset>
      <ul class="rates">${BO.TABLES.map(t => `<li>${ball(t, 's')}<span class="n">Table ${t}</span><label class="rs"><span class="vh">Rate for table ${t}</span><input type="number" inputmode="${time ? 'decimal' : 'numeric'}" min="0" step="${time ? .5 : 1}" value="${time ? +(s.rate[t].h / 60).toFixed(2) : s.rate[t].f}" data-c="rate" data-t="${t}" id="rate${t}"></label><small id="per${t}">${time ? `a minute, ${rs(s.rate[t].h)} an hour` : 'a frame'}</small></li>`).join('')}</ul><div class="row"><button class="btn" data-a="samerate">Same price for all tables</button>${s.rateOk ? '' : '<button class="btn main" data-a="rateok">These rates are right</button>'}</div><p class="hint">A new rate counts for frames that end from now on. Old bills do not change.</p>`;
    const rates = time && same && !ui.rates ? `<label class="fl half">Price for one minute<span class="rs"><input type="number" inputmode="decimal" min="0" step=".5" value="${+(s.rate[1].h / 60).toFixed(2)}" data-c="rateall" id="rateall"></span></label><p class="hint">For all five tables. Old bills do not change.</p><button class="lnk dim" data-a="rates">Different tables, or a fixed price per frame</button>` : allRates;
    return `${ownerHead('s')}<h1>Settings</h1><div class="sets">
      ${more('srate', 'Table price', same ? rateText(1) : 'different for each table', rates)}
      ${more('sfood', 'Food and prices', many(s.items.length, 'item'), `${[['Snacks', false], ['Food menu', true]].map(([h, food]) => `<h2>${h}</h2><ul class="rates">${s.items.map((i, j) => !!i.g !== food ? '' : `<li><span class="n">${esc(i.n)}</span><label class="rs"><span class="vh">Price of ${esc(i.n)}</span><input type="number" inputmode="numeric" min="0" step="1" value="${i.p || ''}" data-c="ip" data-i="${j}"></label><button class="lnk dim" data-a="delitem" data-i="${j}" aria-label="Remove ${esc(i.n)}">Remove</button></li>`).join('')}</ul>`).join('')}<form class="add" data-f="item" novalidate><label class="fl">New item<input name="n" maxlength="40" autocomplete="off"></label><label class="fl">Price<span class="rs"><input name="p" type="number" inputmode="numeric" min="0"></span></label><label class="fl">Goes under<select name="g"><option value="">Snacks</option><option value="food">Food menu</option></select></label><button class="btn">Add item</button></form>`)}
      ${BO.DEMO ? '' : more('sphone', "Owner's phone", Link.info().role === 'main' ? 'connected' : 'not connected', vPhone())}
      ${more('sbill', 'Name and phone on the bill', esc(s.name), `<label class="fl">Club name<input value="${esc(s.name)}" maxlength="50" data-c="set" data-k="name"></label><div class="two"><label class="fl">Place<input value="${esc(s.place)}" maxlength="60" data-c="set" data-k="place"></label><label class="fl">Club phone<input value="${esc(s.phone)}" type="tel" maxlength="20" data-c="set" data-k="phone"></label></div>`)}
      ${more('sday', 'When your day ends', s.dayEnd ? `${s.dayEnd} AM` : '12 midnight', `<label class="fl half"><span class="vh">Day ends at</span><select data-c="dayend">${[0, 1, 2, 3, 4, 5, 6].map(h => `<option value="${h}" ${h === s.dayEnd ? 'selected' : ''}>${h ? h + ' AM' : '12 midnight'}</option>`).join('')}</select></label><p class="hint">Bills made after midnight and before this time count in the evening before.</p>`)}
      ${more('spin', 'Owner PIN', '', `<div class="row"><button class="btn" data-a="newpin" ${BO.DEMO ? 'disabled' : ''}>Change PIN</button></div>`)}
      ${more('sback', 'Backup', BO.S.backupAt ? `last on ${date(BO.ymd(new Date(BO.S.backupAt)))}` : 'none yet', `<p class="hint">${Link.info().role ? 'The counter and your phone each hold a copy. ' : 'All bills live only on this device. '}Save a backup every week and send it to yourself.</p><div class="row"><button class="btn" data-a="backup">Save a backup</button><button class="btn" data-a="restore">Open a backup</button><input type="file" id="file" accept=".json,application/json" hidden></div>`)}
      ${more('swipe', 'Erase all and start clean', '', `<p class="hint">Removes every bill, expense and open table. Rates, snacks and the food menu stay. Use it once after practising.</p><div class="row"><button class="btn bad" data-a="wipe">Erase all bills</button></div>`)}</div>`;
  }
  const perMin = h => `₹${(h / 60).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

  /* ---------- drawing ---------- */
  const fkey = e => e.id || [e.form?.dataset.f, e.name, e.dataset.c, e.dataset.t, e.dataset.id, e.dataset.i, e.dataset.k].join('/');
  function render(keep) {
    const r = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean), t = Number(r[1]), key = r.join('/'), same = key === ui.route;
    if (!same) { ui.pl = ['', '']; ui.by = ''; ui.open = {}; ui.rates = false; if (r[2] === 'food') ui.from = ui.route ? `#/t/${t}` : '#/'; ui.route = key; if (r[0] !== 'owner' && !BO.DEMO) { ui.owner = false; ui.code = ''; } if (r[0] !== 'bills' && r[0] !== 'bill') ui.day = ''; }
    const id = document.activeElement?.id, y = scrollY, app = $('#app'), at = document.activeElement, atKey = keep === true && app.contains(at) && at.matches('input,select') ? fkey(at) : '';
    const typed = keep === true && same ? $$('input:not([type=radio]):not([type=file]),select', app).filter(e => e === at || (e.form?.dataset.f && e.value !== (e.tagName === 'SELECT' ? ([...e.options].find(o => o.defaultSelected) || e.options[0])?.value : e.defaultValue))).map(e => [fkey(e), e.value]) : [];
    const okT = r[0] === 't' && BO.TABLES.includes(t), page = r[0] === 'bills' || r[0] === 'bill' ? 'bills' : r[0] === 'owner' ? 'owner' : 'tables';
    app.innerHTML = PH && !Link.info().seen && r[0] !== 'join' ? wait() : r[0] === 'join' ? vJoin(r[1]) : okT ? (r[2] === 'bill' ? vBill(t) : r[2] === 'food' ? vFood(t) : vTable(t)) : r[0] === 'bills' ? vBills() : r[0] === 'bill' ? vSaved(t) : r[0] === 'owner' ? (!ui.owner ? vLock() : r[1] === 'settings' ? vSettings() : vMonth()) : vTables();
    document.body.dataset.page = okT ? (r[2] ? r[2] : BO.S.live[t] ? 'table' : 'free') : r[0] === 'bill' ? 'bill' : page;
    $$('#nav a').forEach(a => a.dataset.p === page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    status(); document.title = `${okT ? `Table ${t}` : { tables: 'Tables', bills: 'Bills', owner: 'Owner' }[page]} | ${BO.S.set.name}`;
    for (const [k, v] of typed) { const e = $$('input,select', app).find(e => fkey(e) === k); if (e) e.value = v; }
    if (atKey) $$('input,select', app).find(e => fkey(e) === atKey)?.focus({ preventScroll: true });
    if (same) { scrollTo(0, y); if (id) document.getElementById(id)?.focus({ preventScroll: true }); } else scrollTo(0, 0);
  }
  function tick() {
    const now = BO.now();
    $$('[data-clk]').forEach(e => { e.textContent = run(now - e.dataset.clk); });
    const put = (q, f) => $$(q).forEach(e => { const v = f(Number(Object.values(e.dataset)[0])); if (e.textContent !== v) e.textContent = v; });
    put('[data-sum]', t => rs(BO.totals(t, now).sum)); put('[data-time]', t => rs(BO.totals(t, now).time));
    put('[data-famt]', t => { const f = BO.running(BO.S.live[t]); return f ? rs(BO.amt(f, t, now)) : ''; });
    $$('[data-fmin]').forEach(e => { const f = e.dataset.fmin && BO.running(BO.S.live[e.dataset.fmin]); if (f) e.textContent = dur(BO.mins(f, now)); });
    if (newer && restful()) location.reload();
  }

  /* ---------- correcting a frame ---------- */
  const hm = ts => { const d = new Date(ts); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  /* A typed time means the closest such time to the one it replaces, so it also works across midnight. */
  function near(ts, v) { if (!/^\d\d:\d\d/.test(v)) return NaN; if (v.slice(0, 5) === hm(ts)) return ts; const [h, m] = v.split(':').map(Number); return [-1, 0, 1].map(k => { const d = new Date(ts); d.setDate(d.getDate() + k); d.setHours(h, m, 0, 0); return d.getTime(); }).sort((a, b) => Math.abs(a - ts) - Math.abs(b - ts))[0]; }
  async function fix(t, i) {
    const L = BO.S.live[t], f = L.frames[i], M = x => Math.floor(x / BO.MIN), pv = L.frames[i - 1], nx = L.frames[i + 1];
    const read = v => ({ s: near(f.s, v.s), e: f.e ? near(f.e, v.e) : 0 });
    const v = await ask({
      title: `Frame ${i + 1}`, ok: 'Save', extra: `<button type="button" class="lnk dim" data-x="del">Remove this frame</button>`,
      body: `<div class="two"><label class="fl">Started<input type="time" name="s" value="${hm(f.s)}" autofocus></label>${f.e ? `<label class="fl">Ended<input type="time" name="e" value="${hm(f.e)}"></label>` : ''}</div>${f.e ? `<label class="fl">Amount<span class="rs"><input type="number" name="a" inputmode="numeric" min="0" step="1" value="${f.amt}"></span></label><p class="hint" id="calc"></p><label class="fl">Winner<select name="w"><option value="">Not marked</option>${f.p.map((_, k) => `<option value="${k}" ${f.w === k ? 'selected' : ''}>${esc(BO.tag(f.p, k))}</option>`).join('')}</select></label>` : ''}`,
      onOpen: fm => { if (!f.e) return; let own = f.own; const show = () => { const x = read(Object.fromEntries(new FormData(fm))); if (!(x.e >= x.s)) return; const m = BO.mins(x), a = BO.price(f.mode, f.rate, m); if (!own) fm.a.value = a; $('#calc').textContent = `${dur(m)}. ${f.mode === 'time' ? `${perMin(f.rate)} a minute makes ${rs(a)}` : `${rs(a)} a frame`}.`; }; fm.a.oninput = () => { own = true; }; fm.s.oninput = fm.e.oninput = show; show(); },
      check: x => { const r = read(x), now = Date.now(); if (Number.isNaN(r.s) || Number.isNaN(r.e)) return 'Fill in the time.'; if (r.s > now || r.e > now) return 'That time has not come yet.'; if (f.e && r.e < r.s) return 'The end is before the start.'; if (pv && M(r.s) < M(pv.e)) return `Frame ${i} ended at ${clock(pv.e)}. Start this one after that.`; if (nx && M(r.e) > M(nx.s)) return `Frame ${i + 2} started at ${clock(nx.s)}. End this one before that.`; if (f.e && (x.a === '' || Number.isNaN(int(x.a)))) return 'Write the amount.'; return ''; },
    });
    if (!v) return;
    if (v === 'del') return did(BO.act(s => { s.live[t].frames.splice(i, 1); }), `Frame ${i + 1} removed`);
    const r = read(v);
    did(BO.act(s => { const g = s.live[t].frames[i]; g.s = r.s; if (g.e) { g.e = r.e; g.amt = int(v.a); g.own = g.amt !== BO.price(g.mode, g.rate, BO.mins(g)); if (v.w === '') delete g.w; else g.w = Number(v.w); } if (i === 0) s.live[t].opened = r.s; }), `Frame ${i + 1} changed`);
  }

  /* ---------- files ---------- */
  function file(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  function csv() {
    const m = BO.month(ui.month || BO.today().slice(0, 7)), q = v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s) && typeof v !== 'number') s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const rows = [[BO.S.set.name, monthName(m.k)], [], ['Sales', m.total], ['Expenses', m.spent], [m.profit < 0 ? 'Loss' : 'Profit', m.profit], [], ['Table time', m.time], ['Snacks and other', m.snack], ['Discounts', -m.less], ['Cash', m.cash], ['UPI', m.upi], ['Not paid yet', m.due], [],
      ['EXPENSES'], ['Date', 'For', 'Note', 'Amount'], ...[...m.exp].sort((a, b) => a.d < b.d ? -1 : 1).map(e => [e.d, e.cat, e.note, e.amt]), [],
      ['BILLS'], ['Date', 'Time', 'Bill', 'Table', 'Customer', 'Frames', 'Minutes', 'Table time', 'Snacks', 'Snack details', 'Less', 'Total', 'Payment'], ...[...m.bills].reverse().map(b => [BO.dayOf(b.at), clock(b.at), b.no, b.t, b.name, b.frames.length, BO.sum(b.frames, f => f.mins), b.time, b.snack, b.items.map(i => `${i.n} x${i.q}${i.by ? ` (${i.by})` : ''}`).join('; '), b.less, b.total, BO.isDue(b) ? 'Not paid' : b.pay === 'upi' ? 'UPI' : 'Cash'])];
    file(`break-out-${m.k}.csv`, '\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n'), 'text/csv');
  }
  const backup = () => { BO.act(s => { s.backupAt = Date.now(); }); file(`break-out-backup-${BO.ymd(new Date())}.json`, JSON.stringify(BO.backup()), 'application/json'); };

  /* ---------- what the buttons do ---------- */
  const shownBill = () => { const r = ui.route.split('/'); return r[0] === 't' ? draft(Number(r[1])) : BO.bill(Number(r[1])); };
  const A = {
    link: async () => { await Link.make(); ui.qr = true; render(); }, qr: () => { ui.qr = !ui.qr; render(); },
    copylink: async () => { try { await navigator.clipboard.writeText(Link.url()); toast('Link copied. Send it only to your own phone'); } catch (e) { await ask({ title: 'Copy this link', body: `<input readonly value="${esc(Link.url())}" autofocus>`, ok: 'Done', cancel: '' }); } },
    cut: async () => { if (!await ask({ title: 'Disconnect all phones?', body: '<p>They stop getting news from this counter. To connect again, scan a new code.</p>', ok: 'Disconnect', danger: 1 })) return; await Link.cut(); ui.qr = false; render(); toast('All phones are disconnected'); },
    join: d => { if (!KEY.test(d.k)) { toast('This link is not complete. Scan the code again'); return; } Link.join(d.k); },
    leave: async () => { if (await ask({ title: 'Disconnect this phone?', body: '<p>The copy on this phone is removed. Nothing changes on the counter.</p>', ok: 'Disconnect', danger: 1 })) Link.leave(); },
    undo: () => { const u = lastUndo; if (!u) return; BO.undo(u); $('#toast').classList.remove('on'); lastUndo = null; const r = ui.route.split('/'); if (r[0] === 'bill' && !BO.bill(Number(r[1]))) { const L = BO.TABLES.find(t => BO.S.live[t]?.no === Number(r[1])); location.hash = L ? `#/t/${L}` : '#/bills'; } else render(); },
    start: d => { const t = Number(d.t), n = (BO.S.live[t]?.frames.length || 0) + 1, p = $('.pls.free') ? ui.pl.map(x => x.trim()).filter((x, i) => x || i < 2) : ['', '']; if (sameName(p)) { toast('Both names are the same. Add a letter to one of them'); return; } did(BO.start(t, p), `Table ${t}: frame ${n} started`); },
    end: d => { const t = Number(d.t), n = BO.S.live[t].frames.length; did(BO.end(t), `Table ${t}: frame ${n} ended at ${clock(Date.now())}`); },
    addpl: d => { const t = Number(d.t), L = BO.S.live[t], p = L ? L.p : ui.pl; let i = p.findIndex((n, k) => k > 1 && !n); if (i < 0) { i = p.length; if (L) BO.addPlace(t); else ui.pl.push(''); render(); } $('#pl' + i).focus(); },
    rmpl: d => { const t = Number(d.t), i = Number(d.i), L = BO.S.live[t]; if (!L) { ui.pl.splice(i, 1); render(); return; } const n = L.p[i]; did(BO.dropPlace(t, i), n ? `${n} has left table ${t}` : ''); },
    win: d => { const t = Number(d.t), i = Number(d.i), w = Number(d.w), f = BO.S.live[t].frames[i], off = f.w === w; did(BO.setWin(t, i, off ? null : w), off ? `Frame ${i + 1} has no winner now` : `${BO.tag(f.p, w)} won frame ${i + 1}`); },
    fix: d => fix(Number(d.t), Number(d.i)), fixitem: d => fixItem(Number(d.t), Number(d.id)), rates: () => { ui.rates = true; render(); },
    bill: d => { const t = Number(d.t), r = BO.running(BO.S.live[t]) ? BO.end(t) : null; location.hash = `#/t/${t}/bill`; if (r) toast('Frame ended for the bill', r.undo); },
    cancel: async d => {
      const t = Number(d.t), x = BO.totals(t); if (!await ask({ title: `Cancel table ${t}?`, body: `<p>${x.sum ? `${rs(x.sum)} will not be billed. ` : ''}The table becomes free. The owner page shows that it was cancelled.</p>`, ok: 'Cancel the table', cancel: 'Keep playing', danger: 1 })) return;
      const r = BO.act(s => { const L = s.live[t]; s.log.push({ t: Date.now(), text: `Table ${t} cancelled without a bill${BO.nameOf(L) ? ` (${BO.nameOf(L)})` : ''}`, amt: x.sum }); delete s.live[t]; }); location.hash = '#/'; toast(`Table ${t} is free`, r.undo);
    },
    add: d => addFood(Number(d.t), Number(d.i)),
    less1: d => { const t = Number(d.t), n = BO.S.set.items[Number(d.i)].n; did(BO.act(s => { const L = s.live[t], x = L.items.findLast(i => i.n === n && (i.by || '') === ui.by); if (x && --x.q < 1) L.items.splice(L.items.indexOf(x), 1); })); },
    by: d => { ui.by = ['', ...eaters(BO.S.live[ui.route.split('/')[1]])][Number(d.i)] || ''; render(); },
    pay: async d => {
      const t = Number(d.t), L = BO.S.live[t]; if (!L) return;
      if (d.by === 'due' && !BO.nameOf(L)) { const v = await ask({ title: 'Who will pay later?', ok: 'Save', body: '<label class="fl">Name<input name="n" maxlength="60" autocomplete="off" autofocus></label>', check: v => v.n.trim() ? '' : 'Write the name, so you know who has to pay.' }); if (!v || !BO.S.live[t]) return; quiet(s => { s.live[t].name = v.n.trim(); }); }
      const r = BO.closeBill(t, d.by); location.replace(`#/bill/${r.out.no}`); toast(`Bill saved. Table ${t} is free`, r.undo);
    },
    print: () => print(),
    wa: () => { const b = shownBill(), n = (b.phone || '').replace(/\D/g, '').replace(/^0+/, '').replace(/^91(?=\d{10}$)/, ''); open(`https://wa.me/${n.length === 10 ? '91' + n : ''}?text=${encodeURIComponent(waText(b))}`, '_blank', 'noopener'); },
    paid: d => did(BO.act(() => { const b = structuredClone(BO.bill(Number(d.no))); b.pay = d.by; b.paidAt = Date.now(); BO.putBill(b); }), `Bill ${d.no} paid`),
    delbill: async d => {
      const no = Number(d.no), b = BO.bill(no); if (!await ownerOk('Only the owner can delete a bill.')) return;
      if (!await ask({ title: `Delete bill ${no}?`, body: `<p>${rs(b.total)} goes out of the sales. The owner page keeps a note of it.</p>`, ok: 'Delete the bill', danger: 1 })) return;
      const r = BO.act(s => { BO.delBill(no); s.log.push({ t: Date.now(), text: `Bill ${no} deleted, table ${b.t}${b.name ? `, ${b.name}` : ''}`, amt: b.total }); }); location.hash = '#/bills'; toast(`Bill ${no} deleted`, r.undo);
    },
    day: d => { const k = BO.shiftDay(ui.day || BO.today(), Number(d.d)); if (k <= BO.today()) { ui.day = k; render(); } },
    month: d => { const k = BO.shiftMonth(ui.month || BO.today().slice(0, 7), Number(d.d)); if (k <= BO.today().slice(0, 7)) { ui.month = k; render(); } },
    lock: () => { ui.owner = false; ui.code = ''; location.hash = '#/'; },
    codeok: () => { ui.code = ''; render(); },
    forgot: async () => { const v = await ask({ title: 'Open with your code', body: `<p>Type the 6-digit code you wrote down when you made the PIN. ${PH ? '' : ' You will then choose a new PIN.'}</p><label class="fl">Code<input name="c" inputmode="numeric" maxlength="6" autocomplete="off" autofocus></label>`, ok: 'Check', check: v => Date.now() < ui.lockTill ? pinCheck('') : BO.recOk(v.c.trim()) ? '' : (pinCheck(''), 'That code is not right.') }); if (!v) return; if (PH) ui.owner = true; else BO.act(s => { s.set.pin = ''; }); render(); },
    newpin: async () => { const v = await ask({ title: 'Change PIN', body: pinBox('pin', 'New PIN') + pinBox('pin2', 'Same PIN again'), ok: 'Save', check: pinRule }); if (v) { ui.code = BO.setPin(v.pin); render(); scrollTo(0, 0); } },
    delexp: d => { const e = BO.S.exp.find(x => x.id === d.id); did(BO.delExp(e.id), `${e.cat} ${rs(e.amt)} removed`); },
    samerate: () => did(BO.act(s => { for (const t of BO.TABLES) s.set.rate[t] = { ...s.set.rate[1] }; s.set.rateOk = true; ui.rates = false; }), 'All tables have the same price'),
    rateok: () => did(BO.act(s => { s.set.rateOk = true; }), 'Rates saved'),
    delitem: d => { const i = BO.S.set.items[Number(d.i)]; did(BO.act(s => { s.set.items.splice(Number(d.i), 1); }), `${i.n} removed`); },
    csv, backup: () => { backup(); render(); toast('Backup saved in your downloads'); },
    restore: () => $('#file').click(),
    wipe: async () => { if (!await ask({ title: 'Erase all bills?', body: `<p>${many(BO.list().length, 'bill')}, ${many(BO.exp.length, 'expense')} and every open table will be gone. This cannot be undone. A backup file is saved first.</p>`, ok: 'Erase all bills', danger: 1 })) return; if (BO.list().length || BO.exp.length) backup(); const s = BO.fresh(); s.set = structuredClone(BO.S.set); await BO.replace(s, []); render(); toast('All bills are erased. Bill numbers start from 1'); },
  };
  const KEY = /^[\w-]{24}$/, pinRule = v => !/^\d{4}$/.test(v.pin) ? 'Use 4 numbers.' : v.pin !== v.pin2 ? 'The two PINs are different.' : '';
  const F = {
    join: v => { const k = v.k.trim().split('/').pop(); if (!KEY.test(k)) return 'This is not the whole link. Copy it again on the counter.'; Link.join(k); },
    newpin: v => { const bad = pinRule(v); if (bad) return bad; ui.owner = true; ui.code = BO.setPin(v.pin); render(); },
    unlock: v => { const bad = pinCheck(v.pin); if (bad) { $('[name=pin]').value = ''; return bad; } ui.owner = true; render(); },
    exp: v => { const a = int(v.amt); if (!a) return 'Write the amount.'; if (!/^\d{4}-\d\d-\d\d$/.test(v.d)) return 'Choose the date.'; ui.cat = v.cat; did(BO.addExp({ d: v.d, cat: v.cat, amt: a, note: v.note.trim() }), `${v.cat} ${rs(a)} added`); if (!v.d.startsWith(ui.month || BO.today().slice(0, 7))) toast(`Added to ${monthName(v.d.slice(0, 7))}`); $('#xamt').focus({ preventScroll: true }); },
    item: v => { const n = v.n.trim(), p = v.p === '' ? 0 : int(v.p); if (!n) { toast('Write the item name'); return; } if (BO.S.set.items.some(i => i.n.toLowerCase() === n.toLowerCase())) { toast(`${n} is already there`); return; } did(BO.act(s => { s.set.items.push({ n, p: p || 0, ...(v.g && { g: v.g }) }); }), `${n} added`); },
  };
  const quiet = fn => { BO.act(fn); lastUndo = null; $('#toast').classList.remove('on'); };
  const C = {
    name: e => { quiet(s => { s.live[e.dataset.t].name = e.value.trim(); }); e.value = $('#slipname').textContent = BO.nameOf(BO.S.live[e.dataset.t]); },
    player: async e => {
      const t = Number(e.dataset.t), i = Number(e.dataset.i), L = BO.S.live[t], v = e.value.trim(), old = L.p[i], n = old && v ? L.frames.filter(f => f.e && f.p.includes(old)).length : 0; e.value = v; if (v === old) return;
      if (sameName(L.p.map((x, k) => k === i ? v : x))) { e.value = old; toast('Both names are the same. Add a letter to one of them'); return; }
      const was = old || `Player ${i + 1}`, ate = old && v && L.items.some(x => x.by === old); let fix = !old; if (n || ate) { const a = await ask({ title: `Is ${v} a new player?`, body: `<p>${esc(old)} has ${[n ? `played ${many(n, 'frame')}` : '', ate ? 'food on this bill' : ''].filter(Boolean).join(' and has ')}.</p>`, ok: 'Yes, new player', cancel: '', extra: '<button type="button" class="btn" data-x="fix">No, only correct the name</button>' }); if (!a || !BO.S.live[t]) { render(); return; } fix = a === 'fix'; }
      if (ui.by === was && fix) ui.by = v; BO.setPlayer(t, i, v, fix); lastUndo = null; $('#toast').classList.remove('on'); n || ate ? render() : settle(() => render(true));
    },
    phone: e => quiet(s => { s.live[e.dataset.t].phone = e.value.trim(); }),
    less: e => { const t = Number(e.dataset.t); quiet(s => { s.live[t].less = int(e.value) || 0; }); const b = draft(t); if (b.less !== (int(e.value) || 0)) e.value = b.less || ''; $('.less').hidden = !b.less; $('#slipless').textContent = '−' + rs(b.less); $('#sliptotal').textContent = $('#bigtotal').textContent = rs(b.total); },
    day: e => { if (e.value && e.value <= BO.today()) ui.day = e.value; render(); },
    mode: e => did(BO.act(s => { s.set.mode = e.value; }), e.value === 'time' ? 'Charging by time' : 'Charging per frame'),
    rateall: e => { const v = int(e.value * 60); if (!v) { render(); toast('Write a price above 0'); return; } BO.act(s => { for (const t of BO.TABLES) s.set.rate[t].h = v; s.set.rateOk = true; }); render(); toast(`All tables: ${rateText(1)}`); },
    rate: e => { const v = int(e.value * (perTime() ? 60 : 1)), t = e.dataset.t; if (!v) { render(); toast('Write a rate above 0'); return; } BO.act(s => { s.set.rate[t][s.set.mode === 'time' ? 'h' : 'f'] = v; s.set.rateOk = true; }); if (perTime()) $('#per' + t).textContent = `a minute, ${rs(v)} an hour`; toast(`Table ${t}: ${rateText(t)}`); },
    ip: e => { BO.act(s => { s.set.items[Number(e.dataset.i)].p = int(e.value) || 0; }); toast('Price saved'); },
    set: e => { BO.act(s => { s.set[e.dataset.k] = e.value.trim() || (e.dataset.k === 'name' ? s.set.name : ''); }); head(); toast('Saved'); },
    dayend: e => did(BO.act(s => { s.set.dayEnd = Number(e.value); }), 'Saved'),
  };
  /* A nervous double tap must not end two frames, or hit the button that has just taken the place of the first one. */
  let lastTap = { k: '', at: 0, hold: 0 };
  document.addEventListener('click', e => { if (e.isTrusted && Date.now() < lastTap.hold && !e.target.closest('#toast')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const d = b.dataset, k = d.a + (d.t || '') + (d.i || ''), now = Date.now();
    if (!['add', 'less1', 'day', 'month'].includes(d.a) && lastTap.k === k && now - lastTap.at < 600) return;
    lastTap = { k, at: now, hold: ['start', 'end', 'bill', 'win', 'pay'].includes(d.a) ? now + 500 : 0 }; A[d.a]?.(d);
  });
  document.addEventListener('submit', e => { const f = e.target.closest('[data-f]'); if (!f) return; e.preventDefault(); const bad = F[f.dataset.f](Object.fromEntries(new FormData(f)), f), el = $('.err', f); if (el && document.contains(f)) el.textContent = bad || ''; });
  document.addEventListener('change', async e => {
    const el = e.target;
    if (el.id === 'file') {
      const f = el.files[0]; el.value = ''; if (!f) return; let d = null; try { d = JSON.parse(await f.text()); } catch (x) { /* handled below */ }
      if (!BO.valid(d)) { await ask({ title: 'This is not a Break Out backup', body: '<p>Choose the file named break-out-backup with a date.</p>', cancel: '' }); return; }
      if (await ask({ title: 'Open this backup?', body: `<p>It is from ${date(BO.ymd(new Date(d.at)))} and has ${many(d.bills.length, 'bill')}. Everything on this device now is replaced by it.</p>`, ok: 'Replace with the backup', danger: 1 })) { await BO.replace(d.core, d.bills); head(); render(); toast('Backup opened'); }
      return;
    }
    C[el.dataset.c]?.(el);
  });
  document.addEventListener('input', e => { if (e.target.matches('.pls.free input')) ui.pl[Number(e.target.id.slice(2))] = e.target.value; if (e.target.dataset.c === 'less') C.less(e.target); });
  document.addEventListener('toggle', e => { if (e.target.id) ui.open[e.target.id] = e.target.open; }, true);
  let shut = []; addEventListener('beforeprint', () => { shut = $$('details:not([open])'); shut.forEach(e => { e.open = true; }); }); addEventListener('afterprint', () => { shut.forEach(e => { e.open = false; }); });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input[data-c]')) { e.preventDefault(); e.target.blur(); } });
  document.addEventListener('pointerover', tip); document.addEventListener('pointerdown', tip);
  function tip(e) {
    const c = e.target.closest?.('.col'), box = $('.tip'); if (!box) return; if (!c) { box.hidden = true; return; }
    const [a, b, n] = c.dataset.tip.split('|'), r = $('.hit', c).getBoundingClientRect(), w = box.parentElement.getBoundingClientRect(); box.innerHTML = `<b>${esc(b)}</b>${esc(a)}, ${esc(n)}`; box.hidden = false;
    box.style.left = `${Math.min(w.width - box.offsetWidth, Math.max(0, r.left - w.left + r.width / 2 - box.offsetWidth / 2))}px`;
  }
  addEventListener('hashchange', () => render()); document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  function head() { $('#club').textContent = BO.S.set.name; $('#place').textContent = BO.S.set.place; }

  /* A page that has been open for days takes a new version by itself, but only while nobody is in the middle of something. */
  let newer = false;
  const restful = () => !$('#dlg').open && !press && (!ui.owner || BO.DEMO) && !$('#toast').classList.contains('on') && !ui.pl.some(Boolean) && !/\/(food|bill)$/.test(ui.route) && !document.activeElement?.matches('input,select');
  function watch() {
    if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return; const sw = navigator.serviceWorker; let had = !!sw.controller;
    sw.addEventListener('controllerchange', () => { if (had) newer = true; had = true; });
    sw.register('sw.js').then(r => { if (!r) return; const look = () => { if (!document.hidden) r.update().catch(() => {}); }; document.addEventListener('visibilitychange', look); setInterval(look, 600000); }).catch(() => {});
  }

  /* ---------- start ---------- */
  (async () => {
    try { const had = await BO.load(); if (BO.DEMO && (!had || BO.S.set.dv !== 3)) await window.demoFill(BO); }
    catch (e) { console.error(e); $('#app').innerHTML = '<div class="lock"><h1>This browser cannot save bills</h1><p>Open this page in normal Chrome or Edge, not in a private window.</p></div>'; return; }
    BO.on(w => { if (w === 'saved') return; if (w === 'link') { status(); const e = $('#lstate'), i = Link.info(); if (e && i.role === 'main') e.textContent = phones(i); else if (e) render(true); if (PH && !Link.info().seen !== !!$('#wait')) render(true); return; } if (w === 'other') { head(); if (!$('#dlg').open) render(true); } else toast('Not saved. This device may be full. Save a backup now.'); });
    if (BO.DEMO) { document.body.classList.add('demo'); $$('#nav a').forEach(a => a.href = a.getAttribute('href')); }
    if (PH) document.body.classList.add('phone'); await Link.start().catch(e => console.error(e)); head(); render(); setInterval(tick, 1000); navigator.storage?.persist?.();
    watch();
  })();
})();
