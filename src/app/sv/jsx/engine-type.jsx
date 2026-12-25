// Card Chữ và Đổi nhanh. Photoshop không cho script chạy lúc đang gõ, nên mọi lệnh áp cho cả layer chữ đang chọn.
// Một layer = { id, d: textKey, text, runs: [{ f, t, s }], paras: [{ f, t, p }] }. Cỡ chữ luôn là số người dùng thấy (đã tính layer bị phóng).

var TY_BOOL = { liga: "ligature", dlig: "altligature", calt: "contextualLigatures", swsh: "swash", salt: "stylisticAlternates",
  titl: "titling", frac: "fractions", ordn: "ordinals", ornm: "ornaments" };
var TY_WRAP_MAX = 3000;

/* ---------- Đọc một layer ---------- */
function tyLoad(id) {
  var d = sxProp(id, "textKey"), o, l, i, r, f, t, last = 0; if (!d) return null; d = d.getObjectValue(sxS("textKey"));
  o = { id: id, d: d, text: d.getString(sxS("textKey")), runs: [], paras: [] };
  l = d.getList(sxS("textStyleRange")); // Photoshop trả đoạn cuối hai lần: bỏ đoạn trùng
  for (i = 0; i < l.count; i++) { r = l.getObjectValue(i); f = r.getInteger(sxS("from")); t = r.getInteger(sxS("to")); if (f < last || t <= f) continue; last = t; o.runs.push({ f: f, t: t, s: r.getObjectValue(sxS("textStyle")) }); }
  l = d.getList(sxS("paragraphStyleRange")); last = 0;
  for (i = 0; i < l.count; i++) { r = l.getObjectValue(i); f = r.getInteger(sxS("from")); t = r.getInteger(sxS("to")); if (f < last || t <= f) continue; last = t; o.paras.push({ f: f, t: t, p: r.getObjectValue(sxS("paragraphStyle")) }); }
  return o;
}
function tyFrom(d, key) { // thuộc tính thiếu thì lấy ở kiểu gốc
  if (d.hasKey(sxS(key))) return d; var b = sxS("baseParentStyle"), p; if (d.hasKey(b)) { p = d.getObjectValue(b); if (p.hasKey(sxS(key))) return p; } return null;
}
function tyNum(d, key, def) {
  var s = tyFrom(d, key), t; if (!s) return def; t = String(s.getType(sxS(key)));
  if (/UNIT/.test(t)) return s.getUnitDoubleValue(sxS(key)); return /INTEGER/.test(t) ? s.getInteger(sxS(key)) : s.getDouble(sxS(key));
}
function tyFlag(d, key) { var s = tyFrom(d, key); return s ? s.getBoolean(sxS(key)) : false; }
function tyEnum(d, key) { var s = tyFrom(d, key); return s ? sxName(s.getEnumerationValue(sxS(key))) : ""; }
function tyText(d, key) { var s = tyFrom(d, key); return s ? s.getString(sxS(key)) : ""; }
function tyPt(d, key, v) { d.putUnitDouble(sxS(key), sxS("pointsUnit"), v); }
function tyPut(d, key, v) { d.putEnumerated(sxS(key), sxS(key), sxS(v)); }

// Photoshop có 5 kiểu số: normal, tabularLining, proportionalLining, tabularOldStyle, proportionalOldStyle
function tyFig(v) { return { old: /OldStyle/.test(v), lin: /Lining/.test(v), tab: /^tabular/.test(v), prop: /^proportional/.test(v) }; }
function tyOne(s) {
  var o = { feats: {} }, f = o.feats, k, v, i;
  o.ps = tyText(s, "fontPostScriptName"); o.fam = tyText(s, "fontName"); o.sty = tyText(s, "fontStyleName");
  o.size = sxRound(tyNum(s, "impliedFontSize", tyNum(s, "size", 12))); o.tracking = tyNum(s, "tracking", 0); o.hs = sxRound(tyNum(s, "horizontalScale", 100)); o.vs = sxRound(tyNum(s, "verticalScale", 100));
  o.shift = sxRound(tyNum(s, "impliedBaselineShift", tyNum(s, "baselineShift", 0))); o.rot = 0;
  o.leading = tyFlag(s, "autoLeading") ? "auto" : sxRound(tyNum(s, "impliedLeading", tyNum(s, "leading", o.size * 1.2)));
  v = tyEnum(s, "autoKern"); o.kern = v === "opticalKern" ? "optical" : (v === "manual" ? "none" : "metrics");
  v = tyEnum(s, "fontCaps"); o.caps = v === "allCaps" ? "all" : (v === "smallCaps" ? "small" : "");
  v = tyEnum(s, "baseline"); o.pos = v === "superScript" ? "super" : (v === "subScript" ? "sub" : "");
  o.under = /On/.test(tyEnum(s, "underline")); o.strike = /On/.test(tyEnum(s, "strikethrough"));
  v = tyFrom(s, "color"); o.color = v ? sxColorOut(v.getObjectValue(sxS("color"))) : null; o.em = "own"; // chữ Photoshop không có viền: thanh độ đậm dừng ở kiểu có thật
  for (k in TY_BOOL) f[k] = tyFlag(s, TY_BOOL[k]);
  f.smcp = o.caps === "small"; v = tyEnum(s, "otbaseline"); f.sups = v === "superScript"; f.subs = v === "subScript"; v = tyFig(tyEnum(s, "figureStyle")); f.onum = v.old; f.lnum = v.lin; f.tnum = v.tab; f.pnum = v.prop;
  v = tyNum(s, "stylisticSets", 0); for (i = 0; i < 20; i++) if (v & (1 << i)) f["ss" + (i < 9 ? "0" : "") + (i + 1)] = true;
  return o;
}
function tyMerge(m, o) { // khác nhau thì thành null ("Nhiều")
  var k; for (k in o) if (k !== "feats" && m[k] !== o[k]) m[k] = null;
  for (k in o.feats) if (!!m.feats[k] !== o.feats[k] || m.feats[k] === null) m.feats[k] = null; for (k in m.feats) if (m.feats[k] && !o.feats[k]) m.feats[k] = null;
}

