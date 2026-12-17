/*
 * Tab Phối cảnh (Adaptive Wide Angle): điều phối UI, bộ giải lưới (js/perspective-geometry.js),
 * khung xem trước WebGL/Canvas + kính lúp (js/perspective-preview.js), và quy trình áp dụng
 * ảnh độ phân giải gốc + xử lý viền trong suốt sang Photoshop (CEP jsx/perspective-draw.jsx & UXP uxp/ps/perspective.js).
 */
(function () {
    'use strict';

    var STORE_KEY = 'scctlmFotoPerspectiveAwa';
    var DEFAULT_W = 3000;
    var DEFAULT_H = 2000;
    var THUMB_SIDE = 1024;
    var POLL_MS = 1800;
    var STATUS_MS = 3500;
    var NO_SCRIPT = 'SCCTLM_MISSING';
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
    var doc = { key: '', has: false, w: DEFAULT_W, h: DEFAULT_H, mode: '' };
    var syncing = false;
    var applying = false;
    var lastSync = 0;

    function isUxp() {
        return !!(window.scctlmFotoHost && window.scctlmFotoHost.isUxp);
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

    function status(text, isError) {
        if (!window.scctlmFotoStatus) return;
        window.scctlmFotoStatus(text, isError);
        if (!isError && text) setTimeout(function () { window.scctlmFotoStatus(''); }, STATUS_MS);
    }

    function busy() {
        return applying || !!(window.scctlmFotoIsBusy && window.scctlmFotoIsBusy());
    }

    function fileUrl(p) {
        var clean = String(p).replace(/\\/g, '/');
        return (clean.charAt(0) === '/' ? 'file://' : 'file:///') + encodeURI(clean) + '?t=' + Date.now();
    }

    function paintSlider(slider, output, text) {
        var span = Number(slider.max) - Number(slider.min);
        slider.style.setProperty('--fill', ((Number(slider.value) - Number(slider.min)) / span * 100) + '%');
        output.textContent = text;
    }

    function setPressed(container, selector, attr, value) {
        Array.prototype.forEach.call(container.querySelectorAll(selector), function (btn) {
            var on = btn.getAttribute(attr) === String(value);
            btn.classList.toggle('is-active', on);
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
    }

    function selectedConstraint() {
        if (!state || !selectedId) return null;
        for (var i = 0; i < state.constraints.length; i += 1) {
            if (state.constraints[i].id === selectedId) return state.constraints[i];
        }
        return null;
    }

    function refreshControls() {
        setPressed(el.modeGroup, '.persp-opt', 'data-value', state.mode);
        setPressed(el.borderGroup, '.persp-border-opt', 'data-value', prefs.borderAction);
        el.scale.value = String(state.scale);
        paintSlider(el.scale, el.scaleValue, state.scale + '%');
        el.curvature.value = String(state.curvature);
        paintSlider(el.curvature, el.curvatureValue, String(state.curvature));
        el.togglePreview.checked = prefs.preview;
        el.toggleConstraints.checked = prefs.showConstraints;
        el.toggleMesh.checked = prefs.showMesh;

        var sel = selectedConstraint();
        var activeChip = sel ? sel.mode : newLineMode;
        setPressed(el.lineModes, '.persp-mode-chip', 'data-line-mode', activeChip);
        el.count.textContent = state.constraints.length + ' đường';
        el.delLine.disabled = !sel;
    }

    function refreshDocNote() {
        var text;
        if (!doc.has) text = 'Chưa mở ảnh · Đang dùng ảnh mẫu (' + doc.w + ' × ' + doc.h + ')';
        else if (doc.mode && doc.mode !== 'RGB') text = 'Ảnh ' + doc.mode + ' (' + doc.w + ' × ' + doc.h + ') · Cần hệ màu RGB';
        else text = 'Ảnh đang mở: ' + doc.w + ' × ' + doc.h + ' px';
        el.docNote.textContent = text;
        el.docNote.classList.toggle('is-warn', doc.has && !!doc.mode && doc.mode !== 'RGB');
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
            newLineMode: newLineMode
        });
        refreshControls();
        refreshDocNote();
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
        cs.evalScript('typeof $._ext_PERSPECTIVE==="object"?$._ext_PERSPECTIVE.thumbnail(' + THUMB_SIDE + '):"' + NO_SCRIPT + '"', function (res) {
            if (wanted !== doc.key) return;
            var raw = String(res || '');
            if (raw.charAt(0) === '{') {
                try {
                    var parsed = JSON.parse(raw);
                    if (parsed && parsed.dataUrl) {
                        loadImageSrc(parsed.dataUrl, function (img) {
                            if (wanted === doc.key) preview.set({ image: img });
                        });
                    }
                } catch (e) { /* ignore */ }
                return;
            }
            var parts = raw.split('|');
            if (parts.length !== 4) return;
            loadImageSrc(fileUrl(parts[0]), function (img) {
                if (wanted === doc.key) preview.set({ image: img });
            }, function () {
                if (wanted === doc.key) preview.set({ image: null });
            });
        });
    }

    function syncDoc(force, done) {
        if (syncing || busy()) { if (done) done(false); return; }
        syncing = true;
        lastSync = Date.now();
        try {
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
                } else if (next && next.mode !== doc.mode) {
                    refreshDocNote();
                }
                if (done) done(changed);
            });
        } catch (e) {
            syncing = false;
            if (done) done(false);
        }
    }

    function pollSoon() {
        var pane = document.querySelector('.tab-pane[data-tab="perspective"]');
        if (!pane || pane.hidden) return;
        if (Date.now() - lastSync > POLL_MS) syncDoc(false);
    }

    // ---------- ghi file PNG tạm ở CEP (Node fs hoặc cep.fs) ----------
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

    // ---------- áp dụng độ phân giải gốc sang Photoshop ----------
    function applyWarp() {
        if (busy() || el.create.disabled) return;
        if (!doc.has) {
            status('Hãy mở một ảnh trong Photoshop trước khi áp dụng.', true);
            return;
        }
        applying = true;
        el.create.disabled = true;
        status('Đang xuất ảnh gốc và nắn phối cảnh độ phân giải cao...');

        cs.evalScript('typeof $._ext_PERSPECTIVE==="object"?$._ext_PERSPECTIVE.exportFull():"' + NO_SCRIPT + '"', function (res) {
            var raw = String(res || '');
            if (!raw || raw === NO_SCRIPT || raw === 'SCCTLM_NO_DOCUMENT' || raw.indexOf('SCCTLM_ERROR') === 0) {
                applying = false;
                el.create.disabled = false;
                status('Không xuất được ảnh gốc từ Photoshop. Hãy thử làm mới.', true);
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
                el.create.disabled = false;
                status('Dữ liệu ảnh gốc không hợp lệ. Hãy thử lại.', true);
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
                            el.create.disabled = false;
                            status('Không ghi được ảnh tạm để chuyển sang Photoshop.', true);
                            return;
                        }
                    }
                    cleanupTempFileCep(srcPathToClean);
                    window.scctlmFotoRunPerspective(spec, function (result) {
                        applying = false;
                        el.create.disabled = false;
                        if (result === 'SCCTLM_OK') {
                            var msg = prefs.borderAction === 'genFillSelect'
                                ? '✓ Đã áp phối cảnh và chọn sẵn viền cho Generative Fill'
                                : prefs.borderAction === 'contentAware'
                                    ? '✓ Đã áp phối cảnh và lấp viền Content-Aware'
                                    : prefs.borderAction === 'autoCrop'
                                        ? '✓ Đã áp phối cảnh và cắt gọn nội tiếp'
                                        : '✓ Đã tạo layer Phối cảnh (AWA)';
                            status(msg);
                        }
                    });
                } catch (err) {
                    cleanupTempFileCep(srcPathToClean);
                    applying = false;
                    el.create.disabled = false;
                    status('Không thể kết xuất ảnh sau khi nắn. Hãy giảm kích thước ảnh hoặc thử lại.', true);
                }
            }, function () {
                cleanupTempFileCep(srcPathToClean);
                applying = false;
                el.create.disabled = false;
                status('Không tải được ảnh gốc vào khung xử lý.', true);
            });
        });
    }

    function runQuickBorder(action) {
        if (busy()) return;
        if (!doc.has) {
            status('Hãy mở ảnh trong Photoshop trước khi xử lý viền.', true);
            return;
        }
        var spec = {
            action: 'border',
            borderAction: action,
            crop: (action === 'autoCrop' && mesh) ? P.computeInscribedCrop(mesh) : null
        };
        window.scctlmFotoRunPerspective(spec, function (result) {
            if (result === 'SCCTLM_OK') {
                status(action === 'genFillSelect'
                    ? '✓ Đã chọn viền trong suốt (+3px) — bấm Generative Fill ngay'
                    : action === 'contentAware'
                        ? '✓ Đã lấp viền trong suốt bằng Content-Aware Fill'
                        : '✓ Đã cắt gọn nội tiếp');
            }
        });
    }

    // ---------- menu chuột phải ----------
    function hideContextMenu() {
        if (el.ctxMenu) el.ctxMenu.hidden = true;
    }

    function showContextMenu(line, clientX, clientY) {
        if (!el.ctxMenu || !line) return;
        el.ctxMenu.hidden = false;
        var mw = el.ctxMenu.offsetWidth || 160;
        var mh = el.ctxMenu.offsetHeight || 168;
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

    // ---------- gắn sự kiện ----------
    function bind(root) {
        el.modeGroup.addEventListener('click', function (ev) {
            var btn = ev.target.closest ? ev.target.closest('.persp-opt') : null;
            if (!btn) return;
            var val = btn.getAttribute('data-value');
            if (P.MODES.indexOf(val) === -1) return;
            state.mode = val;
            prefs.mode = val;
            savePrefs();
            resolveAndRender();
        });

        el.borderGroup.addEventListener('click', function (ev) {
            var btn = ev.target.closest ? ev.target.closest('.persp-border-opt') : null;
            if (!btn) return;
            var val = btn.getAttribute('data-value');
            if (P.BORDER_ACTIONS.indexOf(val) === -1) return;
            prefs.borderAction = val;
            savePrefs();
            refreshControls();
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

        el.lineModes.addEventListener('click', function (ev) {
            var btn = ev.target.closest ? ev.target.closest('.persp-mode-chip') : null;
            if (!btn) return;
            applyLineMode(btn.getAttribute('data-line-mode'));
        });

        el.delLine.addEventListener('click', deleteSelectedLine);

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
            var item = ev.target.closest ? ev.target.closest('.persp-ctx-item') : null;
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

        Array.prototype.forEach.call(root.querySelectorAll('.persp-quick-btn'), function (btn) {
            btn.addEventListener('click', function () {
                runQuickBorder(btn.getAttribute('data-quick-border'));
            });
        });

        el.refresh.addEventListener('click', function () {
            if (syncing || busy()) return;
            syncDoc(true);
        });

        el.expand.addEventListener('click', function () {
            var on = !root.classList.contains('is-expanded');
            root.classList.toggle('is-expanded', on);
            el.expand.setAttribute('aria-pressed', on ? 'true' : 'false');
            setTimeout(function () { preview.redraw(); }, 20);
        });

        el.reset.addEventListener('click', function () {
            prefs.mode = DEFAULT_PREFS.mode;
            prefs.scale = DEFAULT_PREFS.scale;
            prefs.curvature = DEFAULT_PREFS.curvature;
            savePrefs();
            resetState();
            resolveAndRender();
            status('Đã đặt lại đường ràng buộc và thông số');
        });

        el.create.addEventListener('click', applyWarp);

        var tabButton = document.querySelector('.tab-button[data-tab="perspective"]');
        if (tabButton) {
            tabButton.addEventListener('click', function () {
                setTimeout(function () { preview.redraw(); syncDoc(false); }, 0);
            });
        }
        window.addEventListener('focus', pollSoon);
        window.addEventListener('resize', function () { preview.redraw(); });
        root.addEventListener('mouseenter', pollSoon);
    }

    window.scctlmFotoInitPerspective = function () {
        var root = document.querySelector('.persp');
        P = window.scctlmFotoPerspective;
        if (!root || !P || !window.scctlmFotoPerspectivePreview || !window.CSInterface) return;
        cs = new window.CSInterface();

        el.docNote = root.querySelector('.persp-doc');
        el.refresh = root.querySelector('.persp-refresh');
        el.expand = root.querySelector('.persp-expand');
        el.reset = root.querySelector('.persp-reset');
        el.canvas = root.querySelector('.persp-canvas');
        el.loupe = root.querySelector('.persp-loupe');
        el.ctxMenu = root.querySelector('.persp-ctx-menu');
        el.lineModes = root.querySelector('.persp-line-modes');
        el.count = root.querySelector('.persp-count');
        el.delLine = root.querySelector('.persp-del-line');
        el.togglePreview = root.querySelector('.persp-toggle-preview');
        el.toggleConstraints = root.querySelector('.persp-toggle-constraints');
        el.toggleMesh = root.querySelector('.persp-toggle-mesh');
        el.modeGroup = root.querySelector('.persp-segment[data-key="mode"]');
        el.scale = root.querySelector('.persp-scale');
        el.scaleValue = root.querySelector('.persp-scale-value');
        el.curvature = root.querySelector('.persp-curvature');
        el.curvatureValue = root.querySelector('.persp-curvature-value');
        el.borderGroup = root.querySelector('.persp-border-grid');
        el.create = root.querySelector('.persp-create');

        prefs = loadPrefs();
        preview = window.scctlmFotoPerspectivePreview.create(el.canvas, {
            loupeCanvas: el.loupe,
            onChange: function (nextState, nextSel) {
                state = nextState;
                selectedId = nextSel;
                resolveAndRender();
            },
            onContextMenu: showContextMenu
        });

        resetState();
        bind(root);
        resolveAndRender();
    };
}());
