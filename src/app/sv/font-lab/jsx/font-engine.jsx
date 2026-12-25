// SCCTLM Font Lab engine: một file cho cả Illustrator (SV) và Photoshop (SF). ExtendScript ES3.
// Mỗi hàm public nhận chuỗi JSON và trả về chuỗi JSON { ok, ... }. Không bao giờ hiện alert.
// SV: thêm  #include "font-engine.jsx"  vào jsx/engine.jsx (đã có json2).
// SF: thả file này + json2.jsx vào jsx/ (loader.jsx tự nạp mọi *.jsx).
#include "json2.jsx"

// ================= chung =================
function flHost() {
  var n = "";
  try { n = String(app.name); } catch (e) {}
  if (/illustrator/i.test(n)) return "AI";
  if (/photoshop/i.test(n)) return "PS";
  return "?";
}
function flErr(e) { return e && e.message ? e.message : String(e); }
function flOut(o) { return JSON.stringify(o); }
function flJob(j) { return typeof j === "string" ? JSON.parse(j || "{}") : (j || {}); }
function flHasDoc() { try { return app.documents.length > 0; } catch (e) { return false; } }

// Bảng font đã cài: { psName: [family, style] }. Đọc 1 lần (app.textFonts chậm khi có hàng nghìn font).
function flInstalled(force) {
  var g = $.global;
  if (!force && g.__flInstalled) return g.__flInstalled;
  var h = flHost(), src = h === "AI" ? app.textFonts : app.fonts, map = {}, list = [], i, f, ps;
  for (i = 0; i < src.length; i++) {
    try {
      f = src[i];
      ps = h === "AI" ? f.name : f.postScriptName;
      map[ps] = [f.family, f.style];
      list.push([ps, f.family, f.style]);
    } catch (e) {}
  }
  g.__flInstalled = map;
  g.__flInstalledList = list;
  return map;
}

// Tìm 1 font theo tên PostScript: vài ms, không phải đọc cả danh sách (3-5 giây với 7.800 font).
// Không thấy mà có fam + sty thì mới đọc danh sách (1 lần mỗi phiên) để dò theo họ + kiểu.
// Trả về { ps, family, style, font } hoặc null.
function flByName(ps) {
  var h = flHost(), f;
  try { f = (h === "AI" ? app.textFonts : app.fonts).getByName(ps); } catch (e) { return null; }
  if (!f) return null;
  return { ps: h === "AI" ? f.name : f.postScriptName, family: f.family, style: f.style, font: f };
}
function flKey(s) { return String(s || "").toLowerCase().replace(/[\s\-_]+/g, ""); }
function flFind(ps, fam, sty) {
  var r = flByName(ps), k, list, i;
  if (!r && / /.test(ps)) r = flByName(String(ps).replace(/ /g, "-"));
  if (r || !fam) return r;
  k = flKey(fam + sty);
  flInstalled(!$.global.__flInstalledList);
  list = $.global.__flInstalledList;
  for (i = 0; i < list.length; i++) if (flKey(list[i][1] + list[i][2]) === k) return flByName(list[i][0]);
  return null;
}

// Danh sách font: { ok, host, fonts: [[psName, family, style], ...] }
function fontLabList(jobJson) {
  try {
    var job = flJob(jobJson);
    flInstalled(!!job.refresh || !$.global.__flInstalledList);
    return flOut({ ok: true, host: flHost(), count: $.global.__flInstalledList.length, fonts: $.global.__flInstalledList });
  } catch (e) { return flOut({ ok: false, error: flErr(e) }); }
}

// Gom kết quả "font trong tài liệu": map[name] = { name, family, style, count, missing }
function flTally(map, ps) {
  var r = map[ps];
  if (!r) {
    var inf = flByName(ps);
    r = map[ps] = { name: ps, family: inf ? inf.family : "", style: inf ? inf.style : "", count: 0, missing: !inf };
  }
  r.count++;
}
function flSorted(map) {
  var out = [], k;
  for (k in map) if (map.hasOwnProperty(k)) out.push(map[k]);
  out.sort(function (a, b) { return b.count - a.count || (a.name < b.name ? -1 : 1); });
  return out;
}

