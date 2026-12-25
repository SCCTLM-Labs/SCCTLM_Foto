
// Viết theo cách làm của "QR Code generator library" (Project Nayuki, MIT): bảng ECC, Reed–Solomon, đặt module, mask.

(function (root) {
  'use strict';

  var ECL = { L: 0, M: 1, Q: 2, H: 3 };
  var ECL_NAMES = ['L', 'M', 'Q', 'H'];
  var ECL_FORMAT_BITS = [1, 0, 3, 2];
  var ECL_PERCENT = [7, 15, 25, 30];

  var ECC_PER_BLOCK = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
  ];
  var NUM_BLOCKS = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]
  ];

  var ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
  var MODES = {
    numeric: { bits: 1, cc: [10, 12, 14] },
    alnum: { bits: 2, cc: [9, 11, 13] },
    byte: { bits: 4, cc: [8, 16, 16] }
  };

  function ccBits(mode, ver) { return MODES[mode].cc[ver <= 9 ? 0 : ver <= 26 ? 1 : 2]; }

  function utf8(s) {
    var out = [], i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) { c = 0x10000 + ((c - 0xD800) << 10) + (s.charCodeAt(++i) - 0xDC00); }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }

  function pickMode(text) {
    if (/^[0-9]*$/.test(text)) return 'numeric';
    for (var i = 0; i < text.length; i++) if (ALNUM.indexOf(text.charAt(i)) < 0) return 'byte';
    return 'alnum';
  }

  function makeSegment(text) {
    var mode = pickMode(text), bits = [], i, n;
    function put(v, len) { for (var k = len - 1; k >= 0; k--) bits.push((v >>> k) & 1); }
    if (mode === 'numeric') {
      for (i = 0; i < text.length; i += 3) { n = Math.min(3, text.length - i); put(parseInt(text.substr(i, n), 10), n * 3 + 1); }
      return { mode: mode, count: text.length, bits: bits };
    }
    if (mode === 'alnum') {
      for (i = 0; i + 1 < text.length; i += 2) put(ALNUM.indexOf(text.charAt(i)) * 45 + ALNUM.indexOf(text.charAt(i + 1)), 11);
      if (i < text.length) put(ALNUM.indexOf(text.charAt(i)), 6);
      return { mode: mode, count: text.length, bits: bits };
    }
    var b = utf8(text);
    for (i = 0; i < b.length; i++) put(b[i], 8);
    return { mode: mode, count: b.length, bits: bits };
  }

  function segBits(seg, ver) {
    var cc = ccBits(seg.mode, ver);
    if (seg.count >= (1 << cc)) return Infinity;
    return 4 + cc + seg.bits.length;
  }

  function numRawDataModules(ver) {
    var r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      var na = Math.floor(ver / 7) + 2;
      r -= (25 * na - 10) * na - 55;
      if (ver >= 7) r -= 36;
    }
    return r;
  }
  function numDataCodewords(ver, ecl) {
    return Math.floor(numRawDataModules(ver) / 8) - ECC_PER_BLOCK[ecl][ver] * NUM_BLOCKS[ecl][ver];
  }

  function gfMul(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; }
    return z & 0xFF;
  }
  function rsDivisor(deg) {
    var r = [], i, j, root = 1;
    for (i = 0; i < deg - 1; i++) r.push(0);
    r.push(1);
    for (i = 0; i < deg; i++) {
      for (j = 0; j < r.length; j++) { r[j] = gfMul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
      root = gfMul(root, 0x02);
    }
    return r;
  }
  function rsRemainder(data, div) {
    var r = div.map(function () { return 0; }), i, j, f;
    for (i = 0; i < data.length; i++) {
      f = data[i] ^ r.shift(); r.push(0);
      for (j = 0; j < div.length; j++) r[j] ^= gfMul(div[j], f);
    }
    return r;
  }

  function addEccAndInterleave(data, ver, ecl) {
    var nb = NUM_BLOCKS[ecl][ver], eccLen = ECC_PER_BLOCK[ecl][ver], raw = Math.floor(numRawDataModules(ver) / 8);
    var nShort = nb - raw % nb, shortLen = Math.floor(raw / nb), div = rsDivisor(eccLen), blocks = [], k = 0, i, j;
    for (i = 0; i < nb; i++) {
      var dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1));
      k += dat.length;
      var ecc = rsRemainder(dat, div);
      if (i < nShort) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    var out = [], owner = [];
    for (i = 0; i < blocks[0].length; i++)
      for (j = 0; j < blocks.length; j++)
        if (i !== shortLen - eccLen || j >= nShort) { out.push(blocks[j][i]); owner.push(j); }
    out.owner = owner;
    return out;
  }

  function Grid(ver) {
    var size = ver * 4 + 17, m = [], f = [], cw = [], y, x;
    for (y = 0; y < size; y++) {
      m.push([]); f.push([]); cw.push([]);
      for (x = 0; x < size; x++) { m[y].push(false); f[y].push(false); cw[y].push(-1); }
    }
    this.size = size; this.ver = ver; this.m = m; this.f = f; this.cw = cw;
  }
  Grid.prototype.setFn = function (x, y, dark) { this.m[y][x] = dark; this.f[y][x] = true; };

  function alignPositions(ver) {
    if (ver === 1) return [];
    var na = Math.floor(ver / 7) + 2, size = ver * 4 + 17;
    var step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2;
    var r = [6];
    for (var pos = size - 7; r.length < na; pos -= step) r.splice(1, 0, pos);
    return r;
  }

  function formatBits(ecl, mask) {
    var data = (ECL_FORMAT_BITS[ecl] << 3) | mask, rem = data;
    for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  }
  function bit(v, i) { return ((v >>> i) & 1) !== 0; }

  function drawFormat(g, ecl, mask) {
    var b = formatBits(ecl, mask), s = g.size, i;
    for (i = 0; i <= 5; i++) g.setFn(8, i, bit(b, i));
    g.setFn(8, 7, bit(b, 6)); g.setFn(8, 8, bit(b, 7)); g.setFn(7, 8, bit(b, 8));
    for (i = 9; i < 15; i++) g.setFn(14 - i, 8, bit(b, i));
    for (i = 0; i < 8; i++) g.setFn(s - 1 - i, 8, bit(b, i));
    for (i = 8; i < 15; i++) g.setFn(8, s - 15 + i, bit(b, i));
    g.setFn(8, s - 8, true);
  }

  function drawFunctionPatterns(g) {
    var s = g.size, i, j;
    for (i = 0; i < s; i++) { g.setFn(6, i, i % 2 === 0); g.setFn(i, 6, i % 2 === 0); }
    function finder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
        if (x >= 0 && x < s && y >= 0 && y < s) g.setFn(x, y, d !== 2 && d !== 4);
      }
    }
    finder(3, 3); finder(s - 4, 3); finder(3, s - 4);
    var ap = alignPositions(g.ver), n = ap.length;
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
      for (var dy2 = -2; dy2 <= 2; dy2++) for (var dx2 = -2; dx2 <= 2; dx2++)
        g.setFn(ap[i] + dx2, ap[j] + dy2, Math.max(Math.abs(dx2), Math.abs(dy2)) !== 1);
    }
    drawFormat(g, 0, 0);
    if (g.ver >= 7) {
      var rem = g.ver;
      for (i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      var b = (g.ver << 12) | rem;
      for (i = 0; i < 18; i++) {
        var a = s - 11 + i % 3, c = Math.floor(i / 3);
        g.setFn(a, c, bit(b, i)); g.setFn(c, a, bit(b, i));
      }
    }
  }

  function drawCodewords(g, data) {
    var s = g.size, i = 0, right, v, j, x, y, up;
    for (right = s - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (v = 0; v < s; v++) for (j = 0; j < 2; j++) {
        x = right - j; up = ((right + 1) & 2) === 0; y = up ? s - 1 - v : v;
        if (!g.f[y][x] && i < data.length * 8) { g.m[y][x] = bit(data[i >>> 3], 7 - (i & 7)); g.cw[y][x] = i >>> 3; i++; }
      }
    }
  }

  function maskHit(mask, x, y) {
    switch (mask) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
      case 5: return x * y % 2 + x * y % 3 === 0;
      case 6: return (x * y % 2 + x * y % 3) % 2 === 0;
      default: return ((x + y) % 2 + x * y % 3) % 2 === 0;
    }
  }
  function applyMask(g, mask) {
    for (var y = 0; y < g.size; y++) for (var x = 0; x < g.size; x++)
      if (!g.f[y][x] && maskHit(mask, x, y)) g.m[y][x] = !g.m[y][x];
  }

  function penalty(g) {
    var s = g.size, m = g.m, p = 0, x, y, run, dark = 0, k;
    function line(get) {
      var r = 0, prev = null, len = 0, i, seq = [];
      for (i = 0; i < s; i++) {
        var c = get(i);
        if (c === prev) { len++; } else { if (len >= 5) r += len - 2; prev = c; len = 1; }
        seq.push(c ? 1 : 0);
      }
      if (len >= 5) r += len - 2;
      var str = seq.join('');
      var pats = ['10111010000', '00001011101'];
      for (k = 0; k < 2; k++) { var idx = str.indexOf(pats[k]); while (idx >= 0) { r += 40; idx = str.indexOf(pats[k], idx + 1); } }
      return r;
    }
    for (y = 0; y < s; y++) p += line(function (i) { return m[y][i]; });
    for (x = 0; x < s; x++) p += line(function (i) { return m[i][x]; });
    for (y = 0; y < s - 1; y++) for (x = 0; x < s - 1; x++) {
      var c = m[y][x];
      if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3;
    }
    for (y = 0; y < s; y++) for (x = 0; x < s; x++) if (m[y][x]) dark++;
    run = s * s;
    p += Math.floor(Math.abs(dark * 20 - run * 10) / run) * 10;
    return p;
  }

  function encode(text, opt) {
    opt = opt || {};
    text = String(text == null ? '' : text);
    var minEcl = ECL[opt.minEcl] || 0;
    var minVer = opt.minVersion || 1, maxVer = opt.maxVersion || 40, boost = opt.boost !== false;
    var seg = makeSegment(text), ver, used;
    for (ver = minVer; ; ver++) {
      used = segBits(seg, ver);
      if (used <= numDataCodewords(ver, minEcl) * 8) break;
      if (ver >= maxVer) throw new Error('QR: dữ liệu quá dài (' + text.length + ' ký tự)');
    }
    var ecl = minEcl;
    if (boost) for (var e = minEcl + 1; e <= 3; e++) if (used <= numDataCodewords(ver, e) * 8) ecl = e;

    var bits = [], cap = numDataCodewords(ver, ecl) * 8, i;
    function put(v, len) { for (var k = len - 1; k >= 0; k--) bits.push((v >>> k) & 1); }
    put(MODES[seg.mode].bits, 4); put(seg.count, ccBits(seg.mode, ver));
    for (i = 0; i < seg.bits.length; i++) bits.push(seg.bits[i]);
    put(0, Math.min(4, cap - bits.length));
    put(0, (8 - bits.length % 8) % 8);
    for (var pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) put(pad, 8);
    var data = [];
    for (i = 0; i < bits.length; i += 8) { var byt = 0; for (var b = 0; b < 8; b++) byt = (byt << 1) | bits[i + b]; data.push(byt); }

    var g = new Grid(ver);
    drawFunctionPatterns(g);
    var all = addEccAndInterleave(data, ver, ecl);
    drawCodewords(g, all);
    var mask = typeof opt.mask === 'number' && opt.mask >= 0 ? opt.mask : -1;
    if (mask < 0) {
      var best = Infinity;
      for (i = 0; i < 8; i++) {
        applyMask(g, i); drawFormat(g, ecl, i);
        var pen = penalty(g);
        if (pen < best) { best = pen; mask = i; }
        applyMask(g, i);
      }
    }
    applyMask(g, mask); drawFormat(g, ecl, mask);
    return { size: g.size, version: ver, ecl: ECL_NAMES[ecl], eclPercent: ECL_PERCENT[ecl], mask: mask, mode: seg.mode,
      dataBits: used, capacityBits: numDataCodewords(ver, ecl) * 8, modules: g.m, fn: g.f,
      cw: g.cw, cwBlock: all.owner, blocks: NUM_BLOCKS[ecl][ver], eccPerBlock: ECC_PER_BLOCK[ecl][ver] };
  }

  function coverage(qr, hidden) {
    var seen = {}, lost = [], i, x, y, c;
    for (i = 0; i < qr.blocks; i++) lost.push(0);
    for (y = 0; y < qr.size; y++) for (x = 0; x < qr.size; x++) {
      c = qr.cw[y][x];
      if (c < 0 || seen[c] || !hidden(x, y)) continue;
      seen[c] = true; lost[qr.cwBlock[c]]++;
    }

    var P = { '1L': 3, '1M': 2, '1Q': 1, '1H': 1, '2L': 2, '3L': 1 }, p = P[qr.version + qr.ecl] || 0;
    var cap = Math.floor((qr.eccPerBlock - p) / 2), worst = 0;
    for (i = 0; i < lost.length; i++) worst = Math.max(worst, lost[i] / cap);
    return { ok: worst <= 1, worst: worst, lost: lost, perBlockLimit: cap };
  }

  function compactHint(text) {
    var m = /^(https?:\/\/)([^\/?#]+)\/?$/i.exec(text || '');
    if (!m) return null;
    var up = (m[1] + m[2]).toUpperCase();
    return pickMode(up) === 'alnum' ? up : null;
  }

  var api = { encode: encode, coverage: coverage, compactHint: compactHint, pickMode: pickMode,
    _test: { addEccAndInterleave: addEccAndInterleave, ECC_PER_BLOCK: ECC_PER_BLOCK, NUM_BLOCKS: NUM_BLOCKS, rsDivisor: rsDivisor, rsRemainder: rsRemainder, formatBits: formatBits, numDataCodewords: numDataCodewords, alignPositions: alignPositions, makeSegment: makeSegment } };
  // Always publish on the global too: CEP runs with Node enabled, so `module` exists in the panel as well.
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.QREncode = api;
}(typeof window !== 'undefined' ? window : this));
