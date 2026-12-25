// Bullet bằng logo: đặt shape hoặc smart object vector cạnh dòng đầu mỗi đoạn, gom vào một nhóm nằm trên layer chữ.
// Thông số lưu trong thẻ của layer chữ nên mở lại file vẫn Cập nhật được.
var TB_CAP = 0.7, TB_MAX = 200, TB_PIN = null, TB_TEXT = null;

function tbMetrics(ratio, s) { var h = TB_CAP * s.size / 100, w = h * ratio; return { h: h, w: w, up: TB_CAP / 2 - h / 2 + TB_CAP * s.dy / 100, indent: w + s.gap }; } // theo em, giống TypeBullet.metrics của panel
function tbHash(s) { var h = 5381, i; for (i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) % 4294967291; return h; }
function tbSig(o) { var b = sxBox(o.id) || [0, 0, 0, 0]; return [o.text.length, tbHash(o.text), sxRound(tySize(o, 0)), Math.round(b[2] - b[0]), Math.round(b[3] - b[1])].join(":"); }
// Layer chữ nhân bản mang theo thẻ của bản gốc: me khác id thì các logo đó không phải của nó
function tbTag(id) { var t = sxTag(id); t = t && t.bullet; return t && t.me === id ? t : null; }
function tbRemember(l) { var i, a = []; for (i = 0; i < l.length; i++) a.push(l[i].id); if (a.length) TB_TEXT = { doc: app.activeDocument.id, ids: a }; }
function tbRead(l) {
  var i, t, first = null, stale = false, g, b; for (i = 0; i < l.length; i++) {
    t = tbTag(l[i].id); if (!t || (first && first.id !== t.id)) return null; if (!first) first = t; if (!sxAlive([t.group]).length) { stale = true; continue; }
    g = sxBox(t.group); b = sxBox(l[i].id); if (tbSig(l[i]) !== t.sig || !g || !b || Math.abs(g[0] - b[0] - t.off[0]) > 1 || Math.abs(g[1] - b[1] - t.off[1]) > 1) stale = true;
  }
  return first ? { id: first.id, size: first.size, gap: first.gap, dy: first.dy, tint: first.tint, stale: stale } : null;
}
function typeBulletCapture() {
  try {
    if (!sxHasDoc()) return sxOut({ ok: false, code: "nodoc" }); var ids = sxSelected(), l = sxDeep(null), i, name = ""; if (!ids.length) return sxOut({ ok: false, code: "nosel" });
    for (i = 0; i < l.length; i++) if (!shIsVector(l[i])) return sxOut({ ok: true, count: ids.length, vector: 0, raster: 1 });
    TB_PIN = { id: "p" + new Date().getTime(), doc: app.activeDocument.id, ids: ids }; if (ids.length === 1) name = sxProp(ids[0], "name").getString(sxS("name"));
    return sxOut({ ok: true, count: ids.length, vector: ids.length, raster: 0, name: name, svg: shSvg(l), pin: TB_PIN.id });
  } catch (e) { return sxOut({ ok: false, code: "error", error: sxErr(e) }); }
}
// Logo gốc thành một layer hoặc một nhóm. Thứ tự: hình vừa kéo từ file này, logo đang gắn, SVG panel giữ, file trên máy
function tbLogo(job, old, text) {
  var f, id = null, pin = TB_PIN && TB_PIN.id === job.pin && TB_PIN.doc === app.activeDocument.id ? sxAlive(TB_PIN.ids) : []; if (pin.length) return shCopy(pin, "Logo"); if (old) { id = sxDup(old); tbAbove(text); return id; } // bản nhân ra khỏi nhóm cũ vì nhóm đó sắp bị xoá
  if (job.svg) { f = new File(Folder.temp.fsName + "/scctlm-bullet-" + new Date().getTime() + ".svg"); f.encoding = "UTF-8"; if (f.open("w")) { f.write(job.svg); f.close(); try { id = shPlace(f); } catch (e) { id = null; } try { f.remove(); } catch (e1) {} } }
  if (!id && job.path) { try { id = shPlace(new File(job.path)); } catch (e2) { id = null; } } return id;
}
function tbKids(group) { var all = sxAll(), o = [], i; for (i = 0; i < all.length; i++) if (all[i].group.length && all[i].group[all[i].group.length - 1] === group) o.push(all[i].id); return o; }
function tbTint(id, color) { // cả logo về màu chữ bằng Color Overlay, nét gốc giữ nguyên
  var r = new ActionReference(), d = new ActionDescriptor(), fx = new ActionDescriptor(), so = new ActionDescriptor(), c = sxColorIn(color || "rgb:0,0,0"); sxSelect([id]);
  r.putProperty(sxS("property"), sxS("layerEffects")); r.putEnumerated(sxS("layer"), sxS("ordinal"), sxS("targetEnum")); d.putReference(sxS("null"), r); so.putBoolean(sxS("enabled"), true); so.putEnumerated(sxS("mode"), sxS("blendMode"), sxS("normal"));
  so.putUnitDouble(sxS("opacity"), sxS("percentUnit"), 100); so.putObject(sxS("color"), sxS(c[1]), c[0]); fx.putObject(sxS("solidFill"), sxS("solidFill"), so); d.putObject(sxS("to"), sxS("layerEffects"), fx); sxRun("set", d);
}
function tbBad(o) {
  var m; if (sxName(tyShape(o).getEnumerationValue(sxS("char"))) === "onACurve") return "bpath"; if (sxName(o.d.getEnumerationValue(sxS("orientation"))) === "vertical") return "brotate";
  if (o.d.hasKey(sxS("transform"))) { m = o.d.getObjectValue(sxS("transform")); if (Math.abs(m.getDouble(sxS("xy"))) > 0.001 || Math.abs(m.getDouble(sxS("yx"))) > 0.001) return "brotate"; }
  if (sxName(o.d.getObjectValue(sxS("warp")).getEnumerationValue(sxS("warpStyle"))) !== "warpNone") return "brotate"; return "";
}
function tbFirst(s) { var i; for (i = 0; i < s.length; i++) if (!/[\s\u00a0\u200b\u0003]/.test(s.charAt(i))) return i; return -1; }
// Chân chữ dòng đầu của mỗi đoạn, theo px: trên bản nháp cắt chữ tới đó, thay chữ đầu bằng H rồi đo đáy nét. Đoạn trống thì null
function tbSpots(o) {
  var p = tyParas(o), out = [], id = sxDup(o.id), i, n, a, w, b, x, s, q, box = tyIsBox(o), r = box ? tyRect(o) : null, sh, l, d, low = 1e9, k = app.activeDocument.resolution / 72, yy = 1;
  if (o.d.hasKey(sxS("transform"))) yy = o.d.getObjectValue(sxS("transform")).getDouble(sxS("yy"));
  try {
    if (box) { // kéo cao bản nháp để đo được cả đoạn đang bị giấu, rồi loại các đoạn nằm dưới đáy khung
      b = o.d.getObjectValue(sxS("textClickPoint")); low = b.getUnitDoubleValue(sxS("vertical")) / 100 * app.activeDocument.height.as("px") + (r[3] - r[1]) * yy * k;
      sh = tyShape(o); q = sh.getObjectValue(sxS("bounds")); q.putDouble(sxS("bottom"), r[1] + (r[3] - r[1]) * 6 + 200); sh.putObject(sxS("bounds"), sxS("rectangle"), q); l = new ActionList(); l.putObject(sxS("textShape"), sh); d = new ActionDescriptor(); d.putList(sxS("textShape"), l); tySendKey(id, d);
    }
    for (i = p.length - 1; i >= 0; i--) {
      out[i] = null; n = tbFirst(o.text.slice(p[i].f, p[i].t - 1)); if (n < 0) continue; a = p[i].f + n; s = tyRunAt(o, a);
      w = tyLoad(id); w.text = o.text.slice(0, a) + "H"; w.runs = []; for (x = 0; x < o.runs.length; x++) if (o.runs[x].f < a) w.runs.push({ f: o.runs[x].f, t: Math.min(o.runs[x].t, a), s: o.runs[x].s }); w.runs.push({ f: a, t: a + 2, s: s });
      w.paras = []; for (x = 0; x <= i; x++) w.paras.push({ f: p[x].f, t: x === i ? a + 2 : p[x].t, p: p[x].p }); tyStore(w); b = sxBox(id); if (!b || b[3] > low + 1) continue; out[i] = { y: b[3], size: tySize(o, a) * k, color: tyOne(s).color };
    }
  } finally { sxRemove(id); }
  return out;
}
function tbLeft(o) { var c = o.d.getObjectValue(sxS("textClickPoint")); return c.getUnitDoubleValue(sxS("horizontal")) / 100 * app.activeDocument.width.as("px"); }
function tbSetOne(o, job) {
  var tag = tbTag(o.id), old = tag && sxAlive([tag.group]).length ? tag.group : null, kids = old ? tbKids(old) : [], one, b, m, p, i, sp, made = [], c, k, x, g, s;
  for (p = tyParas(o), i = 0; i < p.length; i++) if (tyEnum(p[i].p, "align") !== "left") return { code: "bleft" };
  sxSelect([o.id]); one = tbLogo(job, kids.length && tag.id === job.id && !(tag.tint && !job.tint) ? kids[0] : null, o.id); if (!one) return { code: "bsrc" }; b = sxBox(one); if (!b) { sxRemove(one); return { code: "bsrc" }; }
  m = tbMetrics((b[2] - b[0]) / (b[3] - b[1]), job); tyList(o, ""); for (p = o.paras, i = 0; i < p.length; i++) if (p[i].t - p[i].f > 1) tyIndent(p[i], tySize(o, p[i].f) * m.indent, 0); tyStore(o); o = tyLoad(o.id); sp = tbSpots(o); x = tbLeft(o);
  for (i = 0; i < sp.length; i++) { if (!sp[i]) continue; s = sp[i].size; c = sxDup(one); shFit(c, x, sp[i].y - (m.up + m.h) * s, m.w * s, m.h * s); if (job.tint) tbTint(c, sp[i].color); sxRename("Logo " + (made.length + 1)); made.unshift(c); }
  sxRemove(one); if (!made.length) return { code: "noink" };
  if (old) sxRemove(old); g = sxGroup(made, "Bullet logo"); tbAbove(o.id); o = tyLoad(o.id); b = sxBox(g); c = sxBox(o.id);
  sxSetTag(o.id, { bullet: { me: o.id, group: g, id: job.id, size: job.size, gap: job.gap, dy: job.dy, tint: !!job.tint, sig: tbSig(o), off: [b[0] - c[0], b[1] - c[1]] } }); return { n: made.length, hidden: sp.length - made.length, again: !!tag };
}
function tbAbove(id) { var d = new ActionDescriptor(), r = new ActionReference(); d.putReference(sxS("null"), sxLayerRef()); r.putIndex(sxS("layer"), sxIndex(id)); d.putReference(sxS("to"), r); d.putBoolean(sxS("adjustment"), false); try { sxRun("move", d); } catch (e) {} }
function typeBulletSet(jobJson) {
  try {
    if (!sxHasDoc()) return sxOut({ ok: false, code: "nodoc" }); var job = sxJob(jobJson), t = tyTargets(), i, n = 0, a, ids = [];
    if (!t.l.length && TB_TEXT && TB_TEXT.doc === app.activeDocument.id) { a = sxAlive(TB_TEXT.ids); for (i = 0; i < a.length; i++) if (!sxLocked(a[i])) t.l.push(tyLoad(a[i])); } // kéo logo sang panel thì layer chữ thôi được chọn
    if (!t.l.length) return sxOut(tyNoSel(t)); if (!(job.size > 0) || !(job.gap >= 0)) return sxOut({ ok: false, code: "bsrc" }); for (i = 0; i < t.l.length; i++) { n += t.l[i].text.split("\r").length; ids.push(t.l[i].id); } if (n > TB_MAX) return sxOut({ ok: false, code: "bmany" });
    return sxOut(sxStep("Bullet logo", function () {
      var o = { ok: false, count: 0, hidden: 0, again: false, skipped: t.skipped }, code = "", r, bad;
      for (i = 0; i < t.l.length; i++) { bad = tbBad(t.l[i]); r = bad ? { code: bad } : tbSetOne(t.l[i], job); if (r.code) { code = r.code; o.skipped++; } else { o.ok = true; o.count += r.n; o.hidden += r.hidden; o.again = o.again || r.again; } }
      sxReselect(ids); if (!o.ok) { o.code = code; o.undo = true; } return o;
    }));
  } catch (e) { return sxOut({ ok: false, error: sxErr(e) }); }
}
function tbOff(l) { // trả số logo đã bỏ, không đụng thụt dòng của layer không có logo
  var i, j, t, n = 0, o; for (i = 0; i < l.length; i++) { t = tbTag(l[i].id); if (!t) continue; if (sxAlive([t.group]).length) { n += tbKids(t.group).length; sxRemove(t.group); } o = l[i]; tyParas(o); for (j = 0; j < o.paras.length; j++) tyIndent(o.paras[j], 0, 0); tyStore(o); sxSetTag(o.id, {}); } return n;
}
function typeBulletOff() { return tyEdit("", "B\u1ecf bullet logo", function (job, t) { return { ok: true, count: tbOff(t.l) }; }); }
