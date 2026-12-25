/* Bố cục card tự xếp: tab, mục, thứ tự card, card ẩn; lưu trong localStorage.
   Chuyển thể từ src/app/layout.js của SCCTLM_Vector (Apache-2.0, xem NOTICE.md). */
(function (global) {
  'use strict';
  var doc = document, KEY = 'scctlm.foto.layout.v1', GKEY = 'scctlm.foto.layout.grp.v1';
  var bar = doc.querySelector('.tab-bar');
  if (!bar) return;

  var NAMES = {
    'retouch': 'Retouch', 'brush': 'Brush Lab', 'rim': 'Rim Light', 'color': 'Màu & Preset',
    'ab-create': 'Tạo artboard', 'layout-grid': 'Lưới bố cục', 'doc': 'Tài liệu', 'perspective': 'Nắn phối cảnh', 'box-grid': 'Lưới 3D', 'watermark': 'Watermark',
    'align': 'Căn chỉnh', 'qr': 'QR Code', 'super-icon': 'Super Icon', 'type': 'Chữ', 'font-lab': 'Font Lab'
  };
  var COLORS = ['#4cc479', '#d88bf0', '#5cd2ef', '#ee8b78', '#b8ee8a', '#f2c94c', '#9aa8ff', '#e4e4e2'];
  var BASE_COLOR = { retouch: '#4cc479', artboard: '#5cd2ef', perspective: '#d88bf0', frame: '#ee8b78', tools: '#f2c94c', font: '#a8adb7' };

  var A = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  var F = 'fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"';
  function rects(attr) { return [[4, 4], [13, 4], [4, 13], [13, 13]].map(function (p) { return '<rect class="ti-shape" x="' + p[0] + '" y="' + p[1] + '" width="7" height="7" rx="2" ' + attr + '/>'; }).join(''); }
  var ICONS = {
    grid: { o: rects(A), f: rects(F) },
    star: { o: '<path class="ti-shape" d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" ' + A + '/>', f: '<path class="ti-shape" d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" ' + F + '/>' },
    bolt: { o: '<path class="ti-shape" d="M13 3 5 13.5h6L10 21l8-10.5h-6z" ' + A + '/>', f: '<path class="ti-shape" d="M13 3 5 13.5h6L10 21l8-10.5h-6z" ' + F + '/>' },
    heart: { o: '<path class="ti-shape" d="M12 19.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10z" ' + A + '/>', f: '<path class="ti-shape" d="M12 19.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10z" ' + F + '/>' },
    layers: { o: '<path class="ti-shape" d="M12 4 3.5 8.5 12 13l8.5-4.5z" ' + A + '/><path class="ti-detail" d="M3.5 12.5 12 17l8.5-4.5M3.5 16 12 20.5l8.5-4.5" ' + A + '/>',
      f: '<path class="ti-shape" d="M12 4 3.5 8.5 12 13l8.5-4.5z" ' + F + '/><path class="ti-detail" d="M3.5 12.5 12 17l8.5-4.5M3.5 16 12 20.5l8.5-4.5" ' + A + '/>' }
  };
  function iconSvg(key) {
    var d = ICONS[key] || ICONS.grid;
    return '<svg class="tab-ic ti" viewBox="0 0 24 24" aria-hidden="true" data-ti="' + (ICONS[key] ? key : 'grid') + '"><g class="ti-o">' + d.o + '</g><g class="ti-f">' + d.f + '</g></svg>';
  }

  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function cardEl(id) { return doc.querySelector('[data-card="' + id + '"]'); }
  function allCardIds() { var r = []; each(doc.querySelectorAll('[data-card]'), function (c) { r.push(c.getAttribute('data-card')); }); return r; }
  function tabBtn(id) { return bar.querySelector('.tab-button[data-tab="' + id + '"]'); }
  function paneEl(id) { return doc.querySelector('.tab-pane[data-tab="' + id + '"]'); }

  function readDefault() {
    var tabs = [];
    each(bar.querySelectorAll('.tab-button[data-tab]'), function (b) {
      var id = b.getAttribute('data-tab'), lab = b.querySelector('.tab-label');
      var t = { id: id, label: (lab ? lab.textContent : b.title || id).trim(), color: BASE_COLOR[id] || COLORS[tabs.length % COLORS.length], icon: id, groups: [] };
      var pane = paneEl(id), sb = pane.querySelector('.subtabs[data-subtabs]');
      if (sb) {
        each(sb.querySelectorAll('button[data-sub]'), function (btn) {
          var g = { sub: btn.getAttribute('data-sub'), label: btn.textContent.trim(), title: btn.title || '', cards: [] };
          each(pane.querySelectorAll('[data-sub-panel="' + g.sub + '"]'), function (el) {
            g.cards.push(el.getAttribute('data-card'));
            // Từ đây bố cục giữ việc ẩn hiện (lớp lay-off), subtabs.js không còn đụng tới card này.
            el.removeAttribute('data-sub-panel'); el.hidden = false;
          });
          t.groups.push(g);
        });
        sb.parentNode.removeChild(sb);
      } else {
        var g0 = { sub: 'all', label: 'Tất cả', title: '', cards: [] };
        each(pane.querySelectorAll('[data-card]'), function (el) { g0.cards.push(el.getAttribute('data-card')); });
        t.groups.push(g0);
      }
      tabs.push(t);
    });

    return { v: 1, tabs: tabs, hidden: [], grid3dFirst: true };
  }
  var DEF = readDefault();
  var DEF_TITLES = {}; DEF.tabs.forEach(function (t) { t.groups.forEach(function (g) { DEF_TITLES[t.id + '/' + g.sub] = g.title; }); });

  function tabById(L, id) { for (var i = 0; i < L.tabs.length; i++) if (L.tabs[i].id === id) return L.tabs[i]; return null; }
  function locate(L, id) {
    for (var t = 0; t < L.tabs.length; t++) for (var g = 0; g < L.tabs[t].groups.length; g++) {
      var i = L.tabs[t].groups[g].cards.indexOf(id);
      if (i !== -1) return { t: t, g: g, i: i };
    }
    var h = L.hidden.indexOf(id);
    return h !== -1 ? { hidden: h } : null;
  }
  function defPlace(id) { var p = locate(DEF, id); return p && p.t !== undefined ? { tab: DEF.tabs[p.t].id, sub: DEF.tabs[p.t].groups[p.g].sub } : null; }
  function normalize(L) {
    if (!L || L.v !== 1 || !L.tabs || !L.tabs.length) return clone(DEF);
    var known = {}, seen = {}, tabSeen = {};
    allCardIds().forEach(function (c) { known[c] = 1; });
    L.tabs = L.tabs.filter(function (t) { if (!t || !t.id || tabSeen[t.id]) return false; tabSeen[t.id] = 1; return true; });
    if (!L.tabs.length) return clone(DEF);
    L.tabs.forEach(function (t, i) {
      t.label = String(t.label || 'Tab').slice(0, 18);
      if (!t.color) t.color = COLORS[i % COLORS.length];
      if (!t.icon) t.icon = BASE_COLOR[t.id] ? t.id : 'grid';
      if (!t.groups || !t.groups.length) t.groups = [{ sub: 'all', label: 'Tất cả', cards: [] }];
      t.groups.forEach(function (g, gi) {
        if (!g.sub) g.sub = 'g' + gi;
        g.cards = (g.cards || []).filter(function (c) { if (!known[c] || seen[c]) return false; seen[c] = 1; return true; });
      });
    });
    // Bố cục lưu từ bản cũ: Lưới 3D lên trước Nắn ảnh, chỉ đổi một lần.
    if (!L.grid3dFirst) {
      var pt = tabById(L, 'perspective'), pg = pt ? pt.groups : [];
      if (pg.length > 1 && pg[0].sub === 'warp' && pg[1].sub === 'grid3d') pg.unshift(pg.splice(1, 1)[0]);
      L.grid3dFirst = true;
    }
    L.hidden = (L.hidden || []).filter(function (c) { if (!known[c] || seen[c]) return false; seen[c] = 1; return true; });

    Object.keys(known).forEach(function (c) {
      if (seen[c]) return;
      var dp = defPlace(c), t = dp ? tabById(L, dp.tab) : null, g = null;
      // Card mới thuộc một tab mới (bản cập nhật thêm tab): bố cục đã lưu chưa có tab đó thì thêm vào cuối.
      if (!t && dp) { t = clone(tabById(DEF, dp.tab)); t.groups.forEach(function (x) { x.cards = []; }); L.tabs.push(t); }
      if (t) t.groups.forEach(function (x) { if (x.sub === dp.sub) g = x; });
      ((g || (t || L.tabs[0]).groups[0]).cards).push(c);
    });
    return L;
  }
  function detach(L, id) {
    var p = locate(L, id); if (!p) return;
    if (p.hidden !== undefined) { L.hidden.splice(p.hidden, 1); return; }
    var tab = L.tabs[p.t]; tab.groups[p.g].cards.splice(p.i, 1);
    if (!tab.groups[p.g].cards.length && tab.groups.length > 1) tab.groups.splice(p.g, 1);
  }

  function place(L, id, ti, gi, idx) {
    var p = locate(L, id), tab = L.tabs[ti]; if (!tab) return false;
    var grp = tab.groups[Math.min(gi, tab.groups.length - 1)];
    if (p && p.t === ti && tab.groups[p.g] === grp && grp.cards.length === 1) return false;
    detach(L, id);
    var g2 = tab.groups.indexOf(grp); if (g2 === -1) return false;
    var arr = tab.groups[g2].cards;
    arr.splice(Math.max(0, Math.min(idx, arr.length)), 0, id);
    return true;
  }
  function hide(L, id) { detach(L, id); L.hidden.push(id); }
  function toDefault(L, id) {
    var dp = defPlace(id); detach(L, id);
    var t = dp ? tabById(L, dp.tab) : null, g = null;
    if (!t && dp) { var d = clone(tabById(DEF, dp.tab)); d.groups = [{ sub: dp.sub, label: 'Tất cả', cards: [] }]; L.tabs.push(d); t = d; }
    t = t || L.tabs[0];
    t.groups.forEach(function (x) { if (dp && x.sub === dp.sub) g = x; });
    (g || t.groups[0]).cards.push(id);
  }
  function addTab(L, label, icon) {
    var used = L.tabs.map(function (t) { return t.color; });
    var c = COLORS.filter(function (x) { return used.indexOf(x) === -1; })[0] || COLORS[L.tabs.length % COLORS.length];
    L.tabs.push({ id: 'u' + Date.now().toString(36), label: label || 'Tab mới', color: c, icon: icon || 'grid', groups: [{ sub: 'all', label: 'Tất cả', cards: [] }] });
    return L.tabs.length - 1;
  }
  function removeTab(L, ti) {
    if (L.tabs.length < 2) return false;
    L.tabs[ti].groups.forEach(function (g) { g.cards.forEach(function (c) { L.hidden.push(c); }); });
    L.tabs.splice(ti, 1);
    return true;
  }
  function moveTab(L, from, to) {
    if (from < 0 || from >= L.tabs.length || to < 0 || to >= L.tabs.length || from === to) return false;
    var item = L.tabs.splice(from, 1)[0];
    L.tabs.splice(to, 0, item);
    return true;
  }
  function addGroup(L, ti, id) {
    var t = L.tabs[ti], n = t.groups.length + 1;
    if (t.groups.length === 1 && t.groups[0].label === 'Tất cả') t.groups[0].label = 'Mục 1';
    detach(L, id); t = L.tabs[ti];
    t.groups.push({ sub: 'g' + Date.now().toString(36), label: 'Mục ' + n, cards: [id] });
    return t.groups.length - 1;
  }

  var L = null;
  try { L = JSON.parse(global.localStorage.getItem(KEY)); } catch (e) { L = null; }
  L = normalize(L);
  var grp = {};
  try { grp = JSON.parse(global.localStorage.getItem(GKEY) || 'null'); } catch (e) { grp = null; }
  if (!grp) {
    grp = {};
    try {
      var old = global.localStorage.getItem('scctlm.foto.subtab.artboard'); // lựa chọn của bản trước
      if (old) grp.artboard = old;
    } catch (e2) { /* bỏ qua */ }
  }
  function save() { try { global.localStorage.setItem(KEY, JSON.stringify(L)); } catch (e) {   } }
  function saveGrp() { try { global.localStorage.setItem(GKEY, JSON.stringify(grp)); } catch (e) {   } }

  function curTab() { return tabById(L, doc.body.dataset.tab) || L.tabs[0]; }
  function activeGi(t) {
    var s = grp[t.id], gi = 0;
    t.groups.forEach(function (g, i) { if (g.sub === s) gi = i; });
    return gi;
  }

  function buildTabs() {
    var keep = {};
    L.tabs.forEach(function (t) {
      keep[t.id] = 1;
      var b = tabBtn(t.id);
      if (!b) {
        b = doc.createElement('button'); b.type = 'button'; b.className = 'tab-button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', 'false'); b.setAttribute('data-tab', t.id);
        b.innerHTML = iconSvg(t.icon) + '<span class="tab-label"></span>';
        b.setAttribute('data-custom', '1');
      } else if (b.getAttribute('data-custom')) {
        var ic = b.querySelector('svg.tab-ic');
        if (ic && ic.getAttribute('data-ti') !== t.icon) { var tmp = doc.createElement('span'); tmp.innerHTML = iconSvg(t.icon); b.replaceChild(tmp.firstChild, ic); }
      }
      b.hidden = false;
      b.title = t.label; b.setAttribute('aria-label', t.label);
      var lab = b.querySelector('.tab-label'); if (lab && lab.textContent !== t.label) lab.textContent = t.label;
      b.setAttribute('data-color', t.color); b.style.color = t.color; b.style.setProperty('--tc-on', t.color);
      if (!paneEl(t.id)) {
        var pane = doc.createElement('div'), last = doc.querySelectorAll('.tab-pane');
        pane.className = 'tab-pane'; pane.setAttribute('role', 'tabpanel'); pane.setAttribute('data-tab', t.id); pane.hidden = true;
        last = last[last.length - 1]; last.parentNode.insertBefore(pane, last.nextSibling);
      }
      bar.appendChild(b);
    });
    each(bar.querySelectorAll('.tab-button[data-tab]'), function (b) {
      if (keep[b.getAttribute('data-tab')]) return;
      if (b.getAttribute('data-custom')) b.parentNode.removeChild(b); else b.hidden = true;
    });
    var add = bar.querySelector('.lay-addtab'); if (add) bar.appendChild(add);
    if (global.scctlmFotoPlaceTabPill) global.scctlmFotoPlaceTabPill();
  }

  // Thanh mục nằm đầu mỗi pane, dùng lại qua các lần xếp để pill trượt không bị dựng lại.
  function buildBars() {
    var keep = {};
    L.tabs.forEach(function (t) {
      if (t.groups.length < 2) return;
      keep[t.id] = 1;
      var pane = paneEl(t.id), sb = pane.querySelector('.subtabs[data-group]'), gi = activeGi(t);
      if (!sb) {
        sb = doc.createElement('div'); sb.className = 'subtabs'; sb.setAttribute('data-group', t.id); sb.setAttribute('role', 'tablist');
      }
      sb.setAttribute('aria-label', 'Mục trong tab ' + t.label);
      each(Array.prototype.slice.call(sb.querySelectorAll('button')), function (b) { sb.removeChild(b); });
      t.groups.forEach(function (g, i) {
        var b = doc.createElement('button');
        b.type = 'button'; b.className = i === gi ? 'is-active' : ''; b.setAttribute('data-sub', g.sub);
        b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', i === gi ? 'true' : 'false');
        var title = g.title || DEF_TITLES[t.id + '/' + g.sub]; if (title) b.title = title;
        b.textContent = g.label;
        sb.appendChild(b);
      });
      if (pane.firstChild !== sb) pane.insertBefore(sb, pane.firstChild);
      if (global.scctlmFotoSegmentMotion) global.scctlmFotoSegmentMotion.setup(sb);
    });
    each(doc.querySelectorAll('.subtabs[data-group]'), function (sb) { if (!keep[sb.getAttribute('data-group')]) sb.parentNode.removeChild(sb); });
  }

  function placeCards() {
    function put(id, pane) {
      var el = cardEl(id); if (!el) return;
      el.setAttribute('data-lay-name', NAMES[id] || id);
      el.classList.toggle('lay-hidden', !pane);
      if (pane) pane.appendChild(el);
    }
    L.tabs.forEach(function (t) { t.groups.forEach(function (g) { g.cards.forEach(function (c) { put(c, paneEl(t.id)); }); }); });
    L.hidden.forEach(function (c) { put(c, null); });
    // Pane của tab đã xoá: card đã chuyển đi hết hoặc đang ẩn thì bỏ pane; còn card ẩn thì giữ làm chỗ chứa.
    each(doc.querySelectorAll('.tab-pane'), function (p) {
      if (tabById(L, p.getAttribute('data-tab'))) return;
      if (p.querySelector('[data-card]')) p.hidden = true; else if (p.parentNode) p.parentNode.removeChild(p);
    });
  }

  // Tab có data-stack: mọi mục xếp chồng và cùng hiện, thanh mục chỉ để cuộn nhanh tới card.
  function stacked(t) { return paneEl(t.id).hasAttribute('data-stack'); }
  function mark(sb, gi) { each(sb.querySelectorAll('button[data-sub]'), function (b, i) { b.classList.toggle('is-active', i === gi); b.setAttribute('aria-selected', i === gi ? 'true' : 'false'); }); if (global.scctlmFotoSegmentMotion) global.scctlmFotoSegmentMotion.refresh(); }
  var spyOff = 0;
  function jump(t, sb, gi) {
    var c = t.groups[gi] && cardEl(t.groups[gi].cards[0]); if (!c) return;
    spyOff = Date.now() + 700; mark(sb, gi);
    c.style.scrollMarginTop = sb.offsetHeight + 8 + 'px'; c.scrollIntoView({ behavior: global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  global.addEventListener('scroll', function () { // cuộn tới card nào thì mục đó sáng
    var t = curTab(), sb = stacked(t) && paneEl(t.id).querySelector('.subtabs[data-group]'), gi = 0; if (!sb || Date.now() < spyOff) return;
    var line = sb.getBoundingClientRect().bottom + 60;
    t.groups.forEach(function (g, i) { var c = g.cards.length && cardEl(g.cards[0]); if (c && c.getBoundingClientRect().top <= line) gi = i; });
    if (!sb.querySelectorAll('button[data-sub]')[gi].classList.contains('is-active')) mark(sb, gi);
  }, true);

  // Mỗi tab tự nhớ mục đang mở, nên đổi tab không phải tính lại.
  function refresh() {
    L.tabs.forEach(function (t) {
      var gi = activeGi(t), sb = paneEl(t.id).querySelector('.subtabs[data-group]'), all = stacked(t);
      t.groups.forEach(function (g, i) { g.cards.forEach(function (c) { cardEl(c).classList.toggle('lay-off', !all && i !== gi); }); });
      if (sb) each(sb.querySelectorAll('button[data-sub]'), function (b, i) {
        b.classList.toggle('is-active', i === gi); b.setAttribute('aria-selected', i === gi ? 'true' : 'false');
      });
    });
  }
  // Card vừa hiện ra (đổi tab, đổi mục, kéo sang chỗ khác): module của card nghe 'card-shown' để đọc lại dữ liệu.
  var shown = null;
  function announce() {
    var now = {}, t = curTab();
    (stacked(t) ? t.groups : [t.groups[activeGi(t)]]).forEach(function (g) { g.cards.forEach(function (c) { now[c] = 1; }); });
    var was = shown; shown = now;
    if (was) Object.keys(now).forEach(function (c) { if (!was[c]) doc.dispatchEvent(new CustomEvent('card-shown', { detail: { card: c } })); });
  }
  function settle() {
    var t = curTab();
    doc.dispatchEvent(new CustomEvent('subtab-changed', { detail: { group: t.id, sub: t.groups[activeGi(t)].sub } }));
    if (global.scctlmFotoSegmentMotion) global.scctlmFotoSegmentMotion.refresh();
    if (global.scctlmFotoToastOffset) global.scctlmFotoToastOffset();
    announce();
  }

  function apply(notify) {
    buildTabs(); buildBars(); placeCards();
    if (!tabById(L, doc.body.dataset.tab)) global.scctlmFotoSelectTab(L.tabs[0].id);
    refresh();
    if (notify) settle();
    doc.dispatchEvent(new CustomEvent('layout-changed', { detail: clone(L) }));
  }

  doc.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('.subtabs[data-group] button[data-sub]') : null;
    if (!b || doc.body.classList.contains('lay-dragging')) return;
    var st = tabById(L, b.parentNode.getAttribute('data-group'));
    if (st && stacked(st)) { jump(st, b.parentNode, Array.prototype.indexOf.call(b.parentNode.querySelectorAll('button[data-sub]'), b)); return; }
    if (b.classList.contains('is-active')) return;
    grp[b.parentNode.getAttribute('data-group')] = b.getAttribute('data-sub'); saveGrp();
    refresh(); settle();
  });
  doc.addEventListener('tab-changed', announce);

  var undo = [];
  function commit(fn) {
    var before = JSON.stringify(L), M = clone(L);
    if (fn(M) === false) return false;
    M = normalize(M);
    if (JSON.stringify(M) === before) return false;
    undo.push(before); if (undo.length > 30) undo.shift();
    L = M; save(); apply(true);
    return true;
  }
  function doUndo() { if (!undo.length) return false; L = normalize(JSON.parse(undo.pop())); save(); apply(true); return true; }
  function setGroup(tabId, gi) { var t = tabById(L, tabId); if (!t || !t.groups[gi]) return; grp[tabId] = t.groups[gi].sub; saveGrp(); refresh(); settle(); }

  global.scctlmFotoLayout = {
    get: function () { return clone(L); },
    defaults: function () { return clone(DEF); },
    commit: commit, undo: doUndo, canUndo: function () { return undo.length > 0; },
    reset: function () { return commit(function (M) { var d = clone(DEF); M.tabs = d.tabs; M.hidden = d.hidden; }); },
    isDefault: function () { return JSON.stringify(L) === JSON.stringify(normalize(clone(DEF))); },
    load: function (data) { return commit(function (M) { var n = normalize(clone(data)); M.tabs = n.tabs; M.hidden = n.hidden; }); },
    setGroup: setGroup, activeGroup: function (tabId) { var t = tabById(L, tabId); return t ? activeGi(t) : 0; },
    refresh: refresh, name: function (id) { return NAMES[id] || id; },
    colors: COLORS, icons: Object.keys(ICONS), iconSvg: iconSvg,
    ops: { locate: locate, place: place, hide: hide, toDefault: toDefault, addTab: addTab, removeTab: removeTab, moveTab: moveTab, addGroup: addGroup, detach: detach, tabById: tabById }
  };

  if (!doc.body.dataset.tab) doc.body.dataset.tab = bar.querySelector('.tab-button.is-active').getAttribute('data-tab');
  apply(false);
  announce();
}(window));
