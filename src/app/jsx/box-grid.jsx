/*
 * BOXGRID - Photoshop ExtendScript host for the Phoi canh -> Luoi 3D card.
 * Draws one locked group holding vector shape layers (stroke only, no fill), one per grid direction.
 * All curve maths is done in js/box-grid-geometry.js; this file only turns points into layers.
 * The panel settings are stored as text on the box layer, so a saved PSD can still be edited later.
 * spec.mockup: a Smart Object bent onto a curved surface. Its content is a flat document, so the artwork is edited flat.
 * Strict ASCII only (tests/check-script-stability.js); zero CEP APIs.
 */
$._ext_BOXGRID = {
    GROUP: 'SCCTLM L\u01B0\u1EDBi 3D',
    TAG: 'scctlmBoxGrid',
    spec: null,

    id: function (s) { return stringIDToTypeID(s); },
    exec: function (name, d) { return executeAction(stringIDToTypeID(name), d, DialogModes.NO); },

    layerRef: function (id) {
        var r = new ActionReference();
        if (id) r.putIdentifier(this.id('layer'), id);
        else r.putEnumerated(this.id('layer'), this.id('ordinal'), this.id('targetEnum'));
        return r;
    },

    // One property of a layer by id, or by stack index when byIndex is true. null when the layer lacks it.
    prop: function (n, key, byIndex) {
        var r = new ActionReference(), d;
        r.putProperty(this.id('property'), this.id(key));
        if (byIndex) r.putIndex(this.id('layer'), n); else r.putIdentifier(this.id('layer'), n);
        d = executeActionGet(r);
        return d.hasKey(this.id(key)) ? d : null;
    },

    readTag: function (id) {
        try {
            var d = this.prop(id, 'generatorSettings').getObjectValue(this.id('generatorSettings'));
            return d.getObjectValue(this.id(this.TAG)).getString(this.id('state'));
        } catch (e) { return ''; }
    },

    writeTag: function (id, text) {
        var r = new ActionReference(), d = new ActionDescriptor(), v = new ActionDescriptor();
        r.putProperty(this.id('property'), this.id('generatorSettings'));
        r.putIdentifier(this.id('layer'), id);
        d.putReference(this.id('null'), r);
        v.putString(this.id('state'), text);
        d.putObject(this.id('to'), this.id('null'), v);
        d.putString(this.id('property'), this.TAG);
        this.exec('set', d);
    },

    selected: function () {
        var out = [], r = new ActionReference(), d, l, i;
        r.putProperty(this.id('property'), this.id('targetLayersIDs'));
        r.putEnumerated(this.id('document'), this.id('ordinal'), this.id('targetEnum'));
        try {
            d = executeActionGet(r);
            if (d.hasKey(this.id('targetLayersIDs'))) {
                l = d.getList(this.id('targetLayersIDs'));
                for (i = 0; i < l.count; i += 1) out.push(l.getReference(i).getIdentifier());
            }
        } catch (e) { }
        return out;
    },

    select: function (ids) {
        var done = 0, i, d;
        for (i = 0; i < ids.length; i += 1) {
            d = new ActionDescriptor();
            d.putReference(this.id('null'), this.layerRef(ids[i]));
            if (done) d.putEnumerated(this.id('selectionModifier'), this.id('selectionModifierType'), this.id('addToSelection'));
            d.putBoolean(this.id('makeVisible'), false);
            try { this.exec('select', d); done += 1; } catch (e) { }              // the layer may be gone after an update
        }
        return done;
    },

    // Grids of the active document, top first: [{ group, state, picked }]
    grids: function () {
        var out = [], open = [], sel = this.selected(), r = new ActionReference(), n, i, j, id, sec, state, picked;
        r.putProperty(this.id('property'), this.id('numberOfLayers'));
        r.putEnumerated(this.id('document'), this.id('ordinal'), this.id('targetEnum'));
        n = executeActionGet(r).getInteger(this.id('numberOfLayers'));
        function isPicked(x) { for (var k = 0; k < sel.length; k += 1) if (sel[k] === x) return true; return false; }
        for (i = n; i >= 1; i -= 1) {
            try {
                id = this.prop(i, 'layerID', true).getInteger(this.id('layerID'));
                sec = typeIDToStringID(this.prop(i, 'layerSection', true).getEnumerationValue(this.id('layerSection')));
            } catch (e) { continue; }
            if (sec === 'layerSectionEnd') { open.pop(); continue; }
            if (sec === 'layerSectionStart') { open.push(id); continue; }
            if (!open.length) continue;
            state = this.readTag(id);
            if (!state) continue;
            picked = isPicked(id);
            for (j = 0; j < open.length; j += 1) picked = picked || isPicked(open[j]);
            out.push({ group: open[open.length - 1], state: state, picked: picked });
        }
        return out;
    },

    current: function () {
        var l = this.grids(), i;
        for (i = 0; i < l.length; i += 1) if (l[i].picked) return l[i];
        return l.length ? l[0] : null;
    },

    // "docId|width|height|groupId|state"; empty text when no document is open
    info: function () {
        if (!app.documents.length) return '';
        var units = app.preferences.rulerUnits;
        try {
            app.preferences.rulerUnits = Units.PIXELS;
            var doc = app.activeDocument, g = this.current();
            return [doc.id, Math.round(doc.width.as('px')), Math.round(doc.height.as('px')), g ? g.group : 0, g ? g.state : ''].join('|');
        } finally {
            app.preferences.rulerUnits = units;
        }
    },

    point: function (x, y) {
        var d = new ActionDescriptor();
        d.putUnitDouble(this.id('horizontal'), this.id('pixelsUnit'), x);
        d.putUnitDouble(this.id('vertical'), this.id('pixelsUnit'), y);
        return d;
    },

    // subs: open paths; each point is [x, y, inX, inY, outX, outY] in document pixels
    path: function (subs, closed) {
        var out = new ActionDescriptor(), parts = new ActionList(), part = new ActionDescriptor(), list = new ActionList(), i, j, s, pts, p, q;
        part.putEnumerated(this.id('shapeOperation'), this.id('shapeOperation'), this.id('add'));
        for (i = 0; i < subs.length; i += 1) {
            s = new ActionDescriptor();
            pts = new ActionList();
            s.putBoolean(this.id('closedSubpath'), !!closed);
            for (j = 0; j < subs[i].length; j += 1) {
                q = subs[i][j];
                p = new ActionDescriptor();
                p.putObject(this.id('anchor'), this.id('paint'), this.point(q[0], q[1]));
                p.putObject(this.id('forward'), this.id('paint'), this.point(q[4], q[5]));
                p.putObject(this.id('backward'), this.id('paint'), this.point(q[2], q[3]));
                p.putBoolean(this.id('smooth'), subs[i].length > 2);
                pts.putObject(this.id('pathPoint'), p);
            }
            s.putList(this.id('points'), pts);
            list.putObject(this.id('subpath'), s);
        }
        part.putList(this.id('subpathListKey'), list);
        parts.putObject(this.id('pathComponent'), part);
        out.putList(this.id('pathComponents'), parts);
        return out;
    },

    fill: function (rgb) {
        var f = new ActionDescriptor(), c = new ActionDescriptor();
        c.putDouble(this.id('red'), rgb[0]);
        c.putDouble(this.id('grain'), rgb[1]);
        c.putDouble(this.id('blue'), rgb[2]);
        f.putObject(this.id('color'), this.id('RGBColor'), c);
        return f;
    },

    stroke: function (part, resolution) {
        var d = new ActionDescriptor(), dash = new ActionList(), i;
        d.putInteger(this.id('strokeStyleVersion'), 2);
        d.putBoolean(this.id('strokeEnabled'), true);
        d.putBoolean(this.id('fillEnabled'), false);
        d.putUnitDouble(this.id('strokeStyleLineWidth'), this.id('pixelsUnit'), part.width);
        d.putUnitDouble(this.id('strokeStyleLineDashOffset'), this.id('pointsUnit'), 0);
        d.putDouble(this.id('strokeStyleMiterLimit'), 100);
        d.putEnumerated(this.id('strokeStyleLineCapType'), this.id('strokeStyleLineCapType'), this.id('strokeStyleButtCap'));
        d.putEnumerated(this.id('strokeStyleLineJoinType'), this.id('strokeStyleLineJoinType'), this.id('strokeStyleRoundJoin'));
        d.putEnumerated(this.id('strokeStyleLineAlignment'), this.id('strokeStyleLineAlignment'), this.id('strokeStyleAlignCenter'));
        d.putBoolean(this.id('strokeStyleScaleLock'), false);
        d.putBoolean(this.id('strokeStyleStrokeAdjust'), false);
        for (i = 0; i < part.dash.length; i += 1) dash.putUnitDouble(this.id('noneUnit'), part.dash[i]);
        d.putList(this.id('strokeStyleLineDashSet'), dash);
        d.putEnumerated(this.id('strokeStyleBlendMode'), this.id('blendMode'), this.id('normal'));
        d.putUnitDouble(this.id('strokeStyleOpacity'), this.id('percentUnit'), 100);
        d.putObject(this.id('strokeStyleContent'), this.id('solidColorLayer'), this.fill(part.rgb));
        d.putDouble(this.id('strokeStyleResolution'), resolution);
        return d;
    },

    makeShape: function (doc, part) {
        var r = new ActionReference(), d = new ActionDescriptor(), u = new ActionDescriptor(), layer;
        r.putClass(this.id('contentLayer'));
        d.putReference(this.id('null'), r);
        u.putObject(this.id('type'), this.id('solidColorLayer'), this.fill(part.rgb));
        u.putObject(this.id('shape'), this.id('pathClass'), this.path(part.subs, part.solid));
        if (!part.solid) u.putObject(this.id('strokeStyle'), this.id('strokeStyle'), this.stroke(part, doc.resolution));
        d.putObject(this.id('using'), this.id('contentLayer'), u);
        this.exec('make', d);
        layer = doc.activeLayer;
        layer.name = part.name;
        layer.opacity = part.opacity;
        return layer;
    },

    byId: function (doc, id) {
        this.select([id]);
        return doc.activeLayer;
    },

    run: function (spec) {
        var self = $._ext_BOXGRID, doc = app.activeDocument, mode = String(doc.mode), was;
        app.preferences.rulerUnits = Units.PIXELS;
        app.displayDialogs = DialogModes.NO;
        if (/BITMAP|INDEXED|MULTICHANNEL/i.test(mode)) {
            throw new Error('Ch\u1EBF \u0111\u1ED9 m\u00E0u n\u00E0y kh\u00F4ng d\u00F9ng \u0111\u01B0\u1EE3c layer vector. H\u00E3y \u0111\u1ED5i \u1EA3nh sang RGB ho\u1EB7c CMYK.');
        }
        if (doc.id !== spec.doc || Math.round(doc.width.as('px')) !== spec.width || Math.round(doc.height.as('px')) !== spec.height) {
            throw new Error('Photoshop \u0111ang m\u1EDF \u1EA3nh kh\u00E1c. H\u00E3y b\u1EA5m l\u1EA1i.');
        }
        if (spec.mockup && !spec.mockup.solid) spec.flat = self.flatFile(spec.mockup, doc);
        app.activeDocument = doc;
        was = doc.activeHistoryState;
        self.spec = spec;
        self.failure = null;
        try {
            doc.suspendHistory(spec.mockup ? spec.mockup.name : self.GROUP, '$._ext_BOXGRID.build()');
        } catch (e) {
            if (!self.failure) self.failure = e;
        }
        self.spec = null;
        if (spec.flat) { try { spec.flat.remove(); } catch (e3) { } }
        if (self.failure) {
            try { doc.activeHistoryState = was; } catch (e2) { }                 // leave the file as it was before the click
            throw self.failure;
        }
    },

    build: function () {
        try { if (this.spec.mockup) this.drawMockup(); else this.draw(); } catch (e) { this.failure = e; }
    },

    draw: function () {
        var spec = this.spec, doc = app.activeDocument, before = this.selected(), old = null, group, layer = null, saved = null, made = {}, i;
        // A live marquee would become a mask on every new shape
        try { doc.selection.bounds; saved = doc.channels.add(); doc.selection.store(saved); doc.selection.deselect(); } catch (e) { }
        if (saved) doc.activeChannels = doc.componentChannels;
        if (spec.replace) old = this.byId(doc, spec.replace);
        group = doc.layerSets.add();
        group.name = this.GROUP;
        if (old) { group.name = old.name; old.allLocked = false; group.move(old, ElementPlacement.PLACEBEFORE); }
        group.artLayers.add();                                                   // keeps the new shapes inside the group
        for (i = 0; i < spec.parts.length; i += 1) {
            layer = this.makeShape(doc, spec.parts[i]);
            made[layer.id] = true;
        }
        this.writeTag(layer.id, spec.state);                                     // the last part is always the box
        // Photoshop turns the empty layer into the first shape, or leaves it: drop it only when it is still there
        for (i = group.layers.length - 1; i >= 0; i -= 1) if (!made[group.layers[i].id]) group.layers[i].remove();
        if (old) { group.visible = old.visible; old.remove(); }
        if (saved) { doc.selection.load(saved); saved.remove(); }
        group.allLocked = true;
        if (!this.select(before)) doc.activeLayer = group;
    },

    /* ---------- Mockup frame ---------- */
    // Place a file as an embedded Smart Object above the active layer
    place: function (file) {
        var d = new ActionDescriptor();
        d.putPath(this.id('null'), file);
        d.putEnumerated(this.id('freeTransformCenterState'), this.id('quadCenterState'), this.id('QCSAverage'));
        this.exec('placeEvent', d);
        return app.activeDocument.activeLayer;
    },

    // The flat sheet inside the Smart Object, saved as a temporary PSD: a sample sheet, or the picked artwork over a hidden sample
    flatFile: function (m, owner) {
        var w = m.content.w, h = m.content.h, doc = app.documents.add(UnitValue(w, 'px'), UnitValue(h, 'px'), 72, m.name, NewDocumentMode.RGB, DocumentFill.TRANSPARENT),
            file = new File(Folder.temp.fsName + '/scctlm-mockup-' + new Date().getTime() + '.psd'), white, text, art, b, k, o, c;
        try {
            white = doc.activeLayer; white.name = 'N\u1EC1n m\u1EABu (\u1EA9n ho\u1EB7c xo\u00E1)';
            c = new SolidColor(); c.rgb.red = 244; c.rgb.green = 244; c.rgb.blue = 242;
            doc.selection.selectAll(); doc.selection.fill(c); doc.selection.deselect();
            text = doc.artLayers.add(); text.kind = LayerKind.TEXT;
            c = new SolidColor(); c.rgb.red = 31; c.rgb.green = 30; c.rgb.blue = 29;
            text.textItem.contents = '\u0110\u1EB6T LOGO, \u1EA2NH V\u00C0O \u0110\u00C2Y';
            text.textItem.color = c; text.textItem.size = UnitValue(Math.max(8, Math.min(w / 14, h / 3)), 'px');
            this.centre(text, w, h);
            if (m.file) {
                art = this.place(new File(m.file));
                b = art.bounds; o = [b[2].as('px') - b[0].as('px'), b[3].as('px') - b[1].as('px')];
                k = Math[m.cover ? 'max' : 'min'](w / o[0], h / o[1]) * 100;
                art.resize(k, k, AnchorPosition.MIDDLECENTER);
                this.centre(art, w, h); art.name = 'Logo, \u1EA3nh';
                white.visible = false; text.visible = false;
            }
            o = new PhotoshopSaveOptions(); o.embedColorProfile = true; o.layers = true;
            doc.saveAs(file, o, true, Extension.LOWERCASE);
        } finally {
            doc.close(SaveOptions.DONOTSAVECHANGES);
            app.activeDocument = owner;
        }
        return file;
    },

    centre: function (layer, w, h) {
        var b = layer.bounds;
        layer.translate(UnitValue((w - b[0].as('px') - b[2].as('px')) / 2, 'px'), UnitValue((h - b[1].as('px') - b[3].as('px')) / 2, 'px'));
    },

    // Four corners of a placed layer: 'transform' or 'nonAffineTransform'
    corners: function (id, key) {
        var r = new ActionReference(), l, i, out = [];
        r.putProperty(this.id('property'), this.id('smartObjectMore'));
        r.putIdentifier(this.id('layer'), id);
        l = executeActionGet(r).getObjectValue(this.id('smartObjectMore')).getList(this.id(key));
        for (i = 0; i < l.count; i += 1) out.push(l.getDouble(i));
        return out;
    },

    // mesh: (3n + 1) x (3n + 1) Bezier points in document pixels, row by row.
    // Photoshop 27 applies the move twice to a corner that lies inside the content's own rectangle (0, 0, width, height), which
    // skews the result. So the bend is done to the right of that rectangle and the layer is moved back afterwards.
    warp: function (mesh, layer, width) {
        var self = this, n = mesh.length, k = (n - 1) / 3, i, j, d = new ActionDescriptor(), w = new ActionDescriptor(), e = new ActionDescriptor(), list = new ActionList(), o = this.corners(layer.id, 'transform'), left = Infinity, dx, p, q,
            L = o[0], T = o[1], R = o[4], B = o[5];                                 // the whole sheet: layer.bounds only covers the painted part
        function box(t, l, b, r) {
            var x = new ActionDescriptor();
            x.putUnitDouble(self.id('top'), self.id('pixelsUnit'), t); x.putUnitDouble(self.id('left'), self.id('pixelsUnit'), l);
            x.putUnitDouble(self.id('bottom'), self.id('pixelsUnit'), b); x.putUnitDouble(self.id('right'), self.id('pixelsUnit'), r);
            return x;
        }
        function slices(key, lo, hi) {
            var l = new ActionList(), m, x;
            for (m = 0; m <= k; m += 1) { x = new ActionDescriptor(); x.putUnitDouble(self.id(key), self.id('pixelsUnit'), lo + (hi - lo) * m / k); l.putObject(self.id(key), x); }
            e.putList(self.id(key), l);
        }
        for (i = 0; i < n; i += 1) for (j = 0; j < n; j += 1) left = Math.min(left, mesh[i][j][0]);
        dx = Math.ceil(Math.max(0, width + 20 - left));
        d.putReference(this.id('null'), this.layerRef(0));
        d.putEnumerated(this.id('freeTransformCenterState'), this.id('quadCenterState'), this.id('QCSAverage'));
        w.putEnumerated(this.id('warpStyle'), this.id('warpStyle'), this.id('warpCustom'));
        w.putDouble(this.id('warpValue'), 0); w.putDouble(this.id('warpPerspective'), 0); w.putDouble(this.id('warpPerspectiveOther'), 0);
        w.putEnumerated(this.id('warpRotate'), this.id('orientation'), this.id('horizontal'));
        w.putObject(this.id('bounds'), this.id('classRectangle'), box(T, L, B, R));
        w.putInteger(this.id('uOrder'), 4); w.putInteger(this.id('vOrder'), 4);
        w.putInteger(this.id('deformNumRows'), n); w.putInteger(this.id('deformNumCols'), n);
        slices('quiltSliceX', L, R); slices('quiltSliceY', T, B);
        for (i = 0; i < n; i += 1) for (j = 0; j < n; j += 1) list.putObject(this.id('rationalPoint'), this.point(mesh[i][j][0] + dx, mesh[i][j][1]));
        e.putList(this.id('meshPoints'), list);
        w.putObject(this.id('customEnvelopeWarp'), this.id('customEnvelopeWarp'), e);
        d.putObject(this.id('warp'), this.id('quiltWarp'), w);
        this.exec('transform', d);
        layer.translate(UnitValue(-dx, 'px'), UnitValue(0, 'px'));
        p = this.corners(layer.id, 'transform'); q = this.corners(layer.id, 'nonAffineTransform');
        for (i = 0; i < 8; i += 1) if (Math.abs(p[i] - q[i]) > 0.5) throw new Error('Photoshop b\u1EBB cong khung b\u1ECB l\u1EC7ch. H\u00E3y b\u00E1o l\u1ED7i cho SCCTLM.');
    },

    // Vector mask on the active layer: make an empty one, then give it the outline
    vectorMask: function (outline) {
        var d = new ActionDescriptor(), r = new ActionReference(), at = new ActionReference();
        r.putClass(this.id('path')); d.putReference(this.id('null'), r);
        at.putEnumerated(this.id('path'), this.id('path'), this.id('vectorMask')); d.putReference(this.id('at'), at);
        d.putEnumerated(this.id('using'), this.id('vectorMaskEnabled'), this.id('revealAll'));
        this.exec('make', d);
        d = new ActionDescriptor(); at = new ActionReference();
        at.putEnumerated(this.id('path'), this.id('path'), this.id('vectorMask')); d.putReference(this.id('null'), at);
        d.putObject(this.id('to'), this.id('pathClass'), this.path([outline], true));
        this.exec('set', d);
    },

    drawMockup: function () {
        var spec = this.spec, m = spec.mockup, doc = app.activeDocument, layer, c, fg;
        try { doc.selection.deselect(); } catch (e) { }
        doc.activeLayer = doc.layers[0];                                        // on top, never inside a locked grid group
        if (m.solid) {
            fg = app.foregroundColor.rgb;
            c = { name: m.name, subs: [m.outline], rgb: [fg.red, fg.green, fg.blue], width: 1, opacity: 100, dash: [], solid: true };
            layer = this.makeShape(doc, c);
        } else {
            layer = this.place(spec.flat);
            layer.name = m.name;
            this.warp(m.mesh, layer, Math.max(m.content.w, spec.width));
            if (m.masked) this.vectorMask(m.outline);
        }
        if (m.blend === 'multiply') layer.blendMode = BlendMode.MULTIPLY;
    }
};
