// Live check for the engine behind the Cong cu and Font tabs (src/app/sv/jsx). Run inside Photoshop (COM DoJavaScriptFile or File > Scripts > Browse).
// The engine is loaded at the top level, the way the panel does it.
// Refuses to run while any open document has unsaved changes; works on its own temporary documents.
$.evalFile(new File(new File($.fileName).parent.parent + '/src/app/sv/jsx/engine.jsx'));
$.evalFile(new File(new File($.fileName).parent.parent + '/src/app/sv/font-lab/jsx/font-engine.jsx'));
(function () {
    var i, out = [], units = app.preferences.rulerUnits, types = app.preferences.typeUnits, dialogs = app.displayDialogs, back = null, doc = null, bad = 0;
    for (i = 0; i < app.documents.length; i += 1) if (!app.documents[i].saved) return 'UNSAVED, not run: ' + app.documents[i].name;
    if (app.documents.length) back = app.activeDocument;
    function T(name, fn) {
        var r; try { r = fn(); } catch (e) { r = 'ERROR line ' + e.line + ' ' + (e.fileName ? new File(e.fileName).name : '') + ': ' + String(e.message).slice(0, 200); }
        if (r !== true) bad += 1; out.push((r === true ? 'ok   ' : 'FAIL ') + name + (r === true ? '' : ' -> ' + r));
    }
    function call(fn, job) { var r = JSON.parse(job === undefined ? fn() : fn(JSON.stringify(job))); return r; }
    function good(r) { return r.ok ? true : JSON.stringify(r); }
    function near(a, b, tol) { return Math.abs(a - b) <= (tol || 1); }
    function box(l) { return sxBox(l.id); }
    function newDoc(res, mode) { doc = app.documents.add(UnitValue(1000, 'px'), UnitValue(1000, 'px'), res || 144, 'scctlm-sv-audit', mode || NewDocumentMode.RGB); return doc; }
    function done() { if (doc) doc.close(SaveOptions.DONOTSAVECHANGES); doc = null; }
    function square(x, y, w, name) { var p = [[x, y], [x + w, y], [x + w, y + w], [x, y + w]], j; for (j = 0; j < 4; j += 1) p[j] = [p[j][0], p[j][1], p[j][0], p[j][1], p[j][0], p[j][1], 0]; shMake([{ c: 1, p: p }], 'rgb:200,30,10', name); return doc.activeLayer; }
    function text(s, x, y, size, w, h) {
        var l = doc.artLayers.add(), t; l.kind = LayerKind.TEXT; t = l.textItem;
        if (w) { t.kind = TextType.PARAGRAPHTEXT; t.width = UnitValue(w, 'pt'); t.height = UnitValue(h, 'pt'); }
        t.contents = s; t.font = 'ArialMT'; t.size = UnitValue(size, 'pt'); t.position = [UnitValue(x, 'px'), UnitValue(y, 'px')]; return l;
    }
    function at() { return call(typeRead).at; }
    function names() { var a = [], j; for (j = 0; j < doc.layers.length; j += 1) a.push(doc.layers[j].name); return a.join(','); }
    try {
        app.displayDialogs = DialogModes.NO; app.preferences.rulerUnits = Units.PIXELS; app.preferences.typeUnits = TypeUnits.POINTS;
        newDoc();
        T('math loaded', function () { return typeof alignComputeDeltas === 'function' && typeof Superellipse === 'object'; });

        // ---- Align
        var a = square(100, 100, 100, 'A'), b = square(400, 330, 60, 'B'), c = square(700, 610, 40, 'C');
        T('align left', function () { sxSelect([a.id, b.id, c.id]); var r = call(engineAlignObjects, { op: 'left', alignTo: 'selection' }); return !r.ok ? JSON.stringify(r) : box(a)[0] === 100 && box(b)[0] === 100 && box(c)[0] === 100 ? true : [box(a), box(b), box(c)].join(' | '); });
        T('align bottom to canvas', function () { sxSelect([a.id]); var r = call(engineAlignObjects, { op: 'bottom', alignTo: 'artboard' }); return near(box(a)[3], 1000, 0) ? true : JSON.stringify(r) + box(a); });
        T('align top moves up, not down', function () { sxSelect([a.id, b.id, c.id]); call(engineAlignObjects, { op: 'top', alignTo: 'selection' }); return box(a)[1] === 330 && box(c)[1] === 330 ? true : [box(a), box(b), box(c)].join(' | '); });
        T('selection kept', function () { return sxSelected().length === 3; });

        // ---- Super Icon
        T('super icon inspect', function () { sxSelect([a.id]); var r = call(superellipseInspect); return r.ok && r.count === 1 && near(r.w, 100, 0.1) ? true : JSON.stringify(r); });
        T('super icon apply', function () { var r = call(superellipseApply, { mode: 'whole', n: 5, r: 0, prec: 'std', inherit: true, keepOriginal: false }), n = shRead(a.id); return r.ok && r.done === 1 && n[0].p.length >= 4 && near(box(a)[2] - box(a)[0], 100, 1) ? true : JSON.stringify(r) + ' ' + n[0].p.length + ' ' + box(a); });
        T('super icon reads itself', function () { var r = call(superellipseInspect); return r.tagged === 1 && r.canRestore === 1 && r.params.n === 5 ? true : JSON.stringify(r); });
        T('super icon restore', function () { var r = call(superellipseRestore), n = shRead(a.id); return r.ok && r.restored === 1 && n[0].p.length === 4 ? true : JSON.stringify(r) + n[0].p.length; });
        T('super icon keep original', function () { sxSelect([b.id]); var k = doc.layers.length, r = call(superellipseApply, { mode: 'whole', n: 3, r: 0, prec: 'std', inherit: false, keepOriginal: true }); return r.ok && doc.layers.length === k + 1 ? true : JSON.stringify(r); });
        T('super icon create', function () { var r = call(superellipseCreate, { mode: 'whole', n: 5, r: 0, prec: 'std', sizes: [120, 60] }); return r.ok && r.done === 2 && doc.activeLayer.kind === LayerKind.SOLIDFILL ? true : JSON.stringify(r); });
        T('no path left behind', function () { for (var j = 0; j < doc.pathItems.length; j += 1) if (doc.pathItems[j].kind === PathKind.WORKPATH) return doc.pathItems[j].name; return true; });

        // ---- QR
        var mods = [], x, y; for (x = 0; x < 21; x += 1) for (y = 0; y < 21; y += 1) if ((x * 7 + y * 3) % 2) mods.push({ t: 'r', k: 'mod', x: x, y: y, w: 1, h: 1, r: [0.3, 0.3, 0.3, 0.3] });
        mods.push({ t: 'ring', k: 'eye', o: { x: 0, y: 0, w: 7, h: 7, r: [2, 2, 2, 2] }, i: { x: 1, y: 1, w: 5, h: 5, r: [1, 1, 1, 1] } });
        T('qr with logo from selection', function () {
            sxSelect([c.id]); var r = call(qrCreate, { size: 21, margin: 2, mm: 40, bg: true, shapes: mods, colors: { mod: '#112233', eye: '#aa0000' }, logo: { use: true, source: 'selection', shape: 'square', box: { x: 8, y: 8, w: 5, h: 5 } }, meta: { t: 'x' } }), g = doc.activeLayer, s = box(g), side = 40 / 25.4 * 144;
            return r.ok && r.logo === 'vector' && g.typename === 'LayerSet' && g.layers.length === 4 && near(s[2] - s[0], side, 2) && g.layers[0].name === 'QR Logo' && sxTag(g.id).qr.t === 'x' ? true : JSON.stringify(r) + ' ' + g.typename + ' ' + s + ' side=' + side + ' ' + (g.layers ? g.layers.length + g.layers[0].name : '');
        });
        T('qr pinned logo', function () { sxSelect([c.id]); var p = call(qrCaptureSelection), r; if (!p.ok || !p.svg) return JSON.stringify(p); r = call(qrCreate, { size: 21, margin: 0, mm: 20, bg: false, shapes: mods, colors: { mod: '#000000' }, logo: { use: true, source: 'pinned', shape: 'circle', box: { x: 8, y: 8, w: 5, h: 5 } } }); return r.ok && r.logo === 'vector' ? true : JSON.stringify(r); });
        T('one undo step', function () { var n = doc.layers.length; doc.activeHistoryState = doc.historyStates[doc.historyStates.length - 2]; return doc.layers.length === n - 1 ? true : doc.layers.length + ' of ' + n; });
        done();

        // ---- Text, on a 300 ppi file so points and pixels differ
        newDoc(300);
        var t = text('Uu dai lon\rGiam 50%\rMua ngay', 100, 200, 12);
        T('read', function () { sxSelect([t.id]); var r = call(typeRead); return r.ok && r.count === 1 && near(r.at.size, 12, 0.01) && r.at.ps === 'ArialMT' && r.text.split('\r').length === 3 ? true : JSON.stringify(r); });
        T('size, tracking, colour', function () { var r = call(typeApply, { size: 20, tracking: 40, color: 'rgb:10,120,200' }), o = at(); return near(o.size, 20, 0.01) && o.tracking === 40 && /^rgb:10,1(19|20)/.test(o.color.replace(/\.\d+/g, '')) ? true : JSON.stringify(r) + JSON.stringify(o); });
        T('leading, shift, scale', function () { call(typeApply, { leading: 30, shift: 3, hs: 90, vs: 110 }); var o = at(); return near(o.leading, 30, 0.01) && near(o.shift, 3, 0.01) && near(o.hs, 90, 0.1) && near(o.vs, 110, 0.1) ? true : JSON.stringify(o); });
        T('leading back to auto', function () { call(typeApply, { leading: 'auto', shift: 0, hs: 100, vs: 100 }); var o = at(); return o.leading === 'auto' ? true : JSON.stringify(o); });
        T('font', function () { var r = call(typeApply, { ps: 'Arial-BoldMT', fam: 'Arial', sty: 'Bold' }), o = at(); return r.ok && o.ps === 'Arial-BoldMT' && near(o.size, 20, 0.01) ? true : JSON.stringify(r) + JSON.stringify(o); });
        T('missing font is named', function () { return call(typeApply, { ps: 'NoSuchFont-X', fam: 'NoSuch', sty: 'X' }).code === 'nofont'; });
        T('kern', function () { call(typeApply, { kern: 'optical' }); var o = at().kern; call(typeApply, { kern: 'none' }); var n = at().kern; call(typeApply, { kern: 'metrics' }); return o === 'optical' && n === 'none' && at().kern === 'metrics' ? true : o + n + at().kern; });
        T('caps, underline, strike, superscript', function () { call(typeApply, { caps: 'all', under: true, strike: true, pos: 'super' }); var o = at(), r; r = o.caps === 'all' && o.under && o.strike && o.pos === 'super'; call(typeApply, { caps: '', under: false, strike: false, pos: '' }); var n = at(); return r && n.caps === '' && !n.under && !n.strike && n.pos === '' ? true : JSON.stringify(o) + JSON.stringify(n); });
        T('features', function () { call(typeApply, { feats: { liga: true, dlig: true, ss02: true, onum: true, tnum: true, swsh: true, frac: true } }); var f = at().feats; return f.liga && f.dlig && f.ss02 && !f.ss01 && f.onum && f.tnum && f.swsh && f.frac ? true : JSON.stringify(f); });
        T('features off, size untouched', function () { call(typeApply, { feats: { dlig: false, ss02: false, onum: false, tnum: false, swsh: false, frac: false } }); var o = at(), f = o.feats; return !f.dlig && !f.ss02 && !f.onum && !f.tnum && !f.swsh && near(o.size, 20, 0.01) ? true : JSON.stringify(o); });
        T('figures', function () {
            var o = [], steps = [{ lnum: true }, { tnum: true }, { tnum: false }, { pnum: true }, { onum: true }, { onum: false }, { calt: true }], j, f;
            for (j = 0; j < steps.length; j += 1) { call(typeApply, { feats: steps[j] }); f = at().feats; o.push((f.onum ? 'o' : '') + (f.lnum ? 'l' : '') + (f.tnum ? 't' : '') + (f.pnum ? 'p' : '') + (f.calt ? 'c' : '')); }
            return o.join(',') === 'lp,lt,,lp,op,,c' ? true : o.join(',');
        });
        T('paragraph align', function () { call(typePara, { just: 'c' }); var c1 = at().just; call(typePara, { just: 'l' }); return c1 === 'c' && at().just === 'l' ? true : c1; });
        T('list', function () { var r = call(typePara, { list: '1' }), s = t.textItem.contents, o = at(); if (!r.ok || o.list !== 'num' || s.indexOf('2.\tGiam') < 0) return JSON.stringify(r) + JSON.stringify(o) + s; call(typePara, { list: '' }); return t.textItem.contents === 'Uu dai lon\rGiam 50%\rMua ngay' ? true : t.textItem.contents; });
        T('variant on some letters only', function () { var s = t.textItem.contents, r = call(typeVariant, { tag: 'ss01', hits: [{ i: 0, text: s, at: [[0, 2]] }] }); return r.ok && at().feats.ss01 === null ? true : JSON.stringify(r) + JSON.stringify(at().feats); });
        T('insert', function () { var r = call(typeInsert, { text: '\u2192' }); return r.ok && /\u2192$/.test(t.textItem.contents) ? true : JSON.stringify(r) + t.textItem.contents; });
        T('quick swap keeps styles', function () { var r = call(textSwapRead, { scope: 'sel' }), s = r.frames[0].text, p = s.indexOf('50'), w; w = call(textSwapApply, { stamp: r.stamp, docKey: r.docKey, frames: [{ i: 0, text: s, changes: [{ s: p, e: p + 2, to: '1250' }] }] }); return w.ok && w.done === 1 && t.textItem.contents.indexOf('Giam 1250%') > 0 && near(at().size, 20, 0.01) ? true : JSON.stringify(w) + t.textItem.contents; });
        T('swap whole file', function () { var r = call(textSwapRead, { scope: 'doc' }); return r.ok && r.frames.length === 1 ? true : JSON.stringify(r); });
        T('envelope', function () { var h = box(t)[3] - box(t)[1], r = call(typeEnvelope, { k: 'warpArc' }), n = box(t)[3] - box(t)[1]; if (!r.ok || near(h, n, 2)) return JSON.stringify(r) + h + '>' + n; call(typePara, { list: '1' }); call(typePara, { list: '' }); if (!near(box(t)[3] - box(t)[1], n, 3)) return 'warp lost by an edit'; r = call(typeEnvelope, { k: 'off' }); return near(box(t)[3] - box(t)[1], h, 2) ? true : 'not removed'; });
        T('align ink to canvas', function () { var r = call(typeAlignInk, { d: 'l' }); return near(box(t)[0], 0, 1) ? true : JSON.stringify(r) + box(t); });
        T('outline', function () { var r = call(typeOutline, { upm: 1000, c: [[[0, 0, 0, 0, 0, 0], [500, 0, 500, 0, 500, 0], [500, 700, 500, 700, 500, 700]]] }); return r.ok && doc.activeLayer.kind === LayerKind.SOLIDFILL && doc.activeLayer.name === 'Glyph' ? true : JSON.stringify(r); });

        // ---- Scaled layer: the size the user sees must stay
        var z = text('Phong to', 100, 500, 10); z.resize(200, 200, AnchorPosition.TOPLEFT);
        T('scaled layer', function () { sxSelect([z.id]); var o = at(); if (!near(o.size, 20, 0.05)) return 'read ' + o.size; call(typeApply, { size: 30 }); o = at(); if (!near(o.size, 30, 0.05)) return 'set ' + o.size; var h = box(z); z.textItem.antiAliasMethod = AntiAlias.CRISP; call(typeApply, { feats: { liga: false } }); return near(at().size, 30, 0.05) && near(box(z)[2], h[2], 2) && z.textItem.antiAliasMethod === AntiAlias.CRISP ? true : 'edit changed it ' + at().size + ' ' + h + ' > ' + box(z) + ' ' + z.textItem.antiAliasMethod; });

        var vt = text('Doc', 700, 100, 12); vt.textItem.direction = Direction.VERTICAL;
        T('vertical text stays vertical', function () { sxSelect([vt.id]); call(typePara, { list: '1' }); call(typePara, { list: '' }); var q = box(vt); return vt.textItem.direction === Direction.VERTICAL && q[3] - q[1] > q[2] - q[0] ? true : String(vt.textItem.direction) + q; });

        // ---- Font Lab
        var m = text('Hai font', 500, 800, 12), F = function (fn, job) { return JSON.parse(job ? fn(JSON.stringify(job)) : fn()); };
        T('font lab selection', function () { sxSelect([m.id, z.id]); var r = F(fontLabSelectionInfo); return r.count === 2 ? true : JSON.stringify(r); });
        T('font lab apply', function () { var s = z.textItem.size.as('pt'), q = box(z), r = F(fontLabApply, { ps: 'TimesNewRomanPSMT', fam: 'Times New Roman', sty: 'Regular' }); return r.ok && r.count === 2 && m.textItem.font === 'TimesNewRomanPSMT' && near(at().size === null ? 0 : 0, 0) && near(box(z)[3] - box(z)[1], q[3] - q[1], 12) && sxSelected().length === 2 ? true : JSON.stringify(r) + s + ' ' + q + ' > ' + box(z); });
        T('font lab in document', function () { var r = F(fontLabDocFonts), k, n = 0; for (k = 0; k < r.fonts.length; k += 1) if (r.fonts[k].name === 'TimesNewRomanPSMT') n = r.fonts[k].count; return r.ok && n === 2 ? true : JSON.stringify(r); });
        T('font lab replace', function () { var r = F(fontLabReplace, { from: 'TimesNewRomanPSMT', to: 'ArialMT', fam: 'Arial', sty: 'Regular' }); return r.ok && r.count === 2 && m.textItem.font === 'ArialMT' ? true : JSON.stringify(r); });
        T('font lab leaves mixed layers alone and says so', function () { sxSelect([m.id]); var o = tyLoad(m.id); tyOn(o, 0, 3, function (s) { s.putString(sxS('fontPostScriptName'), 'TimesNewRomanPSMT'); s.putString(sxS('fontName'), 'Times New Roman'); s.putString(sxS('fontStyleName'), 'Regular'); }); tyStore(o); var r = F(fontLabReplace, { from: 'TimesNewRomanPSMT', to: 'Arial-BoldMT', fam: 'Arial', sty: 'Bold' }); return r.ok && r.count === 0 && r.mixed === 1 ? true : JSON.stringify(r); });
        T('font lab select', function () { var r = F(fontLabSelectByFont, { name: 'ArialMT' }); return r.ok && r.count >= 2 && sxSelected().length === r.count ? true : JSON.stringify(r) + sxSelected().length; });
        T('font lab list', function () { var r = F(fontLabList, {}); return r.ok ? true : JSON.stringify(r).slice(0, 200); });

        // ---- Wrap
        var w = text('Khuyen mai mung ngay Quoc te Thieu nhi cho ca gia dinh', 100, 650, 10, 90, 80), W = null;
        T('wrap read', function () { sxSelect([w.id]); var r = call(typeWrapRead); W = r.frames && r.frames[0]; return W && W.area && near(W.w, 90, 0.5) && near(W.size, 10, 0.01) ? true : JSON.stringify(r); });
        T('keep words together', function () { var p = W.text.indexOf(' te'), r = call(typeWrapKeep, { frames: [{ i: W.i, text: W.text, at: [p] }] }), n = call(typeWrapRead).frames[0]; return r.count === 1 && n.keep.length === 1 && n.keep[0] === p && near(n.size, 10, 0.01) ? true : JSON.stringify(r) + JSON.stringify(n); });
        T('release', function () { call(typeWrapKeep, { frames: [{ i: W.i, text: W.text, at: [] }] }); return call(typeWrapRead).frames[0].keep.length === 0; });
        T('balance lines', function () { var p = W.text.indexOf(' ngay'), r = call(typeWrapLines, { frames: [{ i: W.i, text: W.text, at: [p] }] }), n = call(typeWrapRead).frames[0]; if (r.count !== 1 || n.text.charAt(p) !== '\x03') return JSON.stringify(r) + n.text.charCodeAt(p); call(typeWrapLines, { frames: [{ i: W.i, text: n.text, at: [] }] }); return call(typeWrapRead).frames[0].text === W.text; });
        done();

        // ---- Logo bullets
        newDoc(300);
        var logo = square(800, 100, 80, 'Logo'), u = text('Mien phi giao hang\rDoi tra 7 ngay\rTang qua', 100, 300, 14), G = null, base = null;
        T('bullet from a layer', function () {
            sxSelect([logo.id]); var p = call(typeBulletCapture), r; if (!p.ok || !p.vector) return JSON.stringify(p); sxSelect([u.id]); base = box(u);
            r = call(typeBulletSet, { id: 'k1', pin: p.pin, size: 100, gap: 0.4, dy: 0, tint: false }); if (!r.ok || r.count !== 3) return JSON.stringify(r);
            G = doc.layerSets[0]; var l = [box(G.layers[0]), box(G.layers[1]), box(G.layers[2])], tx = box(u), cap = 0.7 * 14 * 300 / 72;
            return G.layers.length === 3 && near(l[0][3] - l[0][1], cap, 2) && l[0][2] < tx[0] + 2 && near(l[2][3] - l[0][3], 2 * (l[1][3] - l[0][3]), 2) ? true : JSON.stringify(r) + ' logos ' + l.join(' | ') + ' text ' + tx + ' cap ' + cap;
        });
        T('bullet read back', function () { sxSelect([u.id]); var o = at(); return o.list === 'logo' && o.logo && o.logo.id === 'k1' && !o.logo.stale ? true : JSON.stringify(o.logo) + o.list; });
        T('bullet goes stale when text moves on', function () { u.textItem.contents = u.textItem.contents + '\rThem dong'; sxSelect([u.id]); return at().logo.stale === true; });
        T('bullet update', function () { var r = call(typeBulletSet, { id: 'k1', size: 100, gap: 0.4, dy: 0, tint: true }); return r.ok && r.count === 4 && r.again && doc.layerSets.length === 1 && sxProp(doc.layerSets[0].layers[0].id, 'layerEffects') ? true : JSON.stringify(r) + names(); });
        T('bullet off', function () { sxSelect([u.id]); var r = call(typeBulletOff); return r.ok && r.count === 4 && doc.layerSets.length === 0 && near(box(u)[0], base[0], 1) ? true : JSON.stringify(r) + names() + box(u) + ' was ' + base; });
        T('bullet from svg', function () { var r = call(typeBulletSet, { id: 'k2', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><path d="M0 0H20V10H0Z" fill="#00aa55"/></svg>', size: 100, gap: 0.4, dy: 0, tint: false }); return r.ok && r.count === 4 ? true : JSON.stringify(r); });
        done();
        newDoc(72, NewDocumentMode.CMYK);
        T('cmyk ink', function () { var r = call(qrCreate, { size: 21, margin: 0, mm: 100, bg: false, shapes: mods, colors: { mod: '#000000' } }), g = doc.activeLayer; return r.ok && shColor(g.layers[g.layers.length - 1].id) === 'cmyk:0,0,0,100' ? true : JSON.stringify(r) + shColor(g.layers[g.layers.length - 1].id); });
        done();
    } catch (e) { out.push('STOPPED line ' + e.line + ': ' + e.message); bad += 1; } finally {
        try { done(); } catch (e1) { out.push('temporary document still open'); }
        app.preferences.rulerUnits = units; app.preferences.typeUnits = types; app.displayDialogs = dialogs; if (back) app.activeDocument = back;
    }
    return out.join('\n') + '\n' + (bad ? bad + ' problem(s)' : 'ALL OK');
}());
