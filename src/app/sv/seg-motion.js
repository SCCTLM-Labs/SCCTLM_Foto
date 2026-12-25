

(function () {
  'use strict';
  var ROWS = ['#pdf-quality-row', '#qr-tabs', '#qr-ecl', '#qr-logo-shape'];

  function restartIcon(b) {
    var s = b.querySelector('svg.ga-ic');
    if (!s) return;
    s.classList.remove('seg-kick');
    s.classList.add('seg-reset');
    void s.getBoundingClientRect();
    s.classList.remove('seg-reset');
    s.classList.add('seg-kick');
  }

  function setup(row) {
    if (row.querySelector('.seg-pill')) return;
    var pill = document.createElement('span');
    pill.className = 'seg-pill no-anim';
    pill.setAttribute('aria-hidden', 'true');
    row.insertBefore(pill, row.firstChild);
    row.classList.add('has-seg-pill');
    var last = null;

    function place() {
      var on = row.querySelector('button.on');
      if (!on || !on.offsetWidth) { if (!pill.classList.contains('is-off')) pill.classList.add('is-off'); last = null; return; }
      if (pill.classList.contains('is-off')) pill.classList.remove('is-off');
      pill.style.top = on.offsetTop + 'px';
      pill.style.height = on.offsetHeight + 'px';
      pill.style.width = on.offsetWidth + 'px';
      pill.style.transform = 'translateX(' + on.offsetLeft + 'px)';
      if (last && last !== on) restartIcon(on);
      last = on;
    }
    function placeNoAnim() {
      pill.classList.add('no-anim');
      place();
      requestAnimationFrame(function () { requestAnimationFrame(function () { pill.classList.remove('no-anim'); }); });
    }

    placeNoAnim();

    var mo = new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) if (list[i].target.parentNode === row && list[i].target.tagName === 'BUTTON') { place(); return; }
    });
    Array.prototype.forEach.call(row.querySelectorAll(':scope > button'), function (b) { mo.observe(b, { attributes: true, attributeFilter: ['class'] }); });

    if (window.ResizeObserver) new ResizeObserver(placeNoAnim).observe(row);
    else window.addEventListener('resize', placeNoAnim);
    row.addEventListener('animationend', function (e) {
      if (e.animationName === 'segKick' && e.target.classList) e.target.classList.remove('seg-kick');
    });
  }

  function init() {
    ROWS.forEach(function (sel) { var r = document.querySelector(sel); if (r) setup(r); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.SegMotion = { setup: setup };
}());
