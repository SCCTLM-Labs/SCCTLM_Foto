/*
 * Lưới 3D đọc ảnh nền: tìm góc và cạnh để điểm kéo bắt dính vào, tìm các cạnh thẳng để tự dò góc máy.
 * Toán thuần trên mảng độ sáng, không DOM. Toạ độ ra vào giống box-grid-geometry.js: gốc ở tâm, cao = 1.
 */
(function (root) {
    'use strict';
    var SIDE = 720;

    // rgba: dữ liệu ảnh (ImageData.data)
    function read(rgba, w, h) {
        var g = new Float32Array(w * h), t = new Float32Array(w * h), gx = new Float32Array(w * h), gy = new Float32Array(w * h), mag = new Float32Array(w * h), i, x, y, top = [];
        for (i = 0; i < w * h; i++) g[i] = rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11;
        for (y = 0; y < h; y++) for (x = 0; x < w; x++) { i = y * w + x; t[i] = (g[x ? i - 1 : i] + 2 * g[i] + g[x < w - 1 ? i + 1 : i]) / 4; }
        for (y = 0; y < h; y++) for (x = 0; x < w; x++) { i = y * w + x; g[i] = (t[y ? i - w : i] + 2 * t[i] + t[y < h - 1 ? i + w : i]) / 4; }
        for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
            i = y * w + x; gx[i] = (g[i + 1] - g[i - 1]) / 2; gy[i] = (g[i + w] - g[i - w]) / 2; mag[i] = Math.sqrt(gx[i] * gx[i] + gy[i] * gy[i]);
            if ((x * 7 + y * 13) % 11 === 0) top.push(mag[i]);
        }
        top.sort(function (a, b) { return a - b; });
        return { w: w, h: h, gx: gx, gy: gy, mag: mag, strong: Math.max(2.5, top[Math.floor(top.length * 0.9)] || 0) };
    }
    function toXY(m, p) { return [p[0] * m.h + m.w / 2 - 0.5, p[1] * m.h + m.h / 2 - 0.5]; }
    function fromXY(m, x, y) { return [(x + 0.5 - m.w / 2) / m.h, (y + 0.5 - m.h / 2) / m.h]; }

    function search(m, p, reach, score) {
        var c = toXY(m, p), r = Math.max(2, reach * m.h), best = 0, at = null, x, y;
        for (y = Math.max(4, Math.ceil(c[1] - r)); y <= Math.min(m.h - 5, c[1] + r); y++) for (x = Math.max(4, Math.ceil(c[0] - r)); x <= Math.min(m.w - 5, c[0] + r); x++) {
            var d = Math.sqrt((x - c[0]) * (x - c[0]) + (y - c[1]) * (y - c[1])) / r; if (d > 1) continue;
            var v = score(x, y) * (1 - 0.5 * d); if (v > best) { best = v; at = [x, y]; }
        }
        return at ? fromXY(m, at[0], at[1]) : null;
    }
    // Góc: chỗ độ sáng đổi mạnh theo cả hai hướng (Shi-Tomasi)
    function corner(m, p, reach) {
        var need = m.strong * m.strong * 2.5;
        return search(m, p, reach, function (x, y) {
            var a = 0, b = 0, c = 0, j, k;
            for (j = -2; j <= 2; j++) for (k = -2; k <= 2; k++) { var i = (y + j) * m.w + x + k; a += m.gx[i] * m.gx[i]; b += m.gx[i] * m.gy[i]; c += m.gy[i] * m.gy[i]; }
            var v = (a + c) / 2 - Math.sqrt((a - c) * (a - c) / 4 + b * b); return v > need ? v : 0;
        });
    }
    function edge(m, p, reach) { return search(m, p, reach, function (x, y) { var v = m.mag[y * m.w + x]; return v > m.strong ? v : 0; }); }

    // Các cạnh thẳng: gom điểm cùng hướng nằm sát nhau rồi khớp một đoạn
    function segments(m) {
        var w = m.w, used = new Uint8Array(w * m.h), order = [], out = [], i, min = Math.max(14, m.h * 0.045), TOL = Math.PI / 9;
        for (i = 0; i < m.mag.length; i++) if (m.mag[i] > m.strong * 0.8) order.push(i);
        order.sort(function (a, b) { return m.mag[b] - m.mag[a]; });
        order.forEach(function (seed) {
            if (used[seed]) return;
            var stack = [seed], pts = [], sx = m.gx[seed], sy = m.gy[seed]; used[seed] = 1;
            while (stack.length) {
                var q = stack.pop(); pts.push(q); var a = Math.atan2(sy, sx);
                for (var j = -1; j <= 1; j++) for (var k = -1; k <= 1; k++) {
                    var n = q + j * w + k; if (n < 0 || n >= used.length || used[n] || m.mag[n] < m.strong * 0.5) continue;
                    var d = Math.abs(Math.atan2(m.gy[n], m.gx[n]) - a); if (d > Math.PI) d = 2 * Math.PI - d; if (d > TOL) continue;
                    used[n] = 1; stack.push(n); sx += m.gx[n]; sy += m.gy[n];
                }
            }
            if (pts.length < min) return;
            var W = 0, mx = 0, my = 0, xx = 0, xy = 0, yy = 0;
            pts.forEach(function (q) { var g = m.mag[q]; W += g; mx += g * (q % w); my += g * Math.floor(q / w); }); mx /= W; my /= W;
            pts.forEach(function (q) { var g = m.mag[q], x = q % w - mx, y = Math.floor(q / w) - my; xx += g * x * x; xy += g * x * y; yy += g * y * y; });
            var t = Math.atan2(2 * xy, xx - yy) / 2, c = Math.cos(t), s = Math.sin(t), lo = 0, hi = 0, off = 0;
            pts.forEach(function (q) { var x = q % w - mx, y = Math.floor(q / w) - my, u = x * c + y * s; lo = Math.min(lo, u); hi = Math.max(hi, u); off += m.mag[q] * Math.pow(y * c - x * s, 2); });
            if (hi - lo < min || Math.sqrt(off / W) > 1.6) return;
            out.push([fromXY(m, mx + lo * c, my + lo * s), fromXY(m, mx + hi * c, my + hi * s)]);
        });
        return out.sort(function (a, b) { return size(b) - size(a); }).slice(0, 160);
    }
    function size(l) { return Math.sqrt(Math.pow(l[1][0] - l[0][0], 2) + Math.pow(l[1][1] - l[0][1], 2)); }

    // Tự dò: thử nhiều bộ 2 + 2 cạnh, giữ góc máy giải thích được nhiều cạnh trong ảnh nhất.
    // Trả về trạng thái kiểu kẻ vạch, bốn vạch nằm trên bốn cạnh đã dùng, để người dùng chỉnh tiếp được. null: không đủ chắc.
    function auto(s, m, G) {
        var segs = segments(m), steep = [], flat = [], seed = 7, best = null, top = 0, n;
        function rnd(k) { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * k); }
        var L = segs.map(function (l) {
            var a = G.toStraight(l[0], s), b = G.toStraight(l[1], s), z = size([a, b]);
            return { a: a, b: b, raw: l, z: z, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d: [(b[0] - a[0]) / z, (b[1] - a[1]) / z] };
        });
        L.forEach(function (l) { (Math.abs(l.d[0]) < 0.2 ? steep : flat).push(l); });
        if (flat.length < 4) return null;
        var all = L.reduce(function (a, l) { return a + l.z; }, 0);
        function pick(pool) { return pool[Math.min(rnd(pool.length), rnd(pool.length))]; }                // cạnh dài được chọn nhiều hơn
        for (n = 0; n < 5000; n++) {
            // Hai cạnh chụm về một điểm có thể cùng dốc hoặc một lên một xuống (trên và dưới đường chân trời)
            var one = [pick(flat), pick(flat)], two = [pick(flat), pick(flat)];
            if (one[0] === one[1] || two[0] === two[1] || one.indexOf(two[0]) >= 0 || one.indexOf(two[1]) >= 0) continue;
            if (!apart(one) || !apart(two)) continue;
            var t = G.copy(s); t.marks = [one[0].raw, one[1].raw, two[0].raw, two[1].raw];
            var r = G.match(t); if (!r || Math.abs(r.roll) > 0.14 || Math.abs(r.pitch) > 0.8 || r.mm < 13 || r.mm > 110) continue;
            var c = G.camera(r), sum = 0, hit = [0, 0, 0];
            var v = [0, 1, 2].map(function (k) { return [c.f * c.m[0][k], c.f * c.m[1][k], c.m[2][k]]; });
            L.forEach(function (l) {
                var b = 0, w = -1;
                for (var k = 0; k < 3; k++) {
                    var e = [v[k][0] - l.m[0] * v[k][2], v[k][1] - l.m[1] * v[k][2]], z = Math.sqrt(e[0] * e[0] + e[1] * e[1]) || 1, off = Math.abs(e[0] * l.d[1] - e[1] * l.d[0]) / z;
                    var q = 1 - off / 0.026; if (q > b) { b = q; w = k; }
                }
                if (w >= 0) { sum += l.z * b; hit[w]++; }
            });
            if (hit[0] < 3 || hit[2] < 3) continue;
            sum *= 1 - Math.abs(r.roll);
            if (sum > top) { top = sum; best = r; }
        }
        if (!best || top < all * 0.35) return null;
        best.mode = 'marks'; best.pins = {}; best.sure = undefined;
        return { s: G.copy(best), sure: Math.min(1, top / all) };
    }
    function apart(p) {
        var a = p[0], b = p[1], off = Math.abs((b.m[0] - a.m[0]) * a.d[1] - (b.m[1] - a.m[1]) * a.d[0]);
        return off > 0.06;
    }
    root.scctlmFotoBoxPhoto = { SIDE: SIDE, read: read, corner: corner, edge: edge, segments: segments, auto: auto };
}(window));
