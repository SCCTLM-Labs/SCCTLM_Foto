// Run: node tests/check-perspective-geometry.js
// Tests the Adaptive Wide Angle non-linear mesh warp solver:
// vertical/horizontal/arbitrary/unfixed constraints, rotated angles, multi-constraint stability,
// forward/inverse mapping consistency, inscribed crop, and spec validation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const window = {};
const context = vm.createContext({ window, Math, Number, Array, Object, Float64Array, Uint8Array, Int32Array, isFinite, JSON });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/app/js/perspective-geometry.js'), 'utf8'), context);
const P = window.scctlmFotoPerspective;

function sampleMappedLine(mesh, line, count = 11) {
    const pts = [];
    for (let i = 0; i < count; i += 1) {
        const uv = P.evalConstraintCurve(line.p0, line.mid, line.p1, i / (count - 1));
        pts.push(P.mapForward(mesh, uv[0], uv[1]));
    }
    return pts;
}

function collinearityResidual(pts) {
    const a = pts[0];
    const b = pts[pts.length - 1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    assert.ok(len > 1e-4, 'line must not collapse');
    const nx = -dy / len;
    const ny = dx / len;
    return Math.max(...pts.map((p) => Math.abs((p[0] - a[0]) * nx + (p[1] - a[1]) * ny)));
}

function checkNoNaNAndNoFlip(mesh, label) {
    for (let i = 0; i < mesh.dstU.length; i += 1) {
        assert.ok(Number.isFinite(mesh.dstU[i]) && Number.isFinite(mesh.dstV[i]), `${label}: finite vertex ${i}`);
    }
    let flipped = 0;
    for (let r = 0; r < mesh.rows; r += 1) {
        for (let c = 0; c < mesh.cols; c += 1) {
            const i00 = r * mesh.nx + c;
            const i10 = i00 + 1;
            const i01 = i00 + mesh.nx;
            const i11 = i01 + 1;
            const a1 = (mesh.dstX[i10] - mesh.dstX[i00]) * (mesh.dstY[i11] - mesh.dstY[i00]) -
                       (mesh.dstY[i10] - mesh.dstY[i00]) * (mesh.dstX[i11] - mesh.dstX[i00]);
            const a2 = (mesh.dstX[i11] - mesh.dstX[i00]) * (mesh.dstY[i01] - mesh.dstY[i00]) -
                       (mesh.dstY[i11] - mesh.dstY[i00]) * (mesh.dstX[i01] - mesh.dstX[i00]);
            if (a1 <= 0 || a2 <= 0) flipped += 1;
        }
    }
    assert.equal(flipped, 0, `${label}: zero flipped triangles`);
}

// 1. Vertical constraint straightens a tilted/curved edge to strictly vertical
{
    const line = { id: 'v1', p0: [0.24, 0.12], mid: [0.19, 0.50], p1: [0.30, 0.88], mode: 'vertical' };
    const st = P.createState(3000, 2000, { mode: 'panorama', curvature: 40, scale: 100, constraints: [line] });
    const mesh = P.solveMesh(st);
    checkNoNaNAndNoFlip(mesh, 'vertical');
    const pts = sampleMappedLine(mesh, line);
    const xSpread = Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0]));
    assert.ok(xSpread < 1e-3, `vertical line x-spread must be near 0, got ${xSpread}`);
}

// 2. Horizontal constraint straightens a bowed edge to strictly horizontal
{
    const line = { id: 'h1', p0: [0.12, 0.25], mid: [0.50, 0.16], p1: [0.88, 0.28], mode: 'horizontal' };
    const st = P.createState(3000, 2000, { mode: 'panorama', curvature: 45, scale: 100, constraints: [line] });
    const mesh = P.solveMesh(st);
    checkNoNaNAndNoFlip(mesh, 'horizontal');
    const pts = sampleMappedLine(mesh, line);
    const ySpread = Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1]));
    assert.ok(ySpread < 1e-3, `horizontal line y-spread must be near 0, got ${ySpread}`);
}

// 3. Arbitrary curved constraint straightens along its natural diagonal without forcing vertical/horizontal
{
    const line = { id: 'a1', p0: [0.20, 0.72], mid: [0.52, 0.54], p1: [0.82, 0.42], mode: 'arbitrary' };
    const st = P.createState(3000, 2000, { mode: 'fisheye', curvature: 50, scale: 100, constraints: [line] });
    const mesh = P.solveMesh(st);
    checkNoNaNAndNoFlip(mesh, 'arbitrary');
    const pts = sampleMappedLine(mesh, line);
    const dev = collinearityResidual(pts);
    assert.ok(dev < 1e-3, `arbitrary line must straighten cleanly, got residual ${dev}`);
    const dx = Math.abs(pts[pts.length - 1][0] - pts[0][0]);
    const dy = Math.abs(pts[pts.length - 1][1] - pts[0][1]);
    assert.ok(dx > 0.1 && dy > 0.05, 'arbitrary line preserves diagonal orientation');
}

