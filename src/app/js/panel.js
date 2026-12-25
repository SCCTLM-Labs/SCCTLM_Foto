/* SCCTLM_Foto bridge: explicit command namespace, loader readiness, host error details. */
(function () {
    'use strict';

    var cs = new CSInterface();
    var PANEL_MIN_WIDTH = 260;
    var ready = false;
    var busy = false;
    window.scctlmFotoIsBusy = function () { return busy; };

    // Hộp thoại chung (js/dialog.js); alert/confirm của trình duyệt chỉ là đường lui nếu hộp thoại chưa nạp được
    function notify(title, message) {
        if (window.scctlmFotoDialog) return window.scctlmFotoDialog({ title: title, message: message, tone: 'error' });
        alert(title + '\n' + message);
        return Promise.resolve(true);
    }
    // Mọi lỗi hiện cho người dùng đi qua js/error-messages.js: câu tiếng Việt kèm việc cần làm, không bao giờ là mã hay chuỗi thô
    // Nếu error-messages.js không nạp được (cài thiếu file, cập nhật dở) vẫn phải có câu rõ ràng, không được ném TypeError
    var MISSING_HELPER = 'Một số file của plugin không nạp được nên chưa hiện được chi tiết lỗi. Hãy cài lại bằng bộ cài SCCTLM_Foto.';
    function reportError(raw, ctx) {
        if (!window.scctlmFotoErrors) return notify('Plugin chưa khởi động đủ', MISSING_HELPER);
        var result = window.scctlmFotoErrors.explain(raw, ctx);
        return notify(result.title, result.message + '\n\n' + result.action);
    }
    function errorLine(raw, ctx) {
        return window.scctlmFotoErrors ? window.scctlmFotoErrors.line(raw, ctx) : MISSING_HELPER;
    }
    window.scctlmFotoReportError = reportError;
    window.scctlmFotoErrorLine = errorLine;
    // Tên nút người dùng thấy (từ index.html) cho lệnh doa/ext; rơi về nhãn của loại lệnh nếu không phải nút onclick
    function buttonLabel(kind, name) {
        var wanted = (kind === 'doa' ? 'doa' : 'onClickButton') + "('" + name + "')";
        var buttons = document.querySelectorAll('button[onclick]');
        for (var i = 0; i < buttons.length; i += 1) {
            if (buttons[i].getAttribute('onclick') !== wanted) continue;
            var label = buttons[i].querySelector('span');
            return label ? label.textContent : (buttons[i].textContent || '').trim();
        }
        return COMMANDS[kind] && COMMANDS[kind].label ? COMMANDS[kind].label : '';
    }
    function ask(title, message, confirmText, cancelText) {
        if (window.scctlmFotoDialog) return window.scctlmFotoDialog({ title: title, message: message, confirmText: confirmText, cancelText: cancelText });
        return Promise.resolve(window.confirm(title + '\n\n' + message));
    }
    window.scctlmFotoReload = function () {
        if (busy) return false;
        window.location.reload(true);
        return true;
    };

    // Bundled preset file names: plain characters only, so a name can never
    // climb out of /presets or break out of the generated JS string.
    var PRESET_FILE = /^[A-Za-z0-9 _()-]+(\.[A-Za-z0-9 _()-]+)*\.xmp$/i;
    // Colour mix: "group/NNN:opacity" entries (max 4), see jsx/color-mix.jsx.
    var COLOR_MIX = /^[a-z]+\/\d{3}:\d{1,3}(,[a-z]+\/\d{3}:\d{1,3}){0,3}$/;
    var HEX_COLOR = /^#[0-9a-f]{6}$/i;
    // Action đi kèm panel: "file.atn\tbộ\tAction" (xem jsx/action-set-import.jsx, js/create-action-buttons.js)
    var BUNDLED_ACTION = /^[A-Za-z0-9 _()-]+(\.[A-Za-z0-9 _()-]+)*\.atn\t[A-Za-z0-9 _()-]+\t[A-Za-z0-9 _()-]+$/i;
    // Danh sách phím tắt Play Action: mỗi dòng "phím\tbộ\tAction" (xem jsx/action-shortcut-setup.jsx).
    // Rỗng = xoá hết phím. Tên Action không được chứa ký tự điều khiển.
    var SHORTCUT_LIST = {
        test: function (text) {
            return text === '' || String(text).split('\n').every(function (line) {
                var f = line.split('\t');
                return f.length === 3 && /^(Ctrl\+)?(Shift\+)?F([2-9]|1[0-2])$/.test(f[0]) &&
                    f[1] !== '' && f[2] !== '' && !/[\x00-\x1f]/.test(f[1] + f[2]);
            });
        }
    };

    // Lệnh tạo layer retouch: Trước / Sau (jsx/before-after.jsx) ghi nhớ layer mới của các lệnh này.
    // Không tính Hàng loạt (BA, xử lý nhiều ảnh), Chữ / Logo, Brush, Mở RAW, BUGFIX và chính nút Trước / Sau.
    var TRACKED_EXT = /^(DS|WT|RE|DB|SE|LS|BTNPFSD2|TC|SH)$/;
    // Lệnh dựng lại hoặc gộp ảnh (khung EXIF, watermark, artboard, Hàng loạt, Chữ / Logo) không ghi layer nhưng phải hiện lại
    // layer đang ẩn bởi Trước / Sau, nếu không Flatten / Merge sẽ làm mất kết quả retouch.
    function restoresHidden(kind, name) {
        return kind === 'frame' || kind === 'wm' || kind === 'artboard' || (kind === 'ext' && (name === 'BA' || name === 'WM'));
    }
    function tracksLayers(kind, name) {
        return kind === 'doa' || kind === 'preset' || kind === 'colormix' || kind === 'play' || (kind === 'ext' && TRACKED_EXT.test(name));
    }

    // Mỗi loại lệnh: valid() kiểm tên/spec, target là hàm ExtendScript được gọi, label là tên hiện trong thông báo lỗi.
    // passName: truyền chính name (đã kiểm) làm tham số; không thì chỉ truyền arg màu (nếu có).
    // anyDocument: chạy được khi chưa mở ảnh.
    var IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
    var COMMANDS = {
        doa: { valid: function (name) { return IDENT.test(name); },
            target: function (name) { return '$.scctlmFotoCommands[' + JSON.stringify(name) + ']'; } },
        ext: { valid: function (name) { return IDENT.test(name); },
            target: function (name) { return '$._ext_' + name + '.run'; } },
        preset: { valid: function (name) { return PRESET_FILE.test(name); }, target: '$.scctlmFotoApplyBundledXmp', passName: true, label: 'Preset' },
        colormix: { valid: function (name) { return COLOR_MIX.test(name); }, target: '$.scctlmFotoApplyColorMix', passName: true, label: 'Áp màu' },
        play: { valid: function (name) { return BUNDLED_ACTION.test(name); }, target: '$.scctlmFotoPlayBundledAction', passName: true, label: 'Action' },
        ensure: { valid: function (name) { return BUNDLED_ACTION.test(name); }, target: '$.scctlmFotoEnsureBundledAction', passName: true, label: 'Action', anyDocument: true },
        // name đã qua kiểm tra; riêng danh sách phím tắt (nhiều dòng, tên Action tuỳ ý) không được
        // chèn thô vào mã ExtendScript hay thông báo → dùng nhãn cố định
        shortcut: { valid: function (name) { return SHORTCUT_LIST.test(name); }, target: '$.scctlmFotoShortcutSetup.install', passName: true, label: 'Phím tắt Action', anyDocument: true },
        artboard: { valid: function (name) { return window.scctlmFotoArtboard.spec.test(name); }, target: '$._ext_ARTBOARD.run', passName: true, label: 'Artboard', anyDocument: true },
        frame: { valid: function (name) { return window.scctlmFotoExifFrame.spec.test(name); }, target: '$._ext_EXIFFRAME.run', passName: true, label: 'Watermark' },
        wm: { valid: function (name) { return window.scctlmFotoWmSpec.plan.test(name); }, target: '$._ext_WMDRAW.run', passName: true, label: 'Watermark' },
        // Lưới phối cảnh: spec đã qua window.scctlmFotoPerspective.spec; vẽ bằng jsx/perspective-draw.jsx. Không nằm trong Trước / Sau (lưới là guide, không phải retouch)
        persp: { valid: function (name) { return window.scctlmFotoPerspective.spec.test(name); }, target: '$._ext_PERSPECTIVE.run', passName: true, label: 'Phối cảnh' },
        // Lưới 3D: các nét vector đã qua window.scctlmFotoBoxGridSpec.test; vẽ bằng jsx/box-grid.jsx
        boxgrid: { valid: function (name) { return window.scctlmFotoBoxGridSpec.test(name); }, target: '$._ext_BOXGRID.run', passName: true, label: 'Lưới 3D' }
    };
    // Only WM (its own batch dialog), BPP/BPPRESET (brush setup), OPENRAW (opens the image) and BUGFIX run without an open image;
    // BA processes every open document, so it needs at least one.
    var NO_DOCUMENT_NAMES = /^(WM|BPP|BPPRESET|OPENRAW|BUGFIX)$/;

    // done(res): tuỳ chọn, gọi sau khi Photoshop chạy xong (res = "SCCTLM_OK" / "SCCTLM_CANCEL" / lỗi)
    // arg: tuỳ chọn, màu "#rrggbb" truyền cho lệnh $._ext_<name>.run
    function run(kind, name, done, arg) {
        var command = COMMANDS.hasOwnProperty(kind) ? COMMANDS[kind] : null;
        if (!command || !command.valid(name) || (arg !== undefined && !HEX_COLOR.test(arg))) { if (done) done('SCCTLM_INVALID'); return; }
        if (!ready) {
            notify('Photoshop chưa sẵn sàng', 'Lõi Photoshop chưa sẵn sàng. Hãy đóng và mở lại panel.');
            if (done) done('SCCTLM_NOT_READY');
            return;
        }
        if (busy) { if (done) done('SCCTLM_BUSY'); return; }
        busy = true;
        document.body.classList.add('is-busy');
        // Trạng thái bận / xong / lỗi trên chính nút vừa bấm (js/button-flow.js)
        var flow = window.scctlmFotoButtonFlow ? window.scctlmFotoButtonFlow.begin() : null;
        var endFlow = function (res) { if (flow) window.scctlmFotoButtonFlow.end(flow, res); };
        var host = window.scctlmFotoHost;
        var finishRun = function (res) {
            busy = false;
            document.body.classList.remove('is-busy');
            // Trước done(): lệnh nối tiếp gọi trong done() vẫn nằm chung vòng đời của nút
            endFlow(res);
            if (res === 'SCCTLM_NO_DOCUMENT') {
                notify('Chưa mở ảnh', 'Hãy mở ảnh trong Photoshop trước khi chạy lệnh.');
            } else if (res !== 'SCCTLM_OK' && res !== 'SCCTLM_CANCEL' && res !== 'SCCTLM_EXISTS') {
                reportError(res, { source: 'command', label: buttonLabel(kind, name) });
            }
            if (window.scctlmFotoRefreshBeforeAfter) window.scctlmFotoRefreshBeforeAfter();
            if (done) done(res);
        };
        if (host && host.isUxp && typeof host.run === 'function') {
            try {
                host.run(kind, name, arg, finishRun);
            } catch (e) {
                busy = false;
                document.body.classList.remove('is-busy');
                endFlow('SCCTLM_ERROR');
                reportError(e, { source: 'cep' });
                if (done) done('SCCTLM_ERROR');
            }
            return;
        }
        var target = typeof command.target === 'function' ? command.target(name) : command.target;
        var args = command.passName ? JSON.stringify(name) : arg !== undefined ? JSON.stringify(arg) : '';
        var label = command.label || name;
        var code = '(function(){var d=app.displayDialogs,u=app.preferences.rulerUnits;' +
            'try{' + (!command.anyDocument && !NO_DOCUMENT_NAMES.test(name) ?
                'if(!app.documents.length)return "SCCTLM_NO_DOCUMENT";' : '') +
            (window.scctlmFotoColorMode && window.scctlmFotoColorMode.needsRgb(kind, name) ? window.scctlmFotoColorMode.preflightCode(kind, name) : '') +
            'if(typeof ' + target + '!=="function")throw new Error("Missing command: ' + label + '");' +
            (restoresHidden(kind, name) ? 'if(app.documents.length&&$._ext_BEFOREAFTER)$._ext_BEFOREAFTER.' + (kind === 'ext' ? 'ensureShownAll' : 'ensureShown') + '();' : '') +
            (tracksLayers(kind, name) ? 'var ba=null;try{ba=$._ext_BEFOREAFTER.before();}catch(e){}' : '') +
            'var r=' + target + '(' + args + ');' +
            (tracksLayers(kind, name) ? 'if(ba&&r!=="SCCTLM_EXISTS"){try{$._ext_BEFOREAFTER.after(ba);}catch(e){}}' : '') +
            'return r==="SCCTLM_EXISTS"?r:"SCCTLM_OK";}catch(e){if(e.number===8007)return "SCCTLM_CANCEL";' +
            'return "SCCTLM_ERROR#"+e.number+": "+e+"\\nFile: "+e.fileName+"\\nLine: "+e.line;}' +
            'finally{app.displayDialogs=d;app.preferences.rulerUnits=u;}}())';
        try {
            cs.evalScript(code, finishRun);
        } catch (e) {
            busy = false;
            document.body.classList.remove('is-busy');
            endFlow('SCCTLM_ERROR');
            reportError(e, { source: 'cep' });
            if (done) done('SCCTLM_ERROR');
        }
    }

    // --- API cho index.html ---
    window.doa = function (name) { run('doa', name); };
    window.onClickButton = function (name) { run('ext', name); };
    window.scctlmFotoApplyPreset = function (fileName) { run('preset', fileName); };
    // spec "fuji/001:60,dazz/003:40": mỗi màu 1 layer, độ mờ theo %, xem js/color-presets.js
    window.scctlmFotoApplyColorMix = function (spec, done) { run('colormix', spec, done); };
    // spec "file.atn<TAB>bộ<TAB>Action": nạp bộ Action đi kèm nếu Photoshop chưa có (ensure), rồi chạy nó (play)
    window.scctlmFotoEnsureAction = function (spec, done) { run('ensure', spec, done); };
    window.scctlmFotoPlayAction = function (spec, done) { run('play', spec, done); };
    // Gọi từ js/shortcut-key-capture.js sau khi người dùng ấn phím
    window.scctlmFotoSetupShortcut = function (list, done) { run('shortcut', list, done); };
    // spec đã qua window.scctlmFotoArtboard.spec; tạo artboard bằng jsx/artboard-create.jsx
    window.scctlmFotoRunArtboard = function (spec, done) { run('artboard', spec, done); };
    // Cầu nối riêng cho tab Lưới (info trả JSON không bật popup lỗi; apply/clear/applyLayout kiểm tra hợp lệ)
    window.scctlmFotoLayoutGrid = function (action, payload, done) {
        var finish = typeof done === 'function' ? done : function () {};
        var check = window.GridEngine && window.GridEngine.validateAction
            ? window.GridEngine.validateAction(action, payload)
            : { ok: /^(info|apply|clear|applyLayout|readText|selectionSize|resizeArtboards|setColorSpace)$/.test(String(action || '')) };
        if (!check.ok) { finish({ ok: false, reason: 'invalid' }); return; }
        var isMut = action !== 'info' && action !== 'readText' && action !== 'selectionSize';
        if (window.scctlmFotoHost && window.scctlmFotoHost.isUxp) {
            if (isMut && busy) { finish({ ok: false, reason: 'busy' }); return; }
            if (isMut) busy = true;
            try {
                window.scctlmFotoHost.run('layoutgrid', action, payload, function (result) {
                    if (isMut) busy = false;
                    finish(result);
                });
            } catch (e) {
                if (isMut) busy = false;
                finish({ ok: false, reason: 'error' });
            }
            return;
        }
        if (!ready) { finish({ ok: false, reason: 'offline' }); return; }
        if (isMut && busy) { finish({ ok: false, reason: 'busy' }); return; }
        var serialized = (payload === undefined || payload === null)
            ? ''
            : JSON.stringify(payload).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
        var call = '$._ext_LAYOUTGRID.' + action + '(' + serialized + ')';
        if (isMut) busy = true;
        try {
            cs.evalScript(call, function (result) {
                if (isMut) busy = false;
                finish(result);
            });
        } catch (e) {
            if (isMut) busy = false;
            finish({ ok: false, reason: 'error' });
        }
    };
    // spec đã qua window.scctlmFotoExifFrame.spec; vẽ khung bằng jsx/exif-frame.jsx
    window.scctlmFotoRunFrame = function (spec, done) { run('frame', spec, done); };
    // kế hoạch đã qua window.scctlmFotoWmSpec.plan; vẽ watermark mẫu gốc bằng jsx/wm-draw.jsx
    window.scctlmFotoRunWm = function (plan, done) { run('wm', plan, done); };
    // spec đã qua window.scctlmFotoPerspective.spec; vẽ nhóm layer lưới phối cảnh bằng jsx/perspective-draw.jsx
    window.scctlmFotoRunPerspective = function (spec, done) { run('persp', spec, done); };
    window.scctlmFotoRunBoxGrid = function (spec, done) { run('boxgrid', spec, done); };
    // Cho module khác (js/brush-setup-controls.js, js/rim-color-controls.js) chạy lệnh $._ext_<name> và nhận kết quả
    window.scctlmFotoRunCommand = function (name, done, arg) { run('ext', name, done, arg); };

    // One button per .xmp dropped into /presets, labelled with the file name.
    function renderPresets() {
        var grid = document.querySelector('.preset-grid');
        if (!grid || !window.cep || !window.cep.fs || !base) return;
        var listing = window.cep.fs.readdir(base + '/presets');
        if (listing.err) return;
        listing.data.filter(function (file) { return PRESET_FILE.test(file); }).sort().forEach(function (file) {
            var button = document.createElement('button');
            var label = file.replace(/\.xmp$/i, '');
            button.className = 'ba-preset';
            button.title = 'Áp nhanh preset ' + label;
            button.textContent = label;
            button.onclick = function () { window.scctlmFotoApplyPreset(file); };
            grid.appendChild(button);
        });
    }

    // Giữ nguyên chiều cao khung người dùng đang đặt: đổi theo nội dung làm panel co lại, không lấp hết cột panel.
    // Photoshop nhớ bề rộng cũ của panel: chỉ nâng lên tối thiểu PANEL_MIN_WIDTH (khớp MinSize trong manifest)
    function fitHeight() {
        if (!window.__adobe_cep__ || !window.innerHeight || window.innerWidth >= PANEL_MIN_WIDTH) return;
        cs.resizeContent(PANEL_MIN_WIDTH, window.innerHeight);
    }

    // --- Cập nhật từ GitHub Release (logic trong js/github-updater.js) ---
    var release = null;
    var toastHideTimer = 0;
    function reducedMotion() {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
    // Đo chiều cao footer dính đang hiện để toast nổi không che nút chính
    function toastOffset() {
        var toast = document.querySelector('.panel-toast');
        if (!toast || !toast.style || !toast.style.setProperty) return;
        var footers = document.querySelectorAll('.ab-footer, .persp-footer, .ef-footer');
        var bottom = 8;
        for (var i = 0; i < footers.length; i += 1) {
            var rect = footers[i].getBoundingClientRect ? footers[i].getBoundingClientRect() : null;
            if (rect && rect.height > 0 && rect.width > 0) {
                bottom = Math.ceil(rect.height) + 8;
                break;
            }
        }
        toast.style.setProperty('--toast-bottom', bottom + 'px');
    }
    function status(text, isError) {
        var box = document.querySelector('.panel-status');
        if (!box) return;
        var toast = document.querySelector('.panel-toast');
        clearTimeout(toastHideTimer);
        box.textContent = text || '';
        box.className = 'panel-status' + (isError ? ' is-error' : '');
        if (!toast) {
            box.hidden = !text;
            return;
        }
        if (text) {
            toast.setAttribute('data-kind', isError ? 'error' : 'info');
            toastOffset();
            var wasHidden = toast.hidden;
            toast.hidden = false;
            if (wasHidden && !reducedMotion() && window.requestAnimationFrame) {
                toast.classList.remove('is-in');
                window.requestAnimationFrame(function () { if (!toast.hidden) toast.classList.add('is-in'); });
            } else {
                toast.classList.add('is-in');
            }
            return;
        }
        toast.classList.remove('is-in');
        if (reducedMotion()) {
            toast.hidden = true;
        } else {
            toastHideTimer = setTimeout(function () { if (!box.textContent) toast.hidden = true; }, 200);
        }
    }
    var toastClose = document.querySelector && document.querySelector('.panel-toast-close');
    if (toastClose) toastClose.addEventListener('click', function () { status(''); });
    window.scctlmFotoStatus = status;
    window.scctlmFotoToastOffset = toastOffset;
    window.scctlmFotoFitHeight = fitHeight;
    window.scctlmFotoFlashStatus = flashStatus;
    // Thông báo ngắn, tự ẩn nếu chưa bị thông báo khác thay
    var flashTimer = 0;
    function flashStatus(text) {
        status(text);
        clearTimeout(flashTimer);
        flashTimer = setTimeout(function () {
            var box = document.querySelector('.panel-status');
            if (box && box.textContent === text) status('');
        }, 3000);
    }
    function nodeModules() {
        try { return { fs: require('fs'), path: require('path') }; } catch (e) { return null; }
    }
    function readUpdateState() {
        var mod = nodeModules();
        if (!mod || !window.scctlmFotoUpdater) return {};
        try { return JSON.parse(mod.fs.readFileSync(mod.path.join(window.scctlmFotoUpdater.dataDir(), 'update-state.json'), 'utf8')); }
        catch (e) { return {}; }
    }
    function readPublicKey() {
        var mod = nodeModules();
        if (!mod || !extDir) return '';
        try { return mod.fs.readFileSync(mod.path.join(extDir, 'update-pubkey.pem'), 'utf8'); } catch (e) { return ''; }
    }
    function readLoaderVersion() {
        var mod = nodeModules();
        if (!mod || !extDir) return 1;
        try { return require(mod.path.join(extDir, 'loader-core.js')).LOADER_VERSION || 1; } catch (e) { return 1; }
    }
    function showRelease(current, info) {
        release = info;
        var label = document.querySelector('.panel-version');
        var button = document.querySelector('.update-button');
        var build = window.scctlmFotoUpdater && window.scctlmFotoUpdater.installedBuild ? window.scctlmFotoUpdater.installedBuild(base) : '';
        if (label) label.textContent = current ? 'v' + String(current).replace(/^v/, '') + (build ? ' · ' + build : '') : '';
        if (!button) return;
        button.classList.toggle('has-update', !!info);
        button.title = info ? 'Có bản mới v' + info.version + ' — bấm để cập nhật' :
            'Kiểm tra cập nhật từ GitHub';
    }
    function checkRelease(manual) {
        var updater = window.scctlmFotoUpdater;
        var mod = nodeModules();
        var current = updater ? updater.installedVersion(base) : '';
        if (!updater || !mod) return Promise.resolve({ current: current, info: null });
        var stateFile = mod.path.join(updater.dataDir(), 'update-state.json');
        if (!manual && !updater.dueForCheck(stateFile, Date.now())) {
            showRelease(current, release);
            return Promise.resolve({ current: current, info: release });
        }
        return updater.checkForUpdate({
            repo: updater.REPO,
            currentVersion: current,
            failedVersions: readUpdateState().failed
        }).then(function (info) {
            try { updater.recordCheck(stateFile, Date.now()); } catch (e) { /* throttle is best effort */ }
            showRelease(current, info);
            return { current: current, info: info };
        });
    }
    function warnDuplicateInstall() {
        var updater = window.scctlmFotoUpdater;
        if (!updater || !updater.findDuplicateInstall || !extDir) return;
        try {
            var dupes = updater.findDuplicateInstall(extDir);
            if (!dupes.length) return;
            notify('Cảnh báo cài đặt trùng lặp',
                'Phát hiện bản cài đặt SCCTLM_Foto cũ hoặc trùng lặp có thể gây xung đột:\n\n' +
                dupes.join('\n') + '\n\nHãy đóng Photoshop và xóa thư mục trên rồi mở lại.');
        } catch (e) { /* ignore */ }
    }
    window.scctlmFotoUpdate = function () {
        var button = document.querySelector('.update-button');
        var host = window.scctlmFotoHost;
        if (host && host.isUxp && typeof host.openCcxRelease === 'function') {
            host.openCcxRelease();
            status('Đã mở link tải SCCTLM-Foto-AppleSilicon.ccx mới nhất. Tải xong hãy nhấp đúp file .ccx để cập nhật.');
            return;
        }
        var updater = window.scctlmFotoUpdater;
        if (busy || !updater || !base || !extDir) return;
        busy = true;
        if (button) { button.disabled = true; button.classList.add('working'); }
        status('Đang kiểm tra bản mới...');
        function finish() { busy = false; if (button) { button.disabled = false; button.classList.remove('working'); } }
        checkRelease(true).then(function (result) {
            if (!result.info) {
                status('Đang dùng bản mới nhất' + (result.current ? ' (v' + result.current + ').' : '.'));
                return null;
            }
            var info = result.info;
            var notes = info.notes ? '\n\n' + info.notes.slice(0, 600) : '';
            return ask('Cập nhật SCCTLM_Foto lên v' + info.version + '?', notes.trim(), 'Cập nhật', 'Để sau').then(function (accepted) {
                if (!accepted) { status(''); return null; }
                status('Đang tải bản cập nhật v' + info.version + '...');
                return updater.stageUpdate(info, {
                    extDir: extDir,
                    publicKeyPem: readPublicKey(),
                    loaderVersion: readLoaderVersion()
                }).then(function () {
                    status('Bản cập nhật v' + info.version + ' đã sẵn sàng. Hãy khởi động lại Photoshop để áp dụng.');
                });
            });
        }).then(function () {
            finish();
        }, function (error) {
            finish();
            if (error && error.needsInstaller) {
                status('Bản cập nhật này cần cài bằng bộ cài mới từ trang GitHub của SCCTLM_Foto.', true);
                return;
            }
            status(errorLine(error, { source: 'update' }), true);
        });
    };

    window.onLoaded = function () {
        if (window.scctlmFotoInitTabs) window.scctlmFotoInitTabs();
        if (window.scctlmFotoSubtabs) window.scctlmFotoSubtabs.init();
        if (window.scctlmFotoInitExplore) window.scctlmFotoInitExplore();
        if (window.scctlmFotoInitArtboard) window.scctlmFotoInitArtboard();
        if (window.scctlmFotoInitLayoutGrid) window.scctlmFotoInitLayoutGrid();
        if (window.scctlmFotoInitDocPanel) window.scctlmFotoInitDocPanel();
        if (window.scctlmFotoInitPerspective) window.scctlmFotoInitPerspective();
        if (window.scctlmFotoInitFrame) window.scctlmFotoInitFrame();
        if (window.scctlmFotoInitWm) window.scctlmFotoInitWm();
        if (window.scctlmFotoInitColorPresets) window.scctlmFotoInitColorPresets(base);
        renderPresets();
        if (window.scctlmFotoInitCreateButtons) window.scctlmFotoInitCreateButtons();
        if (window.scctlmFotoInitBrushSetup) window.scctlmFotoInitBrushSetup();
        if (window.scctlmFotoInitBrushControls) window.scctlmFotoInitBrushControls();
        if (window.scctlmFotoInitBrushColor) window.scctlmFotoInitBrushColor();
        if (window.scctlmFotoInitRimColor) window.scctlmFotoInitRimColor();
        fitHeight();
        if (window.PanelFit && window.PanelFit.refit) window.PanelFit.refit();
        if (window.location && window.location.search && window.location.search.indexOf('rolledback=1') >= 0) {
            status('Bản cập nhật trước gặp sự cố khi khởi động và đã được tự động khôi phục.', true);
        }
        warnDuplicateInstall();
        // Silent check: an offline panel simply shows no badge.
        if (window.scctlmFotoUpdater && base) {
            showRelease(window.scctlmFotoUpdater.installedVersion(base), null);
            checkRelease(false).catch(function (error) { window.console.warn('SCCTLM_Foto update check:', error); });
        }
    };

    // ------------------------------------------------------------
    // Nạp lõi ExtendScript với đường dẫn thư mục app/ (KHÔNG suy từ $.fileName).
    // The loader callback confirms readiness before accepting button clicks.
    // ------------------------------------------------------------
    function cleanPath(p) {
        return String(p || '').replace(/\\/g, '/').replace(/^file:\/\/\//i, '').replace(/^\/([A-Za-z]:)/, '$1').replace(/\/+$/, '');
    }
    function resolveAppDir() {
        var hrefDir = '';
        try {
            var p = decodeURIComponent(String(window.location.href || '').replace(/^file:\/\/\/?/, '').replace(/[?#].*$/, ''));
            if (p && !/^[A-Za-z]:/.test(p) && p.charAt(0) !== '/') p = '/' + p;
            hrefDir = cleanPath(p.replace(/\/[^/]*$/, ''));
        } catch (e) { }
        if (hrefDir) return hrefDir;
        var ext = '';
        try { ext = cleanPath(cs.getSystemPath(SystemPath.EXTENSION) || ''); } catch (e) { }
        return ext ? ext + '/app' : '';
    }

    var base = resolveAppDir();
    var extDir = base ? base.replace(/\/[^/]+$/, '') : '';
    window.scctlmFotoBase = base;                                  // thư mục app/ (chứa loader.jsx, jsx/, presets/)
    window.scctlmFotoExtDir = extDir;                              // thư mục extension (chứa loader.html, update-pubkey.pem)
    function signalReady() {
        try {
            if (typeof document !== 'undefined' && document.dispatchEvent && typeof CustomEvent === 'function') {
                document.dispatchEvent(new CustomEvent('scctlm-ready'));
            }
        } catch (e) { /* ignore */ }
        try {
            if (window.parent && window.parent !== window) {
                var ver = window.scctlmFotoUpdater ? window.scctlmFotoUpdater.installedVersion(base) : '';
                window.parent.postMessage({ type: 'foto-ready', version: ver }, '*');
            }
        } catch (e) { /* ignore */ }
    }
    if (window.scctlmFotoHost && window.scctlmFotoHost.isUxp) {
        window.scctlmFotoHost.ready(function () { ready = true; signalReady(); });
    } else if (!base) {
        notify('SCCTLM_Foto', 'Không xác định được thư mục panel.\nHãy cài lại bằng bộ cài SCCTLM_Foto.');
    } else {
        cs.evalScript('try{$.scctlmFotoBase = ' + JSON.stringify(base) + '; var f=new File($.scctlmFotoBase + "/loader.jsx");' +
            'if(!f.exists){"SCCTLM_ERROR: thiếu file loader.jsx trong thư mục panel. Hãy cài lại bằng bộ cài SCCTLM_Foto.";}' +
            'else{$.evalFile(f);$.scctlmFotoReady ? "SCCTLM_READY" : $.scctlmFotoLoadErrors.join("\\n");}}' +
            'catch(e){"SCCTLM_ERROR: "+e+" ("+(f ? f.error : "")+") line "+e.line;}', function (res) {
            ready = res === 'SCCTLM_READY';
            if (!ready) {
                reportError(res, { source: 'load' });
                return;
            }
            signalReady();
            // ScriptUI dialogs opened from a CEP panel (Làm Da, Hàng loạt, Tuỳ chỉnh, Chữ/Logo)
            // can hang Photoshop on Windows until this workaround runs. It used to be fired from
            // body onload, which always lands before this async callback and was silently dropped.
            // Dọn phím tắt kiểu cũ sau khi lõi vừa nạp xong (js/shortcut-key-capture.js); chạy sau BUGFIX vì 1 lệnh mỗi lúc
            run('ext', 'BUGFIX', function () {
                if (window.scctlmFotoCleanupShortcuts) window.scctlmFotoCleanupShortcuts();
            });
        });
    }
}());
