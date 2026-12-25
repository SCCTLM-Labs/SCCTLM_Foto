/*
 * Tab Phối cảnh trên panel chính: thẻ khởi chạy gọn mở cửa sổ Phối cảnh cỡ lớn tách riêng
 * (CEP Modeless vn.scctlm.foto.perspective hoặc UXP Modal 1360×840) + các nút xử lý viền nhanh sau khi áp.
 */
(function () {
    'use strict';

    var PERSPECTIVE_EXT_ID = 'vn.scctlm.foto.perspective';
    var POLL_MS = 1800;
    var STATUS_MS = 3500;
    var NO_SCRIPT = 'SCCTLM_MISSING';

    var cs;
    var el = {};
    var doc = { key: '', has: false, w: 0, h: 0, mode: '' };
    var syncing = false;
    var lastSync = 0;

    function isUxp() {
        return !!(window.scctlmFotoHost && window.scctlmFotoHost.isUxp);
    }

    function status(text, isError) {
        if (!window.scctlmFotoStatus) return;
        window.scctlmFotoStatus(text, isError);
        if (!isError && text) setTimeout(function () { window.scctlmFotoStatus(''); }, STATUS_MS);
    }

    function busy() {
        return !!(window.scctlmFotoIsBusy && window.scctlmFotoIsBusy());
    }

    function parseInfo(res) {
        var parts = String(res || '').split('|');
        var w = parseInt(parts[1], 10);
        var h = parseInt(parts[2], 10);
        if (parts.length !== 4 || !(w > 0) || !(h > 0)) return null;
        return { key: parts[0] + '|' + w + '|' + h, has: true, w: w, h: h, mode: parts[3] };
    }

    function refreshDocNote() {
        if (!el.docNote) return;
        var text;
        if (!doc.has) text = 'Chưa mở ảnh trong Photoshop';
        else if (doc.mode && doc.mode !== 'RGB') text = 'Ảnh ' + doc.mode + ' (' + doc.w + ' × ' + doc.h + ') · Cần hệ màu RGB';
        else text = 'Ảnh đang mở: ' + doc.w + ' × ' + doc.h + ' px';
        el.docNote.textContent = text;
        el.docNote.classList.toggle('is-warn', doc.has && !!doc.mode && doc.mode !== 'RGB');
    }

    function syncDoc(force) {
        if (syncing || busy() || !cs) return;
        syncing = true;
        lastSync = Date.now();
        try {
            cs.evalScript('typeof $._ext_PERSPECTIVE==="object"?$._ext_PERSPECTIVE.info():"' + NO_SCRIPT + '"', function (res) {
                syncing = false;
                var next = parseInfo(res);
                if (next) {
                    doc = next;
                } else if (doc.has || force) {
                    doc = { key: '', has: false, w: 0, h: 0, mode: '' };
                }
                refreshDocNote();
            });
        } catch (e) {
            syncing = false;
            refreshDocNote();
        }
    }

    function pollSoon() {
        var card = document.querySelector('[data-card="perspective"]');
        if (!card || card.offsetParent === null) return;
        if (Date.now() - lastSync > POLL_MS) syncDoc(false);
    }

    // CEP does not report a failed requestOpenExtension to the caller, so look the extension up first.
    // An app-only update leaves the old manifest in place and Photoshop never registers the window.
    function isWindowRegistered() {
        try {
            var list = cs.getExtensions([PERSPECTIVE_EXT_ID]);
            if (!Array.isArray(list)) return true;
            return list.some(function (ext) { return ext && ext.id === PERSPECTIVE_EXT_ID; });
        } catch (e) {
            return true; // lookup unavailable: let CEP try
        }
    }

    // True when the installed manifest already declares the window and Photoshop only needs a restart.
    function manifestDeclaresWindow() {
        try {
            var file = require('path').join(window.scctlmFotoExtDir, 'CSXS', 'manifest.xml');
            return require('fs').readFileSync(file, 'utf8').indexOf('"' + PERSPECTIVE_EXT_ID + '"') >= 0;
        } catch (e) {
            return false;
        }
    }

    function openStandaloneWindow() {
        if (isUxp() && window.scctlmFotoHost && typeof window.scctlmFotoHost.openPerspectiveWindow === 'function') {
            window.scctlmFotoHost.openPerspectiveWindow();
            return;
        }
        if (window.__adobe_cep__ && cs && typeof cs.requestOpenExtension === 'function') {
            if (!isWindowRegistered()) {
                status(manifestDeclaresWindow()
                    ? 'Hãy khởi động lại Photoshop để dùng cửa sổ Phối cảnh.'
                    : 'Bản cài thiếu cửa sổ Phối cảnh. Hãy cài lại bằng bộ cài mới từ trang GitHub của SCCTLM_Foto.', true);
                return;
            }
            try {
                cs.requestOpenExtension(PERSPECTIVE_EXT_ID, '');
                status('Đã mở cửa sổ Phối cảnh lớn');
                return;
            } catch (e) {
                status('Không mở được cửa sổ Phối cảnh. Hãy khởi động lại Photoshop sau khi cập nhật.', true);
                return;
            }
        }
        // Fallback khi mở ngoài Photoshop (trình duyệt kiểm thử)
        try {
            var win = window.open('perspective.html', 'scctlm-perspective', 'width=1360,height=840,resizable=yes');
            if (win) {
                status('Đã mở cửa sổ Phối cảnh (chế độ xem trước trình duyệt)');
                return;
            }
        } catch (e) { /* ignore */ }
        status('Cửa sổ Phối cảnh lớn hoạt động trong Photoshop (CEP/UXP).', true);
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
            crop: null
        };
        window.scctlmFotoRunPerspective(spec, function (result) {
            if (result === 'SCCTLM_OK') {
                status(action === 'genFillSelect'
                    ? '✓ Đã chọn viền trong suốt (+3px) — bấm Generative Fill ngay'
                    : action === 'contentAware'
                        ? '✓ Đã lấp viền trong suốt bằng Content-Aware Fill'
                        : '✓ Đã cắt gọn bỏ viền trong suốt');
            }
        });
    }

    window.scctlmFotoInitPerspective = function () {
        var root = document.querySelector('.persp');
        if (!root || !window.CSInterface) return;
        cs = new window.CSInterface();

        el.docNote = root.querySelector('.persp-doc');
        el.refresh = root.querySelector('.persp-refresh');
        el.openBtn = root.querySelector('.persp-open-window');

        el.refresh.addEventListener('click', function () {
            if (syncing || busy()) return;
            syncDoc(true);
        });

        el.openBtn.addEventListener('click', openStandaloneWindow);

        Array.prototype.forEach.call(root.querySelectorAll('.persp-quick-btn'), function (btn) {
            btn.addEventListener('click', function () {
                runQuickBorder(btn.getAttribute('data-quick-border'));
            });
        });

        document.addEventListener('card-shown', function (event) { if (event.detail.card === 'perspective') syncDoc(false); });
        window.addEventListener('focus', pollSoon);
        root.addEventListener('mouseenter', pollSoon);
        refreshDocNote();
    };
}());