/* ---------- Vùng chọn ---------- */
function tyTargets() {
  var ids = sxDeep([3]), o = { l: [], skipped: 0 }, i, x; for (i = 0; i < ids.length; i++) { if (sxLocked(ids[i])) { o.skipped++; continue; } x = tyLoad(ids[i]); if (x) o.l.push(x); else o.skipped++; } return o;
}
function tyNoSel(t) { return { ok: false, code: t.skipped ? "locked" : "nosel", skipped: t.skipped }; }
function tyWith(jobJson, fn) {
  try { if (!sxHasDoc()) return sxOut({ ok: false, code: "nodoc" }); var t = tyTargets(); return sxOut(t.l.length ? fn(sxJob(jobJson), t) : tyNoSel(t)); } catch (e) { return sxOut({ ok: false, error: sxErr(e) }); }
}
// Như tyWith, kèm một bước Undo và chọn lại các layer cũ
function tyEdit(jobJson, label, fn) { return tyWith(jobJson, function (job, t) { var sel = sxSelected(); return sxStep(label, function () { var o = fn(job, t); sxReselect(sel); return o; }); }); }

/* ---------- Ghi ---------- */
// Vài thuộc tính cho cả layer: chỉ gửi phần đổi, phần khác Photoshop giữ nguyên từng đoạn
function tySend(id, cls, d) {
  sxSelect([id]); var r = new ActionReference(), x = new ActionDescriptor(); r.putProperty(sxS("property"), sxS(cls)); r.putEnumerated(sxS("textLayer"), sxS("ordinal"), sxS("targetEnum")); x.putReference(sxS("null"), r); x.putObject(sxS("to"), sxS(cls), d); sxRun("set", x);
}
function tySendKey(id, d) { sxSelect([id]); var r = new ActionReference(), x = new ActionDescriptor(); r.putEnumerated(sxS("textLayer"), sxS("ordinal"), sxS("targetEnum")); x.putReference(sxS("null"), r); x.putObject(sxS("to"), sxS("textLayer"), d); sxRun("set", x); }
function tyLists(o) {
  var d = new ActionDescriptor(), a = new ActionList(), b = new ActionList(), i, x; d.putString(sxS("textKey"), o.text);
  for (i = 0; i < o.runs.length; i++) { x = new ActionDescriptor(); x.putInteger(sxS("from"), o.runs[i].f); x.putInteger(sxS("to"), o.runs[i].t); x.putObject(sxS("textStyle"), sxS("textStyle"), o.runs[i].s); a.putObject(sxS("textStyleRange"), x); }
  for (i = 0; i < o.paras.length; i++) { x = new ActionDescriptor(); x.putInteger(sxS("from"), o.paras[i].f); x.putInteger(sxS("to"), o.paras[i].t); x.putObject(sxS("paragraphStyle"), sxS("paragraphStyle"), o.paras[i].p); b.putObject(sxS("paragraphStyleRange"), x); }
  d.putList(sxS("textStyleRange"), a); d.putList(sxS("paragraphStyleRange"), b);
  // Không gửi kèm thì Photoshop đưa Warp Text, khử răng cưa và hướng chữ về mặc định
  if (o.d.hasKey(sxS("warp"))) d.putObject(sxS("warp"), sxS("warp"), o.d.getObjectValue(sxS("warp")));
  for (x = ["antiAlias", "textGridding", "orientation"], i = 0; i < x.length; i++) if (o.d.hasKey(sxS(x[i]))) d.putEnumerated(sxS(x[i]), o.d.getEnumerationType(sxS(x[i])), o.d.getEnumerationValue(sxS(x[i])));
  return d;
}
function tyStore(o) { tySendKey(o.id, tyLists(o)); }
// Tách đoạn để [a, b) đứng riêng rồi sửa bản chép của kiểu chữ
function tyOn(o, a, b, fn) {
  var out = [], i, r; function put(f, t, s) { if (t > f) out.push({ f: f, t: t, s: s }); }
  for (i = 0; i < o.runs.length; i++) { r = o.runs[i]; if (r.t <= a || r.f >= b) { out.push(r); continue; } put(r.f, Math.max(r.f, a), r.s); var s = sxClone(r.s); fn(s); put(Math.max(r.f, a), Math.min(r.t, b), s); put(Math.min(r.t, b), r.t, r.s); }
  o.runs = out;
}
// Thay chữ [a, b) bằng to. Chữ mới theo kiểu của ký tự ở a
function tySplice(o, a, b, to) {
  var n = to.length, d = n - (b - a), i, r, out = []; function at(p) { if (p <= a) return p; if (p >= b) return p + d; return n === b - a ? p : a + n; }
  o.text = o.text.slice(0, a) + to + o.text.slice(b);
  for (i = 0; i < o.runs.length; i++) { r = o.runs[i]; r = { f: a === b && r.f === a && a > 0 ? a + n : at(r.f), t: a === b && r.t === a ? a + n : at(r.t), s: r.s }; if (r.t > r.f) out.push(r); } o.runs = out; out = [];
  for (i = 0; i < o.paras.length; i++) { r = o.paras[i]; r = { f: at(r.f), t: at(r.t), p: r.p }; if (r.t > r.f) out.push(r); } o.paras = out; tyParas(o);
}
function tyParas(o) { // chia lại thuộc tính đoạn theo từng chỗ xuống dòng cứng
  var out = [], a = 0, l = o.text.split("\r"), i, j, p; for (i = 0; i < l.length; i++) { p = o.paras[0]; for (j = 0; j < o.paras.length; j++) if (o.paras[j].f <= a) p = o.paras[j]; out.push({ f: a, t: a + l[i].length + 1, p: p.p }); a += l[i].length + 1; } o.paras = out; return out;
}
function tyRunAt(o, i) { var j; for (j = 0; j < o.runs.length; j++) if (i >= o.runs[j].f && i < o.runs[j].t) return o.runs[j].s; return o.runs[o.runs.length - 1].s; }