// ================= Illustrator =================
function flAiEditable(tf) {
  try {
    if (tf.locked || tf.hidden) return false;
    var p = tf.layer;
    while (p) {
      if (p.locked || !p.visible) return false;
      p = p.parent && p.parent.typename === "Layer" ? p.parent : null;
    }
  } catch (e) { return false; }
  return true;
}
function flAiCollect(items, out) {
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    try {
      if (it.typename === "TextFrame") { if (flAiEditable(it)) out.frames.push(it); else out.skipped++; }
      else if (it.typename === "GroupItem") flAiCollect(it.pageItems, out);
    } catch (e) {}
  }
}
// Vùng chọn: chữ đang bôi đen (TextRange) hoặc các khung chữ (kể cả trong group)
function flAiTargets(doc) {
  var sel = doc.selection, out = { ranges: [], frames: [], skipped: 0 };
  if (!sel) return out;
  if (sel.typename === "TextRange") { out.ranges.push(sel); return out; }
  flAiCollect(sel, out);
  return out;
}
// Tên PostScript của các đoạn chữ (text run) trong 1 khung, không trùng
function flAiFrameFonts(tf) {
  var runs, seen = {}, out = [], i, n;
  try { runs = tf.textRanges; } catch (e) { runs = null; }
  if (!runs || !runs.length) runs = [tf.textRange];
  for (i = 0; i < runs.length && i < 500; i++) {
    try {
      n = runs[i].characterAttributes.textFont.name;
      if (!seen[n]) { seen[n] = 1; out.push(n); }
    } catch (e) {}
  }
  return out;
}

// ================= Photoshop (Action Manager: chạy được từ CC 2014) =================
function flS(s) { return stringIDToTypeID(s); }
function flC(c) { return charIDToTypeID(c); }
function flPsTargetIds() {
  var ids = [], i;
  try {
    var ref = new ActionReference();
    ref.putProperty(flC("Prpr"), flS("targetLayersIDs"));
    ref.putEnumerated(flC("Dcmn"), flC("Ordn"), flC("Trgt"));
    var d = executeActionGet(ref);
    if (d.hasKey(flS("targetLayersIDs"))) {
      var L = d.getList(flS("targetLayersIDs"));
      for (i = 0; i < L.count; i++) ids.push(L.getReference(i).getIdentifier());
    }
  } catch (e) {}
  if (!ids.length) {
    try {
      var r2 = new ActionReference();
      r2.putEnumerated(flC("Lyr "), flC("Ordn"), flC("Trgt"));
      ids.push(executeActionGet(r2).getInteger(flS("layerID")));
    } catch (e2) {}
  }
  return ids;
}
function flPsSelect(id, add) {
  var d = new ActionDescriptor(), r = new ActionReference();
  r.putIdentifier(flC("Lyr "), id);
  d.putReference(flC("null"), r);
  if (add) d.putEnumerated(flS("selectionModifier"), flS("selectionModifierType"), flS("addToSelection"));
  d.putBoolean(flC("MkVs"), false);
  executeAction(flC("slct"), d, DialogModes.NO);
}
function flPsReselect(ids) {
  for (var i = 0; i < ids.length; i++) { try { flPsSelect(ids[i], i > 0); } catch (e) {} }
}
// Mọi layer chữ: [{ id, name, fonts: [psName...], locked }]
function flPsTextLayers() {
  var out = [], ref = new ActionReference();
  ref.putProperty(flC("Prpr"), flC("NmbL"));
  ref.putEnumerated(flC("Dcmn"), flC("Ordn"), flC("Trgt"));
  var n = executeActionGet(ref).getInteger(flC("NmbL")), start = 1, i, j;
  try { if (app.activeDocument.backgroundLayer) start = 0; } catch (e) {}
  for (i = start; i <= n; i++) {
    try {
      var r = new ActionReference();
      r.putIndex(flC("Lyr "), i);
      var d = executeActionGet(r);
      if (!d.hasKey(flS("textKey"))) continue;
      var item = { id: d.getInteger(flS("layerID")), name: d.getString(flC("Nm  ")), fonts: [], locked: false }, seen = {};
      if (d.hasKey(flS("layerLocking"))) {
        var lk = d.getObjectValue(flS("layerLocking"));
        item.locked = lk.hasKey(flS("protectAll")) && lk.getBoolean(flS("protectAll"));
      }
      var tk = d.getObjectValue(flS("textKey"));
      if (tk.hasKey(flS("textStyleRange"))) {
        var L = tk.getList(flS("textStyleRange"));
        for (j = 0; j < L.count; j++) {
          var st = L.getObjectValue(j).getObjectValue(flS("textStyle"));
          if (st.hasKey(flS("fontPostScriptName"))) {
            var ps = st.getString(flS("fontPostScriptName"));
            if (!seen[ps]) { seen[ps] = 1; item.fonts.push(ps); }
          }
        }
      }
      out.push(item);
    } catch (e) {}
  }
  return out;
}
function flHas(arr, v) { for (var i = 0; i < arr.length; i++) if (arr[i] === v) return true; return false; }
// Chạy fn trong 1 bước Undo của Photoshop
function flPsHistory(label, fnName, job) {
  $.global.__flJobPS = job; $.global.__flResPS = null;
  app.activeDocument.suspendHistory(label, fnName + "()");
  return $.global.__flResPS;
}

