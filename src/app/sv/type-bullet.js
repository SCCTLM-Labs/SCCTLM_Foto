// Bullet bằng logo: khung thả, xem trước và thông số, mở dưới hàng Paragraph của card Chữ.
// Phần vẽ vào tài liệu do TypeHost.bullet lo; chưa có thì panel không hiện mục Logo.
(function (global) {
  'use strict';
  var CAP = 0.7;          // chiều cao chữ hoa, tính theo cỡ chữ
  var MAX = 6, KEEP = 150000; // số logo gần đây; SVG dài hơn mức này chỉ giữ tới khi đóng panel
  var VEC = { svg: 1, ai: 1, eps: 1, pdf: 1 };
  var MARK = /^(?:[\u2022\u2013\u2713\u25a0]|(?:\d{1,3}|[A-Za-z]{1,2})\.)\t/;
  var SET = { size: 100, gap: 0.4, dy: 0, tint: false };

  // Tỉ lệ rộng / cao của SVG: viewBox trước, rồi width và height
  function ratio(svg) {
    var h = /<svg\b[^>]*>/i.exec(svg || ''), v, w, t; if (!h) return 1;
    v = /viewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(h[0]);
    if (!v) { w = /\swidth\s*=\s*["']([\d.]+)/i.exec(h[0]); t = /\sheight\s*=\s*["']([\d.]+)/i.exec(h[0]); v = w && t ? [0, w[1], t[1]] : null; }
    v = v ? v[1] / v[2] : 1; return isFinite(v) && v > 0 ? Math.max(0.1, Math.min(10, v)) : 1;
  }
  // SVG chỉ bọc một ảnh bitmap thì không phải vector
  function isVector(svg) { return /<(path|polygon|polyline|rect|circle|ellipse|line|text|use)\b/i.test(svg); }
  // Kích thước theo em, dùng chung cho xem trước và lúc vẽ
  function metrics(logo, s) { var h = CAP * s.size / 100, w = h * (logo ? logo.r : 1); return { h: h, w: w, up: CAP / 2 - h / 2 + CAP * s.dy / 100, indent: w + s.gap }; }

  /* o: { st, save, host (TypeHost.bullet), native, status, done, font(el, ps) } */
  function create(o) {
    var doc = document, st = o.st, D = global.LogoDrop;
    function $(id) { return doc.getElementById(id); }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    st.blt = Object.assign({ open: false, id: '' }, SET, st.blt); st.logos = (st.logos || []).filter(function (l) { return l && l.id; });
    var logos = st.logos.slice(), text = [], ps = '', at = null, seen = '';
    function logo() { return logos.filter(function (l) { return l.id === st.blt.id; })[0] || null; }
    function keep() { st.logos = logos.filter(function (l) { return !l.svg || l.svg.length <= KEEP; }); o.save(); }

    function add(l) {
      var old = logos.filter(function (x) { return l.svg ? x.svg === l.svg : x.path && x.path === l.path; })[0];
      if (old) l = Object.assign(old, l, { id: old.id }); else l.id = 'l' + Date.now().toString(36) + logos.length;
      l.r = l.svg ? ratio(l.svg) : 1;
      logos = [l].concat(logos.filter(function (x) { return x !== l; })).slice(0, MAX); st.blt.id = l.id; keep(); render();
      o.status('Đã nhận logo: ' + l.name, 'ok');
    }
    var drop = D.create({
      dirKey: 'scctlm.bullet.logoDir', tmp: 'scctlm-bullet-', exts: ['svg', 'ai', 'pdf', 'eps'], title: 'Chọn logo làm bullet', filter: 'Vector (SVG, AI, PDF, EPS)',
      input: 'tp-bl-file', native: o.native, ignore: 'button', status: o.status, noPath: 'Không đọc được file vừa thả. Bấm File để chọn.',
      onFile: function (path, name, url) {
        var ext = D.ext(name), svg = ext === 'svg' && url ? decodeURIComponent(url.slice(url.indexOf(',') + 1)) : '';
        if (!VEC[ext]) { o.status('Bullet chỉ nhận vector: SVG, AI, EPS, PDF. File ' + (ext ? ext.toUpperCase() : 'này') + ' là ảnh hoặc loại khác.', 'err'); return; }
        if (ext === 'svg' && !isVector(svg)) { o.status('SVG này không có nét vector, chỉ chứa ảnh hoặc bị trống.', 'err'); return; }
        add({ name: name, path: path || '', ext: ext, svg: svg });
      },
      onCapture: function () {
        o.host.capture().then(function (r) {
          if (!r || !r.ok) { o.status(r && r.code === 'nosel' ? 'Chọn logo trên Photoshop rồi kéo vào khung.' : 'Không lấy được logo: ' + (r && r.error || 'không rõ'), 'err'); return; }
          if (!r.vector) { o.status('Hình này là ảnh bitmap. Bullet chỉ nhận vector.', 'err'); return; }
          add({ name: r.name || 'Logo từ Photoshop', path: '', ext: 'ai', svg: r.svg || '', pin: r.pin || '' });
        }, function (e) { o.status('Lỗi: ' + (e && e.message || e), 'err'); });
      }
    });

    function pic(l, tint) {
      if (!l.svg) return '<span class="tp-bl-ext">' + esc(l.ext.toUpperCase()) + '</span>';
      var u = D.svgUrl(l.svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29');
      return tint ? '<i class="tp-bl-tint" style="-webkit-mask-image:url(\'' + u + '\');mask-image:url(\'' + u + '\')"></i>' : '<img src="' + esc(u) + '" alt="" draggable="false">';
    }
    function num(v) { return String(Math.round(v * 100) / 100).replace('.', ','); }
    var SHOW = { size: function (v) { return v + '%'; }, gap: num, dy: function (v) { return (v > 0 ? '+' : '') + v + '%'; } };

    function drawStage() {
      var l = logo(), m = metrics(l, st.blt), box = $('tp-bl-text'), t = text.length ? text : ['Dòng thứ nhất', 'Dòng thứ hai'];
      $('tp-bl-stage').classList.toggle('empty', !l);
      box.innerHTML = !l ? '' : t.slice(0, 3).map(function (x) {
        return '<p style="padding-left:' + m.indent + 'em;text-indent:-' + m.indent + 'em"><span class="tp-bl-i" style="width:' + m.w + 'em;height:' + m.h + 'em;vertical-align:' + m.up + 'em;margin-right:' + st.blt.gap + 'em">' + pic(l, st.blt.tint) + '</span>' + esc(x) + '</p>';
      }).join('');
      if (l) o.font(box, ps);
    }
    function render() {
      var box = $('tp-bl'); box.hidden = !(o.host && st.blt.open); $('tp-bl-open').hidden = !o.host; $('tp-bl-open').setAttribute('aria-pressed', String(!box.hidden)); if (box.hidden) return;
      var l = logo(), on = !!(at && at.list === 'logo');
      drawStage();
      $('tp-bl-name').textContent = l ? l.name : ''; $('tp-bl-name').hidden = !l;
      $('tp-bl-logos').innerHTML = logos.map(function (x) { return '<button type="button" class="tp-bl-l" data-bl="' + esc(x.id) + '" aria-pressed="' + (x === l) + '" title="' + esc(x.name) + ' · chuột phải để xoá khỏi danh sách" aria-label="' + esc(x.name) + '">' + pic(x) + '</button>'; }).join('');
      ['size', 'gap', 'dy'].forEach(function (k) {
        var e = $('tp-bl-' + k), v = st.blt[k]; e.value = v; e.style.setProperty('--p', (v - e.min) / (e.max - e.min) * 100 + '%');
        $('tp-bl-' + k + 'n').textContent = SHOW[k](v);
      });
      [].forEach.call($('tp-bl-tint').children, function (b) { var y = (b.getAttribute('data-tint') === '1') === !!st.blt.tint; b.classList.toggle('on', y); b.setAttribute('aria-checked', String(y)); });
      var go = $('tp-bl-go'); go.disabled = !l; go.textContent = on ? 'Cập nhật' : 'Gắn bullet';
      $('tp-bl-off').hidden = !on;
      $('tp-bl-note').hidden = !(on && at.logo && at.logo.stale);
    }
    // Vùng chọn trong Illustrator vừa được đọc lại
    function read(sel) {
      at = sel.at;
      if (sel.ok && sel.at) {
        text = String(sel.text || '').split(/[\r\n]+/).map(function (x) { return x.replace(MARK, ''); }).filter(function (x) { return x.trim(); }); ps = sel.at.ps || '';
        var g = sel.at.list === 'logo' && sel.at.logo, key = g ? JSON.stringify([g.id, g.size, g.gap, g.dy, g.tint, sel.text]) : '';
        if (g && key !== seen) { // khung đã có bullet logo: panel hiện lại đúng thông số của khung đó
          ['size', 'gap', 'dy', 'tint'].forEach(function (k) { if (g[k] !== undefined) st.blt[k] = g[k]; });
          if (logos.some(function (l) { return l.id === g.id; })) st.blt.id = g.id;
        }
        seen = key;
      }
      render();
    }
    function set() {
      var l = logo(), s = st.blt; if (!l) return;
      o.done(o.host.set({ id: l.id, svg: l.svg, path: l.path, pin: l.pin || '', r: l.r, size: s.size, gap: s.gap, dy: s.dy, tint: s.tint }), function (r) { return (r.again ? 'Đã cập nhật ' : 'Đã gắn ') + r.count + ' bullet logo' + (r.hidden ? ', ' + r.hidden + ' đoạn trống hoặc bị giấu' : '') + (r.skipped ? ', bỏ qua ' + r.skipped + ' khung' : ''); });
    }

    if (o.host) {
      drop.bind($('tp-bl-stage'));
      $('tp-bl-add').addEventListener('click', drop.pick);
      $('tp-bl-stage').addEventListener('click', function () { if (!logo()) drop.pick(); });
      $('tp-bl-file').addEventListener('change', function () { drop.load(this.files[0]); });
      $('tp-bl-open').addEventListener('click', function () { open(!st.blt.open); });
      $('tp-bl-go').addEventListener('click', set);
      $('tp-bl-off').addEventListener('click', function () { o.done(o.host.off(), function (r) { return 'Đã bỏ ' + r.count + ' bullet logo'; }); });
      $('tp-bl-logos').addEventListener('click', function (e) { var b = e.target.closest('[data-bl]'); if (b) { st.blt.id = b.getAttribute('data-bl'); o.save(); render(); } });
      $('tp-bl-logos').addEventListener('contextmenu', function (e) {
        var b = e.target.closest('[data-bl]'); if (!b) return; e.preventDefault();
        logos = logos.filter(function (l) { return l.id !== b.getAttribute('data-bl'); }); if (!logo()) st.blt.id = logos.length ? logos[0].id : ''; keep(); render();
      });
      $('tp-bl-tint').addEventListener('click', function (e) { var b = e.target.closest('[data-tint]'); if (b) { st.blt.tint = b.getAttribute('data-tint') === '1'; o.save(); render(); } });
      ['size', 'gap', 'dy'].forEach(function (k) {
        var e = $('tp-bl-' + k);
        e.addEventListener('input', function () { st.blt[k] = +e.value; render(); });
        e.addEventListener('change', o.save);
        e.parentNode.addEventListener('dblclick', function () { st.blt[k] = SET[k]; o.save(); render(); });
      });
    }
    function open(on) { st.blt.open = on; o.save(); render(); if (on) $('tp-bl').scrollIntoView({ block: 'nearest' }); }
    return { open: open, read: read, render: render };
  }
  global.TypeBullet = { create: create, ratio: ratio, isVector: isVector, metrics: metrics };
}(window));
