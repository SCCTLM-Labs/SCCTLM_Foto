// Độ đậm liền mạch cho mọi họ font đủ bộ, kể cả font tĩnh.
// Mức ở giữa = kiểu mảnh hơn gần nhất + viền cùng màu + giãn chữ, nên chữ vẫn sửa được và không cần font mới.
(function (root) {
  'use strict';
  // Cụm dài đứng trước để "Extra Light" không bị hiểu là "Light"
  var X = '(?:extra|ultra|super|ex|x)[ -]?', S = '(?:semi|demi)[ -]?';
  var WORDS = [[X + '(?:black|heavy)', 950], [X + '(?:light|thin)', 200], [X + 'bold', 800], [S + 'light', 350], [S + 'bold', 600], ['hairline', 50], ['thin', 100], ['light', 300], ['medium', 500], ['bold', 700], ['heavy', 850], ['black', 900]];
  // Những từ này hay nằm trong tên riêng của font: chỉ tính khi ở tên kiểu
  var STYLE_ONLY = [['book', 380], ['demi', 600], ['fat', 1000], ['super', 1000], ['ultra', 950], ['regular|normal|roman', 400]];
  function strip(s, list, hit) {
    list.forEach(function (w) { s = s.replace(new RegExp('(^|[^a-z])(?:' + w[0] + ')(?![a-z])', 'g'), function (m, a) { hit(w[1], m.slice(a.length)); return a + ' '; }); });
    return s;
  }
  // { k: khoá nhóm, v: độ đậm theo tên, n: từ chỉ độ đậm }
  function split(f) {
    var v = null, n = '';
    function hit(x, w) { if (v === null || v === 400) { v = x; n = w; } }
    var sty = strip(strip(' ' + String(f.sty || '').toLowerCase().replace(/^\d{2,3}\s+/, ''), WORDS, hit), STYLE_ONLY, hit), fam = strip(String(f.fam).toLowerCase(), WORDS, hit);
    var k = (fam + ' ' + sty).replace(/(^|[^a-z])(?:italic|oblique|ita|it)(?![a-z])/g, '$1 ').replace(/[\s\-_]+/g, ' ').trim();
    return { k: k + (f.it ? '/i' : ''), v: v === null ? f.w || 400 : v, n: n };
  }
  function index(fonts) { var m = {}; fonts.forEach(function (f) { var x = split(f); f._k = x.k; f._v = x.v; f._n = x.n; (m[x.k] = m[x.k] || []).push(f); }); return m; }
  // Các kiểu cùng nhóm với f, chỉ khác độ đậm. Dưới 3 mức thì coi như không đủ bộ.
  function faces(map, f) {
    if (!f) return []; var vi = /\bvi\b/.test(f.cov || ''), seen = {};
    function id(x) { return x._v + x._n; }
    seen[id(f)] = f;
    (map[f._k] || []).forEach(function (x) { if (vi && !/\bvi\b/.test(x.cov || '')) return; var o = seen[id(x)]; if (!o || (o !== f && o.fam !== f.fam && x.fam === f.fam)) seen[id(x)] = x; });
    var l = Object.keys(seen).map(function (k) { return seen[k]; }).sort(function (a, b) { return a._v - b._v || a.w - b.w; });
    return l.length > 2 ? l : [];
  }
  // Số trên thanh: theo tên, trùng nhau thì tách ra, nên kiểu đậm hơn Black vượt quá 900
  function values(l) {
    var v = l.map(function (f) { return f._v; }).sort(function (a, b) { return a - b; }), i, j, k, end;
    for (i = 0; i < v.length; i = j) { j = i + 1; while (j < v.length && v[j] === v[i]) j++; end = j < v.length ? v[j] : v[i] + 50 * (j - i); for (k = i + 1; k < j; k++) v[k] = Math.round(v[i] + (end - v[i]) * (k - i) / (j - i)); }
    return v;
  }
  function plan(l, m) { // m: [{ ink, wide, grow }] đo được của từng kiểu; thiếu thì chỉ đi theo các kiểu có sẵn
    if (!m) return { l: l, v: values(l), em: null, tr: null };
    var o = l.map(function (f, i) { return { f: f, m: m[i] }; }).sort(function (a, b) { return a.m.ink - b.m.ink; }), em = [], tr = [], i, a, b;
    for (i = 0; i < o.length - 1; i++) { a = o[i].m; b = o[i + 1].m; em.push(a.grow > 0 ? Math.min(0.12, (b.ink - a.ink) / a.grow) : 0); tr.push((b.wide - a.wide) * 1000); }
    l = o.map(function (x) { return x.f; }); return { l: l, v: values(l), em: em, tr: tr };
  }
  // Vị trí trên thanh -> kiểu nền, độ dày viền (em) và giãn chữ thêm (1/1000 em)
  function at(p, v) {
    var i = 0, n = p.l.length, t; while (i < n - 2 && v >= p.v[i + 1]) i++;
    t = Math.max(0, Math.min(1, (v - p.v[i]) / (p.v[i + 1] - p.v[i])));
    if (!p.em) t = Math.round(t);
    if (t > 0.995) { i++; t = 0; } else if (t < 0.005) t = 0;
    return { f: p.l[i], v: Math.round(v), em: t ? Math.max(0.0001, Math.round(p.em[i] * t * 1e4) / 1e4) : 0, tr: t ? Math.round(p.tr[i] * t) : 0 };
  }
  function find(p, f, em) { // ngược lại: từ chữ đang có trong Photoshop về vị trí trên thanh
    var i = p.l.map(function (x) { return x.ps; }).indexOf(f.ps); if (i < 0) return p.v[0];
    return em > 0 && p.em && p.em[i] > 0 ? Math.round(p.v[i] + (p.v[i + 1] - p.v[i]) * Math.min(1, em / p.em[i])) : p.v[i];
  }
  function nearest(p, v) { var b = 0; p.v.forEach(function (x, i) { if (Math.abs(x - v) < Math.abs(p.v[b] - v)) b = i; }); return b; }

  /* Đo bằng canvas: tổng nét mực, bề rộng trung bình một chữ, và mực thêm được khi viền dày 1 em */
  var cv = null, TXT = 'Hamburgefonstiv', PX = 72;
  function measure(id, face) {
    if (!cv) { cv = document.createElement('canvas'); cv.width = 1100; cv.height = 140; cv = cv.getContext('2d', { willReadFrequently: true }); }
    var w = /"wght" (\d+)/.exec(face.vs || ''), TEST = 0.02;
    function ink(s) {
      cv.clearRect(0, 0, 1100, 140); cv.font = (w ? w[1] + ' ' : '') + PX + 'px "' + id + '"'; cv.lineJoin = 'miter'; cv.miterLimit = 4; cv.fillText(TXT, 20, 95);
      if (s) { cv.lineWidth = s * PX; cv.strokeText(TXT, 20, 95); }
      var d = cv.getImageData(0, 0, 1100, 140).data, n = 0; for (var i = 3; i < d.length; i += 4) n += d[i]; return n / 255 / PX / PX;
    }
    var a = ink(0); return { ink: a, wide: cv.measureText(TXT).width / PX / TXT.length, grow: (ink(TEST) - a) / TEST };
  }
  // Ba vạch dày dần: họ font có trục biến thiên
  var ICON = '<svg class="vf-ico" viewBox="0 0 16 16" role="img" aria-label="Variable Font"><title>Variable Font</title><path d="M2 3h1v10H2zM6 3h2v10H6zM11 3h3.5v10H11z"/></svg>';
  var api = { split: split, index: index, faces: faces, values: values, plan: plan, at: at, find: find, nearest: nearest, measure: measure, ICON: ICON };
  root.TypeWeight = api; if (typeof module === 'object' && module.exports) module.exports = api;
}(typeof window === 'object' ? window : globalThis));