/* ---------- Đọc cho panel ---------- */
var TY_MARK = /^(?:([\u2022\u2013\u2713\u25A0])|(?:\d{1,3}|[A-Za-z]{1,2})\.)\t/;
function tyMark(kind, i) {
  if (kind === "1") return (i + 1) + ".\t"; if (kind === "01") return (i < 9 ? "0" : "") + (i + 1) + ".\t";
  if (kind === "a" || kind === "A") { var s = "", n = i, c = kind === "a" ? 97 : 65; do { s = String.fromCharCode(c + n % 26) + s; n = Math.floor(n / 26) - 1; } while (n >= 0); return s + ".\t"; }
  return kind + "\t";
}
function tyParaRead(l, at) {
  var i, j, k, p, s, m, just, list, first = true;
  for (i = 0; i < l.length; i++) for (p = tyParas(l[i]), j = 0; j < p.length; j++) {
    s = l[i].text.slice(p[j].f, p[j].t - 1); if (!s.length) continue; k = tyEnum(p[j].p, "align"); just = { left: "l", center: "c", right: "r" }[k] || "j"; m = TY_MARK.exec(s); list = m ? (m[1] ? "bullet" : "num") : "";
    if (first) { at.just = just; at.list = list; first = false; continue; } if (at.just !== just) at.just = null; if (at.list !== list) at.list = null;
  }
}
function typeRead() {
  return tyWith("", function (job, t) {
    var at = null, i, j, o, text = [], b; for (i = 0; i < t.l.length; i++) { text.push(t.l[i].text); for (j = 0; j < t.l[i].runs.length; j++) { o = tyOne(t.l[i].runs[j].s); if (at) tyMerge(at, o); else at = o; } }
    tyParaRead(t.l, at); tbRemember(t.l); b = tbRead(t.l); if (b) { at.list = "logo"; at.logo = b; }
    return { ok: true, count: t.l.length, kind: "frame", text: text.join("\r").slice(0, 4000), at: at, full: true, skipped: t.skipped };
  });
}
function typeText() { return tyWith("", function (job, t) { var l = [], i; for (i = 0; i < t.l.length; i++) l.push(t.l[i].text); return { ok: true, kind: "frame", texts: l, skipped: t.skipped }; }); }

