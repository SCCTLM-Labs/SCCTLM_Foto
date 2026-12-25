// Cài đặt (Giao diện, Hệ sinh thái, Khám phá, Thông tin, Ủng hộ) dùng chung cho SCCTLM Vector và SCCTLM Foto. Giữ hai bản giống nhau;
// phần riêng của từng plugin nằm ở app-settings-config.js.
(function (w) {
  'use strict';
  var doc = document, root = doc.documentElement, D = w.AppSettingsData, C = w.AppSettingsConfig;
  var KEY = 'scctlm.ui.' + C.id + '.';
  function get(k, d) { try { return localStorage.getItem(KEY + k) || d; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(KEY + k, v); } catch (e) { /* bỏ qua */ } }
  function $(s, r) { return (r || doc).querySelector(s); }
  function all(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function svg(p) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>'; }
  function openUrl(u) {
    if (C.openUrl(u) === false) w.open(u, '_blank', 'noopener');
  }

  var I = {
    reload: '<path d="M21 12a9 9 0 1 1-9-9c2.520 0 4.930 1 6.740 2.740L21 8"/><path d="M21 3v5h-5"/>',
    update: '<path d="M12 15V3M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5"/>',
    heart: '<path d="M12 20.300l-7.700-7.500a5 5 0 0 1 7.100-7.100l.6.6.6-.6a5 5 0 0 1 7.100 7.100z"/>',
    set: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    eco: '<rect x="3.500" y="3.500" width="7" height="7" rx="2"/><rect x="13.500" y="3.500" width="7" height="7" rx="2"/><rect x="3.500" y="13.500" width="7" height="7" rx="2"/><path d="M17 13.500v7M13.500 17h7"/>',
    ui: '<circle cx="12" cy="12" r="8.500"/><path class="f" d="M12 3.500v17a8.500 8.500 0 0 0 0-17z"/>',
    explore: '<circle cx="12" cy="12" r="9"/><path d="M15.800 8.200l-2.100 5.500-5.500 2.100 2.100-5.500z"/>',
    video: '<rect x="3" y="5" width="18" height="14" rx="4"/><path class="f" d="M10 9l5 3-5 3z"/>',
    info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 8h.01"/>',
    group: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 19.500a6.500 6.500 0 0 1 13 0M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.200a6.500 6.500 0 0 1 3.500 5.300"/>',
    bug: '<path d="M12 8v5M12 16.500h.01"/><path d="M10.300 3.900L2.500 17.500A2 2 0 0 0 4.200 20.500h15.600a2 2 0 0 0 1.700-3L13.700 3.900a2 2 0 0 0-3.400 0z"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>'
  };

  var UIS = w.UiTheme.SIZES, UIN = ['Nhỏ', 'Vừa', 'Chuẩn', 'Lớn'];

  /* ---------- thanh đầu ---------- */
  var ver = $(C.version), upd = $(C.update), setBtn = $('#settings-btn'), ecoBtn = $('#eco-btn'), giveBtn = $(C.heart);
  function bindHead() {
    setBtn.onclick = function () { open(get('page', 'ui'), setBtn); };
    giveBtn.onclick = function () { open('give', giveBtn); };
    ecoBtn.onclick = function () { open('eco', ecoBtn); };
  }

  /* ---------- Cài đặt ---------- */
  var box, body, back, PAGES = [['ui', 'Giao diện', 'Giao diện'], ['eco', 'Hệ sinh thái', 'Hệ sinh thái'], ['explore', 'Khám phá', 'Khám phá'], ['info', 'Thông tin', 'Thông tin'], ['give', 'Ủng hộ', 'Ủng hộ']];
  function link(ic, t, u) { return '<button type="button" class="scs-lk" data-u="' + u + '">' + svg(I[ic]) + t + '<svg class="ext" viewBox="0 0 24 24" aria-hidden="true">' + I.ext + '</svg></button>'; }

  function pageUi() {
    var T = [['auto', C.themeShort, 'linear-gradient(120deg,#1e1e1f 50%,#d6d6d6 50%)', '#8888'], ['mhk', 'Mạc Họa', '#082b2a', '#1b5955'], ['dark', 'Tối', '#0d0d0e', '#2b2b2e'], ['gray', 'Xám', '#3d3d3d', '#606060'], ['light', 'Sáng', '#d6d6d6', '#f7f7f7']];
    var cur = w.UiTheme.get().theme, size = w.UiTheme.get().size;
    return '<h3>Giao diện</h3><div class="scs-row"><b>Chế độ màu</b><small>' + C.themeShort + ': tự đổi cùng nền ' + C.host + '.</small><div class="scs-thms" role="group" aria-label="Chế độ màu">' +
      T.map(function (t) { return '<button type="button" data-theme-v="' + t[0] + '" aria-pressed="' + (t[0] === cur) + '"' + (t[0] === 'auto' ? ' title="Theo ' + C.host + '"' : t[0] === 'mhk' ? ' title="Mạc Họa Kỳ"' : '') + '><i aria-hidden="true" style="--a:' + t[2] + ';--b:' + t[3] + '">' + (t[0] === 'mhk' ? '<s></s>' : '') + '</i>' + t[1] + '</button>'; }).join('') +
      '</div></div><div class="scs-row"><b id="scs-sz">Cỡ giao diện</b><small>Kéo để đổi cỡ nút và chữ. Thả ra là áp dụng.</small><div class="scs-size"><input type="range" min="0" max="3" step="1" value="' + size + '" aria-labelledby="scs-sz" aria-valuetext="' + UIN[size] + '"><div class="scs-tk" aria-hidden="true">' +
      UIN.map(function (n, i) { return '<span' + (i === size ? ' class="on"' : '') + '>' + n + '</span>'; }).join('') + '</div></div>' +
      '<div class="scs-pv" aria-hidden="true"><div><header><img src="' + C.logo + '" alt=""><span>SCCTLM <b>' + C.short + '</b></span></header>' + C.preview.map(function (p) { return '<div class="r">' + p[0] + '<b>' + p[1] + '</b></div>'; }).join('') + '<em>' + C.go + '</em></div></div></div>';
  }
  function pageEco() {
    return '<h3>Hệ sinh thái SCCTLM</h3><div class="scs-eco">' + D.eco.map(function (a) {
      var end = a.id === C.id ? '<em>Đang dùng</em>' : a.soon ? '<em>Sắp ra mắt</em>'
        : '<button type="button" class="scs-pill" data-u="' + a.u + '" aria-label="Tải ' + a.n + '">Tải về</button>';
      return '<div class="scs-app"><span class="scs-ic"><img src="' + C.apps + a.i + '" alt="">' + (a.tag ? '<i>' + a.tag + '</i>' : '') + '</span><div><b>' + a.n + '</b><small>' + a.t + '</small></div>' + end + '</div>';
    }).join('') + '</div>';
  }
  var vids = null, topic = 'Tất cả', query = '';
  function fold(s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); }
  function pageExplore() {
    return '<h3>Khám phá</h3><h4 class="scs-src"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#1877F2"/><path d="M13.200 19v-6h2l.4-2.400h-2.400V9.200c0-.7.3-1.200 1.300-1.200h1.200V5.900c-.2 0-1-.1-1.800-.1-1.800 0-3 1.100-3 3.100v1.700H8.900V13h2v6z" fill="#fff"/></svg>Mới từ cộng đồng</h4>' +
      '<div class="scs-ch"><img src="' + C.logo + '" alt=""><div><b>Group SCCTLM</b><small>Tin cộng đồng</small></div><button type="button" class="scs-pill" data-u="' + D.group + '">Xem trên Facebook</button></div>' +
      '<h4 class="scs-src"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="4.500" width="22" height="15" rx="4.500" fill="#f03"/><path d="M10 9l5 3-5 3z" fill="#fff"/></svg>Học cùng SCCTLM</h4><div class="scs-ch"><img src="' + C.logo + '" alt=""><div><b>SCCTLM</b><small>@scctlm</small></div><button type="button" class="scs-pill" data-u="' + D.youtube + '">Xem kênh</button></div>' +
      '<button type="button" class="scs-pill go scs-play" data-u="' + D.playlists + '">Mở playlist trên YouTube</button>' +
      '<input class="scs-find" type="search" placeholder="Tìm bài hướng dẫn" aria-label="Tìm bài hướng dẫn" spellcheck="false">' +
      '<div class="scs-chips" role="group" aria-label="Chủ đề">' + ['Tất cả', 'Typography', 'Photoshop', 'Illustrator'].map(function (t) { return '<button type="button" data-topic="' + t + '" aria-pressed="' + (t === topic) + '">' + t + '</button>'; }).join('') + '</div>' +
      '<div class="scs-vids"></div><p class="scs-note" role="status"></p><button type="button" class="scs-pill scs-more" data-u="' + D.youtube + '/videos">Xem tất cả hướng dẫn</button>';
  }
  function paintVideos() {
    var list = $('.scs-vids', body); if (!list) return;
    var q = fold(query.trim()), rows = (vids || D.videos).filter(function (v) {
      return (topic === 'Tất cả' || fold(v.title + ' ' + (v.tags || '')).indexOf(fold(topic)) >= 0) && (!q || fold(v.title).indexOf(q) >= 0);
    });
    list.textContent = '';
    rows.forEach(function (v) {
      var b = doc.createElement('button'), im = doc.createElement('img'), s = doc.createElement('span');
      b.type = 'button'; b.className = 'scs-vid'; b.setAttribute('data-u', 'https://www.youtube.com/watch?v=' + v.id); b.title = v.title;
      im.src = 'https://i.ytimg.com/vi/' + v.id + '/mqdefault.jpg'; im.alt = ''; im.loading = 'lazy'; s.textContent = v.title;
      b.appendChild(im); b.appendChild(s); list.appendChild(b);
    });
    $('.scs-vids + .scs-note', body).textContent = rows.length ? 'Video mở bằng trình duyệt của bạn.' : 'Không có bài nào khớp.';
  }
  function loadVideos() {
    if (vids || !C.loadVideos) return;
    C.loadVideos(function (rows) { if (rows && rows.length) { vids = rows; paintVideos(); } }); // mất mạng: giữ danh sách có sẵn
  }
  // Card giống card công cụ của panel: tiêu đề và nội dung, không màu riêng.
  function card(t, html) { return '<section class="scs-cd">' + (t ? '<h4>' + t + '</h4>' : '') + html + '</section>'; }
  function pageInfo() {
    return '<h3 class="scs-hide">Thông tin</h3>' +
      card('', '<div class="scs-id"><img src="' + C.logo + '" alt=""><div><b>SCCTLM <strong>' + C.short + '</strong></b><small data-ver>Phiên bản ' + (ver.textContent || '').replace(/^v/, '') + '</small></div></div>' +
        '<div class="scs-two"><button type="button" class="scs-pill go" data-do="update"' + (upd.hidden ? ' hidden' : '') + '>Kiểm tra cập nhật</button>' + (C.news ? '<button type="button" class="scs-pill" data-u="' + C.news + '">Có gì mới</button>' : '') + '</div>') +
      card('Đội ngũ phát triển', D.team.map(function (m) {
        return '<button type="button" class="scs-man" data-u="' + m.u + '" title="Mở ' + m.w + ' của ' + m.n + '"><img src="' + C.apps + m.a + '" alt=""><span><b>' + m.n + '</b><small>' + m.r + '</small></span><svg class="ext" viewBox="0 0 24 24" aria-hidden="true">' + I.ext + '</svg></button>'; }).join('')) +
      card('Liên hệ', '<div class="scs-lks">' + link('group', 'Group Facebook SCCTLM', D.group) + link('video', 'YouTube @scctlm', D.youtube) + link('bug', C.issues ? 'Báo lỗi trên GitHub' : 'Báo lỗi trong group', C.issues || D.group) + '</div>' +
        '<div class="scs-two"><button type="button" class="scs-pill" data-do="copy" title="Bản plugin, bản ' + C.host + ', hệ điều hành">Chép thông tin máy</button>' + (C.diag ? '<button type="button" class="scs-pill" data-do="diag">Chẩn đoán</button>' : '') + '</div><small>Gửi kèm thông tin máy khi báo lỗi.</small>') +
      card('Ủng hộ', '<small>Nếu plugin hữu ích, bạn có thể góp sức để nhóm làm tiếp.</small><div class="scs-two"><button type="button" class="scs-pill" data-p="give">Xem mã QR</button></div>') +
      card('Về SCCTLM', '<p class="scs-p">' + D.about + '</p><p class="scs-note">' + C.license + ' Icon Lucide, giấy phép ISC.</p>');
  }
  function pageGive() {
    return '<h3 class="scs-hide">Ủng hộ</h3>' + C.give.map(function (g) {
        return '<section class="scs-cd scs-gv"><div class="scs-to"><img src="' + C.apps + g.a + '" alt=""><div><h4>Ủng hộ ' + g.n + '</h4><small>' + g.r + '</small></div></div>' +
          '<img class="scs-code" src="' + g.qr + '" alt="Mã QR ủng hộ ' + g.n + ', ' + g.bank + ' ' + g.no + '">' +
          '<dl><dt>Chủ tài khoản</dt><dd>' + g.own + '</dd><dt>Ngân hàng</dt><dd>' + g.bank + '</dd><dt>Số tài khoản</dt><dd>' + g.no + '</dd></dl>' +
          '<div class="scs-two"><button type="button" class="scs-pill go" data-no="' + g.no.replace(/\D/g, '') + '">Chép số tài khoản</button></div></section>';
      }).join('');
  }
  var MAKE = { ui: pageUi, eco: pageEco, explore: pageExplore, info: pageInfo, give: pageGive };
  function show(p) {
    if (!MAKE[p]) p = 'ui';
    if (p !== 'give') set('page', p); // bánh răng mở lại trang gần nhất, không mở lại trang QR
    body.classList.toggle('flat', p === 'info' || p === 'give'); body.innerHTML = MAKE[p](); body.scrollTop = 0; query = '';
    all('.scs-nav button', box).forEach(function (b) { var on = b.getAttribute('data-p') === p; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    setBtn.setAttribute('aria-expanded', p !== 'eco' && p !== 'give'); giveBtn.setAttribute('aria-expanded', p === 'give'); ecoBtn.setAttribute('aria-expanded', p === 'eco');
    if (p === 'explore') { paintVideos(); loadVideos(); }
  }
  function open(p, from) { back = from; box.hidden = false; root.classList.add('scb-open'); show(p); measure(); $('.scs-nav [aria-selected=true]', box).focus({ preventScroll: true }); }
  function close() { box.hidden = true; root.classList.remove('scb-open'); setBtn.setAttribute('aria-expanded', 'false'); ecoBtn.setAttribute('aria-expanded', 'false'); giveBtn.setAttribute('aria-expanded', 'false'); if (back) back.focus({ preventScroll: true }); }
  // Chép qua textarea: navigator.clipboard không chạy trong iframe file:// của CEP.
  function copy(t) {
    var a = doc.createElement('textarea'), ok = false, was = doc.activeElement;
    a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; box.appendChild(a); a.select();
    try { ok = doc.execCommand('copy'); } catch (e) { /* báo lỗi bằng toast */ }
    a.remove(); if (was) was.focus();
    return ok;
  }
  var tt = 0, toastEl;
  function toast(t) { toastEl.textContent = t; toastEl.hidden = false; clearTimeout(tt); tt = setTimeout(function () { toastEl.hidden = true; }, 2600); }
  function measure() {
    var wd = w.innerWidth;
    root.classList.toggle('scb-tight', wd < 360); root.classList.toggle('scb-tiny', wd < 300);
    if (box) box.classList.toggle('wide', wd >= 480);
    fitName();
  }
  // Tên plugin luôn hiện đủ: thiếu chỗ thì lần lượt thu nút, thu chữ, rồi cất nút về mặc định (vẫn có trong menu card).
  function fitName() {
    var t = $('.scb .scb-title'), i;
    for (i = 1; i <= 3; i++) root.classList.remove('scb-f' + i);
    for (i = 1; i <= 3 && t.scrollWidth > t.clientWidth; i++) root.classList.add('scb-f' + i);
  }

  function buildSet() {
    box = doc.createElement('div'); box.className = 'scs'; box.hidden = true;
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Cài đặt');
    box.innerHTML = '<div class="scs-top"><h2>Cài đặt</h2><button type="button" class="scs-x" aria-label="Đóng cài đặt" title="Đóng (Esc)"><svg viewBox="0 0 14 14"><path d="M2 2l10 10M12 2L2 12"/></svg></button></div><div class="scs-nav" role="tablist" aria-label="Mục cài đặt">' +
      PAGES.map(function (p) { return '<button type="button" role="tab" data-p="' + p[0] + '" title="' + p[2] + '" aria-label="' + p[2] + '">' + svg(I[p[0] === 'give' ? 'heart' : p[0]]) + '<span class="short">' + p[1] + '</span><span class="long">' + p[2] + '</span></button>'; }).join('') + '</div><div class="scs-body" role="tabpanel"></div>';
    toastEl = doc.createElement('div'); toastEl.className = 'scs-toast'; toastEl.hidden = true; toastEl.setAttribute('role', 'status');
    doc.body.appendChild(box); doc.body.appendChild(toastEl); body = $('.scs-body', box);
    $('.scs-x', box).onclick = close;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var u = b.getAttribute('data-u'), p = b.getAttribute('data-p'), th = b.getAttribute('data-theme-v'), tp = b.getAttribute('data-topic'), d = b.getAttribute('data-do'), no = b.getAttribute('data-no');
      if (u) openUrl(u);
      else if (p) { show(p); if (!body.contains(b) && doc.activeElement !== b) $('.scs-nav [aria-selected=true]', box).focus({ preventScroll: true }); }
      else if (th) { w.UiTheme.set({ theme: th }); all('[data-theme-v]', body).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }
      else if (tp) { topic = tp; all('[data-topic]', body).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); paintVideos(); }
      else if (no) toast(copy(no) ? 'Đã chép số tài khoản ' + no : 'Không chép được, hãy thử lại');
      else if (d === 'update') $(C.update).click();
      else if (d === 'diag') { close(); C.diag(); }
      else if (d === 'copy') {
        var t = 'SCCTLM ' + C.short + ' ' + ver.textContent + '\n' + C.host + ': ' + C.hostVersion() + '\n' + navigator.userAgent;
        toast(copy(t) ? 'Đã chép thông tin máy' : 'Không chép được, hãy thử lại');
      }
    });
    box.addEventListener('input', function (e) {
      if (e.target.type === 'search') { query = e.target.value; paintVideos(); return; }
      var i = +e.target.value; e.target.setAttribute('aria-valuetext', UIN[i]);
      all('.scs-tk span', body).forEach(function (s, n) { s.classList.toggle('on', n === i); });
      $('.scs-pv > div', body).style.zoom = UIS[i] / UIS[w.UiTheme.get().size];
    });
    box.addEventListener('change', function (e) {
      if (e.target.type !== 'range') return;
      w.UiTheme.set({ size: +e.target.value }); $('.scs-pv > div', body).style.zoom = 1;
    });
    doc.addEventListener('keydown', function (e) {
      if (box.hidden || (e.target !== doc.body && !box.contains(e.target))) return; // hộp thoại khác đang giữ phím
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
      if (e.key === 'Tab') {
        var f = all('button, input', box).filter(function (x) { return x.tabIndex >= 0 && x.offsetParent; }), a = f[0], z = f[f.length - 1];
        if (e.shiftKey && doc.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && doc.activeElement === z) { e.preventDefault(); a.focus(); }
        return;
      }
      if (e.target.getAttribute('role') === 'tab' && /^Arrow/.test(e.key)) {
        var t = all('.scs-nav button', box), n = (t.indexOf(e.target) + (/Right|Down/.test(e.key) ? 1 : t.length - 1)) % t.length;
        e.preventDefault(); show(t[n].getAttribute('data-p')); t[n].focus();
      }
    }, true);
  }

  if (!setBtn || doc.body.classList.contains('lay-solo')) return; // cửa sổ card tách rời không có thanh đầu
  bindHead(); buildSet(); measure();
  w.addEventListener('resize', measure);
  new MutationObserver(fitName).observe($('.scb'), { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(measure).observe(root, { attributes: true, attributeFilter: ['style'] }); // đổi cỡ giao diện
  w.AppSettings = { open: open, close: close, toast: toast };
  if (C.startPage && C.startPage()) open(C.startPage(), setBtn);
}(window));
