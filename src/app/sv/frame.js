// Chạy đầu mỗi trang card trong thư mục sv/: các card này nằm trong iframe của panel SF.
// Mượn cầu nối Adobe và Node của cửa sổ ngoài, theo màu của panel, đưa thông báo ra toast chung.
(function (w) {
  'use strict';
  var root = document.documentElement, host = null;
  try { host = w.parent !== w && w.parent.document ? w.parent : null; } catch (e) { host = null; }

  function find(k) {
    var x = w;
    try { for (var i = 0; i < 5; i++) { if (x[k]) return x[k]; if (x.parent === x) return null; x = x.parent; } } catch (e) { /* hết cửa sổ với tới được */ }
    return null;
  }
  // TypeHost và FONT_LAB_MOCK chỉ có trong demo trình duyệt.
  ['__adobe_cep__', 'cep', 'cep_node', 'require', 'process', 'TypeHost', 'FONT_LAB_MOCK'].forEach(function (k) {
    if (w[k]) return;
    var v = find(k);
    if (v) try { w[k] = v; } catch (e) { /* thuộc tính chỉ đọc */ }
  });

  w.Notice = { show: function (text, o) { if (host && host.scctlmFotoStatus) (o && o.kind && o.kind !== 'info' ? host.scctlmFotoStatus : host.scctlmFotoFlashStatus)(text, !!(o && o.kind === 'error')); }, hide: function () {} };

  function theme() {
    var from = host.document.documentElement, i, n;
    root.setAttribute('data-theme', from.getAttribute('data-theme') || 'auto');
    for (i = root.style.length - 1; i >= 0; i--) { n = root.style[i]; if (/^--x-/.test(n)) root.style.removeProperty(n); }
    for (i = 0; i < from.style.length; i++) { n = from.style[i]; if (/^--x-/.test(n)) root.style.setProperty(n, from.style.getPropertyValue(n)); }
    root.style.colorScheme = from.style.colorScheme;
    ['scb-light', 'scb-dark'].forEach(function (c) { root.classList.toggle(c, from.classList.contains(c)); });
  }
  // Hàng Snap to Glyph và ô Xoay: Photoshop không có, ẩn bằng lớp sf-off trong frame.css.
  document.addEventListener('DOMContentLoaded', function () {
    [['tp-snap', '.tp-tool'], ['tp-n-rot', '.tp-f']].forEach(function (r) {
      var el = document.getElementById(r[0]), box = el && el.closest(r[1]);
      if (box) box.classList.add('sf-off');
    });
  });

  if (host) {
    theme();
    new MutationObserver(theme).observe(host.document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style', 'class'] });
  }
}(window));