/* ---------- Áp ---------- */
function tyFont(ps, fam, sty) { // tên trong chỉ mục có thể khác tên của Photoshop: dò tiếp theo họ và kiểu
  var F = app.fonts, m, i, k; function info(f) { return { ps: f.postScriptName, fam: f.family, sty: f.style }; } function key(a, b) { return (a + "|" + b).toLowerCase().replace(/[\s\-_]+/g, ""); }
  try { k = F.getByName(ps); if (k) return info(k); } catch (e) {} if (!fam) return null;
  m = $.global.__sxFonts; if (!m || m.n !== F.length) { m = { n: F.length, by: {} }; for (i = 0; i < F.length; i++) { try { m.by["$" + key(F[i].family, F[i].style)] = i; } catch (e2) {} } $.global.__sxFonts = m; }
  k = m.by["$" + key(fam, sty)]; return k === undefined ? null : info(F[k]);
}
function tyFigName(was, f) { // bốn nút số chung một thuộc tính
  var old = was.old, lin = was.lin, tab = was.tab, prop = was.prop;
  if (f.onum) { old = true; lin = false; } else if (f.lnum) { lin = true; old = false; } else if (f.onum === false && old) { old = false; prop = false; } else if (f.lnum === false && lin) { lin = false; prop = false; }
  if (f.tnum) { tab = true; prop = false; } else if (f.pnum) { prop = true; tab = false; } else if (f.tnum === false && tab) { tab = false; if (!f.lnum) lin = false; } else if (f.pnum === false && prop) { prop = false; if (!f.lnum) lin = false; }
  if (old) return tab ? "tabularOldStyle" : "proportionalOldStyle"; return tab ? "tabularLining" : (lin || prop ? "proportionalLining" : "normal");
}
function tyFeats(s, f, capsSet) { // sửa bản chép kiểu chữ của một đoạn
  var k, i, bits = tyNum(s, "stylisticSets", 0), v;
  for (k in TY_BOOL) if (sxHas(f, k) && f[k] !== null) s.putBoolean(sxS(TY_BOOL[k]), !!f[k]);
  for (i = 0; i < 20; i++) { k = "ss" + (i < 9 ? "0" : "") + (i + 1); if (sxHas(f, k) && f[k] !== null) bits = f[k] ? bits | (1 << i) : bits & ~(1 << i); } s.putInteger(sxS("stylisticSets"), bits);
  for (k in f) if (/^[olpt]num$/.test(k) && f[k] !== null) tyPut(s, "figureStyle", tyFigName(tyFig(tyEnum(s, "figureStyle")), f));
  v = tyEnum(s, "otbaseline"); if (f.sups) tyPut(s, "otbaseline", "superScript"); else if (f.subs) tyPut(s, "otbaseline", "subScript"); else if ((f.sups === false && v === "superScript") || (f.subs === false && v === "subScript")) tyPut(s, "otbaseline", "normal");
  if (sxHas(f, "smcp") && f.smcp !== null && (f.smcp || !capsSet)) { v = tyEnum(s, "fontCaps"); if (f.smcp) tyPut(s, "fontCaps", "smallCaps"); else if (v === "smallCaps") tyPut(s, "fontCaps", "normal"); }
}
function tyAttrs(p, font) { // phần áp giống nhau cho cả layer, null nếu không có gì
  var d = new ActionDescriptor(), c; function on(k) { return sxHas(p, k) && p[k] !== null; }
  if (font) { d.putString(sxS("fontPostScriptName"), font.ps); d.putString(sxS("fontName"), font.fam); d.putString(sxS("fontStyleName"), font.sty); d.putBoolean(sxS("syntheticBold"), false); d.putBoolean(sxS("syntheticItalic"), false); }
  if (on("size")) tyPt(d, "size", Number(p.size)); if (on("tracking")) d.putInteger(sxS("tracking"), Math.round(p.tracking)); if (on("hs")) d.putDouble(sxS("horizontalScale"), Number(p.hs)); if (on("vs")) d.putDouble(sxS("verticalScale"), Number(p.vs)); if (on("shift")) tyPt(d, "baselineShift", Number(p.shift));
  if (on("leading")) { d.putBoolean(sxS("autoLeading"), p.leading === "auto"); if (p.leading !== "auto") tyPt(d, "leading", Number(p.leading)); }
  if (p.kern) tyPut(d, "autoKern", p.kern === "optical" ? "opticalKern" : (p.kern === "none" ? "manual" : "metricsKern"));
  if (on("caps")) tyPut(d, "fontCaps", p.caps === "all" ? "allCaps" : (p.caps === "small" ? "smallCaps" : "normal")); if (on("pos")) tyPut(d, "baseline", p.pos === "super" ? "superScript" : (p.pos === "sub" ? "subScript" : "normal"));
  if (on("under")) tyPut(d, "underline", p.under ? "underlineOnLeftInVertical" : "underlineOff"); if (on("strike")) tyPut(d, "strikethrough", p.strike ? "xHeightStrikethroughOn" : "strikethroughOff");
  if (p.color && (c = sxColorIn(p.color))) d.putObject(sxS("color"), sxS(c[1]), c[0]); return d.count ? d : null;
}
function typeApply(jobJson) {
  return tyEdit(jobJson, "\u0110\u1ed5i \u0111\u1ecbnh d\u1ea1ng ch\u1eef", function (p, t) {
    var font = null, d, i, j, o, n = 0, err = ""; if (p.ps) { font = tyFont(p.ps, p.fam, p.sty); if (!font) return { ok: false, code: "nofont", name: p.fam ? p.fam + " " + (p.sty || "") : p.ps }; }
    d = tyAttrs(p, font);
    for (i = 0; i < t.l.length; i++) {
      try { if (d) tySend(t.l[i].id, "textStyle", d); if (p.feats) { o = d ? tyLoad(t.l[i].id) : t.l[i]; for (j = 0; j < o.runs.length; j++) tyFeats(o.runs[j].s, p.feats, sxHas(p, "caps")); tyStore(o); } n++; } catch (e) { err = sxErr(e); }
    }
    return n ? { ok: true, done: n, failed: t.l.length - n, error: err, count: n, kind: "frame", skipped: t.skipped } : { ok: false, error: err };
  });
}

