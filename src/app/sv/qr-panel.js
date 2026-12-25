

(function (global) {
  'use strict';
  var card = document.getElementById('qr-card');
  if (!card || !global.QREncode || !global.QRStyle) return;
  var QE = global.QREncode, QS = global.QRStyle;
  function $(id) { return document.getElementById(id); }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }

  var KEY = 'scctlm.qr.v1';
  var LOGO_DIR_KEY = 'scctlm.qr.logoDir';
  var MARGIN = 2;
  var SAFE = 0.85;
  var MIN_MODULE_MM = 0.4;
  var SWATCHES = ['#1F1E1D', '#000000', '#2F6FED', '#D93B3B', '#23994F', '#8A4FD8', '#E8780C', '#0E7C86'];

  var st = { text: 'https://www.facebook.com/groups/sangchoichutoilammau', body: 'square', eye: 'square', ball: 'square', logoOn: true, logoSize: 22,
    logoShape: 'square', ecl: 'auto', fg: '#1f1e1d', eyec: '#1f1e1d', bg: true, mm: 20, pane: 'body' };
  try { var saved = JSON.parse(global.localStorage.getItem(KEY) || 'null'); if (saved) for (var k in saved) if (st.hasOwnProperty(k)) st[k] = saved[k]; } catch (ignore) {}
  if (st.text === 'https://scctlm.vn') st.text = 'https://www.facebook.com/groups/sangchoichutoilammau'; // link mặc định cũ còn lưu trong máy
  function save() { try { global.localStorage.setItem(KEY, JSON.stringify(st)); } catch (ignore) {} }

  var SAMPLE = [[1, 1, 0, 1, 1, 0], [1, 0, 1, 1, 0, 1], [0, 1, 1, 0, 1, 1], [1, 1, 0, 0, 1, 0], [0, 1, 1, 1, 1, 0], [1, 0, 1, 0, 1, 1]];
  function bodyIcon(id) {
    var res = QS.build({ size: 6, modules: SAMPLE.map(function (r) { return r.map(Boolean); }) }, { body: id, noEyes: true });
    return QS.toSVG(res, { margin: 0, scale: 4, fg: 'currentColor', bg: null }).replace('<svg ', '<svg class="qr-sty-ic" aria-hidden="true" ');
  }
  function eyeIcon(kind, id) {
    var blank = [], i;
    for (i = 0; i < 7; i++) blank.push([false, false, false, false, false, false, false]);
    var res = QS.build({ size: 7, modules: blank }, { eye: kind === 'eye' ? id : st.eye, ball: kind === 'ball' ? id : st.ball });
    res.shapes = res.shapes.slice(0, 2);
    var svg = QS.toSVG(res, { margin: 0.5, scale: 4, fg: 'currentColor', eye: 'currentColor', ball: 'currentColor', bg: null });

    var keep = kind === 'eye' ? 0 : 1;
    var n = 0;
    svg = svg.replace(/<path /g, function (m) { return (n++ === keep) ? m : '<path opacity=".3" '; });
    return svg.replace('<svg ', '<svg class="qr-sty-ic" aria-hidden="true" ');
  }
  function tiles(boxId, list, key, icon) {
    var box = $(boxId);
    box.innerHTML = list.map(function (o) {
      return '<button type="button" class="qr-sty' + (st[key] === o.id ? ' on' : '') + '" data-v="' + o.id + '" role="radio" aria-checked="' +
        (st[key] === o.id) + '" title="' + o.name + ' · ' + o.tip + '">' + icon(o.id) + '<span>' + o.name + '</span></button>';
    }).join('');
  }
  function drawTiles() {
    tiles('qr-body', QS.BODY, 'body', bodyIcon);
    tiles('qr-eye', QS.EYE, 'eye', function (id) { return eyeIcon('eye', id); });
    tiles('qr-ball', QS.BALL, 'ball', function (id) { return eyeIcon('ball', id); });
  }
  function bindTiles(boxId, key) {
    $(boxId).addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.qr-sty') : null; if (!b) return;
      st[key] = b.getAttribute('data-v');
      each(this.children, function (c) { var on = c === b; c.classList.toggle('on', on); c.setAttribute('aria-checked', on); });
      if (key !== 'body') drawTiles();
      b.classList.remove('qr-pop'); void b.offsetWidth; b.classList.add('qr-pop');
      save(); render();
    });
  }

  function logoOpt(pct) { return st.logoOn ? { size: pct / 100, shape: st.logoShape, pad: 0.6 } : null; }
  function tryEcl(text, ecl, pct) {
    var qr = QE.encode(text, { minEcl: ecl, boost: true });
    var built = QS.build(qr, { logo: logoOpt(pct) });
    var cov = built.logoBox ? QE.coverage(qr, built.hidden) : { ok: true, worst: 0 };
    return { qr: qr, cov: cov, ok: cov.worst <= SAFE };
  }
  function pick(text) {
    if (st.ecl !== 'auto') return tryEcl(text, st.ecl, st.logoSize);
    var best = null;
    ['L', 'M', 'Q', 'H'].forEach(function (e) {
      var r = tryEcl(text, e, st.logoSize);
      if (r.ok && (!best || r.qr.size < best.qr.size)) best = r;
    });
    return best || tryEcl(text, 'H', st.logoSize);
  }
  function maxLogo(qr) {
    for (var s = 34; s >= 6; s--) {
      if (QE.coverage(qr, QS.build(qr, { logo: logoOpt(s) }).hidden).worst <= SAFE) return s;
    }
    return 0;
  }

  var last = null, sel = { count: 0, vector: 0, raster: 0, hasDoc: false }, logoPin = null;
  var LOGO_PH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>';
  function escAttr(s) { return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  function drawPreview(res) {
    var tile = $('qr-tile'), px = 132, total = res.size + MARGIN * 2, sc = px / total;
    var svg = QS.toSVG(res, { margin: MARGIN, scale: 10, fg: st.fg, eye: st.eyec, ball: st.eyec, bg: st.bg ? '#ffffff' : null });
    tile.classList.toggle('qr-clear', !st.bg);
    var html = svg.replace('<svg ', '<svg class="qr-svg" width="' + px + '" height="' + px + '" ');
    if (res.logoBox && st.logoOn) {
      var b = res.logoBox;
      var hasLogo = !!logoPin || sel.count > 0;
      var inner = logoPin && logoPin.previewUrl
        ? '<img class="qr-logo-img" src="' + escAttr(logoPin.previewUrl) + '" alt="">'
        : LOGO_PH;
      html += '<span class="qr-logo-ph' + (st.logoShape === 'circle' ? ' round' : '') + (hasLogo ? ' has' : '') + '" style="left:' +
        ((b.x + MARGIN) * sc).toFixed(1) + 'px;top:' + ((b.y + MARGIN) * sc).toFixed(1) + 'px;width:' + (b.w * sc).toFixed(1) +
        'px;height:' + (b.h * sc).toFixed(1) + 'px">' + inner + '</span>';
    }
    tile.innerHTML = html;
  }

  function render() {
    var text = st.text || ' ', r;
    try { r = pick(text); } catch (e) { setBadge('bad', 'Nội dung quá dài'); return; }
    var qr = r.qr, res = QS.build(qr, { body: st.body, eye: st.eye, ball: st.ball, logo: logoOpt(st.logoSize) });
    last = { qr: qr, res: res, ok: !st.logoOn || r.ok, cov: r.cov };
    drawPreview(res);

    $('qr-ver').textContent = 'v' + qr.version + ' · ' + qr.size + '×' + qr.size;
    var modeName = { numeric: 'Numeric', alnum: 'Alphanumeric', byte: 'Byte' }[qr.mode];
    $('qr-mode').textContent = modeName + ' · ' + Math.round(qr.dataBits / qr.capacityBits * 100) + ' %';
    $('qr-mode').title = 'Chế độ mã hoá · mã đang đầy bao nhiêu (đầy 100 % thì thêm 1 ký tự sẽ lên version lớn hơn)';
    $('qr-ecl-note').textContent = (st.ecl === 'auto' ? 'Auto → ' : '') + qr.ecl + ' · ' + qr.eclPercent + ' %';
    if (!st.logoOn) setBadge('ok', 'Quét được');
    else if (r.ok) setBadge('ok', 'Quét được · logo dùng ' + Math.round(r.cov.worst * 100) + ' % sức sửa');
    else setBadge('bad', 'Logo to quá');

    var total = qr.size + MARGIN * 2, modMm = st.mm / total;
    var mb = $('qr-mm-badge');
    mb.textContent = modMm.toFixed(2) + ' mm/ô';
    mb.classList.toggle('bad', modMm < MIN_MODULE_MM);
    mb.title = 'Mỗi ô khi in ' + st.mm + ' mm · in nhỏ nhất nên ~' + Math.ceil(total * MIN_MODULE_MM) + ' mm';

    var html = '', warn = false, hint = QE.compactHint(text);
    if (st.logoOn && !r.ok) { warn = true; html = 'Logo tối đa ~' + maxLogo(qr) + ' % ở mã này<button type="button" data-fix="shrink">Thu nhỏ</button>'; }
    else if (modMm < MIN_MODULE_MM) { warn = true; html = 'Ô ' + modMm.toFixed(2) + ' mm quá nhỏ — in từ ~' + Math.ceil(total * MIN_MODULE_MM) + ' mm<button type="button" data-fix="mm">Sửa</button>'; }
    else if (hint && hint !== text) {
      var alt = QE.encode(hint, { minEcl: qr.ecl, boost: false });
      if (alt.size < qr.size) html = 'Viết HOA link → ' + alt.size + '×' + alt.size + ' ô<button type="button" data-fix="upper">Áp dụng</button>';
    } else if (qr.version >= 4) html = 'Link dài nên nhiều ô — rút gọn link để mã thưa hơn.';
    var tip = $('qr-tip');
    tip.hidden = !html; tip.classList.toggle('warn', warn); tip.innerHTML = html;
    syncLogoSrc();
  }
  function setBadge(kind, text) {
    var b = $('qr-badge');
    b.className = 'qr-badge ' + kind;
    b.innerHTML = '<i></i>' + text;
  }
  function syncLogoSrc() {
    var s = $('qr-logo-src'), pill = $('qr-logo-pill'), pname = $('qr-logo-pill-name'), t, cls = '';
    if (!st.logoOn) t = 'Không logo';
    else if (logoPin && logoPin.kind === 'file') {
      t = 'File: ' + logoPin.name;
      cls = logoPin.isVector ? 'ok' : 'warn';
    } else if (logoPin && logoPin.kind === 'pinned') {
      t = 'Photoshop: ' + logoPin.label;
      cls = logoPin.raster && !logoPin.vector ? 'warn' : 'ok';
    } else if (!sel.hasDoc) t = 'Kéo thả logo từ Photoshop';
    else if (!sel.count) t = 'Chưa chọn logo · kéo thả vào khung QR';
    else if (sel.raster && !sel.vector) { t = 'Ảnh bitmap · nên dùng vector'; cls = 'warn'; }
    else { t = sel.count + ' đối tượng vector'; cls = 'ok'; }
    s.textContent = t; s.className = 'qr-logo-src ' + cls;
    if (pill && pname) {
      if (st.logoOn && logoPin) {
        pname.textContent = logoPin.kind === 'file' ? logoPin.name : logoPin.label;
        pill.hidden = false;
      } else {
        pill.hidden = true;
      }
    }
  }

  function enableLogo() {
    if (!st.logoOn) {
      st.logoOn = true;
      $('qr-logo-on').checked = true;
      card.classList.remove('qr-nologo');
      save();
    }
  }

  function applyFileLogo(filePath, name, previewUrl) {
    var ext = global.LogoDrop.ext(name || filePath);
    var isVector = ext === 'svg' || ext === 'ai' || ext === 'eps' || ext === 'pdf';
    enableLogo();
    logoPin = { kind: 'file', filePath: filePath || '', name: name || 'logo', isVector: isVector, previewUrl: previewUrl || null };
    if (real && global.Bridge.qrClearPinned) global.Bridge.qrClearPinned().then(function () {}, function () {});
    render();
    status('Đã tải logo: ' + logoPin.name, 'ok');
  }

  function capturePhotoshopLogo() {
    if (!real || !global.Bridge.qrCaptureSelection) {
      status('Chưa kết nối Photoshop để lấy logo đang chọn.', 'err');
      return;
    }
    enableLogo();
    global.Bridge.qrCaptureSelection().then(function (r) {
      if (!r || !r.ok) {
        status(ERR[r && r.code] || ('Lỗi: ' + ((r && r.error) || 'không rõ')), 'err');
        return;
      }
      var previewUrl = r.svg ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(r.svg) : null;
      var label = r.name || (r.count + ' đối tượng' + (r.vector ? ' vector' : ''));
      logoPin = { kind: 'pinned', label: label, count: r.count, vector: r.vector, raster: r.raster, previewUrl: previewUrl };
      render();
      status('Đã nhận logo từ Photoshop: ' + label, 'ok');
    }, function (e) { status('Lỗi: ' + (e && e.message ? e.message : e), 'err'); });
  }

  function clearLogoPin() {
    logoPin = null;
    if (real && global.Bridge.qrClearPinned) global.Bridge.qrClearPinned().then(function () {}, function () {});
    render();
    status('Đã bỏ logo đã gắn.');
  }

  var real = !!(global.Bridge && global.Bridge.available && global.Bridge.qrInspect);
  var logoDrop = global.LogoDrop.create({
    dirKey: LOGO_DIR_KEY, tmp: 'scctlm-qr-logo-', exts: ['svg', 'ai', 'pdf', 'eps', 'png', 'jpg', 'jpeg'], title: 'Chọn file logo', filter: 'Logo (SVG, AI, PDF, EPS, PNG, JPG)',
    input: 'qr-logo-file', native: real, ignore: '#qr-logo-clear', status: status, noPath: 'Không lấy được đường dẫn file kéo thả — hãy bấm nút “Tải file logo”.',
    onFile: applyFileLogo, onCapture: capturePhotoshopLogo
  });
  function inspect() {
    if (!real || document.hidden || card.offsetParent === null || !st.logoOn) return;
    global.Bridge.qrInspect().then(function (r) {
      if (!r || !r.ok) return;
      var changed = r.count !== sel.count || r.vector !== sel.vector || !!r.hasDoc !== sel.hasDoc;
      sel = { count: r.count || 0, vector: r.vector || 0, raster: r.raster || 0, hasDoc: !!r.hasDoc };
      if (changed && last) { drawPreview(last.res); syncLogoSrc(); }
    }, function () {});
  }

  function status(text, kind) { var s = $('qr-status'); s.textContent = text || ''; s.className = 'rl-status qr-status' + (kind ? ' ' + kind : ''); }
  var RETRY_MAX = 5, RETRY_MS = 600, creating = false;
  var ERR = {
    nodoc: 'Chưa mở file Photoshop nào.',
    layer: 'Layer đang khoá hoặc ẩn — mở khoá rồi thử lại.',
    noshape: 'Không có gì để vẽ.',
    nosel: 'Hãy chọn logo trên Photoshop rồi kéo thả vào khung QR.',
    nofile: 'Không tìm thấy file logo — hãy bấm “Tải file logo” để chọn lại.',
    pinlost: 'Logo đã gắn không còn trên tài liệu — hãy kéo thả lại từ Photoshop.'
  };
  function send(job, n) {
    return global.Bridge.qrCreate(job).then(function (r) {
      if (!r || r.ok || !r.retry || n >= RETRY_MAX) return r;
      status('Photoshop đang bận — thử lại…');
      return new Promise(function (done) { setTimeout(done, RETRY_MS); }).then(function () { return send(job, n + 1); });
    });
  }
  function create() {
    if (!last || creating) return;
    var res = last.res, qr = last.qr;
    var logoPayload = null;
    if (st.logoOn && res.logoBox) {
      logoPayload = {
        use: true,
        source: logoPin ? logoPin.kind : 'selection',
        filePath: logoPin && logoPin.kind === 'file' ? logoPin.filePath : '',
        box: { x: res.logoBox.x, y: res.logoBox.y, w: res.logoBox.w, h: res.logoBox.h },
        shape: st.logoShape
      };
    }
    var job = {
      size: qr.size, margin: MARGIN, mm: st.mm, shapes: res.shapes, bg: st.bg,
      colors: { mod: st.fg, eye: st.eyec, ball: st.eyec },
      logo: logoPayload,
      meta: { text: st.text, version: qr.version, ecl: qr.ecl, body: st.body, eye: st.eye, ball: st.ball }
    };
    if (!real) {
      status('Chưa kết nối được Photoshop. Mở panel trong Photoshop rồi thử lại.', 'err');
      return;
    }
    status('');
    creating = true;
    send(job, 1).then(function (r) {
      creating = false;
      if (!r || !r.ok) { status(ERR[r && r.code] || ('Lỗi: ' + ((r && r.error) || 'không rõ')), 'err'); return; }
      var logo = r.logo === 'vector' ? ' + logo' : r.logo === 'raster' ? ' + logo (ảnh bitmap)' : '';
      status('Đã tạo QR ' + qr.size + '×' + qr.size + ' · ' + r.paths + ' path' + logo + ' · ' + r.mm + ' mm', 'ok');
    }, function (e) { creating = false; status('Lỗi: ' + (e && e.message ? e.message : e), 'err'); });
  }

  function seg(id, key, after) {
    var box = $(id);
    each(box.children, function (c) { var on = c.getAttribute('data-v') === String(st[key]); c.classList.toggle('on', on); c.setAttribute('aria-checked', on); });
    box.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null; if (!b || !b.hasAttribute('data-v')) return;
      st[key] = b.getAttribute('data-v');
      each(box.children, function (c) { var on = c === b; c.classList.toggle('on', on); c.setAttribute('aria-checked', on); });
      if (after) after(); save(); render();
    });
  }
  function pane(p) {
    st.pane = p;
    each($('qr-tabs').children, function (c) { var on = c.getAttribute('data-p') === p; c.classList.toggle('on', on); c.setAttribute('aria-selected', on); });
    each(card.querySelectorAll('.qr-pane'), function (el) { el.hidden = el.getAttribute('data-p') !== p; });
  }
  function slider(rangeId, inputId, key, min, max) {
    var r = $(rangeId), n = $(inputId);
    function set(v, from) {
      v = Math.max(min, Math.min(max, Number(v) || min));
      st[key] = v;
      if (from !== r) r.value = Math.min(Number(r.max), Math.max(Number(r.min), v));
      if (from !== n) n.value = v;
      if (r.style && r.style.setProperty) r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100) + '%');
      save(); render();
    }
    r.addEventListener('input', function () { set(r.value, r); });
    n.addEventListener('change', function () { set(n.value, n); });
    set(st[key], null);
    return set;
  }

  function init() {
    $('qr-text').value = st.text;
    $('qr-fg').value = st.fg; $('qr-eyec').value = st.eyec; $('qr-bg').checked = st.bg; $('qr-logo-on').checked = st.logoOn;
    $('qr-swatches').innerHTML = SWATCHES.map(function (c) { return '<button type="button" class="qr-swatch" data-c="' + c + '" style="background:' + c + '" title="' + c + ' · bấm: ô + mắt · Alt+bấm: chỉ mắt"></button>'; }).join('');
    drawTiles(); bindTiles('qr-body', 'body'); bindTiles('qr-eye', 'eye'); bindTiles('qr-ball', 'ball');
    seg('qr-logo-shape', 'logoShape'); seg('qr-ecl', 'ecl');
    pane(st.pane);
    $('qr-tabs').addEventListener('click', function (e) { var b = e.target.closest ? e.target.closest('button[data-p]') : null; if (b) { pane(b.getAttribute('data-p')); save(); } });
    $('qr-text').addEventListener('input', function () { st.text = this.value; save(); render(); });
    $('qr-logo-on').addEventListener('change', function () { st.logoOn = this.checked; card.classList.toggle('qr-nologo', !st.logoOn); save(); render(); inspect(); });
    card.classList.toggle('qr-nologo', !st.logoOn);
    ['qr-fg', 'qr-eyec'].forEach(function (id) { $(id).addEventListener('input', function () { st[id === 'qr-fg' ? 'fg' : 'eyec'] = this.value; save(); render(); }); });
    $('qr-bg').addEventListener('change', function () { st.bg = this.checked; save(); render(); });
    $('qr-swatches').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.qr-swatch') : null; if (!b) return;
      var c = b.getAttribute('data-c').toLowerCase();
      if (!e.altKey) { st.fg = c; $('qr-fg').value = c; }
      st.eyec = c; $('qr-eyec').value = c; save(); render();
    });
    var setLogo = slider('qr-logo-size', 'qr-logo-size-input', 'logoSize', 6, 34);
    var setMm = slider('qr-mm', 'qr-mm-input', 'mm', 5, 1000);
    $('qr-tip').addEventListener('click', function (e) {
      var f = e.target.getAttribute && e.target.getAttribute('data-fix'); if (!f || !last) return;
      if (f === 'upper') { st.text = QE.compactHint(st.text); $('qr-text').value = st.text; save(); render(); }
      if (f === 'shrink') setLogo(maxLogo(last.qr), null);
      if (f === 'mm') setMm(Math.ceil((last.qr.size + MARGIN * 2) * MIN_MODULE_MM), null);
    });
    $('qr-help-btn').addEventListener('click', function () { var h = $('qr-help'); h.hidden = !h.hidden; this.setAttribute('aria-expanded', !h.hidden); });
    $('qr-create').addEventListener('click', create);
    if ($('qr-logo-upload')) $('qr-logo-upload').addEventListener('click', logoDrop.pick);
    if ($('qr-logo-file')) $('qr-logo-file').addEventListener('change', function () { if (this.files && this.files[0]) logoDrop.load(this.files[0]); });
    if ($('qr-logo-clear')) $('qr-logo-clear').addEventListener('click', clearLogoPin);
    if ($('qr-logo-drop')) $('qr-logo-drop').addEventListener('click', capturePhotoshopLogo);
    logoDrop.bind($('qr-stage'));
    logoDrop.bind($('qr-logo-drop'));
    render();
    if (real) {
      // Event-driven refresh only: a background timer would keep waking Illustrator while the user draws.
      inspect();
      card.addEventListener('mouseenter', inspect);
      global.addEventListener('focus', inspect);
      document.addEventListener('visibilitychange', inspect);
      document.addEventListener('tab-changed', function () { setTimeout(inspect, 0); });
    }
  }
  init();
  global.QRPanel = { state: st, last: function () { return last; }, render: render };
}(window));
