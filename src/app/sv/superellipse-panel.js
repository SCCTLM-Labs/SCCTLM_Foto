

(function (global) {
  'use strict';

  var SE = global.Superellipse;
  var $ = function (id) { return document.getElementById(id); };
  if (!SE || !$('se-card')) return;

  var STORE_KEY = 'scctlm.superellipse.v2';
  var SLIDER_MAX = 1000, LOG_PART = 0.2, N_SLIDER_TOP = 12;
  var UNIT_FROM_PT = { pt: 1, px: 1, mm: 25.4 / 72, cm: 2.54 / 72, 'in': 1 / 72, pc: 1 / 12 };

  var state = { mode: 'whole', n: 3, r: 50, prec: 'std', keep: false, inherit: true, live: true };
  var sel = { hasDoc: false, count: 0, skipped: 0, unit: 'pt', w: 0, h: 0, tagged: 0, canRestore: 0, params: null, sig: '' };
  var busy = false, again = false, inspecting = false, lastExplicit = false;

  var real = !!(global.Bridge && global.Bridge.available && global.Bridge.superellipseInspect);

  var host = real ? {
    inspect: function () { return global.Bridge.superellipseInspect(); },
    apply: function (job) { return global.Bridge.superellipseApply(job); },
    restore: function () { return global.Bridge.superellipseRestore(); },
    create: function (job) { return global.Bridge.superellipseCreate(job); }
  } : (function () {
    // Outside Illustrator nothing is read or written: every call reports the missing connection.
    function offline() { return Promise.resolve({ ok: false, error: 'Chưa kết nối được Photoshop. Mở panel trong Photoshop rồi thử lại.' }); }
    return { inspect: offline, apply: offline, restore: offline, create: offline };
  }());

  function load() {
    try {
      var s = JSON.parse(global.localStorage.getItem(STORE_KEY) || 'null');
      if (!s) return;
      if (s.mode === 'corner' || s.mode === 'whole') state.mode = s.mode;
      if (isFinite(s.n)) state.n = SE.clampN(s.n);
      if (isFinite(s.r)) state.r = Math.max(0, Math.min(50, Number(s.r)));
      if (s.prec === 'low' || s.prec === 'std' || s.prec === 'high') state.prec = s.prec;
      state.keep = !!s.keep; state.inherit = s.inherit !== false; state.live = s.live !== false;
    } catch (e) {   }
  }
  function save() {
    try { global.localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {   }
  }

  function nToPos(n) {
    var t;
    if (n <= 1) t = LOG_PART * Math.log(n / SE.N_MIN) / Math.log(1 / SE.N_MIN);
    else t = LOG_PART + (1 - LOG_PART) * (Math.min(n, N_SLIDER_TOP) - 1) / (N_SLIDER_TOP - 1);
    return Math.round(Math.max(0, Math.min(1, t)) * SLIDER_MAX);
  }
  function posToN(pos) {
    var t = pos / SLIDER_MAX, n;
    if (t <= LOG_PART) n = SE.N_MIN * Math.pow(1 / SE.N_MIN, t / LOG_PART);
    else n = 1 + (t - LOG_PART) / (1 - LOG_PART) * (N_SLIDER_TOP - 1);

    return n >= 1 ? Math.round(n * 20) / 20 : Math.round(n * 100) / 100;
  }
  function fmtN(n) {
    var s = (Math.round(n * 100) / 100).toString();
    return s.replace('.', ',');
  }
  function fmtLen(pt, unit) {
    var v = pt * (UNIT_FROM_PT[unit] || 1);
    var d = v >= 100 ? 0 : (v >= 10 ? 1 : 2);
    return (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toString().replace('.', ',');
  }
  function job() {
    return { mode: state.mode, n: state.n, r: state.r, prec: state.prec, keepOriginal: state.keep, inherit: state.inherit };
  }
  function setStatus(text, tone) {
    var s = $('se-status');
    s.textContent = text || '';
    s.className = 'se-status' + (tone ? ' ' + tone : '');
  }
  function fill(slider, pct) {
    slider.style.background = 'linear-gradient(to right, var(--se-accent) 0%, var(--se-accent) ' + pct +
      '%, var(--control-hover) ' + pct + '%, var(--control-hover) 100%)';
  }

  var NAMED_PRESETS = [
    { n: 2, tip: 'n = 2 · elip / tròn' },
    { n: 2.5, tip: 'n = 2,5 · tròn đầy' },
    { n: 3, label: 'Xiaomi', brand: true, tip: 'n = 3 · đường cong logo Xiaomi 2021 (Kenya Hara) · mặc định' },
    { n: 4, tip: 'n = 4 · vuông mềm' },
    { n: 5, label: 'Apple', brand: true, tip: 'n = 5 · gần đúng mặt nạ icon Apple (iOS / macOS)' },
    { n: 8, tip: 'n = 8 · gần vuông' }
  ];
  function buildPresets() {
    var box = $('se-presets');
    NAMED_PRESETS.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'se-preset' + (p.brand ? ' se-preset-brand' : ''); b.dataset.n = String(p.n);
      b.textContent = p.label || fmtN(p.n); b.title = p.tip;
      b.onclick = function () { setN(p.n, true); };
      box.appendChild(b);
    });
  }

  function createIcons() {
    var v = $('se-icon-size').value;
    var sizes = v.split(',').map(Number).filter(function (x) { return x > 0; });
    if (!sizes.length) return;
    var job = { sizes: sizes, mode: state.mode, n: state.n, r: state.r, prec: state.prec, inherit: state.inherit };
    setStatus('Đang tạo…');
    host.create(job).then(function (res) {
      if (!res || !res.ok) return setStatus(hostError(res), 'warn');
      setStatus('Đã tạo ' + res.done + ' siêu elip ' + (sizes.length > 1 ? '(' + sizes.join(', ') + ' px)' : sizes[0] + ' px'), 'ok');
    }, function (err) { setStatus('Lỗi: ' + (err && err.message ? err.message : err), 'warn'); });
  }

  function idleStatus() {
    if (!sel.hasDoc) return setStatus('Chưa mở tài liệu nào trong Photoshop');
    if (!sel.count) {
      return setStatus(sel.textSelected ? 'Đang chọn chữ: thoát gõ chữ rồi chọn hình (path)'
        : 'Chọn một hoặc nhiều hình (path) để bo siêu elip' +
          (sel.skipped ? ' · ' + sel.skipped + ' đối tượng không phải path' : ''));
    }
    var tail = sel.skipped ? ' · bỏ qua ' + sel.skipped : '';
    if (state.live) return setStatus('Đang xem trực tiếp · Enter: chốt · Khôi phục: về hình gốc' + tail);
    setStatus('Bấm Áp dụng (Enter) để đổi ' + sel.count + ' hình' + tail);
  }

  function syncControls() {
    var nIn = $('se-n-input'), nSl = $('se-n-slider'), rIn = $('se-r-input'), rSl = $('se-r-slider');
    if (document.activeElement !== nIn) { nIn.value = fmtN(state.n); nIn.classList.remove('bad'); }
    nSl.value = nToPos(state.n); fill(nSl, nSl.value / SLIDER_MAX * 100);
    if (document.activeElement !== rIn) rIn.value = Math.round(state.r);
    rSl.value = state.r; fill(rSl, state.r / 50 * 100);

    var corner = state.mode === 'corner';
    Array.prototype.forEach.call(document.querySelectorAll('#se-card .se-radius'), function (el) {
      el.classList.toggle('is-off', !corner);
    });
    rSl.disabled = !corner; rIn.disabled = !corner;

    Array.prototype.forEach.call(document.querySelectorAll('#se-mode .se-seg-btn'), function (b) {
      var on = b.dataset.mode === state.mode;
      b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    Array.prototype.forEach.call(document.querySelectorAll('#se-presets .se-preset'), function (b) {
      b.classList.toggle('on', Math.abs(Number(b.dataset.n) - state.n) < 1e-6);
    });
    $('se-opt-keep').checked = state.keep;
    $('se-opt-inherit').checked = state.inherit;
    $('se-prec').value = state.prec;
    var live = $('se-live');
    live.classList.toggle('on', state.live); live.setAttribute('aria-pressed', state.live ? 'true' : 'false');
    live.title = state.live ? 'Đang xem trực tiếp trên artboard (mỗi lần đổi = 1 bước Ctrl+Z). Bấm để tắt'
                            : 'Đang tắt xem trực tiếp: chỉ đổi hình khi bấm Áp dụng / Enter. Bấm để bật';

    $('se-apply').disabled = sel.count === 0;
    $('se-restore').disabled = sel.canRestore === 0;
    $('se-restore').title = sel.canRestore ? 'Đưa ' + sel.canRestore + ' hình về hình gốc'
                                           : 'Chọn một hình đã bo siêu elip để khôi phục';
    $('se-stage-n').textContent = state.n.toFixed(2);
    var meta = $('se-stage-meta');
    if (sel.count) {
      meta.textContent = fmtLen(sel.w, sel.unit) + ' × ' + fmtLen(sel.h, sel.unit) + ' ' + sel.unit +
        (sel.count > 1 ? ' · ' + sel.count + ' hình' : '') +
        (sel.tagged ? ' · sửa lại được' : '') + (real ? '' : ' · giả lập');
    } else {
      meta.textContent = 'Mẫu 1:1';
    }
  }

  function pathOn(ctx, nodes, cx, cy) {
    ctx.beginPath();
    ctx.moveTo(cx + nodes[0].a[0], cy - nodes[0].a[1]);
    for (var i = 0; i < nodes.length; i++) {
      var A = nodes[i], B = nodes[(i + 1) % nodes.length];
      ctx.bezierCurveTo(cx + A.r[0], cy - A.r[1], cx + B.l[0], cy - B.l[1], cx + B.a[0], cy - B.a[1]);
    }
    ctx.closePath();
  }

  function draw() {
    var cv = $('se-canvas'), box = $('se-stage');
    var W = box.clientWidth, H = box.clientHeight;
    if (!W || !H) return;
    var dpr = global.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    ctx.fillStyle = '#121212'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,.045)'; ctx.lineWidth = 1;
    ctx.beginPath();
    var step = 14, x, y;
    for (x = (W / 2) % step; x < W; x += step) { ctx.moveTo(Math.round(x) + .5, 0); ctx.lineTo(Math.round(x) + .5, H); }
    for (y = (H / 2) % step; y < H; y += step) { ctx.moveTo(0, Math.round(y) + .5); ctx.lineTo(W, Math.round(y) + .5); }
    ctx.stroke();

    var aspect = sel.count && sel.w > 0 && sel.h > 0 ? sel.w / sel.h : 1;
    aspect = Math.max(0.2, Math.min(5, aspect));
    var maxW = W - 44, maxH = H - 44;
    var w = Math.min(maxW, maxH * aspect), h = w / aspect;
    var cx = W / 2, cy = H / 2;
    var nodes = SE.build({ mode: state.mode, w: w, h: h, n: state.n, r: state.r, prec: state.prec });
    if (!nodes.length) return;

    ctx.save();
    ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(255,255,255,.17)';
    ctx.strokeRect(Math.round(cx - w / 2) + .5, Math.round(cy - h / 2) + .5, Math.round(w), Math.round(h));
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(80,200,130,.22)';
    if (state.mode === 'whole' && Math.abs(state.n - 2) > 1e-3) {
      ctx.beginPath(); ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    pathOn(ctx, nodes, cx, cy);
    ctx.clip();
    var R = Math.max(w, h) * 0.62;
    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, 'rgba(90,220,145,.40)'); g.addColorStop(.35, 'rgba(55,180,105,.14)'); g.addColorStop(1, 'rgba(40,150,90,.03)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    var samples = [], lens = [0], total = 0, i, k, A, B, P;
    for (i = 0; i < nodes.length; i++) {
      A = nodes[i]; B = nodes[(i + 1) % nodes.length];
      for (k = 0; k < 12; k++) samples.push(SE.bez([A.a, A.r, B.l, B.a], k / 12));
    }
    for (i = 1; i < samples.length; i++) {
      total += Math.sqrt(Math.pow(samples[i][0] - samples[i - 1][0], 2) + Math.pow(samples[i][1] - samples[i - 1][1], 2));
      lens.push(total);
    }
    var rays = 72, j = 0;
    ctx.strokeStyle = 'rgba(80,205,135,.15)'; ctx.lineWidth = .6;
    ctx.beginPath();
    for (i = 0; i < rays; i++) {
      var want = total * i / rays;
      while (j < lens.length - 1 && lens[j] < want) j++;
      P = samples[j]; ctx.moveTo(cx, cy); ctx.lineTo(cx + P[0], cy - P[1]);
    }
    ctx.stroke();
    ctx.restore();

    ctx.save();
    pathOn(ctx, nodes, cx, cy);
    ctx.shadowColor = 'rgba(60,200,120,.65)'; ctx.shadowBlur = 10;
    ctx.strokeStyle = '#effff5'; ctx.lineWidth = 1.7; ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    if (nodes.length <= 96) {
      ctx.fillStyle = 'rgba(255,255,255,.6)';
      for (i = 0; i < nodes.length; i++) {
        ctx.beginPath(); ctx.arc(cx + nodes[i].a[0], cy - nodes[i].a[1], 1.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.save();
    ctx.shadowColor = 'rgba(110,230,160,.9)'; ctx.shadowBlur = 8; ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(cx, cy, 2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    $('se-stage-pts').textContent = nodes.length + ' điểm neo';
  }

  function describe(res, verb) {
    var t = verb + ' ' + (res.done !== undefined ? res.done : res.restored) + ' hình';
    if (res.skipped) t += ' · bỏ qua ' + res.skipped;
    return t;
  }
  function hostError(res) {
    if (!res) return 'Không nhận được kết quả từ Photoshop';
    if (res.reason === 'nodoc') return 'Chưa mở tài liệu nào trong Photoshop';
    if (res.reason === 'layer') return 'Layer đang chọn bị khoá hoặc ẩn';
    if (res.reason === 'nosel') return 'Chưa chọn hình (path) nào' + (res.skipped ? ' · ' + res.skipped + ' đối tượng không phải path' : '');
    return 'Lỗi: ' + (res.error || 'không rõ');
  }

  function runApply(explicit) {
    if (explicit) lastExplicit = true;
    if (busy) { again = true; return; }
    if (!sel.count && !explicit) return;
    busy = true;
    var wasExplicit = lastExplicit; lastExplicit = false;
    host.apply(job()).then(function (res) {
      busy = false;
      if (res && res.ok) {
        sel.tagged = Math.max(sel.tagged, res.done);
        if (res.created) sel.canRestore = Math.max(sel.canRestore, res.created);
        setStatus(wasExplicit ? describe(res, 'Đã áp dụng cho') : 'Xem trực tiếp: ' + res.done + ' hình · n ' + fmtN(state.n) +
          (res.skipped ? ' · bỏ qua ' + res.skipped : ''), wasExplicit ? 'good' : '');
      } else {
        setStatus(hostError(res), 'warn');
      }
      syncControls();
      if (again) { again = false; runApply(false); }
      else inspect();
    }, function (err) {
      busy = false; again = false;
      setStatus('Lỗi: ' + (err && err.message ? err.message : err), 'warn');
    });
  }

  function changed(fromUser) {
    save(); syncControls(); draw();
    if (fromUser && state.live && sel.count) runApply(false);
  }

  function setN(n, fromUser) {
    n = SE.clampN(n);
    if (Math.abs(n - state.n) < 1e-9) { syncControls(); return; }
    state.n = n; changed(fromUser);
  }

  function restore() {
    if (busy) return;
    busy = true;
    host.restore().then(function (res) {
      busy = false;
      if (res && res.ok) {
        setStatus(res.restored ? describe(res, 'Đã khôi phục') : 'Không có hình nào lưu hình gốc để khôi phục', res.restored ? 'good' : 'warn');
        sel.tagged = 0; sel.canRestore = 0;
      } else setStatus(hostError(res), 'warn');
      syncControls(); inspect();
    }, function (err) { busy = false; setStatus('Lỗi: ' + (err && err.message ? err.message : err), 'warn'); });
  }

  function visible() {
    var card = $('se-card');
    if (document.hidden || card.offsetParent === null) return false;
    var r = card.getBoundingClientRect();
    return r.bottom > 0 && r.top < (global.innerHeight || document.documentElement.clientHeight);
  }

  function inspect() {
    if (inspecting || busy || !visible()) return;
    inspecting = true;
    host.inspect().then(function (res) {
      inspecting = false;
      if (!res || !res.ok) return;
      var prevSig = sel.sig;
      sel.hasDoc = !!res.hasDoc; sel.count = res.count || 0; sel.skipped = res.skipped || 0;
      sel.textSelected = !!res.textSelected;
      sel.unit = res.unit || 'pt'; sel.w = res.w || 0; sel.h = res.h || 0;
      sel.tagged = res.tagged || 0; sel.canRestore = res.canRestore || 0; sel.sig = res.sig || '';

      if (sel.sig !== prevSig && res.params && !busy) {
        state.mode = res.params.mode; state.n = SE.clampN(res.params.n);
        state.r = Number(res.params.r) || 0; state.prec = res.params.prec || state.prec;
        save();
      }
      if (sel.sig !== prevSig) idleStatus();
      syncControls(); draw();
    }, function () { inspecting = false; });
  }

  function init() {
    load();
    buildPresets();

    $('se-n-slider').oninput = function () { setN(posToN(Number(this.value)), true); };
    var nIn = $('se-n-input');
    nIn.oninput = function () { nIn.classList.toggle('bad', isNaN(SE.parseN(nIn.value)) && nIn.value !== ''); };
    nIn.onchange = function () {
      var v = SE.parseN(nIn.value);
      if (isNaN(v)) { nIn.value = fmtN(state.n); nIn.classList.remove('bad'); return; }
      setN(v, true);
    };
    nIn.onkeydown = function (e) {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        var d = (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 1 : 0.1);
        setN(Math.round((state.n + d) * 100) / 100, true);
        nIn.value = fmtN(state.n);
      }
    };

    $('se-r-slider').oninput = function () { state.r = Number(this.value); changed(true); };
    $('se-r-input').onchange = function () {
      var v = parseFloat(this.value);
      if (isFinite(v)) state.r = Math.max(0, Math.min(50, v));
      changed(true);
    };

    Array.prototype.forEach.call(document.querySelectorAll('#se-mode .se-seg-btn'), function (b) {
      b.onclick = function () { if (state.mode !== b.dataset.mode) { state.mode = b.dataset.mode; changed(true); } };
    });
    $('se-prec').onchange = function () { state.prec = this.value; changed(true); };
    $('se-opt-keep').onchange = function () { state.keep = this.checked; save(); };
    $('se-opt-inherit').onchange = function () { state.inherit = this.checked; save(); };
    $('se-live').onclick = function () { state.live = !state.live; save(); syncControls(); idleStatus(); };
    $('se-apply').onclick = function () { runApply(true); };
    $('se-icon-make').onclick = createIcons;
    $('se-restore').onclick = restore;
    $('se-help-btn').onclick = function () {
      var h = $('se-help'); h.hidden = !h.hidden;
      this.setAttribute('aria-expanded', h.hidden ? 'false' : 'true');
      draw();
    };

    $('se-stage').addEventListener('wheel', function (e) {
      e.preventDefault();
      var d = (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 0.01 : 0.1);
      setN(Math.round((state.n + d) * 100) / 100, true);
    }, { passive: false });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.isComposing || !visible()) return;
      var t = e.target, inCard = $('se-card').contains(t);
      if (!inCard && t !== document.body) return;
      if (t && t.tagName === 'SELECT') return;
      if (t === nIn) nIn.onchange();
      if (t && t.tagName === 'BUTTON' && t !== $('se-apply')) return;
      e.preventDefault();
      runApply(true);
    });

    global.addEventListener('resize', draw);
    global.addEventListener('focus', inspect);
    document.addEventListener('visibilitychange', inspect);

    document.addEventListener('tab-changed', function (e) {
      if (!e.detail || $('se-card').offsetParent !== null) { draw(); inspect(); }
    });
    // Event-driven refresh only: a background timer would keep waking Illustrator while the user draws.
    $('se-card').addEventListener('mouseenter', inspect);
    global.addEventListener('scroll', function () { if (!sel.sig) inspect(); }, { passive: true });

    syncControls(); idleStatus(); draw(); inspect();
  }

  global.SuperellipsePanel = { state: state, sel: sel, draw: draw, inspect: inspect, nToPos: nToPos, posToN: posToN };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}(window));
