// Run: node tests/check-box-grid-draw.js
// Runs jsx/box-grid.jsx against a small Photoshop stub: new grid, update in place, undo on failure, wrong document.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function host(opt) {
    let next = 100;
    const doc = { id: 5, resolution: 300, mode: opt.mode || 'DocumentMode.RGB', width: { as: () => 1500 }, height: { as: () => 1000 }, layers: [], history: 'start', channels: { list: [], add() { const c = { remove() { doc.channels.list = []; } }; doc.channels.list.push(c); return c; } }, componentChannels: ['r', 'g', 'b'] };
    const node = (type, parent) => ({ type, parent, id: next++, name: '', visible: true, allLocked: false, tag: null,
        list() { return parent ? parent.kids : doc.layers; },
        remove() { assert.ok(!this.allLocked, 'a locked layer cannot be removed'); this.list().splice(this.list().indexOf(this), 1); this.gone = true; },
        move(other, where) { assert.equal(where, 'before'); this.list().splice(this.list().indexOf(this), 1); doc.layers.splice(doc.layers.indexOf(other), 0, this); } });
    const all = () => doc.layers.flatMap((l) => [l].concat(l.kids || []));
    const group = () => { const g = node('group', null); g.kids = []; Object.defineProperty(g, 'layers', { get: () => g.kids }); g.artLayers = { add() { const l = node('art', g); g.kids.unshift(l); doc.activeLayer = l; return l; } }; return g; };
    doc.layerSets = { add() { const g = group(); doc.layers.unshift(g); doc.activeLayer = g; return g; } };
    const base = node('art', null); base.name = 'Photo'; doc.layers.push(base); doc.activeLayer = base; doc.picked = [base.id];
    let marquee = !!opt.marquee;
    doc.selection = { get bounds() { if (!marquee) throw new Error('none'); return []; }, store() {}, deselect() { marquee = false; }, load() { marquee = true; } };
    Object.defineProperty(doc, 'activeHistoryState', { get: () => doc.history, set: (v) => { doc.history = v; doc.rolledBack = true; } });
    doc.suspendHistory = (name, code) => { doc.steps = (doc.steps || 0) + 1; vm.runInContext(code, ctx); };

    class Bag { constructor() { this.v = {}; } getObjectValue(k) { return this.v[k]; } getString(k) { return this.v[k]; } getInteger(k) { return this.v[k]; } getEnumerationValue(k) { return this.v[k]; } getList(k) { return this.v[k]; } hasKey(k) { return k in this.v; } }
    for (const m of ['putDouble', 'putBoolean', 'putString', 'putInteger', 'putList', 'putReference']) Bag.prototype[m] = function (k, v) { this.v[k] = v; };
    Bag.prototype.putUnitDouble = function (k, u, v) { assert.ok(Number.isFinite(v), k); this.v[k] = v; };
    Bag.prototype.putEnumerated = function (k, t, v) { this.v[k] = v; };
    Bag.prototype.putObject = function (k, c, v) { this.v[k] = v; };
    class Ref { putIdentifier(c, id) { this.layer = id; } putEnumerated(c) { this.target = c; } putIndex(c, i) { this.index = i; } putProperty(c, k) { this.key = k; } putClass(c) { this.cls = c; } }
    class List { constructor() { this.items = []; } get count() { return this.items.length; } putObject(c, v) { this.items.push(v); } putUnitDouble(u, v) { this.items.push(v); } getReference(i) { return { getIdentifier: () => this.items[i] }; } }
    // Photoshop's stack, bottom = 1, with an end marker under each group
    const stack = () => { const o = []; [...doc.layers].reverse().forEach((l) => { if (l.kids) { o.push({ sec: 'layerSectionEnd', id: -l.id }); [...l.kids].reverse().forEach((k) => o.push({ sec: 'layerSectionContent', id: k.id, tag: k.tag })); o.push({ sec: 'layerSectionStart', id: l.id }); } else o.push({ sec: 'layerSectionContent', id: l.id, tag: l.tag }); }); return o; };
    const ctx = vm.createContext({
        $: {}, app: { documents: [doc], activeDocument: doc, preferences: {} }, Units: { PIXELS: 'px' }, DialogModes: { NO: 'no' }, ElementPlacement: { PLACEBEFORE: 'before' },
        ActionDescriptor: Bag, ActionReference: Ref, ActionList: List, stringIDToTypeID: (s) => s, typeIDToStringID: (s) => s,
        executeActionGet(r) {
            const b = new Bag();
            if (r.key === 'targetLayersIDs') { const l = new List(); l.items = doc.picked.slice(); b.v[r.key] = l; return b; }
            if (r.key === 'numberOfLayers') { b.v[r.key] = stack().length; return b; }
            const s = r.index ? stack()[r.index - 1] : stack().find((x) => x.id === r.layer);
            if (r.key === 'layerID') b.v.layerID = s.id;
            if (r.key === 'layerSection') b.v.layerSection = s.sec;
            if (r.key === 'generatorSettings' && s.tag) { const g = new Bag(); g.v[s.tag[0]] = s.tag[1]; b.v.generatorSettings = g; }
            return b;
        },
        executeAction(name, d) {
            if (name === 'select') { const l = all().find((x) => x.id === d.v.null.layer); if (!l) throw new Error('no layer'); doc.activeLayer = l; doc.picked = d.v.selectionModifier ? doc.picked.concat(l.id) : [l.id]; return; }
            if (name === 'make') {
                if (opt.fail && doc.made === opt.fail) throw new Error('disk full');
                assert.ok(!marquee, 'no live marquee while drawing'); doc.made = (doc.made || 0) + 1;
                const g = doc.activeLayer.parent; assert.ok(g, 'shapes land in the group'); if (opt.reuse && doc.activeLayer.type === 'art') { const e = doc.activeLayer; e.type = 'shape'; e.desc = d.v.using; return; } const l = node('shape', g); l.desc = d.v.using; g.kids.unshift(l); doc.activeLayer = l; return;
            }
            if (name === 'set') { all().find((x) => x.id === d.v.null.layer).tag = [d.v.property, d.v.to]; return; }
            throw new Error('unexpected ' + name);
        }
    });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/app/jsx/box-grid.jsx'), 'utf8'), ctx);
    return { doc, api: ctx.$._ext_BOXGRID, base, marquee: () => marquee };
}
const part = (name) => ({ name, subs: [[[0, 0, 0, 0, 0, 0], [9, 9, 9, 9, 9, 9]]], rgb: [255, 0, 0], width: 1, opacity: 60, dash: [] });
const spec = (state, replace) => ({ doc: 5, width: 1500, height: 1000, replace: replace || 0, state, parts: [part('Trục X'), part('Khối hộp')] });

