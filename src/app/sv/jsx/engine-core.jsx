// Phần dùng chung: gọi Action Manager, vùng chọn, một bước Undo, thẻ thông số trên layer.

function sxS(s) { return stringIDToTypeID(s); }
function sxName(id) { var s = ""; try { s = typeIDToStringID(id); } catch (e) {} return s; }
function sxErr(e) { return e && e.message ? String(e.message).replace(/[\r\n]+[\s\S]*$/, "") : String(e); }
function sxOut(o) { return JSON.stringify(o); }
function sxJob(j) { return typeof j === "string" ? JSON.parse(j || "{}") : (j || {}); }
function sxHas(o, k) { return o !== null && o !== undefined && Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined; }
function sxRound(v) { return Math.round(v * 1000) / 1000; }
function sxHasDoc() { try { return app.documents.length > 0; } catch (e) { return false; } }
function sxIn(l, v) { for (var i = 0; i < l.length; i++) if (l[i] === v) return true; return false; }

/* ---------- Action Manager ---------- */
function sxLayerRef(id) {
  var r = new ActionReference();
  if (id === undefined || id === null) r.putEnumerated(sxS("layer"), sxS("ordinal"), sxS("targetEnum")); else r.putIdentifier(sxS("layer"), id);
  return r;
}
function sxLayer(id) { return executeActionGet(sxLayerRef(id)); }
// Chỉ đọc một thuộc tính: nhanh hơn đọc cả layer
function sxProp(id, key) {
  var r = new ActionReference(), d; r.putProperty(sxS("property"), sxS(key)); r.putIdentifier(sxS("layer"), id);
  d = executeActionGet(r); return d.hasKey(sxS(key)) ? d : null;
}
function sxDocProp(key) {
  var r = new ActionReference(), d; r.putProperty(sxS("property"), sxS(key)); r.putEnumerated(sxS("document"), sxS("ordinal"), sxS("targetEnum"));
  d = executeActionGet(r); return d.hasKey(sxS(key)) ? d : null;
}
function sxRun(name, d) { return executeAction(sxS(name), d, DialogModes.NO); }
function sxClone(d) { var w = new ActionDescriptor(); w.putObject(sxS("object"), sxS("object"), d); return w.getObjectValue(sxS("object")); }