// 4. Explicit rotation angle on arbitrary line aligns to target angle
{
    const targetAngle = Math.PI / 6; // 30 deg
    const line = { id: 'r1', p0: [0.25, 0.30], mid: [0.50, 0.45], p1: [0.75, 0.60], mode: 'arbitrary', angle: targetAngle };
    const st = P.createState(2000, 2000, { mode: 'perspective', curvature: 0, scale: 100, constraints: [line] });
    const mesh = P.solveMesh(st);
    const pts = sampleMappedLine(mesh, line);
    const actual = Math.atan2(pts[pts.length - 1][1] - pts[0][1], pts[pts.length - 1][0] - pts[0][0]);
    assert.ok(Math.abs(actual - targetAngle) < 0.02, `rotated line angle ${actual} ≈ ${targetAngle}`);
}

// 5. Unfixed constraint does not alter the mesh relative to zero constraints
{
    const base = P.solveMesh(P.createState(2400, 1600, { mode: 'panorama', curvature: 30, scale: 100, constraints: [] }));
    const withUnfixed = P.solveMesh(P.createState(2400, 1600, {
        mode: 'panorama', curvature: 30, scale: 100,
        constraints: [{ id: 'u1', p0: [0.1, 0.1], mid: [0.3, 0.5], p1: [0.2, 0.9], mode: 'unfixed' }]
    }));
    for (let i = 0; i < base.dstU.length; i += 1) {
        assert.ok(Math.abs(base.dstU[i] - withUnfixed.dstU[i]) < 1e-12);
        assert.ok(Math.abs(base.dstV[i] - withUnfixed.dstV[i]) < 1e-12);
    }
}

// 6. Multiple simultaneous Vertical + Horizontal + Arbitrary constraints solve smoothly without NaN or folding
{
    const constraints = [
        { id: 'v1', p0: [0.16, 0.10], mid: [0.14, 0.50], p1: [0.20, 0.90], mode: 'vertical' },
        { id: 'v2', p0: [0.84, 0.10], mid: [0.86, 0.50], p1: [0.80, 0.90], mode: 'vertical' },
        { id: 'h1', p0: [0.18, 0.18], mid: [0.50, 0.13], p1: [0.82, 0.20], mode: 'horizontal' },
        { id: 'h2', p0: [0.18, 0.82], mid: [0.50, 0.87], p1: [0.82, 0.80], mode: 'horizontal' },
        { id: 'a1', p0: [0.30, 0.40], mid: [0.50, 0.35], p1: [0.70, 0.55], mode: 'arbitrary' }
    ];
    const st = P.createState(4000, 2667, { mode: 'panorama', curvature: 45, scale: 95, constraints });
    const mesh = P.solveMesh(st);
    checkNoNaNAndNoFlip(mesh, 'multi-constraint');
    for (const c of constraints) {
        const pts = sampleMappedLine(mesh, c);
        if (c.mode === 'vertical') {
            assert.ok(Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0])) < 5e-3, `${c.id} vertical`);
        } else if (c.mode === 'horizontal') {
            assert.ok(Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1])) < 5e-3, `${c.id} horizontal`);
        } else {
            assert.ok(collinearityResidual(pts) < 5e-3, `${c.id} arbitrary`);
        }
    }

    // 7. Forward/inverse mapping consistency across interior sample points
    for (const [u, v] of [[0.2, 0.2], [0.5, 0.5], [0.75, 0.35], [0.35, 0.8]]) {
        const fwd = P.mapForward(mesh, u, v);
        const inv = P.mapInverse(mesh, fwd[0], fwd[1]);
        assert.ok(inv, `inverse exists for (${u}, ${v})`);
        assert.ok(Math.hypot(inv[0] - u, inv[1] - v) < 5e-3, `round-trip error small at (${u}, ${v}): ${inv}`);
    }

    // 8. Inscribed crop returns valid rectangle strictly within canvas
    const crop = P.computeInscribedCrop(mesh);
    assert.ok(crop.left >= 0 && crop.top >= 0 && crop.right <= 4000 && crop.bottom <= 2667);
    assert.ok(crop.right - crop.left > 1000 && crop.bottom - crop.top > 800, 'inscribed crop keeps main image area');
}

// 9. Modes & spec validator
assert.equal(P.resolveMode('auto', 4000, 1500), 'panorama');
assert.equal(P.resolveMode('auto', 3000, 2000), 'perspective');
assert.equal(P.spec.test({ v: 2, width: 3000, height: 2000, filePath: 'C:/tmp/a.png', borderAction: 'contentAware' }), true);
assert.equal(P.spec.test({ v: 2, width: 3000, height: 2000, filePath: '', pngBase64: 'AAAA', borderAction: 'genFillSelect' }), true);
assert.equal(P.spec.test({ action: 'border', borderAction: 'autoCrop' }), true);
assert.equal(P.spec.test({ action: 'border', borderAction: 'none' }), false);
assert.equal(P.spec.test({ v: 1, width: 3000, height: 2000, filePath: 'a.png' }), false);
assert.equal(P.spec.test({ v: 2, width: -1, height: 2000, filePath: 'a.png' }), false);

console.log('PASS: perspective AWA solver (vertical, horizontal, arbitrary, rotation, multi-constraint, inverse, crop, spec)');