/* ---------- Đoạn văn ---------- */
// left, first: theo px-pt người dùng thấy
function tyIndent(pr, left, first) { var d = sxClone(pr.p); d.erase(sxS("impliedStartIndent")); d.erase(sxS("impliedFirstLineIndent")); tyPt(d, "startIndent", left); tyPt(d, "firstLineIndent", first); pr.p = d; }
function tySize(o, i) { var s = tyRunAt(o, i); return tyNum(s, "impliedFontSize", tyNum(s, "size", 12)); }
function tyList(o, kind) { // kind "" là bỏ dấu
  var p = tyParas(o), i, n = 0, m, a, size, list = []; for (i = 0; i < p.length; i++) if (p[i].t - p[i].f > 1) list.push(i);
  for (n = list.length - 1; n >= 0; n--) { p = o.paras; a = p[list[n]].f; m = TY_MARK.exec(o.text.slice(a, p[list[n]].t - 1)); if (m) tySplice(o, a, a + m[0].length, ""); size = tySize(o, a); if (kind) tySplice(o, a, a, tyMark(kind, n)); tyIndent(o.paras[list[n]], kind ? size * 1.4 : 0, kind ? -size * 1.4 : 0); }
  return list.length;
}
function typePara(jobJson) {
  return tyEdit(jobJson, "Paragraph", function (job, t) {
    var i, n = 0, o, d; if (sxHas(job, "list")) tbOff(t.l);
    for (i = 0; i < t.l.length; i++) {
      o = t.l[i]; if (job.just) { d = new ActionDescriptor(); d.putEnumerated(sxS("align"), sxS("alignmentType"), sxS({ l: "left", c: "center", r: "right" }[job.just])); tySend(o.id, "paragraphStyle", d); }
      if (sxHas(job, "list")) { o = tyLoad(o.id); n += tyList(o, job.list); tyStore(o); } else n += o.text.split(/\r+/).length;
    }
    return { ok: true, count: n, skipped: t.skipped };
  });
}

