/*
 * Phối cảnh (Adaptive Wide Angle): bộ giải lưới phi tuyến thuần toán (không DOM, không Photoshop).
 * Dùng chung cho xem trước tương tác (WebGL/Canvas), xuất ảnh độ phân giải gốc (tiling) và kiểm thử tự động.
 *
 * Mô hình:
 *   - Toạ độ nguồn: UV chuẩn hoá [0..1] x [0..1].
 *   - Toạ độ tính toán đẳng hướng (isotropic): x = (u - 0.5) * aspect, y = v - 0.5 để góc và độ cong không méo theo tỉ lệ ảnh.
 *   - Lưới điều khiển (cols + 1) x (rows + 1) đỉnh:
 *       1) Tiền chiếu theo chế độ (panorama | perspective | fisheye | auto) + độ cong ống kính (curvature 0..100).
 *       2) Tối ưu năng lượng kết hợp:
 *          - Thẳng hàng & định hướng trên các điểm mẫu của từng đường ràng buộc (vertical / horizontal / arbitrary).
 *          - Làm mượt Laplacian + bảo toàn góc cục bộ (conformal / As-Rigid-As-Possible) giữ ảnh liền lạc, không rách lưới.
 *          - Neo nhẹ về vị trí tiền chiếu để ảnh không trôi khi chỉ có 1–2 đường.
 *       3) Áp tỉ lệ (scale 50..150%) quanh tâm và kiểm tra định thức Jacobian tránh gập tam giác.
 */
