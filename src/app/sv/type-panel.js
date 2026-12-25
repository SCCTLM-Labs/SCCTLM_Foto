// Card Chữ (tab Font): gộp Character, OpenType, Glyphs của Illustrator và Text Swap.
(function (global) {
  'use strict';
  // Phân số thật, không phải ngày tháng
  var FRAC = '(^|[^\\d/])(?<!(?:ngày|từ|đến|tới|hết|lễ)\\s)(\\d{1,2}\\/\\d{1,2})(?![\\d/])';
  var doc = document, card = doc.getElementById('type-card'), F = global.TypeFeatures, H = global.TypeHost, W = global.TypeWeight;
  if (!card || !F || !H || !W) return;
  function $(id) { return doc.getElementById(id); }
  // Bốn box rời: Chữ, Đổi, Kiểu, Glyph. Box nào cũng có thể nằm ở tab khác hoặc cửa sổ riêng
  var cards = Array.prototype.slice.call(doc.querySelectorAll('.tp-card')), here = card;
  function all(q) { return doc.querySelectorAll(q.split(', ').map(function (x) { return '.tp-card ' + x; }).join(', ')); }
  function showing() { return cards.some(function (c) { return c.offsetParent !== null; }); }
  function each(l, fn) { Array.prototype.forEach.call(l, fn); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function plain(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase(); }
  function num(v) { return String(Math.round(v * 100) / 100).replace('.', ','); }


  /* ---------- Trạng thái ---------- */
  var KEY = 'scctlm.type.v1';
  var st = { fold: { sty: true, gly: true }, lock: false, recentFonts: [], recent: [], fav: [], mute: {}, vi: false, styled: false, fstar: false, ftags: [], scope: 'fam', blt: null, logos: [], vauto: false, vopen: false, vw: null };
  try { var sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv) for (var k0 in st) if (k0 !== 'fold' && sv[k0] !== undefined) st[k0] = sv[k0]; } catch (e) { /* dữ liệu cũ hỏng: dùng mặc định */ }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* đầy bộ nhớ */ } }
  var store = global.TypeStore.create(H.store);
  var sel = { ok: false, count: 0, kind: 'none', text: '', at: null };
  var fonts = [], byPs = {}, fams = [], groups = {}, styled = null;
  var cur = null; // { face, font, glyphs, gf }: font của chữ đang chọn, đã đọc xong

  function status(msg, kind) { // hiện ở box đang dùng; box Đổi có dòng báo riêng
    each(all('.tp-status'), function (x) { x.textContent = ''; });
    var e = here.offsetParent && here.querySelector('.tp-status') || $('tp-status'); e.textContent = msg || ''; e.className = 'rl-status tp-status' + (kind ? ' ' + kind : ''); }
  var CODES = { frame: 'Envelope cần chọn cả layer chữ, không bôi đen chữ.', two: 'Chọn layer chữ và một hình nằm trên cùng.', nosel: 'Chọn layer chữ trước.', nodoc: 'Chưa mở tài liệu nào.', offline: 'Chưa kết nối được Photoshop. Mở panel trong Photoshop rồi thử lại.',
    locked: 'Chữ đang chọn bị khoá hoặc ẩn.', layer: 'Layer đang khoá hoặc ẩn.', stale: 'Chữ vừa thay đổi, bấm lại lần nữa.', nohit: 'Không còn chỗ nào để đổi.', noink: 'Không đo được nét của chữ này.',
    bsrc: 'Không còn hình gốc của logo này. Kéo logo vào khung lại lần nữa.', braster: 'Logo này có ảnh bitmap bên trong. Bullet chỉ nhận vector.', brotate: 'Layer chữ đang xoay hoặc nghiêng, chưa gắn logo được.', bthread: 'Layer chữ nối nhau chưa gắn logo được.', bpath: 'Chữ chạy theo đường chưa gắn logo được.', bmany: 'Hơn 200 đoạn, nhiều quá. Chọn ít khung hơn.' };
  function why(r) { return r && (r.code === 'nofont' ? 'Photoshop chưa có font ' + r.name + '.' : CODES[r.code] || r.error) || 'Không áp được.'; }
  var saidAt = 0;
  function done(p, okMsg) {
    return p.then(function (r) {
      saidAt = Date.now();
      if (!r || !r.ok) status(why(r), 'err');
      else if (okMsg) status(typeof okMsg === 'function' ? okMsg(r) : okMsg, 'ok');
      return r;
    }, function (e) { status('Lỗi: ' + (e && e.message || e), 'err'); });
  }
  function where(r) { return r.kind === 'range' ? 'đoạn bôi đen' : r.count + ' layer chữ'; }
  // Chữ đang ở độ đậm giữa hai kiểu: cỡ, giãn và font phải đi cùng phần viền đã thêm
  function withMid(p) {
    var m = sel.at && sel.at.mid; if (!m || p.em !== undefined) return p;
    p = Object.assign({}, p);
    if (p.ps) { p.em = 0; if (p.tracking === undefined && sel.at.tracking !== null) p.tracking = sel.at.tracking; }
    else { if (p.size !== undefined) p.em = m.em; if (p.tracking !== undefined) p.tracking += m.tr; }
    return p;
  }
  function apply(patch, name) { patch = withMid(patch); return done(H.apply(patch), function (r) { return name + ' · ' + where(r) + (r.failed ? ', ' + r.failed + ' khung không áp được' : '') + (r.skipped ? ', bỏ qua ' + r.skipped + ' khung khoá hoặc ẩn' : ''); }); }

  /* ---------- Font ---------- */
  function cssId(ps) { return 'tp-' + String(ps).replace(/[^\w-]/g, '_'); }
  var loaded = {};
  function loadFace(face) {
    if (loaded[face.ps]) return loaded[face.ps];
    var id = cssId(face.ps), src = [face.full, face.ps].filter(Boolean).map(function (n) { return 'local("' + n.replace(/["\\]/g, '') + '")'; }).join(', ');
    var o = /"wght"/.test(face.vs || '') ? { weight: '1 1000' } : {}, ff = new FontFace(id, src, o);
    loaded[face.ps] = ff.load().catch(function () { return H.file(face).then(function (b) { return new FontFace(id, b, o).load(); }); })
      .then(function (x) { doc.fonts.add(x); return id; }, function () { return null; });
    return loaded[face.ps];
  }
  function fam(ps) { return '"' + cssId(ps) + '", "Segoe UI", sans-serif'; }
  function vary(el, face) { el.style.fontVariationSettings = face && face.vs || 'normal'; } // font biến thiên: file chỉ có một nét gốc, độ đậm đặt bằng trục
  function css(feats) { var o = Object.keys(feats || {}).filter(function (t) { return feats[t] !== null; }).map(function (t) { return '"' + t + '" ' + (feats[t] ? 1 : 0); }); return o.length ? o.join(', ') : 'normal'; }

  function openFont(ps) {
    var face = byPs[ps];
    if (!face) { cur = null; return Promise.resolve(); }
    if (cur && cur.face === face) return cur.ready;
    var me = cur = { face: face, font: null, glyphs: null, gf: null };
    me.ready = Promise.all([loadFace(face), H.file(face)]).then(function (r) {
      me.font = F.parse(r[1], face.i);
      var id = 'tg-' + String(ps).replace(/[^\w-]/g, '_');
      return new FontFace(id, F.glyphFont(r[1], face.i)).load().then(function (x) { doc.fonts.add(x); me.gf = id; }, function () { me.gf = null; });
    }).catch(function (e) { me.error = e; });
    return me.ready;
  }

  /* ---------- Khung xem trước ---------- */
  var stage = $('tp-stage'), big = $('tp-big');
  function sampleLine() { return (sel.text || 'Sáng tạo Việt Nam').split(/\r|\n/)[0].slice(0, 40) || 'Ag'; }
  function draw(o) {
    o = o || {};
    var at = sel.at || {}, ps = o.ps || at.ps, feats = Object.assign({}, at.feats, o.feats);
    big.textContent = o.text || sampleLine();
    big.style.fontFamily = o.gf ? '"' + o.gf + '"' : ps ? fam(ps) : '';
    vary(big, byPs[ps]);
    big.style.fontFeatureSettings = o.gf ? 'normal' : css(feats);
    var mid = o.mid || (!o.ps && !o.gf && at.mid) || { em: 0, tr: 0 }, gap = (at.tracking || 0) + mid.tr;
    big.style.letterSpacing = o.gf || !gap ? '' : gap / 1000 + 'em';
    big.style.webkitTextStroke = mid.em ? mid.em + 'em currentColor' : '';
    big.style.fontSize = '60px';
    var w = big.scrollWidth || 1, h = big.scrollHeight || 1, k = Math.min((stage.clientWidth - 28) / w, (stage.clientHeight - 34) / h, 1.5);
    big.style.fontSize = Math.max(10, Math.floor(60 * k)) + 'px';
    $('tp-cap').textContent = o.cap || (sel.kind === 'range' ? 'Đoạn bôi đen' : sel.count ? sel.count + ' layer chữ' : 'Chưa chọn chữ');
  }

  /* ---------- Chọn font ---------- */
  var pop = $('tp-pop'), shown = [], limit = 40, hot = -1;
  function famOf(ps) { var f = byPs[ps]; return f && fams[f._f]; }
  function buildFams() {
    var m = {}; fams = [];
    fonts.forEach(function (f) { byPs[f.ps] = f; var g = m[f.fam]; if (!g) { g = m[f.fam] = { name: f.fam, k: plain(f.fam + ' ' + (f.loc || '')), s: [] }; fams.push(g); } g.s.push(f); });
    groups = W.index(fonts.filter(function (f) { return byPs[f.ps] === f; })); // font cài hai nơi chỉ tính một
    fams.sort(function (a, b) { return (a.name.charAt(0) === '.') - (b.name.charAt(0) === '.') || a.name.localeCompare(b.name, 'vi', { numeric: true }); });
    fams.forEach(function (g, i) { g.s.sort(function (a, b) { return a.w - b.w || a.it - b.it; }); g.s.forEach(function (f) { f._f = i; }); g.vf = g.s.some(function (f) { return !!f.vs; }); g.main = g.s.filter(function (f) { return /^(regular|roman|book|normal)$/i.test(f.sty); })[0] || g.s[0]; });
  }
  function near(g, face) { // giữ độ đậm và nghiêng đang dùng khi đổi họ font
    if (!face) return g.main;
    return g.s.slice().sort(function (a, b) { return Math.abs(a.w - face.w) + (a.it === face.it ? 0 : 1000) - Math.abs(b.w - face.w) - (b.it === face.it ? 0 : 1000); })[0];
  }
  // Một dòng trong danh sách: { g: họ font, f: kiểu } — f chỉ có khi kiểu đó được lưu hoặc gắn nhãn riêng
  function styleOf(it) { return it.f || near(it.g, byPs[sel.at && sel.at.ps]); }
  function kindOf(it) { return it.f ? ['face', it.f.ps] : ['fam', it.g.name]; }
  function recOf(it) { var k = kindOf(it); return store.rec(k[0], k[1]); }
  function dots(tags) { return store.tags().filter(function (t) { return tags.indexOf(t.id) >= 0; }).map(function (t) { return '<i style="background:' + esc(t.color) + '"></i>'; }).join(''); }
  // Nút nhãn lấy màu nhãn đầu tiên; Yêu thích là nút sao riêng
  var STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.7l6.2-.9z"/></svg>';
  function favTitle(on) { return on ? 'Bỏ khỏi Yêu thích' : 'Thêm vào Yêu thích'; }
  function markColor(r) { return (store.tags().filter(function (t) { return r.tags.indexOf(t.id) >= 0; })[0] || {}).color || ''; }
  function markAttr(r) { var c = markColor(r); return c ? ' data-on style="--mk:' + esc(c) + '"' : ''; }
  function tagText(tags) { return plain(store.tags().filter(function (t) { return tags.indexOf(t.id) >= 0; }).map(function (t) { return t.name; }).join(' ')); }
  function renderPop(keep) {
    if (!keep) { limit = 40; hot = -1; }
    var q = plain($('tp-q').value).split(/\s+/).filter(Boolean), tagOn = st.ftags.filter(function (id) { return store.tags().some(function (t) { return t.id === id; }); });
    function mark(r) { return (!st.fstar || r.fav) && (!tagOn.length || tagOn.some(function (id) { return r.tags.indexOf(id) >= 0; })); }
    function text(it) { var tx = tagText(recOf(it).tags), nm = it.g.k + (it.f ? ' ' + plain(it.f.sty) : ''); return q.every(function (w) { return w.charAt(0) === '#' ? tx.indexOf(w.slice(1)) >= 0 : nm.indexOf(w) >= 0 || tx.indexOf(w) >= 0; }); }
    function can(f) { return (!st.vi || /\bvi\b/.test(f.cov)) && (!st.styled || !styled || styled[f.ps]); }
    var strict = st.fstar || tagOn.length, out = [], faces = [], total;
    fams.forEach(function (g) {
      var it = { g: g }; if (g.s.some(can) && mark(recOf(it)) && text(it)) { out.push(it); if (!strict) return; }
      if (strict || q.length) g.s.forEach(function (f) { var x = { g: g, f: f }, r = recOf(x); if ((r.fav || r.tags.length) && can(f) && mark(r) && text(x)) out.push(x); });
    });
    total = out.length; var secs = {};
    if (!q.length && !strict) { // Yêu thích, Gần đây, Tất cả
      store.saved('face').forEach(function (ps) { var f = byPs[ps]; if (f && can(f)) faces.push({ g: fams[f._f], f: f }); });
      var fav = out.filter(function (it) { return recOf(it).fav; }).concat(faces), rec = st.recentFonts.map(famOf).map(function (g) { return out.filter(function (it) { return it.g === g; })[0]; }).filter(function (it) { return it && fav.indexOf(it) < 0; });
      var rest = out.filter(function (it) { return fav.indexOf(it) < 0 && rec.indexOf(it) < 0; });
      if (fav.length) secs[0] = 'Yêu thích'; if (rec.length) secs[fav.length] = 'Gần đây'; if (fav.length + rec.length) secs[fav.length + rec.length] = 'Tất cả';
      out = fav.concat(rec, rest);
    }
    shown = out;
    var html = '', i, now = sel.at && sel.at.ps && famOf(sel.at.ps), it, r;
    for (i = 0; i < Math.min(limit, shown.length); i++) {
      it = shown[i]; r = recOf(it); if (secs[i]) html += '<div class="tp-sec">' + secs[i] + '</div>';
      html += '<div class="tp-it"><button type="button" class="tp-fam' + (it.g === now && !it.f ? ' on' : '') + '" data-i="' + i + '"><span></span>' + (it.g.vf ? W.ICON : '') + '<em class="tp-dots">' + dots(r.tags) + '</em><small>' + (it.f ? esc(it.f.sty) : it.g.s.length > 1 ? it.g.s.length + ' kiểu' : '') + '</small></button>' +
        '<button type="button" class="tp-act tp-star tp-star-it" data-star="' + i + '" aria-pressed="' + !!r.fav + '" title="' + favTitle(r.fav) + '" aria-label="Yêu thích">' + STAR + '</button>' +
        '<button type="button" class="tp-act tp-save-it" data-save="' + i + '" aria-haspopup="dialog"' + markAttr(r) + ' title="Gắn nhãn" aria-label="Gắn nhãn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="8" cy="8" r="1.4"/></svg></button></div>';
    }
    $('tp-list').innerHTML = html || '<div class="tp-empty">' + (strict && !q.length ? 'Chưa có font nào trong mục này. Bấm ngôi sao hoặc thẻ nhãn ở cuối dòng font để thêm.' : 'Không có font nào khớp.') + '</div>';
    each($('tp-list').querySelectorAll('.tp-fam'), function (b) {
      var x = shown[+b.getAttribute('data-i')], f = x.f || x.g.main, s = b.firstChild; s.textContent = x.g.name;
      loadFace(f).then(function (id) { if (id) { s.style.fontFamily = fam(f.ps); vary(s, f); } });
    });
    $('tp-found').textContent = total + (strict || q.length ? ' mục' : ' họ');
    [['tp-vi', 'vi'], ['tp-sty', 'styled'], ['tp-fstar', 'fstar']].forEach(function (x) { $(x[0]).setAttribute('aria-pressed', String(!!st[x[1]])); });
    $('tp-sty').hidden = !styled;
    $('tp-ftags').innerHTML = store.tags().map(function (t) { var on = st.ftags.indexOf(t.id) >= 0; return '<button type="button" class="tp-chip tp-dotchip" data-ftag="' + esc(t.id) + '" aria-pressed="' + on + '" title="Lọc nhãn ' + esc(t.name) + '" aria-label="' + esc(t.name) + '"><i style="background:' + esc(t.color) + '"></i>' + (on ? esc(t.name) : '') + '</button>'; }).join('');
  }

  /* ---------- Sao và nhãn màu ---------- */
  var tagAt = null, newColor = ''; // tagAt: font đang gắn nhãn, { g, f }
  function nowFont() { var f = byPs[sel.at && sel.at.ps]; return f ? { g: fams[f._f], f: f } : null; }
  function part(x) { return st.scope === 'face' ? { g: x.g, f: x.f } : { g: x.g }; }
  function nameOf(it) { return it.g.name + (it.f ? ' ' + it.f.sty : ''); }
  function guard(fn) { try { fn(); } catch (e) { status('Không ghi được kho nhãn: ' + e.message, 'err'); } }
  function renderMarks() {
    var x = nowFont(), a = x ? store.rec('fam', x.g.name) : null, b = x ? store.rec('face', x.f.ps) : null, on = x && (a.fav || b.fav);
    $('tp-tag').hidden = $('tp-star').hidden = !x; if (!x) return;
    $('tp-star').setAttribute('aria-pressed', String(!!on)); $('tp-star').title = favTitle(on);
    var c = markColor({ tags: a.tags.concat(b.tags) }); $('tp-tag').toggleAttribute('data-on', !!c); $('tp-tag').style.setProperty('--mk', c || 'transparent');
    $('tp-tagdots').innerHTML = dots(a.tags.concat(b.tags));
  }
  function renderTags() {
    if (!tagAt) return; var it = part(tagAt), r = recOf(it);
    $('tp-tag-name').textContent = nameOf(it);
    each($('tp-tags').querySelectorAll('[data-scope2]'), function (b) { var on = b.getAttribute('data-scope2') === st.scope; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); if (b.getAttribute('data-scope2') === 'face') b.textContent = 'Chỉ ' + tagAt.f.sty; });
    $('tp-taglist').innerHTML = '<button type="button" class="tp-tagrow" data-fav aria-pressed="' + !!r.fav + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.7l6.2-.9z"/></svg><span>Yêu thích</span><b></b></button>' + store.tags().map(function (t, i) { return '<button type="button" class="tp-tagrow" data-tagid="' + esc(t.id) + '" aria-pressed="' + (r.tags.indexOf(t.id) >= 0) + '"><i style="background:' + esc(t.color) + '"></i><span>' + esc(t.name) + '</span>' + (i < 9 ? '<kbd>' + (i + 1) + '</kbd>' : '') + '<b></b></button>'; }).join('');
    $('tp-swatch').innerHTML = store.PALETTE.map(function (c) { return '<button type="button" data-color="' + c + '" style="background:' + c + '" aria-label="Màu ' + c + '" aria-pressed="' + (c === newColor) + '"></button>'; }).join('');
  }
  function openTags(x) {
    $('tp-tags').hidden = !x; tagAt = x; $('tp-tag').setAttribute('aria-expanded', String(!!x)); if (!x) return;
    newColor = store.PALETTE[store.tags().length % store.PALETTE.length]; $('tp-tagname').value = ''; renderTags(); $('tp-tags').focus();
  }
  function setTag(id) { var k = kindOf(part(tagAt)); guard(function () { store.toggleTag(k[0], k[1], id); }); marksChanged(); }
  function addTag() { guard(function () { var n = $('tp-tagname').value.trim(); if (!n) { $('tp-tagname').focus(); return; } var t = store.addTag(n, newColor), k = kindOf(part(tagAt)); if (store.rec(k[0], k[1]).tags.indexOf(t.id) < 0) store.toggleTag(k[0], k[1], t.id); $('tp-tagname').value = ''; newColor = store.PALETTE[store.tags().length % store.PALETTE.length]; }); marksChanged(); }
  function marksChanged() { renderMarks(); if (tagAt) renderTags(); if (!pop.hidden) { var t = $('tp-list').scrollTop; renderPop(true); $('tp-list').scrollTop = t; } }
  function openPop(on) {
    pop.hidden = !on; $('tp-font').setAttribute('aria-expanded', String(!!on));
    if (on) { $('tp-q').value = ''; renderPop(); $('tp-list').scrollTop = 0; $('tp-q').focus(); } else { openTags(null); draw(); }
  }
  function useFace(face, more, name) {
    openPop(false); if (!face) return;
    st.recentFonts = [face.ps].concat(st.recentFonts.filter(function (p) { return famOf(p) !== famOf(face.ps); })).slice(0, 6); save();
    apply(Object.assign({ ps: face.ps, fam: face.fam, sty: face.sty }, more), name || face.fam + ' ' + face.sty);
  }
  function hover(i) {
    hot = i; each($('tp-list').querySelectorAll('.tp-fam'), function (b) { var on = +b.getAttribute('data-i') === i; b.classList.toggle('hot', on); if (on) b.scrollIntoView({ block: 'nearest' }); });
    var it = shown[i]; if (!it) return; var f = styleOf(it);
    loadFace(f).then(function () { if (hot === i && !pop.hidden) draw({ ps: f.ps, feats: {}, cap: it.g.name + ' ' + f.sty }); });
  }
  function renderFont() {
    var ps = sel.at && sel.at.ps, f = byPs[ps], s = $('tp-style'), g = f && famOf(ps);
    $('tp-font-name').textContent = f ? f.fam : ps === null && sel.count ? 'Nhiều font' : sel.at && sel.at.fam || ps || 'Font';
    $('tp-vf').hidden = !(g && g.vf); $('tp-vf').innerHTML = g && g.vf ? W.ICON : '';
    s.innerHTML = g ? g.s.map(function (x) { return '<option value="' + esc(x.ps) + '"' + (x === f ? ' selected' : '') + '>' + esc(x.sty) + '</option>'; }).join('') : '<option>—</option>';
    s.disabled = !g || g.s.length < 2;
    renderWght();
    renderMarks();
  }

  /* ---------- Ngăn Định dạng ---------- */
  // Mỗi ô: khóa, giá trị mặc định, bước, giới hạn
  var NUM = { size: [12, 1, 0.1, 1296], leading: [0, 1, 0, 1296], tracking: [0, 10, -1000, 10000], hs: [100, 1, 1, 10000], vs: [100, 1, 1, 10000], shift: [0, 1, -1296, 1296], rot: [0, 1, -360, 360] };
  var NAMES = { size: 'Cỡ', leading: 'Dòng', tracking: 'Giãn', kern: 'Kern', hs: 'Ngang', vs: 'Dọc', shift: 'Baseline', rot: 'Xoay' };
  var KERN = { metrics: 'Auto', optical: 'Optical', none: 'Tắt' };
  function calc(s, was) { // 16+2, 100/3, *1,2, +2 (cộng vào số đang có)
    s = String(s).replace(/,/g, '.').replace(/[^\d.+\-*/() ]/g, '').trim(); if (!s) return NaN;
    if (/^[*/+]/.test(s)) s = '(' + was + ')' + s;
    var t = s.match(/\d+\.?\d*|\.\d+|[+\-*/()]/g) || [], i = 0;
    function atom() { var x = t[i++], v; if (x === '-') return -atom(); if (x === '+') return atom(); if (x === '(') { v = sum(); i++; return v; } return parseFloat(x); }
    function mul() { var v = atom(); while (t[i] === '*' || t[i] === '/') { var o = t[i++], b = atom(); v = o === '*' ? v * b : v / b; } return v; }
    function sum() { var v = mul(); while (t[i] === '+' || t[i] === '-') { var o = t[i++], b = mul(); v = o === '+' ? v + b : v - b; } return v; }
    var r = sum(); return i >= t.length ? r : NaN;
  }
  var more = false;
  function lead() { var a = sel.at; return !a ? null : a.leading === 'auto' ? a.size * 1.2 : a.leading; }
  function setNum(key, v) {
    var d = NUM[key]; if (!isFinite(v)) { renderFmt(); return; }
    v = Math.max(d[2], Math.min(d[3], Math.round(v * 100) / 100));
    var p = {}, a = sel.at || {}; p[key] = v;
    if (key === 'size' && st.lock && a.size && lead()) p.leading = Math.round(v * lead() / a.size * 100) / 100;
    apply(p, NAMES[key] + ' ' + num(v));
  }
  function renderFmt() {
    var a = sel.at || {}, on = !!sel.at;
    each(all('[data-num]'), function (el) {
      var key = el.getAttribute('data-num'), v = a[key];
      el.disabled = !on; el.placeholder = on ? 'Nhiều' : '';
      if (el === doc.activeElement && el._typing) return;
      el.value = v === null || v === undefined ? '' : v === 'auto' ? 'Auto' : num(v);
    });
    $('tp-kern').disabled = !on; $('tp-kern').value = a.kern === undefined || a.kern === null ? '' : a.kern;
    var r = on && a.size && lead() ? Math.round(lead() / a.size * 100) : 0;
    each($('tp-leads').querySelectorAll('[data-lead]'), function (b) { var v = b.getAttribute('data-lead'); b.disabled = !on; b.setAttribute('aria-pressed', String(on && (v === 'auto' ? a.leading === 'auto' : a.leading !== 'auto' && +v === r))); });
    $('tp-lock').setAttribute('aria-pressed', String(st.lock)); $('tp-lock-t').textContent = r ? r + '%' : '—'; $('tp-lock').disabled = !on;
    each(all('[data-flag]'), function (b) { var q = b.getAttribute('data-flag').split(':'); b.disabled = !on; b.setAttribute('aria-pressed', String(q[1] ? a[q[0]] === q[1] : !!a[q[0]])); });
    each(all('[data-just]'), function (b) { b.disabled = !on; b.setAttribute('aria-pressed', String(on && a.just === b.getAttribute('data-just'))); });
    each(all('[data-list]'), function (b) { b.disabled = !on; b.setAttribute('aria-pressed', String(on && (a.list === 'logo' ? 'bullet' : a.list) === b.getAttribute('data-list'))); });
    each(all('[data-env], [data-pmenu]'), function (b) { b.disabled = !on; });
    each(all('[data-ink]'), function (b) { b.disabled = !on; });
    var m = $('tp-more-btn').hidden ? false : more; $('tp-more').hidden = !m; $('tp-more-btn').setAttribute('aria-expanded', String(m));
  }

  /* ---------- Độ đậm: mọi họ đủ bộ ---------- */
  var plan = null, plans = {}, pos = 0;
  function wName(f) { return f._n && !/^(regular|normal|roman)$/.test(f._n) ? f._n.replace(/(^|[\s-])[a-z]/g, function (c) { return c.toUpperCase(); }) : 'Regular'; }
  function renderWght() {
    var f = byPs[sel.at && sel.at.ps], l = W.faces(groups, f); $('tp-wght').hidden = !l.length; if (!l.length) { plan = null; return; }
    var key = l.map(function (x) { return x.ps; }).join('|');
    if (!plans[key]) {
      plans[key] = W.plan(l);
      Promise.all(l.map(loadFace)).then(function (ids) {
        if (ids.indexOf(null) >= 0) return; // có kiểu không nạp được: thanh vẫn chạy theo các kiểu có sẵn
        plans[key] = W.plan(l, l.map(function (x, i) { return W.measure(ids[i], x); }));
        if (!wheel.on && $('tp-wght').getAttribute('data-k') === key) { renderWght(); renderFmt(); draw(); }
      });
    }
    plan = plans[key]; $('tp-wght').setAttribute('data-k', key);
    var a = sel.at, em = a.em > 0 ? a.em : 0, n = plan.v.length - 1, lo = plan.v[0], w = $('tp-w');
    pos = W.find(plan, f, em); a.mid = null;
    if (em && plan.em) { var x = W.at(plan, pos); a.mid = { em: em, tr: x.f === f ? x.tr : 0, v: pos }; if (a.raw === undefined) a.raw = a.tracking; a.tracking = a.raw === null ? null : a.raw - a.mid.tr; }
    w.min = lo; w.max = plan.v[n];
    [['tp-w0', 0], ['tp-w1', n]].forEach(function (q) { var b = $(q[0]), x = plan.l[q[1]]; b.textContent = wName(x); b.title = x.fam + ' ' + x.sty; });
    $('tp-wdots').innerHTML = plan.v.map(function (v) { return '<i style="left:' + (v - lo) / (plan.v[n] - lo) * 100 + '%"></i>'; }).join('');
    showW(pos);
  }
  function showW(v) {
    var w = $('tp-w'), x = W.at(plan, v), n = plan.v.length - 1; pos = v; w.value = v;
    w.style.setProperty('--p', (v - plan.v[0]) / (plan.v[n] - plan.v[0]) * 100 + '%'); $('tp-wn').textContent = Math.round(v);
    w.setAttribute('aria-valuetext', wLabel(x)); if (byPs[sel.at.ps]._f === x.f._f) $('tp-style').value = x.f.ps; return x;
  }
  function wLabel(x) { return x.f.fam + ' ' + (x.em ? wName(x.f) + ' ' + x.v : x.f.sty); }
  function peekW(v) { var x = showW(v), p = plan; wheel.on = 1; loadFace(x.f).then(function () { if (wheel.on && pos === v && plan === p) draw({ ps: x.f.ps, mid: x, cap: wLabel(x) }); }); }
  function useW(v) {
    if (!plan) return; var x = W.at(plan, v), a = sel.at, own = a.em === 'own' || a.em === null;
    if (x.em && own) { x = W.at(plan, plan.v[W.nearest(plan, v)]); }
    if (x.f.ps === a.ps && x.em === (a.mid ? a.mid.em : 0)) { back(); return; }
    var p = x.em ? { em: x.em } : {}; if (x.em && a.tracking !== null) p.tracking = a.tracking + x.tr;
    useFace(x.f, p, wLabel(x) + (own && x.v !== Math.round(v) ? ' (chữ có viền hoặc màu riêng nên dừng ở kiểu gần nhất)' : ''));
  }

  /* ---------- Snap to Glyph, đoạn văn, envelope ---------- */
  var snapSt = null;
  function renderSnap() {
    $('tp-snap').setAttribute('aria-checked', String(!!(snapSt && snapSt.on))); $('tp-snap').disabled = !snapSt;
    each(all('[data-snap]'), function (b) { b.disabled = !snapSt; b.setAttribute('aria-pressed', String(!!(snapSt && snapSt.on && snapSt[b.getAttribute('data-snap')]))); });
  }
  function readSnap() { return H.snap().then(function (r) { snapSt = r && r.ok ? r.snap : null; renderSnap(); }, function () {}); }
  function setSnap(p, name) { done(H.snap(p), function (r) { snapSt = r.snap; renderSnap(); return name; }); }
  // [giá trị, tên, mẫu]
  var MENUS = { bullet: [['\u2022', 'Chấm tròn', '•'], ['\u2013', 'Gạch ngang', '–'], ['\u2713', 'Dấu tích', '✓'], ['\u25a0', 'Ô vuông', '■'], ['', 'Bỏ bullet', '']],
    num: [['1', '1. 2. 3.', '1.'], ['01', '01. 02. 03.', '01.'], ['a', 'a. b. c.', 'a.'], ['A', 'A. B. C.', 'A.'], ['', 'Bỏ đánh số', '']],
    env: [['warpArc', 'Arc', ''], ['warpArcLower', 'Arc Lower', ''], ['warpArcUpper', 'Arc Upper', ''], ['warpArch', 'Arch', ''], ['warpBulge', 'Bulge', ''], ['warpShellLower', 'Shell Lower', ''], ['warpShellUpper', 'Shell Upper', ''], ['warpFlag', 'Flag', ''], ['warpWave', 'Wave', ''], ['warpFish', 'Fish', ''], ['warpRise', 'Rise', ''], ['warpFisheye', 'Fisheye', ''], ['warpInflate', 'Inflate', ''], ['warpSqueeze', 'Squeeze', ''], ['warpTwist', 'Twist', ''], ['off', 'Bỏ Warp', '']] };
  if (H.bullet) MENUS.bullet.unshift(['logo', 'Logo hoặc vector…', '◆']);
  var blt = global.TypeBullet.create({ st: st, save: save, host: H.bullet, native: !H.demo, status: status, done: done,
    font: function (el, ps) { var f = byPs[ps]; if (f) loadFace(f).then(function (id) { if (id) { el.style.fontFamily = fam(f.ps); vary(el, f); } }); } });
  MENUS.bal = [['0', 'Tự động', ''], ['2', '2 dòng', ''], ['3', '3 dòng', ''], ['4', '4 dòng', ''], ['-1', 'Gộp lại, bỏ chia dòng', '']];
  // Bề rộng chữ đo bằng chính font đang dùng, tính theo pt
  var wrp = global.TypeWrap.create({ st: st, save: save, host: H.wrap, status: status, done: done, measure: function (f) {
    var face = byPs[f.ps], c = doc.createElement('canvas').getContext('2d');
    return Promise.resolve(face ? loadFace(face) : null).then(function (id) {
      c.font = '100px ' + (id ? '"' + id + '", ' : '') + '"Segoe UI", sans-serif';
      return function (s) { if (f.caps === 'all') s = s.toUpperCase(); return (c.measureText(s).width / 100 * f.size + Array.from(s).length * f.size * (f.tracking || 0) / 1000) * (f.hs || 100) / 100; };
    });
  } });
  st.bullet = st.bullet || '\u2022'; st.num = st.num || '1';
  function openMenu(k, b) {
    var m = $('tp-pmenu'), was = m.hidden ? '' : m.getAttribute('data-k'); closeMenu(); if (!k || k === was) return;
    m.setAttribute('data-k', k); m.innerHTML = MENUS[k].map(function (x, i) { return '<button type="button" role="menuitem" data-mi="' + i + '"><b>' + x[2] + '</b><span>' + x[1] + '</span></button>'; }).join('');
    m.style.top = Math.round(b.getBoundingClientRect().bottom - m.parentNode.getBoundingClientRect().top) + 'px'; // ngay dưới nút vừa bấm
    m.hidden = false; b.setAttribute('aria-expanded', 'true'); m.firstChild.focus();
  }
  function closeMenu() { $('tp-pmenu').hidden = true; each(all('[data-pmenu]'), function (b) { b.setAttribute('aria-expanded', 'false'); }); }
  function setList(v, name) { done(H.para({ list: v }), function (r) { return name + ' · ' + r.count + ' đoạn'; }); }
  function envelope(k, name) { done(H.envelope({ k: k }), function (r) { return r.note || name.replace('…', '') + ' · ' + r.count + ' đối tượng'; }); }

  /* ---------- Ngăn Kiểu ---------- */
  // Chỉ những tính năng script của Illustrator bật được. [tên, tên trong Illustrator, chữ mẫu]
  var LABEL = {
    liga: ['Nối chữ', 'Standard Ligatures', 'office'], dlig: ['Nối chữ hiếm', 'Discretionary Ligatures', 'action'], calt: ['Theo ngữ cảnh', 'Contextual Alternates', ''],
    swsh: ['Nét bay', 'Swash', ''], salt: ['Kiểu khác', 'Stylistic Alternates', ''], titl: ['Chữ tiêu đề', 'Titling Alternates', ''],
    frac: ['Phân số', 'Fractions', '1/2'], ordn: ['Số thứ tự', 'Ordinals', '1st 2nd'], onum: ['Số cổ', 'Oldstyle Figures', '12345'], lnum: ['Số cao đều', 'Lining Figures', '12345'],
    tnum: ['Số thẳng cột', 'Tabular Figures', '10:41'], pnum: ['Số khít', 'Proportional Figures', '10:41'], smcp: ['Hoa nhỏ', 'Small Caps', 'Aa'], sups: ['Số mũ thật', 'Superscript', 'm2'], subs: ['Chỉ số dưới thật', 'Subscript', 'H2O'], ornm: ['Hoa văn', 'Ornaments', '']
  };
  var DEFON = { liga: true, calt: true }, PAIR = { onum: 'lnum', lnum: 'onum', tnum: 'pnum', pnum: 'tnum' };
  function canUse(tg) { return !!LABEL[tg] || /^ss(0[1-9]|1\d|20)$/.test(tg); }
  function isOn(tg) { var f = sel.at && sel.at.feats || {}; return f[tg] === undefined ? !!DEFON[tg] : f[tg]; }
  function labelOf(tg) { var f = cur && cur.font && cur.font.feats[tg]; return LABEL[tg] ? LABEL[tg][0] : f && f.name || 'Set ' + (+tg.slice(2)); }
  function sampleFor(tg) { // từ đầu tiên bị đổi; không có thì lấy chữ của chính tính năng đó
    var h = F.hits(cur.font, tg, sel.text), cs = Array.from(sel.text.normalize('NFC')), a, b;
    if (h.length) { a = b = h[0]; while (a > 0 && !/\s/.test(cs[a - 1])) a--; while (b < cs.length && !/\s/.test(cs[b])) b++; if (b - a > 12) { a = Math.max(a, h[0] - 5); b = Math.min(b, a + 12); } return { t: cs.slice(a, b).join(''), hit: h.length }; }
    var s = LABEL[tg] && LABEL[tg][2] || '', f = cur.font.feats[tg];
    if (!s) { var by = []; cur.font.cmap.forEach(function (g, cp) { if (by.length < 60 && cp < 0x3000 && cp > 32 && (f.sub.has(g) || f.lig.has(g))) by.push(String.fromCodePoint(cp)); }); s = by.filter(function (c) { return /[A-Za-z]/.test(c); }).slice(0, 4).join('') || by.slice(0, 4).join('') || 'Ag'; }
    return { t: s, hit: 0 };
  }
  function renderSty() {
    var box = $('tp-tiles'), c = cur, head = $('tp-sty-head');
    if (!c || !c.font) { box.innerHTML = ''; head.innerHTML = '<span>' + (sel.at && sel.at.ps === null ? 'Chữ đang chọn dùng nhiều font. Chọn từng font để xem kiểu.' : sel.at && sel.at.ps && !byPs[sel.at.ps] ? 'Font này chưa có trong danh sách của Font Lab.' : c && c.error ? 'Không đọc được file font này.' : sel.count ? 'Đang đọc font…' : 'Chọn chữ để xem các kiểu của font.') + '</span>'; return; }
    var tags = Object.keys(c.font.feats).filter(function (t) { var f = c.font.feats[t]; return canUse(t) && (f.sub.size || f.lig.size || f.ctx); });
    if (!tags.length) { box.innerHTML = ''; head.innerHTML = '<span>' + esc(c.face.fam) + ' không có kiểu chữ riêng nào.</span>' + (styled ? '<button type="button" class="tp-link" id="tp-find-sty">Tìm font có kiểu</button>' : ''); return; }
    var list = tags.map(function (t) { var s = sampleFor(t); return { t: t, s: s.t, hit: s.hit || (c.font.feats[t].ctx && !c.font.feats[t].sub.size ? 0.5 : 0) }; });
    list.sort(function (a, b) { return (b.hit > 0) - (a.hit > 0) || (/^ss/.test(a.t)) - (/^ss/.test(b.t)) || (a.t < b.t ? -1 : 1); });
    var on = list.filter(function (x) { return isOn(x.t) && !DEFON[x.t]; }).length, first0 = -1;
    head.innerHTML = '<span>' + list.length + ' kiểu trong font' + (on ? ' · đang bật ' + on : '') + '</span>' + (on ? '<button type="button" class="tp-link" id="tp-sty-off">Tắt hết</button>' : '');
    box.innerHTML = list.map(function (x, i) {
      if (!x.hit && first0 < 0) first0 = i;
      return (i && first0 === i ? '<div class="tp-sec">Không đổi chữ đang chọn</div>' : '') + '<button type="button" class="tp-tile' + (x.hit ? '' : ' dim') + '" data-tag="' + x.t + '" aria-pressed="' + !!isOn(x.t) + '" title="' + esc((LABEL[x.t] ? LABEL[x.t][1] : 'Stylistic Set ' + (+x.t.slice(2))) + ' (' + x.t + ')') + '"><span class="tp-smp"></span><small>' + esc(labelOf(x.t)) + '</small></button>';
    }).join('');
    each(box.querySelectorAll('.tp-tile'), function (b) {
      var x = list.filter(function (y) { return y.t === b.getAttribute('data-tag'); })[0], s = b.firstChild, f = Object.assign({}, sel.at.feats); f[x.t] = true; if (PAIR[x.t]) delete f[PAIR[x.t]];
      s.textContent = x.s; s.style.fontFamily = fam(c.face.ps); vary(s, c.face); s.style.fontFeatureSettings = css(f); s.style.fontSize = '26px';
      var k = Math.min(1, (b.clientWidth - 14) / (s.scrollWidth * (x.s.length > 2 ? 1.15 : 1) || 1)); s.style.fontSize = Math.max(11, Math.floor(26 * k)) + 'px';
    });
  }
  function toggleFeat(tg) { var f = {}; f[tg] = !isOn(tg); if (f[tg] && PAIR[tg]) f[PAIR[tg]] = false; apply({ feats: f }, (f[tg] ? 'Bật ' : 'Tắt ') + labelOf(tg)); }

  /* ---------- Ngăn Glyph ---------- */
  var CATS = [['sel', 'Đang chọn'], ['all', 'Tất cả'], ['vi', 'Việt'], ['num', 'Số'], ['cur', 'Tiền tệ'], ['pun', 'Dấu câu'], ['arr', 'Mũi tên'], ['sym', 'Ký hiệu'], ['lig', 'Nối chữ'], ['raw', 'Không mã']];
  var ALIAS = { 'mui ten': /[\u2190-\u21ff\u27f0-\u27ff]/, 'do': /[°]/, 'nhan': /[×✕✖]/, 'chia': /[÷]/, 'phan tram': /[%‰]/, 'ban quyen': /[©]/, 'thuong hieu': /[®™]/, 'dong': /[₫]/, 'euro': /[€]/, 'do la': /[$]/, 'sao': /[★☆✦✧✩✪*]/, 'tim': /[♥♡❤]/, 'cham': /[•·…●]/, 'gach': /[‐-―_-]/, 'nhay': /["'‘’“”„«»‹›]/, 'phan so': /[¼-¾⅐-⅞]/, 'mu': /[²³¹⁰-⁹]/, 'cong tru': /[±]/, 'vo cuc': /[∞]/, 'tich': /[✓✔☑]/ };
  var VI = /^[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]$/i;
  var g = { cat: 'sel', list: [], cols: 6, cell: 44, pin: null, raf: 0 }, boxCache = {};
  function ch(e) { return e.cp === undefined ? '' : String.fromCodePoint(e.cp); }
  function route(e) { // cách chèn mà vẫn là chữ
    if (e.cp !== undefined && !(e.cp >= 0xE000 && e.cp <= 0xF8FF && e.via.some(ok))) return { text: ch(e) };
    function ok(v) { return canUse(v.tag) && v.n === 1; }
    var v = e.via.filter(ok).sort(function (a, b) { return inSel(b.base) - inSel(a.base); })[0];
    return v ? { text: v.base, tag: v.tag } : null;
  }
  function inSel(b) { return sel.text.indexOf(b) >= 0 ? 1 : 0; }
  function inCat(e, c) {
    var s = ch(e);
    switch (c) {
      case 'sel': return e.via.some(function (v) { return inSel(v.base); });
      case 'vi': return VI.test(s); case 'num': return /\p{N}/u.test(s); case 'cur': return /\p{Sc}/u.test(s); case 'pun': return /\p{P}/u.test(s);
      case 'arr': return ALIAS['mui ten'].test(s); case 'sym': return /[\p{Sm}\p{So}\p{Sk}]/u.test(s); case 'lig': return e.via.some(function (v) { return v.lig; });
      case 'raw': return e.cp === undefined || (e.cp >= 0xE000 && e.cp <= 0xF8FF);
    }
    return true;
  }
  function find(e, q, p) {
    var s = ch(e), one = Array.from(q).length === 1;
    if (one) return plain(s) === p || e.via.some(function (v) { return !v.lig && plain(v.base) === p; });
    var hex = /^(?:u\+|0x)?([0-9a-f]{4,6})$/i.exec(q); if (hex && e.cp === parseInt(hex[1], 16)) return true;
    if (s && Object.keys(ALIAS).some(function (a) { return a.indexOf(p) === 0 && ALIAS[a].test(s); })) return true;
    return (cur.font.names[e.g] || '').toLowerCase().indexOf(q.toLowerCase()) >= 0 || e.via.some(function (v) { return v.lig && v.base.toLowerCase() === q.toLowerCase(); });
  }
  function glyphReady() { return cur && cur.font; }
  function filterGly() {
    if (!glyphReady()) { g.list = []; return; }
    if (!cur.glyphs) cur.glyphs = F.glyphs(cur.font);
    var q = $('tp-gq').value.trim(), p = plain(q);
    var count = {}; CATS.forEach(function (c) { count[c[0]] = 0; });
    cur.glyphs.forEach(function (e) { CATS.forEach(function (c) { if (inCat(e, c[0])) count[c[0]]++; }); });
    if (g.cat === 'sel' && !count.sel && !g.byHand) g.now = 'all'; else g.now = g.cat;
    g.list = q ? cur.glyphs.filter(function (e) { return find(e, q, p); }) : cur.glyphs.filter(function (e) { return inCat(e, g.now); });
    if (q.length === 1) g.list.sort(function (a, b) { return (ch(b) === q) - (ch(a) === q) || (a.cp || 1e9) - (b.cp || 1e9); });
    $('tp-cats').innerHTML = CATS.filter(function (c) { return count[c[0]]; }).map(function (c) { return '<button type="button" class="tp-chip" data-cat="' + c[0] + '" aria-pressed="' + (!q && c[0] === g.now) + '">' + c[1] + ' <small>' + count[c[0]] + '</small></button>'; }).join('');
  }
  var cv = doc.createElement('canvas').getContext('2d');
  function fit(e, box) { // co để thấy trọn nét dài, đặt giữa ô
    var k = cur.gf + e.g, b = boxCache[k], s = cur.gf ? String.fromCodePoint(F.PUA + e.g) : ch(e);
    if (!b) { cv.font = '100px ' + (cur.gf ? '"' + cur.gf + '"' : fam(cur.face.ps)); var m = cv.measureText(s); b = boxCache[k] = { l: -m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent, w: m.width }; }
    var W = b.r - b.l, Hh = b.a + b.d, z = Math.min(0.27, (box - 10) / 100 / 1, W ? (box - 8) / W : 1, Hh ? (box - 8) / Hh : 1);
    return { s: s, z: z * 100, x: box / 2 - (b.l + W / 2) * z, y: box / 2 + (b.a - Hh / 2) * z };
  }
  function cellSvg(e, box) { var f = fit(e, box); return '<svg viewBox="0 0 ' + box + ' ' + box + '" aria-hidden="true"><text x="' + f.x.toFixed(1) + '" y="' + f.y.toFixed(1) + '" font-size="' + f.z.toFixed(1) + '">' + esc(f.s) + '</text></svg>'; }
  function cellFam() { return cur.gf ? '"' + cur.gf + '"' : fam(cur.face.ps); }
  function favKey(e) { return cur.face.ps + '#' + e.g; }
  function glyTitle(e) { var n = cur.font.names[e.g], r = route(e); return [ch(e) || n || 'Glyph ' + e.g, e.cp !== undefined ? 'U+' + ('000' + e.cp.toString(16).toUpperCase()).slice(-Math.max(4, e.cp.toString(16).length)) : '', n && ch(e) ? n : '', r && r.tag ? 'từ “' + r.text + '” · ' + labelOf(r.tag) : '', r ? '' : 'chỉ chèn được dạng nét'].filter(Boolean).join(' · '); }
  function paintGrid() {
    g.raf = 0; var sc = $('tp-grid'), inn = $('tp-grid-in'); if (!glyphReady() || !sc.clientWidth) { inn.innerHTML = ''; return; }
    g.cols = Math.max(5, Math.floor(sc.clientWidth / 46)); g.cell = Math.floor(sc.clientWidth / g.cols);
    var rows = Math.ceil(g.list.length / g.cols), a = Math.max(0, Math.floor(sc.scrollTop / g.cell) - 2), b = Math.min(rows, Math.ceil((sc.scrollTop + sc.clientHeight) / g.cell) + 2), html = '', i, r;
    inn.style.height = rows * g.cell + 'px'; inn.style.fontFamily = cellFam(); vary(inn, cur.face);
    for (i = a * g.cols; i < Math.min(b * g.cols, g.list.length); i++) {
      r = route(g.list[i]);
      html += '<button type="button" class="tp-gl' + (r ? '' : ' raw') + (st.fav.indexOf(favKey(g.list[i])) >= 0 ? ' fav' : '') + '" data-gi="' + i + '" aria-label="' + esc(glyTitle(g.list[i])) + '" style="left:' + (i % g.cols) * g.cell + 'px;top:' + Math.floor(i / g.cols) * g.cell + 'px;width:' + (g.cell - 3) + 'px;height:' + (g.cell - 3) + 'px">' + cellSvg(g.list[i], g.cell - 3) + '</button>';
    }
    inn.innerHTML = html || '<div class="tp-empty">' + (g.now === 'sel' && !$('tp-gq').value ? 'Chữ đang chọn không có biến thể.' : 'Không tìm thấy glyph nào trong font này.') + '</div>';
  }
  function schedule() { if (!g.raf) g.raf = requestAnimationFrame(paintGrid); }
  function renderQuick() {
    var out = '', pick = function (l, cls) { return l.map(function (k) { var a = k.lastIndexOf('#'), e; if (!glyphReady() || k.slice(0, a) !== cur.face.ps) return ''; e = cur.glyphs[+k.slice(a + 1) - 1]; return e ? '<button type="button" class="tp-gl ' + cls + (route(e) ? '' : ' raw') + '" data-g="' + e.g + '" aria-label="' + esc(glyTitle(e)) + '">' + cellSvg(e, 34) + '</button>' : ''; }).join(''); };
    if (glyphReady() && cur.glyphs) { var f = pick(st.fav, 'fav'), r = pick(st.recent.filter(function (k) { return st.fav.indexOf(k) < 0; }), ''); out = f + r; $('tp-quick').style.fontFamily = cellFam(); vary($('tp-quick'), cur.face); }
    $('tp-quick').innerHTML = out; $('tp-quick').hidden = !out;
  }
  function renderGly(top) { filterGly(); renderQuick(); if (top) $('tp-grid').scrollTop = 0; info(null); paintGrid(); }
  function info(e) {
    var r = e && route(e); g.pin = e;
    $('tp-ginfo').textContent = e ? glyTitle(e) : glyphReady() ? g.list.length + ' glyph · bấm để chèn, chuột phải để thêm Yêu thích' : sel.at && sel.at.ps && !byPs[sel.at.ps] ? 'Font này chưa có trong danh sách của Font Lab.' : sel.count ? 'Đang đọc font…' : 'Chọn chữ để xem glyph của font.';
    $('tp-raw').hidden = !e || !!r || !g.click;
  }
  function entryAt(b) { return b.hasAttribute('data-gi') ? g.list[+b.getAttribute('data-gi')] : cur.glyphs[+b.getAttribute('data-g') - 1]; }
  function showGl(e) { info(e); draw(cur.gf ? { gf: cur.gf, text: String.fromCodePoint(F.PUA + e.g), cap: glyTitle(e) } : { text: ch(e) || (e.via[0] || {}).base, cap: glyTitle(e) }); }
  function used(e) { var k = favKey(e); st.recent = [k].concat(st.recent.filter(function (x) { return x !== k; })).slice(0, 24); save(); renderQuick(); }
  function insertGl(e) {
    var r = route(e); g.click = !r; info(e);
    if (!r) { status('Glyph này không bật được bằng tính năng nào của font. Bấm “Chèn dạng nét” để lấy hình vector.'); return; }
    done(H.insert({ text: r.text, tag: r.tag || '' }), function (x) { used(e); return x.mode === 'variant' ? 'Đổi ' + x.n + ' chữ “' + r.text + '” sang ' + labelOf(r.tag) : x.mode === 'replace' ? 'Đã thay chữ bôi đen' : x.mode === 'caret' ? 'Đã chèn vào chỗ con trỏ' : 'Đã chèn vào cuối ' + x.count + ' layer chữ'; });
  }

  /* ---------- Gợi ý ---------- */
  function tips() {
    var a = sel.at, out = [], t = sel.text; if (!a || !cur || !cur.font) return out;
    var miss = F.missing(cur.font, t);
    if (miss.length) out.push({ k: 'miss', t: 'Font thiếu ' + miss.slice(0, 5).join(' ') + (miss.length > 5 ? '…' : ''), b: 'Tìm font đủ dấu', f: function () { st.vi = true; save(); openPop(true); } });
    var lines = t.split(/\r|\n/), L = lead();
    if (lines.length > 1 && a.size && L) {
      cv.font = '100px ' + fam(a.ps); var need = 0, i, m = lines.map(function (x) { return cv.measureText(x || ' '); });
      for (i = 1; i < m.length; i++) need = Math.max(need, m[i - 1].actualBoundingBoxDescent + m[i].actualBoundingBoxAscent);
      need = need / 100 * a.size * (a.vs || 100) / 100;
      if (need > L * 1.005) { var to = Math.ceil((need + a.size * 0.04) * 2) / 2; out.push({ k: 'lead', t: 'Dấu chạm dòng trên', b: 'Dòng ' + num(to), f: function () { apply({ leading: to }, 'Dòng ' + num(to)); } }); }
    }
    var has = function (x) { return cur.font.feats[x] && (a.feats || {})[x] !== null; }; // null: đã bật cho một phần
    if (has('frac') && !isOn('frac') && new RegExp(FRAC, 'i').test(t)) out.push({ k: 'frac', t: 'Có phân số trong chữ', b: 'Bật Phân số', f: function () { done(H.insert({ match: FRAC, tag: 'frac' }), 'Đã bật Phân số cho phần số'); } });
    if (has('tnum') && !isOn('tnum') && lines.filter(function (x) { return /\d[\d.,]*\D{0,3}$/.test(x); }).length > 1) out.push({ k: 'tnum', t: 'Cột số chưa thẳng hàng', b: 'Số thẳng cột', f: function () { apply({ feats: { tnum: true, pnum: false } }, 'Bật Số thẳng cột'); } });
    return out.filter(function (x) { return !st.mute[x.k]; });
  }
  var tip = null;
  function renderTip() { var l = tips(); tip = l[0] || null; $('tp-tip').hidden = !tip; if (tip) { $('tp-tip-t').textContent = tip.t + (l.length > 1 ? ' (+' + (l.length - 1) + ')' : ''); $('tp-tip-b').textContent = tip.b; } }

  /* ---------- Vẽ lại ---------- */
  function renderPane(top) {
    // Định dạng luôn hiện; Đổi, Kiểu, Glyph bấm tên để thu gọn
    each(all('[data-tp]'), function (b) { b.setAttribute('aria-expanded', String(!st.fold[b.getAttribute('data-tp')])); });
    each(all('[data-tpane]'), function (p) { var k = p.getAttribute('data-tpane'); p.hidden = k !== 'fmt' && !!st.fold[k]; });
    renderFmt();
    if (!st.fold.sty) renderSty();
    if (!st.fold.gly) renderGly(top);
  }
  var turn = 0;
  function refresh() {
    var me = ++turn, t0 = Date.now();
    readSnap();
    return H.read().then(function (r) {
      if (me !== turn || wheel.on) return; // đang lăn chuột: áp xong sẽ đọc lại
      var was = sel.at && sel.at.ps, txt = sel.text, cnt = sel.count; sel = r && r.ok ? r : { ok: false, count: 0, kind: 'none', text: '', at: null };
      if (r && r.code === 'offline') status(CODES.offline);
      else if ((txt !== sel.text || cnt !== sel.count) && saidAt < t0) status('');
      renderFont(); draw(); renderPane(false); blt.read(sel); wrp.read(sel);
      var ps = sel.at && sel.at.ps; if (!ps) { cur = null; renderTip(); return; }
      return Promise.resolve(openFont(ps)).then(function () { if (me !== turn) return; draw(); renderPane(was !== ps || (g.now === 'sel' && txt !== sel.text)); renderTip(); });
    });
  }

  /* ---------- Sự kiện ---------- */
  cards.forEach(function (c) { c.addEventListener('mouseenter', function () { here = c; }); });
  doc.addEventListener('click', function (e) {
    if (!e.target.closest('.tp-card')) return;
    var b = e.target.closest('button'); if (!b) return; var v;
    if ((v = b.getAttribute('data-tp'))) { st.fold[v] = !st.fold[v]; renderPane(true); return; }
    if ((v = b.getAttribute('data-lead'))) { var a = sel.at; if (!a) return; if (v === 'auto') apply({ leading: 'auto' }, 'Dòng Auto'); else if (a.size) apply({ leading: Math.round(a.size * v) / 100 }, 'Dòng ' + v + '%'); else status('Chữ đang chọn có nhiều cỡ. Đặt cùng cỡ trước.', 'err'); return; }
    if ((v = b.getAttribute('data-flag'))) { var q = v.split(':'), p = {}; p[q[0]] = q[1] ? (sel.at[q[0]] === q[1] ? '' : q[1]) : !sel.at[q[0]]; apply(p, b.getAttribute('aria-label')); return; }
    if ((v = b.getAttribute('data-snap'))) { var sp = {}; sp[v] = !(snapSt.on && snapSt[v]); if (sp[v]) sp.on = true; setSnap(sp, 'Snap ' + b.getAttribute('aria-label') + (sp[v] ? ' bật' : ' tắt')); return; }
    if ((v = b.getAttribute('data-just'))) { done(H.para({ just: v }), function (r) { return b.getAttribute('aria-label') + ' · ' + r.count + ' đoạn'; }); return; }
    if ((v = b.getAttribute('data-list'))) { if (sel.at.list === v || (v === 'bullet' && sel.at.list === 'logo')) setList('', v === 'num' ? 'Bỏ đánh số' : 'Bỏ bullet'); else setList(st[v], b.getAttribute('aria-label')); return; }
    if ((v = b.getAttribute('data-env'))) { envelope(v, 'Arc'); return; }
    if ((v = b.getAttribute('data-pmenu'))) { openMenu(v, b); return; }
    if ((v = b.getAttribute('data-mi'))) { var mk = $('tp-pmenu').getAttribute('data-k'), mi = MENUS[mk][+v]; closeMenu(); if (mk === 'env') envelope(mi[0], mi[1]); else if (mk === 'bal') wrp.balance(+mi[0]); else if (mi[0] === 'logo') blt.open(true); else { if (mi[0]) { st[mk] = mi[0]; save(); } setList(mi[0], mi[1]); } return; }
    if ((v = b.getAttribute('data-ink'))) { done(H.alignInk(v), function (r) { return b.getAttribute('aria-label') + ' · ' + r.count + ' layer chữ'; }); return; }
    if ((v = b.getAttribute('data-tag'))) { toggleFeat(v); return; }
    if ((v = b.getAttribute('data-cat'))) { g.cat = v; g.byHand = true; $('tp-gq').value = ''; renderGly(true); return; }
    if (b.classList.contains('tp-gl')) { insertGl(entryAt(b)); return; }
    if (b.classList.contains('tp-fam')) { useFace(styleOf(shown[+b.getAttribute('data-i')])); return; }
    if (b.hasAttribute('data-star')) { v = shown[+b.getAttribute('data-star')]; guard(function () { var k = kindOf(v); store.setFav(k[0], k[1], !recOf(v).fav); }); marksChanged(); return; }
    if (b.hasAttribute('data-save')) { v = shown[+b.getAttribute('data-save')]; st.scope = v.f ? 'face' : 'fam'; openTags({ g: v.g, f: styleOf(v) }); return; }
    if ((v = b.getAttribute('data-ftag'))) { var fi = st.ftags.indexOf(v); if (fi < 0) st.ftags.push(v); else st.ftags.splice(fi, 1); save(); renderPop(); return; }
    if ((v = b.getAttribute('data-scope2'))) { st.scope = v; save(); renderTags(); return; }
    if ((v = b.getAttribute('data-tagid'))) { setTag(v); return; }
    if (b.hasAttribute('data-fav')) { guard(function () { var x = part(tagAt), k = kindOf(x); store.setFav(k[0], k[1], !recOf(x).fav); }); marksChanged(); return; }
    if ((v = b.getAttribute('data-color'))) { newColor = v; renderTags(); $('tp-tagname').focus(); return; }
    switch (b.id) {
      case 'tp-font': openPop(pop.hidden); break;
      case 'tp-snap': setSnap({ on: !snapSt.on }, 'Snap to Glyph ' + (snapSt.on ? 'tắt' : 'bật')); break;
      case 'tp-star': guard(function () { // đang sáng thì bỏ cả họ lẫn kiểu, chưa thì thêm cả họ
        var x = nowFont(); if (!x) return; var on = store.rec('fam', x.g.name).fav || store.rec('face', x.f.ps).fav;
        store.setFav('fam', x.g.name, !on); if (on) store.setFav('face', x.f.ps, false);
      }); marksChanged(); break;
      case 'tp-tag': openTags($('tp-tags').hidden ? nowFont() : null); break;
      case 'tp-tagadd': addTag(); break;
      case 'tp-tomgr': openTags(null); v = doc.querySelector('.subtabs[data-group="font"] [data-sub="lab"]'); if (v) v.click(); break;
      case 'tp-fstar': st.fstar = !st.fstar; save(); renderPop(); break;
      case 'tp-vi': st.vi = !st.vi; save(); renderPop(); break;
      case 'tp-sty': st.styled = !st.styled; save(); renderPop(); break;
      case 'tp-find-sty': st.styled = true; save(); openPop(true); break;
      case 'tp-lock': st.lock = !st.lock; save(); renderFmt(); status(st.lock ? 'Đã khoá: đổi cỡ thì dòng đổi theo.' : 'Đã mở khoá dòng.'); break;
      case 'tp-more-btn': more = !more; renderFmt(); break;
      case 'tp-reset': apply({ hs: 100, vs: 100, shift: 0, rot: 0, caps: '', pos: '', under: false, strike: false }, 'Về mặc định'); break;
      case 'tp-sty-off': var f = {}; Object.keys(cur.font.feats).forEach(function (t) { if (canUse(t)) f[t] = !!DEFON[t]; }); apply({ feats: f }, 'Tắt hết kiểu'); break;
      case 'tp-raw': if (cur.face.vs) { status('Font biến thiên chưa chèn dạng nét được. Chèn chữ rồi Create Outlines.', 'err'); break; }
        done(H.outline({ ps: cur.face.ps, gf: cur.gf, g: g.pin.g }), 'Đã chèn dạng nét'); used(g.pin); break;
      case 'tp-tip-b': if (tip) tip.f(); break;
      case 'tp-tip-x': if (tip) { st.mute[tip.k] = true; save(); renderTip(); status('Đã tắt loại gợi ý này. Bấm đúp khung xem trước để bật lại.'); } break;
    }
  });
  stage.addEventListener('dblclick', function () { st.mute = {}; save(); renderTip(); status('Đã bật lại mọi gợi ý.'); });
  $('tp-style').addEventListener('change', function () { useFace(byPs[this.value]); });
  $('tp-style').title = 'Lăn chuột để đổi kiểu'; $('tp-font').title = 'Bấm để chọn font · lăn chuột để đổi nhanh';
  $('tp-kern').addEventListener('change', function () { apply({ kern: this.value }, 'Kern ' + KERN[this.value]); });
  $('tp-q').addEventListener('input', function () { renderPop(); });
  $('tp-q').addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hover(Math.max(0, Math.min(Math.min(limit, shown.length) - 1, hot + (e.key === 'ArrowDown' ? 1 : -1)))); }
    else if (e.key === 'Enter' && shown.length) useFace(styleOf(shown[Math.max(0, hot)]));
    else if (e.key === 'Escape') { openPop(false); $('tp-font').focus(); }
  });
  $('tp-list').addEventListener('mousemove', function (e) { var b = e.target.closest('.tp-fam'); if (b && +b.getAttribute('data-i') !== hot) hover(+b.getAttribute('data-i')); });
  $('tp-list').addEventListener('scroll', function () { if (this.scrollTop + this.clientHeight > this.scrollHeight - 80 && limit < shown.length) { var t = this.scrollTop; limit += 40; renderPop(true); this.scrollTop = t; } });

  $('tp-list').addEventListener('contextmenu', function (e) { var r = e.target.closest('.tp-it'); if (!r) return; e.preventDefault(); var it = shown[+r.firstChild.getAttribute('data-i')]; if (it.f) st.scope = 'face'; openTags({ g: it.g, f: styleOf(it) }); });
  $('tp-tagname').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addTag(); } });
  $('tp-tags').addEventListener('keydown', function (e) { // phím 1 đến 9: bật tắt nhãn
    if (e.key === 'Escape') { e.stopPropagation(); openTags(null); return; }
    if (e.target.id === 'tp-tagname' || !/^[1-9]$/.test(e.key)) return; var t = store.tags()[+e.key - 1]; if (t) { e.preventDefault(); setTag(t.id); $('tp-tags').focus(); }
  });
  store.onChange(function () { if (start.done) marksChanged(); });

  // Lăn chuột trên ô thông số, font, kiểu, kern: đổi ngay trong ô, dừng tay mới áp một lần để chỉ tốn một bước hoàn tác
  var scrollAt = 0;
  global.addEventListener('scroll', function (e) { if (e.target !== $('tp-list')) scrollAt = Date.now(); }, true);
  function wheel(el, o) { // o.from(): giá trị đầu; o.move(v, n, nhanh): giá trị sau n nấc; o.show(v); o.commit(v)
    var acc = 0, v, live = false, t = null, last = null;
    function end() { clearTimeout(t); t = null; if (!live) return; live = false; el.classList.remove('tp-wheel'); wheel.on--; last = { v: v, t: Date.now() }; if (v !== o.first) o.commit(v); else o.cancel(); }
    el.addEventListener('wheel', function (e) {
      if (!sel.at || e.ctrlKey || e.metaKey || !pop.hidden) return;
      if (!live && Date.now() - scrollAt < 350) return; // đang cuộn panel ngang qua thì không đổi số
      e.preventDefault(); e.stopPropagation();
      var dy = e.deltaY || e.deltaX; if (!dy) return;
      if (!live) { var a = last && Date.now() - last.t < 800 ? last.v : o.from(); if (a === null || a === undefined) return; live = true; wheel.on++; v = o.first = a; acc = 0; el.classList.add('tp-wheel'); }
      dy *= e.deltaMode === 1 ? 33 : 1; if (acc * dy < 0) acc = 0; acc += dy;
      var n = Math.abs(dy) >= 80 ? (dy > 0 ? 1 : -1) : (acc / 30) | 0; // bánh xe: mỗi nấc một bước; bàn rê: gom đủ 30 px
      if (n) { acc = Math.abs(dy) >= 80 ? 0 : acc - n * 30; v = o.move(v, n, e.shiftKey); o.show(v); }
      clearTimeout(t); t = setTimeout(end, o.wait);
    }, { passive: false });
    el.addEventListener('mouseleave', end);
  }
  wheel.on = 0;
  function clampTo(list, v, n) { return list[Math.max(0, Math.min(list.length - 1, list.indexOf(v) + n))]; }
  var peekT = null;
  function peek(f) { // xem trước font đang lăn tới
    clearTimeout(peekT); $('tp-cap').textContent = f.fam + ' ' + f.sty;
    peekT = setTimeout(function () { loadFace(f).then(function () { if (wheel.on && wheel.face === f) draw({ ps: f.ps, feats: {}, cap: f.fam + ' ' + f.sty }); }); }, 50);
    wheel.face = f;
  }
  function back() { renderFont(); renderFmt(); draw(); }
  var order = [];
  wheel($('tp-font'), { wait: 350, cancel: back,
    from: function () {
      var g0 = sel.at.ps && famOf(sel.at.ps); order = fams;
      if (st.fstar || st.ftags.length || st.vi || st.styled) { $('tp-q').value = ''; renderPop(); order = fams.filter(function (x) { return x === g0 || shown.some(function (it) { return it.g === x; }); }); } // theo bộ lọc đang bật trong danh sách font
      return g0 || order[0];
    },
    move: function (x, n, fast) { return clampTo(order, x, n * (fast ? 10 : 1)); },
    show: function (x) { $('tp-font-name').textContent = x.name; peek(near(x, byPs[sel.at.ps])); },
    commit: function (x) { useFace(near(x, byPs[sel.at && sel.at.ps])); } });
  wheel($('tp-style'), { wait: 300, cancel: back,
    from: function () { var f = byPs[sel.at.ps]; return f && famOf(f.ps).s.length > 1 ? f : null; },
    move: function (f, n) { return clampTo(fams[f._f].s, f, n); },
    show: function (f) { $('tp-style').value = f.ps; peek(f); },
    commit: function (f) { useFace(f); } });
  $('tp-w').addEventListener('input', function () { // đang kéo: chỉ xem trước. Sát một kiểu có sẵn thì hút nhẹ vào nó
    if (!plan) return; var v = +this.value, k = plan.v[W.nearest(plan, v)]; peekW(Math.abs(k - v) <= (plan.v[plan.v.length - 1] - plan.v[0]) * 0.012 ? k : v);
  });
  $('tp-w').addEventListener('change', function () { wheel.on = 0; useW(pos); });
  ['tp-w0', 'tp-w1'].forEach(function (id, i) { $(id).addEventListener('click', function () { if (plan) useW(plan.v[i ? plan.v.length - 1 : 0]); }); });
  wheel($('tp-wght'), { wait: 300, cancel: back,
    from: function () { return plan ? pos : null; },
    move: function (v, n, fast) { return Math.max(plan.v[0], Math.min(plan.v[plan.v.length - 1], v - n * (fast ? 50 : 10))); }, // lăn lên thì đậm hơn
    show: peekW, commit: useW });
  var KERNS = Object.keys(KERN);
  wheel($('tp-kern').closest('.tp-f'), { wait: 250, cancel: back,
    from: function () { return KERN[sel.at.kern] ? sel.at.kern : 'metrics'; },
    move: function (k, n) { return clampTo(KERNS, k, n); },
    show: function (k) { $('tp-kern').value = k; },
    commit: function (k) { apply({ kern: k }, 'Kern ' + KERN[k]); } });

  // Ô số: gõ phép tính, phím mũi tên, lăn chuột, kéo ngang trên nhãn
  each(all('[data-num]'), function (el) {
    var key = el.getAttribute('data-num'), d = NUM[key], lab = el.closest('.tp-f').querySelector('label');
    function now() { var v = sel.at && sel.at[key]; return v === 'auto' ? lead() : typeof v === 'number' ? v : d[0]; }
    el.addEventListener('input', function () { el._typing = true; });
    el.addEventListener('focus', function () { el.select(); });
    function commit() { if (!el._typing) return; el._typing = false; if (key === 'leading' && /^a/i.test(el.value.trim())) apply({ leading: 'auto' }, 'Dòng Auto'); else setNum(key, calc(el.value, now())); }
    el.addEventListener('blur', commit);
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { commit(); el.select(); }
      else if (e.key === 'Escape') { el._typing = false; renderFmt(); el.blur(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); el._typing = false; setNum(key, now() + (e.key === 'ArrowUp' ? 1 : -1) * d[1] * (e.shiftKey ? 10 : 1)); }
    });
    wheel(el.closest('.tp-f'), { wait: 180, cancel: back, from: function () { el._typing = false; return now(); },
      move: function (v, n, fast) { return Math.max(d[2], Math.min(d[3], Math.round((v - n * d[1] * (fast ? 10 : 1)) * 100) / 100)); },
      show: function (v) { el.value = num(v); if (key === 'tracking') big.style.letterSpacing = v / 1000 + 'em'; },
      commit: function (v) { setNum(key, v); } });
    lab.addEventListener('pointerdown', function (e) {
      if (!sel.at) return; e.preventDefault(); var x = e.clientX, v0 = now(), v = v0; lab.setPointerCapture(e.pointerId);
      function mv(m) { v = Math.max(d[2], Math.min(d[3], Math.round((v0 + Math.round((m.clientX - x) / 3) * d[1] * (m.shiftKey ? 10 : 1)) * 100) / 100)); el.value = num(v); if (key === 'tracking') big.style.letterSpacing = v / 1000 + 'em'; }
      function up() { lab.removeEventListener('pointermove', mv); lab.removeEventListener('pointerup', up); lab.removeEventListener('pointercancel', up); if (v !== v0) setNum(key, v); }
      lab.addEventListener('pointermove', mv); lab.addEventListener('pointerup', up); lab.addEventListener('pointercancel', up);
    });
  });

  $('tp-tiles').addEventListener('mouseover', function (e) { var b = e.target.closest('.tp-tile'); if (!b) return; var t = b.getAttribute('data-tag'), f = {}; f[t] = !isOn(t); if (f[t] && PAIR[t]) f[PAIR[t]] = false; draw({ feats: f, text: b.classList.contains('dim') ? b.firstChild.textContent : '', cap: (f[t] ? 'Bật ' : 'Tắt ') + labelOf(t) }); });
  $('tp-tiles').addEventListener('mouseleave', function () { draw(); });
  $('tp-gq').addEventListener('input', function () { renderGly(true); });
  $('tp-grid').addEventListener('scroll', schedule);
  ['tp-grid', 'tp-quick'].forEach(function (id) {
    $(id).addEventListener('mouseover', function (e) { var b = e.target.closest('.tp-gl'); if (b) { var x = entryAt(b); if (x !== g.pin) { g.click = false; showGl(x); } } });
    $(id).addEventListener('contextmenu', function (e) { var b = e.target.closest('.tp-gl'); if (!b) return; e.preventDefault(); var k = favKey(entryAt(b)), i = st.fav.indexOf(k); if (i < 0) st.fav.unshift(k); else st.fav.splice(i, 1); save(); renderQuick(); paintGrid(); status(i < 0 ? 'Đã thêm vào Yêu thích' : 'Đã bỏ khỏi Yêu thích'); });
  });
  $('glyph-card').addEventListener('mouseleave', function () { draw(); if (!g.click) info(null); });

  doc.addEventListener('pointerdown', function (e) {
    if (!$('tp-tags').hidden && !e.target.closest('#tp-tags, #tp-tag')) openTags(null);
    if (!pop.hidden && !e.target.closest('#tp-pop, #tp-font, #tp-tags')) openPop(false);
    if (!$('tp-pmenu').hidden && !e.target.closest('#tp-pmenu, [data-pmenu]')) closeMenu();
  });
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeMenu(); if (!pop.hidden) openPop(false); } });

  var ro = null, lastW = 0;
  global.addEventListener('resize', function () { clearTimeout(ro); ro = setTimeout(function () { if (showing() && global.innerWidth !== lastW) { lastW = global.innerWidth; draw(); renderPane(false); } }, 80); });
  function start() {
    if (start.done || !showing()) return; start.done = true;
    renderFont(); renderPane(true); draw();
    H.fonts().then(function (l) { fonts = l; buildFams();
      H.styled().then(function (m) { // lần đầu phải quét hết font nên có thể xong sau
        styled = m; if (!m) return; var t = $('tp-list').scrollTop;
        if (!pop.hidden) { renderPop(true); $('tp-list').scrollTop = t; }
        if (!st.fold.sty) renderSty();
      }, function () { styled = null; });
      return refresh();
    }, function (e) { status(e.message, 'err'); });
    H.onChange(function () { if (showing()) refresh(); });
  }
  // Mỗi lần vào tab: Định dạng và Đổi mở sẵn, Kiểu và Glyph thu gọn
  var seen = showing();
  ['tab-changed', 'layout-changed'].forEach(function (n) { doc.addEventListener(n, function () {
    var on = showing();
    if (on && !seen) { st.fold = { sty: true, gly: true }; if (start.done) renderPane(true); }
    seen = on;
    if (start.done && on) refresh(); else start();
  }); });
  start();
  global.TypePanel = { refresh: refresh, calc: calc };
}(window));
