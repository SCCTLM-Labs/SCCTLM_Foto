// Run: node tests/check-box-grid.js
// Lưới 3D: the camera projects like a real one, photo matching finds it back, lenses invert, strokes stay on the true curve.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const window = {};
vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/app/js/box-grid-geometry.js'), 'utf8'), vm.createContext({ window }));
const G = window.scctlmFotoBoxGrid;
const near = (a, b, e, why) => assert.ok(Math.abs(a - b) < e, `${why}: ${a} vs ${b}`);
const put = (s, p) => G.spot(s, G.camera(s), p);
const KEYS = ['floor', 'walls', 'ceil', 'rx', 'ry', 'rz', 'horizon', 'room', 'items'];

// Every angle, format and lens: camera above the floor, floor visible, all numbers finite, tiles laid as asked
for (const key of Object.keys(G.ANGLES)) for (const aspect of [0.56, 1, 1.5, 2.4]) for (const bend of [0, 60, 100]) {
    let s = Object.assign(G.create(aspect), { bend }); s.show = { floor: true, walls: true, ceil: true, rays: true, horizon: true }; s.items.push(Object.assign({ x: 1, z: -1, k: 'post' }, G.NEW.post)); s = G.angle(s, key);
    const why = `${key} ${aspect} ${bend}`; assert.ok(G.valid(s), why); assert.ok(G.valid(JSON.parse(JSON.stringify(s))), why);
    const k = G.strokes(s, 1000);
    for (const part of KEYS) k[part].flat(2).forEach((v) => assert.ok(Number.isFinite(v), why + part));
    assert.ok(k.floor.length > 8, why + ' floor'); assert.ok(k.room.length > 2, why + ' room'); assert.ok(k.items.length > 4, why + ' items');
    const total = KEYS.reduce((n, p) => n + k[p].reduce((m, l) => m + l.length, 0), 0); assert.ok(total < 12000, `${why}: ${total} points`);
}
const s = G.create(1.5);
near(G.camera(s).eye[1], 1.6, 1e-9, 'eye level is 1.6 m');
assert.equal(G.build(Object.assign(G.copy(s), { room: { w: 6, d: 5, h: 3 }, cell: 0.5 })).floor.length, 13 + 11, 'one line per tile edge');

// Plumb verticals stay vertical, and the horizon sits at eye height whatever the distance
const a = put(s, [2, 0, 1]), b = put(s, [2, 3, 1]); near(a[0], b[0], 1e-9, 'upright edge');
for (const p of [[2, 1.6, 1], [-1, 1.6, 2]]) near(put(s, p)[1], 0, 1e-9, 'eye-height points lie on the horizon');
const iso = G.angle(s, 'iso'), L = (p, q) => Math.hypot(...put(iso, p).map((v, i) => v - put(iso, q)[i]));
near(L([0, 0, 0], [1, 0, 0]) / L([0, 0, 0], [0, 1, 0]), 1, 0.01, 'isometric: equal axes'); near(L([0, 0, 0], [0, 0, 1]) / L([0, 0, 0], [0, 1, 0]), 1, 0.01, 'isometric: equal axes');

// Hand to world and back
for (const bend of [0, 80]) { const t = Object.assign(G.angle(s, 'high'), { bend }), f = G.onFloor(t, put(t, [1.2, 0, -0.7])); near(f[0], 1.2, 1e-6, 'floor x'); near(f[1], -0.7, 1e-6, 'floor z'); near(G.heightAt(t, 1, 1, put(t, [1, 2.2, 1])), 2.2, 1e-6, 'height'); }

// Dolly zoom keeps the pivot plane size; eye slider lands on the asked height
const z = G.setLens(s, 85), size = (t) => { const g = G.camera(t); return g.f / t.dist; }; near(size(z), size(s), 1e-9, 'same size after a lens change'); near(G.camera(G.setEye(s, 3)).eye[1], 3, 1e-9, 'eye height');

// Photo matching: marks laid on a known camera give the same lens and angles
for (const [yaw, pitch, roll, mm, low] of [[0.6, 0.3, 0, 35, 0.35], [0.8, 0.15, 0.06, 24, 0.35], [0.4, -0.2, -0.05, 50, 0.55]]) {
    let t = Object.assign(G.create(1.5), { yaw, pitch, roll, mm, plumb: false, at: [0, low], dist: 6 }); assert.ok(G.sound(t), 'camera above floor');
    const X = (y, z) => [put(t, [-1, y, z]), put(t, [1, y, z])], Z = (x, y) => [put(t, [x, y, -1]), put(t, [x, y, 1])];
    const m = G.match(Object.assign(G.copy(t), { yaw: 0, pitch: 0, roll: 0, mm: 28, marks: [X(0, 1), X(2, -1), Z(1, 0), Z(-1, 2)] }));
    assert.ok(m, 'solved'); for (const k of ['yaw', 'pitch', 'roll']) near(m[k], t[k], 1e-6, k); near(m.mm, mm, 1e-4, 'mm');
}
assert.ok(G.match(Object.assign(G.create(1.5), { mode: 'marks' })), 'starting marks solve');
assert.equal(G.match(Object.assign(G.create(1.5), { marks: [[[0, 0], [0.1, 0]], [[0, 0.1], [0.1, 0.1]], [[0, 0], [0, 0.1]], [[0.2, 0], [0.2, 0.1]]] })), null, 'parallel marks are refused');

