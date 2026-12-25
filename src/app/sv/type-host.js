// Cầu nối của card Chữ. Demo đặt sẵn window.TypeHost; trong Illustrator thì gọi jsx/type-engine.jsx qua Bridge.
(function (global) {
  'use strict';
  if (global.TypeHost) return;
  var req = null; try { req = global.require || (global.parent && global.parent.require); } catch (e) { req = null; }
  var B = global.Bridge, real = !!(B && B.available && B.typeRead), changed = null;
  function off() { return Promise.resolve({ ok: false, code: 'offline', count: 0, kind: 'none', text: '', at: null }); }
  // Áp xong thì cho card đọc lại chữ
  function then(p) { return p.then(function (r) { if (r && r.ok && changed) changed(); return r; }); }

  // Vài trăm font có tên trong Illustrator khác tên trong chỉ mục của Font Lab: nối nhau bằng họ + kiểu
  var byPs = {}, byKey = {};
  function key(f, s) { return (f + '|' + s).toLowerCase().replace(/[\s\-_]+/g, ''); }
  function learn(list) { byPs = {}; byKey = {}; list.forEach(function (f) { byPs[f.ps] = f; byKey[key(f.fam, f.sty)] = f; }); return list; }
  function fromAi(r) { var a = r && r.at, f; if (a && a.ps && !byPs[a.ps] && (f = byKey[key(a.fam, a.sty)])) a.ps = f.ps; return r; }
  function toAi(p) { var o = {}, f = byPs[p.ps]; Object.keys(p).forEach(function (k) { o[k] = p[k]; }); if (f) { o.fam = f.fam; o.sty = f.sty; } return o; }
  // Chỗ cần đổi sang biến thể: [vị trí, số ký tự]
  function spots(text, j) {
    var out = [], m, i;
    if (j.match) { var re = new RegExp(j.match, 'gi'); while ((m = re.exec(text))) out.push([m.index + m[1].length, m[2].length]); }
    else for (i = text.indexOf(j.text); i >= 0; i = text.indexOf(j.text, i + j.text.length)) out.push([i, j.text.length]);
    return out;
  }
  function insert(j) {
    if (!j.tag) return B.typeInsert({ text: j.text });
    return B.typeText().then(function (r) {
      if (!r.ok) return r;
      var hits = []; if (r.kind !== 'caret' || j.match) r.texts.forEach(function (t, i) { var at = spots(t, j); if (at.length) hits.push({ i: i, text: t, at: at }); });
      if (hits.length) return B.typeVariant({ tag: j.tag, hits: hits });
      return j.match ? { ok: false, code: 'nohit' } : B.typeInsert({ text: j.text, tag: j.tag });
    });
  }
  // Kho sao và nhãn của Font Lab: %APPDATA%\SCCTLM\font-lab.json, SF cũng đọc file này
  var store = (function () {
    var fs, path, proc, dir, file, last = 0, timer = null;
    try {
      fs = req('fs'); path = req('path'); proc = global.process || global.parent.process;
      dir = proc.platform === 'win32' ? path.join(proc.env.APPDATA, 'SCCTLM') : path.join(req('os').homedir(), 'Library', 'Application Support', 'SCCTLM');
      file = path.join(dir, 'font-lab.json');
    } catch (e) { fs = null; }
    function read() { if (!fs || !fs.existsSync(file)) return null; return JSON.parse(fs.readFileSync(file, 'utf8')); }
    return {
      read: read,
      write: function (o) {
        if (!fs) throw new Error('Không ghi được kho nhãn');
        fs.mkdirSync(dir, { recursive: true });
        var tmp = file + '.chu' + proc.pid + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(o), 'utf8'); fs.renameSync(tmp, file); last = o.rev;
      },
      on: function (fn) {
        if (!fs) return;
        try { fs.mkdirSync(dir, { recursive: true }); fs.watch(dir, function (ev, f) { if (f !== 'font-lab.json') return; clearTimeout(timer); timer = setTimeout(function () { var o = null; try { o = read(); } catch (e) { return; } if (o && o.rev !== last) { last = o.rev; fn(); } }, 150); }); } catch (e) { /* không theo dõi được: vẫn đọc lại mỗi lần sửa */ }
      }
    };
  }());
  // Font có kiểu chữ riêng (nét bay, kiểu khác, set...). Chỉ đọc danh sách tính năng trong bảng GSUB, vài trăm byte mỗi font.
  // Nhớ vào %APPDATA%\SCCTLM\type-styled.json theo đường dẫn và ngày sửa, lần sau chỉ đọc font mới.
  function hasStyle(fs, face) { // true / false, báo lỗi khi không đọc được
    return new Promise(function (ok, no) {
      fs.open(face.p, 'r', function (e, fd) {
        if (e) { no(e); return; }
        function end(err, v) { fs.close(fd, function () { if (err) no(err); else ok(v); }); }
        function get(pos, len, fn) {
          fs.read(fd, new global.Uint8Array(len), 0, len, pos, function (er, n, b) {
            if (er) { end(er); return; }
            try { fn(new DataView(b.buffer, b.byteOffset, n), n); } catch (x) { end(x); }
          });
        }
        function tag(d, o) { return String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3)); }
        function font(at) {
          get(at, 12, function (d) {
            get(at + 12, 16 * d.getUint16(4), function (t, n) {
              var i, g = 0; for (i = 0; i + 16 <= n; i += 16) if (tag(t, i) === 'GSUB') g = t.getUint32(i + 8);
              if (!g) { end(null, false); return; }
              get(g, 10, function (h) {
                var list = g + h.getUint16(6);
                get(list, 2, function (c) {
                  if (!c.getUint16(0)) { end(null, false); return; }
                  get(list + 2, 6 * c.getUint16(0), function (r, m) { var k, hit = false; for (k = 0; k + 6 <= m; k += 6) if (/^(swsh|salt|titl|dlig|ss(0[1-9]|1\d|20))$/.test(tag(r, k))) hit = true; end(null, hit); });
                });
              });
            });
          });
        }
        get(0, 16, function (d) {
          if (tag(d, 0) !== 'ttcf') { font(0); return; }
          get(12 + 4 * (face.i || 0), 4, function (o) { font(o.getUint32(0)); });
        });
      });
    });
  }
  function scanStyled() {
    if (!req) return Promise.resolve(null);
    var fs = req('fs'), path = req('path'), env = (global.process || global.parent.process).env, file = path.join(env.APPDATA || '', 'SCCTLM', 'type-styled.json');
    var list = Object.keys(byPs).map(function (k) { return byPs[k]; }), old = {}, now = {}, out = {}, next = 0, fresh = 0;
    function id(f) { return f.p + '|' + (f.i || 0); }
    return new Promise(function (ok) {
      fs.readFile(file, 'utf8', function (e, s) {
        try { var o = e ? null : JSON.parse(s); if (o && o.v === 1) old = o.by; } catch (x) { old = {}; } // file hỏng: quét lại
        var run = 8;
        function step() {
          var f, k, was;
          while (next < list.length) {
            f = list[next++]; k = id(f); was = old[k];
            if (!f.p) continue;
            if (was && was[0] === f.m) { now[k] = was; if (was[1]) out[f.ps] = 1; continue; }
            read(f, k); return;
          }
          if (--run) return;
          if (!fresh) { ok(out); return; }
          var tmp = file + '.' + (global.process || global.parent.process).pid + '.tmp';
          fs.writeFile(tmp, JSON.stringify({ v: 1, by: now }), 'utf8', function (er) { if (er) ok(out); else fs.rename(tmp, file, function () { ok(out); }); }); // không ghi được thì vẫn dùng kết quả
        }
        function read(f, k) { hasStyle(fs, f).then(function (v) { fresh++; now[k] = [f.m, v ? 1 : 0]; if (v) out[f.ps] = 1; }, function () { /* font đã gỡ hoặc hỏng: bỏ qua, lần sau thử lại */ }).then(step); }
        for (var i = 0; i < 8; i++) step();
      });
    });
  }
  global.TypeHost = {
    store: store,
    demo: false,
    fonts: function () {
      return new Promise(function (ok, no) {
        if (!req) { no(new Error('Không đọc được danh sách font')); return; }
        var fs = req('fs'), path = req('path'), env = (global.process || global.parent.process).env;
        fs.readFile(path.join(env.APPDATA || '', 'SCCTLM', 'font-index.json'), 'utf8', function (e, s) { if (e) no(new Error('Mở Font Lab một lần để lập danh sách font')); else { try { ok(learn(JSON.parse(s).fonts)); } catch (x) { no(x); } } });
      });
    },
    file: function (face) {
      return new Promise(function (ok, no) {
        if (!req || !face.p) { no(new Error('Không có đường dẫn font')); return; }
        req('fs').readFile(face.p, function (e, b) { if (e) no(e); else ok(new Uint8Array(b).buffer); });
      });
    },
    styled: scanStyled,
    read: real ? function () { return B.typeRead().then(fromAi); } : off,
    apply: real ? function (p) { return then(B.typeApply(toAi(p))); } : off,
    insert: real ? function (j) { return then(insert(j)); } : off,
    outline: real ? function (j) {
      return global.TypeHost.file(byPs[j.ps] || {}).then(function (b) {
        var o = global.TypeOutline.glyph(b, byPs[j.ps].i, j.g);
        return o.c.length ? then(B.typeOutline(o)) : { ok: false, error: 'Glyph này không có nét.' };
      });
    } : off,
    para: real ? function (j) { return then(B.typePara(j)); } : off,
    bullet: real ? { capture: B.typeBulletCapture, set: function (j) { return then(B.typeBulletSet(j)); }, off: function () { return then(B.typeBulletOff()); } } : null,
    wrap: real ? { read: B.typeWrapRead, keep: function (j) { return then(B.typeWrapKeep(j)); }, lines: function (j) { return then(B.typeWrapLines(j)); } } : null,
    snap: real ? function (j) { return B.typeSnap(j || {}); } : off,
    envelope: real ? function (j) { return then(B.typeEnvelope(j)); } : off,
    alignInk: real ? function (d) { return then(B.typeAlignInk({ d: d })); } : off,
    // Illustrator không báo khi đổi vùng chọn: đọc lại lúc chuột vào card hoặc quay lại panel, không hỏi liên tục
    onChange: function (fn) {
      changed = fn; if (!real) return;
      var doc = global.document, wake = function () { if (!doc.hidden) fn(); };
      Array.prototype.forEach.call(doc.querySelectorAll('.tp-card'), function (c) { c.addEventListener('mouseenter', wake); }); global.addEventListener('focus', wake); doc.addEventListener('visibilitychange', wake);
    }
  };
}(window));
