// Chế độ màu và cỡ giao diện, dùng chung cho SCCTLM Vector và SCCTLM Foto (giữ hai bản giống nhau).
// Lựa chọn lưu ra file để mọi cửa sổ của plugin (panel, card tách rời, bảng màu) dùng cùng một kiểu:
// mỗi extension CEP có localStorage riêng nên không chia sẻ được qua đó.
(function (w) {
  'use strict';
  var root = document.documentElement, C = w.AppSettingsConfig;
  var KEY = 'scctlm.ui.' + C.id + '.prefs', EVENT = 'vn.scctlm.ui.' + C.id;
  var THEMES = ['auto', 'mhk', 'dark', 'gray', 'light'], SIZES = [0.85, 0.92, 1, 1.15];
  var VARS = ['frame', 'tile', 'field', 'ctl', 'ctl2', 'fill', 'ink', 'mute', 'sel', 'onsel', 'edge'];
  var prefs = { theme: 'auto', size: 2 };

  function file() { try { return C.prefsFile(); } catch (e) { return ''; } }
  function clean(p) {
    p = p || {};
    return { theme: THEMES.indexOf(p.theme) >= 0 ? p.theme : 'auto', size: SIZES[p.size] ? +p.size : 2 };
  }
  function load() {
    try { return clean(JSON.parse(require('fs').readFileSync(file(), 'utf8'))); } catch (e) { /* chưa có file, hoặc không có Node */ }
    try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return clean(); }
  }
  function save() {
    var text = JSON.stringify(prefs);
    try { localStorage.setItem(KEY, text); } catch (e) { /* bỏ qua */ }
    try {
      var f = file();
      require('fs').mkdirSync(require('path').dirname(f), { recursive: true });
      require('fs').writeFileSync(f, text, 'utf8');
    } catch (e) { /* localStorage vẫn giữ cho cửa sổ này */ }
  }

  // "Theo Adobe": suy bảng màu từ nền panel của ứng dụng.
  function hostBg() {
    try {
      var env = C.cs().getHostEnvironment();
      if (typeof env === 'string') env = JSON.parse(env);
      var c = env.appSkinInfo.panelBackgroundColor.color;
      return [c.red, c.green, c.blue];
    } catch (e) { return [50, 50, 50]; }
  }
  function autoVars() {
    var bg = w.UiThemeHostBg || hostBg(), dark = (bg[0] + bg[1] + bg[2]) / 3 < 128;
    function s(d) { return 'rgb(' + bg.map(function (n) { return Math.max(0, Math.min(255, Math.round(n + d))); }).join(',') + ')'; }
    var v = dark ? [s(0), s(9), s(-15), s(20), s(32), s(50), '#f0f0f0', '#b9b9bd', '#e4e4e2', '#151515', '#ffffff1a']
      : [s(0), s(16), s(40), s(-6), s(-20), s(-60), '#141414', '#4c4c4c', '#141414', '#ffffff', '#0000001f'];
    VARS.forEach(function (n, i) { root.style.setProperty('--x-' + n, v[i]); });
    return dark;
  }

  // Phóng cả iframe của loader thay vì dùng CSS zoom: toạ độ chuột và innerWidth bên trong vẫn khớp nhau khi kéo thả.
  function applySize() {
    var z = document.body && document.body.classList.contains('picker') ? 1 : SIZES[prefs.size], f = null;
    try { f = w.frameElement; } catch (e) { /* khác nguồn */ }
    // Không phóng quá mức làm bề rộng bên trong tụt dưới mức tối thiểu mà panel hỗ trợ.
    var wide = f && f.parentNode ? f.parentNode.clientWidth : w.innerWidth;
    if (z > 1 && wide) z = Math.max(1, Math.min(z, wide / C.minWidth));
    if (!f) { root.style.zoom = z === 1 ? '' : z; return; }
    var on = z !== 1, st = f.style;
    st.position = on ? 'absolute' : ''; st.left = st.top = on ? '0' : '';
    st.width = st.height = on ? (100 / z) + '%' : '';
    st.transformOrigin = on ? '0 0' : ''; st.transform = on ? 'scale(' + z + ')' : '';
    if (f.parentNode) f.parentNode.style.overflow = on ? 'hidden' : '';
  }
  function apply() {
    var dark = prefs.theme !== 'light';
    root.setAttribute('data-app', C.id);
    root.setAttribute('data-theme', prefs.theme);
    if (prefs.theme === 'auto') dark = autoVars();
    else VARS.forEach(function (n) { root.style.removeProperty('--x-' + n); });
    root.style.colorScheme = dark ? 'dark' : 'light';
    root.classList.toggle('scb-light', !dark);
    root.classList.toggle('scb-dark', dark);
    applySize();
  }
  function reload() { prefs = load(); apply(); }
  function set(p) {
    prefs = clean({ theme: p.theme || prefs.theme, size: p.size === undefined ? prefs.size : p.size });
    save(); apply();
    try {
      var ev = new w.CSEvent(EVENT, 'APPLICATION');
      ev.data = ''; C.cs().dispatchEvent(ev);
    } catch (e) { /* không có cửa sổ nào khác */ }
  }

  reload();
  w.addEventListener('resize', applySize);
  try {
    C.cs().addEventListener(EVENT, reload);
    C.cs().addEventListener(w.CSInterface.THEME_COLOR_CHANGED_EVENT, apply);
  } catch (e) { /* mở ngoài Adobe */ }
  w.UiTheme = { SIZES: SIZES, get: function () { return prefs; }, set: set, apply: apply };
}(window));