// Box corners: drag them one by one onto a room seen by another camera; that camera comes back and every corner lands
for (const [yaw, pitch, mm, at] of [[0.5, 0.35, 30, [0.05, 0.12]], [0.75, 0.2, 40, [-0.04, 0.2]], [0.35, 0.6, 28, [0, 0.05]]]) {
    const t = Object.assign(G.create(1.5), { yaw, pitch, roll: 0, mm, plumb: false, at, dist: 9, room: { w: 5, d: 4, h: 2.6 } }), goal = G.corners(t);
    let c = Object.assign(G.angle(G.create(1.5), 'high'), { mode: 'box' });
    for (const i of [0, 1, 2, 3, 6, 5, 7, 4]) for (let k = 1; k <= 8; k++) { const now = G.corners(c)[i], n = G.dragCorner(c, i, [now[0] + (goal[i][0] - now[0]) * k / 8, now[1] + (goal[i][1] - now[1]) * k / 8]); assert.ok(n, `corner ${i} step ${k}`); c = n; }
    assert.ok(G.misfit(c) < 1e-3, 'all eight corners land: ' + G.misfit(c)); near(c.yaw, yaw, 0.01, 'yaw'); near(c.pitch, pitch, 0.01, 'pitch'); near(c.mm, mm, 0.6, 'mm'); assert.ok(G.valid(c));
    const m = G.shift(c, 0.03, -0.02); assert.ok(m && G.misfit(m) < 0.01, 'the whole grid follows the hand');
}
{ const h = Object.assign(G.angle(G.create(1.5), 'eye'), { mode: 'box' }), p = G.corners(h)[2], n = G.dragCorner(h, 2, [p[0] + 0.03, p[1] + 0.02]); assert.ok(n, 'first drag from a plumb view'); near(G.corners(n)[2][0], p[0] + 0.03, 1e-3, 'held corner'); }
{ const p = G.shift(s, 0.1, 0.02), a = G.spot(p, G.camera(p), [0, 0, 0]), b = put(s, [0, 0, 0]); near(a[0] - b[0], 0.1, 1e-9, 'space drag'); near(p.yaw, s.yaw, 1e-12, 'same angle'); }

// Turning never puts the camera under the floor
let d = G.angle(s, 'high'); for (let i = 0; i < 60; i++) d = G.turn(d, 0.05, -0.08) || d; assert.ok(G.camera(d).eye[1] > 0); assert.ok(G.valid(d));
for (const bad of [null, {}, { v: 1 }, Object.assign(G.copy(s), { mm: NaN }), Object.assign(G.copy(s), { items: [{ k: 'x' }] })]) assert.equal(G.valid(bad), false, 'broken state refused');
for (const it of s.items) { const o = G.outline(s, it); assert.ok(G.inside(o, put(s, [it.x, it.h / 2, it.z])), it.k + ' can be clicked'); assert.ok(!G.inside(o, [0.74, -0.49])); }

// Lens there and back
for (const bend of [0, 50, 100]) for (const p of [[0, 0], [0.3, -0.2], [0.75, 0.5]]) { const t = { aspect: 1.5, bend }, r = G.toShown(G.toStraight(p, t), t); near(r[0], p[0], 1e-9, 'lens'); near(r[1], p[1], 1e-9, 'lens'); }

// Vector strokes: the few bezier points must stay on the true curve (4000 px tall image, under 1 px off)
const H = 4000;
for (const key of ['eye', 'high', 'low']) for (const bend of [40, 100]) {
    const t = Object.assign(G.create(1.5), { bend }); t.show = { floor: true, walls: true, ceil: true, rays: true, horizon: true }; const v = G.angle(t, key), k = G.strokes(v, H); let worst = 0;
    const back = (x, y) => G.toStraight([x / H - 0.75, y / H - 0.5], v);
    for (const part of ['floor', 'walls', 'ceil', 'rx', 'rz', 'horizon', 'room']) for (const line of k[part]) {
        const all = [];
        for (let i = 1; i < line.length; i++) for (let j = 0; j <= 8; j++) { const u = j / 8, w = 1 - u, A = line[i - 1], B = line[i], c = (n) => w * w * w * A[n] + 3 * w * w * u * A[n + 4] + 3 * w * u * u * B[n + 2] + u * u * u * B[n]; all.push([c(0), c(1)]); }
        const p = back(...all[0]), e = back(...all[all.length - 1]), len = Math.hypot(e[0] - p[0], e[1] - p[1]); if (len * H < 40) continue;
        for (const q of all) { const r = back(...q), off = ((r[0] - p[0]) * (e[1] - p[1]) - (r[1] - p[1]) * (e[0] - p[0])) / len, on = G.toShown([r[0] - off * (e[1] - p[1]) / len, r[1] + off * (e[0] - p[0]) / len], v); worst = Math.max(worst, Math.hypot((on[0] + 0.75) * H - q[0], (on[1] + 0.5) * H - q[1])); }
    }
    assert.ok(worst < 1, `${key} ${bend}: ${worst.toFixed(2)} px off`);
}
// Kéo góc phòng: góc đối diện đứng yên, khối trên ảnh không nhúc nhích
for (const name of ['eye', 'high', 'iso']) { const o = G.angle(G.create(1.5), name), was = G.corners(o), n0 = G.copy(o); n0.room.w += 1; n0.room.d += 0.5; const n = G.recentre(n0, 0.5, 0.25), now = G.corners(n); near(now[0][0], was[0][0], 1e-9); near(now[0][1], was[0][1], 1e-9); const at = (x) => G.spot(x, G.camera(x), [x.items[0].x, 0, x.items[0].z]); near(at(n)[0], at(o)[0], 1e-9); near(at(n)[1], at(o)[1], 1e-9); }
console.log('PASS: box grid camera, photo matching, lenses and vector strokes');
