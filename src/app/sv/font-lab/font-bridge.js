/* SCCTLM Font Lab — host thật trong CEP (SV: Illustrator, SF: Photoshop).
   Cùng giao diện với demo/mock-host.js. Chỉ bật khi chạy trong CEP; ngoài CEP demo giữ host giả.
   Cần: CSInterface.js nạp trước, manifest có --enable-nodejs (SV đã có; SF phải thêm).

   Cạnh panel.html:  jsx/font-engine.jsx + json2.jsx,  bin/font-scan.exe
   Dữ liệu chung SV ↔ SF:  %APPDATA%\SCCTLM\font-lab.json   (Mac: ~/Library/Application Support/SCCTLM)
   Index font (font-scan):  %APPDATA%\SCCTLM\font-index.json + font-scan-cache.tsv */
(function (global) {
  'use strict';
  try { if (!global.__adobe_cep__ && global.parent && global.parent.__adobe_cep__) global.__adobe_cep__ = global.parent.__adobe_cep__; } catch (e) {}
  if (!global.__adobe_cep__ || typeof CSInterface === 'undefined') return;

  function up(k) { try { return global.parent && global.parent !== global ? global.parent[k] : null; } catch (e) { return null; } }
  var cepNode = global.cep_node || up('cep_node');
  var req = (cepNode && cepNode.require) || global.require || up('require');
  if (!req) { console.warn('Font Lab: panel chưa bật Node.js (--enable-nodejs)'); return; }
  var fs = req('fs'), path = req('path'), cp = req('child_process'), os = req('os');
  var proc = (cepNode && cepNode.process) || global.process || up('process');

  var cs = new CSInterface();
  var appId = cs.getHostEnvironment().appName;            // ILST | PHXS | PHSP
  var isAI = appId === 'ILST';
  var extDir = cs.getSystemPath(SystemPath.EXTENSION);
  // Thư mục chứa panel.html (SV: app/font-lab). Lấy theo trang đang mở nên đặt ở đâu cũng chạy.
  var here = decodeURIComponent(location.href.replace(/[?#].*$/, '').replace(/^file:\/\/\/?/, ''));
  var base = /^file:/.test(location.href) ? path.dirname(/^[A-Za-z]:/.test(here) ? here : '/' + here) : path.join(extDir, 'font-lab');
  var dataDir = proc.platform === 'win32' ? path.join(proc.env.APPDATA, 'SCCTLM') : path.join(os.homedir(), 'Library', 'Application Support', 'SCCTLM');
  var STORE = path.join(dataDir, 'font-lab.json');
  var INDEX = path.join(dataDir, 'font-index.json');
  var CACHE = path.join(dataDir, 'font-scan-cache.tsv');
  var SCANNER = path.join(base, 'bin', proc.platform === 'win32' ? 'font-scan.exe' : 'font-scan');

  function ensureDir(d) { try { fs.mkdirSync(d, { recursive: true }); } catch (e) {} }

  /* ---------- ExtendScript ---------- */
  function jsonText(v) {
    return JSON.stringify(v).split(String.fromCharCode(0x2028)).join('\\u2028').split(String.fromCharCode(0x2029)).join('\\u2029');
  }
  var engine = null;
  function loadEngine() {
    if (!engine) engine = new Promise(function (resolve, reject) {
      var file = path.join(base, 'jsx', 'font-engine.jsx').replace(/\\/g, '/');
      cs.evalScript('$.evalFile(File(' + jsonText(file) + '));"ok"', function (r) {
        if (r === 'ok') resolve(); else { engine = null; reject(new Error('Không tải được font-engine.jsx')); }
      });
    });
    return engine;
  }
  function call(fn, job) {
    return loadEngine().then(function () {
      return new Promise(function (resolve, reject) {
        cs.evalScript(fn + '(' + jsonText(JSON.stringify(job || {})) + ')', function (r) {
          if (r === 'EvalScript error.') { reject(new Error('Lỗi script ' + (isAI ? 'Illustrator' : 'Photoshop'))); return; }
          try { resolve(JSON.parse(r)); } catch (e) { reject(new Error('Engine trả về: ' + r)); }
        });
      });
    });
  }
  var UNIT = isAI ? ' khung chữ' : ' layer chữ';
  function message(r, okText) {
    if (r.ok) return okText(r);
    return ({
      nodoc: 'Chưa mở tài liệu nào',
      nosel: isAI ? 'Chưa chọn khung chữ hoặc bôi đen chữ' : 'Chưa chọn layer chữ',
      nofont: 'Font "' + (r.name || '') + '" không có trên máy',
      host: 'App này chưa hỗ trợ'
    })[r.code] || r.error || 'Lỗi không rõ';
  }
  function fail(cb) { return function (e) { cb({ ok: false, msg: e.message }); }; }

  /* ---------- Thư mục sao lưu: "Documents:" hoặc tên ổ, không theo chữ cái ---------- */
  var labelCache = {};
  function driveByLabel(label) {
    if (labelCache[label]) return labelCache[label];
    for (var c = 68; c <= 90; c++) {                       // D: .. Z:
      var L = String.fromCharCode(c) + ':';
      if (!fs.existsSync(L + '\\')) continue;
      try {
        var out = cp.execSync('cmd /c vol ' + L, { windowsHide: true, encoding: 'utf8', timeout: 3000 });
        var m = out.match(/(?:is|là)\s+(.+)\s*$/m);
        if (m && m[1].trim().toLowerCase() === label.toLowerCase()) { labelCache[label] = L; return L; }
      } catch (e) {}
    }
    return null;
  }
  function resolveBackupDir(dir) {
    var m = String(dir).match(/^([^:\\\/]{2,}):[\\\/](.*)$/);        // "Documents:\SCCTLM\…", "USB:\…"
    if (!m) return dir;
    if (m[1].toLowerCase() === 'documents') return path.join(proc.env.USERPROFILE || proc.env.HOME, 'Documents', m[2].replace(/\\/g, path.sep));
    var L = driveByLabel(m[1]);
    return L ? path.join(L + '\\', m[2]) : null;
  }

  var listeners = [], lastWrittenRev = -1, watchT = null;
  var selCount = 0;

  var Host = {
    name: isAI ? 'SV' : 'SF',
    app: isAI ? 'Illustrator' : 'Photoshop',
    setHost: function () {}, setSelection: function () {}, addFakeFonts: function () {}, simulateOtherApp: function () {},
    getSelectionCount: function () { return selCount; },

    /* font-scan.exe đọc thẳng file font (≈0,5 s lần đầu, <0,1 s khi không đổi). Thiếu exe thì hỏi app (chậm hơn). */
    listFonts: function (cb) {
      ensureDir(dataDir);
      var t0 = Date.now();
      var fromIndex = function () {
        var idx = JSON.parse(fs.readFileSync(INDEX, 'utf8'));
        cb(idx.fonts, { ms: Date.now() - t0, n: idx.n });
      };
      var fromApp = function () {
        call('fontLabList', {}).then(function (r) {
          cb((r.fonts || []).map(function (f) { return { ps: f[0], fam: f[1], sty: f[2], full: f[1] + ' ' + f[2], w: 400, it: /italic|oblique/i.test(f[2]) ? 1 : 0, cov: '', vm: '' }; }), { ms: Date.now() - t0, n: r.count });
        }, function () { cb([]); });
      };
      if (!fs.existsSync(SCANNER)) { fromApp(); return; }
      cp.execFile(SCANNER, ['--out', INDEX, '--cache', CACHE], { windowsHide: true, timeout: 120000 }, function (err) {
        try { if (err && !fs.existsSync(INDEX)) throw err; fromIndex(); } catch (e) { fromApp(); }
      });
    },
    /* st = { fam, sty }: để engine dò theo họ + kiểu khi tên PostScript trong file khác tên app dùng */
    applyFont: function (ps, cb, st) {
      call('fontLabApply', { ps: ps, fam: st && st.fam, sty: st && st.sty }).then(function (r) {
        cb({ ok: !!r.ok, msg: message(r, function (x) { return 'Đã áp cho ' + x.count + (x.kind === 'range' ? ' đoạn chữ' : UNIT) + (x.skipped ? ' · bỏ qua ' + x.skipped + ' bị khoá' : ''); }) });
      }, fail(cb));
    },
    getDocFonts: function (cb) {
      call('fontLabDocFonts').then(function (r) { cb(r.ok ? r.fonts : []); }, function () { cb([]); });
    },
    replaceFont: function (from, to, cb, st) {
      call('fontLabReplace', { from: from, to: to, fam: st && st.fam, sty: st && st.sty }).then(function (r) {
        cb({ ok: !!r.ok, msg: message(r, function (x) {
          return 'Đã thay ' + x.count + UNIT + (x.skipped ? ' · ' + x.skipped + ' bị khoá' : '') + (x.mixed ? ' · ' + x.mixed + ' layer trộn nhiều font (đổi tay)' : '');
        }) });
      }, fail(cb));
    },
    selectByFont: function (name, cb) {
      call('fontLabSelectByFont', { name: name }).then(function (r) {
        selCount = r.count || 0;
        cb({ ok: !!r.ok, msg: message(r, function (x) { return 'Đã chọn ' + x.count + UNIT; }) });
      }, fail(cb));
    },
    refreshSelection: function (cb) {
      call('fontLabSelectionInfo').then(function (r) { selCount = r.count || 0; if (cb) cb(r); }, function () {});
    },

    /* ---------- Kho dữ liệu chung ---------- */
    readStore: function () {
      var text;
      try { text = fs.readFileSync(STORE, 'utf8'); } catch (e) { return null; }
      try { return JSON.parse(text); } catch (e) {          // file hỏng: giữ lại 1 bản trước khi tạo mới
        try { fs.writeFileSync(STORE.replace(/\.json$/, '.hong.json'), text, 'utf8'); } catch (e2) {}
        return null;
      }
    },
    /* Hộp thoại Lưu của app (thẻ <a download> không chạy trong CEP) */
    saveText: function (name, text, cb) {
      var cep = global.cep || up('cep');
      if (!cep || !cep.fs || !cep.fs.showSaveDialogEx) { cb({ ok: false, msg: 'App này không mở được hộp thoại Lưu' }); return; }
      var r = cep.fs.showSaveDialogEx('Xuất dữ liệu Font Lab', '', ['json'], name, '');
      if (!r || r.err || !r.data) { cb({ ok: false, msg: '' }); return; }
      var file = decodeURIComponent(String(r.data).replace(/^file:\/\/\/?/, ''));
      if (proc.platform !== 'win32' && file.charAt(0) !== '/') file = '/' + file;
      try { fs.writeFileSync(file, text, 'utf8'); cb({ ok: true, msg: 'Đã xuất ' + path.basename(file) }); }
      catch (e) { cb({ ok: false, msg: 'Không ghi được: ' + e.message }); }
    },
    onTheme: function (fn) {
      var send = function () { try { fn(cs.getHostEnvironment().appSkinInfo.panelBackgroundColor.color); } catch (e) {} };
      send();
      cs.addEventListener(CSInterface.THEME_COLOR_CHANGED_EVENT, send);
    },
    writeStore: function (obj) {
      ensureDir(dataDir);
      try {   // app kia vừa ghi bản mới hơn: lấy số rev cao hơn để không lùi
        var disk = JSON.parse(fs.readFileSync(STORE, 'utf8'));
        if (disk && disk.rev >= obj.rev) obj.rev = disk.rev + 1;
      } catch (e) {}
      var tmp = STORE + '.' + proc.pid + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(obj), 'utf8');
      fs.renameSync(tmp, STORE);
      lastWrittenRev = obj.rev;
    },
    backup: function (dir, keep, obj, cb) {
      try {
        var real = resolveBackupDir(dir);
        if (!real) { cb({ ok: false, msg: 'Chưa cắm ổ ' + String(dir).split(':')[0] }); return; }
        ensureDir(real);
        var d = new Date(), pad = function (n) { return ('0' + n).slice(-2); };
        var name = 'font-lab_' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.json';
        fs.writeFileSync(path.join(real, name), JSON.stringify(obj, null, 1), 'utf8');
        var olds = fs.readdirSync(real).filter(function (f) { return /^font-lab_\d{8}-\d{4}\.json$/.test(f); }).sort();
        while (olds.length > keep) fs.unlinkSync(path.join(real, olds.shift()));
        cb({ ok: true, msg: 'Đã sao lưu ' + name + ' sang ' + real });
      } catch (e) { cb({ ok: false, msg: 'Sao lưu lỗi: ' + e.message }); }
    },
    onStoreChanged: function (fn) {
      listeners.push(fn);
      if (listeners.length > 1) return;
      ensureDir(dataDir);
      try {
        fs.watch(dataDir, function (ev, file) {
          if (file !== 'font-lab.json') return;
          clearTimeout(watchT);
          watchT = setTimeout(function () {
            var obj = Host.readStore();
            if (!obj || obj.rev === lastWrittenRev) return;      // chính mình vừa ghi
            lastWrittenRev = obj.rev;
            listeners.forEach(function (f) { f(obj, obj.by === 'chu' && isAI ? 'card Chữ' : isAI ? 'Photoshop (SF)' : 'Illustrator (SV)', 'đã cập nhật nhãn'); });
          }, 150);
        });
      } catch (e) { console.warn('Font Lab: không theo dõi được file chung', e); }
    }
  };
  global.FontHost = Host;
})(window);
