/* Căn chỉnh, QR Code, Super Icon, Chữ, Font Lab: chép từ SCCTLM_Vector vào sv/ bằng dong-bo-ui/chep-sang-sf.js.
   File này chỉ nạp iframe khi card hiện lần đầu, báo card đọc lại vùng chọn khi hiện lại, và đưa màu panel vào Font Lab. */
(function () {
    'use strict';
    var root = document.documentElement;
    var frames = Array.prototype.slice.call(document.querySelectorAll('.sv-frame'));
    if (!frames.length) return;
    var MAP = {
        '--bg': 'frame', '--field': 'field', '--fg': 'ink', '--muted': 'mute', '--control': 'ctl', '--control-hover': 'ctl2',
        '--line': 'edge', '--surface': 'tile', '--surface-hover': 'ctl2', '--select': 'sel', '--select-soft': 'ctl', '--commit': 'commit', '--commit-hover': 'commit-hi'
    };
    var ON = '.icon-btn.on, .seg button.on, .chip.inc, .chip.inc .n, .stage-btn.on { color: var(--fl-onsel) !important; }';

    function docOf(frame) { try { return frame.getAttribute('src') ? frame.contentDocument : null; } catch (e) { return null; } }
    function paintLab() {
        var frame = document.getElementById('sv-font-lab'), doc = frame && docOf(frame);
        if (!doc || !doc.head) return;
        var cs = getComputedStyle(root), light = root.classList.contains('scb-light');
        function v(n) { return cs.getPropertyValue('--x-' + n).trim(); }
        var st = doc.getElementById('fl-theme');
        if (!st) { st = doc.createElement('style'); st.id = 'fl-theme'; doc.head.appendChild(st); }
        st.textContent = 'html:root {' + Object.keys(MAP).map(function (k) { return k + ':' + v(MAP[k]) + ' !important;'; }).join('') +
            '--fl-onsel:' + v('onsel') + ';' + (light ? '--err:#b3261e !important;' : '') + 'color-scheme:' + (light ? 'light' : 'dark') + ';} ' + ON;
    }
    // Card trong tab xếp chồng: iframe cao đúng bằng nội dung, cả panel cuộn chung một thanh.
    function autoHeight(frame) {
        var doc = docOf(frame), card = doc && doc.querySelector('body > section[data-card]');
        if (!card || !window.ResizeObserver) return;
        function size() {
            var r = card.getBoundingClientRect(), h = r.bottom + (frame.contentWindow.pageYOffset || 0) + (parseFloat(frame.contentWindow.getComputedStyle(card).marginBottom) || 0); if (!r.height) return;
            h = Math.ceil(h); if (Math.abs(h - parseFloat(frame.style.height || 0)) > 1) frame.style.height = h + 'px';
        }
        frame.style.height = '40px'; new frame.contentWindow.ResizeObserver(size).observe(card); size();
    }
    function load() {
        frames.forEach(function (frame) {
            if (!frame.getAttribute('src') && frame.offsetParent !== null) frame.src = frame.getAttribute('data-src');
        });
    }
    // Panel của SV nghe 'tab-changed' để đọc lại vùng chọn khi card hiện ra.
    function wake(event) {
        load();
        frames.forEach(function (frame) {
            var card = frame.parentNode.getAttribute('data-card'), doc = card === event.detail.card ? docOf(frame) : null;
            if (doc) doc.dispatchEvent(new frame.contentWindow.CustomEvent('tab-changed', { detail: { tab: card } }));
        });
    }
    frames.forEach(function (frame) { if (frame.getAttribute('data-auto')) frame.addEventListener('load', function () { autoHeight(frame); }); });
    frames.forEach(function (frame) { if (frame.id === 'sv-font-lab') frame.addEventListener('load', paintLab); });
    new MutationObserver(paintLab).observe(root, { attributes: true, attributeFilter: ['data-theme', 'style', 'class'] });
    document.addEventListener('card-shown', wake);
    ['tab-changed', 'subtab-changed', 'layout-changed'].forEach(function (name) { document.addEventListener(name, load); });
    load();
}());
