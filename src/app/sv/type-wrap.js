// Ngắt dòng theo nghĩa trong Paragraph: Tự giữ cụm, Giữ cụm, Cân dòng, và chỗ dạy panel tiếng nào đi cùng nhau.
// Tách cụm do VietWrap lo; đọc và ghi vào tài liệu do TypeHost.wrap. Chưa có thì cả hàng ẩn đi.
(function (global) {
  'use strict';
  var MAXFRAMES = 30, MAXSHOW = 60; // số khung mỗi lần, số tiếng hiện trong hàng cụm

  /* Nên làm gì với một khung. last = lần áp gần nhất của khung đó { text, at }.
     keep, want: vị trí dấu cách đang khoá và nên khoá. auto: đang chạy tự động. */
  function flat(s) { return s.replace(/\u0003/g, ' '); } // chia dòng rồi vẫn là cùng một câu
  function decide(f, want, last, auto) {
    var k = String(f.keep), w = String(want);
    if (k === w) return 'ok';
    if (auto && last && last.tall && last.text === f.text && last.w === f.w) return 'tall'; // khoá vào thì khung không đủ cao: đợi khung hoặc chữ đổi
    if (f.hidden && f.keep.length) return 'fix';                                         // chữ đang bị giấu: sửa ngay
    if (auto && last && flat(last.text) === flat(f.text) && String(last.at) !== k) return 'undone'; // người dùng đã hoàn tác
    return 'set';
  }

  /* o: { st, save, host, status, done, measure(chữ, at) → Promise<bề rộng>, words } */
  function create(o) {
    var doc = document, st = o.st, H = o.host, V = null, last = {}, sel = { ok: false }, frames = [], busy = false, undone = false;
    function $(id) { return doc.getElementById(id); }
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    st.vw = st.vw || {};
    function viet() { return V || (V = global.VietWrap.create(global.VietWords)); } // từ điển nạp một lần, chỉ khi cần
    function plan(f, width) { var W = f.w; return viet().joins(f.text, st.vw, width && W ? function (s) { return width(s) <= W; } : null); }
    function measureOf(f) { return o.measure(f); }

    function read() {
      if (!H) return Promise.resolve();
      if (!sel.ok) { frames = []; return Promise.resolve(); }
      return H.read().then(function (r) { frames = r && r.ok ? r.frames.slice(0, MAXFRAMES) : []; });
    }
    // auto: chỉ chữ trong khung, không áp khi đang bôi đen
    function keep(auto) {
      if (busy) return Promise.resolve(); busy = true; undone = false;
      var wide = [], jobs = [];
      return read().then(function () { return Promise.all(frames.filter(function (f) { return f.area; }).map(function (f) { // đọc lại: khung có thể vừa đổi cỡ
        return measureOf(f).then(function (width) {
          var p = plan(f, width), user = f.user || [], d; p.at = p.at.filter(function (i) { return user.indexOf(i) < 0; }); // chỗ người dùng tự đặt No Break thì để yên
          d = decide(f, p.at, last[f.i], auto); wide = wide.concat(p.wide);
          if (d === 'undone') undone = true; if (d === 'set' || d === 'fix') jobs.push({ i: f.i, text: f.text, at: p.at, w: f.w });
        });
      })); }).then(function () {
        if (!jobs.length) return null;
        return H.keep({ frames: jobs }).then(function (r) { if (r && r.ok) jobs.forEach(function (j) { last[j.i] = { text: j.text, at: j.at, w: j.w, tall: (r.tall || []).indexOf(j.i) >= 0 }; }); return r; });
      }).then(function (r) {
        busy = false; if (r && !r.ok) { o.status('Không giữ được cụm: ' + (r.error || r.code), 'err'); return; }
        if (r && r.tall && r.tall.length) o.status('Giữ cụm thì chữ dài hơn khung và bị giấu, nên để nguyên. Kéo khung cao hoặc rộng thêm rồi thử lại.', 'err');
        else if (wide.length) o.status('Khung hẹp hơn cụm "' + wide[0] + '" nên cụm đó được để ngắt.', '');
        else if (r) o.status('Đã giữ cụm · ' + r.count + ' layer chữ', 'ok'); else if (!auto) o.status(undone ? '' : 'Các cụm đã được giữ sẵn.', '');
        return read().then(render);
      }, function (e) { busy = false; o.status('Lỗi: ' + (e && e.message || e), 'err'); });
    }
    function free() {
      var l = frames.filter(function (f) { return f.area && f.keep.length; });
      l.forEach(function (f) { last[f.i] = { text: f.text, at: [-1] }; }); // coi như người dùng đã bỏ: tự động không áp lại
      o.done(H.keep({ frames: l.map(function (f) { return { i: f.i, text: f.text, at: [] }; }) }), function (r) { return 'Đã bỏ giữ cụm · ' + r.count + ' layer chữ'; }).then(function () { return read().then(render); });
    }
    function balance(k) { // k: số dòng, 0 = tự động, -1 = bỏ chia
      read().then(function () {
        if (!frames.length) { o.status('Chọn layer chữ trước.', 'err'); return; }
        return Promise.all(frames.map(function (f) {
          return measureOf(f).then(function (width) {
            var at = 0, br = []; if (k >= 0) f.text.split(/[\r\n]/).forEach(function (p) { viet().balance(p, width, f.area ? f.w : 0, k, st.vw).forEach(function (x) { br.push(at + x); }); at += p.length + 1; });
            return { i: f.i, text: f.text, at: br };
          });
        })).then(function (l) {
          return o.done(H.lines({ frames: l }), function (r) { return k < 0 ? 'Đã gộp dòng · ' + r.count + ' layer chữ' : l.some(function (x) { return x.at.length; }) ? 'Đã cân dòng · ' + r.count + ' layer chữ' : 'Chữ vừa một dòng, không cần chia.'; });
        });
      });
    }

    function text() { return sel.ok ? String(sel.text || '') : ''; }
    function render() {
      if (!H) return;
      var area = frames.filter(function (f) { return f.area; }), on = area.length > 0 && area.every(function (f) { return f.keep.length; }), any = frames.length > 0;
      $('tp-wr').hidden = false; $('tp-wr-autow').hidden = false;
      $('tp-wr-auto').setAttribute('aria-checked', String(!!st.vauto));
      $('tp-wr-keep').disabled = !area.length; $('tp-wr-keep').setAttribute('aria-pressed', String(on));
      $('tp-wr-keep').title = any && !area.length ? 'Chữ gõ tự do không tự xuống dòng. Dùng Cân dòng.' : 'Các tiếng đi cùng nhau không bị cắt khi đổi cỡ khung';
      $('tp-wr-bal').disabled = !any; $('tp-wr-baldd').disabled = !any;
      $('tp-wr-note').hidden = !undone;
      var box = $('tp-wr-words'); box.hidden = !(any && st.vopen); $('tp-wr-more').setAttribute('aria-expanded', String(!!st.vopen)); $('tp-wr-more').disabled = !any;
      if (box.hidden) return;
      var h = '', left = MAXSHOW, more = false;
      text().split(/[\r\n]/).forEach(function (p) {
        if (left <= 0) { more = more || !!p.trim(); return; }
        var w = viet().mark(p, st.vw), i; if (!w.length) return; if (w.length > left) { w = w.slice(0, left); more = true; } left -= w.length;
        h += '<p>'; for (i = 0; i < w.length; i++) {
          if (i === 0 || w[i - 1].j < 2) h += '<span class="tp-wr-c">';
          h += esc(w[i].t); var tied = i < w.length - 1 && w[i].j >= 2; if (!tied) h += '</span>';
          if (i < w.length - 1) h += '<button type="button" class="' + (tied ? 'in' : 'out') + (w[i].own ? ' own' : '') + '" data-wr="' + esc(w[i].k + ' ' + w[i + 1].k) + '" data-to="' + (tied ? 0 : 1) + '" title="' + esc(tied ? 'Bấm để tách: ' + w[i].t + ' | ' + w[i + 1].t : 'Bấm để nối: ' + w[i].t + ' ' + w[i + 1].t) + '" aria-label="' + esc((tied ? 'Tách ' : 'Nối ') + w[i].t + ' ' + w[i + 1].t) + '"></button>';
        } h += '</p>';
      });
      var n = Object.keys(st.vw).length;
      box.innerHTML = '<div class="tp-wr-list">' + h + (more ? '<p>…</p>' : '') + '</div><div class="tp-wr-foot"><span>Bấm vào khe để nối hoặc tách. Panel nhớ cho lần sau.</span>' + (n ? '<button type="button" class="tp-link" id="tp-wr-reset" title="Quên ' + n + ' chỗ đã dạy">Quên ' + n + '</button>' : '') + '</div>';
    }
    // Card Chữ vừa đọc lại vùng chọn
    function onRead(s) {
      if (!H) return; sel = s;
      return read().then(function () { undone = false; render(); if (st.vauto && s.ok && s.kind === 'frame') return keep(true); });
    }
    function relearn() { o.save(); render(); if ($('tp-wr-keep').getAttribute('aria-pressed') === 'true') { frames.forEach(function (f) { delete last[f.i]; }); keep(false); } }

    if (H) {
      $('tp-wr-auto').addEventListener('click', function () { st.vauto = !st.vauto; o.save(); render(); if (st.vauto) keep(false); else o.status('Đã tắt Tự giữ cụm. Khung đã giữ vẫn như cũ.', ''); });
      $('tp-wr-keep').addEventListener('click', function () { if (this.getAttribute('aria-pressed') === 'true') free(); else { frames.forEach(function (f) { delete last[f.i]; }); keep(false); } });
      $('tp-wr-bal').addEventListener('click', function () { balance(0); });
      $('tp-wr-more').addEventListener('click', function () { st.vopen = !st.vopen; o.save(); render(); });
      $('tp-wr-words').addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.id === 'tp-wr-reset') { st.vw = {}; relearn(); return; }
        st.vw[b.getAttribute('data-wr')] = +b.getAttribute('data-to'); relearn();
      });
    }
    return { read: onRead, balance: balance };
  }
  global.TypeWrap = { create: create, decide: decide };
}(window));
