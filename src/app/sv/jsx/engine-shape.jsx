// Căn chỉnh, QR Code, Super Icon. Hình tạo ra đều là shape layer (vector), sửa nét được.

/* ---------- Căn chỉnh ---------- */
// Khung bao của nhóm Photoshop tính sẵn. Toán dùng chung với SV, trục y của SV hướng lên nên đổi dấu.
function engineAlignObjects(jobJson) {
  try {
    if (!sxHasDoc()) return sxOut({ ok: false, error: "Ch\u01b0a m\u1edf t\u00e0i li\u1ec7u n\u00e0o" });
    var job = sxJob(jobJson), sel = sxSelected(), ids = [], rects = [], i, b, s, res, gap;
    if (!sel.length) return sxOut({ ok: false, error: "Ch\u1ecdn \u00edt nh\u1ea5t m\u1ed9t layer" });
    for (i = 0; i < sel.length; i++) { if (sxLocked(sel[i], true)) continue; b = sxBox(sel[i]); if (b) { ids.push(sel[i]); rects.push([b[0], -b[1], b[2], -b[3]]); } }
    if (!ids.length) return sxOut({ ok: false, error: "Layer \u0111ang kh\u00f3a ho\u1eb7c tr\u1ed1ng" });
    s = sxSheet(ids[0]); gap = job.spacingPt === undefined || job.spacingPt === null || job.spacingPt === "" ? null : Number(job.spacingPt) * app.activeDocument.resolution / 72;
    res = alignComputeDeltas(String(job.op || ""), rects, { alignTo: String(job.alignTo || "selection"), artboardRect: [s[0], -s[1], s[2], -s[3]], keyIndex: 0, spacingPt: gap });
    if (!res.ok) return sxOut({ ok: false, error: res.error });
    return sxOut(sxStep("C\u0103n ch\u1ec9nh", function () {
      var n = 0, dx, dy; // số px lẻ làm ảnh nhoè nên làm tròn
      for (i = 0; i < ids.length; i++) { dx = Math.round(res.deltas[i].dx); dy = -Math.round(res.deltas[i].dy); if (dx || dy) { sxMove(ids[i], dx, dy); n++; } }
      sxReselect(sel); return { ok: true, op: job.op, alignTo: job.alignTo || "selection", count: ids.length, moved: n };
    }));
  } catch (e) { return sxOut({ ok: false, error: sxErr(e) }); }
}

