/*
 * Phối cảnh (Adaptive Wide Angle): xem trước tương tác trên Canvas/WebGL, kính lúp chi tiết (Detail Loupe),
 * thu phóng/kéo ảnh (Zoom/Pan), công cụ vẽ/kéo/xoay đường ràng buộc, hiển thị lưới biến dạng (Show Mesh)
 * và kết xuất ảnh độ phân giải gốc (tiling).
 */
(function () {
    'use strict';

    var PAD = 0.04;
    var HIT_HANDLE = 11;
    var HIT_LINE = 8;
    var ROT_RADIUS = 24;
    var LOUPE_ZOOM = 5;
    var MIN_ZOOM = 0.25;
    var MAX_ZOOM = 8.0;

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
            gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: true }) ||
                 canvas.getContext('experimental-webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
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
            // Nội suy trên màu đã nhân alpha để mép layer trong suốt không bị viền tối
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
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

    // ---------- ảnh mẫu nội thất góc rộng (khi chưa mở ảnh trong Photoshop) ----------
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

        function barrel(nx, ny) {
            var dx = nx - 0.5, dy = ny - 0.5;
            var r2 = dx * dx + dy * dy;
            var k = -0.34;
            return [(0.5 + dx * (1 + k * r2)) * w, (0.5 + dy * (1 + k * r2)) * h];
        }
        g.strokeStyle = 'rgba(220, 232, 240, 0.28)';
        g.lineWidth = 2;
        var i, j, p;
        for (i = 1; i < 10; i += 1) {
            g.beginPath();
            for (j = 0; j <= 24; j += 1) {
                p = barrel(i / 10, 0.08 + 0.84 * (j / 24));
                if (j === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]);
            }
            g.stroke();
        }
        for (i = 1; i < 7; i += 1) {
            g.beginPath();
            for (j = 0; j <= 28; j += 1) {
                p = barrel(0.06 + 0.88 * (j / 28), i / 7);
                if (j === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]);
            }
            g.stroke();
        }
        g.fillStyle = 'rgba(255,255,255,0.48)';
        g.font = '600 18px sans-serif';
        g.textAlign = 'center';
        g.fillText('Kéo trên ảnh để vẽ đường ràng buộc (Dọc / Ngang / Tự do)', w * 0.5, h * 0.52);
        return c;
    }

    // ---------- bảng xem trước tương tác ----------
    function create(canvas, options) {
        var opts = options || {};
        var P = window.scctlmFotoPerspective;
        var ctx = canvas.getContext('2d');
        var glr = createGlRenderer();
        var demoImg = makeDemoImage(1280, 840);
        var model = {
            state: null,
            mesh: null,
            image: null,
            preview: true,
            showConstraints: true,
            showMesh: false,
            selectedId: null,
            newLineMode: 'auto', // 'auto' | 'vertical' | 'horizontal' | 'arbitrary'
            tool: 'constraint'   // 'constraint' | 'straight' | 'hand' | 'zoom'
        };
        var cssW = 0, cssH = 0, dpr = 1;
        var fitScale = 1;
        var zoom = 1;       // hệ số so với Fit (1 = vừa khung)
        var panX = 0;       // dịch tâm ảnh (px CSS)
        var panY = 0;
        var rect = { x: 0, y: 0, w: 100, h: 100 };
        var queued = false;
        var drag = null;    // { kind: 'draw'|'p0'|'p1'|'mid'|'rotate'|'pan', ... }
        var hoverPt = null; // [x, y] CSS px
        var spaceDown = false;
        var loupeCanvas = opts.loupeCanvas || null;
        var loupeCtx = loupeCanvas ? loupeCanvas.getContext('2d') : null;
        var lastWarpedCanvas = null;
        var lastTile = { u0: 0, v0: 0, uSpan: 1, vSpan: 1 };

        function activeImage() {
            return model.image || demoImg;
        }

        function effectiveTool() {
            return spaceDown ? 'hand' : model.tool;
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
            var imgW = model.state ? model.state.width : 1280;
            var imgH = model.state ? model.state.height : 840;
            var padX = Math.max(12, cssW * PAD);
            var padY = Math.max(12, cssH * PAD);
            var availW = Math.max(20, cssW - padX * 2);
            var availH = Math.max(20, cssH - padY * 2);
            fitScale = Math.min(availW / imgW, availH / imgH);
            var sc = fitScale * zoom;
            var rw = imgW * sc;
            var rh = imgH * sc;
            rect = {
                x: (cssW - rw) * 0.5 + panX,
                y: (cssH - rh) * 0.5 + panY,
                w: rw,
                h: rh
            };
        }

        function emitViewChange() {
            if (!opts.onViewChange) return;
            var imgW = model.state ? model.state.width : 1280;
            opts.onViewChange({
                zoom: zoom,
                zoomPercent: (rect.w / imgW) * 100,
                fitPercent: fitScale * 100,
                tool: model.tool
            });
        }

        function uvToScreen(u, v) {
            return [rect.x + u * rect.w, rect.y + v * rect.h];
        }

        function screenToDisplayUv(sx, sy) {
            return [(sx - rect.x) / rect.w, (sy - rect.y) / rect.h];
        }

        function srcUvToScreen(u, v) {
            if (model.preview && model.mesh) {
                var mapped = P.mapForward(model.mesh, u, v);
                return uvToScreen(mapped[0], mapped[1]);
            }
            return uvToScreen(u, v);
        }

        function screenToSrcUv(sx, sy) {
            var duv = screenToDisplayUv(sx, sy);
            if (model.preview && model.mesh) {
                var inv = P.mapInverse(model.mesh, duv[0], duv[1]);
                if (inv) return inv;
            }
            return [Math.max(0, Math.min(1, duv[0])), Math.max(0, Math.min(1, duv[1]))];
        }

        function setZoomAt(nextZoom, cx, cy) {
            size();
            var clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
            if (Math.abs(clamped - zoom) < 1e-4) return;
            var px = cx !== undefined ? cx : cssW * 0.5;
            var py = cy !== undefined ? cy : cssH * 0.5;
            var duv = screenToDisplayUv(px, py);
            zoom = clamped;
            var imgW = model.state ? model.state.width : 1280;
            var imgH = model.state ? model.state.height : 840;
            var newW = imgW * fitScale * zoom;
            var newH = imgH * fitScale * zoom;
            var targetX = px - duv[0] * newW;
            var targetY = py - duv[1] * newH;
            panX = targetX - (cssW - newW) * 0.5;
            panY = targetY - (cssH - newH) * 0.5;
            if (zoom <= 1.01) {
                panX = 0;
                panY = 0;
            }
            size();
            emitViewChange();
            schedule();
        }

        function zoomFit() {
            zoom = 1;
            panX = 0;
            panY = 0;
            size();
            emitViewChange();
            schedule();
        }

        function zoomActual() {
            size();
            if (fitScale > 1e-6) {
                setZoomAt(1 / fitScale, cssW * 0.5, cssH * 0.5);
            }
        }

        function drawCheckerboard(x, y, w, h) {
            var vx0 = Math.max(0, x);
            var vy0 = Math.max(0, y);
            var vx1 = Math.min(cssW, x + w);
            var vy1 = Math.min(cssH, y + h);
            if (vx1 <= vx0 || vy1 <= vy0) return;
            var tile = 10;
            ctx.save();
            ctx.beginPath();
            ctx.rect(vx0, vy0, vx1 - vx0, vy1 - vy0);
            ctx.clip();
            ctx.fillStyle = '#d4d4d4';
            ctx.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0);
            ctx.fillStyle = '#a8a8a8';
            var startC = Math.floor((vx0 - x) / tile);
            var endC = Math.ceil((vx1 - x) / tile);
            var startR = Math.floor((vy0 - y) / tile);
            var endR = Math.ceil((vy1 - y) / tile);
            var r, c;
            for (r = startR; r < endR; r += 1) {
                for (c = startC; c < endC; c += 1) {
                    if ((r + c) & 1) {
                        ctx.fillRect(x + c * tile, y + r * tile, tile, tile);
                    }
                }
            }
            ctx.restore();
        }

        function drawMeshOverlay(mesh) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(rect.x, rect.y, rect.w, rect.h);
            ctx.clip();
            ctx.strokeStyle = 'rgba(79, 209, 197, 0.42)';
            ctx.lineWidth = 0.9;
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

                ctx.save();
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.beginPath();
                for (j = 0; j < pts.length; j += 1) {
                    if (j === 0) ctx.moveTo(pts[j][0], pts[j][1]);
                    else ctx.lineTo(pts[j][0], pts[j][1]);
                }
                ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
                ctx.lineWidth = selected ? 4.4 : 3.2;
                ctx.stroke();
                ctx.strokeStyle = color;
                ctx.lineWidth = selected ? 2.4 : 1.7;
                ctx.stroke();

                p0 = pts[0];
                p1 = pts[pts.length - 1];
                pm = pts[Math.floor(pts.length / 2)];

                if (selected && line.mode !== 'unfixed') {
                    rot = rotationHandlePos(line);
                    ctx.beginPath();
                    ctx.setLineDash([3, 3]);
                    ctx.arc(rot.cx, rot.cy, ROT_RADIUS, 0, Math.PI * 2);
                    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
                    ctx.lineWidth = 1;
                    ctx.stroke();
                    ctx.setLineDash([]);

                    ctx.beginPath();
                    ctx.arc(rot.x, rot.y, 4.5, 0, Math.PI * 2);
                    ctx.fillStyle = '#ffffff';
                    ctx.fill();
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 1.6;
                    ctx.stroke();

                    if (drag && drag.kind === 'rotate' && drag.id === line.id) {
                        var deg = (rot.angle * 180 / Math.PI);
                        var label = deg.toFixed(1) + '°';
                        ctx.font = '600 11px sans-serif';
                        var tw = ctx.measureText(label).width + 10;
                        ctx.fillStyle = 'rgba(20, 20, 20, 0.9)';
                        ctx.fillRect(rot.x + 8, rot.y - 10, tw, 18);
                        ctx.fillStyle = '#ffffff';
                        ctx.textBaseline = 'middle';
                        ctx.fillText(label, rot.x + 13, rot.y - 1);
                    }
                }

                // Điểm giữa (hình thoi kéo độ cong)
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
                    ctx.arc(ep[0], ep[1], selected ? 5 : 3.8, 0, Math.PI * 2);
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
            loupeCtx.fillStyle = '#1c1c1c';
            loupeCtx.fillRect(0, 0, lw, lh);

            if (!model.state) return;

            // Khi chuột chưa di vào canvas, hiển thị vùng giữa ảnh để hộp Detail luôn sống động
            var pt = hoverPt || [rect.x + rect.w * 0.5, rect.y + rect.h * 0.5];
            var duv = screenToDisplayUv(pt[0], pt[1]);

            var srcImg = (model.preview && lastWarpedCanvas) ? lastWarpedCanvas : activeImage();
            var sw = srcImg.naturalWidth || srcImg.width;
            var sh = srcImg.naturalHeight || srcImg.height;
            var px, py;
            if (model.preview && lastWarpedCanvas) {
                px = ((duv[0] - lastTile.u0) / lastTile.uSpan) * sw;
                py = ((duv[1] - lastTile.v0) / lastTile.vSpan) * sh;
            } else {
                px = duv[0] * sw;
                py = duv[1] * sh;
            }
            var cropW = lw / LOUPE_ZOOM;
            var cropH = lh / LOUPE_ZOOM;

            loupeCtx.save();
            loupeCtx.imageSmoothingEnabled = false;
            loupeCtx.drawImage(srcImg, px - cropW * 0.5, py - cropH * 0.5, cropW, cropH, 0, 0, lw, lh);

            // Vẽ lại các đường ràng buộc phóng to bên trong kính lúp (giống hộp Detail của Photoshop)
            if (model.showConstraints && model.state.constraints && model.state.constraints.length) {
                var list = model.state.constraints;
                var scaleToLoupe = (LOUPE_ZOOM * (model.preview && lastWarpedCanvas ? (sw / (rect.w * lastTile.uSpan)) : (sw / rect.w)));
                if (isFinite(scaleToLoupe) && scaleToLoupe > 0) {
                    for (var i = 0; i < list.length; i += 1) {
                        var line = list[i];
                        var pts = linePointsOnScreen(line);
                        loupeCtx.beginPath();
                        for (var j = 0; j < pts.length; j += 1) {
                            var lx = lw * 0.5 + (pts[j][0] - pt[0]) * scaleToLoupe;
                            var ly = lh * 0.5 + (pts[j][1] - pt[1]) * scaleToLoupe;
                            if (j === 0) loupeCtx.moveTo(lx, ly); else loupeCtx.lineTo(lx, ly);
                        }
                        loupeCtx.strokeStyle = P.LINE_COLORS[line.mode] || P.LINE_COLORS.arbitrary;
                        loupeCtx.lineWidth = 1.4;
                        loupeCtx.stroke();
                    }
                }
            }
            loupeCtx.restore();

            // Tâm ngắm chữ thập chính xác ở giữa hộp Detail
            var cx = Math.floor(lw * 0.5) + 0.5;
            var cy = Math.floor(lh * 0.5) + 0.5;
            var arm = 9;
            var gap = 3;
            loupeCtx.strokeStyle = 'rgba(0,0,0,0.75)';
            loupeCtx.lineWidth = 2.6;
            loupeCtx.beginPath();
            loupeCtx.moveTo(cx - arm, cy); loupeCtx.lineTo(cx - gap, cy);
            loupeCtx.moveTo(cx + gap, cy); loupeCtx.lineTo(cx + arm, cy);
            loupeCtx.moveTo(cx, cy - arm); loupeCtx.lineTo(cx, cy - gap);
            loupeCtx.moveTo(cx, cy + gap); loupeCtx.lineTo(cx, cy + arm);
            loupeCtx.stroke();

            loupeCtx.strokeStyle = '#ffffff';
            loupeCtx.lineWidth = 1.1;
            loupeCtx.beginPath();
            loupeCtx.moveTo(cx - arm, cy); loupeCtx.lineTo(cx - gap, cy);
            loupeCtx.moveTo(cx + gap, cy); loupeCtx.lineTo(cx + arm, cy);
            loupeCtx.moveTo(cx, cy - arm); loupeCtx.lineTo(cx, cy - gap);
            loupeCtx.moveTo(cx, cy + gap); loupeCtx.lineTo(cx, cy + arm);
            loupeCtx.stroke();
        }

        function draw() {
            queued = false;
            if (!model.state) return;
            size();
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, cssW, cssH);
            ctx.fillStyle = '#1e1e1e';
            ctx.fillRect(0, 0, cssW, cssH);

            drawCheckerboard(rect.x, rect.y, rect.w, rect.h);

            var img = activeImage();
            if (model.preview && model.mesh) {
                // Chỉ kết xuất phần vùng ảnh đang hiển thị trong viewport để giữ sắc nét ở mọi mức zoom
                var vx0 = Math.max(rect.x, 0);
                var vy0 = Math.max(rect.y, 0);
                var vx1 = Math.min(rect.x + rect.w, cssW);
                var vy1 = Math.min(rect.y + rect.h, cssH);
                if (vx1 > vx0 && vy1 > vy0) {
                    var u0 = (vx0 - rect.x) / rect.w;
                    var v0 = (vy0 - rect.y) / rect.h;
                    var uSpan = (vx1 - vx0) / rect.w;
                    var vSpan = (vy1 - vy0) / rect.h;
                    var pw = Math.max(64, Math.min(2048, Math.round((vx1 - vx0) * dpr)));
                    var ph = Math.max(64, Math.min(2048, Math.round((vy1 - vy0) * dpr)));
                    if (glr) {
                        lastTile = { u0: u0, v0: v0, uSpan: uSpan, vSpan: vSpan };
                        lastWarpedCanvas = glr.renderTile(img, model.mesh, pw, ph, u0, v0, uSpan, vSpan);
                        ctx.drawImage(lastWarpedCanvas, vx0, vy0, vx1 - vx0, vy1 - vy0);
                    } else {
                        var fw = Math.max(64, Math.min(1600, Math.round(rect.w * dpr)));
                        var fh = Math.max(64, Math.min(1600, Math.round(rect.h * dpr)));
                        if (!lastWarpedCanvas || lastWarpedCanvas.width !== fw || lastWarpedCanvas.height !== fh) {
                            lastWarpedCanvas = document.createElement('canvas');
                            lastWarpedCanvas.width = fw;
                            lastWarpedCanvas.height = fh;
                        }
                        lastTile = { u0: 0, v0: 0, uSpan: 1, vSpan: 1 };
                        renderWarp2D(lastWarpedCanvas.getContext('2d'), img, model.mesh, fw, fh);
                        ctx.drawImage(lastWarpedCanvas, rect.x, rect.y, rect.w, rect.h);
                    }
                }
            } else {
                ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);
            }

            if (model.showMesh && model.mesh) {
                drawMeshOverlay(model.mesh);
            }

            ctx.strokeStyle = 'rgba(255,255,255,0.22)';
            ctx.lineWidth = 1;
            ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);

            if (model.showConstraints) {
                drawConstraints();
            }

            drawLoupe();
            emitViewChange();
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
            for (i = list.length - 1; i >= 0; i -= 1) {
                line = list[i];
                if (line.id === model.selectedId && line.mode !== 'unfixed') {
                    rot = rotationHandlePos(line);
                    if (dist2(pt, [rot.x, rot.y]) <= HIT_HANDLE * HIT_HANDLE) {
                        return { kind: 'rotate', id: line.id, line: line };
                    }
                }
            }
            for (i = list.length - 1; i >= 0; i -= 1) {
                line = list[i];
                p0 = srcUvToScreen(line.p0[0], line.p0[1]);
                p1 = srcUvToScreen(line.p1[0], line.p1[1]);
                pm = srcUvToScreen(line.mid[0], line.mid[1]);
                if (dist2(pt, p0) <= HIT_HANDLE * HIT_HANDLE) return { kind: 'p0', id: line.id, line: line };
                if (dist2(pt, p1) <= HIT_HANDLE * HIT_HANDLE) return { kind: 'p1', id: line.id, line: line };
                if (dist2(pt, pm) <= HIT_HANDLE * HIT_HANDLE) return { kind: 'mid', id: line.id, line: line };
            }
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

        function updateCursor(pt, ev) {
            var tool = effectiveTool();
            if (tool === 'hand') {
                canvas.style.cursor = drag && drag.kind === 'pan' ? 'grabbing' : 'grab';
                return;
            }
            if (tool === 'zoom') {
                canvas.style.cursor = (ev && ev.altKey) ? 'zoom-out' : 'zoom-in';
                return;
            }
            var hit = pt ? hitTest(pt) : null;
            canvas.style.cursor = !hit ? 'crosshair' : (hit.kind === 'rotate' ? 'grab' : 'pointer');
        }

        canvas.addEventListener('pointerdown', function (ev) {
            if (!model.state) return;
            size();
            var pt = pointerPos(ev);
            hoverPt = pt;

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
            if (ev.button === 1 || (ev.button === 0 && effectiveTool() === 'hand')) {
                ev.preventDefault();
                canvas.focus();
                try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
                drag = { kind: 'pan', pointerId: ev.pointerId, startX: pt[0], startY: pt[1], panX: panX, panY: panY };
                updateCursor(pt, ev);
                return;
            }
            if (ev.button !== 0) return;

            if (effectiveTool() === 'zoom') {
                ev.preventDefault();
                canvas.focus();
                setZoomAt(ev.altKey ? zoom / 1.35 : zoom * 1.35, pt[0], pt[1]);
                return;
            }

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
            drag = {
                kind: 'draw',
                id: newId,
                pointerId: ev.pointerId,
                shift: ev.shiftKey,
                hadAuto: model.newLineMode === 'auto',
                straight: model.tool === 'straight'
            };
            emitChange(false);
            schedule();
        });

        canvas.addEventListener('pointermove', function (ev) {
            if (!model.state) return;
            var pt = pointerPos(ev);
            hoverPt = pt;

            if (!drag) {
                updateCursor(pt, ev);
                drawLoupe();
                return;
            }

            if (drag.kind === 'pan') {
                panX = drag.panX + (pt[0] - drag.startX);
                panY = drag.panY + (pt[1] - drag.startY);
                schedule();
                return;
            }

            var line = findConstraint(drag.id);
            if (!line) return;

            if (drag.kind === 'draw') {
                var uv = screenToSrcUv(pt[0], pt[1]);
                line.p1 = uv;
                if (drag.straight) {
                    line.mid = [(line.p0[0] + line.p1[0]) * 0.5, (line.p0[1] + line.p1[1]) * 0.5];
                } else {
                    line.mid = P.suggestMidpoint(line.p0, line.p1, model.state.mode, model.state.curvature, model.state.width / model.state.height);
                }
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
            if (cur.kind === 'pan') {
                updateCursor(hoverPt, ev);
                return;
            }
            var line = findConstraint(cur.id);
            if (cur.kind === 'draw' && line) {
                var dx = (line.p1[0] - line.p0[0]) * rect.w;
                var dy = (line.p1[1] - line.p0[1]) * rect.h;
                if (Math.sqrt(dx * dx + dy * dy) < 10) {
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
        canvas.addEventListener('wheel', function (ev) {
            if (!model.state) return;
            ev.preventDefault();
            var pt = pointerPos(ev);
            var factor = ev.deltaY < 0 ? 1.18 : (1 / 1.18);
            setZoomAt(zoom * factor, pt[0], pt[1]);
        }, { passive: false });

        canvas.addEventListener('keydown', function (ev) {
            if (!model.state) return;
            if ((ev.key === 'Delete' || ev.key === 'Backspace') && model.selectedId) {
                ev.preventDefault();
                model.state.constraints = model.state.constraints.filter(function (c) { return c.id !== model.selectedId; });
                model.selectedId = null;
                emitChange(true);
                schedule();
            } else if (ev.key === 'Escape' && model.selectedId) {
                ev.stopPropagation();
                model.selectedId = null;
                emitChange(false);
                schedule();
            }
        });

        window.addEventListener('keydown', function (ev) {
            if (ev.code === 'Space' && !spaceDown && document.activeElement && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'SELECT') {
                spaceDown = true;
                updateCursor(hoverPt, ev);
            }
        });
        window.addEventListener('keyup', function (ev) {
            if (ev.code === 'Space' && spaceDown) {
                spaceDown = false;
                updateCursor(hoverPt, ev);
            }
        });

        return {
            set: function (patch) {
                if ('image' in patch && glr) glr.invalidateImage();
                Object.keys(patch).forEach(function (k) { model[k] = patch[k]; });
                updateCursor(hoverPt);
                schedule();
            },
            setLoupe: function (el) {
                loupeCanvas = el || null;
                loupeCtx = loupeCanvas ? loupeCanvas.getContext('2d') : null;
                drawLoupe();
            },
            zoomIn: function () { setZoomAt(zoom * 1.25); },
            zoomOut: function () { setZoomAt(zoom / 1.25); },
            zoomFit: zoomFit,
            zoomActual: zoomActual,
            isDragging: function () { return !!drag; },
            getView: function () {
                var imgW = model.state ? model.state.width : 1280;
                return { zoom: zoom, zoomPercent: (rect.w / imgW) * 100, tool: model.tool };
            },
            redraw: schedule
        };
    }

    window.scctlmFotoPerspectivePreview = {
        create: create,
        renderWarpToCanvas: renderWarpToCanvas
    };
}());
