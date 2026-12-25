// Run: node tests/check-box-grid-surface.js
// Kiểu Mặt cong của Lưới 3D: cạnh đi qua điểm kéo, ô theo phối cảnh, quấn trụ, tự ôm mép, nét vẽ ra đúng chỗ.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const box = { window: {} };
for (const f of ['box-grid-free', 'box-grid-photo', 'box-grid-surface']) vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/app/js/' + f + '.js'), 'utf8'), box);
const M = box.window.scctlmFotoBoxSurface, P = box.window.scctlmFotoBoxPhoto;
const near = (a, b, e, why) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < e, `${why}: ${a} vs ${b}`);

for (const aspect of [0.6, 1, 1.5]) for (const shape of Object.keys(M.SHAPES)) {
    const s = M.create(aspect, shape), why = shape + ' ' + aspect; assert.ok(M.valid(s), why);
    const at = M.surface(s), q = s.quad;
    near(at(0, 0), q[0], 1e-9, why); near(at(1, 0), q[1], 1e-9, why); near(at(1, 1), q[2], 1e-9, why); near(at(0, 1), q[3], 1e-9, why);
    for (let i = 0; i < 4; i++) {
        const mid = M.build(s).mids[i], to = [mid[0] + 0.03, mid[1] - 0.04], n = M.moveEdge(s, i, to); assert.ok(M.valid(n), why); near(M.build(n).mids[i], to, 1e-9, 'edge follows ' + why);
        const line = M.build(n, 400).frame[i]; assert.ok(Math.min(...line.map((p) => Math.hypot(p[0] - to[0], p[1] - to[1]))) < 0.004, 'edge passes the handle ' + why);
        const c = M.moveCorner(s, i, [q[i][0] + 0.02, q[i][1] + 0.02]); assert.ok(c, why); near(c.edge[i], s.edge[i], 1e-12, 'edge keeps its bow');
        assert.ok(Math.abs(M.straighten(n, i).edge[i][1]) < 1e-12);
    }
    assert.ok(M.inside(s, at(0.5, 0.5)) && !M.inside(s, [aspect, 1]), 'inside ' + why);
    const k = M.strokes(s, 1000); assert.equal(k.cols.length, s.cols - 1); assert.equal(k.frame.length, 4);
    for (const g of ['cols', 'rows', 'frame']) for (const l of k[g]) for (const p of l) assert.ok(p.length === 6 && p.every(Number.isFinite), why);
    // Nét cong sang Photoshop lệch mặt thật dưới 1 px
    const l = k.rows[0], want = (t) => at(t, 1 / s.rows).map((v, i) => (v + (i ? 0.5 : aspect / 2)) * 1000), real = Array.from({ length: 2001 }, (_, i) => want(i / 2000));
    for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], p = [0, 1].map((x) => (a[x] + 3 * a[4 + x] + 3 * b[2 + x] + b[x]) / 8); assert.ok(Math.min(...real.map((r) => Math.hypot(r[0] - p[0], r[1] - p[1]))) < 1, 'curve accuracy ' + why); }
}
// Phẳng thì là phối cảnh thật: hàng xa hẹp hơn hàng gần
{ let s = M.create(1.5, 'table'); for (let i = 0; i < 4; i++) s = M.straighten(s, i); const at = M.surface(s); assert.ok(at(0.5, 0.5)[1] < 0.18 - 0.02, 'perspective spacing'); }
// Quấn trụ: ô ở mép hẹp hơn ô ở giữa
{ const at = M.surface(M.create(1.5, 'tube')), w = (a, b) => at(b, 0.5)[0] - at(a, 0.5)[0]; assert.ok(w(0, 0.125) < 0.5 * w(0.375, 0.5), 'cylinder spacing'); }
// Tự ôm mép: vẽ một hình có mép cong biết trước
{
    const w = 600, h = 400, px = new Uint8ClampedArray(w * h * 4), goal = M.create(1.5, 'table'); goal.edge = [[0.5, 0.09], [0.5, 0], [0.5, -0.2], [0.5, 0]];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = M.inside(goal, [(x + 0.5 - w / 2) / h, (y + 0.5 - h / 2) / h]) ? 190 : 60, i = (y * w + x) * 4; px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255; }
    const s = M.create(1.5, 'table'), r = M.hug(s, P.read(px, w, h)); assert.ok(r.moved >= 2, 'moved ' + r.moved); for (const i of [0, 2]) assert.ok(Math.abs(r.s.edge[i][1] - goal.edge[i][1]) < 0.02, i + ' ' + r.s.edge[i][1]);
    const flat = P.read(new Uint8ClampedArray(w * h * 4).fill(128), w, h); assert.equal(M.hug(s, flat).moved, 0, 'nothing to hug');
}
assert.equal(M.moveCorner(M.create(1.5, 'wall'), 0, [0.5, 0.3]), null, 'folded sheet refused');
console.log('PASS: curved surface grid, wrapping, edge hugging and vector strokes');