// Illustrator bỏ qua lệnh nào đưa cả khung chữ về đúng mặc định (vd. trả về Myriad Pro). Bị kẹt thì nhích baseline 0,01 pt rồi đặt lại.
function flAiSetFont(rng, font) {
  var a = rng.characterAttributes, was; a.textFont = font;
  try {
    if (rng.characterAttributes.textFont.name === font.name) return;
    was = a.baselineShift; a.baselineShift = was + 0.01; a.textFont = font;
    if (rng.characterAttributes.textFont.name !== font.name) a.baselineShift = was;
  } catch (e) {}
}

// ================= Áp font vào vùng chọn =================
// job: { ps, fam?, sty? }  →  { ok, count, skipped } | { ok:false, code: nodoc|nosel|nofont }
function fontLabApply(jobJson) {
  try {
    var job = flJob(jobJson), h = flHost();
    if (!flHasDoc()) return flOut({ ok: false, code: "nodoc" });
    var hit = h === "?" ? null : flFind(job.ps, job.fam, job.sty);
    if (h !== "?" && !hit) return flOut({ ok: false, code: "nofont", name: job.ps });
    if (h === "AI") {
      var font = hit.font;
      var t = flAiTargets(app.activeDocument), n = 0, i;
      for (i = 0; i < t.ranges.length; i++) { flAiSetFont(t.ranges[i], font); n++; }
      for (i = 0; i < t.frames.length; i++) { flAiSetFont(t.frames[i].textRange, font); n++; }
      if (!n) return flOut({ ok: false, code: "nosel", skipped: t.skipped });
      return flOut({ ok: true, count: n, kind: t.ranges.length ? "range" : "frame", skipped: t.skipped });
    }
    if (h === "PS") {
      job.ps = hit.ps;
      return flOut(flPsHistory("Font Lab: \u00e1p font", "flPsApplyRun", job));
    }
    return flOut({ ok: false, code: "host" });
  } catch (e) { return flOut({ ok: false, error: flErr(e) }); }
}
function flPsApplyRun() {
  var job = $.global.__flJobPS, ids = flPsTargetIds(), layers = flPsTextLayers(), byId = {}, n = 0, skipped = 0, i;
  for (i = 0; i < layers.length; i++) byId[layers[i].id] = layers[i];
  for (i = 0; i < ids.length; i++) {
    var L = byId[ids[i]];
    if (!L || L.locked) { skipped++; continue; }
    flPsSelect(ids[i], false);
    app.activeDocument.activeLayer.textItem.font = job.ps;
    n++;
  }
  flPsReselect(ids);
  $.global.__flResPS = n ? { ok: true, count: n, kind: "layer", skipped: skipped } : { ok: false, code: "nosel", skipped: skipped };
}

// ================= Font trong tài liệu =================
// →  { ok, fonts: [{ name, family, style, count, missing }] }   (count = số khung chữ / layer chữ)
function fontLabDocFonts() {
  try {
    if (!flHasDoc()) return flOut({ ok: false, code: "nodoc", fonts: [] });
    var h = flHost(), map = {}, i, j, f;
    if (h === "AI") {
      var frames = app.activeDocument.textFrames;
      for (i = 0; i < frames.length; i++) {
        f = flAiFrameFonts(frames[i]);
        for (j = 0; j < f.length; j++) flTally(map, f[j]);
      }
    } else if (h === "PS") {
      var layers = flPsTextLayers();
      for (i = 0; i < layers.length; i++) for (j = 0; j < layers[i].fonts.length; j++) flTally(map, layers[i].fonts[j]);
    }
    return flOut({ ok: true, host: h, fonts: flSorted(map) });
  } catch (e) { return flOut({ ok: false, error: flErr(e), fonts: [] }); }
}

