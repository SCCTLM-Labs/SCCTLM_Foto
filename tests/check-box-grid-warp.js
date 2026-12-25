/* Mockup warp descriptor: sheet rectangle comes from the Smart Object corners, the bend happens clear of the content rectangle */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
class Desc {
    constructor() { this.v = {}; }
    putObject(k, c, d) { this.v[k] = d; } putList(k, l) { this.v[k] = l.items; } putUnitDouble(k, u, n) { this.v[k] = n; }
    putReference() {} putEnumerated() {} putDouble() {} putInteger(k, n) { this.v[k] = n; } putBoolean() {} putString() {} putInteger64() {}
}
class List { constructor() { this.items = []; } putObject(c, d) { this.items.push(d); } }
class Ref { putEnumerated() {} putIdentifier() {} putProperty() {} putClass() {} }
const ctx = { $: {}, ActionDescriptor: Desc, ActionList: List, ActionReference: Ref, stringIDToTypeID: s => s, charIDToTypeID: s => s, UnitValue: n => n, DialogModes: { NO: 0 }, Math, Error };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/app/jsx/box-grid.jsx'), 'utf8'), ctx);
const E = ctx.$._ext_BOXGRID, n = 19, mesh = [];
for (let i = 0; i < n; i++) { mesh.push([]); for (let j = 0; j < n; j++) mesh[i].push([400 + j * 30, 200 + i * 20]); }
let sent, moved, after = [400, 200, 940, 200, 940, 560, 400, 560];
E.exec = (name, d) => { assert.strictEqual(name, 'transform'); sent = d.v.warp.v; };
const sheet = [37.5, 100, 1462.5, 100, 1462.5, 901, 37.5, 901];
E.corners = (id, key) => sent ? (key === 'transform' ? after : E.bad || after) : sheet;
const layer = { id: 7, translate: x => { moved = x; }, get bounds() { throw new Error('layer.bounds only covers the painted part'); } };
E.warp(mesh, layer, 1500);
assert.deepStrictEqual([sent.bounds.v.left, sent.bounds.v.top, sent.bounds.v.right, sent.bounds.v.bottom], [37.5, 100, 1462.5, 901]);
const env = sent.customEnvelopeWarp.v, xs = env.meshPoints.map(p => p.v.horizontal);
assert.strictEqual(env.meshPoints.length, n * n); assert.strictEqual(env.quiltSliceX.length, 7); assert.strictEqual(sent.deformNumRows, n);
assert(Math.min(...xs) > 1500, 'every point must be right of the content rectangle');
assert.strictEqual(Math.min(...xs) + moved, 400, 'the layer must come back to where the mesh is');
sent = null; E.bad = [0, 0].concat(after.slice(2));
assert.throws(() => E.warp(mesh, layer, 1500), /SCCTLM/);
console.log('box-grid warp ok');
