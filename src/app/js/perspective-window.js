/*
 * Cửa sổ Phối cảnh (Adaptive Wide Angle) tách riêng cỡ lớn (CEP Modeless & UXP Modal).
 * Tự động tải ảnh đang mở từ Photoshop, cung cấp thanh công cụ trái, vùng vẽ tương tác lớn ở giữa,
 * bảng thông số + kính lúp Detail 240x240 bên phải và thanh trạng thái đáy giống Photoshop AWA.
 */
(function () {
    'use strict';

    var STORE_KEY = 'scctlmFotoPerspectiveAwa';
    var DEFAULT_W = 1920;
    var DEFAULT_H = 1280;
    var THUMB_SIDE = 1600;
    var NO_SCRIPT = 'SCCTLM_MISSING';
    var DEFAULT_HELP = 'Kéo trên ảnh để vẽ đường ràng buộc · Giữ Shift khoá Dọc/Ngang · Chuột phải đổi chế độ · Giữ Space kéo ảnh';
    var DEFAULT_PREFS = {
        mode: 'panorama',
        scale: 100,
        curvature: 35,
        borderAction: 'none',
        preview: true,
        showConstraints: true,
        showMesh: false
    };

    var P, preview, cs;
    var el = {};
    var prefs = {};
    var state = null;
    var mesh = null;
    var selectedId = null;
    var newLineMode = 'auto';
    var activeTool = 'constraint';
    var doc = { key: '', has: false, w: DEFAULT_W, h: DEFAULT_H, mode: '' };
    var syncing = false;
    var applying = false;
    var jsxReady = false;

    function isUxp() {
        return !!(window.scctlmFotoHost && window.scctlmFotoHost.isUxp);
    }

    function isCep() {
        return !isUxp() && !!window.__adobe_cep__;
    }

    function loadPrefs() {
        var saved = {}, out = {};
        try { saved = JSON.parse(window.localStorage.getItem(STORE_KEY)) || {}; } catch (e) { saved = {}; }
        Object.keys(DEFAULT_PREFS).forEach(function (k) {
            out[k] = saved[k] !== undefined ? saved[k] : DEFAULT_PREFS[k];
        });
        if (P.MODES.indexOf(out.mode) === -1) out.mode = DEFAULT_PREFS.mode;
        if (P.BORDER_ACTIONS.indexOf(out.borderAction) === -1) out.borderAction = DEFAULT_PREFS.borderAction;
        out.scale = Math.max(P.SCALE.min, Math.min(P.SCALE.max, parseInt(out.scale, 10) || P.SCALE.def));
        out.curvature = Math.max(P.CURVATURE.min, Math.min(P.CURVATURE.max, isNaN(parseInt(out.curvature, 10)) ? P.CURVATURE.def : parseInt(out.curvature, 10)));
        out.preview = out.preview !== false;
        out.showConstraints = out.showConstraints !== false;
        out.showMesh = !!out.showMesh;
        return out;
    }

    function savePrefs() {
        try { window.localStorage.setItem(STORE_KEY, JSON.stringify(prefs)); } catch (e) { /* ignore */ }
    }

    function setStatus(text, tone) {
        if (!el.status) return;
        el.status.textContent = text || '';
        el.status.className = 'pw-status' + (tone === 'error' ? ' is-error' : tone === 'warn' ? ' is-warn' : '');
    }

    function cleanPath(p) {
        return String(p || '').replace(/\\/g, '/').replace(/^file:\/\/\//i, '').replace(/^\/([A-Za-z]:)/, '$1').replace(/\/+$/, '');
    }

    function resolveAppDir() {
        var hrefDir = '';
        try {
            var p = decodeURIComponent(String(window.location.href || '').replace(/^file:\/\/\/?/, '').replace(/[?#].*$/, ''));
            if (p && !/^[A-Za-z]:/.test(p) && p.charAt(0) !== '/') p = '/' + p;
            hrefDir = cleanPath(p.replace(/\/[^/]*$/, ''));
        } catch (e) { /* ignore */ }
        if (hrefDir) return hrefDir;
        try {
            var ext = cleanPath(cs.getSystemPath(SystemPath.EXTENSION) || '');
            if (ext) return ext + '/app';
        } catch (e) { /* ignore */ }
        return '';
    }

    function ensureExtendScript(done) {
        if (isUxp()) {
            window.scctlmFotoHost.ready(function () { jsxReady = true; done(true); });
            return;
        }
        if (!isCep()) {
            jsxReady = false;
            done(false);
            return;
        }
        cs.evalScript('typeof $._ext_PERSPECTIVE==="object"?"OK":"MISSING"', function (res) {
            if (res === 'OK') {
                jsxReady = true;
                done(true);
                return;
            }
            var base = resolveAppDir();
            if (!base) { done(false); return; }
            var code = 'try{$.scctlmFotoBase=' + JSON.stringify(base) + ';var f=new File($.scctlmFotoBase+"/loader.jsx");' +
                'if(!f.exists){"MISSING";}else{$.evalFile(f);typeof $._ext_PERSPECTIVE==="object"?"OK":"MISSING";}}catch(e){"ERR:"+e;}';
            cs.evalScript(code, function (loadRes) {
                jsxReady = loadRes === 'OK';
                done(jsxReady);
            });
        });
    }

    function closeWindow() {
        if (isUxp() && window.scctlmFotoHost && typeof window.scctlmFotoHost.closePerspectiveWindow === 'function') {
            window.scctlmFotoHost.closePerspectiveWindow();
            return;
        }
        if (cs && typeof cs.closeExtension === 'function' && isCep()) {
            cs.closeExtension();
            return;
        }
        try { window.close(); } catch (e) { /* ignore */ }
    }

    function fileUrl(p) {
        var clean = String(p).replace(/\\/g, '/');
        return (clean.charAt(0) === '/' ? 'file://' : 'file:///') + encodeURI(clean) + '?t=' + Date.now();
    }

    function selectedConstraint() {
        if (!state || !selectedId) return null;
        for (var i = 0; i < state.constraints.length; i += 1) {
            if (state.constraints[i].id === selectedId) return state.constraints[i];
        }
        return null;
    }

    function setPressed(container, selector, attr, value) {
        if (!container) return;
        Array.prototype.forEach.call(container.querySelectorAll(selector), function (btn) {
            var on = btn.getAttribute(attr) === String(value);
            btn.classList.toggle('is-active', on);
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
    }

    function refreshControls() {
        el.modeSelect.value = state.mode;
        el.scale.value = String(state.scale);
        el.scaleValue.textContent = String(state.scale);
        el.curvature.value = String(state.curvature);
        el.curvatureValue.textContent = String(state.curvature);
        el.togglePreview.checked = prefs.preview;
        el.toggleConstraints.checked = prefs.showConstraints;
        el.toggleMesh.checked = prefs.showMesh;

        Array.prototype.forEach.call(el.borderRadios, function (r) {
            r.checked = r.value === prefs.borderAction;
        });

        setPressed(el.toolGroup, '.pw-tool-btn', 'data-tool', activeTool);
        var sel = selectedConstraint();
        var activeChip = sel ? sel.mode : newLineMode;
        setPressed(el.lineGroup, '.pw-mode-btn', 'data-line-mode', activeChip);

        el.count.textContent = state.constraints.length + ' đường';
        el.delLine.disabled = !sel;
    }

    function refreshDocInfo() {
        if (!doc.has) {
            el.docInfo.textContent = 'Ảnh mẫu (' + doc.w + ' × ' + doc.h + ' px)';
        } else if (doc.mode && doc.mode !== 'RGB') {
            el.docInfo.textContent = doc.w + ' × ' + doc.h + ' px · ' + doc.mode + ' (cần RGB)';
            setStatus('Ảnh đang ở hệ màu ' + doc.mode + '. Hãy chuyển sang RGB trước khi bấm OK.', 'warn');
        } else {
            el.docInfo.textContent = doc.w + ' × ' + doc.h + ' px · RGB';
        }
    }

    function resolveAndRender() {
        mesh = P.solveMesh(state);
        preview.set({
            state: state,
            mesh: mesh,
            selectedId: selectedId,
            preview: prefs.preview,
            showConstraints: prefs.showConstraints,
            showMesh: prefs.showMesh,
            newLineMode: newLineMode,
            tool: activeTool
        });
        refreshControls();
        refreshDocInfo();
    }

    function resetState() {
        selectedId = null;
        state = P.createState(doc.w, doc.h, {
            mode: prefs.mode,
            scale: prefs.scale,
            curvature: prefs.curvature,
            constraints: []
        });
    }

    // ---------- đồng bộ ảnh từ Photoshop ----------
    function parseInfo(res) {
        var parts = String(res || '').split('|');
        var w = parseInt(parts[1], 10);
        var h = parseInt(parts[2], 10);
        if (parts.length !== 4 || !(w > 0) || !(h > 0)) return null;
        return { key: parts[0] + '|' + w + '|' + h, has: true, w: w, h: h, mode: parts[3] };
    }

    function loadImageSrc(src, onLoad, onError) {
        var img = new Image();
        img.onload = function () { onLoad(img); };
        img.onerror = function () { if (onError) onError(); };
        img.src = src;
    }

    function loadThumbnail() {
        if (!doc.has) { preview.set({ image: null }); return; }
        var wanted = doc.key;
        setStatus('Đang tải ảnh xem trước từ Photoshop...');
        cs.evalScript('typeof $._ext_PERSPECTIVE==="object"?$._ext_PERSPECTIVE.thumbnail(' + THUMB_SIDE + '):"' + NO_SCRIPT + '"', function (res) {
            if (wanted !== doc.key) return;
            var raw = String(res || '');
            if (raw.charAt(0) === '{') {
                try {
                    var parsed = JSON.parse(raw);
                    if (parsed && parsed.dataUrl) {
                        loadImageSrc(parsed.dataUrl, function (img) {
                            if (wanted === doc.key) {
                                preview.set({ image: img });
                                preview.zoomFit();
                                setStatus('');
                            }
                        });
                    }
                } catch (e) { setStatus(''); }
                return;
            }
            var parts = raw.split('|');
            if (parts.length !== 4) { setStatus(''); return; }
            loadImageSrc(fileUrl(parts[0]), function (img) {
                if (wanted === doc.key) {
                    preview.set({ image: img });
                    preview.zoomFit();
                    setStatus('');
                }
            }, function () {
                if (wanted === doc.key) {
                    preview.set({ image: null });
                    setStatus('Không tải được ảnh xem trước.', 'warn');
                }
            });
        });
    }

    function syncDoc(force) {
        if (syncing || applying) return;
        if (!jsxReady && !isUxp()) {
            refreshDocInfo();
            return;
        }
        syncing = true;
        cs.evalScript('typeof $._ext_PERSPECTIVE==="object"?$._ext_PERSPECTIVE.info():"' + NO_SCRIPT + '"', function (res) {
            syncing = false;
            var next = parseInfo(res), changed = false;
            if (next) {
                changed = force || next.key !== doc.key;
                doc = next;
            } else if (doc.has || force) {
                changed = true;
                doc = { key: '', has: false, w: DEFAULT_W, h: DEFAULT_H, mode: '' };
            }
            if (changed) {
                resetState();
                preview.set({ image: null });
                resolveAndRender();
                loadThumbnail();
            } else {
                refreshDocInfo();
            }
        });
    }

    // ---------- ghi file PNG tạm ở CEP & gọi Photoshop ----------
    function writeTempPngCep(dataUrl) {
        var base64 = String(dataUrl).replace(/^data:image\/png;base64,/, '');
        try {
            var fs = require('fs');
            var os = require('os');
            var path = require('path');
            var outPath = path.join(os.tmpdir(), 'scctlm-persp-out-' + Date.now() + '.png');
            fs.writeFileSync(outPath, Buffer.from(base64, 'base64'));
            return outPath;
        } catch (eNode) {
            if (window.cep && window.cep.fs) {
                var dir = cs.getSystemPath(SystemPath.USER_DATA).replace(/\\/g, '/');
                var fallback = dir + '/scctlm-persp-out-' + Date.now() + '.png';
                var w = window.cep.fs.writeFile(fallback, base64, window.cep.encoding.Base64);
                if (w && w.err === 0) return fallback;
            }
            return '';
        }
    }

    function cleanupTempFileCep(filePath) {
        if (!filePath) return;
        try { require('fs').unlinkSync(filePath); } catch (e) { /* ignore */ }
    }

    function runPerspectiveHost(spec, done) {
        if (!P.spec.test(spec)) { done('SCCTLM_INVALID'); return; }
        if (isUxp()) {
            window.scctlmFotoHost.run('persp', spec, undefined, done);
            return;
        }
        var code = '(function(){var d=app.displayDialogs,u=app.preferences.rulerUnits;' +
            'try{if(!app.documents.length)return "SCCTLM_NO_DOCUMENT";' +
            'if(typeof $._ext_PERSPECTIVE!=="object"||typeof $._ext_PERSPECTIVE.run!=="function")throw new Error("Missing $._ext_PERSPECTIVE");' +
            '$._ext_PERSPECTIVE.run(' + JSON.stringify(spec) + ');return "SCCTLM_OK";}' +
            'catch(e){if(e.number===8007)return "SCCTLM_CANCEL";return "SCCTLM_ERROR#"+e.number+": "+e;}' +
            'finally{app.displayDialogs=d;app.preferences.rulerUnits=u;}}())';
        cs.evalScript(code, done);
    }

    function applyAndClose() {
        if (applying || el.btnOk.disabled) return;
        if (!doc.has) {
            setStatus('Chưa mở ảnh trong Photoshop để áp dụng.', 'error');
            return;
        }
        if (doc.mode && doc.mode !== 'RGB') {
            setStatus('Ảnh cần ở hệ màu RGB trước khi áp dụng.', 'error');
            return;
        }
        applying = true;
        el.btnOk.disabled = true;
        setStatus('Đang xuất ảnh gốc và nắn phối cảnh độ phân giải cao...');

        cs.evalScript('typeof $._ext_PERSPECTIVE==="object"?$._ext_PERSPECTIVE.exportFull():"' + NO_SCRIPT + '"', function (res) {
            var raw = String(res || '');
            if (!raw || raw === NO_SCRIPT || raw === 'SCCTLM_NO_DOCUMENT' || raw.indexOf('SCCTLM_ERROR') === 0) {
                applying = false;
                el.btnOk.disabled = false;
                setStatus('Không xuất được ảnh gốc từ Photoshop.', 'error');
                return;
            }

            var srcUrl = '', srcPathToClean = '', origW = doc.w, origH = doc.h;
            if (raw.charAt(0) === '{') {
                try {
                    var parsed = JSON.parse(raw);
                    srcUrl = parsed.dataUrl || '';
                    origW = parsed.width || doc.w;
                    origH = parsed.height || doc.h;
                } catch (e) { srcUrl = ''; }
            } else {
                var parts = raw.split('|');
                if (parts.length === 4) {
                    srcPathToClean = parts[0];
                    srcUrl = fileUrl(parts[0]);
                    origW = parseInt(parts[1], 10) || doc.w;
                    origH = parseInt(parts[2], 10) || doc.h;
                }
            }

            if (!srcUrl) {
                applying = false;
                el.btnOk.disabled = false;
                setStatus('Dữ liệu ảnh gốc không hợp lệ.', 'error');
                return;
            }

            loadImageSrc(srcUrl, function (fullImg) {
                try {
                    var fullMesh = P.solveMesh(state);
                    var warpedCanvas = window.scctlmFotoPerspectivePreview.renderWarpToCanvas(fullImg, fullMesh, origW, origH);
                    var pngDataUrl = warpedCanvas.toDataURL('image/png');
                    var crop = prefs.borderAction === 'autoCrop' ? P.computeInscribedCrop(fullMesh) : null;
                    var spec = {
                        v: 2,
                        width: origW,
                        height: origH,
                        borderAction: prefs.borderAction,
                        crop: crop
                    };
                    if (isUxp()) {
                        spec.filePath = '';
                        spec.pngBase64 = pngDataUrl.replace(/^data:image\/png;base64,/, '');
                    } else {
                        spec.filePath = writeTempPngCep(pngDataUrl);
                        if (!spec.filePath) {
                            cleanupTempFileCep(srcPathToClean);
                            applying = false;
                            el.btnOk.disabled = false;
                            setStatus('Không ghi được ảnh tạm để chuyển sang Photoshop.', 'error');
                            return;
                        }
                    }
                    cleanupTempFileCep(srcPathToClean);
                    setStatus('Đang áp layer Phối cảnh vào Photoshop...');
                    runPerspectiveHost(spec, function (result) {
                        applying = false;
                        el.btnOk.disabled = false;
                        if (result === 'SCCTLM_OK') {
                            closeWindow();
                        } else if (result !== 'SCCTLM_CANCEL') {
                            setStatus('Áp dụng thất bại: ' + String(result || 'Lỗi không xác định'), 'error');
                        } else {
                            setStatus('');
                        }
                    });
                } catch (err) {
                    cleanupTempFileCep(srcPathToClean);
                    applying = false;
                    el.btnOk.disabled = false;
                    setStatus('Không thể kết xuất ảnh sau khi nắn.', 'error');
                }
            }, function () {
                cleanupTempFileCep(srcPathToClean);
                applying = false;
                el.btnOk.disabled = false;
                setStatus('Không tải được ảnh gốc vào khung xử lý.', 'error');
            });
        });
    }

    // ---------- menu chuột phải ----------
    function hideContextMenu() {
        if (el.ctxMenu) el.ctxMenu.hidden = true;
    }

    function showContextMenu(line, clientX, clientY) {
        if (!el.ctxMenu || !line) return;
        el.ctxMenu.hidden = false;
        var mw = el.ctxMenu.offsetWidth || 176;
        var mh = el.ctxMenu.offsetHeight || 172;
        var x = Math.min(clientX, window.innerWidth - mw - 6);
        var y = Math.min(clientY, window.innerHeight - mh - 6);
        el.ctxMenu.style.left = Math.max(4, x) + 'px';
        el.ctxMenu.style.top = Math.max(4, y) + 'px';
    }

    function applyLineMode(mode) {
        var sel = selectedConstraint();
        if (sel && mode !== 'auto') {
            sel.mode = mode;
            if (mode !== 'arbitrary') sel.angle = null;
            resolveAndRender();
            return;
        }
        newLineMode = mode;
        preview.set({ newLineMode: newLineMode });
        refreshControls();
    }

    function deleteSelectedLine() {
        if (!selectedId || !state) return;
        state.constraints = state.constraints.filter(function (c) { return c.id !== selectedId; });
        selectedId = null;
        resolveAndRender();
    }

    function setTool(tool) {
        activeTool = tool;
        preview.set({ tool: activeTool });
        refreshControls();
    }

    function bindEvents() {
        el.toolGroup.addEventListener('click', function (ev) {
            var btn = ev.target.closest ? ev.target.closest('.pw-tool-btn') : null;
            if (!btn) return;
            setTool(btn.getAttribute('data-tool'));
        });

        el.lineGroup.addEventListener('click', function (ev) {
            var btn = ev.target.closest ? ev.target.closest('.pw-mode-btn') : null;
            if (!btn) return;
            applyLineMode(btn.getAttribute('data-line-mode'));
        });

        // Contextual hover help bar
        document.addEventListener('mouseover', function (ev) {
            var node = ev.target && ev.target.closest ? ev.target.closest('[data-help]') : null;
            el.helpText.textContent = node ? node.getAttribute('data-help') : DEFAULT_HELP;
        });

        el.modeSelect.addEventListener('change', function () {
            var val = el.modeSelect.value;
            if (P.MODES.indexOf(val) === -1) return;
            state.mode = val;
            prefs.mode = val;
            savePrefs();
            resolveAndRender();
        });

        el.scale.addEventListener('input', function () {
            state.scale = parseInt(el.scale.value, 10);
            prefs.scale = state.scale;
            resolveAndRender();
        });
        el.scale.addEventListener('change', savePrefs);

        el.curvature.addEventListener('input', function () {
            state.curvature = parseInt(el.curvature.value, 10);
            prefs.curvature = state.curvature;
            resolveAndRender();
        });
        el.curvature.addEventListener('change', savePrefs);

        Array.prototype.forEach.call(el.borderRadios, function (radio) {
            radio.addEventListener('change', function () {
                if (!radio.checked) return;
                if (P.BORDER_ACTIONS.indexOf(radio.value) === -1) return;
                prefs.borderAction = radio.value;
                savePrefs();
            });
        });

        el.togglePreview.addEventListener('change', function () {
            prefs.preview = el.togglePreview.checked;
            savePrefs();
            resolveAndRender();
        });
        el.toggleConstraints.addEventListener('change', function () {
            prefs.showConstraints = el.toggleConstraints.checked;
            savePrefs();
            resolveAndRender();
        });
        el.toggleMesh.addEventListener('change', function () {
            prefs.showMesh = el.toggleMesh.checked;
            savePrefs();
            resolveAndRender();
        });

        el.ctxMenu.addEventListener('click', function (ev) {
            var item = ev.target.closest ? ev.target.closest('.pw-ctx-item') : null;
            if (!item) return;
            var mode = item.getAttribute('data-line-mode');
            var act = item.getAttribute('data-line-action');
            hideContextMenu();
            if (act === 'delete') deleteSelectedLine();
            else if (mode) applyLineMode(mode);
        });
        document.addEventListener('pointerdown', function (ev) {
            if (ev.button === 2) return;
            if (!el.ctxMenu.hidden && !el.ctxMenu.contains(ev.target)) hideContextMenu();
        });

        el.zoomIn.addEventListener('click', function () { preview.zoomIn(); });
        el.zoomOut.addEventListener('click', function () { preview.zoomOut(); });
        el.zoomFit.addEventListener('click', function () { preview.zoomFit(); });
        el.zoom100.addEventListener('click', function () { preview.zoomActual(); });
        el.delLine.addEventListener('click', deleteSelectedLine);
        el.refreshBtn.addEventListener('click', function () { syncDoc(true); });

        el.resetBtn.addEventListener('click', function () {
            prefs.mode = DEFAULT_PREFS.mode;
            prefs.scale = DEFAULT_PREFS.scale;
            prefs.curvature = DEFAULT_PREFS.curvature;
            savePrefs();
            resetState();
            preview.zoomFit();
            resolveAndRender();
            setStatus('Đã đặt lại đường ràng buộc và thông số.');
        });

        el.btnOk.addEventListener('click', applyAndClose);
        el.btnCancel.addEventListener('click', closeWindow);

        window.addEventListener('resize', function () { preview.redraw(); });

        // Keyboard shortcuts: C (constraint), P (straight), H (hand), Z (zoom), Ctrl+/- / 0 / 1, Esc (cancel)
        window.addEventListener('keydown', function (ev) {
            var tag = ev.target && ev.target.tagName;
            var inField = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
            if ((ev.ctrlKey || ev.metaKey) && (ev.key === '=' || ev.key === '+')) {
                ev.preventDefault();
                preview.zoomIn();
                return;
            }
            if ((ev.ctrlKey || ev.metaKey) && ev.key === '-') {
                ev.preventDefault();
                preview.zoomOut();
                return;
            }
            if ((ev.ctrlKey || ev.metaKey) && ev.key === '0') {
                ev.preventDefault();
                preview.zoomFit();
                return;
            }
            if ((ev.ctrlKey || ev.metaKey) && ev.key === '1') {
                ev.preventDefault();
                preview.zoomActual();
                return;
            }
            if (ev.key === 'Escape') {
                if (!el.ctxMenu.hidden) {
                    hideContextMenu();
                    return;
                }
                if (selectedId) {
                    selectedId = null;
                    resolveAndRender();
                    return;
                }
                closeWindow();
                return;
            }
            if (inField) return;
            var k = String(ev.key || '').toLowerCase();
            if (k === 'c') setTool('constraint');
            else if (k === 'p') setTool('straight');
            else if (k === 'h') setTool('hand');
            else if (k === 'z') setTool('zoom');
        });
    }

    function init() {
        P = window.scctlmFotoPerspective;
        if (!P || !window.scctlmFotoPerspectivePreview) return;
        try {
            cs = (isCep() || isUxp()) && window.CSInterface ? new window.CSInterface() : null;
        } catch (e) {
            cs = null;
        }

        el.toolGroup = document.querySelector('.pw-tool-group');
        el.lineGroup = document.querySelector('.pw-line-group');
        el.helpText = document.querySelector('.pw-help-text');
        el.refreshBtn = document.querySelector('.pw-refresh-btn');
        el.canvas = document.querySelector('.pw-canvas');
        el.loupe = document.querySelector('.pw-loupe');
        el.ctxMenu = document.querySelector('.pw-ctx-menu');
        el.btnOk = document.querySelector('.pw-btn-ok');
        el.btnCancel = document.querySelector('.pw-btn-cancel');
        el.modeSelect = document.querySelector('.pw-mode-select');
        el.scale = document.querySelector('.pw-scale');
        el.scaleValue = document.querySelector('.pw-scale-value');
        el.curvature = document.querySelector('.pw-curvature');
        el.curvatureValue = document.querySelector('.pw-curvature-value');
        el.borderRadios = document.querySelectorAll('input[name="pw-border"]');
        el.status = document.querySelector('.pw-status');
        el.zoomIn = document.querySelector('.pw-zoom-in');
        el.zoomOut = document.querySelector('.pw-zoom-out');
        el.zoomFit = document.querySelector('.pw-zoom-fit');
        el.zoom100 = document.querySelector('.pw-zoom-100');
        el.zoomReadout = document.querySelector('.pw-zoom-readout');
        el.docInfo = document.querySelector('.pw-doc-info');
        el.count = document.querySelector('.pw-count');
        el.delLine = document.querySelector('.pw-del-line');
        el.togglePreview = document.querySelector('.pw-toggle-preview');
        el.toggleConstraints = document.querySelector('.pw-toggle-constraints');
        el.toggleMesh = document.querySelector('.pw-toggle-mesh');
        el.resetBtn = document.querySelector('.pw-reset-btn');

        prefs = loadPrefs();
        preview = window.scctlmFotoPerspectivePreview.create(el.canvas, {
            loupeCanvas: el.loupe,
            onChange: function (nextState, nextSel) {
                state = nextState;
                selectedId = nextSel;
                resolveAndRender();
            },
            onContextMenu: showContextMenu,
            onViewChange: function (info) {
                if (el.zoomReadout && info && isFinite(info.zoomPercent)) {
                    el.zoomReadout.textContent = info.zoomPercent.toFixed(1) + '%';
                }
            }
        });

        resetState();
        bindEvents();
        resolveAndRender();

        // Expose lightweight test/debug hook for automated UI verification
        window.scctlmPerspectiveWindow = {
            getState: function () { return state; },
            getMesh: function () { return mesh; },
            setConstraints: function (list) {
                state.constraints = P.sanitizeConstraints(list);
                selectedId = state.constraints.length ? state.constraints[0].id : null;
                resolveAndRender();
            },
            loadTestImage: function (src, w, h, done) {
                doc = { key: 'test|' + w + '|' + h, has: true, w: w, h: h, mode: 'RGB' };
                resetState();
                loadImageSrc(src, function (img) {
                    preview.set({ image: img });
                    preview.zoomFit();
                    resolveAndRender();
                    if (done) done(true);
                }, function () {
                    if (done) done(false);
                });
            },
            setTool: setTool,
            setMode: function (mode) {
                state.mode = mode;
                el.modeSelect.value = mode;
                resolveAndRender();
            },
            setScale: function (sc) {
                state.scale = sc;
                el.scale.value = String(sc);
                resolveAndRender();
            },
            setShowMesh: function (on) {
                prefs.showMesh = !!on;
                el.toggleMesh.checked = !!on;
                resolveAndRender();
            },
            setPreview: function (on) {
                prefs.preview = !!on;
                el.togglePreview.checked = !!on;
                resolveAndRender();
            },
            showContextMenuAt: function (x, y) {
                var sel = selectedConstraint() || (state.constraints && state.constraints[0]);
                if (sel) showContextMenu(sel, x, y);
            },
            hideContextMenu: hideContextMenu,
            zoomIn: function () { preview.zoomIn(); },
            zoomOut: function () { preview.zoomOut(); },
            zoomFit: function () { preview.zoomFit(); }
        };

        ensureExtendScript(function (ok) {
            if (ok) syncDoc(true);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
}());
