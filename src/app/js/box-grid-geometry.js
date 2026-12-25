/*
 * Lưới 3D: toán thuần, không DOM, không Photoshop. Một máy ảnh thật nhìn vào một căn phòng và các khối, đơn vị mét.
 *
 * Khung ảnh: gốc ở tâm, cao = 1, rộng = aspect, y hướng xuống. Hai mặt phẳng ảnh:
 *   - "hiện": chỗ người dùng nhìn và kéo, có độ cong ống kính;
 *   - "thẳng": đường thẳng ngoài đời là đường thẳng. Mọi phép chiếu làm ở đây.
 * Không gian: X sang phải, Y lên trên, Z đi xa. Gốc = tâm sàn, hiện trên ảnh tại s.at, cách máy s.dist theo chiều sâu.
 */
(function (root) {
    'use strict';

    var FULL = 43.27, BEND = 1.2, FAR = 1e5, NEAR = 0.05, PARALLEL = 2000;
    var samples = 48;       // số đoạn khi vẽ xem trước một đường cong; strokes() tạm tăng lên để ra nét chính xác
    var LIMITS = { mm: [12, 200], eye: [0.2, 12], cell: [0.25, 2], w: [1, 20], d: [1, 20], h: [1, 10], bend: [0, 100], roll: [-45, 45], rays: [4, 48] };

    function sub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
    function add(a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k]; }
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1]; }
    function cross(a, b) { return a[0] * b[1] - a[1] * b[0]; }
    function len(a) { return Math.sqrt(dot(a, a)); }
    function unit(a) { var n = len(a) || 1; return [a[0] / n, a[1] / n]; }
    function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    function unit3(a) { var n = Math.sqrt(dot3(a, a)) || 1; return [a[0] / n, a[1] / n, a[2] / n]; }
    function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
    function halfDiag(aspect) { return Math.sqrt(aspect * aspect + 1) / 2; }
    function copy(s) { return JSON.parse(JSON.stringify(s)); }

    /* ---------- Ống kính ---------- */
    function toShown(p, s) {
        var k = s.bend / 100 * BEND, R = halfDiag(s.aspect), r = len(p) / R;
        if (!k || r < 1e-9) return [p[0], p[1]];
        var f = Math.atan(k * r) / (k * r);
        return [p[0] * f, p[1] * f];
    }
    function toStraight(p, s) {
        var k = s.bend / 100 * BEND, R = halfDiag(s.aspect), r = len(p) / R;
        if (!k || r < 1e-9) return [p[0], p[1]];
        var f = Math.tan(Math.min(k * r, 1.55)) / (k * r);
        return [p[0] * f, p[1] * f];
    }


    /* ---------- Máy ảnh ---------- */
    function focal(s) { return s.mm / FULL * 2 * halfDiag(s.aspect); }
    // Giữ nét đứng (plumb): máy không ngửa cúi, ảnh trượt lên xuống như ống kính shift, nên cạnh đứng luôn thẳng đứng
    function camera(s) {
        var f = focal(s), p = s.plumb ? 0 : s.pitch, c = s.plumb ? [0, -f * Math.tan(s.pitch)] : [0, 0], r = s.plumb ? 0 : s.roll;
        var ca = Math.cos(s.yaw), sa = Math.sin(s.yaw), cp = Math.cos(p), sp = Math.sin(p), cr = Math.cos(r), sr = Math.sin(r);
        var R = [ca, 0, -sa], D = [-sa * sp, -cp, -ca * sp], F = [sa * cp, -sp, ca * cp];
        var m = [[0, 1, 2].map(function (i) { return R[i] * cr - D[i] * sr; }), [0, 1, 2].map(function (i) { return R[i] * sr + D[i] * cr; }), F];
        var t = [s.dist * (s.at[0] - c[0]) / f, s.dist * (s.at[1] - c[1]) / f, s.dist];
        return { f: f, c: c, m: m, t: t, roll: r, eye: [0, 1, 2].map(function (i) { return -(m[0][i] * t[0] + m[1][i] * t[1] + m[2][i] * t[2]); }) };
    }
    function toCam(g, p) { return [dot3(g.m[0], p) + g.t[0], dot3(g.m[1], p) + g.t[1], dot3(g.m[2], p) + g.t[2]]; }
    function flat(g, q) { return [g.c[0] + g.f * q[0] / q[2], g.c[1] + g.f * q[1] / q[2]]; }
    // Một điểm trong không gian -> trên ảnh; null khi nằm sau máy
    function spot(s, g, p) { var q = toCam(g, p); return q[2] > NEAR ? toShown(flat(g, q), s) : null; }
    // Tia từ máy qua một điểm trên ảnh
    function ray(s, g, p) {
        var q = toStraight(p, s), v = [(q[0] - g.c[0]) / g.f, (q[1] - g.c[1]) / g.f, 1];
        return [0, 1, 2].map(function (i) { return g.m[0][i] * v[0] + g.m[1][i] * v[1] + g.m[2][i] * v[2]; });
    }
    function onFloor(s, p) {
        var g = camera(s), d = ray(s, g, p), t = -g.eye[1] / d[1];
        return Math.abs(d[1]) > 1e-6 && t > 0 && t < 500 ? [g.eye[0] + d[0] * t, g.eye[2] + d[2] * t] : null;
    }
    // Độ cao của điểm trên cột đứng tại (x, z) gần tia nhìn nhất
    function heightAt(s, x, z, p) {
        var g = camera(s), d = unit3(ray(s, g, p)), w = [x - g.eye[0], -g.eye[1], z - g.eye[2]], k = 1 - d[1] * d[1];
        return k < 1e-6 ? 0 : (d[1] * dot3(d, w) - w[1]) / k;
    }
    // Điểm tụ của một hướng, trên mặt thẳng
    function vanish(g, d) {
        var q = [dot3(g.m[0], d), dot3(g.m[1], d), dot3(g.m[2], d)];
        if (Math.abs(q[2]) * FAR < g.f) return add(g.c, unit(q), FAR);
        var v = flat(g, q), n = len(v);
        return n > FAR ? add([0, 0], v, FAR / n) : v;
    }

    /* ---------- Cắt nét vào khung ---------- */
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
    function curve(p0, d, t0, t1, scale, s) {
        var a = Math.atan(t0 / scale), b = Math.atan(t1 / scale), out = [], n = Math.max(8, Math.ceil(samples * (b - a) / Math.PI));
        for (var i = 0; i <= n; i++) out.push(toShown(add(p0, d, scale * Math.tan(a + (b - a) * i / n)), s));
        return out;
    }
    // Cả đường thẳng qua p theo hướng d
    function line(p, d, s) {
        var hw = s.aspect / 2, p0 = add(p, d, -dot(p, d)), k = s.bend / 100 * BEND;
        if (!k) return clipLine(p0, d, hw, 0.5);
        var out = curve(p0, d, -1e4, 1e4, Math.max(len(p0), halfDiag(s.aspect) / k), s);
        return out.some(function (v) { return Math.abs(v[0]) <= hw && Math.abs(v[1]) <= 0.5; }) ? out : null;
    }
    // Đoạn thẳng trong không gian -> nét trên ảnh; null khi không thấy
    function segment(s, g, a, b) {
        var p = toCam(g, a), q = toCam(g, b), t;
        if (p[2] < NEAR && q[2] < NEAR) return null;
        if (p[2] < NEAR || q[2] < NEAR) {
            t = (NEAR - p[2]) / (q[2] - p[2]);
            var m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, NEAR];
            if (p[2] < NEAR) p = m; else q = m;
        }
        var u = flat(g, p), v = flat(g, q), k = s.bend / 100 * BEND, d = unit(sub(v, u)), p0 = add(u, d, -dot(u, d)), R, h, lo, hi;
        if (len(sub(v, u)) < 1e-7) return null;
        if (!k) return [u, v];
        R = halfDiag(s.aspect) * Math.tan(k) / k * 1.05; h = R * R - dot(p0, p0);                // chỉ giữ phần trong vòng tròn chứa khung ảnh
        if (h <= 0) return null;
        lo = Math.max(dot(u, d), -Math.sqrt(h)); hi = Math.min(dot(v, d), Math.sqrt(h));
        return hi - lo > 1e-7 ? curve(p0, d, lo, hi, Math.max(len(p0), halfDiag(s.aspect) / k), s) : null;
    }
    // Chuỗi điểm trong không gian (vòng tròn, dáng người) -> một nét cong
    function chain(s, g, pts, step) {
        var out = pts.map(function (p) { return spot(s, g, p); });
        if (out.indexOf(null) >= 0) return null;
        out.step = step;
        return out;
    }

    /* ---------- Phòng, khối, tia tụ ---------- */
    function steps(size, cell) {
        var c = cell, out = [], i; while (size / c > 60) c *= 2;
        for (i = 0; i * c < size - 1e-6; i++) out.push(i * c - size / 2);
        out.push(size / 2);
        return out;
    }
    function facing(eye, n, at) { return (eye[0] - at[0]) * n[0] + (eye[1] - at[1]) * n[1] + (eye[2] - at[2]) * n[2] > 0; }
    var CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    function boxEdges(x, z, w, d, h, eye) {
        var side = CORNERS.map(function (c, i) { var e = CORNERS[(i + 1) % 4], n = [(c[0] + e[0]) / 2, 0, (c[1] + e[1]) / 2]; return facing(eye, n, [x + n[0] * w / 2, 0, z + n[2] * d / 2]); });
        var top = eye[1] > h, low = eye[1] < 0, out = [];
        CORNERS.forEach(function (c, i) {
            var e = CORNERS[(i + 1) % 4], a = [x + c[0] * w / 2, 0, z + c[1] * d / 2], b = [x + e[0] * w / 2, 0, z + e[1] * d / 2];
            if (side[i] || low) out.push([a, b]);
            if (side[i] || top) out.push([[a[0], h, a[2]], [b[0], h, b[2]]]);
            if (side[i] || side[(i + 3) % 4]) out.push([a, [a[0], h, a[2]]]);
        });
        return out;
    }
    // Dáng người đứng, cao 1: nửa thân bên phải, đi từ cổ xuống chân
    var BODY = [[0.026, 0.875], [0.034, 0.842], [0.1, 0.818], [0.125, 0.76], [0.142, 0.6], [0.15, 0.47], [0.122, 0.465], [0.104, 0.6], [0.09, 0.7], [0.086, 0.58], [0.092, 0.49], [0.078, 0.27], [0.062, 0.05], [0.088, 0.006], [0.028, 0.006], [0.022, 0.26], [0, 0.455]];
    var MAN = (function () {
        var pts = BODY.concat(BODY.slice(0, -1).reverse().map(function (p) { return [-p[0], p[1]]; })), out = [], n = pts.length;
        for (var i = 0; i < n - 1; i++) for (var j = 0; j < 4; j++) {
            var a = pts[Math.max(i - 1, 0)], b = pts[i], c = pts[i + 1], d = pts[Math.min(i + 2, n - 1)], t = j / 4;
            out.push([0, 1].map(function (k) { return b[k] + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k]))); }));
        }
        out.push(pts[n - 1]);
        return out;
    }());
    function ring(x, y, z, r, from, to, n) { var o = []; for (var i = 0; i <= n; i++) { var a = from + (to - from) * i / n; o.push([x + r * Math.cos(a), y, z + r * Math.sin(a)]); } return o; }
    function itemLines(s, g, it) {
        var e = g.eye, out = [], seg = function (l) { l.forEach(function (p) { var q = segment(s, g, p[0], p[1]); if (q) out.push(q); }); };
        function put(p, step) { var q = chain(s, g, p, step); if (q) out.push(q); }
        if (it.k === 'box') seg(boxEdges(it.x, it.z, it.w, it.d, it.h, e));
        else if (it.k === 'post') {
            var dx = e[0] - it.x, dz = e[2] - it.z, far = Math.sqrt(dx * dx + dz * dz), r = it.w / 2, mid = Math.atan2(dz, dx);
            if (far <= r * 1.001) { put(ring(it.x, 0, it.z, r, 0, 2 * Math.PI, 48), 6); put(ring(it.x, it.h, it.z, r, 0, 2 * Math.PI, 48), 6); return out; }
            var open = Math.acos(r / far), near = function (y) { put(ring(it.x, y, it.z, r, mid - open, mid + open, 48), 6); };
            near(0); if (e[1] > it.h) put(ring(it.x, it.h, it.z, r, 0, 2 * Math.PI, 48), 6); else near(it.h);
            seg([-1, 1].map(function (q) { var a = mid + q * open, x = it.x + r * Math.cos(a), z = it.z + r * Math.sin(a); return [[x, 0, z], [x, it.h, z]]; }));
        } else {
            var a = Math.atan2(e[2] - it.z, e[0] - it.x) + Math.PI / 2, c = Math.cos(a), n = Math.sin(a), at = function (p) { return [it.x + p[0] * it.h * c, p[1] * it.h, it.z + p[0] * it.h * n]; };
            put(MAN.map(at), 4);
            put(ring(0, 0, 0, 1, 0, 2 * Math.PI, 32).map(function (p) { return at([p[0] * 0.056, 0.932 + p[2] * 0.068]); }), 4);
        }
        return out;
    }
    // Vùng bấm của một khối: bao lồi các góc trên ảnh
    function outline(s, it) {
        var g = camera(s), pts = [], w = it.k === 'man' ? it.h * 0.34 : it.w, d = it.k === 'man' ? w : it.d;
        CORNERS.forEach(function (c) { [0, it.h].forEach(function (y) { var p = spot(s, g, [it.x + c[0] * w / 2, y, it.z + c[1] * d / 2]); if (p) pts.push(p); }); });
        pts.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
        function half(l) { var o = []; l.forEach(function (p) { while (o.length > 1 && cross(sub(o[o.length - 1], o[o.length - 2]), sub(p, o[o.length - 2])) <= 0) o.pop(); o.push(p); }); o.pop(); return o; }
        return pts.length < 3 ? [] : half(pts).concat(half(pts.slice().reverse()));
    }
    function inside(poly, p) {
        if (poly.length < 3) return false;
        return poly.every(function (a, i) { return cross(sub(poly[(i + 1) % poly.length], a), sub(p, a)) >= 0; });
    }

    // Chùm đường qua một điểm tụ, chia đều góc trong phần nhìn thấy
    function fan(v, s) {
        var hw = s.aspect / 2, shown = toShown(v, s), base = unit([-v[0], -v[1]]), lo = 0, hi = 0, out = [], i, l;
        if (Math.abs(shown[0]) < hw && Math.abs(shown[1]) < 0.5) { lo = -Math.PI / 2; hi = Math.PI / 2; }
        else for (i = 0; i < 40; i++) {
            var t = i % 10 / 10 * 2 - 1, side = Math.floor(i / 10), e = side === 0 ? [t * hw, -0.5] : side === 1 ? [hw, t * 0.5] : side === 2 ? [-t * hw, 0.5] : [-hw, -t * 0.5];
            e = sub(toStraight(e, s), v); var a = Math.atan2(cross(base, e), dot(base, e)); lo = Math.min(lo, a); hi = Math.max(hi, a);
        }
        lo = Math.max(lo, -Math.PI / 2); hi = Math.min(hi, Math.PI / 2);
        for (i = 0; i < s.rays; i++) {
            var b = lo + (hi - lo) * (i + 0.5) / s.rays, c = Math.cos(b), n = Math.sin(b);
            l = line(v, [base[0] * c - base[1] * n, base[0] * n + base[1] * c], s); if (l) out.push(l);
        }
        return out;
    }

    // Mọi nét của lưới, theo nhóm. Đây cũng là danh sách layer khi vẽ vào Photoshop.
    function build(s) {
        var g = camera(s), r = s.room, X = r.w / 2, Z = r.d / 2, H = r.h, out = { floor: [], walls: [], ceil: [], rx: [], ry: [], rz: [], horizon: [], room: [], items: [] };
        function put(k, a, b) { var q = segment(s, g, a, b); if (q) out[k].push(q); }
        function plane(k, y) {
            steps(r.w, s.cell).forEach(function (x) { put(k, [x, y, -Z], [x, y, Z]); });
            steps(r.d, s.cell).forEach(function (z) { put(k, [-X, y, z], [X, y, z]); });
        }
        // Chỉ dựng tường mà máy nhìn thấy mặt trong: tường chắn trước mặt tự ẩn
        var seen = CORNERS.map(function (c, i) { var e = CORNERS[(i + 1) % 4], n = [(c[0] + e[0]) / 2, 0, (c[1] + e[1]) / 2]; return facing(g.eye, [-n[0], 0, -n[2]], [n[0] * X, 0, n[2] * Z]); });
        if (s.show.floor) plane('floor', 0);
        if (s.show.ceil) plane('ceil', H);
        CORNERS.forEach(function (c, i) {
            var e = CORNERS[(i + 1) % 4], a = [c[0] * X, c[1] * Z], b = [e[0] * X, e[1] * Z], wide = i % 2 ? r.d : r.w;
            if (s.show.walls && seen[i]) {
                steps(wide, s.cell).forEach(function (t) { var k = t / wide + 0.5, x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k; put('walls', [x, 0, z], [x, H, z]); });
                steps(H, s.cell).forEach(function (t) { put('walls', [a[0], t + H / 2, a[1]], [b[0], t + H / 2, b[1]]); });
            }
            put('room', [a[0], 0, a[1]], [b[0], 0, b[1]]);
            if (s.show.walls || s.show.ceil) {
                if (seen[i] || s.show.ceil) put('room', [a[0], H, a[1]], [b[0], H, b[1]]);
                if (seen[i] || seen[(i + 3) % 4]) put('room', [a[0], 0, a[1]], [a[0], H, a[1]]);
            }
        });
        if (s.show.rays) { out.rx = fan(vanish(g, [1, 0, 0]), s); out.rz = fan(vanish(g, [0, 0, 1]), s); if (!s.plumb) out.ry = fan(vanish(g, [0, 1, 0]), s); }
        if (s.show.horizon && s.mm < PARALLEL) { var l = line(vanish(g, [Math.sin(s.yaw), 0, Math.cos(s.yaw)]), [Math.cos(g.roll), Math.sin(g.roll)], s); if (l) out.horizon = [l]; }
        s.items.forEach(function (it) { out.items.push(itemLines(s, g, it)); });
        out.eye = g.eye;
        return out;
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
            var knots = [], step = pts.step || Math.max(1, Math.min(24, Math.floor(r.length / 4))), k;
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
        try { b = build(s); } finally { samples = keep; }
        b.items = Array.prototype.concat.apply([], b.items);
        ['floor', 'walls', 'ceil', 'rx', 'ry', 'rz', 'horizon', 'room', 'items'].forEach(function (k) {
            out[k] = []; b[k].forEach(function (p) { out[k] = out[k].concat(toBezier(p, s.aspect, size)); });
        });
        return out;
    }

    /* ---------- Điều khiển ---------- */
    // Máy phải ở trên sàn; không thì trả null để giữ hình trước đó
    function sound(s) { var y = camera(s).eye[1]; return isFinite(y) && y > 0.05 ? s : null; }
    function turn(s, dx, dy) {
        var n = copy(s), top = s.plumb ? 0.85 : 1.48;
        n.yaw = (s.yaw + dx) % (2 * Math.PI); n.pitch = clamp(s.pitch + dy, -0.6, Math.max(top, s.pitch));
        return sound(n) || sound(Object.assign(copy(s), { yaw: n.yaw }));
    }
    // Dời gốc sàn sang (x, z) mà máy và mọi thứ trên ảnh đứng yên; khối giữ nguyên chỗ
    function recentre(s, x, z) {
        var n = copy(s), g = camera(s), q = toCam(g, [x, 0, z]); if (q[2] < 0.05) return null;
        n.at = flat(g, q); n.dist = q[2]; n.items.forEach(function (i) { i.x -= x; i.z -= z; });
        return sound(n);
    }
    function setEye(s, y) { var n = copy(s), e = camera(s).eye[1]; n.dist = clamp(s.dist * y / e, 0.3, 5000); return n; }
    // Đổi tiêu cự mà cỡ căn phòng trên ảnh giữ nguyên (dolly zoom)
    function setLens(s, mm) { var n = copy(s); n.mm = mm; n.dist = s.dist * mm / s.mm; return sound(n) || s; }
    function setPlumb(s, on) { var n = copy(s); n.plumb = on; if (on) { n.pitch = clamp(s.pitch, -0.6, 0.85); n.roll = 0; } return sound(n); }
    // Đưa cả phòng vào giữa khung
    function fit(s) {
        var n = copy(s), r = s.room, turnNo, i;
        n.at = [0, n.plumb ? 0.1 - focal(n) * Math.tan(n.pitch) : 0]; n.dist = 4 * Math.max(r.w, r.d, r.h) * Math.max(1, focal(n));
        for (turnNo = 0; turnNo < 24; turnNo++) {
            var g = camera(n), lo = [9e9, 9e9], hi = [-9e9, -9e9];
            CORNERS.forEach(function (c) { [0, s.show.walls || s.show.ceil ? r.h : 0].forEach(function (y) { var p = spot(n, g, [c[0] * r.w / 2, y, c[1] * r.d / 2]) || [9, 9]; for (i = 0; i < 2; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } }); });
            var k = Math.max((hi[0] - lo[0]) / n.aspect, hi[1] - lo[1]) / 0.84;
            n.dist *= clamp(k, 0.6, 1.6); n.at = [n.at[0] - (lo[0] + hi[0]) / 2, n.at[1] - (lo[1] + hi[1]) / 2];
        }
        return sound(n) || s;
    }

    var ANGLES = {
        eye: { yaw: 0.62, pitch: 0, mm: 24, plumb: true, at: [0, 0.24], eye: 1.6 },
        front: { yaw: 0, pitch: 0, mm: 28, plumb: true, at: [0, 0.22], eye: 1.6 },
        high: { yaw: 0.7, pitch: 0.5, mm: 35, plumb: false },
        bird: { yaw: 0.4, pitch: 1.2, mm: 35, plumb: false },
        low: { yaw: 0.62, pitch: -0.32, mm: 20, plumb: false, at: [0, 0.4], eye: 0.4 },
        iso: { yaw: Math.PI / 4, pitch: Math.atan(Math.SQRT1_2), mm: PARALLEL, plumb: false }
    };
    function angle(s, key) {
        var a = ANGLES[key], n = copy(s); n.mode = 'camera'; n.pins = {}; n.yaw = a.yaw; n.pitch = a.pitch; n.roll = 0; n.mm = a.mm; n.plumb = a.plumb; n.angle = key;
        if (!a.eye) return fit(n);
        n.at = a.at.slice(); n.dist = 5;
        return setEye(n, a.eye);
    }

    // Khớp ảnh: hai cặp vạch đặt dọc các cạnh song song ngoài đời -> tiêu cự và góc máy
    function match(s) {
        var q = s.marks.map(function (l) { return l.map(function (p) { return toStraight(p, s); }); }), n = copy(s), f, i;
        var v1 = meet(q[0][0], q[0][1], q[1][0], q[1][1]), v2 = meet(q[2][0], q[2][1], q[3][0], q[3][1]), far1 = isFar(v1), far2 = isFar(v2), X, Z, U, k;
        if (far1 && far2) return null;
        if (!far1 && !far2) { k = -dot(v1, v2); if (k < 1e-3) return null; f = Math.sqrt(k); n.mm = f * FULL / (2 * halfDiag(s.aspect)); if (n.mm < 6 || n.mm > 600) return null; }
        else { n.mm = clamp(s.mm, LIMITS.mm[0], LIMITS.mm[1]); f = focal(n); }
        function dir(v, far) { return unit3(far ? [v[0], v[1], 0] : [v[0], v[1], f]); }
        X = dir(v1, far1); Z = dir(v2, far2); k = dot3(X, Z);
        if (far1) X = unit3([X[0] - k * Z[0], X[1] - k * Z[1], X[2] - k * Z[2]]); else if (far2) Z = unit3([Z[0] - k * X[0], Z[1] - k * X[1], Z[2] - k * X[2]]);
        if (Z[2] < 0) Z = Z.map(function (v) { return -v; });
        function up() { return [X[1] * Z[2] - X[2] * Z[1], X[2] * Z[0] - X[0] * Z[2], X[0] * Z[1] - X[1] * Z[0]]; }
        U = up(); if (U[1] > 0) { X = X.map(function (v) { return -v; }); U = up(); }
        n.yaw = Math.atan2(X[2], Z[2]); n.pitch = Math.asin(clamp(-U[2], -1, 1)); n.roll = Math.atan2(U[0], -U[1]); n.plumb = false; n.angle = '';
        if (Math.abs(n.roll) > 0.9 || Math.abs(n.pitch) > 1.5) return null;
        for (i = 0; i < 12 && !sound(n); i++) n.at[1] += 0.1;                                    // gốc sàn phải nằm dưới đường chân trời
        return sound(n);
    }

    /* ---------- Kéo góc: hộp luôn là hộp thật, máy ảnh tự tính lại ---------- */
    // Góc 0-3 ở sàn, 4-7 ở trần, cùng thứ tự
    function corner3(room, i) { var c = CORNERS[i % 4]; return [c[0] * room.w / 2, i > 3 ? room.h : 0, c[1] * room.d / 2]; }
    function corners(s) { var g = camera(s), o = []; for (var i = 0; i < 8; i++) o.push(spot(s, g, corner3(s.room, i))); return o; }
    var PARAMS = 9;
    function pack(s) { return [s.yaw, s.pitch, s.roll, Math.log(s.mm), s.at[0], s.at[1], Math.log(s.room.w), Math.log(s.room.d), Math.log(s.room.h)]; }
    function unpack(s, v) { return { aspect: s.aspect, bend: s.bend, dist: s.dist, plumb: false, yaw: v[0], pitch: v[1], roll: v[2], mm: Math.exp(v[3]), at: [v[4], v[5]], room: { w: Math.exp(v[6]), d: Math.exp(v[7]), h: Math.exp(v[8]) } }; }
    function gauss(a, b) {
        var n = b.length, i, j, k;
        for (i = 0; i < n; i++) {
            k = i; for (j = i + 1; j < n; j++) if (Math.abs(a[j][i]) > Math.abs(a[k][i])) k = j;
            if (Math.abs(a[k][i]) < 1e-14) return null;
            var t = a[i]; a[i] = a[k]; a[k] = t; t = b[i]; b[i] = b[k]; b[k] = t;
            for (j = i + 1; j < n; j++) { var m = a[j][i] / a[i][i]; for (k = i; k < n; k++) a[j][k] -= m * a[i][k]; b[j] -= m * b[i]; }
        }
        for (i = n - 1; i >= 0; i--) { for (j = i + 1; j < n; j++) b[i] -= a[i][j] * b[j]; b[i] /= a[i][i]; }
        return b;
    }
    // Góc đã ghim phải nằm đúng chỗ, góc chưa ghim xê dịch ít nhất có thể (bình phương tối thiểu, Levenberg-Marquardt)
    function settle(s, held) {
        var n = copy(s), want = corners(s), pins = s.pins || {}, keep = [], i;
        if (s.plumb) n = Object.assign(n, { plumb: false, pitch: 0, roll: 0, at: [s.at[0], s.at[1] + focal(s) * Math.tan(s.pitch)] });
        var weight = want.map(function (p, k) { if (pins[k]) { want[k] = pins[k]; return k === held ? 3 : 1; } return p ? 0.02 : 0; });
        var v = pack(n); v[3] = Math.log(clamp(n.mm, 8, 400)); keep = v.slice();
        function errors(v) {
            var t = unpack(n, v), g = camera(t), o = [], j;
            for (j = 0; j < 8; j++) { var p = weight[j] ? spot(t, g, corner3(t.room, j)) : [0, 0], w = want[j] || [0, 0]; if (!p) return null; o.push(weight[j] * (p[0] - w[0]), weight[j] * (p[1] - w[1])); }
            // Khi còn thiếu dữ kiện: ưu tiên máy không nghiêng và tiêu cự ít đổi
            o.push(0.01 * v[2], 0.004 * (v[3] - keep[3]), 0.002 * (v[6] - keep[6]), 0.002 * (v[7] - keep[7]), 0.002 * (v[8] - keep[8]));
            if (v[3] < 2.1 || v[3] > 6) o.push(v[3] < 2.1 ? 2.1 - v[3] : v[3] - 6);
            else o.push(0);
            return o;
        }
        function cost(e) { return e ? e.reduce(function (a, b) { return a + b * b; }, 0) : Infinity; }
        var e = errors(v), c = cost(e), damp = 1e-4;
        if (!e) return null;
        for (i = 0; i < 40; i++) {
            var J = [], a = [], b = [], x, y, z;
            for (x = 0; x < PARAMS; x++) { var q = v.slice(); q[x] += 1e-6; var f = errors(q); if (!f) return null; J.push(f.map(function (m, k) { return (m - e[k]) / 1e-6; })); }
            for (x = 0; x < PARAMS; x++) { a.push([]); for (y = 0; y < PARAMS; y++) { z = 0; for (var k = 0; k < e.length; k++) z += J[x][k] * J[y][k]; a[x].push(x === y ? z * (1 + damp) + 1e-12 : z); } z = 0; for (k = 0; k < e.length; k++) z -= J[x][k] * e[k]; b.push(z); }
            var d = gauss(a, b); if (!d) break;
            var to = v.map(function (m, k) { return m + clamp(d[k], -0.5, 0.5); }), e2 = errors(to), c2 = cost(e2);
            if (c2 < c) { var gain = c - c2; v = to; e = e2; c = c2; damp = Math.max(damp / 5, 1e-9); if (gain < 1e-13) break; } else { damp *= 8; if (damp > 1e6) break; }
        }
        var u = unpack(n, v);
        ['yaw', 'pitch', 'roll', 'mm', 'at', 'room'].forEach(function (k) { n[k] = u[k]; });
        n.yaw = n.yaw % (2 * Math.PI); n.angle = '';
        if (Math.abs(n.pitch) > 1.5 || Math.abs(n.roll) > 1 || n.room.w > 40 || n.room.d > 40 || n.room.h > 40 || n.room.w < 0.5 && n.room.w < s.room.w || n.room.d < 0.5 && n.room.d < s.room.d || n.room.h < 0.5 && n.room.h < s.room.h) return null;
        return sound(n);
    }
    function dragCorner(s, i, p) { var n = copy(s); n.pins = n.pins || {}; n.pins[i] = p; return settle(n, i); }
    // Góc ghim lệch bao xa so với hộp tính ra (theo chiều cao ảnh)
    function misfit(s) { var c = corners(s), m = 0; for (var i in s.pins || {}) if (c[i]) m = Math.max(m, len(sub(c[i], s.pins[i]))); return m; }
    // Dời cả lưới theo tay, góc máy giữ nguyên; khi đang kéo góc thì các góc ghim đi theo
    function shift(s, dx, dy) {
        var n = copy(s), a = toShown(s.at, s); n.at = toStraight([a[0] + dx, a[1] + dy], s);
        if (s.mode !== 'box' || !Object.keys(s.pins || {}).length) return sound(n);
        for (var i in n.pins) n.pins[i] = [n.pins[i][0] + dx, n.pins[i][1] + dy];
        return settle(n, -1);
    }

    function marks(aspect) {
        var k = Math.min(1, aspect / 1.4);
        return [[[-0.5, 0.3], [0.08, 0.44]], [[-0.5, -0.24], [0.08, -0.4]], [[0.12, 0.44], [0.56, 0.3]], [[0.12, -0.4], [0.56, -0.26]]].map(function (l) { return l.map(function (p) { return [p[0] * k, p[1]]; }); });
    }
    function create(aspect) {
        return angle({ aspect: aspect, mode: 'camera', pins: {}, angle: 'eye', yaw: 0, pitch: 0, roll: 0, mm: 24, plumb: true, at: [0, 0.2], dist: 5, bend: 0, room: { w: 6, d: 5, h: 3 }, cell: 0.5, rays: 18,
            show: { floor: true, walls: true, ceil: false, rays: false, horizon: true }, marks: marks(aspect),
            items: [{ k: 'box', x: -1.2, z: 0.6, w: 1.6, d: 0.9, h: 0.8 }, { k: 'man', x: 0.9, z: 0.4, w: 0.5, d: 0.5, h: 1.7 }] }, 'eye');
    }
    var NEW = { box: { w: 1, d: 1, h: 1 }, post: { w: 0.6, d: 0.6, h: 2.4 }, man: { w: 0.5, d: 0.5, h: 1.7 } };
    // Trạng thái lấy từ ngoài (bộ nhớ, file PSD, cửa sổ khác): sai chỗ nào thì bỏ cả bản
    function valid(s) {
        function num(v, lo, hi) { return typeof v === 'number' && isFinite(v) && v >= lo && v <= hi; }
        function pt(p) { return Array.isArray(p) && p.length === 2 && num(p[0], -20, 20) && num(p[1], -20, 20); }
        try {
            return num(s.aspect, 0.05, 20) && ['camera', 'box', 'marks', 'free', 'surface'].indexOf(s.mode) >= 0 && Object.keys(s.pins).every(function (k) { return /^[0-7]$/.test(k) && pt(s.pins[k]); }) && num(s.yaw, -7, 7) && num(s.pitch, -1.6, 1.6) && num(s.roll, -1.6, 1.6) && num(s.mm, 5, PARALLEL) && num(s.dist, 0.05, 1e5) && pt(s.at) &&
                num(s.bend, 0, 100) && num(s.cell, 0.1, 5) && num(s.rays, 4, 48) && num(s.room.w, 0.5, 40) && num(s.room.d, 0.5, 40) && num(s.room.h, 0.5, 40) && !!s.show &&
                s.marks.length === 4 && s.marks.every(function (l) { return l.length === 2 && l.every(pt); }) && s.items.length <= 12 &&
                s.items.every(function (i) { return NEW.hasOwnProperty(i.k) && num(i.x, -60, 60) && num(i.z, -60, 60) && num(i.w, 0.05, 40) && num(i.d, 0.05, 40) && num(i.h, 0.05, 40); }) && !!sound(s);
        } catch (e) { return false; }
    }

    root.scctlmFotoBoxGrid = { LIMITS: LIMITS, ANGLES: ANGLES, NEW: NEW, PARALLEL: PARALLEL, create: create, copy: copy, valid: valid, camera: camera, build: build, strokes: strokes, spot: spot, onFloor: onFloor, heightAt: heightAt,
        outline: outline, inside: inside, corners: corners, dragCorner: dragCorner, misfit: misfit, shift: shift, recentre: recentre, turn: turn, setEye: setEye, setLens: setLens, setPlumb: setPlumb, fit: fit, angle: angle, match: match, marks: marks, sound: sound, toShown: toShown, toStraight: toStraight,
        vanishing: function (s) { var g = camera(s); return [vanish(g, [1, 0, 0]), vanish(g, [0, 0, 1])]; } };
}(window));
