/* SCCTLM Font Lab — tab "Font" cho SV (Illustrator) + SF (Photoshop). Demo 0.1, ES5, không framework.
   Host: window.FontHost (demo = mock-host.js; bản thật = host/font-bridge.js gọi jsx/font-engine.jsx). */
(function () {
  'use strict';
  var Host = window.FontHost;
  var EMBED = !!window.FONT_LAB_EMBED;   // chạy trong tab Font của SV / SF (panel.html), không có bảng điều khiển demo
  var $ = function (id) { return document.getElementById(id); };
  var collator = (window.Intl && Intl.Collator) ? new Intl.Collator('vi', { sensitivity: 'base', numeric: true }) : null;
  function cmpName(a, b) { return collator ? collator.compare(a, b) : (a < b ? -1 : a > b ? 1 : 0); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function cssFont(name) { return '"' + String(name).replace(/["\\]/g, '') + '"'; }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function norm(s) {
    s = String(s || '').toLowerCase().replace(/đ/g, 'd');
    if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return s;
  }
  function squash(s) { return norm(s).replace(/[\s\-_.]+/g, ''); }
  function now() { return Date.now(); }
  function uid() { return 't' + Math.random().toString(36).slice(2, 8); }

  /* ================= 1. Gom family ================= */
  var STYLE_RE = /\s+(thin|hairline|extra ?light|extrali|ultra ?light|light|lt|regular|reg|book|normal|medium|md|med|semi ?bold|semi ?light|semibol|semibo|demi ?bold|demi|bold|bd|extra ?bold|extrabo|ultra ?bold|heavy|black|blk|italic|ital|it|oblique|condensed|cond|cn|narrow|expanded)$/i;
  function splitStyle(name) {
    var base = name, style = [], m;
    while ((m = base.match(STYLE_RE)) && base.length - m[0].length >= 2) { style.unshift(m[1]); base = base.slice(0, base.length - m[0].length); }
    return { base: base, style: style.length ? style.join(' ') : 'Regular' };
  }
  /* STYLE[tên đầy đủ hoặc PostScript] = { ps, fam, fam1, w, it } — chỉ có khi dữ liệu đến từ font-scan */
  var STYLE = {}, dupCount = 0;
  function groupIndex(faces) {
    var map = {}, list = [], seenPs = {}, i;
    STYLE = {}; dupCount = 0;
    for (i = 0; i < faces.length; i++) {
      var o = faces[i];
      if (!o.fam || /^[.@]/.test(o.fam)) continue;
      if (seenPs[o.ps]) { dupCount++; seenPs[o.ps].dups++; continue; }    // cùng font cài 2 nơi
      var g = map[o.fam];
      if (!g) { g = map[o.fam] = { key: o.fam, name: o.fam, loc: o.loc || '', styles: [], primary: null }; list.push(g); }
      var name = o.full || (o.fam + ' ' + o.sty);
      var st = { name: name, style: o.sty, ps: o.ps, w: o.w, it: o.it, dups: 0, cov: o.cov, vm: o.vm };
      seenPs[o.ps] = st;
      STYLE[name] = STYLE[o.ps] = { ps: o.ps, fam: o.fam, sty: o.sty, fam1: o.fam1, w: o.w, it: o.it, vs: o.vs || '' };
      g.styles.push(st); if (o.vs) g.vf = true;
    }
    for (i = 0; i < list.length; i++) {
      var f = list[i], best = null, bd = 1e9;
      f.styles.sort(function (a, b) { return (a.w - b.w) || (a.it - b.it); });
      for (var j = 0; j < f.styles.length; j++) { var d = Math.abs(f.styles[j].w - 400) + (f.styles[j].it ? 500 : 0); if (d < bd) { bd = d; best = f.styles[j]; } }
      f.primary = best.name;
      f.cov = { cov: best.cov, vm: best.vm };
      f.norm = norm(f.name + ' ' + f.loc);
    }
    list.sort(function (a, b) { return cmpName(a.name, b.name); });
    for (i = 0; i < list.length; i++) list[i].order = i;
    return list;
  }
  /* Khai báo CSS để vẽ đúng 1 kiểu chữ */
  function fontDecl(name) {
    var s = STYLE[name];
    if (!s) return 'font-family:' + cssFont(name) + ', var(--font-ui)';
    return 'font-family:' + (s.fam1 ? cssFont(s.fam1) + ', ' : '') + cssFont(s.fam) + ', var(--font-ui);font-weight:' + s.w + ';font-style:' + (s.it ? 'italic' : 'normal') + (s.vs ? ';font-variation-settings:' + s.vs : '');
  }
  function applyDecl(el, name) {
    var s = STYLE[name];
    el.style.fontFamily = s ? (s.fam1 ? cssFont(s.fam1) + ', ' : '') + cssFont(s.fam) + ', var(--font-ui)' : cssFont(name) + ', var(--font-ui)';
    el.style.fontWeight = s ? s.w : ''; el.style.fontStyle = s && s.it ? 'italic' : '';
    el.style.fontVariationSettings = s && s.vs ? s.vs : '';
  }
  function groupFonts(names) {
    if (names.length && typeof names[0] === 'object') return groupIndex(names);
    var map = {}, list = [], i;
    for (i = 0; i < names.length; i++) {
      // bỏ font ẩn của hệ thống (".Helvetica…") và bản chữ dọc ("@MS Gothic")
      if (!names[i] || /^[.@]/.test(names[i]) || !names[i].trim()) continue;
      var sp = splitStyle(names[i]), g = map[sp.base];
      if (!g) { g = map[sp.base] = { key: sp.base, name: sp.base, styles: [], primary: null }; list.push(g); }
      g.styles.push({ name: names[i], style: sp.style });
      if (names[i] === sp.base || /^regular$/i.test(sp.style)) g.primary = names[i];
    }
    for (i = 0; i < list.length; i++) {
      var f = list[i];
      if (!f.primary) f.primary = f.styles[0].name;
      f.styles.sort(function (a, b) { return a.name === f.primary ? -1 : b.name === f.primary ? 1 : cmpName(a.style, b.style); });
      f.norm = norm(f.name);
    }
    list.sort(function (a, b) { return cmpName(a.name, b.name); });
    for (i = 0; i < list.length; i++) list[i].order = i;
    return list;
  }

  /* ================= 2. Kho dữ liệu chung (SV ↔ SF) ================= */
  var DEFAULT_TAGS = [
    { id: 'free', name: 'Miễn phí', color: '#4FC6FD' },
    { id: 'paid', name: 'Thương mại', color: '#73BE93' },
    { id: 'hand', name: 'Viết tay', color: '#94C64D' },
    { id: 'head', name: 'Tiêu đề', color: '#EBEE44' }
  ];
  function freshStore() {
    return { v: 1, rev: 0, tags: JSON.parse(JSON.stringify(DEFAULT_TAGS)), fonts: {}, smart: [], pins: [], known: null,
      settings: { backupDir: 'Documents:\\SCCTLM\\font-lab-backup', keep: 10, autoBackup: true, clickApply: true } };
  }
  // Bốn nhãn có sẵn còn giữ màu mặc định cũ thì chuyển sang màu mới; màu tự chọn giữ nguyên
  var OLD_COLOR = { free: ['#F6A804', '#4FC6FD'], paid: ['#E02020', '#73BE93'], hand: ['#12A0C0', '#94C64D'], head: ['#9B6CF0', '#EBEE44'] };
  function recolor(o) { if (o && o.tags) o.tags.forEach(function (t) { var c = OLD_COLOR[t.id]; if (c && String(t.color).toUpperCase() === c[0]) t.color = c[1]; }); return o; }
  var store = recolor(Host.readStore()) || freshStore();
  function rec(key, create) {
    var r = store.fonts[key];
    if (!r && create) r = store.fonts[key] = { tags: [], fav: false, alias: '', used: 0, lastUsed: 0, firstSeen: 0 };
    return r || EMPTY;
  }
  /* Sao và nhãn của riêng một kiểu, khoá theo tên PostScript */
  function face(ps) { return (store.faces && store.faces[ps]) || EMPTY; }
  function anyFace(f, fn) { return !!store.faces && f.styles.some(function (s) { return s.ps && fn(face(s.ps)); }); }
  function dotsHTML(tags) {
    var h = '';
    for (var k = 0; k < tags.length && k < 5; k++) { var t = tagById(tags[k]); if (t) h += '<i style="background:' + t.color + '" title="' + esc(t.name) + '"></i>'; }
    return h ? '<span class="tagdots">' + h + '</span>' : '';
  }
  var EMPTY = { tags: [], fav: false, alias: '', used: 0, lastUsed: 0, firstSeen: 0 };
  var saveTimer = null;
  function save(immediate) {
    clearTimeout(saveTimer);
    var go = function () {
      store.rev++; delete store.by;      // by: card Chữ của SV vừa ghi
      Host.writeStore(store);
      $('revText').textContent = 'rev ' + store.rev;
      if (store.settings.autoBackup && store.rev % 10 === 0) Host.backup(store.settings.backupDir, store.settings.keep, store, function () {});
    };
    if (immediate) go(); else saveTimer = setTimeout(go, 400);
  }
  // Nút nhãn lấy màu nhãn đầu tiên; Yêu thích là nút sao riêng
  function markColor(r) { for (var i = 0; i < store.tags.length; i++) if (r.tags.indexOf(store.tags[i].id) >= 0) return store.tags[i].color; return ''; }
  function markOf(r) { var c = markColor(r); return c ? ' on" style="--mk:' + c : ''; }
  var FAV_ON = 'Bỏ khỏi Yêu thích', FAV_OFF = 'Thêm vào Yêu thích';
  function starHTML(r) { return '<button class="act star' + (r.fav ? ' on' : '') + '" data-act="fav" aria-pressed="' + !!r.fav + '" title="' + (r.fav ? FAV_ON : FAV_OFF) + '">' + ICON.star + '</button>'; }
  // Sao của cả họ, hoặc của riêng một kiểu khi có s
  function toggleFav(f, s) {
    var r;
    if (s) { if (!store.faces) store.faces = {}; r = store.faces[s.ps] || (store.faces[s.ps] = { fav: false, tags: [] }); } else r = rec(f.key, true);
    r.fav = !r.fav; var on = r.fav;
    if (s && !on && !r.tags.length) delete store.faces[s.ps];
    save(); renderRows(); updateStage(); renderChipCountsLater(); if (F.inc['f:fav'] || F.exc['f:fav']) refilter();
    status((on ? 'Đã thêm vào Yêu thích: ' : 'Đã bỏ khỏi Yêu thích: ') + displayName(f) + (s ? ' ' + s.style : ''));
  }
  function tagById(id) { for (var i = 0; i < store.tags.length; i++) if (store.tags[i].id === id) return store.tags[i]; return null; }
  function tagByName(n) { var k = norm(n).trim(); for (var i = 0; i < store.tags.length; i++) if (norm(store.tags[i].name) === k) return store.tags[i]; return null; }
  var PALETTE = ['#F0BB3B', '#DF654C', '#995AA1', '#7664AA', '#60B878', '#E0917D', '#5E8AEC', '#D386F3', '#BEED90', '#8A8A8A'];
  function ensureTag(name, color) {
    name = String(name).trim(); if (!name) return null;
    var t = tagByName(name);
    if (!t) { t = { id: uid(), name: name, color: color || PALETTE[store.tags.length % PALETTE.length] }; store.tags.push(t); }
    return t;
  }
  function addTag(key, tid) { var r = rec(key, true); if (r.tags.indexOf(tid) < 0) r.tags.push(tid); }
  function removeTag(key, tid) { var r = rec(key); var i = r.tags.indexOf(tid); if (i >= 0) r.tags.splice(i, 1); }
  function displayName(f) { var r = rec(f.key); return r.alias || f.name; }

  /* ================= 3. Dò hệ chữ bằng canvas ================= */
  var SCRIPTS = [
    { id: 'vi', label: 'Việt', test: 'ệ' }, { id: 'lat', label: 'Latin', test: 'Ag' },
    { id: 'zh', label: '简', test: '汉', cand: ['SimSun', 'Microsoft YaHei', 'DengXian', 'SimHei', 'KaiTi', 'PingFang SC', 'Noto Sans SC', 'Arial Unicode MS'] }, { id: 'hant', label: '繁', test: '體', cand: ['MingLiU', 'Microsoft JhengHei', 'PMingLiU', 'DFKai-SB', 'SimSun', 'Microsoft YaHei', 'PingFang TC', 'Noto Sans TC'] },
    { id: 'ja', label: '日', test: 'あ', cand: ['MS Gothic', 'Yu Gothic', 'Meiryo', 'MS Mincho', 'Yu Mincho', 'Hiragino Sans', 'Noto Sans JP', 'Microsoft YaHei'] }, { id: 'ko', label: '한', test: '한', cand: ['Gulim', 'Malgun Gothic', 'Batang', 'Dotum', 'Gungsuh', 'Apple SD Gothic Neo', 'Noto Sans KR', 'Nanum Gothic', 'Arial Unicode MS'] },
    { id: 'th', label: 'ไทย', test: 'ก', cand: ['Tahoma', 'Leelawadee UI', 'Leelawadee', 'Cordia New', 'Angsana New', 'Thonburi', 'Noto Sans Thai'] }, { id: 'cy', label: 'Кир', test: 'Ж' }
  ];
  var VI_CHARS = 'ặẹệợữỷđĐƯươẫẩỡờứỳẵẳỗộậắẠ'.split('');
  var SCRIPT_KEY = 'scctlm.fontlab.scripts.v3';
  var scriptCache = {};
  try { scriptCache = JSON.parse(localStorage.getItem(SCRIPT_KEY)) || {}; } catch (e) {}
  var cv = document.createElement('canvas'); cv.width = 44; cv.height = 44;
  var cx = cv.getContext('2d', { willReadFrequently: true });
  function sig(font, ch) {
    cx.clearRect(0, 0, 44, 44); cx.font = '30px ' + font; cx.fillText(ch, 4, 34);
    var d = cx.getImageData(0, 0, 44, 44).data, h = 2166136261, i;
    for (i = 3; i < d.length; i += 4) if (d[i]) h = Math.imul(h ^ (i * 31 + d[i]), 16777619);
    return h;
  }
  /* So chữ vẽ bằng "F, A" với chỉ "A" và "F, B" với chỉ "B". Thiếu glyph → cả hai lần đều rơi về A/B → giống hệt.
     CJK/Thái dùng 2 font cụ thể có sẵn glyph (không dùng fallback chung của hệ thống, vì nếu F chính là font
     fallback đó thì sẽ báo thiếu nhầm). */
  var refs = {};
  /* Chọn 2 font dự phòng có thật trên máy cho mỗi hệ chữ (máy công ty / máy nhà / macOS khác nhau). */
  function resolveFallbacks(names) {
    var have = {}, i, j;
    for (i = 0; i < names.length; i++) have[names[i]] = 1;
    for (i = 0; i < SCRIPTS.length; i++) {
      var c = SCRIPTS[i].cand; if (!c) continue;
      var got = []; for (j = 0; j < c.length && got.length < 2; j++) if (have[c[j]]) got.push(c[j]);
      SCRIPTS[i].fb = got.length === 2 ? got : got.length === 1 ? [got[0], 'serif'] : null;
    }
    refs = {};
  }
  function has(fontCss, ch, fb) {
    var a = fb ? cssFont(fb[0]) : 'monospace', b = fb ? cssFont(fb[1]) : 'serif', k = a + '|' + ch;
    if (refs[k] === undefined) { refs[k] = sig(a, ch); refs[b + '|' + ch] = sig(b, ch); }
    return sig(fontCss + ', ' + a, ch) !== refs[k] || sig(fontCss + ', ' + b, ch) !== refs[b + '|' + ch];
  }
  function detect(f) {
    var css = cssFont(f.primary), out = { s: {}, vm: '' }, i;
    for (i = 0; i < SCRIPTS.length; i++) if (SCRIPTS[i].id !== 'vi') out.s[SCRIPTS[i].id] = has(css, SCRIPTS[i].test, SCRIPTS[i].fb) ? 1 : 0;
    if (out.s.lat && (has(css, 'ệ') || has(css, 'ặ'))) {
      var miss = []; for (i = 0; i < VI_CHARS.length; i++) if (!has(css, VI_CHARS[i])) miss.push(VI_CHARS[i]);
      out.vm = miss.join(''); out.s.vi = miss.length ? 2 : 1;      // 1 = đủ dấu, 2 = thiếu một phần
    } else out.s.vi = 0;
    return out;
  }
  var scanQueue = [], scanDone = 0, scanBusy = false, scanSaveT = null;
  function startScan() {
    scanQueue = families.filter(function (f) { return !scriptCache[f.key]; });
    scanDone = families.length - scanQueue.length;
    updateScanBar();
    if (!scanBusy && scanQueue.length) { scanBusy = true; setTimeout(scanTick, 30); }
  }
  function scanTick() {
    var t0 = performance.now(), changed = false;
    // ưu tiên các font đang hiện trên màn hình
    var vis = visibleFamilyKeys();
    for (var k in vis) if (!scriptCache[k] && famByKey[k]) { scriptCache[k] = detect(famByKey[k]); scanDone++; changed = true; }
    while (scanQueue.length && performance.now() - t0 < 14) {
      var f = scanQueue.shift();
      if (!scriptCache[f.key]) { scriptCache[f.key] = detect(f); scanDone++; changed = true; }
    }
    updateScanBar();
    if (changed) {
      clearTimeout(scanSaveT);
      scanSaveT = setTimeout(function () { try { localStorage.setItem(SCRIPT_KEY, JSON.stringify(scriptCache)); } catch (e) {} }, 1500);
      scheduleRefilter(filterUsesScripts() ? 600 : 0, !filterUsesScripts());
    }
    if (scanQueue.length) setTimeout(scanTick, 4); else { scanBusy = false; scheduleRefilter(0); }
  }
  function updateScanBar() {
    var tot = families.length || 1, el = $('scan');
    el.firstChild.style.width = Math.round(scanDone / tot * 100) + '%';
    el.className = 'scan' + (scanDone >= tot ? ' done' : '');
    el.title = 'Đang dò hệ chữ: ' + fmt(scanDone) + ' / ' + fmt(tot);
  }

  /* ================= 4. Lọc ================= */
  var families = [], famByKey = {};
  var F = { q: '', inc: {}, exc: {}, mode: 'all', sort: 'name', smart: null };
  var FIXED = [
    { id: 'f:fav', label: '★ Yêu thích' }, { id: 'f:recent', label: 'Gần đây' },
    { id: 'f:new', label: 'Mới' }, { id: 'f:untag', label: 'Chưa phân loại' }
  ];
  function isNew(f) { return !!rec(f.key).isNew; }
  function test(id, f) {
    var r = rec(f.key), p = id.slice(0, 2), v = id.slice(2);
    if (p === 's:') { var c = scriptCache[f.key]; return !!(c && c.s[v] === 1); }
    if (p === 't:') return r.tags.indexOf(v) >= 0 || anyFace(f, function (x) { return x.tags.indexOf(v) >= 0; });
    if (id === 'f:fav') return !!r.fav || anyFace(f, function (x) { return x.fav; });
    if (id === 'f:recent') return r.lastUsed > 0;
    if (id === 'f:new') return !!r.isNew;
    if (id === 'f:untag') return !r.tags.length;
    return false;
  }
  function filterUsesScripts() { var k; for (k in F.inc) if (k.charAt(0) === 's') return true; for (k in F.exc) if (k.charAt(0) === 's') return true; return false; }
  function matchQ(f, toks) {
    if (!toks.length) return true;
    var r = rec(f.key), hay = f.norm + ' ' + norm(r.alias);
    for (var i = 0; i < r.tags.length; i++) { var t = tagById(r.tags[i]); if (t) hay += ' ' + norm(t.name); }
    for (i = 0; i < toks.length; i++) if (hay.indexOf(toks[i]) < 0) return false;
    return true;
  }
  function passes(f, toks, skipChip) {
    if (!matchQ(f, toks)) return false;
    var inc = Object.keys(F.inc).filter(function (k) { return k !== skipChip; }), i;
    for (var k in F.exc) if (k !== skipChip && test(k, f)) return false;
    if (!inc.length) return true;
    if (F.mode === 'all') { for (i = 0; i < inc.length; i++) if (!test(inc[i], f)) return false; return true; }
    for (i = 0; i < inc.length; i++) if (test(inc[i], f)) return true;
    return false;
  }
  function tokens() { return norm(F.q).split(/\s+/).filter(Boolean); }

  var view = [], items = [], offs = [], expanded = {}, sel = {}, anchor = -1, lastApplied = null;
  function refilter() {
    var toks = tokens();
    view = families.filter(function (f) { return passes(f, toks); });
    var s = F.sort;
    if (s !== 'name') view.sort(function (a, b) {
      var ra = rec(a.key), rb = rec(b.key), d = 0;
      if (s === 'new') d = (rb.firstSeen || 0) - (ra.firstSeen || 0);
      else if (s === 'recent') d = (rb.lastUsed || 0) - (ra.lastUsed || 0);
      else if (s === 'used') d = (rb.used || 0) - (ra.used || 0);
      return d || a.order - b.order;
    });
    $('countShown').textContent = fmt(view.length);
    $('countAll').textContent = fmt(families.length);
    rebuildItems();
    renderChips();
    if (stageFam && view.indexOf(stageFam) < 0 && !sel[stageFam.key]) stageFam = null;
    updateStage();
  }
  var refT = null, refOnlyRender = false;
  function scheduleRefilter(ms, onlyRender) {
    if (onlyRender) { renderRows(); renderChipCountsLater(); return; }
    clearTimeout(refT); refT = setTimeout(refilter, ms || 0);
  }
  var chipCountT = null;
  function renderChipCountsLater() { clearTimeout(chipCountT); chipCountT = setTimeout(renderChips, 800); }

  /* ================= 5. Danh sách ảo ================= */
  function famH() { return Math.max(38, Math.round(+$('size').value * 1.3) + 20); }
  var STYLE_H = 28;
  function rebuildItems() {
    items = []; offs = []; var y = 0, fh = famH();
    for (var i = 0; i < view.length; i++) {
      var f = view[i];
      items.push({ t: 'f', f: f }); offs.push(y); y += fh;
      if (expanded[f.key] && f.styles.length > 1) for (var j = 0; j < f.styles.length; j++) { items.push({ t: 's', f: f, s: f.styles[j] }); offs.push(y); y += STYLE_H; }
    }
    offs.push(y);
    $('listInner').style.height = y + 'px';
    renderRows();
  }
  function firstVisible(top) { var lo = 0, hi = items.length - 1; while (lo < hi) { var m = (lo + hi + 1) >> 1; if (offs[m] <= top) lo = m; else hi = m - 1; } return lo; }
  function visibleRange() {
    var L = $('list'), top = L.scrollTop, bot = top + L.clientHeight;
    var a = firstVisible(top), b = a; while (b < items.length && offs[b] < bot) b++;
    return [Math.max(0, a - 4), Math.min(items.length, b + 4)];
  }
  function visibleFamilyKeys() { var r = visibleRange(), o = {}; for (var i = r[0]; i < r[1]; i++) o[items[i].f.key] = 1; return o; }
  var ICON = {
    tag: '<svg viewBox="0 0 24 24"><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="8" cy="8" r="1.4"/></svg>',
    vf: '<svg class="vf-ico" viewBox="0 0 16 16" role="img" aria-label="Variable Font"><title>Variable Font</title><path d="M2 3h1v10H2zM6 3h2v10H6zM11 3h3.5v10H11z"/></svg>',
    star: '<svg viewBox="0 0 16 16"><path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z"/></svg>',
    pin: '<svg viewBox="0 0 16 16"><path d="M6 2h4l-.5 4 2.5 2.5H4L6.5 6zM8 8.5V14"/></svg>'
  };
  function rowHTML(it, i) {
    var f = it.f, r = rec(f.key), y = offs[i], h = offs[i + 1] - y, size = +$('size').value;
    var pv = $('previewText').value.trim();
    var cls = 'row' + (it.t === 's' ? ' style' : '') + (sel[f.key] && it.t === 'f' ? ' sel' : '') + (lastApplied === (it.t === 's' ? it.s.name : f.primary) ? ' applied' : '');
    if (it.t === 's') {
      return '<div class="' + cls + '" data-i="' + i + '" style="top:' + y + 'px;height:' + h + 'px">' +
        '<div class="main"><div class="name" style="' + esc(fontDecl(it.s.name)) + '">' + esc(pv || it.s.style) + '</div></div>' +
        dotsHTML(face(it.s.ps).tags) + '<span class="hint">' + esc(it.s.style) + '</span>' +
        (it.s.ps ? '<div class="acts">' + pinHTML('ps:' + it.s.ps, 'riêng kiểu này') + starHTML(face(it.s.ps)) + '<button class="act tag' + markOf(face(it.s.ps)) + '" data-act="tag" title="Gắn nhãn riêng kiểu này">' + ICON.tag + '</button></div>' : '') + '</div>';
    }
    var c = scriptCache[f.key], badges = '';
    if (r.isNew) badges += '<span class="badge new">Mới</span>';
    if (c && c.s.vi === 1) badges += '<span class="badge vi" title="Đủ dấu tiếng Việt">VI</span>';
    else if (c && c.s.vi === 2) badges += '<span class="badge vi-part" title="Thiếu: ' + esc(c.vm) + '">VI −' + c.vm.length + '</span>';
    if (r.alias) badges += '<span class="badge alias" title="Tên gốc: ' + esc(f.name) + '">≈</span>';
    var label = pv || displayName(f);
    var meta = (pv ? '<span class="fam">' + esc(displayName(f)) + '</span>' : (r.alias ? '<span class="fam">' + esc(f.name) + '</span>' : '')) +
      (f.loc && !pv ? '<span class="fam">' + esc(f.loc) + '</span>' : '') +
      '<span>' + f.styles.length + ' kiểu</span>' + (f.vf ? ICON.vf : '') + badges + dotsHTML(r.tags);
    return '<div class="' + cls + '" data-i="' + i + '" style="top:' + y + 'px;height:' + h + 'px">' +
      '<button class="caret' + (f.styles.length > 1 ? (expanded[f.key] ? ' open' : '') : ' none') + '" data-act="exp">▶</button>' +
      '<div class="main"><div class="name" style="font-size:' + size + 'px;' + esc(fontDecl(f.primary)) + '">' + esc(label) + '</div>' +
      '<div class="meta">' + meta + '</div></div>' +
      '<div class="acts">' + pinHTML(f.key, 'cả họ') +
      starHTML(r) + '<button class="act tag' + markOf(r) + '" data-act="tag" title="Gắn nhãn">' + ICON.tag + '</button></div></div>';
  }
  function renderRows() {
    if (!items.length) { $('listInner').innerHTML = '<div class="empty">Không có font nào khớp bộ lọc.' + (filterUsesScripts() && scanDone < families.length ? '<br>Đang dò hệ chữ, kết quả sẽ thêm dần…' : '') + '</div>'; return; }
    var r = visibleRange(), html = '';
    for (var i = r[0]; i < r[1]; i++) html += rowHTML(items[i], i);
    $('listInner').innerHTML = html;
  }

  /* ================= 6. Chip lọc ================= */
  function chipHTML(id, label, color, extraCls) {
    var st = F.inc[id] ? ' inc' : F.exc[id] ? ' exc' : '';
    var toks = tokens(), n = 0;
    for (var i = 0; i < families.length; i++) if (passes(families[i], toks, id) && test(id, families[i])) n++;
    return '<span class="chip' + st + (extraCls || '') + '" data-chip="' + esc(id) + '">' + (color ? '<span class="dot" style="background:' + color + '"></span>' : '') +
      esc(label) + ' <span class="n">' + fmt(n) + '</span></span>';
  }
  function renderChips() {
    var i, sc = [], tg = [], sm = [], act = [];
    for (i = 0; i < SCRIPTS.length; i++) sc.push(['s:' + SCRIPTS[i].id, chipHTML('s:' + SCRIPTS[i].id, SCRIPTS[i].label)]);
    for (i = 0; i < FIXED.length; i++) tg.push([FIXED[i].id, chipHTML(FIXED[i].id, FIXED[i].label)]);
    for (i = 0; i < store.tags.length; i++) tg.push(['t:' + store.tags[i].id, chipHTML('t:' + store.tags[i].id, store.tags[i].name, store.tags[i].color)]);
    for (i = 0; i < store.smart.length; i++) {
      var s = store.smart[i];
      sm.push([s.id, '<span class="chip smart' + (F.smart === s.id ? ' inc' : '') + '" data-smart="' + s.id + '" title="Chuột phải để xoá">⚡ ' + esc(s.name) + '</span>']);
    }
    var html = function (arr) { return arr.map(function (x) { return x[1]; }).join(''); };
    $('scriptChips').innerHTML = html(sc);
    $('tagChips').innerHTML = html(tg);
    $('smartChips').innerHTML = html(sm) || '<span class="hint">Lọc xong bấm “Lưu” để tạo Smart tag (ví dụ: Viết tay + Việt, không Thương mại).</span>';
    // Hàng cuộn ngang: chip đang bật đứng đầu, rồi Smart tag, hệ chữ, nhãn
    var on = function (x) { return F.inc[x[0]] || F.exc[x[0]] || F.smart === x[0]; }, off = function (x) { return !on(x); };
    act = sm.filter(on).concat(sc.filter(on), tg.filter(on));
    var strip = act.length ? '<span class="chip clear" data-clear title="Bỏ mọi điều kiện lọc">✕ Xoá</span>' + html(act) + '<span class="sep"></span>' : '';
    strip += html(sm.filter(off)) + (sm.length ? '<span class="sep"></span>' : '') + html(sc.filter(off)) + '<span class="sep"></span>' + html(tg.filter(off));
    var st = $('strip'), keep = st.scrollLeft;
    st.innerHTML = strip; st.scrollLeft = act.length ? 0 : keep;
    var m = $('matchSeg').children; m[0].className = F.mode === 'all' ? 'on' : ''; m[1].className = F.mode === 'any' ? 'on' : '';
  }
  function cycleChip(id) {
    F.smart = null;
    if (F.inc[id]) { delete F.inc[id]; F.exc[id] = 1; }
    else if (F.exc[id]) delete F.exc[id];
    else F.inc[id] = 1;
    refilter();
  }

  /* ================= 6b. Khung xem trước (kiểu Type Lab) ================= */
  var stageFam = null, stageStyleName = null;
  function setStage(f, styleName) { stageFam = f; stageStyleName = styleName || (f && f.primary); updateStage(); }
  function updateStage() {
    var box = $('stage');
    if (stageFam && !famByKey[stageFam.key]) stageFam = null;
    if (!stageFam && view.length) { stageFam = view[0]; stageStyleName = stageFam.primary; }
    var f = stageFam;
    if (!f) { box.className = 'stage-box empty'; $('stageText').textContent = 'Chọn một font trong danh sách'; $('stageInfo').textContent = ''; $('stageBadges').innerHTML = ''; $('stageStyle').style.display = 'none'; return; }
    box.className = 'stage-box';
    var r = rec(f.key), c = scriptCache[f.key];
    var sel = $('stageStyle');
    sel.style.display = '';
    sel.innerHTML = f.styles.map(function (s) { return '<option value="' + esc(s.name) + '"' + (s.name === stageStyleName ? ' selected' : '') + '>' + esc(s.style) + '</option>'; }).join('');
    sel.disabled = f.styles.length < 2;
    var t = $('stageText');
    t.textContent = $('previewText').value.trim() || 'Sáng tạo Việt Nam';
    applyDecl(t, stageStyleName || f.primary);
    // tự co chữ cho vừa khung
    var size = 40; t.style.fontSize = size + 'px';
    while (t.scrollWidth > t.clientWidth + 1 && size > 14) { size -= 2; t.style.fontSize = size + 'px'; }
    $('stageInfo').textContent = displayName(f) + (r.alias ? ' (' + f.name + ')' : '') + ' · ' + f.styles.length + ' kiểu';
    if (f.vf) $('stageInfo').insertAdjacentHTML('beforeend', ' ' + ICON.vf);
    var b = '';
    if (r.isNew) b += '<span class="badge new">Mới</span>';
    if (c && c.s.vi === 1) b += '<span class="badge vi">VI</span>';
    else if (c && c.s.vi === 2) b += '<span class="badge vi-part" title="Thiếu: ' + esc(c.vm) + '">VI −' + c.vm.length + '</span>';
    $('stageBadges').innerHTML = b;
    var pid = stagePinId(), pon = pinned(pid); $('stagePin').className = 'stage-btn' + (pon ? ' on' : ''); $('stagePin').setAttribute('aria-pressed', String(pon));
    $('stagePin').title = pon ? 'Bỏ ghim' : pid === f.key ? 'Ghim để so sánh' : 'Ghim riêng kiểu ' + (STYLE[stageStyleName].sty || '') + ' để so sánh';
    $('stageStar').className = 'stage-btn' + (r.fav ? ' on' : ''); $('stageStar').setAttribute('aria-pressed', String(!!r.fav)); $('stageStar').title = r.fav ? FAV_ON : FAV_OFF;
    var mk = markColor(r); $('stageTag').className = 'stage-btn tag' + (mk ? ' on' : ''); $('stageTag').style.setProperty('--mk', mk || 'transparent');
  }
  $('stageStyle').onchange = function () { stageStyleName = this.value; updateStage(); };
  $('stageApply').onclick = function () { if (stageFam) applyFont(stageFam, stageStyleName); };
  $('stagePin').onclick = function () { if (stageFam) togglePin(stagePinId()); };
  $('stageStar').onclick = function () { if (stageFam) toggleFav(stageFam); };
  $('stageTag').onclick = function () { if (stageFam) openTagMenu({ f: stageFam }, this); };

  /* ================= 7. Thao tác trên dòng ================= */
  function status(msg, kind) {
    $('statusText').textContent = msg;
    $('status').className = 'status' + (kind ? ' ' + kind : '');
  }
  function applyFont(f, styleName) {
    var name = styleName || f.primary;
    Host.applyFont(STYLE[name] ? STYLE[name].ps : name, function (res) {
      status(res.msg, res.ok ? '' : 'warn');
      if (!res.ok) return;
      var r = rec(f.key, true); r.used++; r.lastUsed = now(); if (r.isNew) delete r.isNew;
      lastApplied = name; save(); renderRows();
    }, STYLE[name]);
  }
  function itemAt(el) { while (el && el !== document && !el.getAttribute('data-i')) el = el.parentNode; return el && el.getAttribute ? items[+el.getAttribute('data-i')] : null; }
  function famIndex(key) { for (var i = 0; i < items.length; i++) if (items[i].t === 'f' && items[i].f.key === key) return i; return -1; }

  $('listInner').addEventListener('click', function (e) {
    var it = itemAt(e.target); if (!it) return;
    var act = e.target.closest && e.target.closest('[data-act]');
    act = act ? act.getAttribute('data-act') : '';
    var f = it.f;
    if (act === 'exp') { expanded[f.key] = !expanded[f.key]; rebuildItems(); return; }
    if (act === 'tag') { openTagMenu(it.t === 's' ? { f: f, s: it.s } : { f: f }, e.target.closest('.act')); return; }
    if (act === 'fav') { toggleFav(f, it.t === 's' ? it.s : null); return; }
    if (act === 'pin') { togglePin(it.t === 's' ? 'ps:' + it.s.ps : f.key); return; }
    if (it.t === 's') { setStage(f, it.s.name); applyFont(f, it.s.name); return; }
    var idx = famIndex(f.key);
    if (e.ctrlKey || e.metaKey) { if (sel[f.key]) delete sel[f.key]; else sel[f.key] = 1; anchor = idx; }
    else if (e.shiftKey && anchor >= 0) {
      var a = Math.min(anchor, idx), b = Math.max(anchor, idx);
      for (var i = a; i <= b; i++) if (items[i].t === 'f') sel[items[i].f.key] = 1;
    } else {
      sel = {}; sel[f.key] = 1; anchor = idx;
      setStage(f);
      if (store.settings.clickApply) applyFont(f);
    }
    renderRows(); renderBatch();
  });
  $('listInner').addEventListener('dblclick', function (e) { var it = itemAt(e.target); if (it && it.t === 'f' && !store.settings.clickApply) applyFont(it.f); });
  $('list').addEventListener('scroll', function () { renderRows(); });

  var MAX_PINS = 4;
  function pinned(id) { return store.pins.indexOf(id) >= 0; }
  function togglePin(id) {
    var i = store.pins.indexOf(id);
    if (i >= 0) { store.pins.splice(i, 1); if (store.pinStyle) delete store.pinStyle[id]; }
    else { if (store.pins.length >= MAX_PINS) { status('Chỉ ghim tối đa ' + MAX_PINS + ' mục để so sánh', 'warn'); return; } store.pins.push(id); }
    save(); renderRows(); renderPins(); updateStage();
  }
  function renderPins() { $('pinCount').textContent = store.pins.length ? '(' + store.pins.length + ')' : ''; if (cmpOpen()) renderCompare(); }
  function pinHTML(id, what) { return '<button class="act pin' + (pinned(id) ? ' on' : '') + '" data-act="pin" aria-pressed="' + pinned(id) + '" title="' + (pinned(id) ? 'Bỏ ghim' : 'Ghim ' + what + ' để so sánh') + '">' + ICON.pin + '</button>'; }
  // Khung xem trước: đang xem kiểu khác kiểu chính thì ghim riêng kiểu đó
  function stagePinId() { var s = STYLE[stageStyleName]; return s && s.ps && stageStyleName !== stageFam.primary ? 'ps:' + s.ps : stageFam.key; }

  /* ---- Menu chuột phải ---- */
  var ctxFam = null, ctxPin = '';
  function placeMenu(m, x, y) {
    var P = $('panel').getBoundingClientRect();
    m.className = 'menu on';
    var w = m.offsetWidth, h = m.offsetHeight;
    var left = Math.min(x - P.left, P.width - w - 6), top = Math.min(y - P.top, P.height - h - 6);
    m.style.left = Math.max(6, left) + 'px'; m.style.top = Math.max(6, top) + 'px';
  }
  /* Bảng nhãn, giống bên card Chữ: cả họ hoặc chỉ một kiểu */
  var tagAt = null, tagColor = ''; // tagAt: { f: họ, s: kiểu đang xem, one: gắn riêng kiểu đó }
  function tagRec(create) {
    if (!tagAt.one) return rec(tagAt.f.key, create);
    if (!create) return face(tagAt.s.ps);
    if (!store.faces) store.faces = {};
    return store.faces[tagAt.s.ps] || (store.faces[tagAt.s.ps] = { fav: false, tags: [] });
  }
  function renderTagRows() {
    var r = tagRec();
    function row(attr, on, mark, name, key) { return '<button class="it" ' + attr + ' aria-pressed="' + on + '">' + mark + '<span class="nm">' + name + '</span><kbd>' + key + '</kbd><span class="ck">' + (on ? '✓' : '') + '</span></button>'; }
    $('tagMenu').querySelector('.tm-list').innerHTML = row('data-fav', !!r.fav, '<span class="fv' + (r.fav ? ' on' : '') + '">' + ICON.star + '</span>', 'Yêu thích', '') +
      store.tags.map(function (t, i) { return row('data-t="' + t.id + '"', r.tags.indexOf(t.id) >= 0, '<span class="cdot" style="background:' + t.color + '"></span>', esc(t.name), i < 9 ? i + 1 : ''); }).join('');
    [].forEach.call($('tagMenu').querySelectorAll('[data-one]'), function (b) { var on = (b.getAttribute('data-one') === '1') === !!tagAt.one; b.className = on ? 'on' : ''; b.setAttribute('aria-checked', String(on)); });
    [].forEach.call($('tagMenu').querySelectorAll('[data-c]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-c') === tagColor)); });
  }
  function openTagMenu(x, btn) {
    hideMenus(); var f = x.f, s = x.s || (stageFam === f && f.styles.filter(function (y) { return y.name === stageStyleName; })[0]) || f.styles.filter(function (y) { return y.name === f.primary; })[0];
    tagAt = { f: f, s: s, one: !!x.s }; tagColor = PALETTE[store.tags.length % PALETTE.length];
    $('tagMenu').innerHTML = '<div class="tm-name">' + esc(displayName(f)) + '</div>' +
      '<div class="seg" role="radiogroup" aria-label="Gắn cho"><button data-one="0" role="radio">Cả họ</button><button data-one="1" role="radio"' + (s && s.ps ? '' : ' disabled') + '>Chỉ ' + esc(s ? s.style : 'kiểu này') + '</button></div>' +
      '<div class="tm-list"></div><div class="tm-sw" role="group" aria-label="Màu nhãn mới">' + PALETTE.map(function (c) { return '<button data-c="' + c + '" style="background:' + c + '" title="Màu nhãn mới" aria-label="Màu ' + c + '"></button>'; }).join('') + '</div>' +
      '<form class="tm-new"><input type="text" maxlength="24" placeholder="Tên nhãn mới" aria-label="Tên nhãn mới" autocomplete="off"><button class="btn" type="submit">Thêm</button></form>' +
      '<button class="tm-mgr" data-mgr>Đổi tên, xoá nhãn…</button>';
    renderTagRows(); var b = btn.getBoundingClientRect(); placeMenu($('tagMenu'), b.right - $('tagMenu').offsetWidth, b.bottom + 4); $('tagMenu').focus();
  }
  function tagSaved() { var r = tagAt.one && tagRec(); if (r && !r.fav && !r.tags.length && store.faces) delete store.faces[tagAt.s.ps]; save(); renderRows(); updateStage(); renderChipCountsLater(); renderTagRows(); }
  function flipTag(id) { var r = tagRec(true), i = r.tags.indexOf(id); if (i < 0) r.tags.push(id); else r.tags.splice(i, 1); tagSaved(); }
  $('tagMenu').addEventListener('click', function (e) { // bảng để mở, gắn được nhiều nhãn liền tay
    var b = e.target.closest('button'), id; if (!b || !tagAt) return;
    if (b.hasAttribute('data-one')) { tagAt.one = b.getAttribute('data-one') === '1'; renderTagRows(); }
    else if (b.hasAttribute('data-c')) { tagColor = b.getAttribute('data-c'); renderTagRows(); $('tagMenu').querySelector('input').focus(); }
    else if (b.hasAttribute('data-mgr')) { hideMenus(); openTagManager(); }
    else if (b.hasAttribute('data-fav')) { var r = tagRec(true); r.fav = !r.fav; tagSaved(); }
    else if ((id = b.getAttribute('data-t'))) flipTag(id);
  });
  $('tagMenu').addEventListener('submit', function (e) {
    e.preventDefault(); var el = $('tagMenu').querySelector('input'), t = ensureTag(el.value, tagColor); if (!t) { el.focus(); return; }
    var r = tagRec(true); if (r.tags.indexOf(t.id) < 0) r.tags.push(t.id);
    el.value = ''; tagColor = PALETTE[store.tags.length % PALETTE.length]; tagSaved(); refilter(); status('Đã gắn nhãn “' + t.name + '”');
  });
  $('tagMenu').addEventListener('keydown', function (e) { // phím 1 đến 9: bật tắt nhãn
    if (e.key === 'Escape') { hideMenus(); return; }
    if (e.target.tagName === 'INPUT' || !/^[1-9]$/.test(e.key)) return; var t = store.tags[+e.key - 1]; if (t) { e.preventDefault(); flipTag(t.id); $('tagMenu').focus(); }
  });
  function hideMenus() { $('tagMenu').className = 'menu'; $('ctx').className = 'menu'; $('mainMenu').className = 'menu'; }
  document.addEventListener('mousedown', function (e) { if (!e.target.closest('.menu')) hideMenus(); });
  $('listInner').addEventListener('contextmenu', function (e) {
    var it = itemAt(e.target); if (!it) return;
    e.preventDefault();
    var f = it.f; ctxFam = f; ctxPin = it.t === 's' && it.s.ps ? 'ps:' + it.s.ps : f.key;
    if (!sel[f.key]) { sel = {}; sel[f.key] = 1; renderRows(); renderBatch(); }
    var r = rec(f.key), c = scriptCache[f.key] || detect(f);
    scriptCache[f.key] = c;
    var langs = SCRIPTS.map(function (s) {
      var v = c.s[s.id]; return '<span class="' + (v === 1 ? 'ok' : v === 2 ? 'part' : 'no') + '">' + (v === 1 ? '✓' : v === 2 ? '◐' : '✗') + s.label + '</span>';
    }).join(' ');
    var h = '<div class="head"><b style="' + esc(fontDecl(f.primary)) + '">' + esc(displayName(f)) + '</b>' +
      '<div class="hint">' + (r.alias ? 'Tên gốc: ' + esc(f.name) + '<br>' : '') + f.styles.length + ' kiểu · dùng ' + (r.used || 0) + ' lần</div>' +
      '<div class="hint">' + langs + '</div>' + (c.s.vi === 2 ? '<div class="hint part">Thiếu dấu: ' + esc(c.vm) + '</div>' : '') + '</div>';
    h += '<button class="it" data-m="apply">Áp vào chữ đang chọn</button>';
    h += '<button class="it" data-m="rename">Đổi tên hiển thị…</button>';
    if (r.alias) h += '<button class="it" data-m="unalias">Dùng lại tên gốc</button>';
    h += '<button class="it" data-m="pin">' + (pinned(ctxPin) ? 'Bỏ ghim so sánh' : ctxPin === f.key ? 'Ghim để so sánh' : 'Ghim riêng kiểu ' + esc(it.s.style)) + '</button>';
    h += '<button class="it" data-m="copy">Sao chép tên font</button>';
    h += '<div class="sep"></div><div class="sub">Nhãn</div>';
    for (var i = 0; i < store.tags.length; i++) {
      var t = store.tags[i], on = r.tags.indexOf(t.id) >= 0;
      h += '<button class="it" data-m="tag" data-t="' + t.id + '"><span class="ck">' + (on ? '✓' : '') + '</span><span class="dot" style="width:8px;height:8px;border-radius:50%;background:' + t.color + '"></span>' + esc(t.name) + '</button>';
    }
    h += '<button class="it" data-m="newtag">+ Nhãn mới…</button>';
    $('ctx').innerHTML = h;
    placeMenu($('ctx'), e.clientX, e.clientY);
  });
  $('ctx').addEventListener('click', function (e) {
    var b = e.target.closest('[data-m]'); if (!b || !ctxFam) return;
    var m = b.getAttribute('data-m'), f = ctxFam, r;
    hideMenus();
    if (m === 'apply') applyFont(f);
    else if (m === 'rename') promptBox('Đổi tên hiển thị', 'Tên gốc “' + f.name + '” vẫn tìm được.', rec(f.key).alias || f.name, function (v) {
      r = rec(f.key, true); r.alias = (v && v !== f.name) ? v : ''; save(); refilter(); status('Đã đổi tên: ' + (r.alias || f.name));
    });
    else if (m === 'unalias') { rec(f.key, true).alias = ''; save(); refilter(); }
    else if (m === 'pin') togglePin(ctxPin);
    else if (m === 'copy') { copyText(f.primary); status('Đã chép “' + f.primary + '”'); }
    else if (m === 'tag') { var tid = b.getAttribute('data-t'); if (rec(f.key).tags.indexOf(tid) >= 0) removeTag(f.key, tid); else addTag(f.key, tid); save(); refilter(); }
    else if (m === 'newtag') promptBox('Thêm nhãn cho “' + displayName(f) + '”', 'Nhãn đã có thì chỉ gắn thêm.', '', function (v) {
      var t = ensureTag(v); if (!t) return; addTag(f.key, t.id); save(); refilter(); status('Đã gắn nhãn “' + t.name + '”');
    });
  });
  function copyText(s) {
    var t = document.createElement('textarea'); t.value = s; t.style.cssText = 'position:fixed;left:-999px';
    document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(t);
  }

  /* ---- Thanh chọn nhiều ---- */
  function selKeys() { return Object.keys(sel); }
  function renderBatch() {
    var keys = selKeys(), b = $('batch');
    if (keys.length < 2) { b.className = 'batch'; return; }
    b.className = 'batch on'; $('batchN').textContent = keys.length;
    var common = store.tags.filter(function (t) { return keys.every(function (k) { return rec(k).tags.indexOf(t.id) >= 0; }); });
    $('batchTags').innerHTML = common.length ? common.map(function (t) {
      return '<span class="chip" data-rm="' + t.id + '"><span class="dot" style="background:' + t.color + '"></span>' + esc(t.name) + '<span class="x">✕</span></span>';
    }).join('') : '<span class="hint">Chưa có nhãn chung</span>';
    $('batchAdd').innerHTML = store.tags.filter(function (t) { return common.indexOf(t) < 0; }).map(function (t) {
      return '<span class="chip" data-add="' + t.id + '"><span class="dot" style="background:' + t.color + '"></span>+ ' + esc(t.name) + '</span>';
    }).join('');
  }
  $('batch').addEventListener('click', function (e) {
    var el = e.target.closest('[data-rm],[data-add]'); if (!el) return;
    var keys = selKeys(), id = el.getAttribute('data-rm') || el.getAttribute('data-add'), add = el.hasAttribute('data-add');
    keys.forEach(function (k) { if (add) addTag(k, id); else removeTag(k, id); });
    save(); refilter(); renderBatch();
    status((add ? 'Đã gắn' : 'Đã gỡ') + ' “' + tagById(id).name + '” ' + (add ? 'cho ' : 'khỏi ') + keys.length + ' font');
  });
  $('batchAddBtn').onclick = function () {
    var t = ensureTag($('batchInput').value); if (!t) return;
    selKeys().forEach(function (k) { addTag(k, t.id); });
    $('batchInput').value = ''; save(); refilter(); renderBatch(); status('Đã gắn “' + t.name + '” cho ' + selKeys().length + ' font');
  };
  $('batchInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('batchAddBtn').onclick(); });
  $('batchClear').onclick = function () { sel = {}; renderRows(); renderBatch(); };

  /* ================= 8. Ô tìm, chip, sắp xếp, xem trước ================= */
  var qT = null;
  $('q').addEventListener('input', function () {
    F.q = this.value; F.smart = null; $('searchWrap').className = 'search-wrap' + (F.q ? ' has' : '');
    clearTimeout(qT); qT = setTimeout(refilter, 120);
  });
  $('qClear').onclick = function () { $('q').value = ''; F.q = ''; $('searchWrap').className = 'search-wrap'; refilter(); };
  $('filterBtn').onclick = function () {
    var c = $('filterCard'), on = c.style.display === 'none';
    c.style.display = on ? '' : 'none'; $('stripWrap').style.display = on ? 'none' : '';
    this.className = 'icon-btn' + (on ? ' on' : '');
  };
  ['scriptChips', 'tagChips'].forEach(function (id) {
    $(id).addEventListener('click', function (e) { var c = e.target.closest('[data-chip]'); if (c) cycleChip(c.getAttribute('data-chip')); });
  });
  $('smartChips').addEventListener('click', function (e) { var c = e.target.closest('[data-smart]'); if (c) applySmart(c.getAttribute('data-smart')); });
  $('strip').addEventListener('click', function (e) {
    var c = e.target.closest('[data-chip],[data-smart],[data-clear]'); if (!c) return;
    if (c.hasAttribute('data-clear')) { F.inc = {}; F.exc = {}; F.smart = null; refilter(); }
    else if (c.hasAttribute('data-smart')) applySmart(c.getAttribute('data-smart'));
    else cycleChip(c.getAttribute('data-chip'));
  });
  $('strip').addEventListener('wheel', function (e) { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); this.scrollLeft += e.deltaY; } }, { passive: false });
  $('strip').addEventListener('contextmenu', function (e) {
    var c = e.target.closest('[data-smart]'); if (!c) return; e.preventDefault();
    $('smartChips').querySelector('[data-smart="' + c.getAttribute('data-smart') + '"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
  });
  function applySmart(id) {
    var s = null;
    for (var i = 0; i < store.smart.length; i++) if (store.smart[i].id === id) s = store.smart[i];
    if (F.smart === id || !s) { F = { q: '', inc: {}, exc: {}, mode: 'all', sort: F.sort, smart: null }; }
    else { F.inc = JSON.parse(JSON.stringify(s.inc)); F.exc = JSON.parse(JSON.stringify(s.exc)); F.mode = s.mode; F.q = s.q || ''; F.smart = id; }
    $('q').value = F.q; $('searchWrap').className = 'search-wrap' + (F.q ? ' has' : '');
    refilter();
  }
  $('smartChips').addEventListener('contextmenu', function (e) {
    var c = e.target.closest('[data-smart]'); if (!c) return; e.preventDefault();
    var id = c.getAttribute('data-smart');
    confirmBox('Xoá Smart tag này?', 'Chỉ xoá bộ lọc đã lưu, không đụng tới font.', function () {
      store.smart = store.smart.filter(function (s) { return s.id !== id; }); if (F.smart === id) F.smart = null; save(); renderChips();
    });
  });
  $('matchSeg').addEventListener('click', function (e) { var m = e.target.getAttribute('data-m'); if (m) { F.mode = m; F.smart = null; refilter(); } });
  $('clearFilter').onclick = function () { F.inc = {}; F.exc = {}; F.smart = null; refilter(); };
  $('saveSmart').onclick = function () {
    if (!Object.keys(F.inc).length && !Object.keys(F.exc).length && !F.q) { status('Chọn ít nhất 1 điều kiện lọc trước khi lưu', 'warn'); return; }
    promptBox('Lưu Smart tag', describeFilter(), '', function (v) {
      if (!v) return;
      var s = { id: uid(), name: v, inc: JSON.parse(JSON.stringify(F.inc)), exc: JSON.parse(JSON.stringify(F.exc)), mode: F.mode, q: F.q };
      store.smart.push(s); F.smart = s.id; save(); renderChips(); status('Đã lưu Smart tag “' + v + '”');
    });
  };
  function chipLabel(id) {
    var p = id.slice(0, 2), v = id.slice(2), i;
    if (p === 's:') for (i = 0; i < SCRIPTS.length; i++) if (SCRIPTS[i].id === v) return SCRIPTS[i].label;
    if (p === 't:') { var t = tagById(v); return t ? t.name : '?'; }
    for (i = 0; i < FIXED.length; i++) if (FIXED[i].id === id) return FIXED[i].label;
    return id;
  }
  function describeFilter() {
    var inc = Object.keys(F.inc).map(chipLabel), exc = Object.keys(F.exc).map(chipLabel), s = [];
    if (inc.length) s.push((F.mode === 'all' ? 'Có tất cả: ' : 'Có một trong: ') + inc.join(', '));
    if (exc.length) s.push('Không có: ' + exc.join(', '));
    if (F.q) s.push('Tìm: “' + F.q + '”');
    return s.join(' · ');
  }
  $('sort').onchange = function () { F.sort = this.value; refilter(); $('list').scrollTop = 0; };
  var pvT = null;
  $('previewText').addEventListener('input', function () { if ($('cmpText').value !== this.value) $('cmpText').value = this.value; clearTimeout(pvT); pvT = setTimeout(function () { renderRows(); updateStage(); if (cmpOpen()) renderCompare(); }, 60); });
  $('size').addEventListener('input', function () { $('sizeVal').value = this.value + ' px'; rebuildItems(); });
  $('sizeVal').addEventListener('change', function () { var v = parseInt(this.value, 10) || 18; v = Math.max(11, Math.min(44, v)); $('size').value = v; this.value = v + ' px'; rebuildItems(); });
  // Lăn chuột trên ô số để chỉnh (giống power-ux của SV)
  [['sizeVal', 'size'], ['cmpSizeVal', 'cmpSize']].forEach(function (p) {
    $(p[0]).addEventListener('wheel', function (e) { e.preventDefault(); var r = $(p[1]); r.value = +r.value + (e.deltaY < 0 ? 1 : -1); r.dispatchEvent(new Event('input')); }, { passive: false });
  });

  /* Nút ⌨: hộp nhập riêng, tránh lỗi IME của panel CEP trong Photoshop */
  Array.prototype.forEach.call(document.querySelectorAll('[data-ime]'), function (b) {
    b.onclick = function () {
      var target = $(b.getAttribute('data-ime'));
      promptBox('Nhập chữ', 'Hộp nhập riêng: gõ được tiếng Việt, tiếng Trung kể cả khi panel không nhận bộ gõ.', target.value, function (v) {
        target.value = v; target.dispatchEvent(new Event('input'));
      });
    };
  });

  /* ================= 9. Trong file ================= */
  var docFonts = [], repFrom = null;
  function famOfName(name) {
    for (var i = 0; i < families.length; i++) { var f = families[i]; for (var j = 0; j < f.styles.length; j++) if (f.styles[j].name === name || f.styles[j].ps === name) return f; }
    return null;
  }
  function suggestFor(name) {
    var key = squash(splitStyle(name).base.replace(/^(utm|svn|ftm|vni|1ftv)[\s\-_]*/i, '')), best = null;
    if (key.length < 3) return null;
    for (var i = 0; i < families.length; i++) if (squash(families[i].name).indexOf(key) >= 0) { best = families[i]; break; }
    return best;
  }
  /* Tin app: font Adobe đi kèm app không có trong font-scan nhưng vẫn dùng được, không phải font thiếu */
  function isMissing(d, f) { return d.missing === undefined ? !f : d.missing; }
  function loadDoc() {
    $('docList').innerHTML = '<div class="hint">Đang quét tài liệu…</div>';
    Host.getDocFonts(function (list) { docFonts = list; renderDoc(); });
  }
  function renderDoc() {
    var miss = 0;
    $('docList').innerHTML = docFonts.map(function (d, i) {
      var f = famOfName(d.name) || famByKey[d.name], missing = isMissing(d, f);
      if (missing) miss++;
      var sug = missing ? suggestFor(d.name) : null;
      return '<div class="doc-row' + (missing ? ' missing' : '') + (repFrom === d.name ? ' on' : '') + '" data-d="' + i + '">' +
        '<div class="main"><div class="name" style="' + (missing ? 'font-family:var(--font-ui)' : esc(fontDecl(d.name))) + '">' + esc(d.family ? d.family + ' ' + d.style : d.name) + '</div>' +
        '<div class="meta">' + d.count + ' đối tượng · ' + (missing ? '<span class="part">⚠ Thiếu trên máy</span>' + (sug ? ' · gợi ý: <b>' + esc(sug.name) + '</b>' : '') : 'có trên máy') + '</div></div>' +
        '<button class="btn sm" data-selfont="' + i + '" title="Chọn các đối tượng dùng font này">Chọn</button></div>';
    }).join('');
    $('docHint').innerHTML = docFonts.length + ' font' + (miss ? ' · <span class="part">' + miss + ' font thiếu</span> — bấm dòng đó rồi chọn font thay ở dưới' : ' · đủ hết trên máy');
  }
  $('docList').addEventListener('click', function (e) {
    var sb = e.target.closest('[data-selfont]');
    if (sb) { var d0 = docFonts[+sb.getAttribute('data-selfont')]; Host.selectByFont(d0.name, function (r) { status(r.msg); syncDevSel(); }); return; }
    var row = e.target.closest('[data-d]'); if (!row) return;
    var d = docFonts[+row.getAttribute('data-d')];
    repFrom = d.name; $('repFrom').value = d.name;
    var sug = isMissing(d, famOfName(d.name)) ? suggestFor(d.name) : null;
    if (sug && !$('repTo').value) $('repTo').value = sug.primary;
    renderDoc(); checkRep();
  });
  $('docRefresh').onclick = loadDoc;
  var repIdx = -1;
  $('repTo').addEventListener('input', function () {
    var k = norm(this.value).trim(), out = [];
    if (k) for (var i = 0; i < families.length && out.length < 40; i++) if (families[i].norm.indexOf(k) >= 0 || norm(rec(families[i].key).alias).indexOf(k) >= 0) out.push(families[i]);
    $('repSuggest').innerHTML = out.map(function (f) { return '<div data-n="' + esc(f.primary) + '" style="' + esc(fontDecl(f.primary)) + '">' + esc(displayName(f)) + '</div>'; }).join('');
    $('repSuggest').className = 'suggest' + (out.length ? ' on' : '');
    repIdx = -1; checkRep();
  });
  $('repSuggest').addEventListener('click', function (e) { var d = e.target.closest('[data-n]'); if (!d) return; $('repTo').value = d.getAttribute('data-n'); $('repSuggest').className = 'suggest'; checkRep(); });
  function checkRep() { $('repGo').disabled = !(repFrom && famOfName($('repTo').value) && $('repTo').value !== repFrom); }
  $('repGo').onclick = function () {
    var to = $('repTo').value;
    Host.replaceFont(repFrom, STYLE[to] ? STYLE[to].ps : to, function (res) { status(res.msg); repFrom = null; $('repFrom').value = ''; $('repTo').value = ''; checkRep(); loadDoc(); }, STYLE[to]);
  };

  /* ================= 10. So sánh ================= */
  // Một mục ghim là tên họ, hoặc "ps:<tên PostScript>" khi ghim riêng một kiểu
  function pinAt(id) {
    var one = id.indexOf('ps:') === 0, ps = one ? id.slice(3) : '', f = famByKey[one ? (STYLE[ps] || {}).fam : id], s = null;
    if (!f) return null;
    var want = one ? '' : (store.pinStyle || {})[id] || f.primary;
    f.styles.forEach(function (x) { if (one ? x.ps === ps : x.name === want) s = x; });
    return s || !one ? { f: f, s: s || f.styles[0], one: one } : null;
  }
  function cmpOpen() { return $('v-cmp').className.indexOf('on') >= 0; }
  function cmpEye() { return store.settings.cmpFit !== 'px'; }
  /* Chiều cao chữ x và chữ H, tính theo 1 em. Đo trên canvas nên không cần đọc file font */
  var inkCache = {}, inkCtx = null;
  function inkOf(name) {
    if (inkCache[name]) return inkCache[name];
    var s = STYLE[name], r = { x: 0, h: 0 };
    try {
      inkCtx = inkCtx || document.createElement('canvas').getContext('2d');
      inkCtx.font = (s && s.it ? 'italic ' : '') + (s ? s.w + ' ' : '') + '200px ' + (s ? (s.fam1 ? cssFont(s.fam1) + ', ' : '') + cssFont(s.fam) : cssFont(name)) + ', sans-serif';
      r.x = (inkCtx.measureText('x').actualBoundingBoxAscent || 0) / 200; r.h = (inkCtx.measureText('H').actualBoundingBoxAscent || 0) / 200;
    } catch (e) {}
    return (inkCache[name] = r);
  }
  // Bằng mắt: chữ thường cao bằng nhau. Câu toàn chữ hoa, hoặc font chỉ có chữ hoa, thì canh theo chữ hoa
  function cmpPx(name, size, txt) {
    if (!cmpEye()) return size;
    var k = inkOf(name), caps = txt === txt.toUpperCase() || k.x > k.h * 0.95, r = caps ? 0.7 / k.h : 0.5 / k.x;
    return isFinite(r) && r > 0 ? Math.round(size * Math.max(0.4, Math.min(2.5, r)) * 10) / 10 : size;
  }
  function cmpText() { return $('cmpText').value.trim() || 'Sáng tạo Việt Nam'; }
  function viNote(p) {
    var cov = p.s.cov, vm = p.s.vm || '', full, c;
    if (cov === undefined) { c = scriptCache[p.f.key] || (scriptCache[p.f.key] = detect(p.f)); full = c.s.vi === 1; vm = c.s.vi === 2 ? c.vm : ''; } else full = /\bvi\b/.test(cov);
    return full ? '' : vm ? '<span class="badge vi-part" title="Thiếu: ' + esc(vm) + '">VI −' + vm.length + '</span>' : '<span class="badge vi-part" title="Font không có dấu tiếng Việt, chữ có dấu đang hiện bằng font khác">VI ✗</span>';
  }
  function sizeCompare() {
    var size = +$('cmpSize').value, txt = cmpText();
    [].forEach.call($('cmpList').querySelectorAll('.sample'), function (el) { el.style.fontSize = cmpPx(el.getAttribute('data-n'), size, txt) + 'px'; });
  }
  function renderCompare() {
    var txt = cmpText(), n = store.pins.length;
    $('v-cmp').classList.toggle('none', !n);
    if (!n) $('cmpFavs').style.display = favPins().length ? '' : 'none';
    [].forEach.call($('cmpFit').children, function (b) { var on = (b.getAttribute('data-fit') === 'px') !== cmpEye(); b.className = on ? 'on' : ''; b.setAttribute('aria-pressed', String(on)); });
    $('cmpList').innerHTML = store.pins.map(function (id, i) {
      var p = pinAt(id), un = '<button class="icon-btn sm" data-un title="Bỏ ghim">✕</button>', grip = '<span class="grip" draggable="true" title="Kéo để đổi thứ tự">⠿</span>';
      if (!p) return '<div class="cmp gone" data-i="' + i + '"><div class="bar">' + grip + '<b>' + esc(id.replace(/^ps:/, '')) + '</b><span class="hint">Máy này chưa cài</span><span class="sp"></span>' + un + '</div></div>';
      var opts = p.f.styles.map(function (s) { return '<option value="' + esc(s.name) + '"' + (s === p.s ? ' selected' : '') + '>' + esc(s.style) + '</option>'; }).join('');
      return '<div class="cmp" data-i="' + i + '"><div class="sample" data-n="' + esc(p.s.name) + '" style="' + esc(fontDecl(p.s.name)) + '">' + esc(txt) + '</div>' +
        '<div class="bar">' + grip + '<b title="' + esc(displayName(p.f)) + '">' + esc(displayName(p.f)) + '</b>' +
        (p.f.styles.length > 1 ? '<select class="select-pill" data-st title="Kiểu chữ">' + opts + '</select>' : '') + viNote(p) +
        '<span class="sp"></span><button class="btn sm commit" data-ap title="Áp vào chữ đang chọn, giữ nguyên cỡ">Áp</button>' + un + '</div></div>';
    }).join('');
    sizeCompare();
  }
  function cmpIndex(el) { var c = el.closest && el.closest('.cmp'); return c ? +c.getAttribute('data-i') : -1; }
  $('cmpList').addEventListener('change', function (e) {
    if (!e.target.hasAttribute('data-st')) return;
    var i = cmpIndex(e.target), id = store.pins[i], p = pinAt(id), v = e.target.value;
    if (p.one) {
      var s = p.f.styles.filter(function (x) { return x.name === v; })[0], nid = 'ps:' + s.ps;
      if (store.pins.indexOf(nid) >= 0) { status('Kiểu ' + s.style + ' đã ghim rồi', 'warn'); renderCompare(); return; }
      store.pins[i] = nid;
    } else { if (!store.pinStyle) store.pinStyle = {}; store.pinStyle[id] = v; }
    save(); renderRows(); updateStage(); renderCompare();
  });
  $('cmpList').addEventListener('click', function (e) {
    var i = cmpIndex(e.target); if (i < 0) return;
    if (e.target.closest('[data-un]')) togglePin(store.pins[i]);
    else if (e.target.closest('[data-ap]')) { var p = pinAt(store.pins[i]); if (p) applyFont(p.f, p.s.name); }
  });
  /* Kéo ⠿ để đổi thứ tự */
  var cmpDrag = -1;
  function cmpMark(e) {
    [].forEach.call($('cmpList').children, function (c) { c.classList.remove('up', 'down'); });
    var c = e && e.target.closest && e.target.closest('.cmp'); if (!c) return -1;
    var r = c.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2; c.classList.add(after ? 'down' : 'up');
    return +c.getAttribute('data-i') + (after ? 1 : 0);
  }
  $('cmpList').addEventListener('dragstart', function (e) {
    if (!e.target.classList || !e.target.classList.contains('grip')) return;
    cmpDrag = cmpIndex(e.target); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', store.pins[cmpDrag]);
    if (e.dataTransfer.setDragImage) e.dataTransfer.setDragImage(e.target.closest('.cmp'), 10, 10);
  });
  $('cmpList').addEventListener('dragover', function (e) { if (cmpDrag >= 0) { e.preventDefault(); cmpMark(e); } });
  $('cmpList').addEventListener('drop', function (e) {
    if (cmpDrag < 0) return; e.preventDefault();
    var to = cmpMark(e), from = cmpDrag; cmpDrag = -1; if (to < 0) return;
    if (to > from) to--; if (to !== from) { store.pins.splice(to, 0, store.pins.splice(from, 1)[0]); save(); }
    renderCompare();
  });
  $('cmpList').addEventListener('dragend', function () { cmpDrag = -1; cmpMark(null); });
  $('cmpSize').addEventListener('input', function () { $('cmpSizeVal').value = this.value + ' px'; sizeCompare(); });
  $('cmpSizeVal').addEventListener('change', function () { var v = Math.max(14, Math.min(72, parseInt(this.value, 10) || 30)); $('cmpSize').value = v; this.value = v + ' px'; sizeCompare(); });
  $('cmpFit').addEventListener('click', function (e) { var b = e.target.closest('[data-fit]'); if (!b) return; store.settings.cmpFit = b.getAttribute('data-fit'); save(); renderCompare(); });
  // Câu mẫu dùng chung với ô xem trước ở Thư viện
  $('cmpText').addEventListener('input', function () { $('previewText').value = this.value; $('previewText').dispatchEvent(new Event('input')); });
  /* Tab trống: ghim nhanh font Yêu thích */
  function favPins() {
    var out = [];
    families.forEach(function (f) {
      if (rec(f.key).fav) out.push(f.key);
      if (store.faces) f.styles.forEach(function (s) { if (s.ps && face(s.ps).fav) out.push('ps:' + s.ps); });
    });
    return out.slice(0, MAX_PINS);
  }
  $('cmpFavs').onclick = function () { store.pins = favPins(); save(); renderRows(); renderPins(); updateStage(); };
  $('cmpLib').onclick = function () { $('subnav').querySelector('[data-v="lib"]').click(); };

  /* ================= 11. Điều hướng ================= */
  $('subnav').addEventListener('click', function (e) {
    var v = e.target.closest('[data-v]'); if (!v) return; v = v.getAttribute('data-v');
    Array.prototype.forEach.call(this.children, function (b) { b.className = b.getAttribute('data-v') === v ? 'on' : ''; });
    ['lib', 'doc', 'cmp'].forEach(function (n) { $('v-' + n).className = 'view' + (n === v ? ' on' : ''); });
    $('batch').style.visibility = v === 'lib' ? '' : 'hidden';
    if (v === 'doc') loadDoc(); else if (v === 'cmp') renderCompare(); else renderRows();
  });

  /* ================= 12. Hộp thoại + menu ☰ ================= */
  function openModal(html, onBind) { $('modal').innerHTML = html; $('modalBg').className = 'modal-bg on'; if (onBind) onBind($('modal')); }
  function closeModal() { $('modalBg').className = 'modal-bg'; }
  $('modalBg').addEventListener('mousedown', function (e) { if (e.target === this) closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeModal(); hideMenus(); } });
  function promptBox(title, hint, val, cb) {
    openModal('<h3>' + esc(title) + '</h3>' + (hint ? '<div class="hint">' + esc(hint) + '</div>' : '') +
      '<input class="pill-input plain" id="pIn" value="' + esc(val || '') + '"><div class="btns"><button class="btn" id="pNo">Huỷ</button><button class="btn commit" id="pOk">OK</button></div>',
      function () {
        var i = $('pIn'); i.focus(); i.select();
        var ok = function () { var v = i.value.trim(); closeModal(); cb(v); };
        $('pOk').onclick = ok; $('pNo').onclick = closeModal;
        i.addEventListener('keydown', function (e) { if (e.key === 'Enter') ok(); });
      });
  }
  function confirmBox(title, hint, cb) {
    openModal('<h3>' + esc(title) + '</h3><div class="hint">' + esc(hint) + '</div><div class="btns"><button class="btn" id="cNo">Huỷ</button><button class="btn danger" id="cOk">Đồng ý</button></div>',
      function () { $('cNo').onclick = closeModal; $('cOk').onclick = function () { closeModal(); cb(); }; });
  }

  function tagCount(id) { var n = 0; for (var k in store.fonts) if (store.fonts[k].tags.indexOf(id) >= 0) n++; return n; }
  function openTagManager() {
    var html = '<h3>Quản lý nhãn</h3><div class="hint">Kéo ⠿ để đổi thứ tự · bấm ô màu để đổi màu · sửa tên trực tiếp.</div><div class="tag-mgr" id="tagMgr">' +
      store.tags.map(function (t) {
        return '<div class="tag-item" draggable="true" data-id="' + t.id + '"><span class="grip">⠿</span><input type="color" value="' + t.color + '">' +
          '<input class="nm" value="' + esc(t.name) + '"><span class="n">' + tagCount(t.id) + '</span><button class="icon-btn sm" data-del title="Xoá nhãn">✕</button></div>';
      }).join('') + '</div><div class="field-row"><input class="pill-input plain" id="newTagIn" placeholder="Tên nhãn mới"><button class="btn" id="newTagBtn">Thêm</button></div>' +
      '<div class="btns"><button class="btn commit" id="tmDone">Xong</button></div>';
    openModal(html, function () {
      var box = $('tagMgr'), dragEl = null;
      box.addEventListener('dragstart', function (e) { dragEl = e.target.closest('.tag-item'); dragEl.className += ' drag'; });
      box.addEventListener('dragend', function () { if (dragEl) dragEl.className = 'tag-item'; dragEl = null; syncOrder(); });
      box.addEventListener('dragover', function (e) {
        e.preventDefault(); var over = e.target.closest('.tag-item'); if (!over || over === dragEl) return;
        var r = over.getBoundingClientRect(); box.insertBefore(dragEl, e.clientY < r.top + r.height / 2 ? over : over.nextSibling);
      });
      function syncOrder() {
        var ids = Array.prototype.map.call(box.children, function (el) { return el.getAttribute('data-id'); });
        store.tags.sort(function (a, b) { return ids.indexOf(a.id) - ids.indexOf(b.id); }); save(); renderChips();
      }
      box.addEventListener('input', function (e) {
        var it = e.target.closest('.tag-item'), t = tagById(it.getAttribute('data-id'));
        if (e.target.type === 'color') t.color = e.target.value; else if (e.target.value.trim()) t.name = e.target.value.trim();
        save(); renderChips(); renderRows();
      });
      box.addEventListener('click', function (e) {
        if (!e.target.closest('[data-del]')) return;
        var it = e.target.closest('.tag-item'), id = it.getAttribute('data-id');
        store.tags = store.tags.filter(function (t) { return t.id !== id; });
        for (var k in store.fonts) removeTag(k, id);
        for (k in (store.faces || {})) { var ti = store.faces[k].tags.indexOf(id); if (ti >= 0) store.faces[k].tags.splice(ti, 1); }
        delete F.inc['t:' + id]; delete F.exc['t:' + id];
        it.parentNode.removeChild(it); save(); refilter();
      });
      $('newTagBtn').onclick = function () { if (ensureTag($('newTagIn').value)) { save(); refilter(); openTagManager(); } };
      $('tmDone').onclick = closeModal;
    });
  }
  $('manageTags').onclick = openTagManager;

  /* ---- Nhập TXT: 【Nhãn】 rồi mỗi dòng 1 tên font ---- */
  var TXT_SAMPLE = '【Miễn phí】\nArial\nSegoe UI\n\n【Viết tay】\nSegoe Script\nInk Free';
  function findFamily(line) {
    var k = norm(line).trim(), s = squash(line), i, f, j;
    for (i = 0; i < families.length; i++) {
      f = families[i];
      if (f.norm === k || norm(rec(f.key).alias) === k) return { f: f, exact: true };
      for (j = 0; j < f.styles.length; j++) if (norm(f.styles[j].name) === k) return { f: f, exact: true };
    }
    for (i = 0; i < families.length; i++) if (squash(families[i].name) === s || squash(rec(families[i].key).alias) === s) return { f: families[i], exact: false };
    return null;
  }
  function importTxt(text) {
    var lines = text.split(/\r?\n/), cur = null, ok = 0, near = [], miss = [], i;
    for (i = 0; i < lines.length; i++) {
      var L = lines[i].trim(); if (!L) continue;
      var m = L.match(/^[【\[]\s*(.+?)\s*[】\]]$/);
      if (m) { cur = ensureTag(m[1]); continue; }
      if (!cur) continue;
      var hit = findFamily(L);
      if (!hit) { miss.push(L); continue; }
      addTag(hit.f.key, cur.id);
      if (hit.exact) ok++; else near.push(L + ' → ' + hit.f.name);
    }
    save(true); refilter();
    return 'Khớp đúng: ' + ok + '\nKhớp gần đúng (bỏ qua hoa/thường, dấu cách, gạch nối): ' + near.length + (near.length ? '\n  ' + near.join('\n  ') : '') +
      '\nKhông tìm thấy: ' + miss.length + (miss.length ? '\n  ' + miss.join('\n  ') : '') + '\n\nChỉ thêm nhãn, không xoá dữ liệu cũ.';
  }
  function openTxtImport() {
    openModal('<h3>Nhập TXT phân loại</h3><div class="hint">Dòng <b>【Tên nhãn】</b> mở một nhóm, mỗi dòng sau là một tên font. Một font ghi ở nhiều nhóm sẽ nhận nhiều nhãn.</div>' +
      '<textarea id="txtIn" placeholder="' + esc(TXT_SAMPLE) + '"></textarea>' +
      '<div class="field-row"><button class="btn" id="txtFile">Chọn file .txt</button><span class="hint" id="txtName"></span></div>' +
      '<div class="report" id="txtRep" style="display:none"></div>' +
      '<div class="btns"><button class="btn" id="txtNo">Đóng</button><button class="btn commit" id="txtGo">Nhập</button></div>', function () {
        $('txtNo').onclick = closeModal;
        $('txtFile').onclick = function () { pickFile('.txt', function (name, text) { $('txtIn').value = text; $('txtName').textContent = name; }); };
        $('txtGo').onclick = function () { var v = $('txtIn').value || ''; if (!v.trim()) { $('txtIn').value = TXT_SAMPLE; return; } $('txtRep').style.display = ''; $('txtRep').textContent = importTxt(v); };
      });
  }
  function pickFile(accept, cb) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = accept;
    inp.onchange = function () { var f = inp.files[0]; if (!f) return; var r = new FileReader(); r.onload = function () { cb(f.name, r.result); }; r.readAsText(f, 'utf-8'); };
    inp.click();
  }
  function exportJson() {
    if (Host.saveText) { Host.saveText('font-lab.json', JSON.stringify(store, null, 2), function (r) { if (r.msg) status(r.msg, r.ok ? '' : 'warn'); }); return; }
    var blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'font-lab.json'; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    status('Đã xuất font-lab.json');
  }
  function mergeStore(o) {
    var map = {}, n = 0;
    (o.tags || []).forEach(function (t) { var mine = tagByName(t.name) || ensureTag(t.name); if (!tagByName(t.name)) mine.color = t.color; map[t.id] = mine.id; });
    for (var k in (o.fonts || {})) {
      var src = o.fonts[k], r = rec(k, true); n++;
      (src.tags || []).forEach(function (id) { if (map[id] && r.tags.indexOf(map[id]) < 0) r.tags.push(map[id]); });
      r.fav = r.fav || !!src.fav; if (!r.alias && src.alias) r.alias = src.alias;
      r.used = Math.max(r.used || 0, src.used || 0); r.lastUsed = Math.max(r.lastUsed || 0, src.lastUsed || 0);
    }
    for (k in (o.faces || {})) {
      var sf = o.faces[k], mf = (store.faces = store.faces || {})[k] || (store.faces[k] = { fav: false, tags: [] });
      mf.fav = mf.fav || !!sf.fav; (sf.tags || []).forEach(function (id) { if (map[id] && mf.tags.indexOf(map[id]) < 0) mf.tags.push(map[id]); });
    }
    (o.smart || []).forEach(function (s) { if (!store.smart.some(function (x) { return x.name === s.name; })) store.smart.push(s); });
    return n;
  }
  function openBackupSettings() {
    var s = store.settings;
    openModal('<h3>Sao lưu</h3><div class="hint">Dữ liệu chính nằm ở %APPDATA%\\SCCTLM\\font-lab.json, SV và SF dùng chung. Bản sao lưu xoay vòng được ghi vào thư mục dưới đây. <b>Documents:</b> là thư mục Documents của máy. Muốn ghi ra ổ rời thì gõ <b>tên ổ</b> thay chữ cái, ví dụ <b>USB:\\sao-luu</b>.</div>' +
      '<div class="lbl">Thư mục</div><input class="pill-input plain" id="bkDir" value="' + esc(s.backupDir) + '">' +
      '<div class="slider-row"><span class="k" style="width:auto">Giữ</span><input type="range" id="bkKeep" min="3" max="30" value="' + s.keep + '"><input class="val" id="bkKeepV" value="' + s.keep + ' bản" readonly></div>' +
      '<label class="field-row hint"><input type="checkbox" id="bkAuto"' + (s.autoBackup ? ' checked' : '') + ' style="accent-color:var(--commit)"> Tự sao lưu sau mỗi 10 thay đổi</label>' +
      '<div class="btns"><button class="btn" id="bkNo">Đóng</button><button class="btn commit" id="bkNow">Lưu + sao lưu ngay</button></div>', function () {
        $('bkKeep').oninput = function () { $('bkKeepV').value = this.value + ' bản'; };
        $('bkNo').onclick = closeModal;
        $('bkNow').onclick = function () {
          s.backupDir = $('bkDir').value.trim() || s.backupDir; s.keep = +$('bkKeep').value; s.autoBackup = $('bkAuto').checked;
          save(true); Host.backup(s.backupDir, s.keep, store, function (r) { status(r.msg); }); closeModal();
        };
      });
  }
  var MENU = [
    { id: 'tags', label: 'Quản lý nhãn…' },
    { id: 'txt', label: 'Nhập TXT phân loại…' },
    { id: 'export', label: 'Xuất JSON' },
    { id: 'import', label: 'Nhập JSON (gộp)…' },
    { sep: 1 },
    { id: 'backup', label: 'Sao lưu…' },
    { id: 'click', label: 'Bấm vào font là áp ngay', check: function () { return store.settings.clickApply; } },
    { id: 'seen', label: 'Đánh dấu đã xem font mới' },
    { id: 'rescan', label: 'Dò lại hệ chữ' },
    { sep: 1 },
    { id: 'reset', label: 'Khôi phục mặc định…', danger: 1 }
  ];
  $('menuBtn').onclick = function (e) {
    e.stopPropagation();
    $('mainMenu').innerHTML = MENU.map(function (m) {
      if (m.sep) return '<div class="sep"></div>';
      return '<button class="it' + (m.danger ? ' danger' : '') + '" data-mm="' + m.id + '"' + (m.danger ? ' style="color:var(--err)"' : '') + '>' + (m.check ? '<span class="ck">' + (m.check() ? '✓' : '') + '</span>' : '') + m.label + '</button>';
    }).join('');
    var r = this.getBoundingClientRect(); placeMenu($('mainMenu'), r.right - 200, r.bottom + 4);
  };
  $('mainMenu').addEventListener('click', function (e) {
    var b = e.target.closest('[data-mm]'); if (!b) return; var id = b.getAttribute('data-mm'); hideMenus();
    if (id === 'tags') openTagManager();
    else if (id === 'txt') openTxtImport();
    else if (id === 'export') exportJson();
    else if (id === 'import') pickFile('.json', function (name, text) {
      try { var n = mergeStore(JSON.parse(text)); save(true); refilter(); status('Đã gộp ' + n + ' font từ ' + name); } catch (err) { status('File JSON không đọc được', 'warn'); }
    });
    else if (id === 'backup') openBackupSettings();
    else if (id === 'click') { store.settings.clickApply = !store.settings.clickApply; save(); status(store.settings.clickApply ? 'Bấm 1 lần là áp font' : 'Bấm đúp để áp font, bấm 1 lần chỉ chọn'); }
    else if (id === 'seen') { for (var k in store.fonts) delete store.fonts[k].isNew; save(); refilter(); }
    else if (id === 'rescan') { scriptCache = {}; localStorage.removeItem(SCRIPT_KEY); startScan(); }
    else if (id === 'reset') confirmBox('Khôi phục mặc định?', 'Xoá mọi nhãn, tên gọi khác, yêu thích và Smart tag ở cả SV và SF. Nên Xuất JSON trước.', function () {
      store = freshStore(); store.known = families.map(function (f) { return f.key; }); save(true); F = { q: '', inc: {}, exc: {}, mode: 'all', sort: 'name', smart: null }; refilter(); renderPins();
    });
  });

  /* ================= 13. Đồng bộ từ app kia ================= */
  Host.onStoreChanged(function (obj, from, desc) {
    store = recolor(obj); $('revText').textContent = 'rev ' + store.rev;
    refilter(); renderPins(); renderBatch(); updateStage();
    status('Đồng bộ từ ' + from + ': ' + desc, 'sync');
  });

  /* ================= 14. Host, theme, tab ================= */
  var TAB_ICONS = {
    daily: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4"/></svg>',
    type: '<svg viewBox="0 0 16 16"><path d="M3 4V2.5h10V4M8 2.5v11M6 13.5h4"/></svg>',
    board: '<svg viewBox="0 0 16 16"><rect x="3" y="3" width="10" height="10" rx="1"/><path d="M1 5h2M13 5h2M1 11h2M13 11h2"/></svg>',
    exp: '<svg viewBox="0 0 16 16"><path d="M8 10V2M5 5l3-3 3 3M3 10v3.5h10V10"/></svg>',
    explore: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><path d="M10.5 5.5 9 9l-3.5 1.5L7 7z"/></svg>',
    font: '<svg viewBox="0 0 16 16"><path d="M1.5 13 5 3l3.5 10M2.8 9.5h4.4M10.5 8.2c.6-.6 1.3-.8 2-.8 1.2 0 1.9.7 1.9 1.9V13M14.4 10.5c-2.6 0-3.9.5-3.9 1.5 0 .7.6 1.1 1.4 1.1 1.4 0 2.5-1 2.5-2.6"/></svg>'
  };
  var TABSETS = {
    SV: [['daily', 'Daily', '#4cc479'], ['type', 'Type Lab', '#d88bf0'], ['board', 'Artboard', '#5cd2ef'], ['exp', 'Export', '#ee8b78'], ['explore', 'Khám phá', '#b8ee8a'], ['font', 'Font', '#A8ADB7']],
    SF: [['daily', 'Daily', '#4cc479'], ['board', 'Artboard', '#5cd2ef'], ['exp', 'PDF', '#ee8b78'], ['explore', 'Khám phá', '#b8ee8a'], ['font', 'Font', '#A8ADB7']]
  };
  function renderTabs() {
    $('tabs').innerHTML = TABSETS[Host.name].map(function (t) {
      var on = t[0] === 'font';
      return '<button class="tab' + (on ? ' on' : '') + '" style="--tc:' + t[2] + '" title="' + t[1] + (on ? '' : ' (demo chỉ có tab Font)') + '">' + TAB_ICONS[t[0]] + (on ? '<span>' + t[1] + '</span>' : '') + '</button>';
    }).join('');
    $('wordmark').textContent = Host.name === 'SV' ? 'SCCTLM Vector' : 'SCCTLM Foto';
  }
  var THEMES = {
    darkest: { bg: '#262626', field: '#1a1a1a', control: '#363636', hover: '#404040', mode: 'dark' },
    dark: { bg: '#323232', field: '#232323', control: '#3f3f3f', hover: '#4a4a4a', mode: 'dark' },
    light: { bg: '#B8B8B8', field: '#d4d4d4', control: '#c8c8c8', hover: '#d6d6d6', mode: 'light' },
    lightest: { bg: '#F0F0F0', field: '#ffffff', control: '#e4e4e4', hover: '#d9d9d9', mode: 'lightest' }
  };
  /* Màu nền panel lấy từ Illustrator / Photoshop: {red, green, blue} 0-255 */
  function setSkin(c) {
    var avg = (c.red + c.green + c.blue) / 3, dark = avg < 128, s = document.documentElement.style;
    var mix = function (d) { return 'rgb(' + [c.red, c.green, c.blue].map(function (v) { return Math.max(0, Math.min(255, Math.round(v + d))); }).join(',') + ')'; };
    s.setProperty('--bg', mix(0)); s.setProperty('--field', mix(dark ? -15 : 25));
    s.setProperty('--control', mix(dark ? 13 : 14)); s.setProperty('--control-hover', mix(dark ? 24 : 26));
    if (dark) document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', avg > 215 ? 'lightest' : 'light');
  }
  function setTheme(id) {
    var t = THEMES[id], s = document.documentElement.style;
    s.setProperty('--bg', t.bg); s.setProperty('--field', t.field); s.setProperty('--control', t.control); s.setProperty('--control-hover', t.hover);
    if (t.mode === 'dark') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t.mode);
  }

  /* ================= 15. Nạp font ================= */
  function loadFonts(cb) {
    status('Đang đọc font từ ' + Host.app + '…');
    Host.listFonts(function (names, meta) {
      var indexed = names.length && typeof names[0] === 'object';
      if (!indexed) resolveFallbacks(names);
      families = groupFonts(names); famByKey = {};
      families.forEach(function (f) { famByKey[f.key] = f; });
      if (indexed) {   // hệ chữ đọc thẳng từ cmap bởi font-scan: chính xác, khỏi dò canvas
        scriptCache = {};
        families.forEach(function (f) {
          var c = (f.cov && f.cov.cov) || '', parts = ',' + c + ',', o = { s: {}, vm: (f.cov && f.cov.vm) || '' };
          SCRIPTS.forEach(function (sc) { o.s[sc.id] = parts.indexOf(',' + sc.id + ',') >= 0 ? 1 : 0; });
          o.s.vi = parts.indexOf(',vi,') >= 0 ? 1 : parts.indexOf(',vi~,') >= 0 ? 2 : 0;
          scriptCache[f.key] = o;
        });
      }
      // Font mới cài = chưa có trong danh sách đã biết
      var firstRun = !store.known, known = {}, newN = 0, t = now();
      (store.known || []).forEach(function (k) { known[k] = 1; });
      families.forEach(function (f) {
        if (!firstRun && !known[f.key]) { var r = rec(f.key, true); r.isNew = true; r.firstSeen = t; newN++; }
      });
      if (firstRun && !EMBED) {   // lần đầu: đánh dấu 3 font làm mẫu cho demo
        for (var i = 0; i < 3 && families.length; i++) { var r0 = rec(families[(families.length * (i + 1) / 4) | 0].key, true); r0.isNew = true; r0.firstSeen = t - i; }
      }
      var gone = (store.known || []).length !== families.length;
      if (families.length && (firstRun || newN || gone)) { store.known = families.map(function (f) { return f.key; }); save(true); }   // không đổi thì khỏi ghi file chung
      refilter(); renderPins(); startScan();
      status('Đã nạp ' + fmt(names.length) + ' kiểu → ' + fmt(families.length) + ' family' + (newN ? ' · ' + newN + ' font mới' : '') +
        (meta ? ' · font-scan ' + meta.ms + ' ms' : '') + (dupCount ? ' · ' + dupCount + ' kiểu cài trùng' : ''));
      if (cb) cb();
    });
  }

  /* ================= 16. Bảng điều khiển demo ================= */
  function syncDevSel() {
    if (EMBED) return;
    var n = Host.getSelectionCount(); $('devSelN').textContent = n;
    Array.prototype.forEach.call(document.querySelectorAll('[data-sel]'), function (b) { b.className = +b.getAttribute('data-sel') === n ? 'on' : ''; });
  }
  if (!EMBED) {
  $('devHost').addEventListener('click', function (e) {
    var h = e.target.getAttribute('data-h'); if (!h) return;
    Array.prototype.forEach.call(this.children, function (b) { b.className = b.getAttribute('data-h') === h ? 'on' : ''; });
    Host.setHost(h); renderTabs(); docFonts = []; repFrom = null;
    loadFonts(function () { status('Đang chạy trong ' + Host.app + ' · dữ liệu nhãn dùng chung, rev ' + store.rev, 'sync'); });
    if ($('v-doc').className.indexOf('on') >= 0) loadDoc();
  });
  $('devTheme').addEventListener('click', function (e) {
    var t = e.target.getAttribute('data-t'); if (!t) return;
    Array.prototype.forEach.call(this.children, function (b) { b.className = 'theme-sw' + (b.getAttribute('data-t') === t ? ' on' : ''); });
    setTheme(t); window.DEV_LOG('ThemeColorChanged → ' + t + ' (CEP: appSkinInfo.panelBackgroundColor)');
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-sel]'), function (b) {
    b.onclick = function () { Host.setSelection(+b.getAttribute('data-sel')); syncDevSel(); };
  });
  $('devNewFonts').onclick = function () {
    // Bỏ 2 family khỏi danh sách đã biết → lần nạp sau chúng là "font mới cài"
    var picks = [];
    for (var i = 0; i < 2; i++) picks.push(families[(Math.random() * families.length) | 0].key);
    store.known = store.known.filter(function (k) { return picks.indexOf(k) < 0; });
    window.DEV_LOG('Giả lập: vừa cài ' + picks.join(', ') + ' → bấm Làm mới (tự gọi)');
    loadFonts(function () { F.sort = 'new'; $('sort').value = 'new'; refilter(); $('list').scrollTop = 0; });
  };
  $('devOther').onclick = function () {
    var f = view[(Math.random() * Math.min(view.length, 12)) | 0] || families[0];
    Host.simulateOtherApp(function (o) {
      var t = null; for (var i = 0; i < o.tags.length; i++) if (o.tags[i].id === 'hand') t = o.tags[i];
      if (!t) { t = { id: 'hand', name: 'Viết tay', color: '#94C64D' }; o.tags.push(t); }
      var r = o.fonts[f.key] || (o.fonts[f.key] = { tags: [], fav: false, alias: '', used: 0, lastUsed: 0, firstSeen: 0 });
      if (r.tags.indexOf(t.id) < 0) r.tags.push(t.id);
      return 'gắn “' + t.name + '” cho ' + f.name;
    });
  };
  $('devReset').onclick = function () {
    localStorage.removeItem('scctlm.fontlab.store'); localStorage.removeItem(SCRIPT_KEY); location.reload();
  };
  }

  /* ================= Khởi động ================= */
  if (EMBED) {
    if (Host.onTheme) Host.onTheme(setSkin);
    // Panel đổi cỡ, hoặc tab vừa hiện lại: danh sách ảo phải vẽ lại theo chiều cao mới
    var rsT = null;
    window.addEventListener('resize', function () { clearTimeout(rsT); rsT = setTimeout(function () { if ($('list').clientHeight) { renderRows(); updateStage(); } }, 60); });
  } else { renderTabs(); setTheme('dark'); }
  $('revText').textContent = 'rev ' + store.rev;
  loadFonts();
  window.FontLab = { get store() { return store; }, get families() { return families; }, get view() { return view; }, F: function () { return F; }, groupFonts: groupFonts, detect: detect, importTxt: importTxt };
})();
