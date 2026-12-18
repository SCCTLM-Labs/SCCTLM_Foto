/*
 * Bộ dựng ảnh xem trước LUT màu trên <canvas> cho tab Màu & Preset:
 * - Giải mã bảng màu 3D trong file ICC DeviceLink (.icc, tag A2B0/mft2) và nội suy tam tuyến (trilinear).
 * - Giải mã và xấp xỉ các tham số Camera Raw cơ bản trong file .xmp (Exposure, Contrast, Tone, Curve, HSL, Split Toning, Grayscale).
 * - Vẽ ảnh mẫu mặc định khi Photoshop chưa mở tài liệu nào.
 */
(function (root) {
    'use strict';

    var HSL_BANDS = [
        { name: 'Red', center: 0 },
        { name: 'Orange', center: 30 },
        { name: 'Yellow', center: 60 },
        { name: 'Green', center: 120 },
        { name: 'Aqua', center: 180 },
        { name: 'Blue', center: 240 },
        { name: 'Purple', center: 275 },
        { name: 'Magenta', center: 315 }
    ];

    function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
    function clamp255(v) { return v < 0 ? 0 : (v > 255 ? 255 : (v + 0.5) | 0); }

    function base64ToBytes(b64) {
        var clean = String(b64 || '').replace(/\s+/g, '');
        if (!clean) return new Uint8Array(0);
        if (typeof atob === 'function') {
            var bin = atob(clean);
            var out = new Uint8Array(bin.length);
            for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
            return out;
        }
        if (typeof Buffer === 'function') return new Uint8Array(Buffer.from(clean, 'base64'));
        return new Uint8Array(0);
    }

    function readU16BE(b, o) { return (b[o] << 8) | b[o + 1]; }
    function readU32BE(b, o) { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; }
    function readSig(b, o) { return String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]); }

    // Giải mã tag A2B0 (mft2 / lut16Type) từ ICC v2 DeviceLink tạo bởi _dev/tools/xmp-rgbtable-to-cube.js.
    function parseIccLut(bytes) {
        if (!bytes || bytes.length < 132) return null;
        var tagCount = readU32BE(bytes, 128);
        if (tagCount < 1 || tagCount > 128) return null;
        var off = -1, size = 0;
        for (var i = 0; i < tagCount; i++) {
            var p = 132 + i * 12;
            if (p + 12 > bytes.length) break;
            if (readSig(bytes, p) === 'A2B0') {
                off = readU32BE(bytes, p + 4);
                size = readU32BE(bytes, p + 8);
                break;
            }
        }
        if (off < 0 || off + 52 > bytes.length || readSig(bytes, off) !== 'mft2') return null;
        var inCh = bytes[off + 8], outCh = bytes[off + 9], n = bytes[off + 10];
        if (inCh !== 3 || outCh !== 3 || n < 2 || n > 65) return null;
        var inEntries = readU16BE(bytes, off + 48);
        var clutStart = off + 52 + inCh * inEntries * 2;
        var count = n * n * n * 3;
        if (clutStart + count * 2 > bytes.length || clutStart + count * 2 > off + size) return null;
        var table = new Uint8Array(count);
        for (var k = 0, q = clutStart; k < count; k++, q += 2) {
            table[k] = Math.round(readU16BE(bytes, q) * 255 / 65535);
        }
        return { n: n, data: table };
    }

    // Nội suy tam tuyến (trilinear) trên bảng LUT 3D (thứ tự R chậm nhất, B nhanh nhất theo chuẩn ICC CLUT).
    function applyLut3D(src, dst, lut) {
        var n = lut.n, d = lut.data, max = n - 1, scale = max / 255;
        var strideG = n * 3, strideR = n * strideG;
        for (var i = 0, len = src.length; i < len; i += 4) {
            var rf = src[i] * scale, gf = src[i + 1] * scale, bf = src[i + 2] * scale;
            var r0 = rf | 0, g0 = gf | 0, b0 = bf | 0;
            var r1 = r0 < max ? r0 + 1 : max;
            var g1 = g0 < max ? g0 + 1 : max;
            var b1 = b0 < max ? b0 + 1 : max;
            var dr = rf - r0, dg = gf - g0, db = bf - b0;
            var i000 = r0 * strideR + g0 * strideG + b0 * 3;
            var i001 = r0 * strideR + g0 * strideG + b1 * 3;
            var i010 = r0 * strideR + g1 * strideG + b0 * 3;
            var i011 = r0 * strideR + g1 * strideG + b1 * 3;
            var i100 = r1 * strideR + g0 * strideG + b0 * 3;
            var i101 = r1 * strideR + g0 * strideG + b1 * 3;
            var i110 = r1 * strideR + g1 * strideG + b0 * 3;
            var i111 = r1 * strideR + g1 * strideG + b1 * 3;
            for (var c = 0; c < 3; c++) {
                var c00 = d[i000 + c] + (d[i001 + c] - d[i000 + c]) * db;
                var c01 = d[i010 + c] + (d[i011 + c] - d[i010 + c]) * db;
                var c10 = d[i100 + c] + (d[i101 + c] - d[i100 + c]) * db;
                var c11 = d[i110 + c] + (d[i111 + c] - d[i110 + c]) * db;
                var c0 = c00 + (c01 - c00) * dg;
                var c1 = c10 + (c11 - c10) * dg;
                dst[i + c] = clamp255(c0 + (c1 - c0) * dr);
            }
            dst[i + 3] = src[i + 3];
        }
    }

    function readNumAttr(xml, key) {
        var m = new RegExp('crs:' + key + '="([^"]+)"').exec(xml);
        if (!m) return 0;
        var v = parseFloat(m[1]);
        return isNaN(v) ? 0 : v;
    }

    function parseCurve(xml, tag) {
        var block = new RegExp('<crs:' + tag + '>([\\s\\S]*?)</crs:' + tag + '>').exec(xml);
        if (!block) return null;
        var pts = [];
        var re = /<rdf:li>\s*([0-9.]+)\s*,\s*([0-9.]+)\s*<\/rdf:li>/g;
        var m;
        while ((m = re.exec(block[1])) !== null) {
            pts.push([parseFloat(m[1]), parseFloat(m[2])]);
        }
        if (pts.length < 2) return null;
        // Bỏ qua đường cong đồng nhất (0,0 -> 255,255)
        var identity = true;
        for (var i = 0; i < pts.length; i++) {
            if (Math.abs(pts[i][0] - pts[i][1]) > 0.5) { identity = false; break; }
        }
        if (identity) return null;
        pts.sort(function (a, b) { return a[0] - b[0]; });
        var lut = new Uint8Array(256);
        var seg = 0;
        for (var x = 0; x < 256; x++) {
            while (seg < pts.length - 2 && x > pts[seg + 1][0]) seg++;
            var p0 = pts[seg], p1 = pts[seg + 1];
            var y;
            if (x <= p0[0]) y = p0[1];
            else if (x >= p1[0]) y = p1[1];
            else {
                var t = (x - p0[0]) / Math.max(0.001, p1[0] - p0[0]);
                y = p0[1] + (p1[1] - p0[1]) * t;
            }
            lut[x] = clamp255(y);
        }
        return lut;
    }

    function parseXmpParams(xml) {
        if (!xml) return null;
        var temp = readNumAttr(xml, 'IncrementalTemperature') || readNumAttr(xml, 'Temperature');
        if (Math.abs(temp) > 100) temp = 0; // Giá trị Kelvin tuyệt đối của RAW không dùng cho bộ lọc tương đối
        var tint = readNumAttr(xml, 'IncrementalTint') || readNumAttr(xml, 'Tint');
        if (Math.abs(tint) > 100) tint = 0;

        var p = {
            exposure: readNumAttr(xml, 'Exposure2012'),
            contrast: readNumAttr(xml, 'Contrast2012'),
            highlights: readNumAttr(xml, 'Highlights2012'),
            shadows: readNumAttr(xml, 'Shadows2012'),
            whites: readNumAttr(xml, 'Whites2012'),
            blacks: readNumAttr(xml, 'Blacks2012'),
            vibrance: readNumAttr(xml, 'Vibrance'),
            saturation: readNumAttr(xml, 'Saturation'),
            temp: temp,
            tint: tint,
            grayscale: /crs:ConvertToGrayscale="True"/i.test(xml),
            shadowHue: readNumAttr(xml, 'SplitToningShadowHue'),
            shadowSat: readNumAttr(xml, 'SplitToningShadowSaturation'),
            highHue: readNumAttr(xml, 'SplitToningHighlightHue'),
            highSat: readNumAttr(xml, 'SplitToningHighlightSaturation'),
            midHue: readNumAttr(xml, 'ColorGradeMidtoneHue'),
            midSat: readNumAttr(xml, 'ColorGradeMidtoneSat'),
            curve: parseCurve(xml, 'ToneCurvePV2012'),
            curveR: parseCurve(xml, 'ToneCurvePV2012Red'),
            curveG: parseCurve(xml, 'ToneCurvePV2012Green'),
            curveB: parseCurve(xml, 'ToneCurvePV2012Blue'),
            hslH: [],
            hslS: [],
            hslL: [],
            hasHsl: false
        };
        for (var i = 0; i < HSL_BANDS.length; i++) {
            var n = HSL_BANDS[i].name;
            var h = readNumAttr(xml, 'HueAdjustment' + n);
            var s = readNumAttr(xml, 'SaturationAdjustment' + n);
            var l = readNumAttr(xml, 'LuminanceAdjustment' + n);
            p.hslH.push(h);
            p.hslS.push(s);
            p.hslL.push(l);
            if (h || s || l) p.hasHsl = true;
        }
        var active = p.exposure || p.contrast || p.highlights || p.shadows || p.whites || p.blacks ||
            p.vibrance || p.saturation || p.temp || p.tint || p.grayscale ||
            p.shadowSat || p.highSat || p.midSat || p.hasHsl ||
            p.curve || p.curveR || p.curveG || p.curveB;
        return active ? p : null;
    }

    function rgbToHsl(r, g, b) {
        var max = Math.max(r, g, b), min = Math.min(r, g, b);
        var l = (max + min) * 0.5, d = max - min, h = 0, s = 0;
        if (d > 1e-5) {
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
            else if (max === g) h = ((b - r) / d + 2) * 60;
            else h = ((r - g) / d + 4) * 60;
        }
        return [h, s, l];
    }

    function hue2rgb(p, q, t) {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 0.5) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
    }

    function hslToRgb(h, s, l) {
        if (s <= 1e-5) return [l, l, l];
        var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        var p = 2 * l - q;
        var hn = ((h % 360) + 360) % 360 / 360;
        return [hue2rgb(p, q, hn + 1 / 3), hue2rgb(p, q, hn), hue2rgb(p, q, hn - 1 / 3)];
    }

    function hueDist(a, b) {
        var d = Math.abs(a - b) % 360;
        return d > 180 ? 360 - d : d;
    }

    // Xấp xỉ các tham số Camera Raw cho ảnh thumbnail nhỏ (shortcut: mô phỏng gần đúng ACR,
    // đủ để phân biệt sắc độ/tông màu của 52 preset thuần .xmp; nâng cấp nếu cần khớp từng pixel ACR).
    function applyXmpParams(src, dst, p) {
        var expGain = Math.pow(2, p.exposure * 0.85);
        var contrastK = 1 + p.contrast * 0.0085;
        var tempShift = p.temp * 0.0022;
        var tintShift = p.tint * 0.0018;
        var shRgb = p.shadowSat ? hslToRgb(p.shadowHue, 0.75, 0.5) : null;
        var hiRgb = p.highSat ? hslToRgb(p.highHue, 0.75, 0.5) : null;
        var midRgb = p.midSat ? hslToRgb(p.midHue, 0.75, 0.5) : null;
        var shAmt = p.shadowSat * 0.0045;
        var hiAmt = p.highSat * 0.0045;
        var midAmt = p.midSat * 0.0035;

        for (var i = 0, len = src.length; i < len; i += 4) {
            var r = src[i] / 255, g = src[i + 1] / 255, b = src[i + 2] / 255;

            // White balance + Exposure
            if (tempShift || tintShift) {
                r += tempShift + tintShift * 0.4;
                g -= tintShift * 0.6;
                b -= tempShift - tintShift * 0.4;
            }
            if (p.exposure) { r *= expGain; g *= expGain; b *= expGain; }

            // Tonal regions (Shadows / Highlights / Blacks / Whites)
            var lum = 0.299 * r + 0.587 * g + 0.114 * b;
            var delta = 0;
            if (p.shadows) { var sw = (1 - clamp01(lum * 1.6)); delta += sw * sw * p.shadows * 0.0028; }
            if (p.highlights) { var hw = clamp01((lum - 0.35) * 1.54); delta += hw * hw * p.highlights * 0.0024; }
            if (p.blacks) { var bw = 1 - clamp01(lum * 2.5); delta += bw * p.blacks * 0.002; }
            if (p.whites) { var ww = clamp01((lum - 0.6) * 2.5); delta += ww * p.whites * 0.002; }
            if (delta) { r += delta; g += delta; b += delta; }

            // Contrast
            if (p.contrast) {
                r = (r - 0.5) * contrastK + 0.5;
                g = (g - 0.5) * contrastK + 0.5;
                b = (b - 0.5) * contrastK + 0.5;
            }

            r = clamp01(r); g = clamp01(g); b = clamp01(b);

            // Tone curves (RGB + Master)
            if (p.curveR) r = p.curveR[(r * 255 + 0.5) | 0] / 255;
            if (p.curveG) g = p.curveG[(g * 255 + 0.5) | 0] / 255;
            if (p.curveB) b = p.curveB[(b * 255 + 0.5) | 0] / 255;
            if (p.curve) {
                r = p.curve[(r * 255 + 0.5) | 0] / 255;
                g = p.curve[(g * 255 + 0.5) | 0] / 255;
                b = p.curve[(b * 255 + 0.5) | 0] / 255;
            }

            // 8-band HSL
            if (p.hasHsl) {
                var hsl = rgbToHsl(r, g, b);
                if (hsl[1] > 0.02) {
                    var dh = 0, ds = 0, dl = 0;
                    for (var k = 0; k < HSL_BANDS.length; k++) {
                        var dist = hueDist(hsl[0], HSL_BANDS[k].center);
                        if (dist < 45) {
                            var w = 1 - dist / 45;
                            dh += p.hslH[k] * w * 0.35;
                            ds += p.hslS[k] * w * 0.008;
                            dl += p.hslL[k] * w * 0.003;
                        }
                    }
                    var rgb = hslToRgb(hsl[0] + dh, clamp01(hsl[1] * (1 + ds)), clamp01(hsl[2] + dl));
                    r = rgb[0]; g = rgb[1]; b = rgb[2];
                }
            }

            // Vibrance / Saturation / Grayscale
            lum = 0.299 * r + 0.587 * g + 0.114 * b;
            if (p.grayscale) {
                r = g = b = lum;
            } else if (p.saturation || p.vibrance) {
                var maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
                var sat = maxC > 0 ? (maxC - minC) / maxC : 0;
                var satK = 1 + p.saturation * 0.01 + p.vibrance * 0.007 * (1 - sat);
                r = clamp01(lum + (r - lum) * satK);
                g = clamp01(lum + (g - lum) * satK);
                b = clamp01(lum + (b - lum) * satK);
            }

            // Split Toning & Color Grading
            if (shRgb) {
                var sw2 = (1 - lum) * shAmt;
                r += (shRgb[0] - 0.5) * sw2; g += (shRgb[1] - 0.5) * sw2; b += (shRgb[2] - 0.5) * sw2;
            }
            if (hiRgb) {
                var hw2 = lum * hiAmt;
                r += (hiRgb[0] - 0.5) * hw2; g += (hiRgb[1] - 0.5) * hw2; b += (hiRgb[2] - 0.5) * hw2;
            }
            if (midRgb) {
                var mw2 = (1 - Math.abs(lum - 0.5) * 2) * midAmt;
                r += (midRgb[0] - 0.5) * mw2; g += (midRgb[1] - 0.5) * mw2; b += (midRgb[2] - 0.5) * mw2;
            }

            dst[i] = clamp255(r * 255);
            dst[i + 1] = clamp255(g * 255);
            dst[i + 2] = clamp255(b * 255);
            dst[i + 3] = src[i + 3];
        }
    }

    // Ảnh mẫu thu nhỏ tích hợp sẵn (trời xanh, nắng ấm, cây xanh, tông da/đất nung, bóng tối)
    // để người dùng vẫn thấy rõ hiệu ứng LUT khi Photoshop chưa mở ảnh nào.
    function drawFallbackSample(canvas, w, h) {
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        // Bầu trời xanh chuyển nắng chiều
        var sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
        sky.addColorStop(0, '#3e78b2');
        sky.addColorStop(0.55, '#89b8d8');
        sky.addColorStop(1, '#f0cfa3');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // Mặt trời / vùng sáng cao
        var sun = ctx.createRadialGradient(w * 0.72, h * 0.28, 2, w * 0.72, h * 0.28, w * 0.26);
        sun.addColorStop(0, 'rgba(255,248,232,0.95)');
        sun.addColorStop(0.45, 'rgba(248,205,152,0.45)');
        sun.addColorStop(1, 'rgba(248,205,152,0)');
        ctx.fillStyle = sun;
        ctx.fillRect(0, 0, w, h * 0.65);

        // Dãy núi xa xanh lam
        ctx.fillStyle = '#4e6f82';
        ctx.beginPath();
        ctx.moveTo(0, h * 0.58);
        ctx.quadraticCurveTo(w * 0.28, h * 0.38, w * 0.56, h * 0.54);
        ctx.quadraticCurveTo(w * 0.8, h * 0.44, w, h * 0.56);
        ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
        ctx.fill();

        // Đồi cây xanh lá
        var hill = ctx.createLinearGradient(0, h * 0.52, 0, h);
        hill.addColorStop(0, '#4f7d46');
        hill.addColorStop(1, '#263d28');
        ctx.fillStyle = hill;
        ctx.beginPath();
        ctx.moveTo(0, h * 0.66);
        ctx.quadraticCurveTo(w * 0.35, h * 0.52, w * 0.7, h * 0.68);
        ctx.quadraticCurveTo(w * 0.88, h * 0.74, w, h * 0.64);
        ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
        ctx.fill();

        // Điểm nhấn tông da ấm + đỏ gạch ở tiền cảnh (giúp nhận rõ dịch màu da/đỏ của film LUT)
        var warm = ctx.createLinearGradient(w * 0.14, h * 0.55, w * 0.52, h);
        warm.addColorStop(0, '#e3b594');
        warm.addColorStop(0.55, '#b85a46');
        warm.addColorStop(1, '#3b2420');
        ctx.fillStyle = warm;
        ctx.beginPath();
        ctx.moveTo(w * 0.08, h);
        ctx.quadraticCurveTo(w * 0.26, h * 0.58, w * 0.46, h * 0.78);
        ctx.quadraticCurveTo(w * 0.58, h * 0.88, w * 0.66, h);
        ctx.closePath();
        ctx.fill();

        return ctx.getImageData(0, 0, w, h);
    }

    // Áp cả XMP (nếu có) và 3D LUT (.icc, nếu có) theo đúng thứ tự trong jsx/color-mix.jsx.
    function renderPreview(sourceImageData, iccLut, xmpParams) {
        var w = sourceImageData.width, h = sourceImageData.height;
        var src = sourceImageData.data;
        var out = new Uint8ClampedArray(src.length);
        if (xmpParams && iccLut) {
            var mid = new Uint8ClampedArray(src.length);
            applyXmpParams(src, mid, xmpParams);
            applyLut3D(mid, out, iccLut);
        } else if (iccLut) {
            applyLut3D(src, out, iccLut);
        } else if (xmpParams) {
            applyXmpParams(src, out, xmpParams);
        } else {
            out.set(src);
        }
        return { width: w, height: h, data: out };
    }

    root.scctlmFotoLutPreview = {
        base64ToBytes: base64ToBytes,
        parseIccLut: parseIccLut,
        parseXmpParams: parseXmpParams,
        applyLut3D: applyLut3D,
        applyXmpParams: applyXmpParams,
        renderPreview: renderPreview,
        drawFallbackSample: drawFallbackSample
    };
}(typeof window !== 'undefined' ? window : globalThis));
