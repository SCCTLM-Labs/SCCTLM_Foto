

(function (global) {
  'use strict';
  var doc = document;
  var PRIMARY = '#ab2-create, #ll-generate, #offset-apply, .ab-create, #lg-applyBtn, #pdf-export, #se-apply, #rl-apply, #lnl-apply';
  var CARDS = [
    { sel: '.logo-lab-card', name: 'Logo Lab' },
    { sel: '.offset-lab-card:not(.line-lab-card):not(.se-card):not(.lg-card)', name: 'Offset Lab' },
    { sel: '#align-card', name: 'Căn chỉnh' },
    { sel: '#line-lab', name: 'Type Lab' },
    { sel: '#se-card', name: 'Super Icon' },
    { sel: '#ab2-card', name: 'Tạo artboard' },
    { sel: '#lg-card', name: 'Layout Grid' },
    { sel: '.pdf-card', name: 'Export PDF', nopin: true },
    { sel: '#rl-card', name: 'Relink' }
  ];
  var KEY = 'scctlm.power.v1';
  var saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { saved = {}; }
  var pins = Array.isArray(saved.pins) ? saved.pins : [];
  var lastAction = null;
  function persist() { try { localStorage.setItem(KEY, JSON.stringify({ pins: pins })); } catch (e) {   } }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function shown(el) { return !!el && el.offsetParent !== null; }
  function notice(text, kind) { if (global.Notice && global.Notice.show) global.Notice.show(text, { kind: kind || 'info', duration: 1800 }); }

  function cardOf(node) {
    for (var i = 0; i < CARDS.length; i++) {
      var c = node && node.closest ? node.closest(CARDS[i].sel) : null;
      if (c) return { el: c, def: CARDS[i] };
    }
    return null;
  }
  function primaryOf(card) {
    var list = card.querySelectorAll(PRIMARY);
    for (var i = 0; i < list.length; i++) if (shown(list[i]) && !list[i].disabled) return list[i];
    return null;
  }
  function label(btn) { return (btn.textContent || '').replace(/\s+/g, ' ').replace(/Enter$/, '').trim(); }

  var hoverCard = null;
  doc.addEventListener('mouseover', function (e) { var c = cardOf(e.target); if (c) hoverCard = c; });

  doc.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest(PRIMARY) : null;
    if (!b || (!b.id && !b.classList.contains('ab-create'))) return;
    lastAction = { sel: b.id ? '#' + b.id : '.ab-create', label: label(b) };
    renderStrip();
  }, true);

  doc.addEventListener('keydown', function (e) {
    if (e.isComposing || e.defaultPrevented) return;
    var t = e.target, tag = t && t.tagName;
    if (e.key === 'Escape') {
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') { t.blur(); e.preventDefault(); }
      return;
    }
    if (e.key !== 'Enter' || e.ctrlKey || e.metaKey) return;
    if (t && t.closest && t.closest('[role="dialog"], .modal, .notice')) return;
    if (e.altKey) {
      if (!lastAction) { notice('Chưa có thao tác nào để lặp lại.'); return; }
      var lb = doc.querySelector(lastAction.sel);
      e.preventDefault();
      if (!lb || lb.disabled) { notice('Không lặp được "' + lastAction.label + '" lúc này.', 'warn'); return; }
      lb.click();
      return;
    }
    if (tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') return;
    if (tag === 'INPUT' && /^(text|search)$/.test(t.type)) return;
    var c = (t && t !== doc.body ? cardOf(t) : null) || (hoverCard && shown(hoverCard.el) ? hoverCard : null);
    if (!c) return;
    var btn = primaryOf(c.el);
    if (!btn) return;
    if (tag === 'INPUT') { t.dispatchEvent(new Event('change', { bubbles: true })); }
    e.preventDefault();
    btn.click();
  });

  var hoverAt = 0, hoverEl = null, scrolledAt = 0;
  global.addEventListener('scroll', function () { scrolledAt = Date.now(); }, true);
  doc.addEventListener('mouseover', function (e) {
    var t = e.target;
    if (t !== hoverEl) { hoverEl = t; hoverAt = Date.now(); }
  });
  doc.addEventListener('wheel', function (e) {
    var t = e.target;
    if (!t || t.tagName !== 'INPUT' || (t.type !== 'number' && t.type !== 'range') || t.disabled || t.readOnly) return;
    if (t.getAttribute('data-wheel') === 'off') return;
    var now = Date.now(), armed = doc.activeElement === t || (now - hoverAt > 350 && now - scrolledAt > 350);
    if (!armed) return;
    e.preventDefault();
    var step = parseFloat(t.step); if (!isFinite(step) || step <= 0) step = 1;
    if (e.shiftKey && t.type === 'number' && step >= 1) step = step / 10;

    if (!e.shiftKey && t.type === 'range') step = step * Math.max(1, Math.round((parseFloat(t.max) - parseFloat(t.min)) / step / 50));
    var v = parseFloat(String(t.value).replace(',', '.')); if (!isFinite(v)) v = 0;
    v += (e.deltaY < 0 ? 1 : -1) * step;
    if (t.min !== '' && isFinite(parseFloat(t.min))) v = Math.max(parseFloat(t.min), v);
    if (t.max !== '' && isFinite(parseFloat(t.max))) v = Math.min(parseFloat(t.max), v);
    var dec = (String(step).split('.')[1] || '').length;
    t.value = dec ? v.toFixed(dec) : String(Math.round(v));
    t.dispatchEvent(new Event('input', { bubbles: true }));
    t.dispatchEvent(new Event('change', { bubbles: true }));
  }, { passive: false });

  function cardPlace(card) {
    var pane = card.getAttribute('data-pane') || 'artboard', sub = null;
    each(doc.querySelectorAll('.subtabs[data-group] button[data-sub]'), function (b) {
      try { if (card.matches(b.getAttribute('data-show'))) sub = b; } catch (e) {   }
    });
    return { pane: pane, sub: sub };
  }
  function go(def) {
    var card = doc.querySelector(def.sel); if (!card) return;
    var p = cardPlace(card), tab = doc.querySelector('.tab[data-tab="' + p.pane + '"]');
    if (tab) tab.click();
    if (p.sub && !p.sub.classList.contains('on')) p.sub.click();
    setTimeout(function () { card.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 30);
  }

  var strip = doc.createElement('div');
  strip.className = 'pin-strip'; strip.setAttribute('data-pane', 'daily');
  var dailyFirst = doc.querySelector('section[data-pane="daily"]');
  if (dailyFirst) dailyFirst.parentNode.insertBefore(strip, dailyFirst);

  function renderStrip() {
    strip.textContent = '';
    pins.forEach(function (name) {
      var def = CARDS.filter(function (c) { return c.name === name; })[0]; if (!def) return;
      var b = doc.createElement('button'); b.type = 'button'; b.className = 'pin-chip'; b.textContent = name;
      b.title = 'Mở ' + name + ' · chuột phải để bỏ ghim';
      b.onclick = function () { go(def); };
      b.oncontextmenu = function (e) { e.preventDefault(); togglePin(name); };
      strip.appendChild(b);
    });
    if (lastAction) {
      var r = doc.createElement('button'); r.type = 'button'; r.className = 'pin-chip pin-repeat';
      r.textContent = '↻ ' + lastAction.label; r.title = 'Lặp lại thao tác vừa làm (Alt + Enter) với vùng chọn hiện tại';
      r.onclick = function () { var lb = doc.querySelector(lastAction.sel); if (lb && !lb.disabled) lb.click(); else notice('Không lặp được lúc này.', 'warn'); };
      strip.appendChild(r);
    }
    strip.hidden = !strip.firstChild;
    doc.body.classList.toggle('has-pins', !strip.hidden);
    each(doc.querySelectorAll('.pin-btn'), function (b) {
      var on = pins.indexOf(b.getAttribute('data-pin')) !== -1;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.title = on ? 'Bỏ ghim khỏi Daily' : 'Ghim lên đầu tab Daily';
    });
  }
  function togglePin(name) {
    var at = pins.indexOf(name);
    if (at === -1) pins.push(name); else pins.splice(at, 1);
    persist(); renderStrip();
  }

  function pinInfo(card) {
    var c = cardOf(card); if (!c || c.def.nopin || c.el !== card) return null;
    if (card.getAttribute('data-pane') === 'daily') return null;
    return { name: c.def.name, pinned: pins.indexOf(c.def.name) !== -1 };
  }
  global.PowerUX = { pinInfo: pinInfo, togglePin: function (name) { togglePin(name); return pins.indexOf(name) !== -1; } };

  doc.addEventListener('layout-changed', function () {
    var keep = pins.filter(function (name) {
      var def = CARDS.filter(function (c) { return c.name === name; })[0], el = def && doc.querySelector(def.sel);
      return el && el.getAttribute('data-pane') !== 'daily';
    });
    if (keep.length !== pins.length) { pins = keep; persist(); }
    renderStrip();
  });
  renderStrip();
}(window));
