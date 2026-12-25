// Run: node tests/check-perspective-draw.js
// Tests jsx/perspective-draw.jsx against a lightweight Photoshop host stub:
// info(), run() layer placement + exact bounds alignment + single history step + temp cleanup,
// Content-Aware Fill, Generative Fill border selection, Auto-Crop, standalone border action, and size guard.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup(options) {
    options = options || {};
    const log = [];
    const uv = (v) => ({ as: () => v });
    const makeLayer = (name, bx, by) => ({
        name,
        bounds: [uv(bx), uv(by), uv(bx + 800), uv(by + 600)],
        duplicate(targetDoc) {
            log.push('duplicate->doc');
            const copy = makeLayer('Layer 0', 0, 0);
            targetDoc._layers.unshift(copy);
            return copy;
        },
        visible: true,
        opacity: 100,
        blendMode: 'normal',
        grouped: false,
        move(target, where) { log.push(`move ${where} ${target.name}`); },
        translate(dx, dy) {
            log.push(`translate ${dx.v},${dy.v}`);
        }
    });

    const doc = {
        id: 42,
        width: uv(1000),
        height: uv(800),
        mode: 'DocumentMode.RGB',
        _layers: [],
        activeLayer: null,
        selected: options.initialSelection || false,
        suspendHistory(name, code) {
            log.push('history ' + name);
            vm.runInContext(code, context);
        },
        crop(bounds) {
            log.push('crop ' + bounds.map((b) => b.v).join(','));
        },
        trim() {
            log.push('trim');
        },
        selection: {
            get bounds() {
                if (!doc.selected) throw new Error('no selection');
                return [uv(0), uv(0), uv(1000), uv(800)];
            },
            invert() { log.push('invert'); },
            expand(u) { log.push('expand ' + u.v); },
            deselect() { doc.selected = false; log.push('deselect'); }
        }
    };

    const tempDoc = {
        activeLayer: makeLayer('Warped', options.srcOffsetX || 12, options.srcOffsetY || 8),
        close() { log.push('tempDoc.close'); }
    };

    const files = new Map();
    class File {
        constructor(p) { this.fsName = p; }
        get exists() { return files.has(this.fsName); }
        remove() { files.delete(this.fsName); log.push('file.remove'); }
    }
    if (!options.missingFile) files.set('C:/tmp/warped.png', true);

    class ActionDescriptor {
        constructor() { this.props = {}; }
        putReference(k, v) { this.props[k] = v; }
        putEnumerated(k, t, v) { this.props[k] = `${t}:${v}`; }
        putBoolean(k, v) { this.props[k] = v; }
        putUnitDouble(k, u, v) { this.props[k] = `${v}${u}`; }
    }
    class ActionReference {
        putIdentifier(k, v) { this.id = v; }
        putProperty(k, v) { this.prop = `${k}:${v}`; }
        putEnumerated(k, t, v) { this.en = `${k}:${t}:${v}`; }
    }

    const app = {
        activeDocument: doc,
        documents: options.noDoc ? [] : [doc],
        preferences: { rulerUnits: 'INCHES' },
        displayDialogs: 'ALL',
        open(f) {
            log.push('open ' + f.fsName);
            if (options.failOpen) throw new Error('open failed');
            return tempDoc;
        }
    };

    const executeAction = (id, desc) => {
        log.push('exec ' + id + (desc.props.Usng ? ':' + desc.props.Usng : ''));
        if (id === 'setd') doc.selected = true;
        if (id === 'slct') doc.activeLayer = options.layers[desc.props.null.id];
    };

    const context = vm.createContext({
        $: { _ext: {} },
        app,
        File,
        ActionDescriptor,
        ActionReference,
        UnitValue: (v, u) => ({ v, u }),
        charIDToTypeID: (s) => s,
        stringIDToTypeID: (s) => s,
        executeAction,
        Math,
        Error,
        String,
        Units: { PIXELS: 'PIXELS' },
        DialogModes: { NO: 'NO' },
        ElementPlacement: { PLACEATBEGINNING: 'BEGIN', PLACEBEFORE: 'BEFORE' },
        BlendMode: { NORMAL: 'normal', PASSTHROUGH: 'passThrough' },
        SaveOptions: { DONOTSAVECHANGES: 'NO' },
        TrimType: { TRANSPARENT: 'TRANSPARENT' }
    });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/app/jsx/perspective-draw.jsx'), 'utf8'), context);
    return { PD: context.$._ext_PERSPECTIVE, doc, app, log, files };
}

