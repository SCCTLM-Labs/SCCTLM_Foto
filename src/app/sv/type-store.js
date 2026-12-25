// Sao và nhãn màu của font. Dùng chung kho với Font Lab (font-lab.json), nên gắn ở đâu cũng thấy ở cả hai.
// Cả họ: fonts[tên họ] = { fav, tags }. Một kiểu: faces[tên PostScript] = { fav, tags }.
(function (root) {
  'use strict';
  var PALETTE = ['#F0BB3B', '#DF654C', '#995AA1', '#7664AA', '#60B878', '#E0917D', '#5E8AEC', '#D386F3', '#BEED90', '#8A8A8A'];
  // Bốn nhãn có sẵn còn giữ màu mặc định cũ thì chuyển sang màu mới; màu tự chọn giữ nguyên
  var OLD_COLOR = { free: ['#F6A804', '#4FC6FD'], paid: ['#E02020', '#73BE93'], hand: ['#12A0C0', '#94C64D'], head: ['#9B6CF0', '#EBEE44'] };
  function recolor(o) { if (o && o.tags) o.tags.forEach(function (t) { var c = OLD_COLOR[t.id]; if (c && String(t.color).toUpperCase() === c[0]) t.color = c[1]; }); return o; }
  // Giống freshStore() của font-lab.js: ai mở trước thì tạo kho
  function fresh() {
    return { v: 1, rev: 0, tags: [{ id: 'free', name: 'Miễn phí', color: '#4FC6FD' }, { id: 'paid', name: 'Thương mại', color: '#73BE93' }, { id: 'hand', name: 'Viết tay', color: '#94C64D' }, { id: 'head', name: 'Tiêu đề', color: '#EBEE44' }],
      fonts: {}, smart: [], pins: [], known: null, settings: { backupDir: 'Documents:\\SCCTLM\\font-lab-backup', keep: 10, autoBackup: true, clickApply: true } };
  }
  // backend = { read(): kho hoặc null, write(kho), on(fn) }. read() báo lỗi khi file hỏng để không ghi đè lên nó.
  function create(backend) {
    var data = null, subs = [];
    function load() { data = recolor(backend.read()) || data || fresh(); return data; }
    try { load(); } catch (e) { data = fresh(); }
    function box(kind) { return kind === 'face' ? data.faces || {} : data.fonts; }
    function rec(kind, key) { return box(kind)[key] || { fav: false, tags: [] }; }
    function change(kind, key, fn) {
      load(); if (kind === 'face' && !data.faces) data.faces = {};
      var b = box(kind), r = b[key];
      if (!r) r = b[key] = kind === 'face' ? { fav: false, tags: [] } : { tags: [], fav: false, alias: '', used: 0, lastUsed: 0, firstSeen: 0 };
      fn(r); if (kind === 'face' && !r.fav && !r.tags.length) delete b[key];
      put();
    }
    function put() { data.rev = (data.rev || 0) + 1; data.by = 'chu'; backend.write(data); }
    var api = {
      PALETTE: PALETTE, rec: rec,
      tags: function () { return data.tags; },
      setFav: function (kind, key, on) { if (!!rec(kind, key).fav !== on) change(kind, key, function (r) { r.fav = on; }); },
      toggleTag: function (kind, key, id) { change(kind, key, function (r) { var i = r.tags.indexOf(id); if (i < 0) r.tags.push(id); else r.tags.splice(i, 1); }); },
      addTag: function (name, color) {
        name = String(name).trim().slice(0, 24); if (!name) return null; load();
        var t = data.tags.filter(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })[0];
        if (!t) { t = { id: 't' + Math.random().toString(36).slice(2, 8), name: name, color: color || PALETTE[data.tags.length % PALETTE.length] }; data.tags.push(t); put(); }
        return t;
      },
      saved: function (kind) { var b = box(kind); return Object.keys(b).filter(function (k) { return b[k].fav; }); },
      onChange: function (fn) { subs.push(fn); }
    };
    backend.on(function () { try { load(); } catch (e) { return; } subs.forEach(function (f) { f(); }); });
    return api;
  }
  var out = { create: create, fresh: fresh };
  if (typeof module !== 'undefined' && module.exports) module.exports = out;
  root.TypeStore = out;
}(typeof window !== 'undefined' ? window : this));
