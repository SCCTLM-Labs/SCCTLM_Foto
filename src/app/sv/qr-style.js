

(function (root) {
  'use strict';

  var BODY = [
    { id: 'square', name: 'Square', tip: 'Vuông cổ điển — dễ quét nhất, ghép các ô liền nhau thành dải' },
    { id: 'rounded', name: 'Rounded', tip: 'Ô liền nhau dính thành khối, góc ngoài bo tròn' },
    { id: 'dots', name: 'Dots', tip: 'Chấm tròn rời' },
    { id: 'classy', name: 'Classy', tip: 'Bo 2 góc chéo như chiếc lá, liền khối' },
    { id: 'gapped', name: 'Gapped', tip: 'Ô vuông nhỏ có khe hở' },
    { id: 'bars-v', name: 'Bars', tip: 'Ô dọc liền nhau gộp thành thanh bo tròn' },
    { id: 'bars-h', name: 'Bars ↔', tip: 'Ô ngang liền nhau gộp thành thanh bo tròn' },
    { id: 'diamond', name: 'Diamond', tip: 'Hình thoi rời' }
  ];
  var EYE = [
    { id: 'square', name: 'Square', tip: 'Khung vuông' },
    { id: 'rounded', name: 'Rounded', tip: 'Khung bo góc' },
    { id: 'circle', name: 'Circle', tip: 'Khung tròn' },
    { id: 'leaf', name: 'Leaf', tip: 'Khung lá: bo 2 góc chéo' }
  ];
  var BALL = [
    { id: 'square', name: 'Square', tip: 'Lõi vuông' },
    { id: 'rounded', name: 'Rounded', tip: 'Lõi bo góc' },
    { id: 'circle', name: 'Circle', tip: 'Lõi tròn' },
    { id: 'leaf', name: 'Leaf', tip: 'Lõi lá' }
  ];

  function rr(x, y, w, h, r, k) { return { t: 'rr', x: x, y: y, w: w, h: h, r: r, k: k }; }

  function inFinder(x, y, s) {
    return (x < 7 && y < 7) || (x >= s - 7 && y < 7) || (x < 7 && y >= s - 7);
  }

  function logoArea(s, logo) {
    if (!logo || !(logo.size > 0)) return null;
    var n = Math.round(s * logo.size);
    if ((n % 2) !== (s % 2)) n++;
    var a = (s - n) / 2, pad = logo.pad == null ? 1 : logo.pad;
    return { x: a, y: a, w: n, h: n, pad: pad, shape: logo.shape || 'square' };
  }
  function hiddenFn(area) {
    if (!area) return function () { return false; };
    var cx = area.x + area.w / 2, cy = area.y + area.h / 2, R = area.w / 2 + area.pad;
    return function (x, y) {
      var mx = x + 0.5, my = y + 0.5;
      if (area.shape === 'circle') { var dx = mx - cx, dy = my - cy; return dx * dx + dy * dy <= R * R; }
      return mx > cx - R && mx < cx + R && my > cy - R && my < cy + R;
    };
  }

  function eyeShapes(cx, cy, eye, ball, out) {

    var o = { x: cx, y: cy, w: 7, h: 7 }, i = { x: cx + 1, y: cy + 1, w: 5, h: 5 };
    var ro, ri;
    if (eye === 'rounded') { ro = [2, 2, 2, 2]; ri = [1.2, 1.2, 1.2, 1.2]; }
    else if (eye === 'circle') { ro = [3.5, 3.5, 3.5, 3.5]; ri = [2.5, 2.5, 2.5, 2.5]; }
    else if (eye === 'leaf') { ro = [3, 0, 3, 0]; ri = [2, 0, 2, 0]; }
    else { ro = [0, 0, 0, 0]; ri = [0, 0, 0, 0]; }
    out.push({ t: 'ring', k: 'eye', o: rr(o.x, o.y, o.w, o.h, ro), i: rr(i.x, i.y, i.w, i.h, ri) });
    var rb = ball === 'rounded' ? [0.9, 0.9, 0.9, 0.9] : ball === 'circle' ? [1.5, 1.5, 1.5, 1.5] : ball === 'leaf' ? [1.4, 0, 1.4, 0] : [0, 0, 0, 0];
    out.push(rr(cx + 2, cy + 2, 3, 3, rb, 'ball'));
  }

  function build(qr, opt) {
    opt = opt || {};
    var s = qr.size, m = qr.modules, body = opt.body || 'square', out = [];
    var area = logoArea(s, opt.logo), hid = hiddenFn(area), cleared = 0;

    var eyeAt = opt.noEyes ? function () { return false; } : function (x, y) { return inFinder(x, y, s); };

    function on(x, y) {
      if (x < 0 || y < 0 || x >= s || y >= s) return false;
      return m[y][x] && !eyeAt(x, y) && !hid(x, y);
    }
    var x, y, k;
    for (y = 0; y < s; y++) for (x = 0; x < s; x++) if (m[y][x] && !eyeAt(x, y) && hid(x, y)) cleared++;

    if (body === 'square') {

      for (y = 0; y < s; y++) for (x = 0; x < s; x++) {
        if (!on(x, y)) continue;
        for (k = x; on(k + 1, y); k++) {}
        out.push(rr(x, y, k - x + 1, 1, [0, 0, 0, 0], 'mod'));
        x = k;
      }
    } else if (body === 'bars-v' || body === 'bars-h') {
      var vert = body === 'bars-v', done = {};
      for (y = 0; y < s; y++) for (x = 0; x < s; x++) {
        if (!on(x, y) || done[x + ',' + y]) continue;
        var len = 1;
        while (vert ? on(x, y + len) : on(x + len, y)) { done[(vert ? x : x + len) + ',' + (vert ? y + len : y)] = true; len++; }
        var t = 0.8, g = (1 - t) / 2, rad = t / 2;
        out.push(vert ? rr(x + g, y + g, t, len - 2 * g, [rad, rad, rad, rad], 'mod') : rr(x + g, y + g, len - 2 * g, t, [rad, rad, rad, rad], 'mod'));
      }
    } else {
      for (y = 0; y < s; y++) for (x = 0; x < s; x++) {
        if (!on(x, y)) continue;
        var T = on(x, y - 1), B = on(x, y + 1), L = on(x - 1, y), R = on(x + 1, y);
        if (body === 'dots') out.push(rr(x + 0.05, y + 0.05, 0.9, 0.9, [0.45, 0.45, 0.45, 0.45], 'mod'));
        else if (body === 'gapped') out.push(rr(x + 0.1, y + 0.1, 0.8, 0.8, [0.12, 0.12, 0.12, 0.12], 'mod'));
        else if (body === 'diamond') out.push({ t: 'poly', k: 'mod', p: [[x + 0.5, y], [x + 1, y + 0.5], [x + 0.5, y + 1], [x, y + 0.5]] });
        else if (body === 'classy') {
          out.push(rr(x, y, 1, 1, [(!T && !L) ? 0.5 : 0, 0, (!B && !R) ? 0.5 : 0, 0], 'mod'));
        } else {
          out.push(rr(x, y, 1, 1, [(!T && !L) ? 0.5 : 0, (!T && !R) ? 0.5 : 0, (!B && !R) ? 0.5 : 0, (!B && !L) ? 0.5 : 0], 'mod'));
        }
      }
    }
    if (!opt.noEyes) {
      eyeShapes(0, 0, opt.eye, opt.ball, out);
      eyeShapes(s - 7, 0, opt.eye, opt.ball, out);
      eyeShapes(0, s - 7, opt.eye, opt.ball, out);
    }
    return { size: s, shapes: out, hidden: hid, logoBox: area, cleared: cleared };
  }

  function rrPath(o, ox, oy, sc) {
    var x = (o.x + ox) * sc, y = (o.y + oy) * sc, w = o.w * sc, h = o.h * sc, r = o.r || [0, 0, 0, 0];
    var a = Math.min(r[0] * sc, w / 2, h / 2), b = Math.min(r[1] * sc, w / 2, h / 2), c = Math.min(r[2] * sc, w / 2, h / 2), d = Math.min(r[3] * sc, w / 2, h / 2);
    function f(v) { return Math.round(v * 100) / 100; }
    return 'M' + f(x + a) + ' ' + f(y) + 'H' + f(x + w - b) + (b ? 'A' + f(b) + ' ' + f(b) + ' 0 0 1 ' + f(x + w) + ' ' + f(y + b) : '') +
      'V' + f(y + h - c) + (c ? 'A' + f(c) + ' ' + f(c) + ' 0 0 1 ' + f(x + w - c) + ' ' + f(y + h) : '') +
      'H' + f(x + d) + (d ? 'A' + f(d) + ' ' + f(d) + ' 0 0 1 ' + f(x) + ' ' + f(y + h - d) : '') +
      'V' + f(y + a) + (a ? 'A' + f(a) + ' ' + f(a) + ' 0 0 1 ' + f(x + a) + ' ' + f(y) : '') + 'Z';
  }
  function shapePath(sh, ox, oy, sc) {
    if (sh.t === 'rr') return rrPath(sh, ox, oy, sc);
    if (sh.t === 'ring') return rrPath(sh.o, ox, oy, sc) + rrPath(sh.i, ox, oy, sc);
    return 'M' + sh.p.map(function (q) { return ((q[0] + ox) * sc) + ' ' + ((q[1] + oy) * sc); }).join('L') + 'Z';
  }

  function toSVG(res, opt) {
    opt = opt || {};
    var mg = opt.margin == null ? 2 : opt.margin, sc = opt.scale || 10, total = (res.size + mg * 2) * sc;
    var col = { mod: opt.fg || '#111', eye: opt.eye || opt.fg || '#111', ball: opt.ball || opt.fg || '#111' };
    var d = { mod: '', eye: '', ball: '' };
    res.shapes.forEach(function (sh) { d[sh.k] += shapePath(sh, mg, mg, sc); });
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + total + '">';
    if (opt.bg !== null) s += '<rect width="' + total + '" height="' + total + '" fill="' + (opt.bg || '#fff') + '"/>';
    ['mod', 'eye', 'ball'].forEach(function (k) { if (d[k]) s += '<path fill="' + col[k] + '" fill-rule="evenodd" d="' + d[k] + '"/>'; });
    return s + '</svg>';
  }

  var api = { BODY: BODY, EYE: EYE, BALL: BALL, build: build, toSVG: toSVG, shapePath: shapePath, logoArea: logoArea };
  // Always publish on the global too: CEP runs with Node enabled, so `module` exists in the panel as well.
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.QRStyle = api;
}(typeof window !== 'undefined' ? window : this));
