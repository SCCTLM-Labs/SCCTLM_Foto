// Live check for jsx/box-grid.jsx. Run inside Photoshop (COM DoJavaScriptFile or File > Scripts > Browse).
// Refuses to run while any open document has unsaved changes; works on its own temporary document.
(function () {
    var i, out = [], units = app.preferences.rulerUnits, dialogs = app.displayDialogs, back, doc = null, api, g, info, first, r, d;
    for (i = 0; i < app.documents.length; i += 1) if (!app.documents[i].saved) return 'UNSAVED, not run: ' + app.documents[i].name;
    back = app.documents.length ? app.activeDocument : null;
    function check(name, ok, more) { out.push((ok ? 'ok   ' : 'FAIL ') + name + (more ? ' (' + more + ')' : '')); }
    function part(name, rgb, subs, dash) { return { name: name, rgb: rgb, subs: subs, width: 2, opacity: 60, dash: dash || [] }; }
    function spec(state, replace) {
        return { doc: doc.id, width: 1500, height: 1000, replace: replace, state: state, parts: [
            part('Truc X', [255, 90, 82], [[[0, 100, 0, 100, 0, 100], [1500, 300, 1500, 300, 1500, 300]], [[0, 500, 0, 500, 400, 350], [1500, 500, 1100, 350, 1500, 500]]]),
            part('Chan troi', [255, 255, 255], [[[0, 250, 0, 250, 0, 250], [1500, 250, 1500, 250, 1500, 250]]], [5, 4]),
            part('Khoi hop', [47, 209, 154], [[[400, 400, 400, 400, 400, 400], [900, 600, 900, 600, 900, 600]]])] };
    }
    try {
        app.displayDialogs = DialogModes.NO;
        app.preferences.rulerUnits = Units.PIXELS;
        $.evalFile(new File(new File($.fileName).parent.parent + '/src/app/jsx/box-grid.jsx'));
        api = $._ext_BOXGRID;
        doc = app.documents.add(UnitValue(1500, 'px'), UnitValue(1000, 'px'), 300, 'scctlm-box-grid', NewDocumentMode.RGB);
        first = doc.activeLayer;
        doc.selection.select([[10, 10], [200, 10], [200, 200], [10, 200]]);
        api.run(spec('{"v":1}', 0));
        g = doc.layers[0];
        check('group', g.typename === 'LayerSet' && g.layers.length === 3, g.name + ', ' + g.layers.length + ' layers');
        check('locked', g.allLocked);
        check('user layer kept', doc.activeLayer.id === first.id, doc.activeLayer.name);
        try { check('marquee kept', doc.selection.bounds.length === 4); } catch (e1) { check('marquee kept', false); }
        check('no spare channel', doc.channels.length === 3, String(doc.channels.length));
        for (i = 0; i < g.layers.length; i += 1) {
            r = new ActionReference(); r.putIdentifier(stringIDToTypeID('layer'), g.layers[i].id); d = executeActionGet(r);
            check(g.layers[i].name, d.hasKey(stringIDToTypeID('hasVectorMask')) && d.getBoolean(stringIDToTypeID('hasVectorMask')) && !d.getBoolean(stringIDToTypeID('hasUserMask')), 'bounds ' + g.layers[i].bounds.join(' '));
        }
        info = api.info(); check('settings stored', info.indexOf('|' + g.id + '|{"v":1}') > 0, info);
        api.run(spec('{"v":2}', g.id));
        check('updated in place', doc.layers.length === 2 && /"v":2/.test(api.info()), api.info());
        doc.activeHistoryState = doc.historyStates[doc.historyStates.length - 2];
        check('one undo step per draw', /"v":1/.test(api.info()), api.info());
        if ($.scctlmAuditPng) { doc.activeHistoryState = doc.historyStates[doc.historyStates.length - 1]; doc.saveAs(new File($.scctlmAuditPng), new PNGSaveOptions(), true, Extension.LOWERCASE); }
    } catch (e) {
        out.push('ERROR line ' + e.line + ': ' + e.message);
    } finally {
        if (doc) doc.close(SaveOptions.DONOTSAVECHANGES);
        app.preferences.rulerUnits = units; app.displayDialogs = dialogs;
        if (back) app.activeDocument = back;
    }
    return out.join('\n');
}());
