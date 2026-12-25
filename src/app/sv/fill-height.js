

(function (global) {
  'use strict';
  var doc = document, busy = false, queued = false, RESERVE = 6;

  function visible(el) { return el.offsetParent !== null || getComputedStyle(el).position === 'fixed'; }

  function contentBottom() {
    var m = 0, y = global.pageYOffset || 0;
    Array.prototype.forEach.call(doc.body.children, function (el) {
      if (el.tagName === 'SCRIPT' || el.offsetParent === null) return;
      var s = getComputedStyle(el);
      if (s.position === 'fixed') return;
      var r = el.getBoundingClientRect();
      if (r.height > 0) m = Math.max(m, r.bottom + y + (parseFloat(s.marginBottom) || 0));
    });
    return m + (parseFloat(getComputedStyle(doc.body).paddingBottom) || 0);
  }

  function fit() {
    queued = false;
    if (busy) return;
    busy = true;
    var all = doc.querySelectorAll('[data-fill]'), act = [];
    Array.prototype.forEach.call(all, function (el) {
      var prop = el.getAttribute('data-fill') === 'max' ? 'maxHeight' : 'height';
      if (el.style[prop]) el.style[prop] = '';
      if (visible(el)) act.push({ el: el, prop: prop });
    });
    if (act.length) {
      var spare = global.innerHeight - contentBottom() - RESERVE;
      if (spare > 4) {
        var each = Math.floor(spare / act.length);
        act.forEach(function (a) {
          var cs = getComputedStyle(a.el), cap = parseFloat(a.el.getAttribute('data-fill-max')) || 1e9;

          var now = a.prop === 'height' ? a.el.getBoundingClientRect().height : (parseFloat(cs.maxHeight) || a.el.scrollHeight);
          var add = Math.min(each, cap - now);
          if (add > 1) a.el.style[a.prop] = Math.round((a.prop === 'height' ? (parseFloat(cs.height) || 0) : now) + add) + 'px';
        });
      }
    }

    try { global.dispatchEvent(new Event('resize')); } catch (e) {   }
    busy = false;
  }

  function later() { if (!queued) { queued = true; (global.requestAnimationFrame || setTimeout)(fit); } }

  global.addEventListener('resize', function () { if (!busy) later(); });
  doc.addEventListener('tab-changed', later);
  doc.addEventListener('click', function () { setTimeout(later, 0); }, true);
  if (global.ResizeObserver) new ResizeObserver(function () { if (!busy) later(); }).observe(doc.body);
  global.PanelFit = { refit: later };
  later();
}(window));
