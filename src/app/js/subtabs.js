/* Thanh subtab trong tab Artboard (Tạo mới / Lưới / Tài liệu).
   Giữ mỗi màn hình gọn trong 1 khung panel như SCCTLM_Vector, nhớ lựa chọn qua localStorage. */
(function (root) {
    'use strict';

    var KEY_PREFIX = 'scctlm.foto.subtab.';

    function readSaved(group) {
        try { return root.localStorage ? root.localStorage.getItem(KEY_PREFIX + group) : ''; }
        catch (e) { return ''; }
    }
    function writeSaved(group, name) {
        try { if (root.localStorage) root.localStorage.setItem(KEY_PREFIX + group, name); }
        catch (e) {}
    }

    function select(bar, name, skipSave) {
        if (!bar) return;
        var pane = bar.closest ? bar.closest('.tab-pane') : bar.parentNode;
        var buttons = bar.querySelectorAll('button[data-sub]');
        if (!buttons.length) return;
        var chosen = null;
        Array.prototype.forEach.call(buttons, function (btn) {
            if (btn.getAttribute('data-sub') === name) chosen = name;
        });
        if (!chosen) chosen = buttons[0].getAttribute('data-sub');

        Array.prototype.forEach.call(buttons, function (btn) {
            var on = btn.getAttribute('data-sub') === chosen;
            btn.classList.toggle('is-active', on);
            btn.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        if (pane) {
            var panels = pane.querySelectorAll('[data-sub-panel]');
            Array.prototype.forEach.call(panels, function (el) {
                el.hidden = el.getAttribute('data-sub-panel') !== chosen;
            });
        }
        var group = bar.getAttribute('data-subtabs');
        if (group && !skipSave) writeSaved(group, chosen);

        if (root.scctlmFotoSegmentMotion) root.scctlmFotoSegmentMotion.refresh();
        if (root.scctlmFotoToastOffset) root.scctlmFotoToastOffset();
        try {
            document.dispatchEvent(new CustomEvent('subtab-changed', { detail: { group: group, sub: chosen } }));
        } catch (e) {}
        if (root.PanelFit && root.PanelFit.refit) root.PanelFit.refit();
    }

    function init() {
        var bars = document.querySelectorAll('.subtabs[data-subtabs]');
        Array.prototype.forEach.call(bars, function (bar) {
            var group = bar.getAttribute('data-subtabs');
            var saved = readSaved(group);
            var activeBtn = bar.querySelector('button.is-active[data-sub]');
            var initial = saved || (activeBtn && activeBtn.getAttribute('data-sub')) || '';
            select(bar, initial, true);
        });
        document.addEventListener('click', function (event) {
            var btn = event.target && event.target.closest ? event.target.closest('.subtabs button[data-sub]') : null;
            if (!btn) return;
            var bar = btn.closest('.subtabs[data-subtabs]');
            if (bar) select(bar, btn.getAttribute('data-sub'), false);
        });
    }

    root.scctlmFotoSubtabs = { init: init, select: select };
}(window));
