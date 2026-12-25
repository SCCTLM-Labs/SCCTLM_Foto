// Lấy nét của một glyph từ file font (glyf hoặc CFF) để chèn dạng vector.
// glyph() trả { upm, c: [[ [x, y, tay trái x, y, tay phải x, y], ... ], ...] }, đường cong bậc 3 như Illustrator.
(function (root) {
  'use strict';
  function tables(dv, index) {
    var off = 0, out = {}, i, p, n;
    if (dv.getUint32(0) === 0x74746366) off = dv.getUint32(12 + 4 * Math.min(index || 0, dv.getUint32(8) - 1));
    n = dv.getUint16(off + 4);
    for (i = 0; i < n; i++) { p = off + 12 + 16 * i; out[String.fromCharCode(dv.getUint8(p), dv.getUint8(p + 1), dv.getUint8(p + 2), dv.getUint8(p + 3))] = { o: dv.getUint32(p + 8), l: dv.getUint32(p + 12) }; }
    return out;
  }

  // Bút vẽ: gom lệnh thành điểm neo có hai tay nắm
  function Pen() {
    var out = [], cur = null;
    function close() {
      if (!cur) return; var a = cur[0], z = cur[cur.length - 1];
      if (cur.length > 1 && Math.abs(a[0] - z[0]) < 0.01 && Math.abs(a[1] - z[1]) < 0.01) { a[2] = z[2]; a[3] = z[3]; cur.pop(); }
      if (cur.length > 1) out.push(cur); cur = null;
    }
    return {
      move: function (x, y) { close(); cur = [[x, y, x, y, x, y]]; },
      line: function (x, y) { cur.push([x, y, x, y, x, y]); },
      curve: function (a, b, c, d, x, y) { var p = cur[cur.length - 1]; p[4] = a; p[5] = b; cur.push([x, y, c, d, x, y]); },
      done: function () { close(); return out; }
    };
  }

  /* ---------- TrueType ---------- */
  function trueType(dv, T, gid, depth) {
    var long = dv.getInt16(T.head.o + 50), L = T.loca.o;
    var a = long ? dv.getUint32(L + 4 * gid) : 2 * dv.getUint16(L + 2 * gid), b = long ? dv.getUint32(L + 4 * gid + 4) : 2 * dv.getUint16(L + 2 * gid + 2);
    if (a === b || depth > 6) return [];
    var p = T.glyf.o + a, n = dv.getInt16(p), i, j, out = []; p += 10;
    if (n < 0) { // glyph ghép
      var fl;
      do {
        fl = dv.getUint16(p); var g = dv.getUint16(p + 2), dx, dy, m = [1, 0, 0, 1]; p += 4;
        if (fl & 1) { dx = dv.getInt16(p); dy = dv.getInt16(p + 2); p += 4; } else { dx = dv.getInt8(p); dy = dv.getInt8(p + 1); p += 2; }
        var f = function () { var v = dv.getInt16(p) / 16384; p += 2; return v; };
        if (fl & 8) m[0] = m[3] = f(); else if (fl & 0x40) { m[0] = f(); m[3] = f(); } else if (fl & 0x80) { m[0] = f(); m[1] = f(); m[2] = f(); m[3] = f(); }
        var sub = trueType(dv, T, g, depth + 1);
        if (!(fl & 2)) { // ghép theo số điểm
          var A = [].concat.apply([], out)[dx & (fl & 1 ? 0xFFFF : 0xFF)], B = [].concat.apply([], sub)[dy & (fl & 1 ? 0xFFFF : 0xFF)];
          if (A && B) { dx = A.x - (m[0] * B.x + m[2] * B.y); dy = A.y - (m[1] * B.x + m[3] * B.y); } else dx = dy = 0;
        }
        out = out.concat(sub.map(function (c) { return c.map(function (q) { return { x: m[0] * q.x + m[2] * q.y + dx, y: m[1] * q.x + m[3] * q.y + dy, on: q.on }; }); }));
      } while (fl & 0x20);
      return out;
    }
    var ends = []; for (i = 0; i < n; i++) { ends.push(dv.getUint16(p)); p += 2; }
    p += 2 + dv.getUint16(p);
    var N = n ? ends[n - 1] + 1 : 0, flags = [], xs = [], ys = [], v, r;
    while (flags.length < N) { v = dv.getUint8(p++); flags.push(v); if (v & 8) { r = dv.getUint8(p++); while (r--) flags.push(v); } }
    [[xs, 2, 16], [ys, 4, 32]].forEach(function (k) {
      var s = 0; for (j = 0; j < N; j++) { if (flags[j] & k[1]) { v = dv.getUint8(p++); s += flags[j] & k[2] ? v : -v; } else if (!(flags[j] & k[2])) { s += dv.getInt16(p); p += 2; } k[0].push(s); }
    });
    for (i = 0, j = 0; i < n; i++) { var c = []; for (; j <= ends[i]; j++) c.push({ x: xs[j], y: ys[j], on: !!(flags[j] & 1) }); out.push(c); }
    return out;
  }
  function quads(list) {
    var pen = Pen();
    list.forEach(function (c) {
      if (c.length < 2) return; var i, k = 0, s, x, y, q, nx, ny;
      while (k < c.length && !c[k].on) k++;
      s = k < c.length ? c[k] : { x: (c[0].x + c[c.length - 1].x) / 2, y: (c[0].y + c[c.length - 1].y) / 2 };
      if (k === c.length) k = c.length - 1;
      pen.move(x = s.x, y = s.y); var ctl = null;
      function to(a, b) { if (ctl) pen.curve(x + (ctl.x - x) * 2 / 3, y + (ctl.y - y) * 2 / 3, a + (ctl.x - a) * 2 / 3, b + (ctl.y - b) * 2 / 3, a, b); else pen.line(a, b); x = a; y = b; }
      for (i = 1; i <= c.length; i++) {
        q = c[(k + i) % c.length];
        if (i === c.length && q === s) { to(s.x, s.y); ctl = null; break; }
        if (q.on) { to(q.x, q.y); ctl = null; }
        else { if (ctl) { nx = (ctl.x + q.x) / 2; ny = (ctl.y + q.y) / 2; to(nx, ny); } ctl = q; }
      }
      if (ctl) to(s.x, s.y);
    });
    return pen.done();
  }

  /* ---------- CFF ---------- */
  function index(dv, p) {
    var n = dv.getUint16(p), sz, i, k, o = [], base; if (!n) return { at: [], end: p + 2 };
    sz = dv.getUint8(p + 2); base = p + 3 + (n + 1) * sz - 1;
    for (i = 0; i <= n; i++) { var v = 0; for (k = 0; k < sz; k++) v = v * 256 + dv.getUint8(p + 3 + i * sz + k); o.push(base + v); }
    return { at: o, n: n, end: o[n] };
  }
  function dict(dv, a, b) {
    var out = {}, st = [], v, s, c;
    while (a < b) {
      v = dv.getUint8(a++);
      if (v <= 21) { if (v === 12) v = 1200 + dv.getUint8(a++); out[v] = st; st = []; }
      else if (v === 28) { st.push(dv.getInt16(a)); a += 2; } else if (v === 29) { st.push(dv.getInt32(a)); a += 4; }
      else if (v === 30) { s = ''; for (;;) { c = dv.getUint8(a++); var h = [c >> 4, c & 15], e = false, i; for (i = 0; i < 2; i++) { if (h[i] === 15) { e = true; break; } s += '0123456789.EE -'.charAt(h[i]).trim() + (h[i] === 12 ? '-' : h[i] === 14 ? '-' : ''); } if (e) break; } st.push(parseFloat(s)); }
      else if (v <= 246) st.push(v - 139); else if (v <= 250) st.push((v - 247) * 256 + dv.getUint8(a++) + 108); else st.push(-(v - 251) * 256 - dv.getUint8(a++) - 108);
    }
    return out;
  }
  function cff(dv, T, gid) {
    var b = T['CFF '].o, ni = index(dv, b + dv.getUint8(b + 2)), ti = index(dv, ni.end), top = dict(dv, ti.at[0], ti.at[1]), gs = index(dv, index(dv, ti.end).end), cs = index(dv, b + top[17][0]);
    var pr = top[18], fd = 0, i, k, ls = null;
    if (top[1236]) { // font CID: mỗi glyph thuộc một nhóm
      var q = b + top[1237][0];
      if (dv.getUint8(q) === 0) fd = dv.getUint8(q + 1 + gid);
      else { k = dv.getUint16(q + 1); for (i = 0; i < k; i++) if (gid >= dv.getUint16(q + 3 + 3 * i) && gid < dv.getUint16(q + 6 + 3 * i)) { fd = dv.getUint8(q + 5 + 3 * i); break; } }
      var fa = index(dv, b + top[1236][0]); pr = dict(dv, fa.at[fd], fa.at[fd + 1])[18];
    }
    if (pr) { var pd = dict(dv, b + pr[1], b + pr[1] + pr[0]); if (pd[19]) ls = index(dv, b + pr[1] + pd[19][0]); }
    function bias(x) { return x.n < 1240 ? 107 : x.n < 33900 ? 1131 : 32768; }
    var pen = Pen(), x = 0, y = 0, st = [], hints = 0, first = true, end = false;
    function wid(odd) { if (first) { if (odd) st.shift(); first = false; } }
    function mv(dx, dy) { x += dx; y += dy; pen.move(x, y); }
    function ln(dx, dy) { x += dx; y += dy; pen.line(x, y); }
    function cv(a, c, d, e, f, g) { var x1 = x + a, y1 = y + c, x2 = x1 + d, y2 = y1 + e; x = x2 + f; y = y2 + g; pen.curve(x1, y1, x2, y2, x, y); }
    function run(p, z, depth) {
      var v, i, n, h;
      while (p < z && !end) {
        v = dv.getUint8(p++);
        if (v === 28) { st.push(dv.getInt16(p)); p += 2; continue; }
        if (v >= 32) { if (v <= 246) st.push(v - 139); else if (v <= 250) st.push((v - 247) * 256 + dv.getUint8(p++) + 108); else if (v <= 254) st.push(-(v - 251) * 256 - dv.getUint8(p++) - 108); else { st.push(dv.getInt32(p) / 65536); p += 4; } continue; }
        if (v === 10 || v === 29) { var S = v === 10 ? ls : gs, k = st.pop() + bias(S); if (depth < 11 && S.at[k + 1]) run(S.at[k], S.at[k + 1], depth + 1); continue; }
        if (v === 11) return;
        n = st.length; i = 0;
        switch (v) {
          case 1: case 3: case 18: case 23: wid(n % 2); hints += st.length >> 1; break;
          case 19: case 20: wid(n % 2); hints += st.length >> 1; p += (hints + 7) >> 3; break;
          case 21: wid(n > 2); mv(st[0], st[1]); break;
          case 22: wid(n > 1); mv(st[0], 0); break;
          case 4: wid(n > 1); mv(0, st[0]); break;
          case 5: for (; i + 1 < n; i += 2) ln(st[i], st[i + 1]); break;
          case 6: case 7: h = v === 6; for (; i < n; i++, h = !h) ln(h ? st[i] : 0, h ? 0 : st[i]); break;
          case 8: for (; i + 5 < n; i += 6) cv(st[i], st[i + 1], st[i + 2], st[i + 3], st[i + 4], st[i + 5]); break;
          case 24: for (; i + 7 < n; i += 6) cv(st[i], st[i + 1], st[i + 2], st[i + 3], st[i + 4], st[i + 5]); ln(st[i], st[i + 1]); break;
          case 25: for (; i + 7 < n; i += 2) ln(st[i], st[i + 1]); cv(st[i], st[i + 1], st[i + 2], st[i + 3], st[i + 4], st[i + 5]); break;
          case 26: h = 0; if (n % 4) h = st[i++]; for (; i + 3 < n; i += 4) { cv(h, st[i], st[i + 1], st[i + 2], 0, st[i + 3]); h = 0; } break;
          case 27: h = 0; if (n % 4) h = st[i++]; for (; i + 3 < n; i += 4) { cv(st[i], h, st[i + 1], st[i + 2], st[i + 3], 0); h = 0; } break;
          case 30: case 31: h = v === 31; for (; i + 3 < n; i += 4, h = !h) { var L = n - i === 5 ? st[i + 4] : 0; if (h) cv(st[i], 0, st[i + 1], st[i + 2], L, st[i + 3]); else cv(0, st[i], st[i + 1], st[i + 2], st[i + 3], L); } break;
          case 12: v = dv.getUint8(p++);
            if (v === 35) { cv(st[0], st[1], st[2], st[3], st[4], st[5]); cv(st[6], st[7], st[8], st[9], st[10], st[11]); }
            else if (v === 34) { cv(st[0], 0, st[1], st[2], st[3], 0); cv(st[4], 0, st[5], -st[2], st[6], 0); }
            else if (v === 36) { cv(st[0], st[1], st[2], st[3], st[4], 0); cv(st[5], 0, st[6], st[7], st[8], -(st[1] + st[3] + st[7])); }
            else if (v === 37) { var X = st[0] + st[2] + st[4] + st[6] + st[8], Y = st[1] + st[3] + st[5] + st[7] + st[9]; h = Math.abs(X) > Math.abs(Y); cv(st[0], st[1], st[2], st[3], st[4], st[5]); cv(st[6], st[7], st[8], st[9], h ? st[10] : -X, h ? -Y : st[10]); }
            break;
          case 14: end = true; break;
        }
        st = [];
      }
    }
    if (!cs.at[gid + 1]) return [];
    run(cs.at[gid], cs.at[gid + 1], 0);
    return pen.done();
  }

  function glyph(buf, idx, gid) {
    var dv = new DataView(buf), T = tables(dv, idx), c;
    if (T.glyf && T.loca) c = quads(trueType(dv, T, gid, 0)); else if (T['CFF ']) c = cff(dv, T, gid); else throw new Error('Chưa đọc được nét của loại font này');
    return { upm: dv.getUint16(T.head.o + 18), c: c };
  }
  var api = { glyph: glyph };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TypeOutline = api;
}(typeof window !== 'undefined' ? window : this));
