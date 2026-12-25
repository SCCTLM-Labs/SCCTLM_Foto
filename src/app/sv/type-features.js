// Đọc file font (TTF / OTF / TTC): bảng mã, tính năng OpenType, tên stylistic set. Thuần JS, không cần thư viện.
(function (root) {
  'use strict';

  var PUA = 0xF0000; // glyph số g được vẽ bằng ký tự U+F0000 + g trong font do glyphFont() dựng

  function tag(dv, o) { return String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3)); }
  function chr(cp) { return String.fromCodePoint(cp); }

  function tables(dv, index) {
    var off = 0, out = {}, n, i, p;
    if (tag(dv, 0) === 'ttcf') off = dv.getUint32(12 + 4 * Math.min(index || 0, dv.getUint32(8) - 1));
    n = dv.getUint16(off + 4);
    for (i = 0; i < n; i++) { p = off + 12 + 16 * i; out[tag(dv, p)] = { o: dv.getUint32(p + 8), l: dv.getUint32(p + 12) }; }
    out.sfnt = dv.getUint32(off);
    return out;
  }

  function readCmap(dv, t) {
    var map = new Map(), best = null, score = -1, n = dv.getUint16(t.o + 2), i, j, p, o, f, s, sym;
    for (i = 0; i < n; i++) {
      p = t.o + 4 + 8 * i; var pl = dv.getUint16(p), en = dv.getUint16(p + 2);
      o = t.o + dv.getUint32(p + 4); f = dv.getUint16(o);
      if (f !== 4 && f !== 12) continue;
      s = f === 12 ? 4 : pl === 3 && en === 1 ? 3 : pl === 0 ? 2 : pl === 3 && en === 0 ? 1 : 0;
      if (s > score) { score = s; best = o; sym = s === 1; }
    }
    if (best === null) return map;
    if (dv.getUint16(best) === 12) {
      n = dv.getUint32(best + 12);
      for (i = 0; i < n; i++) {
        p = best + 16 + 12 * i; var a = dv.getUint32(p), b = dv.getUint32(p + 4), g0 = dv.getUint32(p + 8);
        for (j = a; j <= b && j - a < 70000; j++) if (g0 + j - a) map.set(j, g0 + j - a);
      }
      return map;
    }
    var seg = dv.getUint16(best + 6) / 2, E = best + 14, S = E + seg * 2 + 2, D = S + seg * 2, R = D + seg * 2;
    for (i = 0; i < seg; i++) {
      var e = dv.getUint16(E + 2 * i), st = dv.getUint16(S + 2 * i), d = dv.getUint16(D + 2 * i), r = dv.getUint16(R + 2 * i);
      for (j = st; j <= e && j < 0xFFFF; j++) {
        var g;
        if (!r) g = (j + d) & 0xFFFF;
        else { p = R + 2 * i + r + 2 * (j - st); g = p + 2 <= dv.byteLength ? dv.getUint16(p) : 0; if (g) g = (g + d) & 0xFFFF; }
        if (g) map.set(sym && j >= 0xF000 && j <= 0xF0FF ? j - 0xF000 : j, g);
      }
    }
    return map;
  }

  function nameOf(dv, t, id) {
    if (!t || !id) return '';
    var n = dv.getUint16(t.o + 2), base = t.o + dv.getUint16(t.o + 4), i, k, best = '', score = -1;
    for (i = 0; i < n; i++) {
      var p = t.o + 6 + 12 * i; if (dv.getUint16(p + 6) !== id) continue;
      var pl = dv.getUint16(p), lang = dv.getUint16(p + 4), len = dv.getUint16(p + 8), o = base + dv.getUint16(p + 10), s = '';
      var sc = pl === 3 && lang === 0x409 ? 3 : pl === 3 ? 2 : pl === 0 ? 1 : 0;
      if (sc <= score) continue;
      if (pl === 1) for (k = 0; k < len; k++) s += String.fromCharCode(dv.getUint8(o + k));
      else for (k = 0; k + 1 < len; k += 2) s += String.fromCharCode(dv.getUint16(o + k));
      best = s; score = sc;
    }
    return best.trim();
  }

  function glyphNames(dv, t) {
    var out = []; if (!t || t.l < 34 || dv.getUint32(t.o) !== 0x00020000) return out;
    var n = dv.getUint16(t.o + 32), p = t.o + 34 + 2 * n, end = t.o + t.l, strs = [], i, k, len, s;
    while (p < end) { len = dv.getUint8(p++); s = ''; for (k = 0; k < len && p + k < end; k++) s += String.fromCharCode(dv.getUint8(p + k)); p += len; strs.push(s); }
    for (i = 0; i < n; i++) { k = dv.getUint16(t.o + 34 + 2 * i); if (k >= 258) out[i] = strs[k - 258] || ''; }
    return out;
  }

  function coverage(dv, o) {
    var f = dv.getUint16(o), n = dv.getUint16(o + 2), out = [], i, j;
    if (f === 1) for (i = 0; i < n; i++) out.push(dv.getUint16(o + 4 + 2 * i));
    else for (i = 0; i < n; i++) { var a = dv.getUint16(o + 4 + 6 * i), b = dv.getUint16(o + 6 + 6 * i); for (j = a; j <= b; j++) out.push(j); }
    return out;
  }

  // sub: glyph → [glyph thay], lig: glyph đầu → [{ c: [glyph theo sau], g }], ctx: có luật theo ngữ cảnh
  function addLookup(dv, list, idx, into, depth) {
    if (idx >= dv.getUint16(list)) return;
    var L = list + dv.getUint16(list + 2 + 2 * idx), type = dv.getUint16(L), n = dv.getUint16(L + 4), i, j, k;
    for (i = 0; i < n; i++) {
      var s = L + dv.getUint16(L + 6 + 2 * i), ty = type;
      if (ty === 7) { ty = dv.getUint16(s + 2); s += dv.getUint32(s + 4); }
      if (ty === 1 || ty === 3 || ty === 4) {
        var f = dv.getUint16(s), cov = coverage(dv, s + dv.getUint16(s + 2));
        for (j = 0; j < cov.length; j++) {
          var g = cov[j];
          if (ty === 1) put(into, g, [f === 1 ? (g + dv.getInt16(s + 4)) & 0xFFFF : dv.getUint16(s + 6 + 2 * j)]);
          else if (ty === 3) {
            var A = s + dv.getUint16(s + 6 + 2 * j), m = dv.getUint16(A), alts = [];
            for (k = 0; k < m; k++) alts.push(dv.getUint16(A + 2 + 2 * k));
            put(into, g, alts);
          } else {
            var LS = s + dv.getUint16(s + 6 + 2 * j), c = dv.getUint16(LS), arr = into.lig.get(g) || [];
            for (k = 0; k < c; k++) {
              var P = LS + dv.getUint16(LS + 2 + 2 * k), cc = dv.getUint16(P + 2), comp = [], q;
              for (q = 0; q < cc - 1; q++) comp.push(dv.getUint16(P + 4 + 2 * q));
              arr.push({ c: comp, g: dv.getUint16(P) });
            }
            into.lig.set(g, arr);
          }
        }
      } else if (ty === 5 || ty === 6) {
        into.ctx = true;
        // Luật dạng 3 (gần như mọi font dùng): lấy các phép thay bên trong để biết ký tự nào có thể đổi
        if (depth < 2 && dv.getUint16(s) === 3) nested(dv, list, s, ty, into, depth);
      }
    }
  }
  function nested(dv, list, s, ty, into, depth) {
    var p = s + 2, n, cnt, i;
    if (ty === 5) { n = dv.getUint16(p); cnt = dv.getUint16(p + 2); p += 4 + 2 * n; }
    else { for (i = 0; i < 3; i++) { n = dv.getUint16(p); p += 2 + 2 * n; } cnt = dv.getUint16(p); p += 2; }
    for (i = 0; i < cnt; i++) addLookup(dv, list, dv.getUint16(p + 4 * i + 2), into, depth + 1);
  }
  function put(into, g, arr) { var a = into.sub.get(g) || []; arr.forEach(function (x) { if (a.indexOf(x) < 0) a.push(x); }); into.sub.set(g, a); }

  function readGsub(dv, T) {
    var t = T.GSUB, out = {}; if (!t) return out;
    var F = t.o + dv.getUint16(t.o + 6), L = t.o + dv.getUint16(t.o + 8), n = dv.getUint16(F), i, j, done = {};
    for (i = 0; i < n; i++) {
      var tg = tag(dv, F + 2 + 6 * i), o = F + dv.getUint16(F + 6 + 6 * i), m = dv.getUint16(o + 2), prm = dv.getUint16(o);
      var it = out[tg] || (out[tg] = { tag: tg, name: '', sub: new Map(), lig: new Map(), ctx: false });
      if (prm && !it.name) { if (/^ss\d\d$/.test(tg)) it.name = nameOf(dv, T.name, dv.getUint16(o + prm + 2)); else if (/^cv\d\d$/.test(tg)) it.name = nameOf(dv, T.name, dv.getUint16(o + prm + 2)); }
      for (j = 0; j < m; j++) {
        var li = dv.getUint16(o + 4 + 2 * j), key = tg + li;
        if (!done[key]) { done[key] = 1; addLookup(dv, L, li, it, 0); }
      }
    }
    return out;
  }

  function parse(buf, index) {
    var dv = new DataView(buf), T = tables(dv, index), feats = {};
    if (!T.cmap || !T.maxp) throw new Error('File font không đọc được');
    try { feats = readGsub(dv, T); } catch (e) { feats = {}; }
    var names = []; try { names = glyphNames(dv, T.post); } catch (e2) { names = []; }
    return { n: dv.getUint16(T.maxp.o + 4), cmap: readCmap(dv, T.cmap), feats: feats, names: names, upm: T.head ? dv.getUint16(T.head.o + 18) : 1000, variable: !!T.fvar };
  }

  function gidsOf(font, text) { return Array.from(String(text).normalize('NFC')).map(function (c) { return font.cmap.get(c.codePointAt(0)) || 0; }); }

  // Vị trí các ký tự (đếm theo ký tự, không theo đơn vị UTF-16) mà tính năng làm đổi hình
  function hits(font, tg, text) {
    var f = font.feats[tg], g, out = [], i, k; if (!f) return out;
    g = gidsOf(font, text);
    for (i = 0; i < g.length; i++) {
      if (!g[i]) continue;
      if (f.sub.has(g[i])) { out.push(i); continue; }
      var L = f.lig.get(g[i]);
      if (L) for (k = 0; k < L.length; k++) if (L[k].c.every(function (x, q) { return g[i + 1 + q] === x; })) { out.push(i); break; }
    }
    return out;
  }

  function missing(font, text) {
    var out = [];
    Array.from(String(text).normalize('NFC')).forEach(function (c) { if (!/[\s\u200b-\u200f\ufeff]/.test(c) && !font.cmap.get(c.codePointAt(0)) && out.indexOf(c) < 0) out.push(c); });
    return out;
  }

  // Mọi glyph: { g, cp?, via: [{ tag, base, n }] }. via = cách ra được glyph đó mà vẫn là chữ.
  function glyphs(font) {
    var list = [], by = new Array(font.n), i, back = new Map();
    font.cmap.forEach(function (g, cp) {
      if (g >= font.n) return;
      if (!back.has(g) || (cp < 0xE000 && back.get(g) >= 0xE000)) back.set(g, cp);
      if (!by[g]) { by[g] = { g: g, cp: cp, via: [] }; } else if (by[g].cp >= 0xE000 && cp < 0xE000) by[g].cp = cp;
    });
    Object.keys(font.feats).forEach(function (tg) {
      var f = font.feats[tg];
      f.sub.forEach(function (arr, g) { var cp = back.get(g); if (cp === undefined) return; arr.forEach(function (x, n) { add(x, { tag: tg, base: chr(cp), n: n + 1 }); }); });
      f.lig.forEach(function (arr, g) {
        arr.forEach(function (l) {
          var cps = [g].concat(l.c).map(function (x) { return back.get(x); });
          if (cps.every(function (c) { return c !== undefined; })) add(l.g, { tag: tg, base: cps.map(chr).join(''), n: 1, lig: true });
        });
      });
    });
    function add(g, v) { if (g >= font.n) return; if (!by[g]) by[g] = { g: g, via: [] }; by[g].via.push(v); }
    for (i = 1; i < font.n; i++) list.push(by[i] || { g: i, via: [] });
    return list;
  }

  // Dựng font tạm: giữ hình, thay bảng mã để glyph số g nằm ở U+F0000 + g. Nhờ vậy lưới vẽ được cả glyph không mã.
  function glyphFont(buf, index) {
    var dv = new DataView(buf), T = tables(dv, index), keep = ['CFF ', 'CFF2', 'OS/2', 'cvt ', 'fpgm', 'glyf', 'gasp', 'head', 'hhea', 'hmtx', 'loca', 'maxp', 'name', 'post', 'prep', 'vhea', 'vmtx', 'VORG'];
    var n = Math.min(dv.getUint16(T.maxp.o + 4), 65533), cm = new Uint8Array(12 + 28), c = new DataView(cm.buffer), parts = [], off, i, total;
    c.setUint16(2, 1); c.setUint16(4, 3); c.setUint16(6, 10); c.setUint32(8, 12);
    c.setUint16(12, 12); c.setUint32(16, 28); c.setUint32(24, 1); c.setUint32(28, PUA); c.setUint32(32, PUA + n - 1); c.setUint32(36, 0);
    keep.forEach(function (k) { if (T[k]) parts.push([k, new Uint8Array(buf, T[k].o, Math.min(T[k].l, buf.byteLength - T[k].o))]); });
    parts.push(['cmap', cm]); parts.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
    off = 12 + 16 * parts.length; total = off;
    parts.forEach(function (p) { total += (p[1].length + 3) & ~3; });
    var out = new Uint8Array(total), od = new DataView(out.buffer), pw = Math.floor(Math.log(parts.length) / Math.LN2);
    od.setUint32(0, T.sfnt); od.setUint16(4, parts.length); od.setUint16(6, 16 << pw); od.setUint16(8, pw); od.setUint16(10, 16 * parts.length - (16 << pw));
    for (i = 0; i < parts.length; i++) {
      var p = 12 + 16 * i, b = parts[i][1], sum = 0, q;
      for (q = 0; q < 4; q++) od.setUint8(p + q, parts[i][0].charCodeAt(q));
      out.set(b, off);
      for (q = 0; q < b.length; q += 4) sum = (sum + od.getUint32(off + q)) >>> 0;
      od.setUint32(p + 4, sum); od.setUint32(p + 8, off); od.setUint32(p + 12, b.length);
      off += (b.length + 3) & ~3;
    }
    return out.buffer;
  }

  var api = { parse: parse, hits: hits, missing: missing, glyphs: glyphs, glyphFont: glyphFont, PUA: PUA };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TypeFeatures = api;
}(typeof window !== 'undefined' ? window : this));