/* ---------- Ngắt dòng theo nghĩa: khoá bằng No Break, chia bằng xuống dòng mềm (giống SV) ---------- */
function tyNoBreak(o) { var l = [], i, k, v; for (i = 0; i < o.runs.length; i++) { v = tyFlag(o.runs[i].s, "noBreak"); for (k = o.runs[i].f; k < o.runs[i].t && k < o.text.length; k++) l[k] = v; } return l; }
function tyWrapSplit(text, nb) { // cụm chữ nào cũng sát dấu cách là do panel khoá, còn lại là người dùng tự đặt
  var o = { keep: [], user: [], hold: [] }, i = 0, j, k, mine, sp;
  while (i < nb.length) {
    o.hold[i] = false; if (!nb[i]) { i++; continue; } j = i; mine = true; sp = []; while (j < nb.length && nb[j]) j++;
    for (k = i; k < j; k++) { if (text.charAt(k) === " ") { sp.push(k); if (k === i || k === j - 1) mine = false; } else if (!((k > i && text.charAt(k - 1) === " ") || (k < j - 1 && text.charAt(k + 1) === " "))) mine = false; }
    if (!sp.length) mine = false; for (k = i; k < j; k++) o.hold[k] = !mine; for (k = 0; k < sp.length; k++) (mine ? o.keep : o.user).push(sp[k]); i = j;
  }
  return o;
}
function tyWrapWant(n, at, hold) { var o = [], i, k; for (i = 0; i < n; i++) o[i] = !!hold[i]; for (i = 0; i < at.length; i++) for (k = at[i] - 1; k <= at[i] + 1; k++) if (k >= 0 && k < n) o[k] = true; return o; }
function tyShape(o) { try { return o.d.getList(sxS("textShape")).getObjectValue(0); } catch (e) { return null; } }
function tyIsBox(o) { var s = tyShape(o); return !!s && sxName(s.getEnumerationValue(sxS("char"))) === "box"; }
function tyRect(o) { var b = tyShape(o).getObjectValue(sxS("bounds")); return [b.getDouble(sxS("left")), b.getDouble(sxS("top")), b.getDouble(sxS("right")), b.getDouble(sxS("bottom"))]; }
function typeWrapRead() {
  return tyWith("", function (job, t) {
    var out = [], i, j, o, s, a, big, w, box, p; // số đo gốc của khung và cỡ chữ gốc cùng hệ, nên layer bị phóng vẫn đúng
    for (i = 0; i < t.l.length && out.length < 30; i++) {
      o = t.l[i]; if (!o.text.length || o.text.length > TY_WRAP_MAX) continue; s = tyWrapSplit(o.text, tyNoBreak(o)); box = tyIsBox(o); w = 0; big = o.runs[0].s;
      for (j = 1; j < o.runs.length; j++) if (tyNum(o.runs[j].s, "size", 0) > tyNum(big, "size", 0)) big = o.runs[j].s;
      if (box) { a = tyRect(o); p = o.paras[0].p; w = a[2] - a[0] - Math.max(0, tyNum(p, "startIndent", 0)) - Math.max(0, tyNum(p, "endIndent", 0)); }
      out.push({ i: String(o.id), text: o.text, area: box, w: sxRound(w), keep: s.keep, user: s.user, hidden: false, ps: tyText(big, "fontPostScriptName"), size: tyNum(big, "size", 12), tracking: tyNum(big, "tracking", 0), hs: tyNum(big, "horizontalScale", 100), caps: tyEnum(big, "fontCaps") === "allCaps" ? "all" : "" });
    }
    return { ok: true, frames: out, skipped: t.skipped };
  });
}
// Còn chữ bị giấu dưới đáy khung không: kéo cao một bản nháp, nét dài thêm là có
function tyOver(id) {
  var a = sxBox(id), n = sxDup(id), o = tyLoad(n), s = tyShape(o), r = tyRect(o), b, l = new ActionList(), d = new ActionDescriptor(), q = s.getObjectValue(sxS("bounds"));
  try { q.putDouble(sxS("bottom"), r[1] + (r[3] - r[1]) * 6 + 200); s.putObject(sxS("bounds"), sxS("rectangle"), q); l.putObject(sxS("textShape"), s); d.putList(sxS("textShape"), l); tySendKey(n, d); b = sxBox(n); } finally { sxRemove(n); }
  if (!a || !b) return 0; return Math.max(0, (b[3] - b[1]) * (b[2] - b[0]) - (a[3] - a[1]) * (a[2] - a[0])) > 2 && (b[3] > a[3] + 1 || b[1] < a[1] - 1 || b[2] > a[2] + 1 || b[0] < a[0] - 1) ? (b[3] - b[1]) - (a[3] - a[1]) : 0;
}
function tyWrapEach(jobJson, label, fn) {
  return tyEdit(jobJson, label, function (job, t) {
    var by = {}, i, j, o, r = { ok: true, count: 0, tall: [], stale: 0 }; for (i = 0; i < t.l.length; i++) by[String(t.l[i].id)] = t.l[i];
    for (i = 0; i < job.frames.length; i++) { j = job.frames[i]; o = by[j.i]; if (!o || o.text !== j.text) { r.stale++; continue; } if (fn(o, j)) r.count++; else r.tall.push(j.i); }
    return !r.count && r.stale ? { ok: false, code: "stale" } : r;
  });
}
function typeWrapKeep(jobJson) {
  return tyWrapEach(jobJson, "Gi\u1eef c\u1ee5m", function (o, j) {
    var now = tyNoBreak(o), want = tyWrapWant(o.text.length, j.at, tyWrapSplit(o.text, now).hold), i = 0, k, was = j.at.length && tyIsBox(o) ? tyOver(o.id) : 0, old = o.runs.slice();
    function nb(v) { return function (s) { s.putBoolean(sxS("noBreak"), v); }; }
    while (i < want.length) { if (!!now[i] === want[i]) { i++; continue; } k = i; while (k < want.length && !!now[k] !== want[k] && want[k] === want[i]) k++; tyOn(o, i, k, nb(want[i])); i = k; }
    tyStore(o); if (j.at.length && tyIsBox(o) && tyOver(o.id) > was + 1) { o.runs = old; tyStore(o); return false; } return true;
  });
}
function typeWrapLines(jobJson) {
  return tyWrapEach(jobJson, "C\u00e2n d\u00f2ng", function (o, j) {
    var on = {}, i, s = "", c; for (i = 0; i < j.at.length; i++) on[j.at[i]] = 1; for (i = 0; i < o.text.length; i++) { c = o.text.charAt(i); s += on[i] && c === " " ? "\x03" : (!on[i] && c === "\x03" ? " " : c); }
    if (s !== o.text) { o.text = s; tyStore(o); } return true;
  });
}

