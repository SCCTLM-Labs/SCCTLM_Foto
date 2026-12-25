

(function (global) {
  'use strict';

  var card = document.getElementById('ts-card');
  if (!card || !global.TextSwap) return;
  function $(id) { return document.getElementById(id); }
  var TS = global.TextSwap, B = global.Bridge;
  var real = !!(B && B.available && B.textSwapRead);

  function offline() { return Promise.resolve({ ok: false, error: 'Chưa kết nối được Photoshop. Mở panel trong Photoshop rồi thử lại.' }); }
  var host = real ? {
    read: function (job) { return B.textSwapRead(job); },
    apply: function (job) { return B.textSwapApply(job); }
  } : { read: offline, apply: offline };

  var STORE = 'scctlm.textswap.v1';
  var prefs = { scope: 'sel', currency: 'VNĐ', group: 'case' };
  try { var sv = JSON.parse(localStorage.getItem(STORE) || 'null'); if (sv) for (var k in sv) prefs[k] = sv[k]; } catch (e) {   }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(prefs)); } catch (e) {   } }
  var pending = null;
  var busy = false;

  var OP_NAME = { upper: 'VIẾT HOA', lower: 'viết thường', title: 'Hoa Mỗi Từ', sentence: 'Hoa đầu câu', toggle: 'Đảo hoa/thường',
    swap: 'Đổi . ⇄ ,', vn: 'Số kiểu Việt', en: 'Số kiểu Anh', group: 'Thêm phân cách', ungroup: 'Bỏ phân cách',
    money: 'Đồng bộ tiền', kTr: 'k / tr → số', nfc: 'Sửa tách dấu', spaces: 'Khoảng trắng',
    tcvn3: 'TCVN3 → Unicode', vni: 'VNI → Unicode', frac: 'Phân số', unit: 'm² và m³', dots: 'Dấu ba chấm', quotes: 'Nháy cong' };
  var CODES = { nodoc: 'Chưa mở tài liệu nào.', nosel: 'Chưa chọn layer chữ. Chọn chữ, hoặc đổi phạm vi sang Artboard / Cả file.',
    'doc-changed': 'Tài liệu đã đổi, bấm lại phép đổi.', stale: 'Chữ đã thay đổi sau khi xem trước, bấm lại phép đổi.',
    'text-changed': 'chữ đã sửa sau khi xem trước', len: 'khung có ký tự đặc biệt (emoji…), bỏ qua', failed: 'Photoshop không ghi được' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function vis(s) { return esc(s).replace(/\r|\n/g, '↵').replace(/ /g, '·'); }
  function status(msg, kind) { var el = $('ts-status'); el.textContent = msg || ''; el.className = 'rl-status ts-status' + (kind ? ' ' + kind : ''); }

  function renderScope() {
    Array.prototype.forEach.call($('ts-scope').querySelectorAll('[data-scope]'), function (b) {
      var on = b.getAttribute('data-scope') === prefs.scope; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on));
    });
    Array.prototype.forEach.call($('ts-cur').querySelectorAll('[data-cur]'), function (b) {
      var on = b.getAttribute('data-cur') === prefs.currency; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on));
    });

    Array.prototype.forEach.call(card.querySelectorAll('[data-g]'), function (el) {
      var on = el.getAttribute('data-g') === prefs.group;
      if (el.classList.contains('ts-group')) el.hidden = !on;
      else { el.classList.toggle('on', on); el.setAttribute('aria-selected', String(on)); }
    });
  }

  function closePreview() {
    pending = null; $('ts-preview').hidden = true;
    Array.prototype.forEach.call(card.querySelectorAll('.ts-btn.on'), function (b) { b.classList.remove('on'); });
  }
  function snippet(text, c) {
    var a = Math.max(0, c.s - 14), b = Math.min(text.length, c.e + 14);
    return (a > 0 ? '…' : '') + vis(text.substring(a, c.s)) +
      '<del>' + vis(c.from) + '</del><ins>' + vis(c.to) + '</ins>' + vis(text.substring(c.e, b)) + (b < text.length ? '…' : '');
  }
  function showPreview() {
    var p = pending, rows = [], shown = 0;
    p.frames.forEach(function (f) {
      f.changes.forEach(function (c) {
        if (shown >= 6) return; shown++;
        rows.push('<div class="ts-row' + (c.flag ? ' is-check' : '') + '" title="' + esc(c.flag ? 'Nhóm số lệch (vd 3000.000): xem lại trước khi áp' : '') + '">' + snippet(f.text, c) + '</div>');
      });
    });
    $('ts-sum').innerHTML = '<b>' + esc(OP_NAME[p.op]) + '</b> · ' + p.total + ' chỗ trong ' + p.frames.length + ' layer chữ' +
      (p.flagged ? ' · <span class="ts-warn">' + p.flagged + ' cần kiểm tra</span>' : '');
    $('ts-rows').innerHTML = rows.join('') + (p.total > shown ? '<div class="ts-more">… và ' + (p.total - shown) + ' chỗ khác</div>' : '');
    $('ts-apply').textContent = 'Áp dụng (' + p.total + ')';
    $('ts-preview').hidden = false;
  }

  function runOp(op, btn) {
    if (busy) return;
    busy = true; closePreview();
    if (btn) btn.classList.add('on');
    status('Đang đọc chữ…');
    host.read({ scope: prefs.scope }).then(function (res) {
      busy = false;
      if (!res || !res.ok) { if (btn) btn.classList.remove('on'); status(res && (CODES[res.code] || res.error) || 'Không đọc được chữ.', 'err'); return; }
      var opts = { currency: prefs.currency, keep: TS.DEFAULT_KEEP };
      var frames = [], total = 0, flagged = 0;
      res.frames.forEach(function (f) {
        var ch = TS.run(f.text, op, opts);
        if (!ch.length) return;
        total += ch.length; ch.forEach(function (c) { if (c.flag) flagged++; });
        frames.push({ i: f.i, text: f.text, changes: ch });
      });
      var skip = res.skipped ? ' Bỏ qua ' + res.skipped + ' khung khoá / ẩn.' : '';
      if (!total) { if (btn) btn.classList.remove('on'); status('Không có gì để đổi (' + res.frames.length + ' layer chữ).' + skip); return; }
      pending = { op: op, docKey: res.docKey, stamp: res.stamp, frames: frames, total: total, flagged: flagged };
      showPreview();
      status('Xem trước: Enter hoặc bấm Áp dụng, Esc để huỷ.' + skip);
    }, function (err) { busy = false; if (btn) btn.classList.remove('on'); status('Lỗi: ' + (err && err.message || err), 'err'); });
  }

  function apply() {
    var p = pending; if (!p || busy) return;
    busy = true; $('ts-apply').disabled = true; status('Đang đổi ' + p.total + ' chỗ…');
    host.apply({ docKey: p.docKey, stamp: p.stamp, frames: p.frames.map(function (f) { return { i: f.i, text: f.text, changes: f.changes.map(function (c) { return { s: c.s, e: c.e, to: c.to }; }) }; }) })
      .then(function (res) {
        busy = false; $('ts-apply').disabled = false;
        if (!res || !res.ok) { closePreview(); status(res && (CODES[res.code] || res.error) || 'Không đổi được.', 'err'); return; }
        var fails = res.failed || [];
        closePreview();
        status('Xong · ' + OP_NAME[p.op] + ': đổi ' + p.total + ' chỗ trong ' + res.done + ' khung.' +
          (fails.length ? ' Lỗi ' + fails.length + ' khung: ' + fails.map(function (f) { return CODES[f.code] || f.error || f.code; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join('; ') + '.' : '') +
          (real ? ' Ctrl+Z để hoàn tác.' : ''), fails.length ? 'err' : 'ok');
      }, function (err) { busy = false; $('ts-apply').disabled = false; status('Lỗi: ' + (err && err.message || err), 'err'); });
  }

  card.addEventListener('click', function (e) {
    var b = e.target.closest('.ts-btn'); if (b) { runOp(b.getAttribute('data-op'), b); return; }
    var g = e.target.closest('#ts-tabs [data-g]'); if (g) { prefs.group = g.getAttribute('data-g'); save(); renderScope(); return; }
    var s = e.target.closest('[data-scope]'); if (s) { prefs.scope = s.getAttribute('data-scope'); save(); renderScope(); closePreview(); status(''); }
  });
  $('ts-cur').addEventListener('click', function (e) { var b = e.target.closest('[data-cur]'); if (!b) return; prefs.currency = b.getAttribute('data-cur'); save(); renderScope(); if (pending && pending.op === 'money') runOp('money', card.querySelector('[data-op="money"]')); });
  $('ts-apply').onclick = apply;
  $('ts-cancel').onclick = function () { closePreview(); status(''); };
  document.addEventListener('keydown', function (e) {
    if (!pending || $('ts-preview').hidden) return;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); apply(); }
    else if (e.key === 'Escape') { closePreview(); status(''); }
  }, true);
  document.addEventListener('tab-changed', function () { if (pending) { closePreview(); status(''); } });

  renderScope();
  global.TextSwapPanel = { run: runOp, apply: apply };
}(window));