/* ---------- Nét vector ---------- */
// Một nét: { c: đóng, p: [[x, y, tay vào x, y, tay ra x, y, mượt]] }, theo px, gốc ở góc trên trái
function shPt(x, y) { var d = new ActionDescriptor(); d.putUnitDouble(sxS("horizontal"), sxS("pixelsUnit"), x); d.putUnitDouble(sxS("vertical"), sxS("pixelsUnit"), y); return d; }
function shPath(subs) { // các nét chồng nhau thì khoét lỗ, giống even-odd
  var o = new ActionDescriptor(), cs = new ActionList(), c = new ActionDescriptor(), sl = new ActionList(), i, j, s, pl, p, q;
  c.putEnumerated(sxS("shapeOperation"), sxS("shapeOperation"), sxS("xor"));
  for (i = 0; i < subs.length; i++) {
    s = new ActionDescriptor(); pl = new ActionList(); s.putBoolean(sxS("closedSubpath"), subs[i].c !== 0);
    for (j = 0; j < subs[i].p.length; j++) {
      q = subs[i].p[j]; p = new ActionDescriptor(); p.putObject(sxS("anchor"), sxS("paint"), shPt(q[0], q[1]));
      p.putObject(sxS("forward"), sxS("paint"), shPt(q[4], q[5])); p.putObject(sxS("backward"), sxS("paint"), shPt(q[2], q[3])); p.putBoolean(sxS("smooth"), !!q[6]); pl.putObject(sxS("pathPoint"), p);
    }
    s.putList(sxS("points"), pl); sl.putObject(sxS("subpath"), s);
  }
  c.putList(sxS("subpathListKey"), sl); cs.putObject(sxS("pathComponent"), c); o.putList(sxS("pathComponents"), cs); return o;
}
// Shape layer mới, trả id (đang được chọn)
function shMake(subs, color, name) {
  var r = new ActionReference(), d = new ActionDescriptor(), u = new ActionDescriptor(), f = new ActionDescriptor(), c = sxColorIn(color);
  r.putClass(sxS("contentLayer")); d.putReference(sxS("null"), r); f.putObject(sxS("color"), sxS(c[1]), c[0]); u.putObject(sxS("type"), sxS("solidColorLayer"), f); u.putObject(sxS("shape"), sxS("pathClass"), shPath(subs));
  d.putObject(sxS("using"), sxS("contentLayer"), u); sxRun("make", d); if (name) sxRename(name); return sxActiveId();
}
function shMaskRef(id) { var r = new ActionReference(); r.putEnumerated(sxS("path"), sxS("path"), sxS("vectorMask")); if (id !== undefined) r.putIdentifier(sxS("layer"), id); return r; }
function shRead(id) { // các nét của shape layer; op: cách gộp của từng cụm
  var d = executeActionGet(shMaskRef(id)).getObjectValue(sxS("pathContents")), l = d.getList(sxS("pathComponents")), out = [], i, j, k, c, s, t, pl, p, a, b, f;
  function xy(o) { return [o.getUnitDoubleValue(sxS("horizontal")), o.getUnitDoubleValue(sxS("vertical"))]; }
  for (i = 0; i < l.count; i++) {
    c = l.getObjectValue(i); s = c.getList(sxS("subpathListKey"));
    for (j = 0; j < s.count; j++) {
      t = s.getObjectValue(j); pl = t.getList(sxS("points")); f = { c: t.hasKey(sxS("closedSubpath")) && t.getBoolean(sxS("closedSubpath")) ? 1 : 0, p: [], op: sxName(c.getEnumerationValue(sxS("shapeOperation"))) };
      for (k = 0; k < pl.count; k++) { p = pl.getObjectValue(k); a = xy(p.getObjectValue(sxS("anchor"))); b = p.hasKey(sxS("backward")) ? xy(p.getObjectValue(sxS("backward"))) : a; d = p.hasKey(sxS("forward")) ? xy(p.getObjectValue(sxS("forward"))) : a; f.p.push([a[0], a[1], b[0], b[1], d[0], d[1], p.hasKey(sxS("smooth")) && p.getBoolean(sxS("smooth")) ? 1 : 0]); }
      if (f.p.length) out.push(f);
    }
  }
  return out;
}
function shWorkRef() { var r = new ActionReference(); r.putProperty(sxS("path"), sxS("workPath")); return r; }
// Thay nét của shape layer, giữ màu, viền và layer style. Photoshop chỉ cho thay qua Work Path, nên cất rồi trả Work Path của người dùng.
function shReplace(id, subs) {
  var keep = null, d, r; try { keep = executeActionGet(shWorkRef()).getObjectValue(sxS("pathContents")); } catch (e) {}
  function work(p) { var w = new ActionDescriptor(); w.putReference(sxS("null"), shWorkRef()); w.putObject(sxS("to"), sxS("pathClass"), p); sxRun("set", w); }
  sxSelect([id]); work(shPath(subs));
  d = new ActionDescriptor(); r = new ActionReference(); r.putClass(sxS("path")); d.putReference(sxS("null"), r); d.putReference(sxS("at"), shMaskRef());
  r = new ActionReference(); r.putEnumerated(sxS("path"), sxS("ordinal"), sxS("targetEnum")); d.putReference(sxS("using"), r);
  try { sxRun("make", d); } catch (e1) { var x = new ActionDescriptor(); x.putReference(sxS("null"), shMaskRef()); sxRun("delete", x); work(shPath(subs)); sxRun("make", d); }
  if (keep) work(keep); else { d = new ActionDescriptor(); d.putReference(sxS("null"), shWorkRef()); try { sxRun("delete", d); } catch (e2) {} }
  sxSelect([id]);
}
function shBounds(subs) { // khung bao đúng của đường cong: [trái, trên, phải, dưới]
  var b = [1e9, 1e9, -1e9, -1e9], i, j, k, p, q, l;
  function add(x, y) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
  function at(a, c1, c2, e, t) { var u = 1 - t; return u * u * u * a + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t * t * t * e; }
  function turns(a, c1, c2, e) { // chỗ đổi chiều trên một trục
    var A = -a + 3 * c1 - 3 * c2 + e, B = 2 * (a - 2 * c1 + c2), C = c1 - a, D, o = []; if (Math.abs(A) < 1e-9) { if (Math.abs(B) > 1e-9) o.push(-C / B); return o; }
    D = B * B - 4 * A * C; if (D < 0) return o; D = Math.sqrt(D); return [(-B + D) / (2 * A), (-B - D) / (2 * A)];
  }
  for (i = 0; i < subs.length; i++) for (l = subs[i].p, j = 0; j < l.length; j++) {
    p = l[j]; add(p[0], p[1]); if (j === l.length - 1 && !subs[i].c) continue; q = l[(j + 1) % l.length];
    var t = turns(p[0], p[4], q[2], q[0]).concat(turns(p[1], p[5], q[3], q[1])); for (k = 0; k < t.length; k++) if (t[k] > 0 && t[k] < 1) add(at(p[0], p[4], q[2], q[0], t[k]), at(p[1], p[5], q[3], q[1], t[k]));
  }
  return b;
}
function shColor(id) { try { var c = sxProp(id, "adjustment").getList(sxS("adjustment")).getObjectValue(0); return c.hasKey(sxS("color")) ? sxColorOut(c.getObjectValue(sxS("color"))) : null; } catch (e) { return null; } }
function shHex(s) { var c = sxToRgb(s), o = "#", i; for (i = 0; i < 3; i++) o += ("0" + Math.round(Math.max(0, Math.min(255, c[i]))).toString(16)).slice(-2); return o; }
// SVG của các shape layer, để panel xem trước. Có thứ không phải shape thì trả ""
function shSvg(ids) {
  var s = "", b = null, i, j, k, p, q, l, x, d, c, n = 0;
  try {
    for (i = ids.length - 1; i >= 0; i--) {
      if (sxKind(ids[i]) !== 4) return ""; l = shRead(ids[i]); if (!l.length) continue; d = "";
      for (j = 0; j < l.length; j++) {
        p = l[j].p; if ((n += p.length) > 6000) return ""; d += "M" + sxRound(p[0][0]) + " " + sxRound(p[0][1]);
        for (k = 1; k <= (l[j].c ? p.length : p.length - 1); k++) { q = p[k - 1]; x = p[k % p.length]; d += "C" + [q[4], q[5], x[2], x[3], x[0], x[1]].join(" ").replace(/\d+\.\d+/g, function (v) { return sxRound(Number(v)); }); } if (l[j].c) d += "Z";
      }
      c = shColor(ids[i]); s += '<path d="' + d + '" fill="' + (c ? shHex(c) : "#000000") + '" fill-rule="evenodd"/>'; x = shBounds(l); b = b ? [Math.min(b[0], x[0]), Math.min(b[1], x[1]), Math.max(b[2], x[2]), Math.max(b[3], x[3])] : x;
    }
    if (!b || !(b[2] > b[0]) || !(b[3] > b[1])) return "";
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + [sxRound(b[0]), sxRound(b[1]), sxRound(b[2] - b[0]), sxRound(b[3] - b[1])].join(" ") + '">' + s + "</svg>";
  } catch (e) { return ""; }
}
var SH_VEC = /\.(svg|ai|eps|pdf)$/i;
function shIsVector(id) { // shape, chữ, và smart object chứa file vector
  var k = sxKind(id), n = ""; if (k === 3 || k === 4) return true; if (k !== 5) return false;
  try { n = sxProp(id, "smartObject").getObjectValue(sxS("smartObject")).getString(sxS("fileReference")); } catch (e) {} return SH_VEC.test(n);
}
// Đặt file vào tài liệu thành smart object, trả id. File vector vẫn là vector khi phóng to.
function shPlace(file) {
  var before = sxAll().length, d = new ActionDescriptor(); if (!file.exists) return null;
  d.putPath(sxS("null"), file); d.putEnumerated(sxS("freeTransformCenterState"), sxS("quadCenterState"), sxS("QCSAverage")); sxRun("placeEvent", d); return sxAll().length > before ? sxActiveId() : null;
}
// Phóng layer vừa khít một ô rồi đặt vào giữa ô
function shFit(id, x, y, w, h) {
  var b, i, k; sxSelect([id]);
  for (i = 0; i < 2; i++) { b = sxBox(id); if (!b) return false; k = Math.min(w / (b[2] - b[0]), h / (b[3] - b[1])) * 100; if (Math.abs(k - 100) < 0.5) break; sxScale(k); }
  b = sxBox(id); sxMove(id, x + w / 2 - (b[0] + b[2]) / 2, y + h / 2 - (b[1] + b[3]) / 2); return true;
}

