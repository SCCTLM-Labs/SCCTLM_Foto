/*
 * Phối cảnh (Adaptive Wide Angle): xem trước tương tác trên Canvas/WebGL, kính lúp chi tiết (Detail Loupe),
 * vẽ/kéo/xoay đường ràng buộc, hiển thị lưới biến dạng (Show Mesh) và kết xuất ảnh độ phân giải gốc (tiling).
 */
(function () {
    'use strict';

    var PAD = 0.06;
    var HIT_HANDLE = 11;
    var HIT_LINE = 8;
    var ROT_RADIUS = 24;
    var LOUPE_ZOOM = 4;

    // ---------- WebGL mesh warp renderer (tái dùng cho preview và xuất độ phân giải gốc) ----------
    var VS_SRC =
        'attribute vec2 a_dst;\n' +
        'attribute vec2 a_src;\n' +
        'uniform vec4 u_tile;\n' + // (u0, v0, uSpan, vSpan) trong [0..1]
        'varying vec2 v_uv;\n' +
        'void main() {\n' +
        '  vec2 t = (a_dst - u_tile.xy) / u_tile.zw;\n' +
        '  gl_Position = vec4(t.x * 2.0 - 1.0, 1.0 - t.y * 2.0, 0.0, 1.0);\n' +
        '  v_uv = a_src;\n' +
        '}\n';

    var FS_SRC =
        'precision highp float;\n' +
        'uniform sampler2D u_tex;\n' +
        'varying vec2 v_uv;\n' +
        'void main() {\n' +
        '  if (v_uv.x < 0.0 || v_uv.x > 1.0 || v_uv.y < 0.0 || v_uv.y > 1.0) discard;\n' +
        '  gl_FragColor = texture2D(u_tex, v_uv);\n' +
        '}\n';

    function compileShader(gl, type, src) {
        var sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
            gl.deleteShader(sh);
            return null;
        }
        return sh;
    }

    function createGlRenderer() {
        var canvas = document.createElement('canvas');
        var gl = null;
        try {
            gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: true }) ||
                 canvas.getContext('experimental-webgl', { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
        } catch (e) { gl = null; }
        if (!gl) return null;

        var vs = compileShader(gl, gl.VERTEX_SHADER, VS_SRC);
        var fs = compileShader(gl, gl.FRAGMENT_SHADER, FS_SRC);
        if (!vs || !fs) return null;
        var prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;

        var aDst = gl.getAttribLocation(prog, 'a_dst');
        var aSrc = gl.getAttribLocation(prog, 'a_src');
        var uTile = gl.getUniformLocation(prog, 'u_tile');
        var uTex = gl.getUniformLocation(prog, 'u_tex');
        var vboDst = gl.createBuffer();
        var vboSrc = gl.createBuffer();
        var ibo = gl.createBuffer();
        var tex = gl.createTexture();
        var maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
        var cachedImage = null;
        var cachedGrid = '';
        var indexCount = 0;

        function uploadTexture(image) {
            if (cachedImage === image) return;
            cachedImage = image;
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        }

        function uploadMesh(mesh) {
            var N = mesh.nx * mesh.ny;
            var dst = new Float32Array(N * 2);
            var i;
            for (i = 0; i < N; i += 1) {
                dst[i * 2] = mesh.dstU[i];
                dst[i * 2 + 1] = mesh.dstV[i];
            }
            gl.bindBuffer(gl.ARRAY_BUFFER, vboDst);
            gl.bufferData(gl.ARRAY_BUFFER, dst, gl.DYNAMIC_DRAW);

            var key = mesh.cols + 'x' + mesh.rows;
            if (cachedGrid !== key) {
                cachedGrid = key;
                var src = new Float32Array(N * 2);
                for (i = 0; i < N; i += 1) {
                    src[i * 2] = mesh.srcU[i];
                    src[i * 2 + 1] = mesh.srcV[i];
                }
                gl.bindBuffer(gl.ARRAY_BUFFER, vboSrc);
                gl.bufferData(gl.ARRAY_BUFFER, src, gl.STATIC_DRAW);

                var indices = new Uint16Array(mesh.cols * mesh.rows * 6);
                var ptr = 0, r, c, i00, i10, i01, i11;
                for (r = 0; r < mesh.rows; r += 1) {
                    for (c = 0; c < mesh.cols; c += 1) {
                        i00 = r * mesh.nx + c;
                        i10 = i00 + 1;
                        i01 = i00 + mesh.nx;
                        i11 = i01 + 1;
                        indices[ptr++] = i00; indices[ptr++] = i10; indices[ptr++] = i11;
                        indices[ptr++] = i00; indices[ptr++] = i11; indices[ptr++] = i01;
                    }
                }
                indexCount = indices.length;
                gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
                gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
            }
        }

        function renderTile(image, mesh, tileW, tileH, u0, v0, uSpan, vSpan) {
            if (canvas.width !== tileW || canvas.height !== tileH) {
                canvas.width = tileW;
                canvas.height = tileH;
            }
            uploadTexture(image);
            uploadMesh(mesh);
            gl.viewport(0, 0, tileW, tileH);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.useProgram(prog);
            gl.uniform4f(uTile, u0, v0, uSpan, vSpan);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.uniform1i(uTex, 0);

            gl.bindBuffer(gl.ARRAY_BUFFER, vboDst);
            gl.enableVertexAttribArray(aDst);
            gl.vertexAttribPointer(aDst, 2, gl.FLOAT, false, 0, 0);

            gl.bindBuffer(gl.ARRAY_BUFFER, vboSrc);
            gl.enableVertexAttribArray(aSrc);
            gl.vertexAttribPointer(aSrc, 2, gl.FLOAT, false, 0, 0);

            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
            gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0);
            return canvas;
        }

        function invalidateImage() { cachedImage = null; }

        return { renderTile: renderTile, maxTex: maxTex, invalidateImage: invalidateImage };
    }

    // ---------- 2D Canvas triangle-warp dự phòng khi WebGL không khả dụng ----------
    function drawTexturedTriangle2D(ctx, img, sx0, sy0, sx1, sy1, sx2, sy2, dx0, dy0, dx1, dy1, dx2, dy2) {
        var den = sx0 * (sy1 - sy2) + sx1 * (sy2 - sy0) + sx2 * (sy0 - sy1);
        if (Math.abs(den) < 1e-6) return;
        var a = (dx0 * (sy1 - sy2) + dx1 * (sy2 - sy0) + dx2 * (sy0 - sy1)) / den;
        var b = (dy0 * (sy1 - sy2) + dy1 * (sy2 - sy0) + dy2 * (sy0 - sy1)) / den;
        var c = (dx0 * (sx2 - sx1) + dx1 * (sx0 - sx2) + dx2 * (sx1 - sx0)) / den;
        var d = (dy0 * (sx2 - sx1) + dy1 * (sx0 - sx2) + dy2 * (sx1 - sx0)) / den;
        var e = (dx0 * (sx1 * sy2 - sx2 * sy1) + dx1 * (sx2 * sy0 - sx0 * sy2) + dx2 * (sx0 * sy1 - sx1 * sy0)) / den;
        var f = (dy0 * (sx1 * sy2 - sx2 * sy1) + dy1 * (sx2 * sy0 - sx0 * sy2) + dy2 * (sx0 * sy1 - sx1 * sy0)) / den;

        // Nới nhẹ 0.35px quanh trọng tâm để khử khe hở siêu mảnh giữa 2 tam giác kề nhau
        var cx = (dx0 + dx1 + dx2) / 3, cy = (dy0 + dy1 + dy2) / 3;
        function pad(x, y) {
            var vx = x - cx, vy = y - cy, l = Math.sqrt(vx * vx + vy * vy) || 1;
            return [x + vx / l * 0.35, y + vy / l * 0.35];
        }
        var p0 = pad(dx0, dy0), p1 = pad(dx1, dy1), p2 = pad(dx2, dy2);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(p0[0], p0[1]);
        ctx.lineTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.closePath();
        ctx.clip();
        ctx.transform(a, b, c, d, e, f);
        ctx.drawImage(img, 0, 0);
        ctx.restore();
    }

    function renderWarp2D(ctx, img, mesh, outW, outH) {
        var iw = img.naturalWidth || img.width;
        var ih = img.naturalHeight || img.height;
        var r, c, i00, i10, i01, i11, nx = mesh.nx;
        var sU = mesh.srcU, sV = mesh.srcV, dU = mesh.dstU, dV = mesh.dstV;
        ctx.clearRect(0, 0, outW, outH);
        for (r = 0; r < mesh.rows; r += 1) {
            for (c = 0; c < mesh.cols; c += 1) {
                i00 = r * nx + c;
                i10 = i00 + 1;
                i01 = i00 + nx;
                i11 = i01 + 1;
                drawTexturedTriangle2D(
                    ctx, img,
                    sU[i00] * iw, sV[i00] * ih, sU[i10] * iw, sV[i10] * ih, sU[i11] * iw, sV[i11] * ih,
                    dU[i00] * outW, dV[i00] * outH, dU[i10] * outW, dV[i10] * outH, dU[i11] * outW, dV[i11] * outH
                );
                drawTexturedTriangle2D(
                    ctx, img,
                    sU[i00] * iw, sV[i00] * ih, sU[i11] * iw, sV[i11] * ih, sU[i01] * iw, sV[i01] * ih,
                    dU[i00] * outW, dV[i00] * outH, dU[i11] * outW, dV[i11] * outH, dU[i01] * outW, dV[i01] * outH
                );
            }
        }
    }

    // Kết xuất ảnh đã uốn ra canvas độ phân giải tuỳ ý (dùng chia ô WebGL khi ảnh lớn hơn giới hạn GPU)
    function renderWarpToCanvas(image, mesh, outW, outH) {
        var out = document.createElement('canvas');
        out.width = outW;
        out.height = outH;
        var ctx = out.getContext('2d');
        var iw = image.naturalWidth || image.width;
        var ih = image.naturalHeight || image.height;
        var glr = createGlRenderer();

        // Nếu ảnh gốc lớn hơn MAX_TEXTURE_SIZE của GPU, rơi về 2D triangle warp để giữ đủ độ phân giải
        if (!glr || iw > glr.maxTex || ih > glr.maxTex) {
            renderWarp2D(ctx, image, mesh, outW, outH);
            return out;
        }

        var tileMax = Math.min(2048, glr.maxTex);
        if (outW <= tileMax && outH <= tileMax) {
            var glCanvas = glr.renderTile(image, mesh, outW, outH, 0, 0, 1, 1);
            ctx.drawImage(glCanvas, 0, 0);
            return out;
        }

        var y, x, tw, th;
        for (y = 0; y < outH; y += tileMax) {
            th = Math.min(tileMax, outH - y);
            for (x = 0; x < outW; x += tileMax) {
                tw = Math.min(tileMax, outW - x);
                var tile = glr.renderTile(image, mesh, tw, th, x / outW, y / outH, tw / outW, th / outH);
                ctx.drawImage(tile, x, y);
            }
        }
        return out;
    }

    // ---------- ảnh mẫu kiến trúc cong (khi chưa mở ảnh trong Photoshop) ----------
    function makeDemoImage(w, h) {
        var c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        var g = c.getContext('2d');
        var grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#1e2c3a');
        grad.addColorStop(0.58, '#2d3f4d');
        grad.addColorStop(0.58, '#22262b');
        grad.addColorStop(1, '#15181c');
        g.fillStyle = grad;
        g.fillRect(0, 0, w, h);

        // Vẽ mặt tiền kiến trúc hơi cong kiểu ống kính góc rộng để người dùng thử kẻ đường ngay
        var cx = w * 0.5, cy = h * 0.52;
        function barrel(nx, ny) {
            var dx = nx - 0.5, dy = ny - 0.5;
            var r2 = dx * dx + dy * dy;
            var k = -0.32;
            return [(0.5 + dx * (1 + k * r2)) * w, (0.5 + dy * (1 + k * r2)) * h];
        }
        g.strokeStyle = 'rgba(220, 232, 240, 0.24)';
        g.lineWidth = 1.5;
        var i, j, p;
        for (i = 1; i < 8; i += 1) {
            g.beginPath();
            for (j = 0; j <= 20; j += 1) {
                p = barrel(i / 8, 0.12 + 0.76 * (j / 20));
                if (j === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]);
            }
            g.stroke();
        }
        for (i = 1; i < 6; i += 1) {
            g.beginPath();
            for (j = 0; j <= 24; j += 1) {
                p = barrel(0.08 + 0.84 * (j / 24), i / 6);
                if (j === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]);
            }
            g.stroke();
        }
        g.fillStyle = 'rgba(255,255,255,0.42)';
        g.font = '600 12px "Segoe UI", sans-serif';
        g.textAlign = 'center';
        g.fillText('Kéo trên ảnh để vẽ đường thẳng đứng / ngang / tự do', cx, cy);
        return c;
    }

    // ---------- bảng xem trước tương tác ----------
    function create(canvas, options) {
        var opts = options || {};
        var P = window.scctlmFotoPerspective;
        var ctx = canvas.getContext('2d');
        var glr = createGlRenderer();
        var demoImg = makeDemoImage(640, 420);
        var model = {
            state: null,
            mesh: null,
            image: null,
            preview: true,
            showConstraints: true,
            showMesh: false,
            selectedId: null,
            newLineMode: 'auto' // 'auto' | 'vertical' | 'horizontal' | 'arbitrary'
        };
        var cssW = 0, cssH = 0, dpr = 1;
        var rect = { x: 0, y: 0, w: 100, h: 100 }; // vùng ảnh hiển thị trong canvas (px CSS)
        var queued = false;
        var drag = null; // { kind: 'draw'|'p0'|'p1'|'mid'|'rotate', id, pointerId, startAngle }
        var hoverPt = null; // [x, y] CSS px
        var loupeCanvas = opts.loupeCanvas || null;
        var loupeCtx = loupeCanvas ? loupeCanvas.getContext('2d') : null;
        var lastWarpedCanvas = null;

        function activeImage() {
            return model.image || demoImg;
        }

        function size() {
            var box = canvas.getBoundingClientRect();
            var w = Math.max(80, Math.round(box.width));
            var h = Math.max(80, Math.round(box.height));
            var ratio = Math.min(2, window.devicePixelRatio || 1);
            if (w !== cssW || h !== cssH || ratio !== dpr) {
                cssW = w; cssH = h; dpr = ratio;
                canvas.width = Math.round(w * ratio);
                canvas.height = Math.round(h * ratio);
            }
            var imgW = model.state ? model.state.width : 640;
            var imgH = model.state ? model.state.height : 420;
            var padX = Math.max(8, cssW * PAD);
            var padY = Math.max(8, cssH * PAD);
            var availW = Math.max(20, cssW - padX * 2);
            var availH = Math.max(20, cssH - padY * 2);
            var sc = Math.min(availW / imgW, availH / imgH);
            var rw = imgW * sc;
            var rh = imgH * sc;
            rect = { x: (cssW - rw) * 0.5, y: (cssH - rh) * 0.5, w: rw, h: rh };
        }

        function uvToScreen(u, v) {
            return [rect.x + u * rect.w, rect.y + v * rect.h];
        }

        function screenToDisplayUv(sx, sy) {
            return [(sx - rect.x) / rect.w, (sy - rect.y) / rect.h];
        }

        // Chuyển UV nguồn [0..1] sang toạ độ màn hình (có qua mesh nếu đang bật Preview)
        function srcUvToScreen(u, v) {
            if (model.preview && model.mesh) {
                var mapped = P.mapForward(model.mesh, u, v);
                return uvToScreen(mapped[0], mapped[1]);
            }
            return uvToScreen(u, v);
        }

        // Chuyển toạ độ màn hình về UV nguồn [0..1] (dùng ánh xạ nghịch khi đang bật Preview)
        function screenToSrcUv(sx, sy) {
            var duv = screenToDisplayUv(sx, sy);
            if (model.preview && model.mesh) {
                var inv = P.mapInverse(model.mesh, duv[0], duv[1]);
                if (inv) return inv;
            }
            return [Math.max(0, Math.min(1, duv[0])), Math.max(0, Math.min(1, duv[1]))];
        }

        function drawCheckerboard(x, y, w, h) {
            var tile = 8;
            ctx.save();
            ctx.beginPath();
            ctx.rect(x, y, w, h);
            ctx.clip();
            ctx.fillStyle = '#242424';
            ctx.fillRect(x, y, w, h);
            ctx.fillStyle = '#303030';
            var r, c;
            for (r = 0; r < Math.ceil(h / tile); r += 1) {
                for (c = (r % 2); c < Math.ceil(w / tile); c += 2) {
                    ctx.fillRect(x + c * tile, y + r * tile, tile, tile);
                }
            }
            ctx.restore();
        }

        function drawMeshOverlay(mesh) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(rect.x, rect.y, rect.w, rect.h);
            ctx.clip();
            ctx.strokeStyle = 'rgba(79, 209, 197, 0.34)';
            ctx.lineWidth = 0.85;
            var r, c, idx, p;
            for (r = 0; r < mesh.ny; r += 1) {
                ctx.beginPath();
                for (c = 0; c < mesh.nx; c += 1) {
                    idx = r * mesh.nx + c;
                    p = uvToScreen(mesh.dstU[idx], mesh.dstV[idx]);
                    if (c === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
                }
                ctx.stroke();
            }
            for (c = 0; c < mesh.nx; c += 1) {
                ctx.beginPath();
                for (r = 0; r < mesh.ny; r += 1) {
                    idx = r * mesh.nx + c;
                    p = uvToScreen(mesh.dstU[idx], mesh.dstV[idx]);
                    if (r === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
                }
                ctx.stroke();
            }
            ctx.restore();
        }

        function linePointsOnScreen(line) {
            var pts = [], i, uv;
            for (i = 0; i <= 16; i += 1) {
                uv = P.evalConstraintCurve(line.p0, line.mid, line.p1, i / 16);
                pts.push(srcUvToScreen(uv[0], uv[1]));
            }
            return pts;
        }

        function rotationHandlePos(line) {
            var p0 = srcUvToScreen(line.p0[0], line.p0[1]);
            var p1 = srcUvToScreen(line.p1[0], line.p1[1]);
            var pm = srcUvToScreen(line.mid[0], line.mid[1]);
            var ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
            var nrmAng = ang - Math.PI * 0.5;
            return {
                cx: pm[0],
                cy: pm[1],
                x: pm[0] + Math.cos(nrmAng) * ROT_RADIUS,
                y: pm[1] + Math.sin(nrmAng) * ROT_RADIUS,
                angle: ang
            };
        }

        function drawConstraints() {
            var list = model.state.constraints || [];
            var i, line, pts, color, selected, p0, p1, pm, rot, j;
            for (i = 0; i < list.length; i += 1) {
                line = list[i];
                selected = line.id === model.selectedId;
                color = P.LINE_COLORS[line.mode] || P.LINE_COLORS.arbitrary;
                pts = linePointsOnScreen(line);

                // Viền tối dưới nét màu giúp đường nổi bật trên cả nền sáng lẫn nền tối
                ctx.save();
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.beginPath();
                for (j = 0; j < pts.length; j += 1) {
                    if (j === 0) ctx.moveTo(pts[j][0], pts[j][1]);
                    else ctx.lineTo(pts[j][0], pts[j][1]);
                }
                ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
                ctx.lineWidth = selected ? 4.4 : 3.4;
                ctx.stroke();
                ctx.strokeStyle = color;
                ctx.lineWidth = selected ? 2.4 : 1.8;
                ctx.stroke();

                p0 = pts[0];
                p1 = pts[pts.length - 1];
                pm = pts[Math.floor(pts.length / 2)];

                // Vòng xoay góc cho đường đang chọn (giống vòng xoay Adaptive Wide Angle)
                if (selected && line.mode !== 'unfixed') {
                    rot = rotationHandlePos(line);
                    ctx.beginPath();
                    ctx.setLineDash([3, 3]);
                    ctx.arc(rot.cx, rot.cy, ROT_RADIUS, 0, Math.PI * 2);
                    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
                    ctx.lineWidth = 1;
                    ctx.stroke();
                    ctx.setLineDash([]);

                    // Tay nắm xoay
                    ctx.beginPath();
                    ctx.arc(rot.x, rot.y, 4.5, 0, Math.PI * 2);
                    ctx.fillStyle = '#ffffff';
                    ctx.fill();
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 1.6;
                    ctx.stroke();

                    // Nhãn góc khi đang xoay
                    if (drag && drag.kind === 'rotate' && drag.id === line.id) {
                        var deg = (rot.angle * 180 / Math.PI);
                        var label = deg.toFixed(1) + '°';
                        ctx.font = '600 10px "Segoe UI", sans-serif';
                        var tw = ctx.measureText(label).width + 10;
                        ctx.fillStyle = 'rgba(20, 20, 20, 0.88)';
                        ctx.fillRect(rot.x + 8, rot.y - 10, tw, 18);
                        ctx.fillStyle = '#ffffff';
                        ctx.textBaseline = 'middle';
                        ctx.fillText(label, rot.x + 13, rot.y - 1);
                    }
                }

                // Điểm giữa (hình thoi nhỏ để kéo độ cong)
                ctx.beginPath();
                ctx.moveTo(pm[0], pm[1] - 4.5);
                ctx.lineTo(pm[0] + 4.5, pm[1]);
                ctx.lineTo(pm[0], pm[1] + 4.5);
                ctx.lineTo(pm[0] - 4.5, pm[1]);
                ctx.closePath();
                ctx.fillStyle = selected ? '#ffffff' : color;
                ctx.fill();
                ctx.strokeStyle = '#111111';
                ctx.lineWidth = 1.2;
                ctx.stroke();

                // Hai đầu mút
                [p0, p1].forEach(function (ep) {
                    ctx.beginPath();
                    ctx.arc(ep[0], ep[1], selected ? 5 : 4, 0, Math.PI * 2);
                    ctx.fillStyle = color;
                    ctx.fill();
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = selected ? 1.8 : 1.3;
                    ctx.stroke();
                });

                ctx.restore();
            }
        }

        function drawLoupe() {
            if (!loupeCanvas || !loupeCtx) return;
            var lw = loupeCanvas.width;
            var lh = loupeCanvas.height;
            loupeCtx.clearRect(0, 0, lw, lh);
            loupeCtx.fillStyle = '#181818';
            loupeCtx.fillRect(0, 0, lw, lh);

            if (!hoverPt || !model.state) {
                loupeCtx.fillStyle = 'rgba(255,255,255,0.32)';
                loupeCtx.font = '600 10px "Segoe UI", sans-serif';
                loupeCtx.textAlign = 'center';
                loupeCtx.textBaseline = 'middle';
                loupeCtx.fillText('Kính lúp chi tiết', lw * 0.5, lh * 0.5);
                return;
            }

            var srcImg = (model.preview && lastWarpedCanvas) ? lastWarpedCanvas : activeImage();
            var sw = srcImg.naturalWidth || srcImg.width;
            var sh = srcImg.naturalHeight || srcImg.height;
            var duv = screenToDisplayUv(hoverPt[0], hoverPt[1]);
            var px = duv[0] * sw;
            var py = duv[1] * sh;
            var cropW = lw / LOUPE_ZOOM;
            var cropH = lh / LOUPE_ZOOM;

            loupeCtx.save();
            loupeCtx.imageSmoothingEnabled = false;
            loupeCtx.drawImage(srcImg, px - cropW * 0.5, py - cropH * 0.5, cropW, cropH, 0, 0, lw, lh);
            loupeCtx.restore();

            // Tâm ngắm chữ thập chính xác
            var cx = Math.floor(lw * 0.5) + 0.5;
            var cy = Math.floor(lh * 0.5) + 0.5;
            loupeCtx.strokeStyle = 'rgba(0,0,0,0.65)';
            loupeCtx.lineWidth = 2.5;
            loupeCtx.beginPath();
            loupeCtx.moveTo(cx, 0); loupeCtx.lineTo(cx, lh);
            loupeCtx.moveTo(0, cy); loupeCtx.lineTo(lw, cy);
            loupeCtx.stroke();

            loupeCtx.strokeStyle = '#44ba76';
            loupeCtx.lineWidth = 1;
            loupeCtx.beginPath();
            loupeCtx.moveTo(cx, 0); loupeCtx.lineTo(cx, lh);
            loupeCtx.moveTo(0, cy); loupeCtx.lineTo(lw, cy);
            loupeCtx.stroke();
        }

        function draw() {
            queued = false;
            if (!model.state) return;
            size();
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, cssW, cssH);
            ctx.fillStyle = '#181818';
            ctx.fillRect(0, 0, cssW, cssH);

            drawCheckerboard(rect.x, rect.y, rect.w, rect.h);

            var img = activeImage();
            if (model.preview && model.mesh) {
                var pw = Math.max(64, Math.round(rect.w * dpr));
                var ph = Math.max(64, Math.round(rect.h * dpr));
                if (glr) {
                    lastWarpedCanvas = glr.renderTile(img, model.mesh, pw, ph, 0, 0, 1, 1);
                    ctx.drawImage(lastWarpedCanvas, rect.x, rect.y, rect.w, rect.h);
                } else {
                    if (!lastWarpedCanvas || lastWarpedCanvas.width !== pw || lastWarpedCanvas.height !== ph) {
                        lastWarpedCanvas = document.createElement('canvas');
                        lastWarpedCanvas.width = pw;
                        lastWarpedCanvas.height = ph;
                    }
                    renderWarp2D(lastWarpedCanvas.getContext('2d'), img, model.mesh, pw, ph);
                    ctx.drawImage(lastWarpedCanvas, rect.x, rect.y, rect.w, rect.h);
                }
            } else {
                ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);
            }

            if (model.showMesh && model.mesh) {
                drawMeshOverlay(model.mesh);
            }

            // Viền khung ảnh
            ctx.strokeStyle = 'rgba(255,255,255,0.28)';
            ctx.lineWidth = 1;
            ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);

            if (model.showConstraints) {
                drawConstraints();
            }

            drawLoupe();
        }

        function schedule() {
            if (queued) return;
            queued = true;
            (window.requestAnimationFrame || window.setTimeout)(draw, 16);
        }

        // ---------- hit-testing ----------
        function dist2(a, b) {
            var dx = a[0] - b[0], dy = a[1] - b[1];
            return dx * dx + dy * dy;
        }

        function distToSeg2(p, a, b) {
            var vx = b[0] - a[0], vy = b[1] - a[1];
            var l2 = vx * vx + vy * vy;
            if (l2 < 1e-6) return dist2(p, a);
            var t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2));
            return dist2(p, [a[0] + t * vx, a[1] + t * vy]);
        }

        function hitTest(pt) {
            if (!model.state || !model.showConstraints) return null;
            var list = model.state.constraints || [];
            var i, line, p0, p1, pm, rot, pts, j;
            // 1) Ưu tiên tay nắm xoay của đường đang chọn
            for (i = list.length - 1; i >= 0; i -= 1) {
                line = list[i];
                if (line.id === model.selectedId && line.mode !== 'unfixed') {
                    rot = rotationHandlePos(line);
                    if (dist2(pt, [rot.x, rot.y]) <= HIT_HANDLE * HIT_HANDLE) {
                        return { kind: 'rotate', id: line.id, line: line };
                    }
                }
            }
            // 2) Đầu mút và điểm giữa
            for (i = list.length - 1; i >= 0; i -= 1) {
                line = list[i];
                p0 = srcUvToScreen(line.p0[0], line.p0[1]);
                p1 = srcUvToScreen(line.p1[0], line.p1[1]);
                pm = srcUvToScreen(line.mid[0], line.mid[1]);
                if (dist2(pt, p0) <= HIT_HANDLE * HIT_HANDLE) return { kind: 'p0', id: line.id, line: line };
                if (dist2(pt, p1) <= HIT_HANDLE * HIT_HANDLE) return { kind: 'p1', id: line.id, line: line };
                if (dist2(pt, pm) <= HIT_HANDLE * HIT_HANDLE) return { kind: 'mid', id: line.id, line: line };
            }
            // 3) Thân đường ràng buộc
            for (i = list.length - 1; i >= 0; i -= 1) {
                line = list[i];
                pts = linePointsOnScreen(line);
                for (j = 0; j + 1 < pts.length; j += 1) {
                    if (distToSeg2(pt, pts[j], pts[j + 1]) <= HIT_LINE * HIT_LINE) {
                        return { kind: 'line', id: line.id, line: line };
                    }
                }
            }
            return null;
        }

        function pointerPos(ev) {
            var box = canvas.getBoundingClientRect();
            return [ev.clientX - box.left, ev.clientY - box.top];
        }

        function findConstraint(id) {
            var list = model.state ? model.state.constraints : [];
            for (var i = 0; i < list.length; i += 1) {
                if (list[i].id === id) return list[i];
            }
            return null;
        }

        function emitChange(commit) {
            if (opts.onChange) opts.onChange(model.state, model.selectedId, !!commit);
        }

        canvas.addEventListener('pointerdown', function (ev) {
            if (!model.state) return;
            size();
            var pt = pointerPos(ev);
            hoverPt = pt;

            // Chuột phải: mở menu ngữ cảnh cho đường ràng buộc
            if (ev.button === 2) {
                var rHit = hitTest(pt);
                if (rHit && opts.onContextMenu) {
                    ev.preventDefault();
                    ev.stopPropagation();
                    model.selectedId = rHit.id;
                    emitChange(false);
                    opts.onContextMenu(rHit.line, ev.clientX, ev.clientY);
                    schedule();
                }
                return;
            }
            if (ev.button !== 0) return;

            var hit = hitTest(pt);
            canvas.focus();
            try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
            ev.preventDefault();

            if (hit) {
                model.selectedId = hit.id;
                if (hit.kind === 'line') {
                    emitChange(false);
                    schedule();
                    return;
                }
                drag = { kind: hit.kind, id: hit.id, pointerId: ev.pointerId };
                emitChange(false);
                schedule();
                return;
            }

            // Vẽ đường ràng buộc mới bằng cách kéo trên ảnh
            var startUv = screenToSrcUv(pt[0], pt[1]);
            var newId = 'c_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
            var mode = model.newLineMode === 'auto' ? 'unfixed' : model.newLineMode;
            var newLine = {
                id: newId,
                p0: startUv,
                p1: [startUv[0], startUv[1]],
                mid: [startUv[0], startUv[1]],
                mode: mode,
                angle: null
            };
            model.state.constraints.push(newLine);
            model.selectedId = newId;
            drag = { kind: 'draw', id: newId, pointerId: ev.pointerId, shift: ev.shiftKey, hadAuto: model.newLineMode === 'auto' };
            emitChange(false);
            schedule();
        });

        canvas.addEventListener('pointermove', function (ev) {
            if (!model.state) return;
            var pt = pointerPos(ev);
            hoverPt = pt;

            if (!drag) {
                var hit = hitTest(pt);
                canvas.style.cursor = !hit ? 'crosshair' : (hit.kind === 'rotate' ? 'grab' : 'pointer');
                drawLoupe();
                return;
            }

            var line = findConstraint(drag.id);
            if (!line) return;

            if (drag.kind === 'draw') {
                var uv = screenToSrcUv(pt[0], pt[1]);
                line.p1 = uv;
                line.mid = P.suggestMidpoint(line.p0, line.p1, model.state.mode, model.state.curvature, model.state.width / model.state.height);
                if (ev.shiftKey) {
                    var dx = Math.abs((line.p1[0] - line.p0[0]) * model.state.width);
                    var dy = Math.abs((line.p1[1] - line.p0[1]) * model.state.height);
                    line.mode = dy >= dx ? 'vertical' : 'horizontal';
                }
                schedule();
                return;
            }

            if (drag.kind === 'p0' || drag.kind === 'p1') {
                var oldMidOffset = [
                    line.mid[0] - (line.p0[0] + line.p1[0]) * 0.5,
                    line.mid[1] - (line.p0[1] + line.p1[1]) * 0.5
                ];
                line[drag.kind] = screenToSrcUv(pt[0], pt[1]);
                line.mid = [
                    (line.p0[0] + line.p1[0]) * 0.5 + oldMidOffset[0],
                    (line.p0[1] + line.p1[1]) * 0.5 + oldMidOffset[1]
                ];
                emitChange(false);
                schedule();
                return;
            }

            if (drag.kind === 'mid') {
                line.mid = screenToSrcUv(pt[0], pt[1]);
                emitChange(false);
                schedule();
                return;
            }

            if (drag.kind === 'rotate') {
                var pm = srcUvToScreen(line.mid[0], line.mid[1]);
                var ang = Math.atan2(pt[1] - pm[1], pt[0] - pm[0]) + Math.PI * 0.5;
                // Giữ Shift để bắt góc 0° / 90°
                if (ev.shiftKey) {
                    ang = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
                }
                line.mode = 'arbitrary';
                line.angle = ang;
                emitChange(false);
                schedule();
            }
        });

        function finishDrag(ev) {
            if (!drag) return;
            var cur = drag;
            drag = null;
            try { canvas.releasePointerCapture(cur.pointerId); } catch (e) { /* ignore */ }
            var line = findConstraint(cur.id);
            if (cur.kind === 'draw' && line) {
                var dx = (line.p1[0] - line.p0[0]) * rect.w;
                var dy = (line.p1[1] - line.p0[1]) * rect.h;
                if (Math.sqrt(dx * dx + dy * dy) < 10) {
                    // Quá ngắn -> huỷ đường vẽ nhầm
                    model.state.constraints = model.state.constraints.filter(function (c) { return c.id !== cur.id; });
                    model.selectedId = null;
                } else if (cur.hadAuto && line.mode === 'unfixed') {
                    line.mode = P.autoLineMode(line.p0, line.p1, model.state.width / model.state.height);
                }
            }
            emitChange(true);
            schedule();
        }

        canvas.addEventListener('pointerup', finishDrag);
        canvas.addEventListener('pointercancel', finishDrag);
        canvas.addEventListener('pointerleave', function () {
            if (!drag) { hoverPt = null; drawLoupe(); }
        });
        canvas.addEventListener('contextmenu', function (ev) {
            ev.preventDefault();
        });

        canvas.addEventListener('keydown', function (ev) {
            if (!model.state) return;
            if ((ev.key === 'Delete' || ev.key === 'Backspace') && model.selectedId) {
                ev.preventDefault();
                model.state.constraints = model.state.constraints.filter(function (c) { return c.id !== model.selectedId; });
                model.selectedId = null;
                emitChange(true);
                schedule();
            } else if (ev.key === 'Escape') {
                model.selectedId = null;
                emitChange(false);
                schedule();
            }
        });

        return {
            set: function (patch) {
                if ('image' in patch && glr) glr.invalidateImage();
                Object.keys(patch).forEach(function (k) { model[k] = patch[k]; });
                schedule();
            },
            setLoupe: function (el) {
                loupeCanvas = el || null;
                loupeCtx = loupeCanvas ? loupeCanvas.getContext('2d') : null;
                drawLoupe();
            },
            redraw: schedule
        };
    }

    window.scctlmFotoPerspectivePreview = {
        create: create,
        renderWarpToCanvas: renderWarpToCanvas
    };
}());