const a = host({ marquee: true });
assert.equal(a.api.info(), '5|1500|1000|0|', 'no grid yet');
a.api.run(spec('{"v":1}'));
const [g] = a.doc.layers;
assert.deepEqual(g.kids.map((k) => k.name), ['Khối hộp', 'Trục X'], 'one vector layer per direction, nothing left over');
assert.ok(g.allLocked, 'group is locked'); assert.equal(a.doc.steps, 1, 'one undo step');
assert.equal(a.doc.activeLayer, a.base, 'the user keeps their layer'); assert.ok(a.marquee(), 'marquee is back'); assert.equal(a.doc.channels.list.length, 0, 'temporary channel removed');
const st = g.kids[0].desc.v.strokeStyle.v; assert.equal(st.fillEnabled, false); assert.equal(st.strokeEnabled, true);
assert.equal(a.api.info(), `5|1500|1000|${g.id}|{"v":1}`);

// Update keeps name, place and visibility
const top = a.doc.layerSets.add(); top.name = 'Above'; g.name = 'My grid'; g.visible = false; a.doc.picked = [a.base.id]; a.doc.activeLayer = a.base;
a.api.run(spec('{"v":2}', g.id));
assert.ok(g.gone); assert.deepEqual(a.doc.layers.map((l) => l.name), ['Above', 'My grid', 'Photo']); assert.equal(a.doc.layers[1].visible, false); assert.ok(a.doc.layers[1].allLocked);
assert.match(a.api.info(), /\|\{"v":2\}$/);
// Two grids: the selected one wins, else the topmost
a.api.run(spec('{"v":3}')); assert.match(a.api.info(), /"v":3/); a.doc.picked = [a.doc.layers.find((l) => l.name === 'My grid').id]; assert.match(a.api.info(), /"v":2/);

const u = host({ reuse: true }); u.api.run(spec('{}')); assert.equal(u.doc.layers[0].kids.length, 2, 'an empty layer reused as the first shape is kept');
const f = host({ fail: 1 }); assert.throws(() => f.api.run(spec('{}')), /disk full/); assert.ok(f.doc.rolledBack, 'a failed draw is rolled back');
assert.throws(() => host({}).api.run(Object.assign(spec('{}'), { doc: 6 })), /kh\u00E1c/); assert.throws(() => host({ mode: 'DocumentMode.INDEXEDCOLOR' }).api.run(spec('{}')), /RGB/);
console.log('PASS: box grid draws locked vector layers in one undo step, updates in place and rolls back on failure');
