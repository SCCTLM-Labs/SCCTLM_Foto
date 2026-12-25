// Run: node tests/check-perspective-history.js
// Undo/redo steps and the per-image constraint-line store behind the Perspective window.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const window = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/app/js/perspective-history.js'), 'utf8'), { window, JSON, Date, Object });
const H = window.scctlmFotoPerspectiveHistory;
const plain = (v) => JSON.parse(JSON.stringify(v));
const snap = (n) => ({ constraints: Array.from({ length: n }, (_, i) => ({ id: 'c' + i })), scale: 100 });

// 1. Undo, redo, unchanged steps ignored, a new step drops the redo branch
const h = H.createHistory(snap(0));
assert.equal(h.undo(), null);
assert.equal(h.push(snap(0)), false, 'no step when nothing changed');
h.push(snap(1));
h.push(snap(2));
assert.deepEqual(plain(h.undo()), snap(1));
assert.deepEqual(plain(h.redo()), snap(2));
h.undo();
h.push(snap(3));
assert.equal(h.canRedo(), false);
assert.deepEqual(plain(h.undo()), snap(1));

// 2. A step is a copy: later edits to the live state do not leak into it
const live = snap(1);
const h2 = H.createHistory(live);
live.constraints[0].id = 'changed';
h2.push(live);
assert.equal(h2.undo().constraints[0].id, 'c0');

// 3. Bounded length
const h3 = H.createHistory(snap(0));
for (let i = 1; i <= 150; i++) h3.push(snap(i));
let count = 0;
while (h3.undo()) count++;
assert.equal(count, 99);

// 4. Store: survives reopening, keeps images apart, drops empty sets, session-only keys are not written
const disk = {};
const storage = { getItem: (k) => (k in disk ? disk[k] : null), setItem: (k, v) => { disk[k] = v; } };
let store = H.createStore(storage, 'k');
store.set('file:a|10', snap(2), false);
store.set('file:b|11', snap(1), true);
store.set(H.MEMORY_ONLY + '7', snap(1), false);
assert.equal(store.get(H.MEMORY_ONLY + '7').constraints.length, 1);
store = H.createStore(storage, 'k');
assert.equal(store.get('file:a|10').constraints.length, 2);
assert.equal(store.get('file:a|10').applied, false);
assert.equal(store.get('file:b|11').applied, true);
assert.equal(store.get(H.MEMORY_ONLY + '7'), null);
store.set('file:a|10', snap(0), false);
assert.equal(store.get('file:a|10'), null);
for (let i = 0; i < 60; i++) store.set('file:n' + i, snap(1), false);
assert.ok(Object.keys(JSON.parse(disk.k)).length <= 30);

// 5. Corrupt or blocked storage never breaks the window
assert.equal(H.createStore({ getItem: () => '{oops', setItem() {} }, 'k').get('x'), null);
assert.doesNotThrow(() => H.createStore({ getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } }, 'k').set('a', snap(1)));

console.log('check-perspective-history: OK');