/* ---------- Layer ---------- */
function sxSelect(ids) {
  for (var i = 0; i < ids.length; i++) {
    var d = new ActionDescriptor(); d.putReference(sxS("null"), sxLayerRef(ids[i]));
    if (i) d.putEnumerated(sxS("selectionModifier"), sxS("selectionModifierType"), sxS("addToSelection"));
    d.putBoolean(sxS("makeVisible"), false); sxRun("select", d);
  }
}
function sxReselect(ids) { for (var i = 0; i < ids.length; i++) { try { if (!i) { sxSelect([ids[0]]); continue; } var d = new ActionDescriptor(); d.putReference(sxS("null"), sxLayerRef(ids[i])); d.putEnumerated(sxS("selectionModifier"), sxS("selectionModifierType"), sxS("addToSelection")); d.putBoolean(sxS("makeVisible"), false); sxRun("select", d); } catch (e) {} } }
function sxActiveId() { return sxLayer().getInteger(sxS("layerID")); }
// Layer đang chọn, trên cùng đứng đầu
function sxSelected() {
  var out = [], d = null, l, i;
  try { d = sxDocProp("targetLayersIDs"); } catch (e) {}
  if (d) { l = d.getList(sxS("targetLayersIDs")); for (i = l.count - 1; i >= 0; i--) out.push(l.getReference(i).getIdentifier()); }
  return out;
}
function sxKind(id) { try { return sxProp(id, "layerKind").getInteger(sxS("layerKind")); } catch (e) { return -1; } } // 3 chữ, 4 vector, 5 smart object, 7 nhóm
function sxSection(id) { try { return sxName(sxProp(id, "layerSection").getEnumerationValue(sxS("layerSection"))); } catch (e) { return ""; } }
function sxIndex(id) { var n = sxProp(id, "itemIndex").getInteger(sxS("itemIndex")); return n; }
function sxLocked(id, move) {
  try {
    if (sxProp(id, "background").getBoolean(sxS("background"))) return true;
    var l = sxProp(id, "layerLocking").getObjectValue(sxS("layerLocking")), k = move ? ["protectAll", "protectPosition"] : ["protectAll"], i;
    for (i = 0; i < k.length; i++) if (l.hasKey(sxS(k[i])) && l.getBoolean(sxS(k[i]))) return true;
  } catch (e) {}
  return false;
}
// Mọi layer từ trên xuống: [{ id, sec, kind, group: [id các nhóm chứa nó] }]. itemIndex tính cả Background là 1.
function sxAll() {
  var out = [], n = sxDocProp("numberOfLayers").getInteger(sxS("numberOfLayers")), back = 0, i, r, id, sec, open = [];
  try { if (app.activeDocument.backgroundLayer) back = 1; } catch (e) {}
  for (i = n; i >= (back ? 0 : 1); i--) {
    try { r = new ActionReference(); r.putProperty(sxS("property"), sxS("layerID")); r.putIndex(sxS("layer"), i); id = executeActionGet(r).getInteger(sxS("layerID")); } catch (e1) { continue; }
    sec = sxSection(id);
    if (sec === "layerSectionEnd") { open.pop(); continue; }
    out.push({ id: id, sec: sec, kind: sec === "layerSectionStart" ? 7 : sxKind(id), group: open.slice() });
    if (sec === "layerSectionStart") open.push(id);
  }
  return out;
}
// Layer đang chọn, nhóm thì lấy các layer bên trong. kinds: loại cần lấy, null là mọi loại
function sxDeep(kinds) {
  var sel = sxSelected(), out = [], deep = false, all, i, j, hit;
  for (i = 0; i < sel.length; i++) if (sxSection(sel[i]) === "layerSectionStart") deep = true;
  if (!deep) { for (i = 0; i < sel.length; i++) if (!kinds || sxIn(kinds, sxKind(sel[i]))) out.push(sel[i]); return out; }
  all = sxAll();
  for (i = 0; i < all.length; i++) {
    if (all[i].kind === 7) continue;
    hit = sxIn(sel, all[i].id); for (j = 0; j < all[i].group.length && !hit; j++) hit = sxIn(sel, all[i].group[j]);
    if (hit && (!kinds || sxIn(kinds, all[i].kind))) out.push(all[i].id);
  }
  return out;
}
// Khung bao không tính layer style, theo px: [trái, trên, phải, dưới]. Layer trống thì null
function sxBox(id) {
  var d = null, k = "boundsNoEffects", b, o;
  try { d = sxProp(id, k); } catch (e) {} if (!d) { k = "bounds"; d = sxProp(id, k); }
  b = d.getObjectValue(sxS(k)); o = [b.getUnitDoubleValue(sxS("left")), b.getUnitDoubleValue(sxS("top")), b.getUnitDoubleValue(sxS("right")), b.getUnitDoubleValue(sxS("bottom"))];
  return o[2] > o[0] && o[3] > o[1] ? o : null;
}
function sxMove(id, dx, dy) {
  sxSelect([id]);
  var d = new ActionDescriptor(), o = new ActionDescriptor(); d.putReference(sxS("null"), sxLayerRef());
  o.putUnitDouble(sxS("horizontal"), sxS("pixelsUnit"), dx); o.putUnitDouble(sxS("vertical"), sxS("pixelsUnit"), dy); d.putObject(sxS("to"), sxS("offset"), o); sxRun("move", d);
}
// Phóng layer đang chọn quanh tâm, k theo %
function sxScale(k) {
  var d = new ActionDescriptor(), o = new ActionDescriptor(); d.putReference(sxS("null"), sxLayerRef()); d.putEnumerated(sxS("freeTransformCenterState"), sxS("quadCenterState"), sxS("QCSAverage"));
  o.putUnitDouble(sxS("horizontal"), sxS("pixelsUnit"), 0); o.putUnitDouble(sxS("vertical"), sxS("pixelsUnit"), 0); d.putObject(sxS("offset"), sxS("offset"), o);
  d.putUnitDouble(sxS("width"), sxS("percentUnit"), k); d.putUnitDouble(sxS("height"), sxS("percentUnit"), k); d.putBoolean(sxS("linked"), true); sxRun("transform", d);
}
// Nhân bản layer, trả id bản mới (đang được chọn)
function sxDup(id) { sxSelect([id]); var d = new ActionDescriptor(); d.putReference(sxS("null"), sxLayerRef()); sxRun("duplicate", d); return sxActiveId(); }
function sxRemove(id) { var d = new ActionDescriptor(); d.putReference(sxS("null"), sxLayerRef(id)); sxRun("delete", d); }
function sxRename(name) { var d = new ActionDescriptor(), n = new ActionDescriptor(); d.putReference(sxS("null"), sxLayerRef()); n.putString(sxS("name"), name); d.putObject(sxS("to"), sxS("layer"), n); sxRun("set", d); }
// Gom các layer vào một nhóm mới, trả id nhóm (đang được chọn)
function sxGroup(ids, name) {
  sxSelect(ids); var d = new ActionDescriptor(), r = new ActionReference(); r.putClass(sxS("layerSection")); d.putReference(sxS("null"), r); d.putReference(sxS("from"), sxLayerRef()); sxRun("make", d);
  sxRename(name); return sxActiveId();
}
// Khung giấy để canh: artboard chứa layer, không có artboard thì cả canvas
function sxSheet(id) {
  var doc = app.activeDocument, all, i, j, me = null, a, r;
  try {
    if (sxDocProp("artboards").getObjectValue(sxS("artboards")).getList(sxS("list")).count) {
      if (id === undefined) id = sxSelected()[0]; all = sxAll(); for (i = 0; i < all.length; i++) if (all[i].id === id) me = all[i];
      if (me) for (a = me.group.concat([me.id]), j = 0; j < a.length; j++) {
        if (!sxProp(a[j], "artboardEnabled") || !sxProp(a[j], "artboardEnabled").getBoolean(sxS("artboardEnabled"))) continue;
        r = sxProp(a[j], "artboard").getObjectValue(sxS("artboard")).getObjectValue(sxS("artboardRect"));
        return [r.getDouble(sxS("left")), r.getDouble(sxS("top")), r.getDouble(sxS("right")), r.getDouble(sxS("bottom"))];
      }
    }
  } catch (e) {}
  return [0, 0, doc.width.as("px"), doc.height.as("px")];
}

