/* Kéo thả card giữa vị trí, mục và tab; menu card / tab / mục; nút hiện card ẩn và nút về mặc định.
   Chuyển thể từ src/app/layout-ui.js của SCCTLM_Vector (Apache-2.0, xem NOTICE.md). */
(function (global) {
  'use strict';
  var doc = document, Lay = global.scctlmFotoLayout;
  if (!Lay) return;
  var bar = doc.querySelector('.tab-bar');
  var EYE_OFF = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.7 5.1A10 10 0 0 1 22 12a13 13 0 0 1-1.7 2.7M6.6 6.6A13.5 13.5 0 0 0 2 12a10 10 0 0 0 14.4 5.4M2 2l20 20M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  var DOTS = '<svg viewBox="0 0 16 6" fill="currentColor" aria-hidden="true"><circle cx="2" cy="1.3" r="1.2"/><circle cx="8" cy="1.3" r="1.2"/><circle cx="14" cy="1.3" r="1.2"/><circle cx="2" cy="4.7" r="1.2"/><circle cx="8" cy="4.7" r="1.2"/><circle cx="14" cy="4.7" r="1.2"/></svg>';

  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function cards() { return Array.prototype.slice.call(doc.querySelectorAll('[data-card]')); }
  function curPane() { return doc.querySelector('.tab-pane[data-tab="' + curTabId() + '"]'); }
  function curTabId() { return doc.body.dataset.tab; }
  function tabIndex(M, id) { for (var i = 0; i < M.tabs.length; i++) if (M.tabs[i].id === id) return i; return -1; }
  function visibleCards(exceptId) {
    return cards().filter(function (c) { return c.offsetParent !== null && c.getAttribute('data-card') !== exceptId; });
  }

  var HEADER_SEL = '.section-title, header.top, .ab2-head, .doc-sec-head, .persp-launcher-head';
  var INTERACTIVE_SEL = 'button, input, select, textarea, a, label, [role="button"], [role="radio"], [role="tab"]';

  function grips() {
    cards().forEach(function (c) {
      var id = c.getAttribute('data-card');
      if (!c.querySelector(':scope > .lay-grip')) {
        var g = doc.createElement('button');
        g.type = 'button'; g.className = 'lay-grip'; g.innerHTML = DOTS;
        g.title = 'Kéo để chuyển vị trí · bấm để xem lệnh';
        g.setAttribute('aria-label', 'Chuyển card ' + Lay.name(id));
        g.addEventListener('pointerdown', function (e) { if (e.button === 0) startDrag(e, id, g, false); });
        g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cardMenu(id, g); } });
        c.appendChild(g);
      }
      var head = c.querySelector(HEADER_SEL);
      if (head && !head.hasAttribute('data-lay-head')) {
        head.setAttribute('data-lay-head', '1');
        head.classList.add('lay-drag-head');
        head.addEventListener('pointerdown', function (e) {
          if (e.button !== 0) return;
          var hit = e.target && e.target.closest ? e.target.closest(INTERACTIVE_SEL) : null;
          if (hit && hit !== head) return; // .section-title tự nó là role=button
          startDrag(e, id, head, true);
        });
      }
    });
  }
  var addTabBtn = doc.createElement('button');
  addTabBtn.type = 'button'; addTabBtn.className = 'lay-addtab'; addTabBtn.textContent = '＋';
  addTabBtn.title = 'Thả card vào đây để tạo tab mới'; addTabBtn.setAttribute('aria-label', 'Tab mới');
  bar.appendChild(addTabBtn);
  var hideBar = doc.createElement('div');
  hideBar.className = 'lay-hidebar'; hideBar.innerHTML = EYE_OFF + 'Thả vào đây để ẩn card';
  doc.body.appendChild(hideBar);

  var hiddenBtn = doc.createElement('button');
  hiddenBtn.type = 'button'; hiddenBtn.className = 'scb-ib lay-hidden-btn'; hiddenBtn.hidden = true;
  (function () { var brand = doc.querySelector('.panel-header'), ref = doc.querySelector('.reload-panel'); if (brand) brand.insertBefore(hiddenBtn, ref ? ref.nextSibling : null); }());
  hiddenBtn.onclick = function () { hiddenMenu(); };

  var RESET_IC = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5"/><rect x="9" y="9" width="6" height="6" rx="1.2"/></svg>';
  var resetBtn = doc.createElement('button');
  resetBtn.type = 'button'; resetBtn.className = 'scb-ib lay-reset-btn'; resetBtn.hidden = true; resetBtn.innerHTML = RESET_IC;
  resetBtn.title = 'Về giao diện mặc định (tab, mục, thứ tự card)'; resetBtn.setAttribute('aria-label', resetBtn.title);
  hiddenBtn.parentNode && hiddenBtn.parentNode.insertBefore(resetBtn, hiddenBtn.nextSibling);
  resetBtn.onclick = function () { if (Lay.reset()) toast('Đã về giao diện mặc định'); };
  function updateResetBtn() { resetBtn.hidden = Lay.isDefault(); }

  function updateHiddenBtn() {
    var n = Lay.get().hidden.length;
    hiddenBtn.hidden = !n;
    hiddenBtn.innerHTML = EYE_OFF + '<b>' + n + '</b>';
    hiddenBtn.title = n + ' card đang ẩn · bấm để hiện lại';
    hiddenBtn.setAttribute('aria-label', hiddenBtn.title);
  }
  function updateEmpty() {
    var old = doc.querySelector('.lay-empty'); if (old) old.parentNode.removeChild(old);
    if (visibleCards().length) return;
    var e = doc.createElement('div'); e.className = 'lay-empty';
    e.textContent = 'Tab trống. Kéo tay nắm ⠿ ở mép trên một card rồi thả lên tab này.';
    curPane().appendChild(e);
  }
  function afterLayout() { grips(); updateHiddenBtn(); updateResetBtn(); updateEmpty(); }
  doc.addEventListener('layout-changed', afterLayout);
  doc.addEventListener('tab-changed', updateEmpty);

  var toastEl = null, toastT = 0;
  function toast(msg, undoable) {
    if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
    toastEl = doc.createElement('div'); toastEl.className = 'lay-toast'; toastEl.setAttribute('role', 'status');
    toastEl.innerHTML = '<span>' + esc(msg) + '</span>' + (undoable !== false ? '<button type="button">Hoàn tác</button>' : '');
    var b = toastEl.querySelector('button');
    if (b) b.onclick = function () { Lay.undo(); closeToast(); };
    doc.body.appendChild(toastEl);
    clearTimeout(toastT); toastT = setTimeout(closeToast, 5000);
  }
  function closeToast() { if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl); toastEl = null; }

  var menuEl = null, menuOwner = null;
  function closeMenu() {
    if (menuEl && menuEl.parentNode) menuEl.parentNode.removeChild(menuEl);
    if (menuOwner) menuOwner.classList.remove('is-open');
    menuEl = null; menuOwner = null;
  }
  function showMenu(anchor, items, at) {
    closeMenu();
    menuEl = doc.createElement('div'); menuEl.className = 'lay-menu'; menuEl.setAttribute('role', 'menu');
    var focusEl = null;
    items.forEach(function (it) {
      var d;
      if (!it) return;
      if (it === '-') d = doc.createElement('hr');
      else if (it.head) { d = doc.createElement('div'); d.className = 'mh'; d.textContent = it.head; }
      else if (it.input) {
        d = doc.createElement('input'); d.type = 'text'; d.value = it.input.value; d.maxLength = it.input.max || 18;
        d.setAttribute('aria-label', it.input.label);
        var done = false;
        var fire = function () { if (done) return; done = true; var v = d.value.trim(); if (v && v !== it.input.value) it.input.fn(v); };
        d.onkeydown = function (e) { if (e.key === 'Enter') { fire(); closeMenu(); } else if (e.key === 'Escape') { done = true; closeMenu(); } e.stopPropagation(); };
        d.onblur = fire;
        if (it.input.focus) focusEl = d;
      } else if (it.row) {
        d = doc.createElement('div'); d.className = 'row';
        it.row.forEach(function (b) {
          var x = doc.createElement('button'); x.type = 'button'; x.title = b.title || '';
          if (b.color) x.style.background = b.color;
          if (b.html) x.innerHTML = b.html;
          if (b.on) x.className = 'on';
          x.onclick = function () { closeMenu(); b.fn(); };
          d.appendChild(x);
        });
      } else {
        d = doc.createElement('div'); d.className = 'mi' + (it.dim ? ' dim' : ''); d.tabIndex = 0; d.setAttribute('role', 'menuitem');
        d.innerHTML = (it.color ? '<span class="sw" style="--tc:' + it.color + '"></span>' : '') + esc(it.label);
        var act = function () { closeMenu(); it.fn(); };
        d.onclick = act;
        d.onkeydown = function (e) { if (e.key === 'Enter') act(); };
      }
      menuEl.appendChild(d);
    });
    doc.body.appendChild(menuEl);
    var r = anchor ? anchor.getBoundingClientRect() : { left: at.x, bottom: at.y, top: at.y };
    var x = at ? at.x : r.left, y = at ? at.y : r.bottom + 4, mw = menuEl.offsetWidth, mh = menuEl.offsetHeight;
    var vw = global.innerWidth, vh = global.innerHeight;
    menuEl.style.left = Math.max(4, Math.min(x, vw - mw - 4)) + 'px';
    menuEl.style.top = (y + mh > vh - 4 ? Math.max(4, (anchor ? r.top : y) - mh - 4) : y) + 'px';
    if (anchor && anchor.classList) { menuOwner = anchor; anchor.classList.add('is-open'); }
    if (focusEl) { focusEl.focus(); focusEl.select(); }
  }
  doc.addEventListener('pointerdown', function (e) { if (menuEl && !menuEl.contains(e.target) && e.target !== menuOwner) closeMenu(); }, true);
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (drag) cancelDrag(); closeMenu(); } });

  function moveTo(id, tabId) {
    var M = Lay.get(), ti = tabIndex(M, tabId);
    var ok = Lay.commit(function (X) { return Lay.ops.place(X, id, ti, Lay.activeGroup(tabId), Infinity); });
    if (ok) toast(Lay.name(id) + ' → ' + M.tabs[ti].label);
  }
  function newTabWith(id) {
    var newId = null;
    var ok = Lay.commit(function (X) { var i = Lay.ops.addTab(X); newId = X.tabs[i].id; Lay.ops.place(X, id, i, 0, 0); });
    if (!ok) return;
    var b = bar.querySelector('.tab-button[data-tab="' + newId + '"]');
    if (b) { b.click(); setTimeout(function () { tabMenu(newId, b, true); }, 60); }
    toast('Đã tạo tab mới với ' + Lay.name(id));
  }
  function cardMenu(id, anchor) {
    var M = Lay.get(), p = Lay.ops.locate(M, id), here = p && p.t !== undefined ? M.tabs[p.t] : null, items = [
      { head: Lay.name(id) },
      { head: 'Chuyển tới tab' }
    ];
    M.tabs.forEach(function (t) {
      if (here && t.id === here.id) return;
      items.push({ label: t.label, color: t.color, fn: function () { moveTo(id, t.id); } });
    });
    items.push({ label: '＋ Tab mới', fn: function () { newTabWith(id); } });
    items.push('-');
    if (here && here.groups[p.g].cards.length > 1) items.push({ label: 'Tách thành mục riêng', fn: function () {
      var gi = 0; if (Lay.commit(function (X) { gi = Lay.ops.addGroup(X, p.t, id); })) { Lay.setGroup(here.id, gi); toast(Lay.name(id) + ' thành mục riêng · chuột phải mục để đổi tên'); }
    } });
    items.push({ label: 'Ẩn card', fn: function () { if (Lay.commit(function (X) { Lay.ops.hide(X, id); })) toast('Đã ẩn ' + Lay.name(id) + ' · hiện lại ở nút mắt trên thanh đầu'); } });
    items.push({ label: 'Về chỗ mặc định', fn: function () { if (Lay.commit(function (X) { Lay.ops.toDefault(X, id); })) toast(Lay.name(id) + ' về chỗ mặc định'); } });
    items.push('-');
    if (Lay.canUndo()) items.push({ label: 'Hoàn tác bố cục', fn: function () { Lay.undo(); } });
    items.push({ label: 'Bố cục mặc định (tất cả)', dim: true, fn: function () { if (Lay.reset()) toast('Đã về bố cục mặc định'); } });
    showMenu(anchor, items);
  }
  function tabMenu(tabId, anchor, focusName) {
    var M = Lay.get(), ti = tabIndex(M, tabId), t = M.tabs[ti]; if (!t) return;
    var custom = !!(anchor && anchor.getAttribute('data-custom'));
    var items = [
      { head: 'Tab' },
      { input: { label: 'Tên tab', value: t.label, focus: !!focusName, fn: function (v) { Lay.commit(function (X) { X.tabs[ti].label = v; }); } } },
      { head: 'Màu' },
      { row: Lay.colors.map(function (c) { return { color: c, on: c === t.color, title: c, fn: function () { Lay.commit(function (X) { X.tabs[ti].color = c; }); } }; }) }
    ];
    if (custom) {
      items.push({ head: 'Icon' });
      items.push({ row: Lay.icons.map(function (k) { return { html: Lay.iconSvg(k), on: k === t.icon, title: k, fn: function () { Lay.commit(function (X) { X.tabs[ti].icon = k; }); } }; }) });
    }
    items.push('-');
    items.push({ label: '＋ Thêm tab trống', fn: function () {
      var nid = null; if (Lay.commit(function (X) { nid = X.tabs[Lay.ops.addTab(X)].id; })) {
        var b = bar.querySelector('.tab-button[data-tab="' + nid + '"]'); if (b) { b.click(); setTimeout(function () { tabMenu(nid, b, true); }, 60); }
      }
    } });
    if (M.tabs.length > 1) items.push({ label: 'Xoá tab (card vào danh sách ẩn)', fn: function () {
      var n = 0; t.groups.forEach(function (g) { n += g.cards.length; });
      if (Lay.commit(function (X) { return Lay.ops.removeTab(X, ti); })) toast('Đã xoá tab ' + t.label + (n ? ' · ' + n + ' card vào danh sách ẩn' : ''));
    } });
    if (Lay.canUndo()) items.push({ label: 'Hoàn tác bố cục', fn: function () { Lay.undo(); } });
    items.push({ label: 'Bố cục mặc định (tất cả)', dim: true, fn: function () { if (Lay.reset()) toast('Đã về bố cục mặc định'); } });
    showMenu(anchor, items);
  }
  function groupMenu(tabId, gi, anchor) {
    var M = Lay.get(), ti = tabIndex(M, tabId), t = M.tabs[ti], g = t && t.groups[gi]; if (!g) return;
    var items = [{ head: 'Mục' }, { input: { label: 'Tên mục', value: g.label, max: 16, focus: true, fn: function (v) { Lay.commit(function (X) { X.tabs[ti].groups[gi].label = v; }); } } }];
    if (t.groups.length > 1) items.push({ label: gi ? 'Gộp vào mục bên trái' : 'Gộp vào mục bên phải', fn: function () {
      Lay.commit(function (X) {
        var gs = X.tabs[ti].groups, to = gi ? gi - 1 : 1;
        gs[to].cards = gi ? gs[to].cards.concat(gs[gi].cards) : gs[gi].cards.concat(gs[to].cards);
        gs.splice(gi, 1);
        if (gs.length === 1) gs[0].label = 'Tất cả';
      });
    } });
    showMenu(anchor, items);
  }
  function hiddenMenu() {
    var M = Lay.get(), here = curTabId(), items = [{ head: 'Card đang ẩn · bấm để hiện ở tab này' }];
    M.hidden.forEach(function (id) {
      items.push({ label: Lay.name(id), fn: function () {
        var ti = tabIndex(Lay.get(), here);
        if (Lay.commit(function (X) { return Lay.ops.place(X, id, ti, Lay.activeGroup(here), Infinity); })) toast(Lay.name(id) + ' đã hiện lại');
      } });
    });
    if (M.hidden.length > 1) { items.push('-'); items.push({ label: 'Hiện tất cả về chỗ mặc định', fn: function () {
      var ids = M.hidden.slice(); if (Lay.commit(function (X) { ids.forEach(function (id) { Lay.ops.toDefault(X, id); }); })) toast('Đã hiện lại ' + ids.length + ' card');
    } }); }
    showMenu(hiddenBtn, items);
  }
  bar.addEventListener('contextmenu', function (e) {
    var b = e.target.closest ? e.target.closest('.tab-button[data-tab]') : null; if (!b) return;
    e.preventDefault(); tabMenu(b.getAttribute('data-tab'), b);
  });
  doc.addEventListener('contextmenu', function (e) {
    var b = e.target.closest ? e.target.closest('.subtabs[data-group] button[data-sub]') : null; if (!b) return;
    e.preventDefault();
    var gi = Array.prototype.indexOf.call(b.parentNode.querySelectorAll('button[data-sub]'), b);
    groupMenu(b.parentNode.getAttribute('data-group'), gi, b);
  });

  var drag = null;
  function startDrag(e, id, handle, fromHeader) {
    var sx = e.clientX, sy = e.clientY, pid = e.pointerId, started = false, done = false;
    try { handle.setPointerCapture(pid); } catch (x) {   }
    if (!fromHeader) e.preventDefault();
    function positionGhost(x, y) {
      if (!drag) return;
      var gw = drag.ghost.offsetWidth || 120, gh = drag.ghost.offsetHeight || 28;
      var gx = Math.max(6, Math.min(x + 12, global.innerWidth - gw - 6));
      var gy = Math.max(6, Math.min(y - 12, global.innerHeight - gh - 6));
      drag.ghost.style.left = gx + 'px';
      drag.ghost.style.top = gy + 'px';
    }
    function begin() {
      started = true; closeMenu(); closeToast();
      var src = doc.querySelector('[data-card="' + id + '"]');
      var M = Lay.get(), p = Lay.ops.locate(M, id);
      var g = doc.createElement('div'); g.className = 'lay-ghost'; g.textContent = Lay.name(id);
      g.style.setProperty('--gc', p && p.t !== undefined ? M.tabs[p.t].color : '#888');
      doc.body.appendChild(g);
      drag = { id: id, ghost: g, src: src, ph: null, hot: null, timer: 0, list: false, idx: 0 };
      if (src) src.classList.add('lay-src');
      doc.body.classList.add('lay-dragging');
      groupExtras();
    }
    function cleanup() {
      global.removeEventListener('pointermove', move, true);
      global.removeEventListener('pointerup', up, true);
      global.removeEventListener('pointercancel', up, true);
      global.removeEventListener('mouseup', onMouseUp, true);
      global.removeEventListener('blur', onBlur);
      try { handle.releasePointerCapture(pid); } catch (x) {   }
    }
    function finish(commitDrop) {
      if (done) return;
      done = true;
      cleanup();
      if (!started) { if (!fromHeader && commitDrop) cardMenu(id, handle); return; }
      if (!drag) return;
      // Thả xong trình duyệt còn bắn một click vào tay nắm / tiêu đề: nuốt nó để nhóm không bị gập lại.
      global.addEventListener('click', swallow, true);
      setTimeout(function () { global.removeEventListener('click', swallow, true); }, 0);
      var d = drag; endDrag();
      if (commitDrop) dropOn(d); else Lay.refresh(true);
    }
    function swallow(ev) { if (!ev.isTrusted) return; ev.stopPropagation(); ev.preventDefault(); }
    function move(ev) {
      if (ev.pointerId !== pid) return;
      if (started && typeof ev.buttons === 'number' && (ev.buttons & 1) === 0) {
        finish(true);
        return;
      }
      if (!started) { if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 6) return; begin(); }
      if (ev.clientX < 0 || ev.clientX > global.innerWidth || ev.clientY < 0 || ev.clientY > global.innerHeight) {
        clearHot();
        removePh();
        return; // ra ngoài panel: thả ở đó thì giữ nguyên bố cục
      }
      track(ev.clientX, ev.clientY);
      positionGhost(ev.clientX, ev.clientY);
    }
    function up(ev) {
      if (ev.pointerId !== pid) return;
      finish(ev.type === 'pointerup');
    }
    function onMouseUp() {
      if (started) finish(true);
    }
    function onBlur() { finish(false); }
    global.addEventListener('pointermove', move, true);
    global.addEventListener('pointerup', up, true);
    global.addEventListener('pointercancel', up, true);
    global.addEventListener('mouseup', onMouseUp, true);
    global.addEventListener('blur', onBlur);
  }
  function clearHot() { if (drag && drag.hot) { drag.hot.classList.remove('lay-hot'); drag.hot = null; } if (drag) clearTimeout(drag.timer); }
  function removePh() { if (drag && drag.ph && drag.ph.parentNode) drag.ph.parentNode.removeChild(drag.ph); if (drag) drag.list = false; }

  function groupExtras() {
    each(doc.querySelectorAll('.lay-addgroup, .lay-tmpbar'), function (x) { x.parentNode.removeChild(x); });
    var cur = curTabId(), sb = doc.querySelector('.subtabs[data-group="' + cur + '"]');
    if (!sb) {
      sb = doc.createElement('div'); sb.className = 'subtabs lay-tmpbar'; sb.setAttribute('data-group', cur);
      sb.innerHTML = '<button type="button" class="is-active" data-sub="all">Tất cả</button>';
      var pane = curPane(); pane.insertBefore(sb, pane.firstChild);
    }
    var add = doc.createElement('button'); add.type = 'button'; add.className = 'lay-addgroup'; add.textContent = '＋ mục';
    add.title = 'Thả card vào đây để tách thành mục mới trong tab này';
    sb.appendChild(add);
  }
  function track(x, y) {
    var el = doc.elementFromPoint(x, y);
    var tg = el && el.closest ? el.closest('.tab-button[data-tab], .lay-addtab, .lay-addgroup, .subtabs[data-group] button[data-sub], .lay-hidebar') : null;
    // Mục tạm 'Tất cả' hiện ra ngay chỗ mép trên card đầu: thả vào đó nghĩa là lên đầu danh sách, không phải xuống cuối.
    if (tg && tg.matches('.lay-tmpbar button[data-sub]')) tg = null;
    if (tg) {
      removePh();
      if (tg === drag.hot) return;
      clearHot(); drag.hot = tg; tg.classList.add('lay-hot');
      var isTab = tg.matches('.tab-button[data-tab]'), isSub = tg.matches('.subtabs[data-group] button[data-sub]') && !tg.closest('.lay-tmpbar');
      if ((isTab && tg.getAttribute('data-tab') !== curTabId()) || (isSub && !tg.classList.contains('is-active'))) {
        drag.timer = setTimeout(function () {
          if (!drag) return;
          if (isTab) tg.click();
          else { var sb = tg.parentNode; Lay.setGroup(sb.getAttribute('data-group'), Array.prototype.indexOf.call(sb.querySelectorAll('button[data-sub]'), tg)); }
          var s = doc.querySelector('[data-card="' + drag.id + '"]'); if (s) s.classList.add('lay-src');
          clearHot(); groupExtras();
        }, 520);
      }
      return;
    }
    clearHot();

    var tabsBottom = bar.getBoundingClientRect().bottom;
    if (y < tabsBottom + 4) { removePh(); return; }
    var items = visibleCards(drag.id), idx = 0;
    items.forEach(function (c) { var r = c.getBoundingClientRect(); if (y > r.top + r.height / 2) idx++; });
    if (!drag.ph) { drag.ph = doc.createElement('div'); drag.ph.className = 'lay-ph'; }
    var ref = items[idx] || null;
    var parent = curPane();
    if (!ref) { var last = items[items.length - 1]; ref = last ? last.nextSibling : null; }
    if (ref === drag.ph) ref = ref.nextSibling;
    if (drag.ph.nextSibling !== ref || drag.ph.parentNode !== parent) parent.insertBefore(drag.ph, ref);
    drag.list = true; drag.idx = idx;
  }
  function endDrag() {
    if (!drag) return;
    clearTimeout(drag.timer);
    if (drag.ghost.parentNode) drag.ghost.parentNode.removeChild(drag.ghost);
    if (drag.ph && drag.ph.parentNode) drag.ph.parentNode.removeChild(drag.ph);
    if (drag.hot) drag.hot.classList.remove('lay-hot');
    if (drag.src) drag.src.classList.remove('lay-src');
    each(doc.querySelectorAll('.lay-src'), function (x) { x.classList.remove('lay-src'); });
    each(doc.querySelectorAll('.lay-addgroup, .lay-tmpbar'), function (x) { x.parentNode.removeChild(x); });
    doc.body.classList.remove('lay-dragging');
    drag = null;
  }
  function cancelDrag() { endDrag(); Lay.refresh(true); }
  function dropOn(d) {
    var id = d.id, cur = curTabId(), M = Lay.get(), ti = tabIndex(M, cur), tg = d.hot, ok = false, msg = '';
    if (d.list && !tg) {
      ok = Lay.commit(function (X) { return Lay.ops.place(X, id, ti, Lay.activeGroup(cur), d.idx); });
      var from = Lay.ops.locate(M, id);
      msg = from && from.t === ti ? 'Đã đổi chỗ ' + Lay.name(id) : Lay.name(id) + ' → ' + M.tabs[ti].label;
    } else if (tg && tg.matches('.tab-button[data-tab]')) {
      var tid = tg.getAttribute('data-tab'), t2 = tabIndex(M, tid);
      ok = Lay.commit(function (X) { return Lay.ops.place(X, id, t2, Lay.activeGroup(tid), Infinity); });
      msg = Lay.name(id) + ' → ' + M.tabs[t2].label;
    } else if (tg && tg.classList.contains('lay-addtab')) {
      newTabWith(id); return;
    } else if (tg && tg.classList.contains('lay-addgroup')) {
      var gi = 0;
      ok = Lay.commit(function (X) { gi = Lay.ops.addGroup(X, ti, id); });
      if (ok) { Lay.setGroup(cur, gi); msg = Lay.name(id) + ' thành mục riêng · chuột phải mục để đổi tên'; }
    } else if (tg && tg.matches('.subtabs[data-group] button[data-sub]')) {
      var sb = tg.parentNode, g2 = Array.prototype.indexOf.call(sb.querySelectorAll('button[data-sub]'), tg), t3 = tabIndex(M, sb.getAttribute('data-group'));
      ok = Lay.commit(function (X) { return Lay.ops.place(X, id, t3, g2, Infinity); });
      msg = Lay.name(id) + ' → mục ' + tg.textContent.trim();
    } else if (tg && tg.classList.contains('lay-hidebar')) {
      ok = Lay.commit(function (X) { Lay.ops.hide(X, id); });
      msg = 'Đã ẩn ' + Lay.name(id) + ' · hiện lại ở nút mắt trên thanh đầu';
    }
    if (ok) toast(msg); else Lay.refresh(true);
  }

  // Free horizontal drag-to-reorder on tabs
  bar.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    var btn = e.target && e.target.closest ? e.target.closest('.tab-button[data-tab]') : null;
    if (!btn) return;
    var tabId = btn.getAttribute('data-tab'), sx = e.clientX, sy = e.clientY, pid = e.pointerId, active = false, targetBtn = null, done = false;
    function finishTab(commitMove) {
      if (done) return;
      done = true;
      global.removeEventListener('pointermove', move);
      global.removeEventListener('pointerup', up);
      global.removeEventListener('pointercancel', up);
      global.removeEventListener('blur', onTabBlur);
      btn.classList.remove('lay-tab-drag');
      var tgt = targetBtn;
      if (tgt) tgt.classList.remove('lay-tab-over');
      targetBtn = null;
      if (!active) return;
      try { btn.releasePointerCapture(pid); } catch (x) {}
      if (commitMove && tgt) {
        var toId = tgt.getAttribute('data-tab');
        var M = Lay.get(), from = tabIndex(M, tabId), to = tabIndex(M, toId);
        if (from !== -1 && to !== -1 && Lay.commit(function (X) { return Lay.ops.moveTab(X, from, to); })) {
          toast('Đã đổi vị trí tab ' + M.tabs[from].label);
        }
      }
    }
    function move(ev) {
      if (ev.pointerId !== pid) return;
      if (active && typeof ev.buttons === 'number' && (ev.buttons & 1) === 0) { finishTab(true); return; }
      if (!active) {
        if (Math.abs(ev.clientX - sx) < 8 || Math.abs(ev.clientY - sy) > 28) return;
        active = true;
        try { btn.setPointerCapture(pid); } catch (x) {}
        btn.classList.add('lay-tab-drag');
      }
      var el = doc.elementFromPoint(ev.clientX, ev.clientY);
      var over = el && el.closest ? el.closest('.tab-button[data-tab]') : null;
      if (over === btn) over = null;
      if (targetBtn && targetBtn !== over) targetBtn.classList.remove('lay-tab-over');
      targetBtn = over;
      if (targetBtn) targetBtn.classList.add('lay-tab-over');
    }
    function up(ev) {
      if (ev.pointerId !== pid) return;
      finishTab(ev.type === 'pointerup');
    }
    function onTabBlur() { finishTab(false); }
    global.addEventListener('pointermove', move);
    global.addEventListener('pointerup', up);
    global.addEventListener('pointercancel', up);
    global.addEventListener('blur', onTabBlur);
  });

  afterLayout();
}(window));
