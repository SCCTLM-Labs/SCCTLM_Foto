/*
 * Lưới 3D, cách dựng "Tự do": bốn góc và hai điểm tụ kéo độc lập, không ép thành hộp vuông vức. Toán thuần, không DOM.
 *
 * Khung ảnh: gốc ở tâm, cao = 1, rộng = aspect, y hướng xuống. "Hiện" = chỗ người dùng nhìn, có độ cong ống kính (bend);
 * "thẳng" = đường thẳng ngoài đời là đường thẳng, mọi phép tính điểm tụ làm ở đây.
 * feet: độ lệch riêng của bốn góc dưới (Alt + kéo), cộng thêm vào chỗ mà điểm tụ tính ra; không có = đúng phối cảnh.
 * Mặt trên của hộp là A B C D (theo vòng). Cạnh AB, DC chụm về v1 (đỏ); AD, BC chụm về v2 (xanh dương); cạnh đứng chụm về v3.
 */
(function (root) {
    'use strict';

    var BEND = 1.2;         // bend = 100 là mắt cá, cùng thang với box-grid-geometry.js
    function curve(s) { return (s.bend || 0) / 100 * BEND; }
    var FAR = 1e5;          // điểm tụ xa hơn mức này coi như ở vô cực
    var samples = 48;       // số đoạn khi vẽ xem trước một đường cong; strokes() tạm tăng lên để ra nét chính xác
    var DENSITY = { min: 4, max: 48, def: 18 };

    function sub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
    function add(a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k]; }
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1]; }
    function cross(a, b) { return a[0] * b[1] - a[1] * b[0]; }
    function len(a) { return Math.sqrt(dot(a, a)); }
    function unit(a) { var n = len(a) || 1; return [a[0] / n, a[1] / n]; }
    function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
    function halfDiag(aspect) { return Math.sqrt(aspect * aspect + 1) / 2; }

    /* ---------- Ống kính ---------- */
    function toShown(p, s) {
        var k = curve(s), R = halfDiag(s.aspect), r = len(p) / R;
        if (!k || r < 1e-9) return [p[0], p[1]];
        var f = Math.atan(k * r) / (k * r);
        return [p[0] * f, p[1] * f];
    }
    function toStraight(p, s) {
        var k = curve(s), R = halfDiag(s.aspect), r = len(p) / R;
        if (!k || r < 1e-9) return [p[0], p[1]];
        var f = Math.tan(Math.min(k * r, 1.55)) / (k * r);
        return [p[0] * f, p[1] * f];
    }

    /* ---------- Điểm tụ ---------- */
    // Giao của đường ab và cd. Song song thì trả về điểm rất xa theo hướng của ab.
    function meet(a, b, c, d) {
        var u = sub(b, a), v = sub(d, c), w = cross(u, v), t;
        if (Math.abs(w) > 1e-12) {
            t = cross(sub(c, a), v) / w;
            if (Math.abs(t) * len(u) < FAR) return add(a, u, t);
        }
        return add(a, unit(u), FAR);
    }
    function isFar(v) { return len(v) > FAR / 2; }

    function convex(q) {
        for (var i = 0; i < 4; i++) {
            var e = sub(q[(i + 1) % 4], q[i]), f = sub(q[(i + 2) % 4], q[(i + 1) % 4]);
            if (len(e) < 0.02 || cross(e, f) < 2e-3 * len(e)) return false;
        }
        return true;
    }

    function solve(s) {
        var q = s.quad.map(function (p) { return toStraight(p, s); });
        var v1 = meet(q[0], q[1], q[3], q[2]), v2 = meet(q[0], q[3], q[1], q[2]);
        var flat = isFar(v1) && isFar(v2), hd = flat ? [1, 0] : unit(sub(v1, v2));
        if (hd[0] < 0) hd = [-hd[0], -hd[1]];
        var down = [-hd[1], hd[0]], v3 = add([0, 0], down, FAR), f2 = -dot(v1, v2), focal = 0, third = false;
        if (!flat && !isFar(v1) && !isFar(v2) && f2 > 1e-4) {
            focal = Math.sqrt(f2);
            if (s.points === 3) {
                // Ba điểm tụ của ba trục vuông góc nhận tâm ảnh làm trực tâm
                var foot = add(v1, hd, -dot(v1, hd)), d = len(foot);
                if (d > 1e-3 && f2 / d < FAR) { v3 = add([0, 0], unit(foot), -f2 / d); third = true; }
            }
        }
        // Cạnh đứng: từ C đi xuống một đoạn s.height, các góc dưới khác suy ra từ điểm tụ
        var sign = dot(sub(v3, q[2]), down) >= 0 ? 1 : -1, dir = unit(sub(v3, q[2]));
        var h = clamp(s.height, 0.01, third && sign > 0 ? 0.9 * len(sub(v3, q[2])) : 4);
        var c2 = add(q[2], dir, h * sign), b2, d2, a2;
        d2 = meet(c2, v1, q[3], v3); b2 = meet(c2, v2, q[1], v3); a2 = meet(d2, v2, q[0], v3);
        var base = [a2, b2, c2, d2], low = s.feet ? base.map(function (p, i) { return toStraight(add(toShown(p, s), s.feet[i], 1), s); }) : base;
        return { q: q, low: low, base: base, v1: v1, v2: v2, v3: v3, flat: flat, dir: hd, third: third, vdir: [dir[0] * sign, dir[1] * sign],
            roll: flat ? 0 : Math.atan2(hd[1], hd[0]), focal: focal, mm: focal ? focal / (2 * halfDiag(s.aspect)) * 43.27 : 0 };
    }

    /* ---------- Đường thẳng -> đường hiện trên ảnh ---------- */
    function clipLine(p, d, hw, hh) {
        var lo = -Infinity, hi = Infinity;
        for (var i = 0; i < 2; i++) {
            var m = i ? hh : hw;
            if (Math.abs(d[i]) < 1e-12) { if (Math.abs(p[i]) > m) return null; continue; }
            var a = (-m - p[i]) / d[i], b = (m - p[i]) / d[i];
            lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
        }
        return hi - lo > 1e-6 ? [add(p, d, lo), add(p, d, hi)] : null;
    }
    // Cả đường thẳng qua p theo hướng d. pad: nới khung khi đang nhìn xa.
    function line(p, d, s, pad) {
        var hw = s.aspect / 2 * (pad || 1), hh = 0.5 * (pad || 1), k = curve(s);
        var p0 = add(p, d, -dot(p, d));
        if (!k) return clipLine(p0, d, hw, hh);
        var scale = Math.max(len(p0), halfDiag(s.aspect) / k), out = [], seen = false;
        for (var i = 0; i <= samples; i++) {
            var a = (i / samples - 0.5) * (Math.PI - 0.02), v = toShown(add(p0, d, scale * Math.tan(a)), s);
            if (Math.abs(v[0]) <= hw && Math.abs(v[1]) <= hh) seen = true;
            out.push(v);
        }
        return seen ? out : null;
    }
    function segment(a, b, s) {
        if (!curve(s)) return [a, b];
        var out = [];
        for (var i = 0; i <= samples / 3; i++) out.push(toShown(add(a, sub(b, a), i / (samples / 3)), s));
        return out;
    }

    // Chùm đường qua một điểm tụ, chia đều góc, luôn có một đường trùng cạnh hộp
    function fan(v, anchor, s, pad) {
        var hw = s.aspect / 2, inFrame = toShown(v, s), lo = 0, hi = 0, base = unit([-v[0], -v[1]]), out = [], i;
        var a0 = (function () { var e = sub(anchor, v); return Math.atan2(cross(base, e), dot(base, e)); }());
        if (Math.abs(inFrame[0]) < hw && Math.abs(inFrame[1]) < 0.5) { lo = -Math.PI / 2; hi = Math.PI / 2; }
        else {
            for (i = 0; i < 40; i++) {
                var t = i % 10 / 10 * 2 - 1, side = Math.floor(i / 10);
                var e = side === 0 ? [t * hw, -0.5] : side === 1 ? [hw, t * 0.5] : side === 2 ? [-t * hw, 0.5] : [-hw, -t * 0.5];
                e = sub(toStraight(e, s), v);
                var g = Math.atan2(cross(base, e), dot(base, e));
                lo = Math.min(lo, g); hi = Math.max(hi, g);
            }
        }
        lo = Math.max(lo, -Math.PI / 2); hi = Math.min(hi, Math.PI / 2);
        if (pad > 1) { var m = (hi - lo) * (pad - 1) / 2; lo = Math.max(lo - m, -Math.PI / 2); hi = Math.min(hi + m, Math.PI / 2); }
        var step = (hi - lo) / (pad > 1 ? s.density * pad : s.density);
        if (hi - lo > Math.PI - 1e-6) step = Math.PI / s.density;
        for (i = Math.ceil((lo - a0) / step - 1e-9); a0 + i * step < hi - 1e-9 * step; i++) {
            var c = Math.cos(a0 + i * step), n = Math.sin(a0 + i * step);
            var l = line(v, [base[0] * c - base[1] * n, base[0] * n + base[1] * c], s, pad);
            if (l) out.push(l);
            if (out.length > 400) break;
        }
        return out;
    }

    // Ô chia trên ba mặt hộp gần người xem. Chia theo phối cảnh thật nên ô ở xa tự nhỏ lại.
    function faces(s, g) {
        var q = g.q, w = g.low, out = [], N = 4;
        [[q[0], q[1], q[2], q[3]], [q[3], q[2], w[2], w[3]], [q[1], q[2], w[2], w[1]]].forEach(function (f) {
            if (!convex(f) && !convex(f.slice().reverse())) return;     // mặt bị kéo vặn, không chia ô được
            var d1 = sub(f[1], f[2]), d2 = sub(f[3], f[2]), d3 = add(sub(f[0], f[1]), sub(f[2], f[3]), 1), den = cross(d1, d2); if (Math.abs(den) < 1e-9) return;
            var a = cross(d3, d2) / den, b = cross(d1, d3) / den;
            function at(u, v) { var z = a * u + b * v + 1; return z < 1e-3 ? null : [0, 1].map(function (i) { return ((f[1][i] - f[0][i] + a * f[1][i]) * u + (f[3][i] - f[0][i] + b * f[3][i]) * v + f[0][i]) / z; }); }
            for (var k = 1; k < N; k++) [[at(k / N, 0), at(k / N, 1)], [at(0, k / N), at(1, k / N)]].forEach(function (l) { if (l[0] && l[1]) out.push(segment(l[0], l[1], s)); });
        });
        return out;
    }

    function build(s, pad) {
        var g = solve(s), q = g.q, w = g.low, S = function (a, b) { return segment(a, b, s); };
        return {
            x: s.show.x ? fan(g.v1, q[3], s, pad) : [], y: s.show.y ? fan(g.v2, q[1], s, pad) : [], z: s.show.z ? fan(g.v3, q[2], s, pad) : [],
            horizon: g.flat ? null : line(isFar(g.v1) ? g.v2 : g.v1, g.dir, s, pad),
            top: [S(q[0], q[1]), S(q[1], q[2]), S(q[2], q[3]), S(q[3], q[0])],
            low: [S(w[0], w[1]), S(w[1], w[2]), S(w[2], w[3]), S(w[3], w[0]), S(q[0], w[0]), S(q[1], w[1]), S(q[2], w[2]), S(q[3], w[3])],
            face: s.show.face ? faces(s, g) : [],
            corners: s.quad.map(function (p) { return p.slice(); }), feet: w.map(function (p) { return toShown(p, s); }), bends: [0, 1, 2, 3].map(function (i) { return toShown(add(q[i], sub(q[(i + 1) % 4], q[i]), 0.5), s); }),
            v1: isFar(g.v1) ? null : toShown(g.v1, s), v2: isFar(g.v2) ? null : toShown(g.v2, s), v3: g.third ? toShown(g.v3, s) : null, info: g
        };
    }

    /* ---------- Nét vector cho Photoshop ---------- */
    var FINE = 384, EDGE = 0.01;
    // Một đường nhiều điểm -> các nét cong [x, y, tay vào, tay ra] theo px, bỏ phần nằm ngoài ảnh
    function toBezier(pts, aspect, size) {
        var hw = aspect / 2 + EDGE, hh = 0.5 + EDGE, runs = [], run = null, i;
        function px(p) { return [(p[0] + aspect / 2) * size, (p[1] + 0.5) * size]; }
        function r1(v) { return Math.round(v * 100) / 100; }
        if (pts.length === 2) {
            var c = clipLine(pts[0], sub(pts[1], pts[0]), hw, hh), u = sub(pts[1], pts[0]), n = dot(u, u);
            if (!c || n < 1e-12) return [];
            var ta = Math.max(0, dot(sub(c[0], pts[0]), u) / n), tb = Math.min(1, dot(sub(c[1], pts[0]), u) / n);
            return tb - ta > 1e-6 ? [[add(pts[0], u, ta), add(pts[0], u, tb)].map(function (p) { var q = px(p).map(r1); return [q[0], q[1], q[0], q[1], q[0], q[1]]; })] : [];
        }
        for (i = 0; i < pts.length; i++) {
            var inside = Math.abs(pts[i][0]) <= hw && Math.abs(pts[i][1]) <= hh;
            if (inside && !run) { run = i ? [i - 1] : [i]; if (i) run.push(i); runs.push(run); } else if (run) { run.push(i); }
            if (!inside) run = null;
        }
        return runs.filter(function (r) { return r.length > 1; }).map(function (r) {
            var knots = [], step = Math.max(1, Math.min(24, Math.floor(r.length / 4))), k;
            for (k = 0; k < r.length - 1; k += step) knots.push(r[k]);
            if (knots.length > 1 && r[r.length - 1] - knots[knots.length - 1] < step / 2) knots.pop();
            knots.push(r[r.length - 1]);
            var tan = knots.map(function (j) { return unit(sub(pts[Math.min(j + 1, pts.length - 1)], pts[Math.max(j - 1, 0)])); });
            // Tay nắm dài khoảng 1/3 cung, tính theo độ dài thật giữa hai điểm neo
            var arc = knots.slice(1).map(function (j, m) { var d = 0; for (var g = knots[m]; g < j; g++) d += len(sub(pts[g + 1], pts[g])); return d / 3; });
            return knots.map(function (j, m) {
                var p = pts[j], a = px(p), b = px(m ? add(p, tan[m], -arc[m - 1]) : p), e = px(m < arc.length ? add(p, tan[m], arc[m]) : p);
                return [a[0], a[1], b[0], b[1], e[0], e[1]].map(r1);
            });
        });
    }
    // Các nét để vẽ thành layer. size: chiều cao ảnh theo px
    function strokes(s, size) {
        var keep = samples, b, out = {};
        samples = FINE;
        try { b = build(s, 1); } finally { samples = keep; }
        function all(l) { var o = []; l.forEach(function (p) { o = o.concat(toBezier(p, s.aspect, size)); }); return o; }
        ['x', 'y', 'z'].forEach(function (k) { out[k] = all(b[k]); });
        out.horizon = b.horizon ? all([b.horizon]) : [];
        out.face = all(b.face); out.box = all(b.low.concat(b.top));
        return out;
    }

    /* ---------- Kéo tay ---------- */
    function withQuad(s, straight) { var n = copy(s); n.quad = straight.map(function (p) { return toShown(p, s); }); return n; }
    function copy(s) { var n = {}; for (var k in s) n[k] = s[k]; n.quad = s.quad.map(function (p) { return p.slice(); }); n.show = { x: s.show.x, y: s.show.y, z: s.show.z, face: s.show.face }; if (s.feet) n.feet = s.feet.map(function (p) { return p.slice(); }); return n; }

    // Giữ chân trời nằm ngang: dời một góc khác (không phải góc đang kéo) lên hoặc xuống ít nhất có thể
    function level(s, held) {
        var q = solve(s).q, best = null;
        function rollAt(i, dy) { var t = q.map(function (p) { return p.slice(); }); t[i][1] += dy; if (!convex(t)) return null; var r = solve(withQuad(s, t)); return r.flat ? 0 : r.roll; }
        for (var i = 0; i < 4; i++) {
            if (i === held) continue;
            for (var dir = -1; dir <= 1; dir += 2) {
                var a = 0, ra = rollAt(i, 0), k, b, rb;
                if (ra === null) return null;
                if (Math.abs(ra) < 1e-6) return copy(s);
                for (k = 1; k <= 120 && (best === null || k * 0.01 < Math.abs(best.dy) + 0.01); k++) {
                    b = dir * k * 0.01; rb = rollAt(i, b);
                    if (rb === null) break;
                    if (ra * rb <= 0 && Math.abs(ra - rb) < 1) {
                        for (var n = 0; n < 40; n++) { var m = (a + b) / 2, rm = rollAt(i, m); if (rm === null) break; if (ra * rm <= 0) b = m; else { a = m; ra = rm; } }
                        if (Math.abs(rollAt(i, b)) < 1e-3 && (best === null || Math.abs(b) < Math.abs(best.dy))) best = { i: i, dy: b };
                        break;
                    }
                    a = b; ra = rb;
                }
            }
        }
        if (!best) return null;
        q[best.i][1] += best.dy;
        return withQuad(s, q);
    }
    // Một điểm tụ: hai cạnh AB và DC nằm ngang
    function onePoint(s, held) {
        var q = solve(s).q, y1 = held === 0 ? q[0][1] : held === 1 ? q[1][1] : (q[0][1] + q[1][1]) / 2, y2 = held === 3 ? q[3][1] : held === 2 ? q[2][1] : (q[2][1] + q[3][1]) / 2;
        q[0][1] = q[1][1] = y1; q[2][1] = q[3][1] = y2;
        return convex(q) ? withQuad(s, q) : null;
    }
    // Áp các khoá đang bật; không giải được thì trả null để giữ hình trước đó
    function settle(s, held) {
        if (!convex(solve(s).q)) return null;
        if (s.points === 1) return onePoint(s, held);
        return s.level ? level(s, held) : s;
    }
    // Đã chỉnh riêng góc dưới thì thôi tính lại theo điểm tụ: góc trên đi đâu, góc dưới của nó đi theo đúng chừng đó, góc khác đứng yên
    function carry(was, n) {
        if (!n || !was.feet) return n;
        var feet = build(was, 1).feet, o = copy(n), now = solve(o).base;
        o.feet = feet.map(function (f, k) { var d = sub(o.quad[k], was.quad[k]); return sub(add(f, d, 1), toShown(now[k], o)); });
        return o;
    }
    function moveCorner(s, i, p) { var n = copy(s); n.quad[i] = [clamp(p[0], -2 * s.aspect, 2 * s.aspect), clamp(p[1], -2, 2)]; return carry(s, settle(n, i)); }
    // Alt + kéo: chỉ dời đúng một góc (0-3 trên, 4-7 dưới), bảy góc còn lại đứng yên trên ảnh. Gỡ khoá ngang vì hình không còn theo khoá.
    function moveAlone(s, i, p) {
        var n = copy(s), feet = build(s, 1).feet, to = [clamp(p[0], -2 * s.aspect, 2 * s.aspect), clamp(p[1], -2, 2)], now;
        if (i > 3) feet[i - 4] = to;
        else { n.quad[i] = to; n.level = false; if (n.points === 1) n.points = 2; if (!convex(solve(n).q)) return null; }
        now = solve(n).base; n.feet = feet.map(function (f, k) { return sub(f, toShown(now[k], n)); });
        return n;
    }
    // Đưa một góc dưới về đúng chỗ theo điểm tụ
    function dropFoot(s, i) { var n = copy(s); if (n.feet) { n.feet[i] = [0, 0]; if (n.feet.every(function (f) { return len(f) < 1e-9; })) delete n.feet; } return n; }
    // Kéo điểm tụ: giữ hai góc chéo A và C, tính lại B và D
    function moveVanish(s, which, p) {
        var g = solve(s), a = g.q[0], c = g.q[2], v1 = g.v1, v2 = g.v2, t = toStraight(p, s);
        if (which === 1) { v1 = t; if (s.level) v2 = [v2[0], isFar(v2) ? v2[1] : t[1]]; } else { v2 = t; if (s.level) v1 = [v1[0], isFar(v1) ? v1[1] : t[1]]; }
        var b = meet(a, v1, c, v2), d = meet(c, v1, a, v2), q = [a, b, c, d];
        return convex(q) ? carry(s, withQuad(s, q)) : null;
    }
    // Kéo góc dưới: phần dọc theo cạnh đứng đổi chiều cao, phần ngang đưa cả cạnh đứng đi theo
    function moveFoot(s, i, p) {
        if (s.feet) return moveAlone(s, i + 4, p);
        var g = solve(s), q = g.q, t = toStraight(p, s), up = unit(sub(q[i], g.base[i])), off = sub(t, g.base[i]), side = [-up[1], up[0]], slip = dot(off, side), n = s, low, c2;
        if (Math.abs(slip) > 1e-6) {
            n = moveCorner(s, i, toShown(add(q[i], side, slip), s)) || s; g = solve(n); q = g.q;
        }
        low = add(q[i], unit(sub(g.base[i], q[i])), Math.max(0.005, dot(sub(t, q[i]), unit(sub(g.base[i], q[i])))));
        if (i === 0) { low = meet(low, g.v2, q[3], g.v3); i = 3; }                 // A -> D -> C
        c2 = i === 2 ? low : i === 3 ? meet(low, g.v1, q[2], g.v3) : meet(low, g.v2, q[2], g.v3);
        n = copy(n); n.height = clamp(dot(sub(c2, q[2]), g.vdir), 0.01, 4); return n;
    }
    // Dời cả hộp cùng điểm tụ
    function shift(s, dx, dy) { var n = copy(s); n.quad = n.quad.map(function (p) { return [p[0] + dx, p[1] + dy]; }); return n.quad.some(function (p) { return Math.abs(p[0]) > 3 * s.aspect || Math.abs(p[1]) > 3; }) ? null : carry(s, settle(n, -1)); }
    // Kéo giữa cạnh: tìm độ cong để cạnh thứ i đi qua điểm p, bốn góc đứng yên trên ảnh
    function bendTo(s, i, p) {
        var best = null, far = Infinity, b;
        for (b = 0; b <= 100; b += 2) {
            var n = copy(s); n.bend = b; if (!convex(solve(n).q)) continue;
            var a = toStraight(n.quad[i], n), e = toStraight(n.quad[(i + 1) % 4], n), d = len(sub(toShown(add(a, sub(e, a), 0.5), n), p));
            if (d < far - 1e-5) { far = d; best = n; }
        }
        return carry(s, best);
    }
    // Đặt hai điểm tụ (toạ độ thẳng) dò được từ ảnh rồi dựng một hộp vừa mắt giữa khung
    function fromVanish(s, v1, v2) {
        var tries = [[[-0.1, -0.02], [0.05, 0.3]], [[0.05, 0], [-0.05, 0.3]], [[0, 0.05], [0, 0.25]], [[-0.2, 0.1], [0.2, 0.25]], [[0.2, 0.1], [-0.2, 0.25]], [[0, -0.2], [0, 0.1]]], best = null, top = 0;
        [[v1, v2], [v2, v1]].forEach(function (v) {
            tries.forEach(function (t) {
                var q = [t[0], meet(t[0], v[0], t[1], v[1]), t[1], meet(t[1], v[0], t[0], v[1])], big = 0, area;
                if (!convex(q)) return;
                q.forEach(function (p) { big = Math.max(big, Math.abs(p[0]) / s.aspect, Math.abs(p[1])); });
                area = Math.abs(cross(sub(q[2], q[0]), sub(q[3], q[1]))) / 2; if (big > 0.6 || area <= top) return;
                top = area; best = withQuad(s, q);
            });
        });
        if (best) { delete best.feet; best.level = false; best.points = Math.max(2, s.points); }
        return best;
    }
    function inside(s, p) { var c = 0, q = s.quad, i, j; for (i = 0, j = 3; i < 4; j = i++) if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < (q[j][0] - q[i][0]) * (p[1] - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return !!c; }
    // Đường từ hai điểm tụ đi qua một điểm trên ảnh
    function through(s, p) {
        var g = solve(s), t = toStraight(p, s);
        return [g.v1, g.v2].map(function (v) { var d = sub(t, v); return len(d) > 1e-3 ? line(t, unit(d), s, 3) : null; });
    }
    function valid(s) {
        function num(v, lo, hi) { return typeof v === 'number' && isFinite(v) && v >= lo && v <= hi; }
        try {
            return num(s.aspect, 0.05, 20) && num(s.bend, 0, 100) && s.quad.length === 4 && s.quad.every(function (p) { return p.length === 2 && num(p[0], -80, 80) && num(p[1], -5, 5); }) && num(s.height, 0.001, 10) &&
                [1, 2, 3].indexOf(s.points) >= 0 && typeof s.level === 'boolean' && num(s.density, DENSITY.min, DENSITY.max) && !!s.show && (!s.feet || (s.feet.length === 4 && s.feet.every(function (p) { return p.length === 2 && num(p[0], -1e3, 1e3) && num(p[1], -1e3, 1e3); }))) && convex(solve(s).q);
        } catch (e) { return false; }
    }

    // Nhìn thẳng (1 điểm) và nhìn vào góc (2, 3 điểm) cần hai hình hộp khác nhau
    var FRONT = [[-0.16, 0.08], [0.16, 0.08], [0.302, 0.24], [-0.302, 0.24]], CORNER = [[-0.42, 0.06], [0.0514, -0.0354], [0.36, 0.1], [-0.2763, 0.3402]];
    function create(aspect, points) {
        var k = Math.min(1, aspect / 1.4);
        return { aspect: aspect, quad: (points === 1 ? FRONT : CORNER).map(function (p) { return [p[0] * k, p[1] * k]; }), height: 0.13 * k,
            bend: 0, points: points || 2, level: true, density: DENSITY.def, show: { x: true, y: true, z: false, face: false } };
    }

    root.scctlmFotoBoxFree = { DENSITY: DENSITY, create: create, solve: solve, build: build, strokes: strokes, settle: settle, copy: copy, valid: valid, inside: inside, through: through,
        moveCorner: moveCorner, moveAlone: moveAlone, carry: carry, dropFoot: dropFoot, moveVanish: moveVanish, moveFoot: moveFoot, shift: shift, bendTo: bendTo, fromVanish: fromVanish, toShown: toShown, toStraight: toStraight, toBezier: toBezier };
}(window));
