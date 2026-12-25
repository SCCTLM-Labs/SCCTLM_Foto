

// Icon: dựng từ Lucide (ISC, vendor/lucide) có tách từng phần để diễn; cách diễn tham khảo lucide-animated (MIT).

(function () {
  'use strict';

  var I = {
    grid: '<rect width="18" height="18" x="3" y="3" rx="2"/><g class="bf-draw"><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/><path d="M15 3v18"/></g>',
    outline: '<rect x="8" y="8" width="8" height="8" rx="1.5"/><rect class="bf-march" x="3" y="3" width="18" height="18" rx="4.5"/>',
    plus: '<rect width="18" height="18" x="3" y="3" rx="2"/><g class="bf-spin"><path d="M8 12h8"/><path d="M12 8v8"/></g>',
    eye: '<g class="bf-scan"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/></g>' +
      '<g class="bf-blink"><circle cx="12" cy="12" r="1"/><path d="M18.944 12.33a1 1 0 0 0 0-.66 7.5 7.5 0 0 0-13.888 0 1 1 0 0 0 0 .66 7.5 7.5 0 0 0 13.888 0"/></g>',
    brush: '<g class="bf-sweep"><path d="m16 22-1-4"/><path d="M19 14a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2h-3a1 1 0 0 1-1-1V4a2 2 0 0 0-4 0v5a1 1 0 0 1-1 1H6a2 2 0 0 0-2 2v1a1 1 0 0 0 1 1"/><path d="M19 14H5l-1.973 6.767A1 1 0 0 0 4 22h16a1 1 0 0 0 .973-1.233z"/><path d="m8 22 1-4"/></g>',
    exportFile: '<path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M4 9.344V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2H6a2 2 0 0 1-1.821-1.172"/>' +
      '<g class="bf-slide"><path d="m7 12-3 3"/><path d="m7 18-3-3h8"/></g>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><g class="bf-drop"><path d="M12 15V3"/><path d="m7 10 5 5 5-5"/></g>',
    wand: '<g class="bf-tilt"><path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"/><path d="m14 7 3 3"/></g>' +
      '<g class="bf-twinkle"><path d="M5 6v4"/><path d="M7 8H3"/></g><g class="bf-twinkle bf-d2"><path d="M19 14v4"/><path d="M21 16h-4"/></g><g class="bf-twinkle bf-d3"><path d="M10 2v2"/><path d="M11 3H9"/></g>',
    link: '<g class="bf-l1"><path d="m11 6 1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13"/></g><g class="bf-l2"><path d="m13 18-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11"/></g><path class="bf-pulse" d="m9 15 6-6"/>',
    replace: '<g class="bf-swap-a"><rect x="3" y="14" width="7" height="7" rx="1"/></g><g class="bf-swap-b"><path d="M14 4a1 1 0 0 1 1-1"/><path d="M15 10a1 1 0 0 1-1-1"/><path d="M21 4a1 1 0 0 0-1-1"/><path d="M21 9a1 1 0 0 1-1 1"/></g>' +
      '<g class="bf-nudge"><path d="m3 7 3 3 3-3"/><path d="M6 10V5a2 2 0 0 1 2-2h2"/></g>',
    qr: '<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/>' +
      '<g class="bf-twinkle"><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/></g><g class="bf-twinkle bf-d2"><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M12 3h.01"/></g>' +
      '<g class="bf-twinkle bf-d3"><path d="M3 12h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/></g>',
    check: '<path class="bf-check" d="M20 6 9 17l-5-5"/>',
    x: '<g class="bf-xx"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></g>'
  };

  var MAP = {
    'll-generate': 'grid', 'offset-apply': 'outline', 'ab2-create': 'plus', 'pu-run': 'brush',
    'pdf-export': 'exportFile', 'lnl-apply': 'download', 'se-apply': 'wand', 'rl-apply': 'link', 'ts-apply': 'replace', 'qr-create': 'qr'
  };
  var MIN_BUSY = 450, DONE_MS = 1200, ERR_MS = 1600, IDLE_GUESS = 600, MAX_BUSY = 120000;

  var SKIP = /peek|inspect|list|info|preview|read|available|cs$/i;

  function label(b) { var s = b.querySelector('.bf-label'); return (s ? s.textContent : b.textContent).trim(); }
  function svg(name) { return '<svg class="bf-ic" viewBox="0 0 24 24" aria-hidden="true" data-bf="' + name + '">' + I[name] + '</svg>'; }
  function iconName(b) { var m = MAP[b.id]; return typeof m === 'function' ? m(b) : m; }

  var fixing = false;
  function decorate(b) {
    if (fixing) return;
    fixing = true;
    try {
      var want = b.classList.contains('is-done') ? 'check' : b.classList.contains('is-error') ? 'x' : iconName(b);
      var ic = b.querySelector(':scope > svg.bf-ic'), lab = b.querySelector(':scope > .bf-label');
      if (!lab) {

        var text = '';
        Array.prototype.slice.call(b.childNodes).forEach(function (n) { if (n.nodeType === 3) { text += n.textContent; b.removeChild(n); } });
        lab = document.createElement('span'); lab.className = 'bf-label'; lab.textContent = text.trim();
        b.appendChild(lab);
      } else {

        Array.prototype.slice.call(b.childNodes).forEach(function (n) { if (n.nodeType === 3 && n.textContent.trim()) { lab.textContent = n.textContent.trim(); b.removeChild(n); } });
      }
      if (!ic || ic.getAttribute('data-bf') !== want) {
        if (ic) b.removeChild(ic);
        b.insertAdjacentHTML('afterbegin', svg(want));
      }
      b.classList.add('bf-btn');
    } finally { fixing = false; }
  }

  var flow = null;
  function wrapBridge() {
    var B = window.Bridge;
    if (!B || B.__bfWrapped) return;
    Object.keys(B).forEach(function (k) {
      var f = B[k];
      if (typeof f !== 'function' || SKIP.test(k)) return;
      B[k] = function () {
        var p = f.apply(this, arguments);
        if (flow && p && typeof p.then === 'function') track(p);
        return p;
      };
    });
    B.__bfWrapped = true;
  }
  function track(p) {
    var f = flow; f.pending++; f.sawCall = true;
    p.then(function (r) {
      var o = r; try { if (typeof r === 'string') o = JSON.parse(r); } catch (e) { o = null; }
      if (o && (o.ok === false)) f.failed = true;
      settle(f);
    }, function () { f.failed = true; settle(f); });
  }
  function settle(f) { f.pending--; if (flow === f && f.pending <= 0) setTimeout(function () { if (flow === f && f.pending <= 0) finish(f); }, 150); }

  function setState(b, st) {
    b.classList.remove('is-busy', 'is-done', 'is-error');
    if (st) b.classList.add(st);
    b.setAttribute('aria-busy', String(st === 'is-busy'));
    decorate(b);
  }

  var NEG = /^(Lỗi|Chưa|Không|Hãy|Cần|Kích thước không|Quá khổ)|không (được|hợp lệ|có kết nối)|thất bại/i;
  function statusEls(b) {
    var sec = b.closest('section, .color-mode-block, .offset-lab-card') || document.body;
    var els = Array.prototype.slice.call(sec.querySelectorAll('[role=status], .rl-status, .color-safe-note'));
    var g = document.getElementById('status'); if (g) els.push(g);
    return els;
  }
  function snapshot(b) { return statusEls(b).map(function (e) { return e.textContent; }); }
  function newError(f) {
    var els = statusEls(f.btn);
    for (var i = 0; i < els.length; i++) {
      var t = els[i].textContent.trim();
      if (t && t !== f.snap[i] && NEG.test(t)) return true;
    }
    return false;
  }

  function finish(f) {
    if (flow !== f) return;
    flow = null;
    clearTimeout(f.timer);
    if (newError(f)) f.failed = true;
    var wait = Math.max(0, MIN_BUSY - (Date.now() - f.started));
    setTimeout(function () {
      setState(f.btn, f.failed ? 'is-error' : 'is-done');
      setTimeout(function () { setState(f.btn, null); }, f.failed ? ERR_MS : DONE_MS);
    }, wait);
  }
  function start(b) {
    if (flow) finish(flow);
    var f = flow = { btn: b, pending: 0, started: Date.now(), sawCall: false, failed: false, snap: snapshot(b) };
    setState(b, 'is-busy');

    setTimeout(function () { if (flow === f && !f.sawCall) finish(f); }, IDLE_GUESS);
    f.timer = setTimeout(function () { if (flow === f) finish(f); }, MAX_BUSY);
  }

  function init() {
    wrapBridge();
    Object.keys(MAP).forEach(function (id) {
      var b = document.getElementById(id);
      if (!b) return;
      decorate(b);
      new MutationObserver(function () { if (!fixing) decorate(b); }).observe(b, { childList: true, characterData: true, subtree: true });

      b.addEventListener('click', function () {
        if (b.disabled || b.classList.contains('rl-idle') || b.classList.contains('is-busy')) return;
        start(b);
      }, true);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.BtnFlow = { decorate: decorate, icons: I };
}());
