// Run: node tests/check-box-grid-free.js
// Cách dựng Tự do của Lưới 3D: góc và điểm tụ kéo độc lập, uốn cong theo ảnh, nét vẽ ra vẫn đúng chỗ.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const box = { window: {} };
for (const f of ['box-grid-geometry', 'box-grid-free']) vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/app/js/' + f + '.js'), 'utf8'), box);
const F = box.window.scctlmFotoBoxFree, G = box.window.scctlmFotoBoxGrid;
const near = (a, b, e, why) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < e, `${why}: ${a} vs ${b}`);
const add = (p, x, y) => [p[0] + x, p[1] + y];

for (const aspect of [0.7, 1, 1.5, 2.4]) for (const points of [1, 2, 3]) for (const bend of [0, 60, 100]) {
    const why = [aspect, points, bend].join(' ');
    let s = Object.assign(F.create(aspect, points), { bend }); s = F.settle(s, -1); assert.ok(s && F.valid(s), 'start ' + why);
    if (points > 1) for (let i = 0; i < 4; i++) { const to = add(s.quad[i], 0.02, 0.015), n = F.moveCorner(s, i, to); assert.ok(n, 'corner ' + why); near(n.quad[i], to, 1e-6, 'corner follows ' + why); }
    const feet = F.build(s, 1).feet;
    for (let i = 0; i < 4; i++) { const n = F.moveFoot(s, i, add(feet[i], 0, 0.03)); assert.ok(F.valid(n), 'foot ' + why); near(F.build(n, 1).feet[i], add(feet[i], 0, 0.03), 0.02, 'foot follows ' + why + ' ' + i); }
    const k = F.strokes(s, 1000);
    for (const g of ['x', 'y', 'box']) for (const l of k[g]) for (const q of l) assert.ok(q.length === 6 && q.every(Number.isFinite), 'finite ' + why);
    assert.ok(k.box.length && k.y.length, 'strokes ' + why);
}
// Không khoá chân trời: mỗi góc đi một mình, ba góc kia đứng yên
{ const s = Object.assign(F.create(1.5), { level: false }), n = F.moveCorner(s, 1, add(s.quad[1], 0.08, -0.05)); for (const i of [0, 2, 3]) near(n.quad[i], s.quad[i], 1e-12, 'others stay'); assert.ok(Math.abs(F.solve(n).roll) > 0.005, 'horizon may tilt'); }
// Kéo giữa cạnh: lấy lại đúng độ cong đã dùng, góc đứng yên
{ const s = Object.assign(F.create(1.5), { level: false, bend: 64 }), mid = F.build(s, 1).bends[2], n = F.bendTo(Object.assign(F.copy(s), { bend: 0 }), 2, mid); assert.ok(Math.abs(n.bend - 64) <= 4, 'bend ' + n.bend); near(n.quad[2], s.quad[2], 1e-12, 'corner stays'); }
// Điểm tụ dò từ máy ảnh dựng lại được lưới cùng điểm tụ
{ const v = G.vanishing(G.angle(G.create(1.5), 'high')), n = F.fromVanish(F.create(1.5), v[0], v[1]); assert.ok(n && F.valid(n)); const g = F.solve(n), pair = [g.v1, g.v2].sort((a, b) => a[0] - b[0]), want = v.slice().sort((a, b) => a[0] - b[0]); near(pair[0], want[0], 1e-3, 'v'); near(pair[1], want[1], 1e-3, 'v'); }
// Điểm tụ theo tay
{ const s = F.create(1.5), b = F.build(F.settle(s, -1), 1), to = add(b.v1, 0.05, 0), n = F.moveVanish(F.settle(s, -1), 1, to); near(F.build(n, 1).v1, to, 1e-3, 'vanishing point follows'); }
// Ô mặt hộp nằm trên cạnh mặt
{ const s = F.settle(F.create(1.5), -1); s.show.face = true; assert.equal(F.build(s, 1).face.length, 18); }
{
    // Alt + kéo: đúng một góc đổi chỗ, bảy góc kia đứng yên trên ảnh
    const F2 = box.window.scctlmFotoBoxFree, spots = (s) => { const b = F2.build(s, 1); return b.corners.concat(b.feet); };
    for (const points of [1, 2, 3]) for (const bend of [0, 70]) for (let i = 0; i < 8; i++) {
        const s = F2.settle(Object.assign(F2.create(1.5, points), { bend }), -1), was = spots(s), to = [was[i][0] + 0.03, was[i][1] - 0.02], n = F2.moveAlone(s, i, to), now = spots(n);
        assert.ok(F2.valid(n), 'valid'); now.forEach((p, k) => { const w = k === i ? to : was[k]; assert.ok(Math.hypot(p[0] - w[0], p[1] - w[1]) < 1e-6, `alone ${points} ${bend} ${i} moved ${k}`); });
        if (i > 3) { assert.equal(n.level, s.level); const back = F2.dropFoot(n, i - 4), b = spots(back); assert.ok(Math.hypot(b[i][0] - was[i][0], b[i][1] - was[i][1]) < 1e-6, 'foot returns'); }
        // Đã chỉnh riêng: kéo thường một góc trên chỉ mang theo góc dưới của nó, không hất góc nào đi
        const free = Object.assign(F2.copy(n), { points: Math.max(2, n.points), level: false }), a0 = spots(free);
        for (let j = 0; j < 4; j++) { const f = F2.moveCorner(free, j, [a0[j][0] + 0.02, a0[j][1] + 0.01]); if (f) spots(f).forEach((p, k) => { const m = k % 4 === j; assert.ok(Math.hypot(p[0] - a0[k][0] - (m ? 0.02 : 0), p[1] - a0[k][1] - (m ? 0.01 : 0)) < 1e-6, `carry ${j} moved ${k}`); }); }
        spots(F2.moveFoot(free, 1, [0.1, 0.4])).forEach((p, k) => { const w = k === 5 ? [0.1, 0.4] : a0[k]; assert.ok(Math.hypot(p[0] - w[0], p[1] - w[1]) < 1e-6, 'loose foot'); });
        n.show.face = true; for (const k of ['box', 'face']) for (const l of F2.strokes(n, 1000)[k]) assert.ok(l.flat().every(Number.isFinite), 'finite strokes');
    }
}
console.log('PASS: free box grid, bending, vanishing points and vector strokes');