/* ---------- Thẻ thông số: chuỗi JSON lưu trong layer, đi theo file PSD ---------- */
var SX_TAG = "scctlm";
function sxTag(id) {
  try { var g = sxProp(id, "generatorSettings").getObjectValue(sxS("generatorSettings")); return JSON.parse(g.getObjectValue(sxS(SX_TAG)).getString(sxS("json"))); } catch (e) { return null; }
}
function sxSetTag(id, o) {
  var r = new ActionReference(), d = new ActionDescriptor(), v = new ActionDescriptor();
  r.putProperty(sxS("property"), sxS("generatorSettings")); r.putIdentifier(sxS("layer"), id); d.putReference(sxS("null"), r);
  v.putString(sxS("json"), JSON.stringify(o)); d.putObject(sxS("to"), sxS("null"), v); d.putString(sxS("property"), SX_TAG); sxRun("set", d);
}

/* ---------- Màu ---------- */
function sxHex(hex) { var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || "")); return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [0, 0, 0]; }
// c: "rgb:…", "cmyk:…", "gray:…" → [desc, tên lớp]
function sxColorIn(s) {
  var p = String(s).indexOf(":"), k = String(s).slice(0, p), v = String(s).slice(p + 1).split(","), d = new ActionDescriptor(), n, i;
  n = { rgb: ["red", "grain", "blue"], cmyk: ["cyan", "magenta", "yellowColor", "black"], gray: ["gray"] }[k]; if (!n) return null;
  for (i = 0; i < n.length; i++) d.putDouble(sxS(n[i]), Number(v[i])); return [d, { rgb: "RGBColor", cmyk: "CMYKColorClass", gray: "grayscale" }[k]];
}
function sxColorOut(d) {
  function g(l) { var o = [], i; for (i = 0; i < l.length; i++) o.push(sxRound(d.getDouble(sxS(l[i])))); return o.join(","); }
  try {
    if (d.hasKey(sxS("red"))) return "rgb:" + g(["red", "grain", "blue"]);
    if (d.hasKey(sxS("cyan"))) return "cmyk:" + g(["cyan", "magenta", "yellowColor", "black"]);
    if (d.hasKey(sxS("gray"))) return "gray:" + g(["gray"]);
  } catch (e) {}
  return null;
}
function sxToRgb(s) {
  var c = sxColorIn(s), v = String(s).slice(String(s).indexOf(":") + 1).split(","), x; if (!c) return [0, 0, 0];
  if (c[1] === "RGBColor") return [Number(v[0]), Number(v[1]), Number(v[2])];
  x = new SolidColor(); if (c[1] === "grayscale") x.gray.gray = Number(v[0]); else { x.cmyk.cyan = Number(v[0]); x.cmyk.magenta = Number(v[1]); x.cmyk.yellow = Number(v[2]); x.cmyk.black = Number(v[3]); }
  return [x.rgb.red, x.rgb.green, x.rgb.blue];
}
// Màu đậm trong file CMYK: chỉ dùng kênh K để in không bị lem
function sxInk(hex) {
  var c = sxHex(hex), cmyk = false, r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, k; try { cmyk = app.activeDocument.mode === DocumentMode.CMYK; } catch (e) {}
  if (!cmyk) return "rgb:" + c.join(","); k = 1 - Math.max(r, g, b);
  if ((c[0] < 48 && c[1] < 48 && c[2] < 48) || k >= 1) return "cmyk:0,0,0,100";
  return "cmyk:" + [Math.round((1 - r - k) / (1 - k) * 100), Math.round((1 - g - k) / (1 - k) * 100), Math.round((1 - b - k) / (1 - k) * 100), Math.round(k * 100)].join(",");
}

/* ---------- Một lệnh = một bước Undo ---------- */
// fn(job) trả kết quả. Lỗi giữa chừng thì trả file về như trước khi bấm.
function sxStep(label, fn, job) {
  var doc = app.activeDocument, was = null, dlg = app.displayDialogs, box = { fn: fn, job: job, res: null, err: null };
  try { was = doc.activeHistoryState; } catch (e) {}
  app.displayDialogs = DialogModes.NO; $.global.__sxStep = box;
  try { doc.suspendHistory(label, "sxStepRun()"); } catch (e1) { if (!box.err && !box.res) box.err = e1; }
  app.displayDialogs = dlg; $.global.__sxStep = null;
  if ((box.err || (box.res && box.res.undo)) && was) { try { doc.activeHistoryState = was; } catch (e2) {} }
  if (box.err) throw box.err;
  if (box.res) delete box.res.undo;
  return box.res;
}
function sxStepRun() { var b = $.global.__sxStep; try { b.res = b.fn(b.job); } catch (e) { b.err = e; } }