/* ---------- Glyph ---------- */
function typeVariant(jobJson) {
  return tyEdit(jobJson, "\u0110\u1ed5i bi\u1ebfn th\u1ec3 ch\u1eef", function (job, t) {
    var f = {}, i, j, h, n = 0; f[job.tag] = true; for (i = 0; i < job.hits.length; i++) if (!t.l[job.hits[i].i] || t.l[job.hits[i].i].text !== job.hits[i].text) return { ok: false, code: "stale" };
    for (i = 0; i < job.hits.length; i++) { h = job.hits[i]; for (j = 0; j < h.at.length; j++) { tyOn(t.l[h.i], h.at[j][0], h.at[j][0] + h.at[j][1], function (s) { tyFeats(s, f, false); }); n++; } tyStore(t.l[h.i]); }
    return { ok: true, mode: "variant", n: n, count: t.l.length };
  });
}
function typeInsert(jobJson) {
  return tyEdit(jobJson, "Ch\u00e8n k\u00fd t\u1ef1", function (job, t) {
    var f = null, i, o, n; if (job.tag) { f = {}; f[job.tag] = true; }
    for (i = 0; i < t.l.length; i++) { o = t.l[i]; n = o.text.length; tySplice(o, n, n, job.text); if (f) tyOn(o, n, n + job.text.length, function (s) { tyFeats(s, f, false); }); tyStore(o); }
    return { ok: true, mode: "append", count: t.l.length };
  });
}
// job.c: các đường viền, mỗi điểm [x, y, tay vào x, y, tay ra x, y] theo đơn vị font; job.upm
function typeOutline(jobJson) {
  try {
    if (!sxHasDoc()) return sxOut({ ok: false, code: "nodoc" }); var job = sxJob(jobJson), t = tyTargets();
    return sxOut(sxStep("Glyph th\u00e0nh h\u00ecnh", function () {
      var dpi = app.activeDocument.resolution / 72, size = 72 * dpi, color = seFore(), a = sxSheet(), x = (a[0] + a[2]) / 2, y = (a[1] + a[3]) / 2, b, o = t.l[0], s, k, i, j, v, p, subs = [], id;
      if (o) { s = o.runs[0].s; size = tyNum(s, "impliedFontSize", 72) * dpi; color = tyOne(s).color || color; b = sxBox(o.id); if (b) { x = b[2] + size * 0.2; y = b[1] + size * 0.75; } sxSelect([o.id]); } k = size / job.upm;
      for (i = 0; i < job.c.length; i++) { p = []; for (j = 0; j < job.c[i].length; j++) { v = job.c[i][j]; p.push([x + v[0] * k, y - v[1] * k, x + v[2] * k, y - v[3] * k, x + v[4] * k, y - v[5] * k, 0]); } subs.push({ c: 1, p: p }); }
      id = shMake(subs, color, "Glyph"); return { ok: true, count: 1, id: id };
    }));
  } catch (e) { return sxOut({ ok: false, error: sxErr(e) }); }
}