/* ---------- QR Code ---------- */
var QR_KAPPA = 0.5522847498, QR_MAX_SHAPES = 20000, QR_PINNED = null;
// Ô vuông bo góc: { x, y, w, h, r: [4 góc] } theo ô QR
function qrRound(o) {
  var x = o.x, y = o.y, w = o.w, h = o.h, rr = o.r || [0, 0, 0, 0], lim = Math.min(w, h) / 2, out = [], i, k, a, b, l, f, z, q;
  function R(v) { v = Number(v) || 0; return v < 0 ? 0 : (v > lim ? lim : v); }
  a = [R(rr[0]), R(rr[1]), R(rr[2]), R(rr[3])];
  l = [[x, y, x, y + a[0], x + a[0], y, a[0]], [x + w, y, x + w - a[1], y, x + w, y + a[1], a[1]], [x + w, y + h, x + w, y + h - a[2], x + w - a[2], y + h, a[2]], [x, y + h, x + a[3], y + h, x, y + h - a[3], a[3]]];
  function add(p) { q = out.length ? out[out.length - 1] : null; if (q && Math.abs(q[0] - p[0]) < 1e-6 && Math.abs(q[1] - p[1]) < 1e-6) { q[4] = p[4]; q[5] = p[5]; } else out.push(p); }
  for (i = 0; i < 4; i++) {
    k = l[i]; if (!k[6]) { add([k[0], k[1], k[0], k[1], k[0], k[1]]); continue; }
    add([k[2], k[3], k[2], k[3], k[2] + QR_KAPPA * (k[0] - k[2]), k[3] + QR_KAPPA * (k[1] - k[3])]); add([k[4], k[5], k[4] + QR_KAPPA * (k[0] - k[4]), k[5] + QR_KAPPA * (k[1] - k[5]), k[4], k[5]]);
  }
  f = out[0]; z = out[out.length - 1]; if (out.length > 1 && Math.abs(f[0] - z[0]) < 1e-6 && Math.abs(f[1] - z[1]) < 1e-6) { f[2] = z[2]; f[3] = z[3]; out.pop(); }
  return out;
}
function qrPaths(shapes, L, T, unit, margin) {
  var out = [], i, j, s, l, p, k;
  for (i = 0; i < shapes.length; i++) {
    s = shapes[i]; l = []; if (s.t === "ring") l = [qrRound(s.o), qrRound(s.i)]; else if (s.t === "poly") { p = []; for (j = 0; j < s.p.length; j++) p.push([s.p[j][0], s.p[j][1], s.p[j][0], s.p[j][1], s.p[j][0], s.p[j][1]]); l = [p]; } else l = [qrRound(s)];
    for (j = 0; j < l.length; j++) { for (p = l[j], k = 0; k < p.length; k++) p[k] = [L + (p[k][0] + margin) * unit, T + (p[k][1] + margin) * unit, L + (p[k][2] + margin) * unit, T + (p[k][3] + margin) * unit, L + (p[k][4] + margin) * unit, T + (p[k][5] + margin) * unit, 0]; out.push({ c: 1, p: p }); }
  }
  return out;
}
function qrInfo() {
  var ids = sxSelected(), o = { ids: ids, vector: 0, raster: 0 }, i, j, l;
  for (i = 0; i < ids.length; i++) {
    if (sxSection(ids[i]) !== "layerSectionStart") { if (shIsVector(ids[i])) o.vector++; else o.raster++; continue; }
    l = sxDeep(null); for (j = 0; j < l.length; j++) if (!shIsVector(l[j])) { o.raster++; break; } if (j === l.length) o.vector++;
  }
  return o;
}
function qrInspect() {
  try { if (!sxHasDoc()) return sxOut({ ok: true, hasDoc: false, count: 0 }); var s = qrInfo(); return sxOut({ ok: true, hasDoc: true, count: s.ids.length, vector: s.vector, raster: s.raster, text: false }); } catch (e) { return sxOut({ ok: false, error: sxErr(e) }); }
}
function qrCaptureSelection() {
  try {
    if (!sxHasDoc()) return sxOut({ ok: false, code: "nodoc" }); var s = qrInfo(), name = ""; if (!s.ids.length) return sxOut({ ok: false, code: "nosel" });
    if (s.ids.length === 1) name = sxProp(s.ids[0], "name").getString(sxS("name"));
    QR_PINNED = { doc: app.activeDocument.id, ids: s.ids, vector: s.vector, raster: s.raster };
    return sxOut({ ok: true, count: s.ids.length, vector: s.vector, raster: s.raster, name: name, svg: shSvg(sxDeep(null)) });
  } catch (e) { return sxOut({ ok: false, code: "error", error: sxErr(e) }); }
}
function qrClearPinned() { QR_PINNED = null; return sxOut({ ok: true }); }
function sxAlive(ids) { var o = [], i; for (i = 0; i < ids.length; i++) { try { sxProp(ids[i], "layerID").getInteger(sxS("layerID")); o.push(ids[i]); } catch (e) {} } return o; }
// Nhân bản nhiều layer thành một layer hoặc một nhóm
function shCopy(ids, name) { var l = [], i; for (i = ids.length - 1; i >= 0; i--) l.unshift(sxDup(ids[i])); return l.length > 1 ? sxGroup(l, name) : l[0]; }
function qrCreate(jobJson) {
  try {
    if (!sxHasDoc()) return sxOut({ ok: false, code: "nodoc" });
    var job = sxJob(jobJson), shapes = job.shapes || [], lg = job.logo && job.logo.use ? job.logo : null, file = null, src = null, s;
    if (!shapes.length || shapes.length > QR_MAX_SHAPES || !(job.size > 0)) return sxOut({ ok: false, code: "noshape" });
    if (lg && lg.source === "file") { file = lg.filePath ? new File(lg.filePath) : null; if (!file || !file.exists) return sxOut({ ok: false, code: "nofile" }); }
    else if (lg) { s = lg.source === "pinned" ? (QR_PINNED && QR_PINNED.doc === app.activeDocument.id ? QR_PINNED : null) : qrInfo(); src = s ? sxAlive(s.ids) : []; if (lg.source === "pinned" && !src.length) return sxOut({ ok: false, code: "pinlost" }); src.raster = s && s.raster && !s.vector; }
    return sxOut(sxStep("T\u1ea1o QR Code", function () {
      var margin = Number(job.margin) || 0, total = job.size + margin * 2, mm = Number(job.mm) > 0 ? Number(job.mm) : 20, side = mm / 25.4 * app.activeDocument.resolution, unit = side / total, a = sxSheet(), L = Math.round((a[0] + a[2] - side) / 2), T = Math.round((a[1] + a[3] - side) / 2);
      var by = { mod: [], eye: [], ball: [] }, col = job.colors || {}, made = [], res = { ok: true, paths: 0, logo: "none", mm: mm }, i, p, id, bx, w, h, meta;
      function layer(l, c, name) { if (!l.length) return; made.unshift(shMake(l, sxInk(c), name)); res.paths += l.length; }
      for (i = 0; i < shapes.length; i++) (by[shapes[i].k] || by.mod).push(shapes[i]);
      if (job.bg) { p = [[L, T], [L + side, T], [L + side, T + side], [L, T + side]]; for (i = 0; i < 4; i++) p[i] = [p[i][0], p[i][1], p[i][0], p[i][1], p[i][0], p[i][1], 0]; layer([{ c: 1, p: p }], "#ffffff", "QR Background"); }
      layer(qrPaths(by.mod, L, T, unit, margin), col.mod || "#000000", "QR Body");
      layer(qrPaths(by.eye, L, T, unit, margin), col.eye || col.mod || "#000000", "QR Eyes");
      layer(qrPaths(by.ball, L, T, unit, margin), col.ball || col.eye || col.mod || "#000000", "QR Balls");
      if (lg && lg.box && (file || src.length)) {
        id = file ? shPlace(file) : shCopy(src, "QR Logo"); bx = lg.box; w = bx.w * unit; h = bx.h * unit; if (lg.shape === "circle") { w *= 0.7071; h *= 0.7071; }
        if (id && shFit(id, L + (bx.x + margin + bx.w / 2) * unit - w / 2, T + (bx.y + margin + bx.h / 2) * unit - h / 2, w, h)) {
          if (made.length) { sxSelect([id]); sxFront(); } sxRename("QR Logo"); made.unshift(id); res.logo = file ? (SH_VEC.test(file.name) ? "vector" : "raster") : (src.raster ? "raster" : "vector");
        } else if (id) sxRemove(id);
      }
      id = sxGroup(made, "SCCTLM QR"); meta = job.meta || {}; meta.mm = mm; sxSetTag(id, { qr: meta }); return res;
    }));
  } catch (e) { return sxOut({ ok: false, code: "error", error: sxErr(e) }); }
}
function sxFront() { var d = new ActionDescriptor(), r = new ActionReference(); d.putReference(sxS("null"), sxLayerRef()); r.putEnumerated(sxS("layer"), sxS("ordinal"), sxS("front")); d.putReference(sxS("to"), r); try { sxRun("move", d); } catch (e) {} }

