/*
 * Khung của cửa sổ Lưới 3D lớn (CEP Modeless vn.scctlm.foto.grid3d): nạp lõi Photoshop, chạy lệnh vẽ, báo trạng thái.
 * Giao diện lưới dùng chung js/box-grid-tab.js với thẻ trong panel.
 */
(function () {
    'use strict';
    var status = document.querySelector('.g3-status'), cs = window.CSInterface ? new window.CSInterface() : null, busy = false;
    window.scctlmFotoStatus = function (text, bad) { status.textContent = text || ''; status.classList.toggle('is-error', !!bad); };

    window.scctlmFotoRunBoxGrid = function (spec, done) {
        if (busy || !cs || !window.scctlmFotoBoxGridSpec.test(spec)) { done('SCCTLM_INVALID'); return; }
        busy = true; document.body.classList.add('is-busy');
        // JSON có thể chứa U+2028 / U+2029, ExtendScript coi là xuống dòng
        var arg = JSON.stringify(spec).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
        cs.evalScript('(function(){var d=app.displayDialogs,u=app.preferences.rulerUnits;try{if(!app.documents.length)return "SCCTLM_NO_DOCUMENT";$._ext_BOXGRID.run(' + arg + ');return "SCCTLM_OK";}' +
            'catch(e){return e.number===8007?"SCCTLM_CANCEL":"SCCTLM_ERROR#"+e.number+": "+e;}finally{app.displayDialogs=d;app.preferences.rulerUnits=u;}}())', function (res) {
            busy = false; document.body.classList.remove('is-busy');
            if (res === 'SCCTLM_NO_DOCUMENT') window.scctlmFotoStatus('Hãy mở ảnh trong Photoshop trước.', true);
            else if (res !== 'SCCTLM_OK' && res !== 'SCCTLM_CANCEL') window.scctlmFotoStatus(window.scctlmFotoErrors.line(res, { source: 'command', label: 'Lưới 3D' }), true);
            done(res);
        });
    };
    window.scctlmFotoGrid3dBoot = function () {
        var start = window.scctlmFotoBoxGridStart; if (!start) return;
        if (!cs || !window.__adobe_cep__) { start(); return; }
        var base = decodeURIComponent(String(window.location.href).replace(/^file:\/\/\/?/, '').replace(/[?#].*$/, '')).replace(/\/[^/]*$/, '');
        if (!/^[A-Za-z]:/.test(base) && base.charAt(0) !== '/') base = '/' + base;
        cs.evalScript('try{if(typeof $._ext_BOXGRID!=="object"||typeof $._ext_PERSPECTIVE!=="object"){$.scctlmFotoBase=' + JSON.stringify(base) + ';$.evalFile(new File($.scctlmFotoBase+"/loader.jsx"));}typeof $._ext_BOXGRID==="object"?"SCCTLM_OK":"MISSING"}catch(e){"MISSING"}', function (res) {
            if (res === 'MISSING') window.scctlmFotoStatus('Chưa nạp được phần chạy trong Photoshop. Hãy đóng cửa sổ rồi mở lại.', true);
            start();
        });
    };
}());
