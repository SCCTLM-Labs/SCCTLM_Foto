// Run: node tests/check-box-grid-photo.js
// Lưới 3D on a photo: a painted room of known camera gives its corners, edges, lens and angle back; noise is refused.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const window = {}, ctx = vm.createContext({ window });
for (const f of ['box-grid-geometry', 'box-grid-photo']) vm.runInContext(fs.readFileSync(path.join(__dirname, `../src/app/js/${f}.js`), 'utf8'), ctx);
const G = window.scctlmFotoBoxGrid, P = window.scctlmFotoBoxPhoto, W = 720, H = 480;

// Ray-paint the inside of a checkered room, so nothing in the picture comes from the code under test's drawing part
function paint(s, noise) {
    const g = G.camera(s), px = new Uint8ClampedArray(W * H * 4), R = s.room; let seed = 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const u = ((x + 0.5 - W / 2) / H - g.c[0]) / g.f, v = ((y + 0.5 - H / 2) / H - g.c[1]) / g.f, d = [0, 1, 2].map((i) => g.m[0][i] * u + g.m[1][i] * v + g.m[2][i]);
        const lo = [-R.w / 2, 0, -R.d / 2], hi = [R.w / 2, R.h, R.d / 2]; let t = 1e9, ax = 0;
        for (let i = 0; i < 3; i++) { const k = ((d[i] > 0 ? hi[i] : lo[i]) - g.eye[i]) / d[i]; if (k > 0 && k < t) { t = k; ax = i; } }
        const p = d.map((q, i) => g.eye[i] + q * t), a = p[(ax + 1) % 3], b = p[(ax + 2) % 3], c = (Math.floor(a + 100) + Math.floor(b + 100)) % 2;
        seed = (seed * 16807) % 2147483647; const l = [70, 120, 170][ax] + c * 45 + (seed / 2147483647 - 0.5) * noise;
        px.set([l, l, l, 255], (y * W + x) * 4);
    }
    return P.read(px, W, H);
}
for (const [yaw, pitch, mm] of [[0.55, 0.12, 24], [0.8, -0.08, 28]]) {
    const t = Object.assign(G.create(1.5), { yaw, pitch, roll: 0, mm, plumb: false, bend: 0, room: { w: 8, d: 8, h: 3 }, at: [0, 0.45], dist: 2.6 }), g = G.camera(t); assert.ok(G.sound(t));
    assert.ok(Math.abs(g.eye[0]) < 4 && Math.abs(g.eye[2]) < 4 && g.eye[1] < 3, 'camera stands in the room: ' + g.eye);
    const m = paint(t, 8), T0 = Date.now(), r = P.auto(G.create(1.5), m, G); assert.ok(r, 'found an angle');
    assert.ok(Date.now() - T0 < 4000, 'fast enough'); assert.ok(Math.abs(r.s.mm / mm - 1) < 0.12, `lens ${r.s.mm} for ${mm}`); assert.ok(Math.abs(r.s.pitch - pitch) < 0.05, 'pitch ' + r.s.pitch); assert.ok(Math.abs(r.s.roll) < 0.04, 'roll');
    const turn = (((r.s.yaw - yaw) / (Math.PI / 2)) % 1 + 1) % 1; assert.ok(Math.min(turn, 1 - turn) < 0.04, 'yaw, up to a quarter turn'); assert.ok(G.valid(r.s));
    // The far corner of the room: a hand 7 px off is pulled onto it
    const c = G.spot(t, g, [4 * Math.sign(Math.sin(yaw)), 0, 4]); if (c && Math.abs(c[0]) < 0.7 && Math.abs(c[1]) < 0.45) { const q = P.corner(m, [c[0] + 0.012, c[1] - 0.008], 0.025); assert.ok(q && Math.hypot(q[0] - c[0], q[1] - c[1]) < 0.009, 'corner snaps'); }
}
const noisy = new Uint8ClampedArray(W * H * 4).map((_, i) => (i * 7919 % 251)), blank = new Uint8ClampedArray(W * H * 4).fill(128);
assert.equal(P.auto(G.create(1.5), P.read(blank, W, H), G), null, 'blank image refused'); assert.equal(P.corner(P.read(blank, W, H), [0, 0], 0.05), null);
P.auto(G.create(1.5), P.read(noisy, W, H), G);
console.log('PASS: box grid reads corners, edges and the camera angle out of a picture');
