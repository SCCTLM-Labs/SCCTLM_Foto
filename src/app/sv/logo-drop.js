// Nhận logo vào panel: file kéo từ Explorer, hình kéo thẳng từ Illustrator, hoặc hộp chọn file.
// QR Code và bullet logo dùng chung. Mỗi nơi tự quyết làm gì với logo qua onFile / onCapture.
(function (global) {
  'use strict';

  var internalDown = false; // chuột được nhấn từ trong panel, không phải đang kéo hình từ Photoshop sang
  document.addEventListener('mousedown', function () { internalDown = true; }, true);
  global.addEventListener('mouseup', function () { setTimeout(function () { internalDown = false; }, 0); }, true);
  global.addEventListener('blur', function () { internalDown = false; });

  function cepFs() {
    try { var c = global.cep || (global.parent && global.parent.cep); return c && c.fs && c.fs.showOpenDialogEx ? c : null; } catch (e) { return null; }
  }
  function fileExt(name) {
    var m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
  }
  function mimeForExt(ext) {
    if (ext === 'svg') return 'image/svg+xml';
    if (ext === 'png') return 'image/png';
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    if (ext === 'webp') return 'image/webp';
    return '';
  }
  function svgUrl(svg) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }

  /* o: { dirKey, tmp (tiền tố file tạm), exts, title, filter, input (id ô chọn file dự phòng), noPath (câu báo), native (đang chạy trong Illustrator),
          ignore (selector không tính là thả), onFile(filePath, name, previewUrl), onCapture(), status(chữ, loại) } */
  function create(o) {
    function loadCepFilePath(filePath) {
      var c = cepFs();
      var name = String(filePath || '').split(/[\\\/]/).pop() || 'logo';
      var ext = fileExt(name), mime = mimeForExt(ext), previewUrl = null;
      if (c && mime) {
        try {
          var enc = ext === 'svg' ? c.encoding.UTF8 : c.encoding.Base64;
          var rd = c.fs.readFile(filePath, enc);
          if (rd && !rd.err && rd.data) previewUrl = ext === 'svg' ? svgUrl(rd.data) : 'data:' + mime + ';base64,' + rd.data;
        } catch (ignore) {}
      }
      try { global.localStorage.setItem(o.dirKey, String(filePath).replace(/[\\\/][^\\\/]*$/, '')); } catch (ignore2) {}
      o.onFile(filePath, name, previewUrl);
    }

    function writeDroppedTemp(name, arrayBuf) {
      try {
        if (typeof require !== 'function') return '';
        var fs = require('fs'), os = require('os'), path = require('path');
        var ext = fileExt(name) || 'bin';
        var tmp = path.join(os.tmpdir(), o.tmp + Date.now() + '.' + ext);
        fs.writeFileSync(tmp, Buffer.from(arrayBuf));
        return tmp;
      } catch (e) { return ''; }
    }

    function load(file) {
      if (!file) return;
      if (file.path && cepFs()) { loadCepFilePath(file.path); return; }
      var name = file.name || 'logo', ext = fileExt(name), mime = mimeForExt(ext);
      var filePath = file.path || '';
      if (o.native && !filePath) {
        if (typeof FileReader !== 'undefined') {
          var binReader = new FileReader();
          binReader.onload = function () {
            var tmpPath = writeDroppedTemp(name, binReader.result);
            if (!tmpPath) { o.status(o.noPath, 'err'); return; }
            var previewUrl = null;
            if (mime && typeof Buffer !== 'undefined') {
              try {
                var buf = Buffer.from(binReader.result);
                previewUrl = ext === 'svg' ? svgUrl(buf.toString('utf8')) : 'data:' + mime + ';base64,' + buf.toString('base64');
              } catch (ignore) {}
            }
            o.onFile(tmpPath, name, previewUrl);
          };
          binReader.onerror = function () { o.status(o.noPath, 'err'); };
          binReader.readAsArrayBuffer(file);
          return;
        }
        o.status(o.noPath, 'err');
        return;
      }
      if (mime && typeof FileReader !== 'undefined') {
        var reader = new FileReader();
        reader.onload = function () { o.onFile(filePath, name, ext === 'svg' ? svgUrl(reader.result) : reader.result); };
        reader.onerror = function () { o.onFile(filePath, name, null); };
        if (ext === 'svg') reader.readAsText(file, 'utf-8'); else reader.readAsDataURL(file);
      } else {
        o.onFile(filePath, name, null);
      }
    }

    function pick() {
      var c = cepFs();
      if (c) {
        var dir = '';
        try { dir = global.localStorage.getItem(o.dirKey) || ''; } catch (ignore) {}
        var res = c.fs.showOpenDialogEx(false, false, o.title, dir, o.exts, o.filter);
        var filePath = res && !res.err && res.data && res.data[0] ? res.data[0] : '';
        if (filePath) loadCepFilePath(filePath);
        return;
      }
      var inp = document.getElementById(o.input);
      if (inp) { inp.value = ''; inp.click(); }
    }

    function skip(e) { return !!(o.ignore && e.target && e.target.closest && e.target.closest(o.ignore)); }
    function bind(el) {
      if (!el) return;
      var enter = function (e) { e.preventDefault(); el.classList.add('is-drag'); };
      var leave = function () { el.classList.remove('is-drag'); };
      el.addEventListener('dragenter', enter);
      el.addEventListener('dragover', enter);
      el.addEventListener('dragleave', leave);
      el.addEventListener('drop', function (e) {
        e.preventDefault();
        el.classList.remove('is-drag');
        var files = e.dataTransfer && e.dataTransfer.files;
        if (files && files.length) load(files[0]);
        else o.onCapture();
      });
      // Native Illustrator canvas drags start outside the CEP document (internalDown === false).
      var maybeNativeDrag = function (e) {
        if ((e.buttons & 1) === 0) { internalDown = false; return; }
        if (!o.native || internalDown) return;
        if (skip(e)) return;
        el.classList.add('is-drag');
      };
      el.addEventListener('mouseenter', maybeNativeDrag);
      el.addEventListener('mousemove', maybeNativeDrag);
      el.addEventListener('mouseleave', leave);
      el.addEventListener('mouseup', function (e) {
        if (!el.classList.contains('is-drag')) return;
        el.classList.remove('is-drag');
        if (internalDown || skip(e)) return;
        o.onCapture();
      });
    }
    return { load: load, pick: pick, bind: bind };
  }

  global.LogoDrop = { create: create, ext: fileExt, svgUrl: svgUrl };
}(window));