/* ---------- Căn theo nét chữ, Warp ---------- */
function typeAlignInk(jobJson) {
  return tyEdit(jobJson, "C\u0103n theo n\u00e9t ch\u1eef", function (job, t) {
    var l = [], R = null, i, b, dx, dy, d = job.d; for (i = 0; i < t.l.length; i++) { b = sxBox(t.l[i].id); if (!b || sxLocked(t.l[i].id, true)) continue; l.push([t.l[i].id, b]); R = R ? [Math.min(R[0], b[0]), Math.min(R[1], b[1]), Math.max(R[2], b[2]), Math.max(R[3], b[3])] : b.slice(); }
    if (!l.length) return { ok: false, code: "noink" }; if (l.length === 1) R = sxSheet(l[0][0]);
    for (i = 0; i < l.length; i++) { b = l[i][1]; dx = d === "l" ? R[0] - b[0] : (d === "r" ? R[2] - b[2] : (d === "c" ? (R[0] + R[2] - b[0] - b[2]) / 2 : 0)); dy = d === "t" ? R[1] - b[1] : (d === "b" ? R[3] - b[3] : (d === "l" || d === "r" || d === "c" ? 0 : (R[1] + R[3] - b[1] - b[3]) / 2)); if (dx || dy) sxMove(l[i][0], Math.round(dx), Math.round(dy)); }
    return { ok: true, count: l.length, skipped: t.l.length - l.length };
  });
}
function typeSnap() { return sxOut({ ok: false, code: "offline" }); } // Photoshop không có Snap to Glyph, panel ẩn hàng này
function typeEnvelope(jobJson) { // job.k: tên kiểu Warp Text, "off" là bỏ
  return tyEdit(jobJson, "Warp Text", function (job, t) {
    var i, d, w, k = job.k === "off" ? "warpNone" : job.k;
    for (i = 0; i < t.l.length; i++) { d = new ActionDescriptor(); w = new ActionDescriptor(); w.putEnumerated(sxS("warpStyle"), sxS("warpStyle"), sxS(k)); w.putDouble(sxS("warpValue"), k === "warpNone" ? 0 : 50); w.putDouble(sxS("warpPerspective"), 0); w.putDouble(sxS("warpPerspectiveOther"), 0); w.putEnumerated(sxS("warpRotate"), sxS("orientation"), sxS("horizontal")); d.putObject(sxS("warp"), sxS("warp"), w); tySendKey(t.l[i].id, d); }
    return { ok: true, count: t.l.length };
  });
}

/* ---------- Đổi nhanh chữ số ---------- */
var TS_CACHE = null;
function tsDocKey() { var d = app.activeDocument; return String(d.id) + ":" + d.name; }
function textSwapRead(jobJson) {
  try {
    var job = sxJob(jobJson), scope = job.scope || "sel", ids = [], out = [], skipped = 0, all, r, b, i, o; if (!sxHasDoc()) return sxOut({ ok: false, code: "nodoc" });
    if (scope === "sel") ids = sxDeep([3]); else { all = sxAll(); r = scope === "artboard" ? sxSheet() : null; for (i = 0; i < all.length; i++) { if (all[i].kind !== 3) continue; if (r) { b = sxBox(all[i].id); if (!b || b[2] < r[0] || b[0] > r[2] || b[3] < r[1] || b[1] > r[3]) continue; } ids.push(all[i].id); } }
    TS_CACHE = { doc: tsDocKey(), stamp: String(new Date().getTime()), ids: [] };
    for (i = 0; i < ids.length; i++) { if (sxLocked(ids[i])) { skipped++; continue; } o = tyLoad(ids[i]); if (!o) continue; out.push({ i: TS_CACHE.ids.length, text: o.text }); TS_CACHE.ids.push(ids[i]); }
    if (scope === "sel" && !out.length) return sxOut({ ok: false, code: "nosel", skipped: skipped });
    return sxOut({ ok: true, docKey: TS_CACHE.doc, stamp: TS_CACHE.stamp, kind: "frames", frames: out, skipped: skipped });
  } catch (e) { return sxOut({ ok: false, error: sxErr(e) }); }
}
function textSwapApply(jobJson) {
  try {
    var job = sxJob(jobJson), c = TS_CACHE, sel, r; if (!sxHasDoc()) return sxOut({ ok: false, code: "nodoc" }); if (!c || c.stamp !== job.stamp) return sxOut({ ok: false, code: "stale" }); if (c.doc !== tsDocKey() || job.docKey !== c.doc) return sxOut({ ok: false, code: "doc-changed" });
    sel = sxSelected();
    r = sxStep("\u0110\u1ed5i ch\u1eef nhanh", function () {
      var out = { ok: true, done: 0, chars: 0, failed: [] }, i, k, f, o, h; for (i = 0; i < (job.frames || []).length; i++) {
        f = job.frames[i]; try { o = tyLoad(c.ids[f.i]); } catch (e) { o = null; } if (!o) { out.failed.push({ i: f.i, code: "stale" }); continue; } if (o.text !== f.text) { out.failed.push({ i: f.i, code: "text-changed" }); continue; }
        try { h = f.changes || []; for (k = h.length - 1; k >= 0; k--) { tySplice(o, h[k].s, h[k].e, h[k].to); out.chars += h[k].e - h[k].s; } tyStore(o); out.done++; } catch (e2) { out.failed.push({ i: f.i, code: "failed", error: sxErr(e2) }); }
      }
      sxReselect(sel); return out;
    });
    TS_CACHE = null; return sxOut(r);
  } catch (e3) { return sxOut({ ok: false, error: sxErr(e3) }); }
}