(function (root) {
    'use strict';

    var MODES = ['panorama', 'perspective', 'fisheye', 'auto'];
    var LINE_MODES = ['vertical', 'horizontal', 'arbitrary', 'unfixed'];
    var BORDER_ACTIONS = ['none', 'contentAware', 'genFillSelect', 'autoCrop'];
    var LINE_COLORS = {
        vertical: '#e859c9',
        horizontal: '#f0c419',
        arbitrary: '#4fd1c5',
        unfixed: '#9aa0a6'
    };
    var SCALE = { min: 50, max: 150, def: 100 };
    var CURVATURE = { min: 0, max: 100, def: 35 };
    var GRID_COLS = 24;
    var GRID_ROWS = 16;
    var LINE_SAMPLES = 11;
    var MAX_CONSTRAINTS = 48;
    var MAX_SIDE = 60000;
    var EPS = 1e-9;

    function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
    function finite(v) { return typeof v === 'number' && isFinite(v); }
    function copyPt(p) { return [p[0], p[1]]; }

    function normalizeMode(mode) {
        return MODES.indexOf(mode) !== -1 ? mode : 'panorama';
    }

    function normalizeLineMode(mode) {
        return LINE_MODES.indexOf(mode) !== -1 ? mode : 'arbitrary';
    }

    function normalizeBorderAction(action) {
        return BORDER_ACTIONS.indexOf(action) !== -1 ? action : 'none';
    }

    function resolveMode(mode, width, height) {
        var m = normalizeMode(mode);
        if (m !== 'auto') return m;
        var aspect = (width > 0 && height > 0) ? (width / height) : 1.5;
        return aspect >= 1.75 ? 'panorama' : 'perspective';
    }

    // ---------- chuyển đổi UV <-> đẳng hướng ----------
    function aspectOf(width, height) {
        return (width > 0 && height > 0) ? (width / height) : 1.5;
    }

    function uvToIso(u, v, aspect) {
        return [(u - 0.5) * aspect, v - 0.5];
    }

    function isoToUv(x, y, aspect) {
        return [x / aspect + 0.5, y + 0.5];
    }

    // ---------- tiền chiếu ống kính (Correction Mode + Curvature) ----------
    // Đầu vào (x, y) đẳng hướng; trả về (x', y') đã khử cong sơ bộ trước khi giải ràng buộc.
    function preprojectIso(x, y, mode, curvature, aspect) {
        var c = clamp(finite(curvature) ? curvature : CURVATURE.def, CURVATURE.min, CURVATURE.max) / 100;
        if (c < 1e-4) return [x, y];
        var halfDiag = Math.sqrt((aspect * 0.5) * (aspect * 0.5) + 0.25);
        var nx = x / halfDiag;
        var ny = y / halfDiag;
        var r = Math.sqrt(nx * nx + ny * ny);
        if (r < EPS) return [x, y];

        if (mode === 'panorama') {
            // Khử cong dạng trụ/Panini: giữ trục đứng ổn định, mở nhẹ độ võng ngang ở rìa trên/dưới
            var k = c * 0.52;
            var ax = Math.min(Math.abs(nx) * k, 1.15);
            var stretchY = 1 / Math.max(0.45, Math.cos(ax));
            var stretchX = ax > 1e-5 ? (Math.tan(ax) / ax) : 1;
            // Trộn nhẹ để góc không giãn quá đà
            var sx = 1 + (stretchX - 1) * 0.35;
            var sy = 1 + (stretchY - 1) * 0.72;
            return [x * sx, y * sy];
        }

        if (mode === 'fisheye') {
            // Khử cong mắt cá: r' = (tan(k*r) / (k*r)) * r (giới hạn góc tránh nổ biên)
            var kf = c * 1.05;
            var theta = Math.min(r * kf, 1.28);
            var scaleF = theta > 1e-5 ? (Math.tan(theta) / theta) : 1;
            // Chuẩn hoá nhẹ để phần giữa không phình quá lớn
            var normF = 1 / (1 + c * 0.22);
            return [x * scaleF * normF, y * scaleF * normF];
        }

        // 'perspective': khử méo thùng góc rộng (barrel -> rectilinear)
        var kp = c * 0.42;
        var scaleP = 1 + kp * r * r;
        var normP = 1 / (1 + kp * 0.18);
        return [x * scaleP * normP, y * scaleP * normP];
    }

    // ---------- đường cong ràng buộc (Quadratic Bezier đi qua mid tại t = 0.5) ----------
    // Trả về điểm tại tham số t trong [0..1] của đường cong đi qua p0 (t=0), mid (t=0.5), p1 (t=1).
    function evalConstraintCurve(p0, mid, p1, t) {
        var cx = 2 * mid[0] - 0.5 * (p0[0] + p1[0]);
        var cy = 2 * mid[1] - 0.5 * (p0[1] + p1[1]);
        var omt = 1 - t;
        return [
            omt * omt * p0[0] + 2 * omt * t * cx + t * t * p1[0],
            omt * omt * p0[1] + 2 * omt * t * cy + t * t * p1[1]
        ];
    }

    // Gợi ý điểm giữa cong tự nhiên khi người dùng kéo vẽ đường mới trên ảnh góc rộng
    function suggestMidpoint(p0, p1, mode, curvature, aspect) {
        var mx = (p0[0] + p1[0]) * 0.5;
        var my = (p0[1] + p1[1]) * 0.5;
        var c = clamp(finite(curvature) ? curvature : CURVATURE.def, 0, 100) / 100;
        if (c < 0.05) return [mx, my];
        // Tính độ võng ngược với tiền chiếu để đường ôm theo cạnh cong của ảnh gốc
        var resolved = resolveMode(mode, aspect, 1);
        var i0 = uvToIso(p0[0], p0[1], aspect);
        var i1 = uvToIso(p1[0], p1[1], aspect);
        var im = uvToIso(mx, my, aspect);
        var q0 = preprojectIso(i0[0], i0[1], resolved, curvature, aspect);
        var q1 = preprojectIso(i1[0], i1[1], resolved, curvature, aspect);
        var qm = preprojectIso(im[0], im[1], resolved, curvature, aspect);
        var chordM = [(q0[0] + q1[0]) * 0.5, (q0[1] + q1[1]) * 0.5];
        var sagIso = [chordM[0] - qm[0], chordM[1] - qm[1]];
        var out = isoToUv(im[0] + sagIso[0] * 0.85, im[1] + sagIso[1] * 0.85, aspect);
        return [clamp(out[0], 0, 1), clamp(out[1], 0, 1)];
    }

    function autoLineMode(p0, p1, aspect) {
        var dx = (p1[0] - p0[0]) * aspect;
        var dy = p1[1] - p0[1];
        var len = Math.sqrt(dx * dx + dy * dy);
        if (len < 1e-5) return 'arbitrary';
        var ang = Math.abs(Math.atan2(dy, dx)); // 0..pi
        var deg = ang * 180 / Math.PI;
        if (Math.abs(deg - 90) <= 18) return 'vertical';
        if (deg <= 18 || deg >= 162) return 'horizontal';
        return 'arbitrary';
    }

    // ---------- tạo trạng thái mặc định ----------
    function createState(width, height, opts) {
        var o = opts || {};
        var w = Math.max(1, Math.round(finite(width) ? width : 3000));
        var h = Math.max(1, Math.round(finite(height) ? height : 2000));
        return {
            width: w,
            height: h,
            mode: normalizeMode(o.mode),
            scale: clamp(finite(o.scale) ? o.scale : SCALE.def, SCALE.min, SCALE.max),
            curvature: clamp(finite(o.curvature) ? o.curvature : CURVATURE.def, CURVATURE.min, CURVATURE.max),
            constraints: Array.isArray(o.constraints) ? sanitizeConstraints(o.constraints) : []
        };
    }

    function sanitizeConstraints(list) {
        var out = [], i, c, p0, p1, mid;
        if (!Array.isArray(list)) return out;
        for (i = 0; i < list.length && out.length < MAX_CONSTRAINTS; i += 1) {
            c = list[i];
            if (!c || !Array.isArray(c.p0) || !Array.isArray(c.p1)) continue;
            if (!finite(c.p0[0]) || !finite(c.p0[1]) || !finite(c.p1[0]) || !finite(c.p1[1])) continue;
            p0 = [clamp(c.p0[0], 0, 1), clamp(c.p0[1], 0, 1)];
            p1 = [clamp(c.p1[0], 0, 1), clamp(c.p1[1], 0, 1)];
            if (Array.isArray(c.mid) && finite(c.mid[0]) && finite(c.mid[1])) {
                mid = [clamp(c.mid[0], -0.25, 1.25), clamp(c.mid[1], -0.25, 1.25)];
            } else {
                mid = [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5];
            }
            out.push({
                id: typeof c.id === 'string' && c.id ? c.id : ('c_' + (i + 1)),
                p0: p0,
                p1: p1,
                mid: mid,
                mode: normalizeLineMode(c.mode),
                angle: finite(c.angle) ? c.angle : null
            });
        }
        return out;
    }

    // ---------- giải lưới phi tuyến Adaptive Wide Angle ----------
    // Trả về đối tượng mesh:
    //   { cols, rows, width, height, aspect, srcU, srcV, dstU, dstV, dstX, dstY, scale, mode, resolvedMode }
    function solveMesh(state, opts) {
        var o = opts || {};
        var cols = Math.max(4, Math.min(48, Math.round(o.cols || GRID_COLS)));
        var rows = Math.max(4, Math.min(48, Math.round(o.rows || GRID_ROWS)));
        var nx = cols + 1;
        var ny = rows + 1;
        var N = nx * ny;
        var width = Math.max(1, state.width || 1000);
        var height = Math.max(1, state.height || 1000);
        var aspect = aspectOf(width, height);
        var resolvedMode = resolveMode(state.mode, width, height);
        var curvature = clamp(finite(state.curvature) ? state.curvature : CURVATURE.def, CURVATURE.min, CURVATURE.max);
        var scaleFactor = clamp(finite(state.scale) ? state.scale : SCALE.def, SCALE.min, SCALE.max) / 100;

        var srcU = new Float64Array(N);
        var srcV = new Float64Array(N);
        var baseX = new Float64Array(N);
        var baseY = new Float64Array(N);
        var posX = new Float64Array(N);
        var posY = new Float64Array(N);

        var r, c, idx, u, v, iso, pre;
        for (r = 0; r < ny; r += 1) {
            v = r / rows;
            for (c = 0; c < nx; c += 1) {
                u = c / cols;
                idx = r * nx + c;
                srcU[idx] = u;
                srcV[idx] = v;
                iso = uvToIso(u, v, aspect);
                pre = preprojectIso(iso[0], iso[1], resolvedMode, curvature, aspect);
                baseX[idx] = pre[0];
                baseY[idx] = pre[1];
                posX[idx] = pre[0];
                posY[idx] = pre[1];
            }
        }

        // Chuẩn bị mẫu cho từng đường ràng buộc đang hoạt động (bỏ unfixed và đường quá ngắn)
        var rawConstraints = sanitizeConstraints(state.constraints);
        var activeLines = [];
        var li, line, s, t, uv, gx, gy, ci, ri, fu, fv, i00, i10, i01, i11, w00, w10, w01, w11;
        var samples, sx0, sy0, sx1, sy1, dx, dy, segLen, angle, dirX, dirY, nrmX, nrmY;

        for (li = 0; li < rawConstraints.length; li += 1) {
            line = rawConstraints[li];
            if (line.mode === 'unfixed') continue;
            samples = [];
            for (s = 0; s < LINE_SAMPLES; s += 1) {
                t = s / (LINE_SAMPLES - 1);
                uv = evalConstraintCurve(line.p0, line.mid, line.p1, t);
                gx = clamp(uv[0], 0, 1) * cols;
                gy = clamp(uv[1], 0, 1) * rows;
                ci = Math.min(cols - 1, Math.floor(gx));
                ri = Math.min(rows - 1, Math.floor(gy));
                fu = gx - ci;
                fv = gy - ri;
                i00 = ri * nx + ci;
                i10 = i00 + 1;
                i01 = i00 + nx;
                i11 = i01 + 1;
                w00 = (1 - fu) * (1 - fv);
                w10 = fu * (1 - fv);
                w01 = (1 - fu) * fv;
                w11 = fu * fv;
                samples.push({
                    idx: [i00, i10, i01, i11],
                    w: [w00, w10, w01, w11],
                    w2: w00 * w00 + w10 * w10 + w01 * w01 + w11 * w11
                });
            }
            // Kiểm tra độ dài thực trên lưới tiền chiếu
            sx0 = evalSample(samples[0], baseX);
            sy0 = evalSample(samples[0], baseY);
            sx1 = evalSample(samples[samples.length - 1], baseX);
            sy1 = evalSample(samples[samples.length - 1], baseY);
            dx = sx1 - sx0;
            dy = sy1 - sy0;
            segLen = Math.sqrt(dx * dx + dy * dy);
            if (segLen < 1e-4) continue;

            if (line.mode === 'vertical') {
                angle = Math.PI * 0.5;
            } else if (line.mode === 'horizontal') {
                angle = 0;
            } else if (finite(line.angle)) {
                angle = line.angle;
            } else {
                angle = Math.atan2(dy, dx);
            }
            dirX = Math.cos(angle);
            dirY = Math.sin(angle);
            nrmX = -dirY;
            nrmY = dirX;
            activeLines.push({
                id: line.id,
                mode: line.mode,
                hasExplicitAngle: finite(line.angle),
                angle: angle,
                dirX: dirX,
                dirY: dirY,
                nrmX: nrmX,
                nrmY: nrmY,
                samples: samples
            });
        }

        if (activeLines.length > 0) {
            // Tính trước sai phân Laplacian mục tiêu từ lưới tiền chiếu (differential coordinates)
            var lapX = new Float64Array(N);
            var lapY = new Float64Array(N);
            for (r = 0; r < ny; r += 1) {
                for (c = 0; c < nx; c += 1) {
                    idx = r * nx + c;
                    var cnt = 0, sumX = 0, sumY = 0;
                    if (c > 0) { sumX += baseX[idx - 1]; sumY += baseY[idx - 1]; cnt += 1; }
                    if (c < cols) { sumX += baseX[idx + 1]; sumY += baseY[idx + 1]; cnt += 1; }
                    if (r > 0) { sumX += baseX[idx - nx]; sumY += baseY[idx - nx]; cnt += 1; }
                    if (r < rows) { sumX += baseX[idx + nx]; sumY += baseY[idx + nx]; cnt += 1; }
                    lapX[idx] = baseX[idx] - sumX / cnt;
                    lapY[idx] = baseY[idx] - sumY / cnt;
                }
            }

            // Vòng lặp tối ưu kết hợp chiếu ràng buộc thẳng + thư giãn Laplacian/Conformal
            // Tách thành: (1) chiếu từng mẫu ràng buộc lên đường thẳng mục tiêu, tích luỹ lực về 4 đỉnh ô;
            //             (2) cập nhật trơn lưới với Laplacian + conformal + neo nhẹ.
            var iterations = o.iterations || 90;
            var wSmooth = 1.0;
            var wAnchor = 0.015;
            var wConformal = 0.25;
            var lineGain = 0.85;
            var accX = new Float64Array(N);
            var accY = new Float64Array(N);
            var accW = new Float64Array(N);
            var stepX = aspect / cols;
            var stepY = 1 / rows;
            var ratioXY = stepY / stepX;

            var iter, al, meanProj, k, sm, px, py, err, corr, j, vi, wj, denom;
            for (iter = 0; iter < iterations; iter += 1) {
                // 1) Áp năng lượng thẳng hàng cho từng đường ràng buộc
                for (k = 0; k < N; k += 1) { accX[k] = 0; accY[k] = 0; accW[k] = 0; }

                for (li = 0; li < activeLines.length; li += 1) {
                    al = activeLines[li];
                    // Nếu là arbitrary không khoá góc tay, cập nhật góc nhẹ ở nửa đầu vòng lặp để tự khớp hướng tự nhiên
                    if (al.mode === 'arbitrary' && !al.hasExplicitAngle && iter < 20 && iter % 5 === 0) {
                        var sFirst = al.samples[0], sLast = al.samples[al.samples.length - 1];
                        var adx = evalSample(sLast, posX) - evalSample(sFirst, posX);
                        var ady = evalSample(sLast, posY) - evalSample(sFirst, posY);
                        var alen = Math.sqrt(adx * adx + ady * ady);
                        if (alen > 1e-4) {
                            al.dirX = adx / alen;
                            al.dirY = ady / alen;
                            al.nrmX = -al.dirY;
                            al.nrmY = al.dirX;
                        }
                    }

                    meanProj = 0;
                    for (s = 0; s < al.samples.length; s += 1) {
                        sm = al.samples[s];
                        px = evalSample(sm, posX);
                        py = evalSample(sm, posY);
                        meanProj += px * al.nrmX + py * al.nrmY;
                    }
                    meanProj /= al.samples.length;

                    for (s = 0; s < al.samples.length; s += 1) {
                        sm = al.samples[s];
                        px = evalSample(sm, posX);
                        py = evalSample(sm, posY);
                        err = (px * al.nrmX + py * al.nrmY) - meanProj;
                        corr = -err / Math.max(sm.w2, 1e-6);
                        for (j = 0; j < 4; j += 1) {
                            vi = sm.idx[j];
                            wj = sm.w[j];
                            accX[vi] += wj * corr * al.nrmX;
                            accY[vi] += wj * corr * al.nrmY;
                            accW[vi] += wj;
                        }
                    }
                }

                for (k = 0; k < N; k += 1) {
                    if (accW[k] > 1e-6) {
                        // Chia đều khi nhiều đường cắt gần cùng đỉnh, nhân hệ số hội tụ
                        var scaleCorr = lineGain / Math.max(1, accW[k]);
                        posX[k] += accX[k] * scaleCorr;
                        posY[k] += accY[k] * scaleCorr;
                    }
                }

                // 2) Thư giãn trơn (Laplacian + Conformal cục bộ + neo nhẹ về base)
                // Bỏ qua hoặc giảm mạnh làm mượt ngay tại các đỉnh đang gánh ràng buộc mạnh ở vài vòng cuối để giữ độ thẳng tuyệt đối
                var relaxBlend = iter >= iterations - 12 ? 0.18 : 1.0;
                for (r = 0; r < ny; r += 1) {
                    for (c = 0; c < nx; c += 1) {
                        idx = r * nx + c;
                        var nCnt = 0, nSumX = 0, nSumY = 0;
                        if (c > 0) { nSumX += posX[idx - 1]; nSumY += posY[idx - 1]; nCnt += 1; }
                        if (c < cols) { nSumX += posX[idx + 1]; nSumY += posY[idx + 1]; nCnt += 1; }
                        if (r > 0) { nSumX += posX[idx - nx]; nSumY += posY[idx - nx]; nCnt += 1; }
                        if (r < rows) { nSumX += posX[idx + nx]; nSumY += posY[idx + nx]; nCnt += 1; }

                        var targetX = nSumX / nCnt + lapX[idx];
                        var targetY = nSumY / nCnt + lapY[idx];

                        var ws = wSmooth * relaxBlend * (accW[idx] > 1e-4 ? 0.35 : 1.0);
                        var wa = wAnchor * (accW[idx] > 1e-4 ? 0.1 : 1.0);
                        denom = ws + wa + (1 - relaxBlend);
                        var nextX = (ws * targetX + wa * baseX[idx] + (1 - relaxBlend) * posX[idx]) / denom;
                        var nextY = (ws * targetY + wa * baseY[idx] + (1 - relaxBlend) * posY[idx]) / denom;
                        // Thư giãn có kiểm soát
                        posX[idx] = posX[idx] + (nextX - posX[idx]) * 0.65;
                        posY[idx] = posY[idx] + (nextY - posY[idx]) * 0.65;
                    }
                }
            }

            // Vòng chốt cuối: ép thẳng tuyệt đối các đường ràng buộc đồng thời cho các đỉnh lân cận không bị ràng buộc trượt theo để tránh gập ô
            for (iter = 0; iter < 20; iter += 1) {
                for (k = 0; k < N; k += 1) { accX[k] = 0; accY[k] = 0; accW[k] = 0; }
                for (li = 0; li < activeLines.length; li += 1) {
                    al = activeLines[li];
                    meanProj = 0;
                    for (s = 0; s < al.samples.length; s += 1) {
                        sm = al.samples[s];
                        meanProj += evalSample(sm, posX) * al.nrmX + evalSample(sm, posY) * al.nrmY;
                    }
                    meanProj /= al.samples.length;
                    for (s = 0; s < al.samples.length; s += 1) {
                        sm = al.samples[s];
                        err = (evalSample(sm, posX) * al.nrmX + evalSample(sm, posY) * al.nrmY) - meanProj;
                        corr = -err / Math.max(sm.w2, 1e-6);
                        for (j = 0; j < 4; j += 1) {
                            vi = sm.idx[j];
                            wj = sm.w[j];
                            accX[vi] += wj * corr * al.nrmX;
                            accY[vi] += wj * corr * al.nrmY;
                            accW[vi] += wj;
                        }
                    }
                }
                for (k = 0; k < N; k += 1) {
                    if (accW[k] > 1e-6) {
                        var sc = 0.85 / Math.max(1, accW[k]);
                        posX[k] += accX[k] * sc;
                        posY[k] += accY[k] * sc;
                    }
                }
                // Cho đỉnh tự do lân cận trượt theo nhẹ để không sinh tam giác gập sát đường ràng buộc
                for (r = 0; r < ny; r += 1) {
                    for (c = 0; c < nx; c += 1) {
                        idx = r * nx + c;
                        if (accW[idx] > 1e-6) continue;
                        var fCnt = 0, fSumX = 0, fSumY = 0;
                        if (c > 0) { fSumX += posX[idx - 1]; fSumY += posY[idx - 1]; fCnt += 1; }
                        if (c < cols) { fSumX += posX[idx + 1]; fSumY += posY[idx + 1]; fCnt += 1; }
                        if (r > 0) { fSumX += posX[idx - nx]; fSumY += posY[idx - nx]; fCnt += 1; }
                        if (r < rows) { fSumX += posX[idx + nx]; fSumY += posY[idx + nx]; fCnt += 1; }
                        posX[idx] = posX[idx] * 0.5 + (fSumX / fCnt + lapX[idx]) * 0.5;
                        posY[idx] = posY[idx] * 0.5 + (fSumY / fCnt + lapY[idx]) * 0.5;
                    }
                }
            }

            // Chống gập lưới cục bộ nếu ràng buộc cắt nhau mạnh
            preventFoldOver(posX, posY, nx, ny, 24);
        }

        // Căn tâm nhẹ để ảnh không bị lệch khỏi khung rồi áp tỉ lệ scale
        var centerIdx = Math.floor(rows * 0.5) * nx + Math.floor(cols * 0.5);
        var shiftX = (posX[centerIdx] - baseX[centerIdx]) * 0.35;
        var shiftY = (posY[centerIdx] - baseY[centerIdx]) * 0.35;

        var dstU = new Float64Array(N);
        var dstV = new Float64Array(N);
        var dstX = new Float64Array(N);
        var dstY = new Float64Array(N);
        for (idx = 0; idx < N; idx += 1) {
            var fx = (posX[idx] - shiftX) * scaleFactor;
            var fy = (posY[idx] - shiftY) * scaleFactor;
            if (!finite(fx) || !finite(fy)) {
                fx = baseX[idx] * scaleFactor;
                fy = baseY[idx] * scaleFactor;
            }
            dstX[idx] = fx;
            dstY[idx] = fy;
            var outUv = isoToUv(fx, fy, aspect);
            dstU[idx] = outUv[0];
            dstV[idx] = outUv[1];
        }

        return {
            cols: cols,
            rows: rows,
            nx: nx,
            ny: ny,
            width: width,
            height: height,
            aspect: aspect,
            mode: normalizeMode(state.mode),
            resolvedMode: resolvedMode,
            curvature: curvature,
            scale: clamp(finite(state.scale) ? state.scale : SCALE.def, SCALE.min, SCALE.max),
            srcU: srcU,
            srcV: srcV,
            dstU: dstU,
            dstV: dstV,
            dstX: dstX,
            dstY: dstY
        };
    }

    function evalSample(sample, arr) {
        return sample.w[0] * arr[sample.idx[0]] +
            sample.w[1] * arr[sample.idx[1]] +
            sample.w[2] * arr[sample.idx[2]] +
            sample.w[3] * arr[sample.idx[3]];
    }

    function triArea2(x0, y0, x1, y1, x2, y2) {
        return (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
    }

    // Nếu có tam giác bị lật diện tích âm, thư giãn Laplacian quanh ô đó để gỡ gập lưới (Tutte untangling)
    function preventFoldOver(posX, posY, nx, ny, passes) {
        var p, r, c, i00, i10, i01, i11, a1, a2, hasFlip, k, id, rc, cc, cnt, sx, sy;
        for (p = 0; p < passes; p += 1) {
            hasFlip = false;
            for (r = 0; r < ny - 1; r += 1) {
                for (c = 0; c < nx - 1; c += 1) {
                    i00 = r * nx + c;
                    i10 = i00 + 1;
                    i01 = i00 + nx;
                    i11 = i01 + 1;
                    a1 = triArea2(posX[i00], posY[i00], posX[i10], posY[i10], posX[i11], posY[i11]);
                    a2 = triArea2(posX[i00], posY[i00], posX[i11], posY[i11], posX[i01], posY[i01]);
                    if (a1 <= 1e-7 || a2 <= 1e-7) {
                        hasFlip = true;
                        var ids = [i00, i10, i01, i11];
                        for (k = 0; k < 4; k += 1) {
                            id = ids[k];
                            rc = Math.floor(id / nx);
                            cc = id - rc * nx;
                            cnt = 0; sx = 0; sy = 0;
                            if (cc > 0) { sx += posX[id - 1]; sy += posY[id - 1]; cnt += 1; }
                            if (cc < nx - 1) { sx += posX[id + 1]; sy += posY[id + 1]; cnt += 1; }
                            if (rc > 0) { sx += posX[id - nx]; sy += posY[id - nx]; cnt += 1; }
                            if (rc < ny - 1) { sx += posX[id + nx]; sy += posY[id + nx]; cnt += 1; }
                            if (cnt > 0) {
                                posX[id] = posX[id] * 0.45 + (sx / cnt) * 0.55;
                                posY[id] = posY[id] * 0.45 + (sy / cnt) * 0.55;
                            }
                        }
                    }
                }
            }
            if (!hasFlip) break;
        }
    }

    // ---------- ánh xạ thuận F(u, v) -> [u', v'] và nghịch F^-1(u', v') -> [u, v] | null ----------
    function mapForward(mesh, u, v) {
        var gx = clamp(u, 0, 1) * mesh.cols;
        var gy = clamp(v, 0, 1) * mesh.rows;
        var ci = Math.min(mesh.cols - 1, Math.floor(gx));
        var ri = Math.min(mesh.rows - 1, Math.floor(gy));
        var fu = gx - ci;
        var fv = gy - ri;
        var i00 = ri * mesh.nx + ci;
        var i10 = i00 + 1;
        var i01 = i00 + mesh.nx;
        var i11 = i01 + 1;
        var w00 = (1 - fu) * (1 - fv);
        var w10 = fu * (1 - fv);
        var w01 = (1 - fu) * fv;
        var w11 = fu * fv;
        return [
            w00 * mesh.dstU[i00] + w10 * mesh.dstU[i10] + w01 * mesh.dstU[i01] + w11 * mesh.dstU[i11],
            w00 * mesh.dstV[i00] + w10 * mesh.dstV[i10] + w01 * mesh.dstV[i01] + w11 * mesh.dstV[i11]
        ];
    }

    function barycentric(px, py, x0, y0, x1, y1, x2, y2) {
        var v0x = x1 - x0, v0y = y1 - y0;
        var v1x = x2 - x0, v1y = y2 - y0;
        var v2x = px - x0, v2y = py - y0;
        var den = v0x * v1y - v1x * v0y;
        if (Math.abs(den) < 1e-12) return null;
        var inv = 1 / den;
        var b1 = (v2x * v1y - v1x * v2y) * inv;
        var b2 = (v0x * v2y - v2x * v0y) * inv;
        var b0 = 1 - b1 - b2;
        if (b0 >= -1e-5 && b1 >= -1e-5 && b2 >= -1e-5) return [b0, b1, b2];
        return null;
    }

    function mapInverse(mesh, du, dv) {
        var r, c, i00, i10, i01, i11, minU, maxU, minV, maxV, b;
        var dU = mesh.dstU, dV = mesh.dstV, sU = mesh.srcU, sV = mesh.srcV, nx = mesh.nx;
        for (r = 0; r < mesh.rows; r += 1) {
            for (c = 0; c < mesh.cols; c += 1) {
                i00 = r * nx + c;
                i10 = i00 + 1;
                i01 = i00 + nx;
                i11 = i01 + 1;
                minU = Math.min(dU[i00], dU[i10], dU[i01], dU[i11]);
                maxU = Math.max(dU[i00], dU[i10], dU[i01], dU[i11]);
                if (du < minU - 1e-5 || du > maxU + 1e-5) continue;
                minV = Math.min(dV[i00], dV[i10], dV[i01], dV[i11]);
                maxV = Math.max(dV[i00], dV[i10], dV[i01], dV[i11]);
                if (dv < minV - 1e-5 || dv > maxV + 1e-5) continue;

                b = barycentric(du, dv, dU[i00], dV[i00], dU[i10], dV[i10], dU[i11], dV[i11]);
                if (b) {
                    return [
                        clamp(b[0] * sU[i00] + b[1] * sU[i10] + b[2] * sU[i11], 0, 1),
                        clamp(b[0] * sV[i00] + b[1] * sV[i10] + b[2] * sV[i11], 0, 1)
                    ];
                }
                b = barycentric(du, dv, dU[i00], dV[i00], dU[i11], dV[i11], dU[i01], dV[i01]);
                if (b) {
                    return [
                        clamp(b[0] * sU[i00] + b[1] * sU[i11] + b[2] * sU[i01], 0, 1),
                        clamp(b[0] * sV[i00] + b[1] * sV[i11] + b[2] * sV[i01], 0, 1)
                    ];
                }
            }
        }
        return null;
    }

    // ---------- hình chữ nhật nội tiếp lớn nhất không dính viền trong suốt (Auto-Crop nội tiếp) ----------
    // Trả về { left, top, right, bottom } tính bằng pixel trong [0..width, 0..height].
    function computeInscribedCrop(mesh) {
        var gridW = 64, gridH = 48;
        var solid = new Uint8Array(gridW * gridH);
        var y, x, u, v;
        for (y = 0; y < gridH; y += 1) {
            v = (y + 0.5) / gridH;
            for (x = 0; x < gridW; x += 1) {
                u = (x + 0.5) / gridW;
                if (mapInverse(mesh, u, v) !== null) solid[y * gridW + x] = 1;
            }
        }
        // Thuật toán hình chữ nhật đặc lớn nhất trên ma trận nhị phân (histogram stack O(W*H))
        var heights = new Int32Array(gridW);
        var bestArea = 0, best = [0, 0, gridW, gridH];
        var stack, top, h, w, leftIdx, area;
        for (y = 0; y < gridH; y += 1) {
            for (x = 0; x < gridW; x += 1) {
                heights[x] = solid[y * gridW + x] ? heights[x] + 1 : 0;
            }
            stack = [];
            for (x = 0; x <= gridW; x += 1) {
                h = x < gridW ? heights[x] : 0;
                while (stack.length > 0 && heights[stack[stack.length - 1]] > h) {
                    top = heights[stack.pop()];
                    leftIdx = stack.length > 0 ? stack[stack.length - 1] + 1 : 0;
                    w = x - leftIdx;
                    area = w * top;
                    if (area > bestArea) {
                        bestArea = area;
                        best = [leftIdx, y - top + 1, x, y + 1];
                    }
                }
                stack.push(x);
            }
        }
        if (bestArea < 4) {
            return { left: 0, top: 0, right: mesh.width, bottom: mesh.height };
        }
        // Co nhẹ 1 ô ở biên khi mép bị cắt để đảm bảo sạch viền trong suốt
        var padX = best[0] > 0 ? 1 : 0;
        var padR = best[2] < gridW ? 1 : 0;
        var padY = best[1] > 0 ? 1 : 0;
        var padB = best[3] < gridH ? 1 : 0;
        var l = Math.min(best[0] + padX, best[2] - 1);
        var t = Math.min(best[1] + padY, best[3] - 1);
        var r = Math.max(l + 1, best[2] - padR);
        var b = Math.max(t + 1, best[3] - padB);
        return {
            left: Math.max(0, Math.round((l / gridW) * mesh.width)),
            top: Math.max(0, Math.round((t / gridH) * mesh.height)),
            right: Math.min(mesh.width, Math.round((r / gridW) * mesh.width)),
            bottom: Math.min(mesh.height, Math.round((b / gridH) * mesh.height))
        };
    }

    // ---------- kiểm tra gói dữ liệu gửi sang Photoshop (CEP / UXP) ----------
    function validApplySpec(spec) {
        if (!spec || typeof spec !== 'object') return false;
        if (spec.action === 'border') {
            return BORDER_ACTIONS.indexOf(spec.borderAction) !== -1 && spec.borderAction !== 'none';
        }
        if (spec.v !== 2) return false;
        if (!Number.isInteger(spec.width) || !Number.isInteger(spec.height)) return false;
        if (spec.width < 1 || spec.height < 1 || spec.width > MAX_SIDE || spec.height > MAX_SIDE) return false;
        if (typeof spec.filePath !== 'string' || (!spec.filePath && typeof spec.pngBase64 !== 'string')) return false;
        if (spec.docId !== undefined && !Number.isInteger(spec.docId)) return false;
        if (spec.layerId !== undefined && !(Number.isInteger(spec.layerId) && spec.layerId > 0)) return false;
        if (spec.borderAction !== undefined && BORDER_ACTIONS.indexOf(spec.borderAction) === -1) return false;
        if (spec.crop && (
            !finite(spec.crop.left) || !finite(spec.crop.top) ||
            !finite(spec.crop.right) || !finite(spec.crop.bottom) ||
            spec.crop.right <= spec.crop.left || spec.crop.bottom <= spec.crop.top
        )) return false;
        return true;
    }

    var api = {
        MODES: MODES,
        LINE_MODES: LINE_MODES,
        BORDER_ACTIONS: BORDER_ACTIONS,
        LINE_COLORS: LINE_COLORS,
        SCALE: SCALE,
        CURVATURE: CURVATURE,
        GRID_COLS: GRID_COLS,
        GRID_ROWS: GRID_ROWS,
        createState: createState,
        sanitizeConstraints: sanitizeConstraints,
        resolveMode: resolveMode,
        evalConstraintCurve: evalConstraintCurve,
        suggestMidpoint: suggestMidpoint,
        autoLineMode: autoLineMode,
        solveMesh: solveMesh,
        mapForward: mapForward,
        mapInverse: mapInverse,
        computeInscribedCrop: computeInscribedCrop,
        spec: { test: validApplySpec }
    };

    root.scctlmFotoPerspective = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
}(typeof window !== 'undefined' ? window : this));