/* ---------- Super Icon ---------- */
// Shape layer một nét thì đổi được; shape ghép nhiều nét thì bỏ qua
function seItems() {
  var ids = sxDeep(null), o = { items: [], skipped: 0 }, i, l;
  for (i = 0; i < ids.length; i++) {
    if (o.items.length >= 500 || sxKind(ids[i]) !== 4 || sxLocked(ids[i])) { o.skipped++; continue; }
    try { l = shRead(ids[i]); } catch (e) { l = []; } if (l.length !== 1) { o.skipped++; continue; } o.items.push({ id: ids[i], sub: l[0], b: shBounds(l) });
  }
  return o;
}
// Toán của SV có trục y hướng lên: đưa mép dưới vào chỗ "top" để hiệu luôn dương
function seMeta(id) { var t = sxTag(id); return t && t.se ? Superellipse.decodeTag(t.se) : null; }
function seNodes(job, b) { // nút của Super Icon thành nét; toán của SV có trục y hướng lên
  var n = Superellipse.build({ mode: job.mode, w: b[2] - b[0], h: b[3] - b[1], n: job.n, r: job.r, prec: job.prec }), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, p = [], i;
  for (i = 0; i < n.length; i++) p.push([cx + n[i].a[0], cy - n[i].a[1], cx + n[i].l[0], cy - n[i].l[1], cx + n[i].r[0], cy - n[i].r[1], n[i].k === "s" ? 1 : 0]); return p;
}
function seTag(job, orig) { return { se: Superellipse.encodeTag({ v: 1, orig: orig, pn: "", mode: job.mode === "corner" ? "corner" : "whole", n: Superellipse.clampN(job.n), r: Number(job.r) || 0, prec: job.prec || "std" }) }; }
function seFore() { return "rgb:" + [app.foregroundColor.rgb.red, app.foregroundColor.rgb.green, app.foregroundColor.rgb.blue].join(","); }
function superellipseInspect() {
  try {
    if (!sxHasDoc()) return sxOut({ ok: true, hasDoc: false, count: 0 });
    var s = seItems(), o = { ok: true, hasDoc: true, unit: "px", count: s.items.length, skipped: s.skipped, textSelected: false, tagged: 0, canRestore: 0 }, i, m, b;
    for (i = 0; i < s.items.length; i++) {
      m = seMeta(s.items[i].id); if (m) { o.tagged++; if (m.orig) o.canRestore++; } if (i) continue;
      b = s.items[0].b; o.w = b[2] - b[0]; o.h = b[3] - b[1]; o.params = m ? { mode: m.mode, n: m.n, r: m.r, prec: m.prec } : null; o.sig = [s.items.length, s.items[0].id, Math.round(b[0] * 10), Math.round(b[1] * 10), Math.round(o.w * 10), Math.round(o.h * 10)].join("|");
    }
    return sxOut(o);
  } catch (e) { return sxOut({ ok: false, error: sxErr(e) }); }
}
function seWith(jobJson, label, fn) {
  try {
    if (!sxHasDoc()) return sxOut({ ok: false, reason: "nodoc" }); var s = seItems(), sel = sxSelected(); if (!s.items.length) return sxOut({ ok: false, reason: "nosel", skipped: s.skipped });
    return sxOut(sxStep(label, function (job) { var o = fn(job, s); sxReselect(sel); return o; }, sxJob(jobJson)));
  } catch (e) { return sxOut({ ok: false, reason: "error", error: sxErr(e) }); }
}
function superellipseApply(jobJson) {
  return seWith(jobJson, "Super Icon", function (job, s) {
    var o = { ok: true, done: 0, created: 0, skipped: s.skipped }, i, it, b, m, p, orig, c;
    for (i = 0; i < s.items.length; i++) {
      it = s.items[i]; b = it.b; if (b[2] - b[0] < 0.01 || b[3] - b[1] < 0.01) { o.skipped++; continue; } p = seNodes(job, b); if (!p.length) { o.skipped++; continue; }
      m = seMeta(it.id); orig = m ? m.orig : null;
      if (!m) {
        o.created++; c = it.sub.p.length > Superellipse.MAX_ORIG_POINTS ? null : Superellipse.normalisePoints(it.sub.p, b[0], b[3], b[2], b[1]); orig = c ? { c: it.sub.c, p: c } : null;
        if (job.keepOriginal) { sxDup(it.id); sxBelow(it.id); }
      }
      shReplace(it.id, [{ c: 1, p: p }]); if (!m && job.inherit === false) seFill(seFore()); sxSetTag(it.id, seTag(job, orig)); o.done++;
    }
    return o;
  });
}
function sxBelow(id) { // đưa layer đang chọn xuống ngay dưới layer id
  var d = new ActionDescriptor(), r = new ActionReference(); d.putReference(sxS("null"), sxLayerRef()); r.putIndex(sxS("layer"), sxIndex(id) - 1); d.putReference(sxS("to"), r); d.putBoolean(sxS("adjustment"), false); try { sxRun("move", d); } catch (e) {}
}
function seFill(color) { var r = new ActionReference(), d = new ActionDescriptor(), f = new ActionDescriptor(), c = sxColorIn(color); r.putEnumerated(sxS("contentLayer"), sxS("ordinal"), sxS("targetEnum")); d.putReference(sxS("null"), r); f.putObject(sxS("color"), sxS(c[1]), c[0]); d.putObject(sxS("to"), sxS("solidColorLayer"), f); sxRun("set", d); }
function superellipseRestore() {
  return seWith("{}", "Super Icon: tr\u1ea3 h\u00ecnh g\u1ed1c", function (job, s) {
    var o = { ok: true, restored: 0, skipped: s.skipped }, i, m, b; for (i = 0; i < s.items.length; i++) { m = seMeta(s.items[i].id); if (!m || !m.orig) { o.skipped++; continue; } b = s.items[i].b; shReplace(s.items[i].id, [{ c: m.orig.c, p: Superellipse.denormalisePoints(m.orig.p, b[0], b[3], b[2], b[1]) }]); sxSetTag(s.items[i].id, {}); o.restored++; } return o;
  });
}
function superellipseCreate(jobJson) {
  try {
    if (!sxHasDoc()) return sxOut({ ok: false, reason: "nodoc" }); var job = sxJob(jobJson), sizes = [], i, z;
    for (i = 0; i < job.sizes.length && i < 40; i++) { z = Number(job.sizes[i]); if (z > 0 && z <= 16000) sizes.push(z); } if (!sizes.length) return sxOut({ ok: false, reason: "error", error: "no size" });
    return sxOut(sxStep("T\u1ea1o Super Icon", function () {
      var a = sxSheet(), total = -20, x, cy = Math.round((a[1] + a[3]) / 2), made = [], b, p, w, id; for (i = 0; i < sizes.length; i++) total += sizes[i] + 20; x = Math.round((a[0] + a[2] - total) / 2);
      for (i = 0; i < sizes.length; i++) { w = sizes[i]; b = [x, cy - Math.floor(w / 2), x + w, cy - Math.floor(w / 2) + w]; x += w + 20; p = seNodes(job, b); if (!p.length) continue; id = shMake([{ c: 1, p: p }], seFore(), "Super Icon " + w); sxSetTag(id, seTag(job, null)); made.push(id); }
      sxReselect(made); return { ok: true, done: made.length };
    }));
  } catch (e) { return sxOut({ ok: false, reason: "error", error: sxErr(e) }); }
}
function typeLabGet() { try { return sxOut({ ok: true, svg: sxHasDoc() ? shSvg(sxDeep(null)) : "" }); } catch (e) { return sxOut({ ok: false, error: sxErr(e) }); } }
