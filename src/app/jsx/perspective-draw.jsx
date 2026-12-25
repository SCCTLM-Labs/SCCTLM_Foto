/*
 * PERSPECTIVE (Adaptive Wide Angle) - CEP ExtendScript host for the "Phoi canh" tab.
 * - info(): returns "id|width|height|mode" of the active document (or "").
 * - identity(): stable key of the active document, used to remember its constraint lines.
 * - thumbnail(maxSide, byLayer): exports a fast preview to the temp folder: the flattened image (JPEG), or the
 *   selected layer alone with transparency (PNG, reply gains "|layerId|encoded layer name").
 * - exportFull(layerId): exports a full-resolution PNG of the flattened image, or of that layer alone.
 * - run(spec): places the warped RGBA PNG onto a new layer "Phoi canh (AWA)" at exact pixel alignment
 *   in a single history step (directly above spec.layerId, which is then hidden, or on top), and optionally fills/selects/crops transparent borders.
 *   Also supports standalone border actions ({ action: 'border', borderAction, crop }).
 */
$._ext_PERSPECTIVE = {
    LAYER_NAME: 'Ph\u1ED1i c\u1EA3nh (AWA)',
    BORDER_EXPAND_PX: 3,

    activeLayerRef: function () {
        var ref = new ActionReference();
        ref.putEnumerated(charIDToTypeID('Lyr '), charIDToTypeID('Ordn'), charIDToTypeID('Trgt'));
        return ref;
    },

    // Id of the selected layer, or 0 when it holds no pixels to warp (adjustment/fill layer, empty layer).
    warpableLayerId: function (doc) {
        try {
            var desc = executeActionGet(this.activeLayerRef());
            if (desc.hasKey(stringIDToTypeID('adjustment'))) return 0;
            var b = doc.activeLayer.bounds;
            if (b[2].as('px') <= b[0].as('px') || b[3].as('px') <= b[1].as('px')) return 0;
            return desc.getInteger(stringIDToTypeID('layerID'));
        } catch (e) {
            return 0;
        }
    },

    selectLayer: function (id) {
        var desc = new ActionDescriptor(), ref = new ActionReference();
        ref.putIdentifier(charIDToTypeID('Lyr '), id);
        desc.putReference(charIDToTypeID('null'), ref);
        desc.putBoolean(charIDToTypeID('MkVs'), false);
        executeAction(charIDToTypeID('slct'), desc, DialogModes.NO);
    },

    // Copies the selected layer (or group) into a new document of the same size, at full opacity.
    // Opacity and blend mode go back on the warped layer, so they are not applied twice.
    copyActiveLayer: function (doc, name) {
        var desc = new ActionDescriptor(), ref = new ActionReference();
        ref.putClass(charIDToTypeID('Dcmn'));
        desc.putReference(charIDToTypeID('null'), ref);
        desc.putString(charIDToTypeID('Nm  '), name);
        desc.putReference(charIDToTypeID('Usng'), this.activeLayerRef());
        executeAction(charIDToTypeID('Mk  '), desc, DialogModes.NO);
        var copy = app.activeDocument;
        if (copy.id === doc.id) throw new Error('Kh\u00F4ng sao ch\u00E9p \u0111\u01B0\u1EE3c layer \u0111ang ch\u1ECDn.');
        var layer = copy.activeLayer;
        if (!layer.isBackgroundLayer) {
            if (layer.allLocked) layer.allLocked = false;
            layer.visible = true;
            layer.opacity = 100;
            layer.blendMode = BlendMode.NORMAL;
        }
        return copy;
    },

    // Puts the warped layer directly above its source, takes over its look and hides the source.
    replaceLayer: function (warped, source) {
        warped.move(source, ElementPlacement.PLACEBEFORE);
        if (!!warped.grouped !== !!source.grouped) warped.grouped = !!source.grouped;
        warped.opacity = source.opacity;
        if (source.blendMode !== BlendMode.PASSTHROUGH) warped.blendMode = source.blendMode;
        source.visible = false;
    },

    hasSelection: function (doc) {
        try {
            var b = doc.selection.bounds;
            return !!(b && b.length === 4);
        } catch (e) {
            return false;
        }
    },

    // Loads the active layer's transparency channel into the document selection.
    selectLayerTransparency: function () {
        var desc = new ActionDescriptor();
        var refSet = new ActionReference();
        refSet.putProperty(charIDToTypeID('Chnl'), charIDToTypeID('fsel'));
        desc.putReference(charIDToTypeID('null'), refSet);
        var refTrsp = new ActionReference();
        refTrsp.putEnumerated(charIDToTypeID('Chnl'), charIDToTypeID('Chnl'), charIDToTypeID('Trsp'));
        desc.putReference(charIDToTypeID('T   '), refTrsp);
        executeAction(charIDToTypeID('setd'), desc, DialogModes.NO);
    },

    // Runs Content-Aware Fill on the current selection.
    fillContentAware: function () {
        var desc = new ActionDescriptor();
        desc.putEnumerated(charIDToTypeID('Usng'), charIDToTypeID('FlCn'), stringIDToTypeID('contentAware'));
        desc.putUnitDouble(charIDToTypeID('Opct'), charIDToTypeID('#Prc'), 100.0);
        desc.putEnumerated(charIDToTypeID('Md  '), charIDToTypeID('BlnM'), charIDToTypeID('Nrml'));
        executeAction(charIDToTypeID('Fl  '), desc, DialogModes.NO);
    },

    applyBorderAction: function (doc, action, crop) {
        if (!action || action === 'none') return;
        if (action === 'autoCrop') {
            if (crop && crop.right > crop.left && crop.bottom > crop.top) {
                doc.crop([
                    UnitValue(crop.left, 'px'),
                    UnitValue(crop.top, 'px'),
                    UnitValue(crop.right, 'px'),
                    UnitValue(crop.bottom, 'px')
                ]);
            } else {
                doc.trim(TrimType.TRANSPARENT, true, true, true, true);
            }
            return;
        }
        // contentAware or genFillSelect: select transparent border around active layer
        this.selectLayerTransparency();
        if (!this.hasSelection(doc)) return;
        doc.selection.invert();
        if (!this.hasSelection(doc)) return;
        try {
            doc.selection.expand(UnitValue(this.BORDER_EXPAND_PX, 'px'));
        } catch (eExp) { /* ignore if selection already touches full canvas */ }
        if (action === 'contentAware') {
            this.fillContentAware();
            doc.selection.deselect();
            // Clean up any 1-2px anti-aliased semi-transparent edge fringe left at canvas borders
            this.selectLayerTransparency();
            if (this.hasSelection(doc)) {
                doc.selection.invert();
                if (this.hasSelection(doc)) {
                    var fb = doc.selection.bounds;
                    var fx0 = Math.max(0, Math.floor(fb[0].as('px')) - 2);
                    var fy0 = Math.max(0, Math.floor(fb[1].as('px')) - 2);
                    var fx1 = Math.min(Math.round(doc.width.as('px')), Math.ceil(fb[2].as('px')) + 2);
                    var fy1 = Math.min(Math.round(doc.height.as('px')), Math.ceil(fb[3].as('px')) + 2);
                    if ((fx1 - fx0) <= 64 && (fy1 - fy0) <= 64) {
                        doc.selection.select([[fx0, fy0], [fx1, fy0], [fx1, fy1], [fx0, fy1]]);
                    } else {
                        try { doc.selection.expand(UnitValue(this.BORDER_EXPAND_PX, 'px')); } catch (eExp2) { /* ignore */ }
                    }
                    this.fillContentAware();
                }
                try { doc.selection.deselect(); } catch (eDes) { /* ignore */ }
            }
        }
        // genFillSelect intentionally keeps the expanded transparent-border selection active
    },

    // Runs inside suspendHistory so the entire warp + optional border action is one undo step.
    build: function () {
        var self = $._ext_PERSPECTIVE;
        var spec = self.spec;
        var doc = app.activeDocument;
        var savedDialogs = app.displayDialogs;
        var tempDoc = null;
        var file = null;
        try {
            app.displayDialogs = DialogModes.NO;
            if (spec.action === 'border') {
                self.applyBorderAction(doc, spec.borderAction, spec.crop);
                return;
            }
            file = new File(spec.filePath);
            if (!file.exists) {
                throw new Error('Kh\u00F4ng t\u00ECm th\u1EA5y \u1EA3nh t\u1EA1m sau khi u\u1ED1n ph\u1ED1i c\u1EA3nh.');
            }
            var source = null;
            if (spec.layerId) {
                self.selectLayer(spec.layerId);
                source = doc.activeLayer;
            }
            tempDoc = app.open(file);
            var srcLayer = tempDoc.activeLayer;
            var srcBounds = srcLayer.bounds;
            var sx0 = srcBounds[0].as('px');
            var sy0 = srcBounds[1].as('px');
            var dupLayer = srcLayer.duplicate(doc, ElementPlacement.PLACEATBEGINNING);
            tempDoc.close(SaveOptions.DONOTSAVECHANGES);
            tempDoc = null;

            app.activeDocument = doc;
            doc.activeLayer = dupLayer;
            dupLayer.name = self.LAYER_NAME;

            // Align duplicated layer to exact pixel coordinates of the warped PNG canvas
            var dstBounds = dupLayer.bounds;
            var dx = sx0 - dstBounds[0].as('px');
            var dy = sy0 - dstBounds[1].as('px');
            if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) {
                dupLayer.translate(UnitValue(dx, 'px'), UnitValue(dy, 'px'));
            }

            if (source) {
                self.replaceLayer(dupLayer, source);
                doc.activeLayer = dupLayer;
            }

            if (spec.borderAction && spec.borderAction !== 'none') {
                self.applyBorderAction(doc, spec.borderAction, spec.crop);
            }
        } finally {
            if (tempDoc) { try { tempDoc.close(SaveOptions.DONOTSAVECHANGES); } catch (e1) { } }
            try { app.activeDocument = doc; } catch (e2) { }
            if (file && file.exists && spec && spec.cleanup !== false) {
                try { file.remove(); } catch (e3) { }
            }
            app.displayDialogs = savedDialogs;
        }
    },

    run: function (spec) {
        var self = $._ext_PERSPECTIVE;
        app.preferences.rulerUnits = Units.PIXELS;
        var doc = app.activeDocument;
        if (spec.action !== 'border') {
            if (spec.docId && doc.id !== spec.docId) {
                throw new Error('Photoshop \u0111ang m\u1EDF \u1EA3nh kh\u00E1c, h\u00E3y l\u00E0m m\u1EDBi v\u00E0 \u00E1p d\u1EE5ng l\u1EA1i.');
            }
            if (Math.round(doc.width.as('px')) !== spec.width || Math.round(doc.height.as('px')) !== spec.height) {
                throw new Error('\u1EA2nh \u0111\u00E3 \u0111\u1ED5i k\u00EDch th\u01B0\u1EDBc, h\u00E3y l\u00E0m m\u1EDBi v\u00E0 \u00E1p d\u1EE5ng l\u1EA1i.');
            }
        }
        self.spec = spec;
        var title = spec.action === 'border' ? 'X\u1EED l\u00FD vi\u1EC1n ph\u1ED1i c\u1EA3nh' : self.LAYER_NAME;
        doc.suspendHistory(title, '$._ext_PERSPECTIVE.build()');
    },

    info: function () {
        if (!app.documents.length) return '';
        var units = app.preferences.rulerUnits;
        try {
            app.preferences.rulerUnits = Units.PIXELS;
            var doc = app.activeDocument;
            return [doc.id, Math.round(doc.width.as('px')), Math.round(doc.height.as('px')), String(doc.mode).replace('DocumentMode.', '')].join('|');
        } finally {
            app.preferences.rulerUnits = units;
        }
    },

    // Saved files keep their path; unsaved ones are only recognised while this Photoshop session runs.
    identity: function () {
        if (!app.documents.length) return '';
        var doc = app.activeDocument;
        try {
            return 'file:' + encodeURI(doc.fullName.fsName);
        } catch (e) {
            if (!$.scctlmPerspectiveSession) $.scctlmPerspectiveSession = new Date().getTime();
            return 'tmp:' + $.scctlmPerspectiveSession + ':' + doc.id;
        }
    },

    pngOptions: function () {
        var options = new PNGSaveOptions();
        options.compression = 1;
        options.interlaced = false;
        return options;
    },

    thumbnail: function (maxSide, byLayer) {
        if (!app.documents.length) return 'SCCTLM_NO_DOCUMENT';
        var units = app.preferences.rulerUnits, dialogs = app.displayDialogs, doc, copy = null, w, h, scale, file, options, layerId, layerName;
        try {
            app.preferences.rulerUnits = Units.PIXELS;
            app.displayDialogs = DialogModes.NO;
            doc = app.activeDocument;
            w = Math.round(doc.width.as('px'));
            h = Math.round(doc.height.as('px'));
            scale = Math.min(1, maxSide / Math.max(w, h));
            if (byLayer) {
                layerId = this.warpableLayerId(doc);
                if (!layerId) return 'SCCTLM_BAD_LAYER';
                layerName = doc.activeLayer.name;
            }
            file = new File(Folder.temp.fsName + '/scctlm-perspective-' + doc.id + (byLayer ? '.png' : '.jpg'));
            copy = byLayer ? this.copyActiveLayer(doc, 'scctlm-perspective-thumb') : doc.duplicate('scctlm-perspective-thumb', true);
            if (copy.bitsPerChannel !== BitsPerChannelType.EIGHT) copy.bitsPerChannel = BitsPerChannelType.EIGHT;
            if (copy.mode !== DocumentMode.RGB) copy.changeMode(ChangeMode.RGB);
            if (scale < 1) copy.resizeImage(UnitValue(Math.max(1, Math.round(w * scale)), 'px'), UnitValue(Math.max(1, Math.round(h * scale)), 'px'), null, ResampleMethod.BICUBICSHARPER);
            if (byLayer) {
                copy.saveAs(file, this.pngOptions(), true, Extension.LOWERCASE);
                return [file.fsName, w, h, doc.id, layerId, encodeURIComponent(layerName)].join('|');
            }
            options = new JPEGSaveOptions();
            options.quality = 8;
            options.embedColorProfile = false;
            options.formatOptions = FormatOptions.STANDARDBASELINE;
            options.matte = MatteType.NONE;
            copy.saveAs(file, options, true, Extension.LOWERCASE);
            return file.fsName + '|' + w + '|' + h + '|' + doc.id;
        } finally {
            if (copy) { try { copy.close(SaveOptions.DONOTSAVECHANGES); } catch (e) { } }
            if (doc) { try { app.activeDocument = doc; } catch (e2) { } }
            app.preferences.rulerUnits = units;
            app.displayDialogs = dialogs;
        }
    },

    exportFull: function (layerId) {
        if (!app.documents.length) return 'SCCTLM_NO_DOCUMENT';
        var units = app.preferences.rulerUnits, dialogs = app.displayDialogs, doc, copy = null, w, h, file;
        try {
            app.preferences.rulerUnits = Units.PIXELS;
            app.displayDialogs = DialogModes.NO;
            doc = app.activeDocument;
            w = Math.round(doc.width.as('px'));
            h = Math.round(doc.height.as('px'));
            file = new File(Folder.temp.fsName + '/scctlm-perspective-full-' + doc.id + '.png');
            if (layerId) {
                try { this.selectLayer(layerId); } catch (eSel) { return 'SCCTLM_BAD_LAYER'; }
                copy = this.copyActiveLayer(doc, 'scctlm-perspective-full');
            } else {
                copy = doc.duplicate('scctlm-perspective-full', true);
            }
            if (copy.bitsPerChannel !== BitsPerChannelType.EIGHT) copy.bitsPerChannel = BitsPerChannelType.EIGHT;
            if (copy.mode !== DocumentMode.RGB) copy.changeMode(ChangeMode.RGB);
            copy.saveAs(file, this.pngOptions(), true, Extension.LOWERCASE);
            return file.fsName + '|' + w + '|' + h + '|' + doc.id;
        } finally {
            if (copy) { try { copy.close(SaveOptions.DONOTSAVECHANGES); } catch (e) { } }
            if (doc) { try { app.activeDocument = doc; } catch (e2) { } }
            app.preferences.rulerUnits = units;
            app.displayDialogs = dialogs;
        }
    }
};