// ================= Thay font A → B trong cả tài liệu =================
// job: { from, to, fam?, sty? }  (fam + sty là của font mới)  →  { ok, count, skipped, mixed }
function fontLabReplace(jobJson) {
  try {
    var job = flJob(jobJson), h = flHost();
    if (!flHasDoc()) return flOut({ ok: false, code: "nodoc" });
    if (!job.from || !job.to || job.from === job.to) return flOut({ ok: false, code: "badjob" });
    var hit = h === "?" ? null : flFind(job.to, job.fam, job.sty);
    if (h !== "?" && !hit) return flOut({ ok: false, code: "nofont", name: job.to });
    if (h === "AI") {
      var font = hit.font;
      var frames = app.activeDocument.textFrames, n = 0, skipped = 0, i, k;
      for (i = 0; i < frames.length; i++) {
        var tf = frames[i];
        if (!flHas(flAiFrameFonts(tf), job.from)) continue;
        if (!flAiEditable(tf)) { skipped++; continue; }
        var runs = tf.textRanges;
        if (!runs || !runs.length) runs = [tf.textRange];
        for (k = 0; k < runs.length; k++) {
          try { if (runs[k].characterAttributes.textFont.name === job.from) flAiSetFont(runs[k], font); } catch (e) {}
        }
        n++;
      }
      return flOut({ ok: true, count: n, skipped: skipped, mixed: 0 });
    }
    if (h === "PS") {
      job.to = hit.ps;
      return flOut(flPsHistory("Font Lab: thay font", "flPsReplaceRun", job));
    }
    return flOut({ ok: false, code: "host" });
  } catch (e) { return flOut({ ok: false, error: flErr(e) }); }
}
function flPsReplaceRun() {
  var job = $.global.__flJobPS, keep = flPsTargetIds(), layers = flPsTextLayers(), n = 0, skipped = 0, mixed = 0, i;
  for (i = 0; i < layers.length; i++) {
    var L = layers[i];
    if (!flHas(L.fonts, job.from)) continue;
    if (L.locked) { skipped++; continue; }
    // textItem.font đổi cả layer: layer trộn nhiều font thì bỏ qua để không đổi nhầm phần khác
    if (L.fonts.length > 1) { mixed++; continue; }
    flPsSelect(L.id, false);
    app.activeDocument.activeLayer.textItem.font = job.to;
    n++;
  }
  flPsReselect(keep);
  $.global.__flResPS = { ok: true, count: n, skipped: skipped, mixed: mixed };
}

// ================= Chọn các đối tượng dùng 1 font =================
// job: { name }  →  { ok, count }
function fontLabSelectByFont(jobJson) {
  try {
    var job = flJob(jobJson), h = flHost(), n = 0, i;
    if (!flHasDoc()) return flOut({ ok: false, code: "nodoc" });
    if (h === "AI") {
      var doc = app.activeDocument, frames = doc.textFrames;
      doc.selection = null;
      for (i = 0; i < frames.length; i++) {
        if (flAiEditable(frames[i]) && flHas(flAiFrameFonts(frames[i]), job.name)) { frames[i].selected = true; n++; }
      }
    } else if (h === "PS") {
      var layers = flPsTextLayers();
      for (i = 0; i < layers.length; i++) if (flHas(layers[i].fonts, job.name)) { flPsSelect(layers[i].id, n > 0); n++; }
    }
    return flOut({ ok: true, count: n });
  } catch (e) { return flOut({ ok: false, error: flErr(e) }); }
}

// ================= Vùng chọn hiện tại (để panel báo "áp cho N…") =================
function fontLabSelectionInfo() {
  try {
    if (!flHasDoc()) return flOut({ ok: true, doc: false, count: 0 });
    var h = flHost();
    if (h === "AI") {
      var t = flAiTargets(app.activeDocument);
      return flOut({ ok: true, doc: true, count: t.ranges.length + t.frames.length, kind: t.ranges.length ? "range" : "frame", skipped: t.skipped });
    }
    if (h === "PS") {
      var ids = flPsTargetIds(), layers = flPsTextLayers(), byId = {}, n = 0, i;
      for (i = 0; i < layers.length; i++) byId[layers[i].id] = 1;
      for (i = 0; i < ids.length; i++) if (byId[ids[i]]) n++;
      return flOut({ ok: true, doc: true, count: n, kind: "layer" });
    }
    return flOut({ ok: false, code: "host" });
  } catch (e) { return flOut({ ok: false, error: flErr(e) }); }
}
