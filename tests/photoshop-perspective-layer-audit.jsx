// Live check of the layer source in jsx/perspective-draw.jsx. Run inside Photoshop (File > Scripts > Browse, or COM DoJavaScriptFile).
// Uses its own scratch document only, closes it without saving and restores the active document. Ends with "AUDIT PASS" or "AUDIT FAIL".
#target photoshop
(function () {
    var report = [], failed = 0;
    function check(ok, text) { report.push((ok ? 'ok   ' : 'FAIL ') + text); if (!ok) failed += 1; }
    var app_ = new File($.fileName).parent.parent + '/src/app';
    var loaded = $._ext_PERSPECTIVE;
    $.evalFile(new File(app_ + '/jsx/perspective-draw.jsx'));
    var PD = $._ext_PERSPECTIVE;
    var original = app.documents.length ? app.activeDocument : null, docsBefore = app.documents.length;
    var units = app.preferences.rulerUnits, dialogs = app.displayDialogs, doc = null, step = '';

    function box(layer) { var b = layer.bounds; return [b[0].as('px'), b[1].as('px'), b[2].as('px'), b[3].as('px')].join(','); }
    function paint(name, x0, y0, x1, y1, r) {
        var layer = doc.artLayers.add(), c = new SolidColor();
        c.rgb.red = r; c.rgb.green = 40; c.rgb.blue = 90;
        layer.name = name;
        doc.selection.select([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
        doc.selection.fill(c);
        doc.selection.deselect();
        return layer;
    }
    // Exports the selected layer and places it back unwarped, as the window does.
    function roundTrip(label, layer, border) {
        step = label;
        doc.activeLayer = layer;
        var before = box(layer), mode = layer.blendMode === BlendMode.PASSTHROUGH ? BlendMode.NORMAL : layer.blendMode, // groups only
            look = [layer.opacity, mode, !!layer.grouped].join(), states = doc.historyStates.length;
        var thumb = PD.thumbnail(300, true).split('|');
        check(thumb.length === 6 && decodeURIComponent(thumb[5]) === layer.name, label + ': preview names the layer');
        var full = PD.exportFull(Number(thumb[4])).split('|');
        check(full.length === 4 && Number(full[3]) === doc.id, label + ': export');
        check(app.activeDocument === doc && doc.historyStates.length - states <= 1, label + ': export leaves the document alone');
        states = doc.historyStates.length;
        PD.run({ v: 2, width: 600, height: 400, filePath: full[0], borderAction: border || 'none', docId: doc.id, layerId: Number(thumb[4]) });
        var out = doc.activeLayer;
        check(doc.historyStates.length - states === 1, label + ': one undo step');
        check(out.name === PD.LAYER_NAME && out.visible && !layer.visible, label + ': result shown, source hidden');
        check(border || box(out) === before, label + ': same place (' + before + ' -> ' + box(out) + ')');
        check([out.opacity, out.blendMode, !!out.grouped].join() === look, label + ': look kept (' + look + ')');
        check(out.parent === layer.parent, label + ': same group');
        var siblings = layer.parent.layers, i;
        for (i = 0; i < siblings.length; i += 1) if (siblings[i] === layer) break;
        check(i > 0 && siblings[i - 1] === out, label + ': directly above the source');
        new File(thumb[0]).remove();
        return out;
    }

    try {
        app.preferences.rulerUnits = Units.PIXELS;
        app.displayDialogs = DialogModes.NO;
        doc = app.documents.add(600, 400, 72, 'SCCTLM perspective audit', NewDocumentMode.RGB, DocumentFill.WHITE);
        var photo = paint('\u1EA2nh n\u1EC1n | 1', 50, 60, 420, 300, 200);
        photo.opacity = 70;
        photo.blendMode = BlendMode.MULTIPLY;
        var text = paint('Text', 10, 10, 90, 40, 10);
        roundTrip('layer', photo);
        check(doc.layers[0] === text, 'text stays on top');

        var clipped = paint('Clipped', 100, 100, 200, 200, 90);
        clipped.move(text, ElementPlacement.PLACEAFTER);
        clipped.grouped = true;
        roundTrip('clipped layer', clipped);

        var set = doc.layerSets.add();
        var inner = paint('Inner', 300, 200, 500, 390, 120);
        if (inner.parent !== set) inner.move(set, ElementPlacement.INSIDE);
        roundTrip('layer in a group', inner);
        inner.visible = true;
        roundTrip('group', set);

        roundTrip('background + content-aware', doc.backgroundLayer, 'contentAware');

        step = 'empty layer';
        doc.activeLayer = doc.artLayers.add();
        check(PD.thumbnail(300, true) === 'SCCTLM_BAD_LAYER', 'empty layer refused');
        step = 'whole image';
        check(PD.thumbnail(300).split('|').length === 4, 'whole-image preview still works');
        check(/^tmp:\d+:\d+$/.test(PD.identity()), 'unsaved document identity: ' + PD.identity());
    } catch (e) {
        check(false, step + ': ' + e + ' (line ' + e.line + ')');
    } finally {
        if (doc) { try { doc.close(SaveOptions.DONOTSAVECHANGES); } catch (e1) { check(false, 'close: ' + e1); } }
        check(app.documents.length === docsBefore, 'no document left open');
        if (original) app.activeDocument = original;
        app.preferences.rulerUnits = units;
        app.displayDialogs = dialogs;
        if (loaded) $._ext_PERSPECTIVE = loaded;
    }
    report.push(failed ? 'AUDIT FAIL' : 'AUDIT PASS');
    return report.join('\n');
}());
