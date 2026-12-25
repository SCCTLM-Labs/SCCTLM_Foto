/*
 * Lưới 3D, cách dựng "Mặt cong": một tấm lưới có bốn góc và bốn cạnh cong kéo riêng, để ôm mặt bàn, tường cong, thân chai.
 * Toán thuần, không DOM. Khung ảnh như box-grid-geometry.js: gốc ở tâm, cao = 1, rộng = aspect, y hướng xuống.
 *
 * quad: 4 góc theo vòng. edge[i]: điểm giữa của cạnh nối góc i với góc i + 1, ghi theo chính cạnh đó ([0.5, 0] = thẳng),
 * nên kéo góc thì cạnh vẫn giữ dáng cong. wrap: 0-100, ô dồn về hai mép như khi quấn quanh trụ.
 */
(function (root) {
    'use strict';
    var F = root.scctlmFotoBoxFree, LIMITS = { cols: [2, 24], rows: [2, 24], wrap: [0, 100] }, SAMPLES = 48, FINE = 192;
    function sub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
    function cross(a, b) { return a[0] * b[1] - a[1] * b[0]; }
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1]; }
    function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
    function copy(s) { return JSON.parse(JSON.stringify(s)); }
    function convex(q) {
        var way = 0;
        for (var i = 0; i < 4; i++) {
            var a = sub(q[(i + 1) % 4], q[i]), b = sub(q[(i + 2) % 4], q[(i + 1) % 4]), n = Math.sqrt(dot(a, a)), c = cross(a, b);
            if (n < 0.02 || Math.abs(c) < 2e-3 * n || (way && c * way < 0)) return false; way = c;
        }
        return true;
    }
    // Điểm trên cạnh i, theo toạ độ của ảnh; e = [dọc cạnh, vuông góc cạnh]
    function along(q, i, e) { var a = q[i], d = sub(q[(i + 1) % 4], a); return [a[0] + d[0] * e[0] - d[1] * e[1], a[1] + d[1] * e[0] + d[0] * e[1]]; }
    // Cạnh cong lệch khỏi cạnh thẳng bao nhiêu tại t (đường cong bậc hai đi qua điểm giữa)
    function off(s, i, t) { var e = s.edge[i], d = sub(s.quad[(i + 1) % 4], s.quad[i]), k = 4 * t * (1 - t), x = (e[0] - 0.5) * k, y = e[1] * k; return [d[0] * x - d[1] * y, d[1] * x + d[0] * y]; }
    // Quấn quanh trụ: nhìn từ trước, ô càng gần mép càng hẹp
    function roll(t, w) { if (!w) return t; var a = w / 100 * Math.PI * 0.95; return 0.5 + Math.sin((t - 0.5) * a) / (2 * Math.sin(a / 2)); }
    function plane(q) {
        var d1 = sub(q[1], q[2]), d2 = sub(q[3], q[2]), d3 = [q[0][0] - q[1][0] + q[2][0] - q[3][0], q[0][1] - q[1][1] + q[2][1] - q[3][1]], den = cross(d1, d2), a = cross(d3, d2) / den, b = cross(d1, d3) / den;
        return function (u, v) { var z = a * u + b * v + 1; return [0, 1].map(function (i) { return ((q[1][i] - q[0][i] + a * q[1][i]) * u + (q[3][i] - q[0][i] + b * q[3][i]) * v + q[0][i]) / z; }); };
    }
    // Mặt phẳng phối cảnh của bốn góc, cộng độ lệch của bốn cạnh. Nhờ vậy ô ở xa vẫn nhỏ lại.
    function surface(s) {
        var q = s.quad, at = plane(q);
        function part(a, b, p) { var d = sub(b, a); return clamp(dot(sub(p, a), d) / dot(d, d), 0, 1); }
        return function (u, v) {
            u = roll(u, s.wrap[0]); v = roll(v, s.wrap[1]);
            var p = at(u, v), o = [off(s, 0, part(q[0], q[1], at(u, 0))), off(s, 1, part(q[1], q[2], at(1, v))), off(s, 2, part(q[2], q[3], at(u, 1))), off(s, 3, part(q[3], q[0], at(0, v)))];
            return [0, 1].map(function (i) { return p[i] + (1 - v) * o[0][i] + u * o[1][i] + v * o[2][i] + (1 - u) * o[3][i]; });
        };
    }
    function trace(f, n) { var o = []; for (var i = 0; i <= n; i++) o.push(f(i / n)); return o; }
    function build(s, fine) {
        var at = surface(s), n = fine || SAMPLES, cols = [], rows = [], k;
        function col(u) { return trace(function (t) { return at(u, t); }, n); }
        function row(v) { return trace(function (t) { return at(t, v); }, n); }
        for (k = 1; k < s.cols; k++) cols.push(col(k / s.cols));
        for (k = 1; k < s.rows; k++) rows.push(row(k / s.rows));
        return { cols: cols, rows: rows, frame: [row(0), col(1), row(1), col(0)], corners: copy(s.quad), mids: s.edge.map(function (e, i) { return along(s.quad, i, e); }) };
    }
    function strokes(s, size) {
        var b = build(s, FINE), out = {};
        ['cols', 'rows', 'frame'].forEach(function (k) { out[k] = []; b[k].forEach(function (l) { out[k] = out[k].concat(F.toBezier(l, s.aspect, size)); }); });
        return out;
    }
    function moveCorner(s, i, p) { var n = copy(s); n.quad[i] = [clamp(p[0], -2 * s.aspect, 2 * s.aspect), clamp(p[1], -2, 2)]; return convex(n.quad) ? n : null; }
    function moveEdge(s, i, p) {
        var n = copy(s), d = sub(s.quad[(i + 1) % 4], s.quad[i]), w = sub(p, s.quad[i]), l = dot(d, d);
        n.edge[i] = [clamp(dot(w, d) / l, 0.25, 0.75), clamp(cross(d, w) / l, -1.5, 1.5)]; return n;
    }
    function straighten(s, i) { var n = copy(s); n.edge[i] = [0.5, 0]; return n; }
    function shift(s, dx, dy) { var n = copy(s); n.quad = n.quad.map(function (p) { return [p[0] + dx, p[1] + dy]; }); return n.quad.some(function (p) { return Math.abs(p[0]) > 3 * s.aspect || Math.abs(p[1]) > 3; }) ? null : n; }
    // Xoay chiều tấm lưới 90 độ, hình trên ảnh giữ nguyên
    function turn(s) { var n = copy(s); n.quad.unshift(n.quad.pop()); n.edge.unshift(n.edge.pop()); n.wrap.reverse(); n.cols = s.rows; n.rows = s.cols; return n; }
    function inside(s, p) { var q = [], c = false; build(s, 12).frame.forEach(function (l, i) { q = q.concat(i > 1 ? l.slice().reverse() : l); }); for (var i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < (q[j][0] - q[i][0]) * (p[1] - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; }

    // Dáng có sẵn. Toạ độ theo khung vuông cạnh 1, co theo ảnh dọc khi cần.
    var SHAPES = {
        table: { quad: [[-0.24, 0], [0.24, 0], [0.44, 0.36], [-0.44, 0.36]], edge: [0.04, 0, 0.14, 0], wrap: [0, 0], cols: 8, rows: 6 },
        wall: { quad: [[-0.42, -0.3], [0.42, -0.3], [0.42, 0.18], [-0.42, 0.18]], edge: [0.1, 0, 0.1, 0], wrap: [0, 0], cols: 8, rows: 5 },
        tube: { quad: [[-0.2, -0.3], [0.2, -0.3], [0.2, 0.3], [-0.2, 0.3]], edge: [0.1, 0, 0.18, 0], wrap: [85, 0], cols: 8, rows: 8 },
        ball: { quad: [[-0.24, -0.24], [0.24, -0.24], [0.24, 0.24], [-0.24, 0.24]], edge: [-0.2, -0.2, -0.2, -0.2], wrap: [60, 60], cols: 8, rows: 8 }
    };
    // edge của dáng: dương = cong xuống dưới (cạnh trên, dưới); với ball mọi cạnh phình ra ngoài
    function create(aspect, shape) {
        var a = SHAPES[shape] || SHAPES.table, k = Math.min(1, aspect), s = { aspect: aspect, shape: SHAPES[shape] ? shape : 'table', cols: a.cols, rows: a.rows, wrap: a.wrap.slice() };
        s.quad = a.quad.map(function (p) { return [p[0] * k, p[1] * k]; });
        s.edge = a.edge.map(function (h, i) { return [0.5, i === 2 && shape !== 'ball' ? -h : h]; });
        return s;
    }
    function valid(s) {
        function num(v, lo, hi) { return typeof v === 'number' && isFinite(v) && v >= lo && v <= hi; }
        function whole(v, l) { return num(v, l[0], l[1]) && v === Math.round(v); }
        try {
            return num(s.aspect, 0.05, 20) && s.quad.length === 4 && s.quad.every(function (p) { return p.length === 2 && num(p[0], -80, 80) && num(p[1], -5, 5); }) && convex(s.quad) &&
                s.edge.length === 4 && s.edge.every(function (e) { return e.length === 2 && num(e[0], 0.2, 0.8) && num(e[1], -2, 2); }) && s.wrap.length === 2 && s.wrap.every(function (w) { return num(w, 0, 100); }) && whole(s.cols, LIMITS.cols) && whole(s.rows, LIMITS.rows);
        } catch (e) { return false; }
    }
    // Tự ôm mép: bốn góc đứng yên, mỗi cạnh cong tới chỗ trùng với một mép rõ trong ảnh. m là bản đồ mép của box-grid-photo.js.
    function hug(s, m) {
        var n = copy(s), moved = 0;
        function score(t, i) {
            var sum = 0, k, c = 0;
            for (k = 2; k <= 38; k++) {
                var a = off(t, i, k / 40), q = along(t.quad, i, [k / 40, 0]), x = Math.round((q[0] + a[0]) * m.h + m.w / 2 - 0.5), y = Math.round((q[1] + a[1]) * m.h + m.h / 2 - 0.5), v = 0, dx, dy;
                if (x < 2 || y < 2 || x > m.w - 3 || y > m.h - 3) continue; c++;
                for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) v = Math.max(v, m.mag[(y + dy) * m.w + x + dx]);
                sum += Math.min(1, v / m.strong);
            }
            return c > 18 ? sum / c : 0;
        }
        s.edge.forEach(function (e, i) {
            var best = score(s, i) + 0.12, at = null, k;
            for (k = -30; k <= 30; k++) { var t = copy(s), v; t.edge[i] = [0.5, clamp(e[1] + k * 0.005, -1.5, 1.5)]; v = score(t, i) - Math.abs(k) * 0.004; if (v > best) { best = v; at = t.edge[i]; } }
            if (at && best > 0.6) { n.edge[i] = at; moved++; }
        });
        return { s: n, moved: moved };
    }

    root.scctlmFotoBoxSurface = { LIMITS: LIMITS, SHAPES: SHAPES, create: create, valid: valid, copy: copy, surface: surface, build: build, strokes: strokes, moveCorner: moveCorner, moveEdge: moveEdge, straighten: straighten, shift: shift, turn: turn, inside: inside, hug: hug };
}(window));
