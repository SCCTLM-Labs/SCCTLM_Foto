/*
 * Lưới 3D › Mặt cong › Khung mockup: khung ôm theo tấm lưới để đặt ảnh hoặc logo vào.
 * Toán thuần (vùng khung, viền vector, lưới bẻ cong Smart Object) và một hàm vẽ xem trước lên canvas.
 *
 * frame: { on, shape: full | round | oval, fit: 0 = kín tấm lưới, số = tỉ lệ ngang / dọc, pad: lề %, cover: lấp đầy hay vừa khung, blend: normal | multiply }
 */
(function (root) {
    'use strict';
    var M = root.scctlmFotoBoxSurface, FITS = [0, 1, 1.5, 16 / 9], SHAPES = ['full', 'round', 'oval'], PAD = [0, 40], PATCH = 6, NAMES = { table: 'Bàn', wall: 'Tường', tube: 'Trụ', ball: 'Cầu' };
    function sub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
    function len(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1]); }
    function create() { return { on: false, shape: 'full', fit: 0, pad: 0, cover: false, blend: 'normal' }; }
    function valid(f) {
        return !!f && typeof f.on === 'boolean' && typeof f.cover === 'boolean' && SHAPES.indexOf(f.shape) >= 0 && FITS.some(function (v) { return Math.abs(v - f.fit) < 1e-6; }) && typeof f.pad === 'number' && f.pad >= PAD[0] && f.pad <= PAD[1] && (f.blend === 'normal' || f.blend === 'multiply');
    }

    // Bề mặt thật rộng gấp mấy lần cao. Mặt bàn nhìn xiên trông dẹt hơn thật, nên suy ngược từ phối cảnh của bốn góc;
    // không suy được (nhìn thẳng) thì lấy độ dài trên ảnh. Quấn trụ thì cộng thêm phần cung bị khuất.
    function ratio(s) {
        var q = s.quad, flat = (len(sub(q[1], q[0])) + len(sub(q[2], q[3]))) / (len(sub(q[3], q[0])) + len(sub(q[2], q[1]))), k = flat;
        var d1 = sub(q[1], q[2]), d2 = sub(q[3], q[2]), d3 = [q[0][0] - q[1][0] + q[2][0] - q[3][0], q[0][1] - q[1][1] + q[2][1] - q[3][1]], den = d1[0] * d2[1] - d1[1] * d2[0];
        var a = (d3[0] * d2[1] - d3[1] * d2[0]) / den, b = (d1[0] * d3[1] - d1[1] * d3[0]) / den;
        var h1 = [q[1][0] - q[0][0] + a * q[1][0], q[1][1] - q[0][1] + a * q[1][1]], h2 = [q[3][0] - q[0][0] + b * q[3][0], q[3][1] - q[0][1] + b * q[3][1]], f2 = 0;
        if (Math.abs(a * b) > 1e-3) f2 = -(h1[0] * h2[0] + h1[1] * h2[1]) / (a * b);
        else if (Math.abs(a) + Math.abs(b) > 0.05) f2 = 1;                       // nhìn cân giữa: coi như ống kính thường
        if (f2 > 0.2 && f2 < 40) k = Math.sqrt(((h1[0] * h1[0] + h1[1] * h1[1]) / f2 + a * a) / ((h2[0] * h2[0] + h2[1] * h2[1]) / f2 + b * b));
        if (!(k > flat / 4 && k < flat * 4)) k = flat;
        function arc(w) { var x = w / 100 * Math.PI * 0.95 / 2; return x ? x / Math.sin(x) : 1; }
        return k * arc(s.wrap[0]) / arc(s.wrap[1]);
    }
    // Vùng khung trên tấm lưới (theo u, v từ 0 đến 1) và tỉ lệ của ruột khung
    function region(s) {
        var f = s.frame, W = ratio(s), H = 1, m = f.pad / 100 * Math.min(W, H), w = Math.max(W - 2 * m, 0.05 * W), h = Math.max(H - 2 * m, 0.05 * H);
        if (f.fit) { if (w / h > f.fit) w = h * f.fit; else h = w / f.fit; }
        return { u: (1 - w / W) / 2, v: (1 - h / H) / 2, w: w / W, h: h / H, ratio: w / h };
    }
    function place(s) { var at = M.surface(s), r = region(s), f = function (x, y) { return at(r.u + r.w * x, r.v + r.h * y); }; f.region = r; return f; }

    // Viền khung: các đoạn trơn [hàm t -> (x, y) trong ruột khung]
    function pieces(s, r) {
        var shape = s.frame.shape, out = [], i;
        if (shape === 'oval') { for (i = 0; i < 4; i++) out.push(quarter(0.5, 0.5, 0.5, 0.5, i)); return out; }
        function quarter(cx, cy, rx, ry, i) { return function (t) { var g = (i + t) * Math.PI / 2 - Math.PI; return [cx + rx * Math.cos(g), cy + ry * Math.sin(g)]; }; }
        function side(a, b) { return function (t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }; }
        var c = shape === 'round' ? 0.12 * Math.min(1, r.ratio) : 0, x = c / r.ratio, y = c;
        [[[x, 0], [1 - x, 0]], [[1, y], [1, 1 - y]], [[1 - x, 1], [x, 1]], [[0, 1 - y], [0, y]]].forEach(function (l, k) {
            if (c) out.push(quarter(k === 1 || k === 2 ? 1 - x : x, k > 1 ? 1 - y : y, x, y, k)); out.push(side(l[0], l[1]));
        });
        return out;
    }
    // Hai điểm điều khiển của đường bậc ba đi qua bốn mẫu cách đều
    function control(p) { return [[-5, 18, -9, 2], [2, -9, 18, -5]].map(function (k) { return [0, 1].map(function (i) { return (k[0] * p[0][i] + k[1] * p[1][i] + k[2] * p[2][i] + k[3] * p[3][i]) / 6; }); }); }
    // Đường viền kín cho Photoshop: mỗi điểm [x, y, tay vào, tay ra] theo px
    function outline(s, size) {
        var at = place(s), knots = [], CUT = 4;
        function px(p) { return [(p[0] + s.aspect / 2) * size, (p[1] + 0.5) * size]; }
        pieces(s, at.region).forEach(function (f) {
            for (var k = 0; k < CUT; k++) { var p = [0, 1, 2, 3].map(function (j) { var q = f((k + j / 3) / CUT); return px(at(q[0], q[1])); }), c = control(p); knots.push({ p: p[0], out: c[0], next: c[1] }); }
        });
        return knots.map(function (k, i) { var b = knots[(i + knots.length - 1) % knots.length].next; return [k.p[0], k.p[1], b[0], b[1], k.out[0], k.out[1]].map(function (v) { return Math.round(v * 100) / 100; }); });
    }
    // Lưới bẻ cong: n × n mảnh bậc ba, trả (3n + 1)² điểm theo px, từng hàng từ trên xuống
    function mesh(s, size, n) {
        n = n || PATCH; var at = place(s), N = 3 * n + 1, g = [], y, x, k;
        for (y = 0; y < N; y++) { g.push([]); for (x = 0; x < N; x++) { var p = at(x / (N - 1), y / (N - 1)); g[y].push([(p[0] + s.aspect / 2) * size, (p[1] + 0.5) * size]); } }
        function fix(get, set) { for (k = 0; k < n; k++) { var c = control([0, 1, 2, 3].map(function (j) { return get(3 * k + j); })); set(3 * k + 1, c[0]); set(3 * k + 2, c[1]); } }
        g.forEach(function (row) { fix(function (i) { return row[i]; }, function (i, v) { row[i] = v; }); });
        for (x = 0; x < N; x++) fix(function (i) { return g[i][x]; }, function (i, v) { g[i][x] = v; });
        return g;
    }
    // Cỡ ruột Smart Object: gấp đôi chỗ lớn nhất của khung trên ảnh, phóng ảnh lên sau vẫn nét
    function content(s, size) {
        var at = place(s), r = at.region.ratio, w = 0, h = 0, i, j, N = 12;
        for (j = 0; j <= N; j++) for (i = 0; i < N; i++) { w = Math.max(w, len(sub(at((i + 1) / N, j / N), at(i / N, j / N))) * N); h = Math.max(h, len(sub(at(j / N, (i + 1) / N), at(j / N, i / N))) * N); }
        w = Math.max(w, h * r) * size * 2; w = Math.max(200, Math.min(w, 6000, 6000 * r)); return { w: Math.round(w), h: Math.max(1, Math.round(w / r)) };
    }

    // Xem trước: trải ảnh lên bề mặt bằng các tam giác nhỏ. toPx đổi điểm trên ảnh sang điểm trên canvas.
    function draw(ctx, s, art, toPx, n) {
        var at = place(s), g = [], y, x, W = art.width, H = art.height;
        for (y = 0; y <= n; y++) { g.push([]); for (x = 0; x <= n; x++) g[y].push(toPx(at(x / n, y / n))); }
        function tri(a, b, c, ua, ub, uc) {
            var m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3], den = (ub[0] - ua[0]) * (uc[1] - ua[1]) - (uc[0] - ua[0]) * (ub[1] - ua[1]);
            function k(i) { return [((b[i] - a[i]) * (uc[1] - ua[1]) - (c[i] - a[i]) * (ub[1] - ua[1])) / den, ((c[i] - a[i]) * (ub[0] - ua[0]) - (b[i] - a[i]) * (uc[0] - ua[0])) / den]; }
            var X = k(0), Y = k(1);
            ctx.save(); ctx.beginPath();                                          // nới nửa px để không hở đường nối
            [a, b, c].forEach(function (p) { var d = sub(p, m), l = len(d) || 1; ctx.lineTo(p[0] + d[0] / l * 0.7, p[1] + d[1] / l * 0.7); });
            ctx.clip(); ctx.transform(X[0], Y[0], X[1], Y[1], a[0] - X[0] * ua[0] - X[1] * ua[1], a[1] - Y[0] * ua[0] - Y[1] * ua[1]); ctx.drawImage(art, 0, 0); ctx.restore();
        }
        for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
            var u0 = x / n * W, u1 = (x + 1) / n * W, v0 = y / n * H, v1 = (y + 1) / n * H, a = g[y][x], b = g[y][x + 1], c = g[y + 1][x + 1], d = g[y + 1][x];
            tri(a, b, c, [u0, v0], [u1, v0], [u1, v1]); tri(a, c, d, [u0, v0], [u1, v1], [u0, v1]);
        }
    }
    root.scctlmFotoBoxMockup = { PAD: PAD, NAMES: NAMES, create: create, valid: valid, ratio: ratio, region: region, outline: outline, mesh: mesh, content: content, place: place, draw: draw };
}(window));
