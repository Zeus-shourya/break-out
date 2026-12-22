/* The link between the counter and the owner's phone.
   The counter makes a secret key. Only the QR code (or link) it shows carries that key, in the part after # that is never sent to a server.
   Every message is sealed with it (AES-GCM) before it leaves, so the two public message services in the middle only see scrambled text.
   The services also hold the latest picture for 8 days, so the phone can catch up when the counter is off. That is a help, not a promise:
   both sides compare day by day and ask again for whatever is missing. */
'use strict';
const Link = (() => {
  const RELAY = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'], HOLD = 8 * 86400, SLOTS = 8;
  const LIB = ['https://cdn.jsdelivr.net/npm/mqtt@5.10.4/dist/mqtt.min.js', 'https://unpkg.com/mqtt@5.10.4/dist/mqtt.min.js'], SRI = 'sha384-Bi12oAdYr14AFkifhhBlMiJVpDvueq9uEXPV1B+vtGzvngGIdSIi/k4kDG+YDnyY';
  const te = new TextEncoder(), td = new TextDecoder(), can = !!(window.crypto?.subtle && window.CompressionStream) && !BO.DEMO;
  let L = null, K = null, top = '', conns = [], chain = Promise.resolve(), seen = new Set(), heard = 0, lastTs = 0, release = null, lead = false, pushT = 0, sentX = 0, timers = [], shared = null;
  const bus = 'BroadcastChannel' in window ? new BroadcastChannel('break-out-link') : null;

  /* ---------- sealing ---------- */
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const mac = async (key, label) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', te.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), te.encode(label)));
  const pipe = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer());
  async function seal(o) { const u = await pipe(te.encode(JSON.stringify(o)), new CompressionStream('deflate-raw')), iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, K, u)), out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out; }
  async function unseal(a) { const u = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.slice(0, 12) }, K, a.slice(12))); return JSON.parse(td.decode(await pipe(u, new DecompressionStream('deflate-raw')))); }

  /* ---------- the wire ---------- */
  let lib = null;
  const mqttLib = () => lib ||= new Promise(ok => (function load(i) { const s = document.createElement('script'); s.src = LIB[i % 2]; s.crossOrigin = 'anonymous'; s.integrity = SRI; s.onload = () => ok(window.mqtt); s.onerror = () => { s.remove(); setTimeout(() => load(i + 1), i ? 8000 : 0); }; document.head.append(s); })(0));
  const up = () => conns.some(c => c.up), saveL = () => BO.kv.set('link', L);
  const say = () => { bus?.postMessage(info()); BO.tell('link'); };
  function join(m, url) {
    const l = { up: false, c: m.connect(url, { protocolVersion: 5, clean: true, clientId: 'bo' + BO.uid(), keepalive: 30, reconnectPeriod: 4000, connectTimeout: 10000, resubscribe: false }) }; conns.push(l);
    l.c.on('connect', () => l.c.subscribe(top + '/#', { qos: 1, nl: true, rh: 0 }, err => { if (err) return; l.up = true; say(); chain = chain.then(() => hello(l)).catch(console.error); }));
    l.c.on('message', (t, b, p) => { if (b.length) { const a = new Uint8Array(b); chain = chain.then(() => got(a, p.retain)).catch(console.error); } });
    l.c.on('close', () => { if (l.up) { l.up = false; say(); } }); l.c.on('error', () => {});
  }
  async function pub(topic, o, keep, only) {
    lastTs = Math.max(lastTs + 1, BO.now()); const body = await seal({ i: BO.uid(), f: L.dev, ts: lastTs, ...o });
    for (const l of only ? [only] : conns) if (l.up) l.c.publish(`${top}/${topic}`, body, keep ? { qos: 1, retain: true, properties: { messageExpiryInterval: HOLD } } : { qos: 1 });
  }
  async function got(a, kept) {
    let m; try { m = await unseal(a); } catch (e) { return; }                                  // not ours, or damaged
    if (!L || m.f === L.dev || seen.has(m.i)) return; seen.add(m.i); if (seen.size > 4000) seen = new Set([...seen].slice(-2000));
    await (L.role === 'main' ? atCounter : atPhone)(m, kept);
  }
  const lacks = l => { const t = new Map(l.map(e => [e.id, e.u])); return BO.S.exp.some(e => e.u > BO.S.epoch && !(t.get(e.id) >= e.u)); };
  const sendExp = only => { sentX = Date.now(); return pub('x/' + L.dev, { k: 'x', l: BO.S.exp }, true, only); };

  /* ---------- the counter's side ---------- */
  const slot = d => Math.round(Date.parse(d) / 864e5) % SLOTS;
  const picture = days => { const { exp, ...core } = BO.S; return { k: 'now', core: { ...core, log: core.log.slice(-300) }, days, xh: BO.expHash() }; };
  async function push(only) {
    if (!L || L.role !== 'main' || !up()) return;                                             // what changed meanwhile goes out on the next connection
    const days = BO.digest(), by = BO.byDay(), keys = Object.keys(days).sort(), send = keys.filter((d, i) => days[d] !== L.pd[d] || (only && i >= keys.length - 3)).slice(-SLOTS);
    for (const d of send) await pub('d/' + slot(d), { k: 'day', d, b: by.get(d) }, true, only);
    await pub('now', picture(days), true, only);
    const xh = BO.expHash(); if (xh !== L.px || only) await sendExp(only);
    if (JSON.stringify(days) !== JSON.stringify(L.pd) || xh !== L.px) { L.pd = days; L.px = xh; await saveL(); }
  }
  async function atCounter(m) {
    if (m.k === 'x') { const c = BO.mergeExp(m.l); if (c) BO.tell('other'); else if (lacks(m.l)) await sendExp(); }
    if (m.k === 'hi') { L.phones[m.f] = m.ts; await saveL(); say(); await pub('now', picture(BO.digest()), true); if (m.xh !== BO.expHash()) await sendExp(); }
    if (m.k === 'need') {
      const by = BO.byDay(); let o = {}, n = 0;
      for (const d of m.d) { const b = by.get(d); if (!b) continue; o[d] = b; n += b.length; if (n > 150) { await pub('m', { k: 'days', m: o }); o = {}; n = 0; } }
      if (n) await pub('m', { k: 'days', m: o });
    }
  }

  /* ---------- the phone's side ---------- */
  const missing = () => { if (!L?.days) return []; const h = BO.digest(); return Object.keys(L.days).filter(d => h[d] !== L.days[d]); };
  let gaps = 0;
  const check = () => { gaps = missing().length; if (gaps) setTimeout(() => { chain = chain.then(async () => { const d = missing(); gaps = d.length; if (d.length && up()) await pub('m', { k: 'need', d: d.sort().reverse() }); say(); }).catch(console.error); }, 1500); };
  async function atPhone(m, kept) {
    if (['now', 'beat', 'days'].includes(m.k) && !kept) { heard = Date.now(); BO.setSkew(m.ts - heard); }
    if (m.k === 'bye' && m.ts > L.seen) { L.bye = 1; await saveL(); conns.forEach(l => l.c.end(true)); conns = []; }
    if (m.k === 'now' && m.ts > L.seen) {
      await BO.takeCore(m.core, m.days); L.seen = m.ts; L.days = m.days; L.xh = m.xh; await saveL(); check(); BO.tell('other');
      if (m.xh !== BO.expHash() && Date.now() - sentX > 15000) await sendExp();
    }
    if (m.k === 'day' || m.k === 'days') {
      const h = BO.digest(); let c = 0;
      for (const [d, b] of m.k === 'day' ? [[m.d, m.b]] : Object.entries(m.m)) { const x = BO.dayHash(b); if (x !== h[d] && (x === L.days?.[d] || (m.k === 'day' && m.ts > L.seen))) { await BO.takeDay(d, b); c = 1; } }
      gaps = missing().length; if (c) BO.tell('other');
    }
    if (m.k === 'x') { const c = BO.mergeExp(m.l); if (c) BO.tell('other'); if (lacks(m.l)) await sendExp(); }
    say();
  }

  /* ---------- both ---------- */
  async function hello(l) { if (!L) return; if (L.role === 'main') return push(l); await pub('m', { k: 'hi', xh: BO.expHash() }, false, l); if (L.xh !== BO.expHash() && BO.S.exp.length) await sendExp(l); }
  async function open() {
    K = await crypto.subtle.importKey('raw', await mac(L.key, 'aes'), 'AES-GCM', false, ['encrypt', 'decrypt']); top = 'navera-breakout/' + b64((await mac(L.key, 'room')).slice(0, 15)).replace(/[^a-zA-Z0-9]/g, 'x');
    lastTs = L.seen || 0; if (L.role === 'phone') gaps = missing().length;
    const run = () => new Promise(async done => {                                               // with two windows open, only one of them talks
      if (!L) return done(); lead = true; release = done; const m = await mqttLib(); if (!L || L.bye) return; RELAY.forEach(u => join(m, u));
      timers = [setInterval(() => { if (!up()) return; if (L.role === 'main') pub('m', { k: 'beat' }); else { if (gaps) check(); say(); } }, L.role === 'main' ? 45000 : 20000)];
    });
    navigator.locks ? navigator.locks.request('break-out-link', run).catch(console.error) : run();
  }
  const wake = () => { if (!L || document.hidden) return; conns.forEach(l => { if (!l.up) l.c.reconnect(); }); if (L.role === 'phone' && up()) pub('m', { k: 'hi', xh: BO.expHash() }).catch(() => {}); };
  function close() { timers.forEach(clearInterval); conns.forEach(l => l.c.end()); conns = []; release?.(); release = null; lead = false; }
  const info = () => {
    if (!L) return { role: '' }; const o = !lead && shared ? shared : { up: up(), heard, gaps };
    return { role: L.role, up: o.up, heard: o.heard, gaps: o.gaps, live: o.up && Date.now() - o.heard < 150000, seen: L.seen, bye: !!L.bye, wait: L.role === 'phone' && !!L.xh && L.xh !== BO.expHash(), phones: Object.values(L.phones || {}) };
  };
  if (bus) bus.onmessage = async e => { if (e.data === 'cut') { L = null; close(); shared = null; } else { shared = e.data; if (!lead) L = await BO.kv.get('link') || null; } BO.tell('link'); };
  BO.on(w => { if (w !== 'saved' || !L || !lead) return; clearTimeout(pushT); pushT = setTimeout(() => { chain = chain.then(async () => { if (!L) return; if (L.role === 'main') await push(); else if (up() && L.xh !== BO.expHash() && L.sx !== BO.expHash()) { L.sx = BO.expHash(); await sendExp(); } say(); }).catch(console.error); }, 250); });
  document.addEventListener('visibilitychange', wake); addEventListener('online', wake);

  return {
    can, info,
    get key() { return L?.key || ''; },
    url: () => `${location.origin}${location.pathname}#/join/${L.key}`,
    async start() {
      if (!can) return; L = await BO.kv.get('link') || null; let k = ''; try { k = localStorage.getItem('break-out-join') || ''; localStorage.removeItem('break-out-join'); } catch (e) { /* no storage */ }
      if (BO.PHONE && k && k !== L?.key) { await BO.replace(BO.fresh(), []); BO.S.epoch = 0; await BO.save(); L = { role: 'phone', key: k, dev: BO.uid(), seen: 0 }; await saveL(); }
      if (L) await open();
    },
    async make() { if (L) return; L = { role: 'main', key: b64(crypto.getRandomValues(new Uint8Array(18))), dev: BO.uid(), pd: {}, px: '', phones: {} }; await saveL(); await open(); },
    /* the counter lets go of all phones: the key is thrown away and the stored messages are cleared */
    async cut() {
      if (!L) return; await pub('now', { k: 'bye' }, true); const t = [...Array(SLOTS).keys()].map(i => 'd/' + i).concat([L.dev, ...Object.keys(L.phones)].map(d => 'x/' + d));
      await Promise.all(conns.filter(l => l.up).flatMap(l => t.map(x => new Promise(ok => { setTimeout(ok, 3000); l.c.publish(`${top}/${x}`, '', { qos: 1, retain: true }, ok); }))));
      await BO.kv.set('link', null); L = null; close(); bus?.postMessage('cut'); BO.tell('link');
    },
    join(k) { localStorage.setItem(BO.ROLE, 'phone'); localStorage.setItem('break-out-join', k); location.replace(location.pathname); },
    leave() { L = null; close(); localStorage.removeItem(BO.ROLE); BO.replace(BO.fresh(), []).then(() => BO.kv.set('link', null)).then(() => location.replace(location.pathname)); },
  };
})();
