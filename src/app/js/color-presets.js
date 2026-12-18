/*
 * Nhóm Màu & Preset: 6 bộ màu (Fuji, Dazz, Kodak, Leica, Ricoh, Hồng Kông) dạng thẻ có icon, bấm 1 bộ
 * để xem lưới thẻ ảnh preview LUT bên dưới (giống Profile Browser của Camera Raw). Danh sách lấy từ
 * presets/colors/manifest.json (xem _dev/tools/build-color-presets.js).
 *
 * Ảnh preview lấy từ ảnh đang mở trong Photoshop (tái sử dụng $._ext_PERSPECTIVE.info/thumbnail,
 * fallback về ảnh mẫu tích hợp sẵn khi chưa mở ảnh), áp trực tiếp bảng LUT 3D (.icc) và tham số .xmp
 * lên <canvas> qua js/color-lut-preview.js.
 *
 * Mặc định bấm 1 màu là áp ngay (100%). Bật "Mix màu" thì bấm màu để thêm vào giỏ (tối đa 4): mỗi màu có
 * thanh độ mờ riêng, "Áp dụng Mix" tạo mỗi màu 1 layer (jsx/color-mix.jsx) rồi hạ độ mờ để pha thành màu mới.
 */
(function () {
    'use strict';

    var MAX_MIX = 4;
    var MIX_DEFAULT_OPACITY = 50;
    var THUMB_W = 144;
    var THUMB_H = 90;
    var THUMB_CAPTURE_SIDE = 180;
    var BATCH_PER_FRAME = 3;
    var SYNC_THROTTLE_MS = 1500;

    var manifest = null;
    var appBase = '';
    var cs = null;
    var root, groupGrid, list, mixSwitch, basketBox, basketRows, applyButton, refreshBtn;
    var activeGroup = null;
    var basket = [];                                    // [{id, name, opacity}]
    var applied = [];                                   // ids of the colours already applied in Photoshop

    var presetCache = {};                               // id -> { icc, xmp } | Promise
    var sourceState = { docId: '', ver: 0, imageData: null, isLive: false };
    var syncing = false;
    var lastSyncAt = 0;
    var renderQueue = [];
    var renderScheduled = false;
    var observer = null;

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function engine() { return window.scctlmFotoLutPreview || null; }
    function isBusy() { return typeof window.scctlmFotoIsBusy === 'function' && window.scctlmFotoIsBusy(); }
    function isPanelVisible() { return !!(root && root.offsetParent !== null); }
    function mixMode() { return mixSwitch.checked; }

    function spec() {
        return basket.map(function (item) { return item.id + ':' + item.opacity; }).join(',');
    }

    function indexInBasket(id) {
        for (var i = 0; i < basket.length; i++) if (basket[i].id === id) return i;
        return -1;
    }

    function setApplied(ids) {
        applied = ids;
        markChips();
    }

    function applyNow(item) {
        window.scctlmFotoApplyColorMix(item.id + ':100', function (res) {
            if (res === 'SCCTLM_OK') setApplied([item.id]);
        });
    }

    function applyBasket() {
        var ids = basket.map(function (item) { return item.id; });
        window.scctlmFotoApplyColorMix(spec(), function (res) {
            if (res === 'SCCTLM_OK') setApplied(ids);
        });
    }

    function onChipClick(item) {
        if (!mixMode()) { applyNow(item); return; }
        var at = indexInBasket(item.id);
        if (at >= 0) basket.splice(at, 1);
        else if (basket.length < MAX_MIX) basket.push({ id: item.id, name: item.name, opacity: MIX_DEFAULT_OPACITY });
        renderBasket();
        markChips();
    }

    function markChips() {
        var chips = list.querySelectorAll('.cp-chip');
        for (var i = 0; i < chips.length; i++) {
            var id = chips[i].getAttribute('data-id');
            chips[i].classList.toggle('is-mixed', indexInBasket(id) >= 0);
            chips[i].classList.toggle('is-active', applied.indexOf(id) >= 0);
        }
    }

    // --- Đọc dữ liệu LUT (.icc / .xmp) cho preview ---
    function readCepFile(relPath, binary) {
        if (!window.cep || !window.cep.fs || !appBase) return null;
        var enc = binary ? window.cep.encoding.Base64 : window.cep.encoding.UTF8;
        var res = window.cep.fs.readFile(appBase + '/' + relPath, enc);
        return res && !res.err ? res.data : null;
    }

    function fetchAsset(relPath, binary) {
        if (typeof window.fetch !== 'function') return Promise.resolve(null);
        return window.fetch(relPath).then(function (resp) {
            if (!resp.ok) return null;
            return binary ? resp.arrayBuffer().then(function (buf) { return new Uint8Array(buf); }) : resp.text();
        }, function () { return null; });
    }

    function loadPresetData(id) {
        if (presetCache[id]) return Promise.resolve(presetCache[id]);
        var eng = engine();
        if (!eng) return Promise.resolve({ icc: null, xmp: null });

        var iccPath = 'presets/colors/' + id + '.icc';
        var xmpPath = 'presets/colors/' + id + '.xmp';
        var cepIcc = readCepFile(iccPath, true);
        var cepXmp = readCepFile(xmpPath, false);

        if (cepIcc !== null || cepXmp !== null) {
            var parsed = {
                icc: cepIcc ? eng.parseIccLut(eng.base64ToBytes(cepIcc)) : null,
                xmp: cepXmp ? eng.parseXmpParams(cepXmp) : null
            };
            presetCache[id] = parsed;
            return Promise.resolve(parsed);
        }

        // Đường lui cho UXP WebView (file nằm cùng thư mục app/)
        var pending = Promise.all([fetchAsset(iccPath, true), fetchAsset(xmpPath, false)]).then(function (pair) {
            var data = {
                icc: pair[0] ? eng.parseIccLut(pair[0]) : null,
                xmp: pair[1] ? eng.parseXmpParams(pair[1]) : null
            };
            presetCache[id] = data;
            return data;
        });
        presetCache[id] = pending;
        return pending;
    }

    // --- Ảnh nguồn xem trước (ảnh đang mở trong PS hoặc ảnh mẫu mặc định) ---
    function ensureFallbackSource() {
        if (sourceState.imageData) return;
        var eng = engine();
        if (!eng) return;
        var c = document.createElement('canvas');
        sourceState.imageData = eng.drawFallbackSample(c, THUMB_W, THUMB_H);
        sourceState.ver += 1;
        sourceState.isLive = false;
    }

    function setSourceFromImage(img, docId) {
        var c = document.createElement('canvas');
        c.width = THUMB_W;
        c.height = THUMB_H;
        var ctx = c.getContext('2d');
        // Cắt giữa giữ tỉ lệ (object-fit: cover) để mọi thẻ đồng đều
        var iw = img.naturalWidth || img.width || THUMB_W;
        var ih = img.naturalHeight || img.height || THUMB_H;
        var scale = Math.max(THUMB_W / iw, THUMB_H / ih);
        var sw = THUMB_W / scale, sh = THUMB_H / scale;
        var sx = (iw - sw) * 0.5, sy = (ih - sh) * 0.5;
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, THUMB_W, THUMB_H);
        sourceState.imageData = ctx.getImageData(0, 0, THUMB_W, THUMB_H);
        sourceState.docId = docId;
        sourceState.isLive = true;
        sourceState.ver += 1;
        invalidateRenderedCanvases();
    }

    function resetToFallback() {
        var eng = engine();
        if (!eng) return;
        var c = document.createElement('canvas');
        sourceState.imageData = eng.drawFallbackSample(c, THUMB_W, THUMB_H);
        sourceState.docId = '';
        sourceState.isLive = false;
        sourceState.ver += 1;
        invalidateRenderedCanvases();
    }

    function invalidateRenderedCanvases() {
        if (!list) return;
        var canvases = list.querySelectorAll('.cp-thumb-canvas');
        for (var i = 0; i < canvases.length; i++) {
            canvases[i].removeAttribute('data-ver');
            queueCanvas(canvases[i]);
        }
    }

    function syncSourceFromPhotoshop(force) {
        ensureFallbackSource();
        if (syncing || isBusy() || !cs) return;
        var now = Date.now();
        if (!force && now - lastSyncAt < SYNC_THROTTLE_MS) return;
        syncing = true;
        lastSyncAt = now;
        if (refreshBtn) refreshBtn.classList.add('is-loading');

        function done() {
            syncing = false;
            if (refreshBtn) refreshBtn.classList.remove('is-loading');
        }

        try {
            cs.evalScript('typeof $._ext_PERSPECTIVE==="object"?$._ext_PERSPECTIVE.info():""', function (infoRes) {
                var parts = String(infoRes || '').split('|');
                var docId = parts.length >= 4 ? parts[0] : '';
                if (!docId) {
                    if (sourceState.isLive) resetToFallback();
                    done();
                    return;
                }
                if (!force && sourceState.isLive && sourceState.docId === docId) {
                    done();
                    return;
                }
                cs.evalScript('typeof $._ext_PERSPECTIVE==="object"?$._ext_PERSPECTIVE.thumbnail(' + THUMB_CAPTURE_SIDE + '):""', function (thumbRes) {
                    var raw = String(thumbRes || '');
                    var srcUrl = '';
                    if (raw.charAt(0) === '{') {
                        try { srcUrl = (JSON.parse(raw) || {}).dataUrl || ''; } catch (eJson) { srcUrl = ''; }
                    } else {
                        var tParts = raw.split('|');
                        if (tParts.length >= 4 && tParts[0]) srcUrl = tParts[0];
                    }
                    if (!srcUrl) { done(); return; }
                    if (srcUrl.indexOf('data:') !== 0) {
                        if (!window.cep || !window.cep.fs) { done(); return; }
                        var file = window.cep.fs.readFile(srcUrl, window.cep.encoding.Base64);
                        if (!file || file.err || !file.data) { done(); return; }
                        srcUrl = 'data:image/jpeg;base64,' + file.data;
                    }
                    var img = new Image();
                    img.onload = function () { setSourceFromImage(img, docId); done(); };
                    img.onerror = function () { done(); };
                    img.src = srcUrl;
                });
            });
        } catch (e) {
            done();
        }
    }

    // --- Vẽ từng thẻ LUT theo đợt để giữ cuộn mượt ---
    function paintCanvas(canvas) {
        if (!canvas || !canvas.isConnected) return;
        var ver = String(sourceState.ver);
        if (canvas.getAttribute('data-ver') === ver) return;
        var id = canvas.getAttribute('data-id');
        var eng = engine();
        if (!id || !eng || !sourceState.imageData) return;

        loadPresetData(id).then(function (data) {
            if (!canvas.isConnected || String(sourceState.ver) !== ver) return;
            var out = eng.renderPreview(sourceState.imageData, data.icc, data.xmp);
            var ctx = canvas.getContext('2d');
            if (!ctx) return;
            var imgData = ctx.createImageData(out.width, out.height);
            imgData.data.set(out.data);
            ctx.putImageData(imgData, 0, 0);
            canvas.setAttribute('data-ver', ver);
        });
    }

    function flushRenderQueue() {
        renderScheduled = false;
        var count = 0;
        while (renderQueue.length && count < BATCH_PER_FRAME) {
            paintCanvas(renderQueue.shift());
            count += 1;
        }
        if (renderQueue.length) {
            renderScheduled = true;
            (window.requestAnimationFrame || setTimeout)(flushRenderQueue, 16);
        }
    }

    function queueCanvas(canvas) {
        if (!canvas) return;
        if (renderQueue.indexOf(canvas) >= 0) return;
        renderQueue.push(canvas);
        if (!renderScheduled) {
            renderScheduled = true;
            (window.requestAnimationFrame || setTimeout)(flushRenderQueue, 16);
        }
    }

    function ensureObserver() {
        if (observer || typeof window.IntersectionObserver !== 'function') return;
        observer = new window.IntersectionObserver(function (entries) {
            for (var i = 0; i < entries.length; i++) {
                if (entries[i].isIntersecting) {
                    var canvas = entries[i].target;
                    observer.unobserve(canvas);
                    queueCanvas(canvas);
                }
            }
        }, { root: list, rootMargin: '140px 0px' });
    }

    function renderList() {
        if (observer) observer.disconnect();
        renderQueue.length = 0;
        list.innerHTML = '';
        list.hidden = !activeGroup;
        if (!activeGroup) return;
        ensureFallbackSource();
        ensureObserver();
        var ordered = activeGroup.items.filter(function (i) { return !i.unsupported; })
            .concat(activeGroup.items.filter(function (i) { return i.unsupported; }));
        ordered.forEach(function (item) {
            var chip = el('button', 'cp-chip');
            chip.type = 'button';
            chip.setAttribute('data-id', item.id);
            chip.title = item.name;
            var thumb = el('span', 'cp-thumb');
            var canvas = el('canvas', 'cp-thumb-canvas');
            canvas.width = THUMB_W;
            canvas.height = THUMB_H;
            canvas.setAttribute('data-id', item.id);
            thumb.appendChild(canvas);
            chip.appendChild(thumb);
            chip.appendChild(el('span', 'cp-chip-label', item.name));
            if (item.unsupported) {
                chip.disabled = true;
                chip.classList.add('is-unsupported');
                chip.title = item.name + ' — chưa hỗ trợ (thiếu dữ liệu LUT trong file preset)';
            } else {
                chip.onclick = function () { onChipClick(item); };
            }
            list.appendChild(chip);
            if (observer) observer.observe(canvas);
            else queueCanvas(canvas);
        });
        markChips();
        syncSourceFromPhotoshop(false);
        if (window.PanelFit && window.PanelFit.refit) window.PanelFit.refit();
    }

    function selectGroup(group) {
        activeGroup = activeGroup === group ? null : group;
        var cards = groupGrid.querySelectorAll('.cp-group');
        for (var i = 0; i < cards.length; i++) {
            cards[i].classList.toggle('is-selected', !!activeGroup && cards[i].getAttribute('data-group') === activeGroup.id);
        }
        renderList();
        if (window.scctlmFotoFitHeight) window.scctlmFotoFitHeight();
    }

    function renderGroups() {
        manifest.groups.forEach(function (group) {
            var card = el('button', 'cp-group');
            card.setAttribute('data-group', group.id);
            card.setAttribute('aria-label', group.name);
            card.title = group.name + ' · ' + group.items.length + ' màu';
            var icon = el('img');
            icon.src = group.icon;
            icon.alt = '';
            var check = el('i', 'cp-check');
            check.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 8.5l3 3 5-6"/></svg>';
            card.appendChild(check);
            card.appendChild(icon);
            card.onclick = function () { selectGroup(group); };
            groupGrid.appendChild(card);
        });
    }

    function paintSlider(slider, output, value) {
        slider.style.setProperty('--fill', value + '%');
        output.textContent = value + '%';
    }

    function renderBasket() {
        basketRows.innerHTML = '';
        basket.forEach(function (item) {
            var row = el('div', 'cp-mix-row');
            var head = el('div', 'cp-mix-head');
            head.appendChild(el('span', 'cp-mix-name', item.name));
            var remove = el('button', 'cp-mix-remove', '×');
            remove.title = 'Bỏ màu này khỏi Mix';
            remove.setAttribute('aria-label', 'Bỏ ' + item.name);
            remove.onclick = function () {
                basket.splice(indexInBasket(item.id), 1);
                renderBasket();
                markChips();
            };
            head.appendChild(remove);
            var slide = el('div', 'slider-row');
            var slider = el('input');
            slider.type = 'range';
            slider.min = '0';
            slider.max = '100';
            slider.value = String(item.opacity);
            slider.setAttribute('aria-label', 'Độ mờ ' + item.name);
            var output = el('output');
            paintSlider(slider, output, item.opacity);
            slider.oninput = function () {
                item.opacity = Math.round(Number(slider.value));
                paintSlider(slider, output, item.opacity);
            };
            slide.appendChild(slider);
            slide.appendChild(output);
            row.appendChild(head);
            row.appendChild(slide);
            basketRows.appendChild(row);
        });
        basketBox.hidden = !mixMode();
        applyButton.disabled = basket.length === 0;
        if (window.scctlmFotoFitHeight) window.scctlmFotoFitHeight();
    }

    function buildMixControls() {
        var bar = el('div', 'cp-bar');
        var toggle = el('label', 'ab-switch cp-mix-toggle');
        toggle.title = 'Bật để chọn nhiều màu, mỗi màu 1 layer rồi chỉnh độ mờ để pha thành màu mới';
        toggle.appendChild(el('span', '', 'Mix màu'));
        mixSwitch = el('input');
        mixSwitch.type = 'checkbox';
        toggle.appendChild(mixSwitch);
        toggle.appendChild(el('i'));
        mixSwitch.onchange = function () {
            if (!mixMode()) { basket = []; markChips(); }
            renderBasket();
        };
        bar.appendChild(toggle);

        refreshBtn = el('button', 'cp-refresh');
        refreshBtn.type = 'button';
        refreshBtn.title = 'Cập nhật ảnh xem trước từ ảnh đang mở trong Photoshop';
        refreshBtn.setAttribute('aria-label', 'Cập nhật ảnh xem trước LUT');
        refreshBtn.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.4h-2.4"/></svg>';
        refreshBtn.onclick = function () { syncSourceFromPhotoshop(true); };
        bar.appendChild(refreshBtn);
        root.appendChild(bar);

        basketBox = el('div', 'cp-mix');
        basketBox.hidden = true;
        basketRows = el('div', 'cp-mix-rows');
        basketBox.appendChild(el('p', 'cp-mix-hint', 'Chọn tối đa ' + MAX_MIX + ' màu, kéo độ mờ từng layer. Màu sau nằm trên màu trước.'));
        basketBox.appendChild(basketRows);
        applyButton = el('button', 'cp-mix-apply', 'Áp dụng Mix');
        applyButton.onclick = function () { if (basket.length) applyBasket(); };
        basketBox.appendChild(applyButton);
        root.appendChild(basketBox);
    }

    function bindLifecycleEvents() {
        document.addEventListener('tab-changed', function (ev) {
            if (ev && ev.detail && ev.detail.tab === 'retouch' && activeGroup && isPanelVisible()) {
                syncSourceFromPhotoshop(false);
            }
        });
        document.addEventListener('scctlm-ready', function () {
            if (activeGroup && isPanelVisible()) syncSourceFromPhotoshop(false);
        });
        window.addEventListener('focus', function () {
            if (activeGroup && isPanelVisible()) syncSourceFromPhotoshop(false);
        });
    }

    window.scctlmFotoInitColorPresets = function (base) {
        root = document.querySelector('.color-presets');
        if (!root || !window.cep || !window.cep.fs || !base) return;
        appBase = base;
        if (typeof CSInterface === 'function') cs = new CSInterface();
        var file = window.cep.fs.readFile(base + '/presets/colors/manifest.json', window.cep.encoding.UTF8);
        if (file.err) { window.console.warn('SCCTLM_Foto colour manifest:', file.err); return; }
        try {
            manifest = JSON.parse(file.data);
        } catch (error) {
            window.console.warn('SCCTLM_Foto colour manifest is not valid JSON:', error);
            return;
        }
        groupGrid = el('div', 'cp-groups');
        root.appendChild(groupGrid);
        list = el('div', 'cp-list');
        list.setAttribute('data-fill', 'max');
        list.setAttribute('data-fill-max', '380');
        list.hidden = true;
        root.appendChild(list);
        renderGroups();
        buildMixControls();
        renderBasket();
        bindLifecycleEvents();
    };
}());
