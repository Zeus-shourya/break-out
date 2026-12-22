/* QR codes: byte mode, level M, versions 1 to 14. Our own code, taken from the Double Black system. */
'use strict';
window.QR = (() => {
  const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24], BL = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9];
  function qr(text) {
    const data = new TextEncoder().encode(text);
    const raw = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; if (v >= 7) r -= 36; } return r; };
    let v = 1; const cap = v => Math.floor(raw(v) / 8) - EC[v] * BL[v];
    while (v < 15 && 4 + (v < 10 ? 8 : 16) + data.length * 8 > cap(v) * 8) v++;
    if (v > 14) throw Error('too long for a QR code');
    const bits = []; const put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push(x >>> i & 1); };
    put(4, 4); put(data.length, v < 10 ? 8 : 16); data.forEach(b => put(b, 8));
    const total = cap(v) * 8; put(0, Math.min(4, total - bits.length)); while (bits.length % 8) bits.push(0);
    for (let p = 0xec; bits.length < total; p ^= 0xec ^ 0x11) put(p, 8);
    const cw = []; for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = z << 1 ^ (z >>> 7) * 0x11d; z ^= (y >>> i & 1) * x; } return z & 255; };
    const gen = Array(EC[v]).fill(0); gen[EC[v] - 1] = 1; let root = 1;
    for (let i = 0; i < EC[v]; i++) { for (let j = 0; j < gen.length; j++) { gen[j] = mul(gen[j], root); if (j + 1 < gen.length) gen[j] ^= gen[j + 1]; } root = mul(root, 2); }
    const rem = d => { const r = Array(gen.length).fill(0); for (const b of d) { const f = b ^ r.shift(); r.push(0); gen.forEach((c, i) => r[i] ^= mul(c, f)); } return r; };
    const all = Math.floor(raw(v) / 8), short = BL[v] - all % BL[v], len = Math.floor(all / BL[v]), blocks = []; let k = 0;
    for (let i = 0; i < BL[v]; i++) { const d = cw.slice(k, k += len - EC[v] + (i < short ? 0 : 1)), e = rem(d); if (i < short) d.push(null); blocks.push(d.concat(e)); }
    const out = []; for (let i = 0; i < blocks[0].length; i++) blocks.forEach(b => b[i] !== null && out.push(b[i]));
    const n = v * 4 + 17, M = Array.from({ length: n }, () => Array(n).fill(false)), F = Array.from({ length: n }, () => Array(n).fill(false));
    const set = (x, y, d) => { M[y][x] = !!d; F[y][x] = true; };
    for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(([cx, cy]) => { for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)), X = cx + x, Y = cy + y; if (X >= 0 && X < n && Y >= 0 && Y < n) set(X, Y, d !== 2 && d !== 4); } });
    if (v > 1) { const a = Math.floor(v / 7) + 2, st = Math.ceil((n - 13) / (a * 2 - 2)) * 2, pos = [6]; for (let p = n - 7; pos.length < a; p -= st) pos.splice(1, 0, p);
      pos.forEach((x, i) => pos.forEach((y, j) => { if ((i === 0 && j === 0) || (i === 0 && j === a - 1) || (i === a - 1 && j === 0)) return; for (let b = -2; b <= 2; b++) for (let c = -2; c <= 2; c++) set(x + c, y + b, Math.max(Math.abs(b), Math.abs(c)) !== 1); })); }
    if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >>> 11) * 0x1f25; const b = v << 12 | r; for (let i = 0; i < 18; i++) { const d = b >>> i & 1, x = n - 11 + i % 3, y = Math.floor(i / 3); set(x, y, d); set(y, x, d); } }
    const fmt = m => { let r = m; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >>> 9) * 0x537; const b = (m << 10 | r) ^ 0x5412, g = i => b >>> i & 1;   /* level M = 00 */
      for (let i = 0; i <= 5; i++) set(8, i, g(i)); set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, g(i)); for (let i = 0; i < 8; i++) set(n - 1 - i, 8, g(i)); for (let i = 8; i < 15; i++) set(8, n - 15 + i, g(i)); set(8, n - 8, 1); };
    fmt(0);
    let bi = 0; for (let right = n - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let t = 0; t < n; t++) for (let j = 0; j < 2; j++) { const x = right - j, up = (right + 1 & 2) === 0, y = up ? n - 1 - t : t; if (!F[y][x] && bi < out.length * 8) { M[y][x] = !!(out[bi >>> 3] >>> 7 - (bi & 7) & 1); bi++; } } }
    const mk = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
    const flip = m => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!F[y][x] && mk[m](x, y)) M[y][x] = !M[y][x]; };
    const score = () => { let s = 0, dark = 0; const line = g => { for (let a = 0; a < n; a++) { let run = 0, c = null; for (let b = 0; b < n; b++) { const q = g(a, b); if (q === c) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else { c = q; run = 1; } } } }; line((a, b) => M[a][b]); line((a, b) => M[b][a]);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (M[y][x]) dark++; if (x < n - 1 && y < n - 1 && M[y][x] === M[y][x + 1] && M[y][x] === M[y + 1][x] && M[y][x] === M[y + 1][x + 1]) s += 3; } return s + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10; };
    let best = 0, bs = 1e9; for (let m = 0; m < 8; m++) { flip(m); fmt(m); const s = score(); if (s < bs) { bs = s; best = m; } flip(m); }
    flip(best); fmt(best); return M;
  }
  function qrSVG(text, size = 200, o = {}) {
    const m = qr(text), n = m.length; let d = '';
    m.forEach((r, y) => { let x = 0; while (x < n) { if (r[x]) { let w = 1; while (x + w < n && r[x + w]) w++; d += `M${x} ${y}h${w}v1h-${w}z`; x += w; } else x++; } });
    return `<svg class="qrc" width="${size}" height="${size}" viewBox="-3 -3 ${n + 6} ${n + 6}" shape-rendering="crispEdges" role="img" aria-label="${o.label || 'QR code'}"><rect x="-3" y="-3" width="${n + 6}" height="${n + 6}" rx="2" fill="#fff"/><path d="${d}" fill="#0a0c0d"/></svg>`;
  }
  return { qr, qrSVG };
})();