// 1. info() returns id|w|h|mode or ""
{
    const { PD } = setup();
    assert.equal(PD.info(), '42|1000|800|RGB');
    const empty = setup({ noDoc: true });
    assert.equal(empty.PD.info(), '');
}

// 2. run() places warped PNG on a new layer with exact pixel alignment, single history step, cleans temp file
{
    const { PD, doc, log } = setup({ srcOffsetX: 14, srcOffsetY: 9 });
    PD.run({ v: 2, width: 1000, height: 800, filePath: 'C:/tmp/warped.png', borderAction: 'none' });
    assert.equal(log.filter((l) => l.startsWith('history ')).length, 1);
    assert.ok(log.includes('translate 14,9'), 'aligns duplicated layer bounds to exact pixel offset');
    assert.equal(doc.activeLayer.name, PD.LAYER_NAME);
    assert.ok(log.includes('tempDoc.close'));
    assert.ok(log.includes('file.remove'));
}

// 3. Content-Aware Fill border action selects transparency, inverts, expands 3px, fills contentAware, deselects
{
    const { PD, doc, log } = setup();
    PD.run({ v: 2, width: 1000, height: 800, filePath: 'C:/tmp/warped.png', borderAction: 'contentAware' });
    assert.ok(log.includes('exec setd'));
    assert.ok(log.includes('invert'));
    assert.ok(log.includes('expand 3'));
    assert.ok(log.includes('exec Fl  :FlCn:contentAware'));
    assert.ok(log.includes('deselect'));
    assert.equal(doc.selected, false);
}

// 4. Generative Fill selection keeps expanded border selection active
{
    const { PD, doc, log } = setup();
    PD.run({ v: 2, width: 1000, height: 800, filePath: 'C:/tmp/warped.png', borderAction: 'genFillSelect' });
    assert.ok(log.includes('expand 3'));
    assert.ok(!log.includes('deselect'), 'selection stays active for Generative Fill');
    assert.equal(doc.selected, true);
}

// 5. Auto-Crop crops to provided inscribed rectangle
{
    const { PD, log } = setup();
    PD.run({ v: 2, width: 1000, height: 800, filePath: 'C:/tmp/warped.png', borderAction: 'autoCrop', crop: { left: 40, top: 30, right: 960, bottom: 770 } });
    assert.ok(log.includes('crop 40,30,960,770'));
}

// 6. Standalone border action works in one history step without opening a file
{
    const { PD, log } = setup();
    PD.run({ action: 'border', borderAction: 'contentAware' });
    assert.equal(log.filter((l) => l.startsWith('history ')).length, 1);
    assert.ok(!log.some((l) => l.startsWith('open ')));
    assert.ok(log.includes('exec Fl  :FlCn:contentAware'));
}

// 7. Wrong canvas size is refused before opening file; missing file throws cleanly
{
    const { PD, log } = setup();
    assert.throws(() => PD.run({ v: 2, width: 999, height: 800, filePath: 'C:/tmp/warped.png' }), /kích thước/);
    assert.equal(log.length, 0);

    const missing = setup({ missingFile: true });
    assert.throws(() => missing.PD.run({ v: 2, width: 1000, height: 800, filePath: 'C:/tmp/warped.png' }), /ảnh tạm/);
    assert.equal(missing.app.displayDialogs, 'ALL');
}

// 8. Layer source: the result goes right above the source layer, takes over its look, and the source is hidden
{
    const photo = { name: 'Photo', visible: true, opacity: 60, blendMode: 'multiply', grouped: true };
    const { PD, doc, log } = setup({ layers: { 7: photo } });
    PD.run({ v: 2, width: 1000, height: 800, filePath: 'C:/tmp/warped.png', borderAction: 'none', docId: 42, layerId: 7 });
    assert.ok(log.includes('move BEFORE Photo'));
    assert.equal(photo.visible, false);
    assert.equal(doc.activeLayer.name, PD.LAYER_NAME);
    assert.deepEqual([doc.activeLayer.visible, doc.activeLayer.opacity, doc.activeLayer.blendMode, doc.activeLayer.grouped], [true, 60, 'multiply', true]);
    assert.equal(log.filter((l) => l.startsWith('history ')).length, 1, 'still one undo step');
}

// 9. Another document with the same size is refused
{
    const { PD, log } = setup();
    assert.throws(() => PD.run({ v: 2, width: 1000, height: 800, filePath: 'C:/tmp/warped.png', docId: 43 }), /ảnh khác/);
    assert.equal(log.length, 0);
}

console.log('PASS: perspective-draw (layer source, info, exact alignment, Content-Aware Fill, Gen Fill select, Auto-Crop, cleanup, size guard)');
