// Run: node tests/check-box-grid-mockup.js
// Khung mockup trên Mặt cong: tỉ lệ thật của bề mặt, viền và lưới bẻ cong khớp tấm lưới dưới 1 px.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const box = { window: {} };
for (const f of ['box-grid-free', 'box-grid-surface', 'box-grid-mockup']) vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/app/js/' + f + '.js'), 'utf8'), box);
const M = box.window.scctlmFotoBoxSurface, K = box.window.scctlmFotoBoxMockup;
const bez = (p, t) => [0, 1].map((i) => (1 - t) ** 3 * p[0][i] + 3 * t * (1 - t) ** 2 * p[1][i] + 3 * t * t * (1 - t) * p[2][i] + t ** 3 * p[3][i]);
const SIZE = 2000; let worst = 0;
for (const aspect of [0.7, 1.5]) for (const shape of Object.keys(M.SHAPES)) for (const form of ['full', 'round', 'oval']) for (const fit of [0, 1, 16 / 9]) for (const pad of [0, 15]) {
    const s = M.create(aspect, shape), why = [aspect, shape, form, fit, pad].join(' '); s.frame = Object.assign(K.create(), { on: true, shape: form, fit, pad });
    assert.ok(K.valid(s.frame) && M.valid(s), why);
    const r = K.region(s), at = K.place(s), px = (x, y) => { const p = at(x, y); return [(p[0] + aspect / 2) * SIZE, (p[1] + 0.5) * SIZE]; };
    assert.ok(r.u >= -1e-9 && r.v >= -1e-9 && r.u + r.w <= 1 + 1e-9 && r.v + r.h <= 1 + 1e-9, why); if (fit) assert.ok(Math.abs(r.ratio - fit) < 1e-9, why);
    if (form === 'full') {
        const g = K.mesh(s, SIZE), n = (g.length - 1) / 3;
        for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (const [tx, ty] of [[0.5, 0.5], [0.17, 0.83], [1, 0.5]]) {
            const p = bez([0, 1, 2, 3].map((j) => bez([0, 1, 2, 3].map((i) => g[3 * a + j][3 * b + i]), tx)), ty), w = px((b + tx) / n, (a + ty) / n); worst = Math.max(worst, Math.hypot(p[0] - w[0], p[1] - w[1]));
        }
    }
    const o = K.outline(s, SIZE); assert.ok(o.length >= 16 && o.every((p) => p.length === 6 && p.every(Number.isFinite)), why);
    if (form === 'oval') { const e = Array.from({ length: 4000 }, (_, i) => px(0.5 + 0.5 * Math.cos(i / 4000 * 2 * Math.PI), 0.5 + 0.5 * Math.sin(i / 4000 * 2 * Math.PI)));
        o.forEach((k, i) => { const nx = o[(i + 1) % o.length], p = bez([k.slice(0, 2), k.slice(4), nx.slice(2, 4), nx.slice(0, 2)], 0.5); assert.ok(Math.min(...e.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]))) < 2, 'outline ' + why); }); }
    const c = K.content(s, SIZE); assert.ok(c.w >= 1 && c.w <= 6000 && c.h <= 6001 && Math.abs(c.w / c.h / r.ratio - 1) < 0.02, why + ' content ' + JSON.stringify(c));
}
assert.ok(worst < 1, 'warp error px ' + worst);
// Mặt bàn 2 × 1 chụp xiên: suy lại đúng tỉ lệ dù trên ảnh trông dẹt
for (const [yaw, pitch] of [[0.5, 0.6], [-0.7, 0.4], [0.3, 0.9]]) {
    const f = 1.2, cam = ([x, z]) => { const X = x * Math.cos(yaw) - z * Math.sin(yaw), Z = x * Math.sin(yaw) + z * Math.cos(yaw), y = Z * Math.sin(pitch), d = 6 + Z * Math.cos(pitch); return [f * X / d, -f * y / d]; };
    const s = M.create(1.5, 'table'); s.quad = [[-1, 0.5], [1, 0.5], [1, -0.5], [-1, -0.5]].map(cam); assert.ok(Math.abs(K.ratio(s) - 2) < 0.02, 'true ratio ' + K.ratio(s));
}
console.log('PASS: mockup frame, true surface ratio and warp mesh (max error ' + worst.toFixed(2) + ' px at 2000 px)');
